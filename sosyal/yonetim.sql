-- =====================================================================
-- Fizik Oyun Alanı · Yönetim (moderasyon) katmanı
-- kurulum.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Yöneticiyi atamak bu dosyada DEĞİL, panelde ayrı bir komutla yapılır
-- (e-posta adresi herkese açık depoya yazılmasın diye).
-- =====================================================================

-- Yöneticiler ve engellenen kullanıcılar
create table if not exists public.admins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.bans (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  reason text not null default '',
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
alter table public.bans enable row level security;
drop policy if exists admins_read on public.admins;
create policy admins_read on public.admins for select using (true);   -- rozet göstermek için herkes görür
grant select on public.admins to anon, authenticated;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;
create or replace function public.is_banned() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bans where user_id = auth.uid());
$$;
grant execute on function public.is_admin(), public.is_banned() to anon, authenticated;

-- ---------------------------------------------------------------------
-- AYRILMIŞ ADLAR: "enetherion" geçen kullanıcı adı ve görünen ad yalnızca
-- yöneticiye ait; resmî görünen birkaç ad da engellenir.
-- ---------------------------------------------------------------------
create or replace function public.tg_profile_names() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  u text := lower(new.username::text);
  d text := lower(regexp_replace(new.display_name, '[^[:alnum:]]', '', 'g'));
  admin boolean := exists (select 1 from admins where user_id = new.id);
begin
  if not admin and (
       u like '%enetherion%' or d like '%enetherion%'
    or u in ('admin','administrator','moderator','mod','support','destek','yonetici','official','resmi',
             'staff','team','fizikoyunalani','physicsplayground','root','system','sistem')
    or d in ('admin','administrator','moderator','yonetici','fizikoyunalani','physicsplayground')
  ) then
    raise exception 'Bu ad ayrılmıştır / This name is reserved.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.username <> old.username then
    raise exception 'Kullanıcı adı değiştirilemez.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_names on public.profiles;
create trigger profiles_names before insert or update on public.profiles
  for each row execute function public.tg_profile_names();

-- ---------------------------------------------------------------------
-- OKUMA: yönetici gizlenmiş içeriği de görür
-- YAZMA: engellenen kullanıcı gönderi/yorum/beğeni/takip/şikâyet yapamaz
-- ---------------------------------------------------------------------
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (not hidden or auth.uid() = user_id or public.is_admin());
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (not hidden or auth.uid() = user_id or public.is_admin());

drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert with check (auth.uid() = user_id and not public.is_banned());
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert with check (auth.uid() = user_id and not public.is_banned());
drop policy if exists likes_insert on public.likes;
create policy likes_insert on public.likes for insert with check (auth.uid() = user_id and not public.is_banned());
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert with check (auth.uid() = follower and not public.is_banned());
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert with check (auth.uid() = reporter and not public.is_banned());
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (auth.uid() = id and not public.is_banned()) with check (auth.uid() = id);

-- Yönetici her gönderi ve yorumu silebilir
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete using (auth.uid() = user_id or public.is_admin());
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete using (auth.uid() = user_id or public.is_admin());

-- ---------------------------------------------------------------------
-- YÖNETİCİ İŞLEMLERİ (yalnızca yönetici çağırabilir; içeride kontrol edilir)
-- ---------------------------------------------------------------------
create or replace function public.admin_set_hidden(kind text, item bigint, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if kind = 'post' then update posts set hidden = hide, report_count = case when hide then report_count else 0 end where id = item;
  elsif kind = 'comment' then update comments set hidden = hide, report_count = case when hide then report_count else 0 end where id = item;
  else raise exception 'bad kind'; end if;
  if not hide then
    delete from reports where (kind = 'post' and post_id = item) or (kind = 'comment' and comment_id = item);
  end if;
end $$;

create or replace function public.admin_ban(target uuid, ban boolean, why text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'cannot ban an admin'; end if;
  if ban then
    insert into bans (user_id, reason) values (target, left(coalesce(why, ''), 300))
      on conflict (user_id) do update set reason = excluded.reason;
    update posts set hidden = true where user_id = target;      -- engellenenin içeriği gizlenir
    update comments set hidden = true where user_id = target;
  else
    delete from bans where user_id = target;
    update posts set hidden = false where user_id = target and report_count < 3;
    update comments set hidden = false where user_id = target and report_count < 3;
  end if;
end $$;

create or replace function public.admin_dismiss_report(rid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  delete from reports where id = rid;
end $$;

-- Hesabı tamamen silme (görselleri istemci önce depolama API'siyle siler)
create or replace function public.admin_delete_user(target uuid) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'cannot delete an admin'; end if;
  delete from auth.users where id = target;
end $$;

-- Şikâyet kuyruğu: içeriğiyle birlikte
create or replace function public.admin_reports() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select json_agg(r order by r.created_at desc) from (
      select rp.id, rp.reason, rp.note, rp.created_at,
             rep.username as reporter,
             rp.post_id, rp.comment_id,
             coalesce(p.body, c.body) as body,
             coalesce(p.hidden, c.hidden) as hidden,
             coalesce(p.report_count, c.report_count) as report_count,
             au.id as author_id, au.username as author,
             exists (select 1 from bans b where b.user_id = au.id) as author_banned
        from reports rp
        join profiles rep on rep.id = rp.reporter
        left join posts p on p.id = rp.post_id
        left join comments c on c.id = rp.comment_id
        left join profiles au on au.id = coalesce(p.user_id, c.user_id)
       limit 200
    ) r), '[]'::json);
end $$;

create or replace function public.admin_bans() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select json_agg(x order by x.created_at desc) from (
    select b.user_id, b.reason, b.created_at, p.username from bans b join profiles p on p.id = b.user_id) x), '[]'::json);
end $$;

revoke all on function public.admin_set_hidden(text, bigint, boolean), public.admin_ban(uuid, boolean, text),
  public.admin_dismiss_report(bigint), public.admin_delete_user(uuid), public.admin_reports(), public.admin_bans() from public, anon;
grant execute on function public.admin_set_hidden(text, bigint, boolean), public.admin_ban(uuid, boolean, text),
  public.admin_dismiss_report(bigint), public.admin_delete_user(uuid), public.admin_reports(), public.admin_bans() to authenticated;

-- Yöneticinin herkesin görsellerini silebilmesi
drop policy if exists snapshots_admin_delete on storage.objects;
create policy snapshots_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'snapshots' and public.is_admin());
