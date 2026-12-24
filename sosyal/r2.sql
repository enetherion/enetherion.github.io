-- Video deposu Cloudflare R2'ye taşınırken: adres kuralı iki depoyu da kabul eder. Veri değişmez.
begin;
alter table public.videos drop constraint if exists videos_video_url_check, drop constraint if exists videos_thumb_url_check;
alter table public.videos
  add constraint videos_video_url_check check (video_url ~ '^https://[a-z0-9.-]+\.(backblazeb2\.com|r2\.cloudflarestorage\.com)/[A-Za-z0-9/_.-]+$'),
  add constraint videos_thumb_url_check check (thumb_url is null or thumb_url ~ '^https://[a-z0-9.-]+\.(backblazeb2\.com|r2\.cloudflarestorage\.com)/[A-Za-z0-9/_.-]+$');
commit;
