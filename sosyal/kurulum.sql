-- =====================================================================
-- Fizik Oyun Alanı · Sosyal katman · Supabase kurulumu
-- Supabase panelinde SQL Editor'a yapıştırıp bir kez çalıştırılır.
-- Tekrar çalıştırmak güvenlidir (if not exists / or replace).
--
-- Güvenlik modeli: tarayıcı yalnızca herkese açık "anon" anahtarını kullanır.
-- Kimin neyi okuyup yazabileceğini aşağıdaki satır düzeyi güvenlik (RLS)
-- kuralları belirler; kurallar dışındaki her istek veritabanında reddedilir.
-- =====================================================================

create extension if not exists citext;

-- ---------------------------------------------------------------------
-- PROFİLLER
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  username     citext unique not null check (username ~ '^[a-zA-Z0-9_]{3,20}$'),
  display_name text not null check (char_length(display_name) between 1 and 40),
  avatar       text not null default '🔭' check (char_length(avatar) <= 16),
  bio          text not null default '' check (char_length(bio) <= 160),
  age_ok       boolean not null check (age_ok),          -- 13 yaşından büyük olduğunu onayladı
  terms_ok     boolean not null check (terms_ok),        -- kullanım şartlarını kabul etti
  created_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- GÖNDERİLER
-- sim: hangi simülasyondan paylaşıldı; sim_url: kurulumun kendisi (aynı sitede bir yol)
-- ---------------------------------------------------------------------
create table if not exists public.posts (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 500),
  sim           text check (sim is null or sim in ('cift-sarkac','yorunge','dalgalar','elektrik','gaz','optik','kuantum','gorelilik','ruzgar','devre','manyetizma','roket','karadelik','ses')),
  sim_url       text check (sim_url is null or (char_length(sim_url) <= 1500 and sim_url ~ '^/[a-z-]+/(\?[^<>"''\s]*)?$')),
  image_path    text check (image_path is null or image_path ~ '^[0-9a-f-]{36}/[0-9a-z_-]+\.(webp|jpg|png)$'),
  like_count    int not null default 0,
  comment_count int not null default 0,
  report_count  int not null default 0,
  hidden        boolean not null default false,          -- 3 farklı şikâyette otomatik gizlenir
  created_at    timestamptz not null default now()
);
create index if not exists posts_created_idx on public.posts (created_at desc);
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);

-- ---------------------------------------------------------------------
-- BEĞENİLER, YORUMLAR, TAKİP, ŞİKÂYET
-- ---------------------------------------------------------------------
create table if not exists public.likes (
  user_id    uuid not null references public.profiles(id) on delete cascade,
  post_id    bigint not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.comments (
  id           bigint generated always as identity primary key,
  post_id      bigint not null references public.posts(id) on delete cascade,
  user_id      uuid not null references public.profiles(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 300),
  report_count int not null default 0,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists comments_post_idx on public.comments (post_id, created_at);

create table if not exists public.follows (
  follower   uuid not null references public.profiles(id) on delete cascade,
  followee   uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (follower, followee),
  check (follower <> followee)
);
create index if not exists follows_followee_idx on public.follows (followee);

create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  reporter   uuid not null references public.profiles(id) on delete cascade,
  post_id    bigint references public.posts(id) on delete cascade,
  comment_id bigint references public.comments(id) on delete cascade,
  reason     text not null check (reason in ('spam','abuse','sexual','violence','misinfo','child','other')),
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  check ((post_id is null) <> (comment_id is null))
);
create unique index if not exists reports_once_post on public.reports (reporter, post_id) where post_id is not null;
create unique index if not exists reports_once_comment on public.reports (reporter, comment_id) where comment_id is not null;

-- ---------------------------------------------------------------------
-- SAYAÇLAR VE OTOMATİK GİZLEME (tetikleyiciler, sahibinin yetkisiyle çalışır)
-- ---------------------------------------------------------------------
create or replace function public.tg_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update posts set like_count = like_count + 1 where id = new.post_id;
  else
    update posts set like_count = greatest(like_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists likes_count on public.likes;
create trigger likes_count after insert or delete on public.likes
  for each row execute function public.tg_like_count();

create or replace function public.tg_comment_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update posts set comment_count = comment_count + 1 where id = new.post_id;
  else
    update posts set comment_count = greatest(comment_count - 1, 0) where id = old.post_id;
  end if;
  return null;
end $$;
drop trigger if exists comments_count on public.comments;
create trigger comments_count after insert or delete on public.comments
  for each row execute function public.tg_comment_count();

create or replace function public.tg_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.post_id is not null then
    update posts set report_count = report_count + 1,
                     hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.post_id;
  else
    update comments set report_count = report_count + 1,
                        hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.comment_id;
  end if;
  return null;
end $$;
drop trigger if exists reports_apply on public.reports;
create trigger reports_apply after insert on public.reports
  for each row execute function public.tg_report();

-- Kullanıcının sayaçları ve gizleme alanını kendi değiştirmesini engelle
create or replace function public.tg_post_guard() returns trigger
language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.like_count := 0; new.comment_count := 0; new.report_count := 0; new.hidden := false;
    new.created_at := now();
    -- günde en fazla 20 gönderi (spam koruması)
    if (select count(*) from public.posts where user_id = new.user_id and created_at > now() - interval '1 day') >= 20 then
      raise exception 'Günlük gönderi sınırına ulaştın (20).';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists posts_guard on public.posts;
create trigger posts_guard before insert on public.posts
  for each row execute function public.tg_post_guard();

create or replace function public.tg_comment_guard() returns trigger
language plpgsql as $$
begin
  new.report_count := 0; new.hidden := false; new.created_at := now();
  if (select count(*) from public.comments where user_id = new.user_id and created_at > now() - interval '1 day') >= 100 then
    raise exception 'Günlük yorum sınırına ulaştın (100).';
  end if;
  return new;
end $$;
drop trigger if exists comments_guard on public.comments;
create trigger comments_guard before insert on public.comments
  for each row execute function public.tg_comment_guard();

-- ---------------------------------------------------------------------
-- SATIR DÜZEYİ GÜVENLİK (RLS)
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.likes    enable row level security;
alter table public.comments enable row level security;
alter table public.follows  enable row level security;
alter table public.reports  enable row level security;

-- Profiller: herkes görür, herkes yalnızca kendi profilini oluşturur/düzenler
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_insert on public.profiles;
create policy profiles_insert on public.profiles for insert with check (auth.uid() = id);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);

-- Gönderiler: gizlenmemiş olanları herkes görür, sahibi kendi gizlenmişini de görür
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (not hidden or auth.uid() = user_id);
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert with check (auth.uid() = user_id);
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete using (auth.uid() = user_id);
-- (güncelleme yok: gönderi düzenlenemez, silinip yeniden yazılır)

drop policy if exists likes_read on public.likes;
create policy likes_read on public.likes for select using (true);
drop policy if exists likes_insert on public.likes;
create policy likes_insert on public.likes for insert with check (auth.uid() = user_id);
drop policy if exists likes_delete on public.likes;
create policy likes_delete on public.likes for delete using (auth.uid() = user_id);

drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (not hidden or auth.uid() = user_id);
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert with check (auth.uid() = user_id);
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete using (auth.uid() = user_id);

drop policy if exists follows_read on public.follows;
create policy follows_read on public.follows for select using (true);
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert with check (auth.uid() = follower);
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete using (auth.uid() = follower);

-- Şikâyetler: yalnızca gönderilir; okumak sadece panelden (yönetici)
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert with check (auth.uid() = reporter);

-- Erişim izinleri (proje "yeni tablolara otomatik API erişimi" kapalı açılmış olsa da çalışsın)
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.posts, public.likes, public.comments, public.follows to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, delete on public.posts, public.likes, public.comments, public.follows to authenticated;
grant insert on public.reports to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- Sayaç ve gizleme sütunlarını istemci doğrudan değiştiremesin
revoke update on public.posts from anon, authenticated;
revoke update on public.comments from anon, authenticated;
revoke insert, update, delete on public.profiles from anon;

-- ---------------------------------------------------------------------
-- GÖRSELLER: simülasyon ekran görüntüleri (herkes okur, kullanıcı kendi klasörüne yükler)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('snapshots', 'snapshots', true, 400000, array['image/webp','image/jpeg','image/png'])
on conflict (id) do update set public = true, file_size_limit = 400000,
  allowed_mime_types = array['image/webp','image/jpeg','image/png'];

drop policy if exists snapshots_read on storage.objects;
create policy snapshots_read on storage.objects for select using (bucket_id = 'snapshots');
drop policy if exists snapshots_insert on storage.objects;
create policy snapshots_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'snapshots' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists snapshots_delete on storage.objects;
create policy snapshots_delete on storage.objects for delete to authenticated
  using (bucket_id = 'snapshots' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------------------------------------------------------------------
-- HESABI SİL: kullanıcı kendi hesabını ve tüm verisini kalıcı olarak siler
-- (profil, gönderi, yorum, beğeni, takip zincirleme silinir; görseller de)
-- ---------------------------------------------------------------------
create or replace function public.delete_me() returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from storage.objects where bucket_id = 'snapshots' and (storage.foldername(name))[1] = auth.uid()::text;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_me() from public, anon;
grant execute on function public.delete_me() to authenticated;
