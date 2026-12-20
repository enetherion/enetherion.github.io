-- =====================================================================
-- Fizik Oyun Alanı · Bildirimler
-- kurulum.sql ve yonetim.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Bildirimleri yalnızca veritabanı tetikleyicileri yazar; kullanıcılar
-- yalnızca kendi bildirimlerini okuyabilir, okundu sayabilir ve silebilir.
-- =====================================================================

create table if not exists public.notifications (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,   -- bildirimi alan
  actor_id    uuid not null references public.profiles(id) on delete cascade,   -- işlemi yapan
  kind        text not null check (kind in ('like', 'comment', 'follow')),
  post_id     bigint references public.posts(id) on delete cascade,
  comment_id  bigint references public.comments(id) on delete cascade,
  read        boolean not null default false,
  created_at  timestamptz not null default now(),
  check (user_id <> actor_id)
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
-- Aynı kişinin aynı gönderiyi beğenip geri alıp tekrar beğenmesi tek bildirim olsun
create unique index if not exists notifications_once
  on public.notifications (user_id, actor_id, kind, (coalesce(post_id, 0)))
  where kind in ('like', 'follow');

alter table public.notifications enable row level security;
drop policy if exists notifications_read on public.notifications;
create policy notifications_read on public.notifications for select using (auth.uid() = user_id);
drop policy if exists notifications_mark on public.notifications;
create policy notifications_mark on public.notifications for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists notifications_delete on public.notifications;
create policy notifications_delete on public.notifications for delete using (auth.uid() = user_id);

revoke all on public.notifications from anon, authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;   -- yalnızca "okundu" alanı değişebilir

-- ---------------------------------------------------------------------
-- Tetikleyiciler
-- ---------------------------------------------------------------------
create or replace function public.tg_notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, actor_id, kind, post_id)
  select p.user_id, new.user_id, 'like', new.post_id
    from posts p where p.id = new.post_id and p.user_id <> new.user_id
  on conflict (user_id, actor_id, kind, (coalesce(post_id, 0))) where kind in ('like', 'follow')
  do update set read = false, created_at = now();
  return new;
end $$;
drop trigger if exists likes_notify on public.likes;
create trigger likes_notify after insert on public.likes for each row execute function public.tg_notify_like();

create or replace function public.tg_notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, actor_id, kind, post_id, comment_id)
  select p.user_id, new.user_id, 'comment', new.post_id, new.id
    from posts p where p.id = new.post_id and p.user_id <> new.user_id;
  return new;
end $$;
drop trigger if exists comments_notify on public.comments;
create trigger comments_notify after insert on public.comments for each row execute function public.tg_notify_comment();

create or replace function public.tg_notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into notifications (user_id, actor_id, kind)
  values (new.followee, new.follower, 'follow')
  on conflict (user_id, actor_id, kind, (coalesce(post_id, 0))) where kind in ('like', 'follow')
  do update set read = false, created_at = now();
  return new;
end $$;
drop trigger if exists follows_notify on public.follows;
create trigger follows_notify after insert on public.follows for each row execute function public.tg_notify_follow();

-- Beğeni geri alınınca, henüz okunmamış beğeni bildirimi de kalksın
create or replace function public.tg_unnotify_like() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from notifications
   where kind = 'like' and actor_id = old.user_id and post_id = old.post_id and not read;
  return old;
end $$;
drop trigger if exists likes_unnotify on public.likes;
create trigger likes_unnotify after delete on public.likes for each row execute function public.tg_unnotify_like();

-- ---------------------------------------------------------------------
-- Canlı güncelleme (Supabase Realtime): yeni bildirim anında zile düşer.
-- Realtime satır güvenliğine uyar; herkes yalnızca kendi bildirimini duyar.
-- ---------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
