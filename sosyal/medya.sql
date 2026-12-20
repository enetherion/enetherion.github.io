-- =====================================================================
-- Fizik Oyun Alanı · Fotoğraf ve video paylaşımı
-- kurulum.sql, yonetim.sql ve bildirim.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Dosyalar tarayıcıda küçültülür (fotoğraf en fazla 1600 px webp); video en fazla 25 MB.
-- =====================================================================

alter table public.posts add column if not exists media jsonb not null default '[]'::jsonb;

-- Gövde artık boş olabilir (yalnızca fotoğraf/video paylaşımı); boş gönderiyi tetikleyici engeller
do $$
declare c text;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.posts'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) like '%char_length(body)%' loop
    execute format('alter table public.posts drop constraint %I', c);
  end loop;
end $$;
alter table public.posts add constraint posts_body_len check (char_length(body) <= 500);

-- Medya listesini doğrula: en fazla 4 fotoğraf ya da tek video, yalnızca kendi klasöründen
create or replace function public.tg_post_media() returns trigger
language plpgsql set search_path = public as $$
declare
  m jsonb; n int; vids int := 0;
  pre text := new.user_id::text || '/';
begin
  if new.media is null then new.media := '[]'::jsonb; end if;
  if jsonb_typeof(new.media) <> 'array' then raise exception 'Geçersiz medya.'; end if;
  n := jsonb_array_length(new.media);
  if n > 4 then raise exception 'En fazla 4 fotoğraf paylaşabilirsin.' using errcode = 'P0001'; end if;
  for m in select value from jsonb_array_elements(new.media) loop
    if jsonb_typeof(m) <> 'object' or (m->>'type') is null or (m->>'type') not in ('image', 'video') then raise exception 'Geçersiz medya.'; end if;
    if (m->>'type') = 'video' then vids := vids + 1; end if;
    if (m->>'path') is null or (m->>'path') !~ ('^' || pre || '[0-9a-z_-]{4,40}\.(webp|jpg|png|mp4|webm|mov)$') then raise exception 'Geçersiz medya yolu.'; end if;
    if m ? 'poster' and (m->>'poster') !~ ('^' || pre || '[0-9a-z_-]{4,40}\.webp$') then raise exception 'Geçersiz kapak.'; end if;
    if (m->>'w') !~ '^[0-9]{2,5}$' or (m->>'h') !~ '^[0-9]{2,5}$' then raise exception 'Geçersiz boyut.'; end if;
    if exists (select 1 from jsonb_object_keys(m) k where k not in ('type', 'path', 'w', 'h', 'poster', 'dur')) then raise exception 'Geçersiz medya.'; end if;
  end loop;
  if vids > 0 and n > 1 then raise exception 'Video tek başına paylaşılır.' using errcode = 'P0001'; end if;
  if char_length(btrim(new.body)) = 0 and n = 0 and new.sim is null then raise exception 'Boş gönderi paylaşılamaz.' using errcode = 'P0001'; end if;
  if tg_op = 'INSERT' and n > 0 and (
       select count(*) from posts where user_id = new.user_id and jsonb_array_length(media) > 0
          and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Günlük fotoğraf/video sınırına ulaştın (10).' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists posts_media on public.posts;
create trigger posts_media before insert or update of media, body on public.posts
  for each row execute function public.tg_post_media();

-- Depolama alanı: herkes okuyabilir, herkes yalnızca kendi klasörüne yükler
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 26214400,
        array['image/webp', 'image/jpeg', 'image/png', 'video/mp4', 'video/webm', 'video/quicktime'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
                               allowed_mime_types = excluded.allowed_mime_types;

-- Bugün yüklenen dosya sayısı (politika içinde aynı tabloyu okumak için)
create or replace function public.media_uploads_today() returns int
language sql stable security definer set search_path = storage, public as $$
  select count(*)::int from storage.objects
   where bucket_id = 'media' and owner = auth.uid() and created_at > now() - interval '1 day';
$$;
revoke all on function public.media_uploads_today() from public, anon;
grant execute on function public.media_uploads_today() to authenticated;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select using (bucket_id = 'media');
drop policy if exists media_insert on storage.objects;
create policy media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text
              and not public.is_banned() and public.media_uploads_today() < 40);
drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'media' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));
