-- Fizik Oyun Alanı · Videolar (Bilim ve Genel bölümleri)
-- Video dosyaları Backblaze B2'de durur; bu tablolar yalnızca bilgilerini tutar.
-- Videoyu yalnızca "video" sunucu fonksiyonu ekler (boyut, süre ve kota orada denetlenir).
-- Bilim bölümü: yükleyen "Bilimsel" seçer -> 'pending'; yönetici onaylayınca 'approved' olur ve
-- yalnızca o zaman Bilim bölümünde görünür. Onay bekleyen ve reddedilenler Genel'de kalır.
-- Supabase SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak güvenlidir.

create table if not exists public.videos (
  id            bigint generated always as identity primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  title         text not null check (char_length(btrim(title)) between 2 and 120),
  description   text not null default '' check (char_length(description) <= 3000),
  sci_status    text not null default 'none' check (sci_status in ('none','pending','approved','rejected')),
  video_url     text not null check (video_url ~ '^https://[a-z0-9.-]+\.backblazeb2\.com/[A-Za-z0-9/_.-]+$'),
  thumb_url     text check (thumb_url is null or thumb_url ~ '^https://[a-z0-9.-]+\.backblazeb2\.com/[A-Za-z0-9/_.-]+$'),
  video_key     text not null unique,
  thumb_key     text,
  w             int not null check (w between 16 and 8192),
  h             int not null check (h between 16 and 8192),
  duration      int not null check (duration between 1 and 601),
  size_bytes    bigint not null check (size_bytes between 1 and 209715200),
  views         bigint not null default 0,
  like_count    int not null default 0,
  comment_count int not null default 0,
  report_count  int not null default 0,
  hidden        boolean not null default false,
  created_at    timestamptz not null default now()
);
create index if not exists videos_new on public.videos (created_at desc) where not hidden;
create index if not exists videos_user on public.videos (user_id, created_at desc);
create index if not exists videos_sci on public.videos (sci_status, created_at desc);

-- Yüklemesi başlayıp bitmeyen dosyalar (yarım kalanlar sunucu fonksiyonunca temizlenir)
create table if not exists public.video_uploads (
  key        text primary key,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.video_likes (
  video_id   bigint not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (video_id, user_id)
);
create table if not exists public.video_comments (
  id         bigint generated always as identity primary key,
  video_id   bigint not null references public.videos(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  body       text not null check (char_length(btrim(body)) between 1 and 1000),
  hidden     boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists video_comments_v on public.video_comments (video_id, created_at);
create table if not exists public.video_reports (
  id         bigint generated always as identity primary key,
  reporter   uuid not null references public.profiles(id) on delete cascade,
  video_id   bigint not null references public.videos(id) on delete cascade,
  reason     text not null check (reason in ('spam','abuse','sexual','violence','misinfo','child','notscience','other')),
  note       text not null default '' check (char_length(note) <= 300),
  created_at timestamptz not null default now(),
  unique (reporter, video_id)
);

-- ---------------------------------------------------------------------
-- İZİNLER
-- ---------------------------------------------------------------------
alter table public.videos enable row level security;
alter table public.video_uploads enable row level security;
alter table public.video_likes enable row level security;
alter table public.video_comments enable row level security;
alter table public.video_reports enable row level security;
revoke all on public.videos, public.video_uploads, public.video_likes, public.video_comments, public.video_reports from anon, authenticated;
grant select on public.videos to anon, authenticated;
grant update (title, description) on public.videos to authenticated;
grant select on public.video_likes, public.video_comments to anon, authenticated;
grant insert, delete on public.video_likes to authenticated;
grant insert, delete on public.video_comments to authenticated;
grant insert on public.video_reports to authenticated;
grant all on public.videos, public.video_uploads, public.video_likes, public.video_comments, public.video_reports to service_role;

drop policy if exists videos_read on public.videos;
create policy videos_read on public.videos for select using (not hidden or user_id = auth.uid() or public.is_admin());
drop policy if exists videos_edit on public.videos;
create policy videos_edit on public.videos for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists video_likes_read on public.video_likes;
create policy video_likes_read on public.video_likes for select using (true);
drop policy if exists video_likes_add on public.video_likes;
create policy video_likes_add on public.video_likes for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned()
              and exists (select 1 from videos v where v.id = video_id and not v.hidden));
drop policy if exists video_likes_del on public.video_likes;
create policy video_likes_del on public.video_likes for delete to authenticated using (user_id = auth.uid());

drop policy if exists video_comments_read on public.video_comments;
create policy video_comments_read on public.video_comments for select using (not hidden or user_id = auth.uid() or public.is_admin());
drop policy if exists video_comments_add on public.video_comments;
create policy video_comments_add on public.video_comments for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned()
              and exists (select 1 from videos v where v.id = video_id and not v.hidden));
drop policy if exists video_comments_del on public.video_comments;
create policy video_comments_del on public.video_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_admin()
         or exists (select 1 from videos v where v.id = video_id and v.user_id = auth.uid()));

drop policy if exists video_reports_add on public.video_reports;
create policy video_reports_add on public.video_reports for insert to authenticated with check (reporter = auth.uid());

-- ---------------------------------------------------------------------
-- SAYAÇLAR ve KORUMALAR
-- ---------------------------------------------------------------------
create or replace function public.tg_video_like_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update videos set like_count = like_count + 1 where id = new.video_id;
  else update videos set like_count = greatest(like_count - 1, 0) where id = old.video_id; end if;
  return null;
end $$;
drop trigger if exists video_likes_count on public.video_likes;
create trigger video_likes_count after insert or delete on public.video_likes
  for each row execute function public.tg_video_like_count();

create or replace function public.tg_video_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    if (select count(*) from video_comments where user_id = new.user_id and created_at > now() - interval '1 minute') > 10 then
      raise exception 'Çok hızlı yorum yapıyorsun.' using errcode = 'P0001';
    end if;
    update videos set comment_count = comment_count + 1 where id = new.video_id;
    return new;
  else
    update videos set comment_count = greatest(comment_count - 1, 0) where id = old.video_id;
    return old;
  end if;
end $$;
drop trigger if exists video_comments_count_ins on public.video_comments;
create trigger video_comments_count_ins before insert on public.video_comments
  for each row execute function public.tg_video_comment();
drop trigger if exists video_comments_count_del on public.video_comments;
create trigger video_comments_count_del after delete on public.video_comments
  for each row execute function public.tg_video_comment();

-- Şikâyet: 3 farklı şikâyette ya da çocuk istismarı şikâyetinde video gizlenir
create or replace function public.tg_video_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update videos set report_count = report_count + 1,
                    hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
   where id = new.video_id;
  return null;
end $$;
drop trigger if exists video_reports_apply on public.video_reports;
create trigger video_reports_apply after insert on public.video_reports
  for each row execute function public.tg_video_report();

-- İzlenme sayacı (giriş gerekmez; aynı tarayıcı tekrarını sayfa engeller)
create or replace function public.video_view(vid bigint) returns void
language sql security definer set search_path = public as $$
  update videos set views = views + 1 where id = vid and not hidden;
$$;
grant execute on function public.video_view(bigint) to anon, authenticated;

-- Dinî ve ayrılmış adlar video başlığında da kullanılamaz mı? Başlıklar serbest; yalnızca uzunluk denetlenir.

-- ---------------------------------------------------------------------
-- YÖNETİCİ İŞLEMLERİ
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.admin_log'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%action%' loop
    execute format('alter table public.admin_log drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('delete','ban','unban','video_science_ok','video_science_no','video_hide','video_show','video_delete'));

create or replace function public.admin_video_science(vid bigint, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update videos set sci_status = case when approve then 'approved' else 'rejected' end where id = vid;
  insert into admin_log (admin_id, action, target, reason)
    select auth.uid(), case when approve then 'video_science_ok' else 'video_science_no' end, 'video #' || vid || ' ' || left(title, 60), ''
      from videos where id = vid;
end $$;
create or replace function public.admin_video_hide(vid bigint, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update videos set hidden = hide where id = vid;
  insert into admin_log (admin_id, action, target, reason)
    select auth.uid(), case when hide then 'video_hide' else 'video_show' end, 'video #' || vid || ' ' || left(title, 60), ''
      from videos where id = vid;
end $$;
create or replace function public.admin_video_queue() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return json_build_object(
    'pending', coalesce((select json_agg(x order by x.created_at) from (
        select v.id, v.title, v.thumb_url, v.duration, v.created_at, p.username
          from videos v join profiles p on p.id = v.user_id
         where v.sci_status = 'pending' and not v.hidden limit 100) x), '[]'::json),
    'reports', coalesce((select json_agg(x order by x.created_at desc) from (
        select r.id, r.reason, r.note, r.created_at, rp.username as reporter,
               v.id as video_id, v.title, v.thumb_url, v.hidden, v.report_count, v.sci_status, p.username as author
          from video_reports r join videos v on v.id = r.video_id
          join profiles rp on rp.id = r.reporter join profiles p on p.id = v.user_id
         order by r.created_at desc limit 100) x), '[]'::json));
end $$;
create or replace function public.admin_video_dismiss(rid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  delete from video_reports where id = rid;
end $$;
revoke all on function public.admin_video_science(bigint, boolean), public.admin_video_hide(bigint, boolean),
  public.admin_video_queue(), public.admin_video_dismiss(bigint) from public, anon;
grant execute on function public.admin_video_science(bigint, boolean), public.admin_video_hide(bigint, boolean),
  public.admin_video_queue(), public.admin_video_dismiss(bigint) to authenticated;

-- Sunucu fonksiyonunun okuyup yazabileceği tablolar
grant select on public.bans, public.admins, public.profiles to service_role;
grant insert on public.admin_log to service_role;
