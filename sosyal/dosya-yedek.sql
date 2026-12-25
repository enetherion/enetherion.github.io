-- FOTOĞRAF ve VİDEO YEDEĞİ. Tekrar çalıştırılabilir. Kopyalamayı "dosya-yedek" sunucu fonksiyonu yapar (dosya-yedek-fonksiyon.ts).
-- Fotoğraf ve mesaj ekleri şifrelenip, videolar olduğu gibi Backblaze'deki gizli depoya kopyalanır. Kullanıcının sildiği dosya 25 gün sonra yedekten de gider.
create table if not exists public.dosya_yedek_ayar (
  id int primary key default 1 check (id = 1),
  cagri text not null,   -- fonksiyonu yalnızca bu parolayı bilen (gece işi) çalıştırabilir
  sifre text not null    -- fotoğrafları şifreleyen anahtar; her geceki şifreli veritabanı yedeğinin içinde de durur
);
insert into public.dosya_yedek_ayar (id, cagri, sifre) values (1,
  encode(sha256((gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text)::bytea), 'hex'),
  encode(sha256((gen_random_uuid()::text || gen_random_uuid()::text || gen_random_uuid()::text)::bytea), 'base64')) on conflict do nothing;
alter table public.dosya_yedek_ayar add column if not exists anon text;   -- projenin herkese açık eski tip anahtarı (panel > API Keys > Legacy > anon); fonksiyonun JWT doğrulaması açık kalsın diye elle yazılır
create table if not exists public.dosya_yedek (
  kaynak text not null, yol text not null, boyut bigint not null, tip text not null default '', sahip text, ozet text,
  yedeklendi timestamptz not null default now(), silindi timestamptz, primary key (kaynak, yol));
create table if not exists public.dosya_yedek_kos (id bigint generated always as identity primary key, ne timestamptz not null default now(), is_adi text not null, sonuc jsonb not null);
do $$ declare t text; begin
  foreach t in array array['dosya_yedek_ayar', 'dosya_yedek', 'dosya_yedek_kos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;

create or replace function public.dosya_yedek_kaynak() returns table (kaynak text, yol text, boyut bigint, tip text, sahip text)
language sql stable security definer set search_path = public as $$
  select o.bucket_id::text, o.name::text, coalesce((o.metadata->>'size')::bigint, 0), coalesce(o.metadata->>'mimetype', ''), o.owner_id::text
    from storage.objects o where o.bucket_id in ('media', 'avatars', 'dm', 'snapshots') and o.name not like '%.emptyFolderPlaceholder'
  union all select 'r2', v.video_key, v.size_bytes, 'video/mp4', v.user_id::text from videos v where v.video_key is not null
  union all select 'r2', v.thumb_key, 0, 'image/webp', v.user_id::text from videos v where v.thumb_key is not null;
$$;
-- Silinenleri işaretler; yedeği olmayanları ve süresi dolanları döndürür
create or replace function public.dosya_yedek_esitle() returns json
language plpgsql security definer set search_path = public as $$
begin
  create temp table if not exists _k (kaynak text, yol text, boyut bigint, tip text, sahip text) on commit drop;
  truncate _k; insert into _k select * from dosya_yedek_kaynak();
  update dosya_yedek d set silindi = now() where silindi is null and not exists (select 1 from _k k where k.kaynak = d.kaynak and k.yol = d.yol);
  update dosya_yedek d set silindi = null where silindi is not null and exists (select 1 from _k k where k.kaynak = d.kaynak and k.yol = d.yol);
  delete from dosya_yedek_kos where ne < now() - interval '60 days';
  return json_build_object(
    'bekleyen', (select coalesce(json_agg(x), '[]') from (select k.* from _k k where not exists (select 1 from dosya_yedek d where d.kaynak = k.kaynak and d.yol = k.yol) order by k.boyut limit 400) x),
    'silinecek', (select coalesce(json_agg(x), '[]') from (select kaynak, yol from dosya_yedek where silindi < now() - interval '25 days' limit 200) x),
    'bayt', (select coalesce(sum(boyut), 0) from dosya_yedek));
end $$;
create or replace function public.dosya_yedek_cagir(p jsonb) returns bigint
language sql security definer set search_path = public as $$
  select net.http_post(url := 'https://wjghqvuhbalyocxecqtz.supabase.co/functions/v1/dosya-yedek', body := p,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-yedek', (select cagri from dosya_yedek_ayar), 'Authorization', 'Bearer ' || coalesce((select anon from dosya_yedek_ayar), '')), timeout_milliseconds := 145000);
$$;
-- Yönetim ekranı için özet
create or replace function public.admin_yedek() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'yetki yok' using errcode = 'P0001'; end if;
  return json_build_object('yedekli', (select count(*) from dosya_yedek where silindi is null), 'bayt', (select coalesce(sum(boyut), 0) from dosya_yedek),
    'eksik', (select count(*) from dosya_yedek_kaynak() k where not exists (select 1 from dosya_yedek d where d.kaynak = k.kaynak and d.yol = k.yol)),
    'son', (select row_to_json(x) from (select ne, sonuc from dosya_yedek_kos where is_adi = 'yedekle' order by id desc limit 1) x),
    'sinama', (select row_to_json(x) from (select ne, sonuc from dosya_yedek_kos where is_adi = 'sina' order by id desc limit 1) x),
    'prova', (select row_to_json(x) from (select ne, sonuc from dosya_yedek_kos where is_adi = 'prova' order by id desc limit 1) x));
end $$;
revoke all on function public.dosya_yedek_kaynak(), public.dosya_yedek_esitle(), public.dosya_yedek_cagir(jsonb), public.admin_yedek() from public, anon, authenticated;
grant execute on function public.dosya_yedek_esitle() to service_role;
grant execute on function public.admin_yedek() to authenticated;

-- Her gece 00:00-00:50 (UTC) on dakikada bir: biten iş boş döner, uzun iş kaldığı yerden sürer. 01:10'da rastgele dosyalar açılıp aslıyla karşılaştırılır
select cron.schedule('dosya-yedek', '*/10 0 * * *', $$select public.dosya_yedek_cagir('{"a":"yedekle"}')$$);
select cron.schedule('dosya-yedek-sina', '10 1 * * *', $$select public.dosya_yedek_cagir('{"a":"sina"}')$$);
-- 01:20'de deneme dosyasıyla tam tur: yükle, yedekle, sil, geri getir, karşılaştır
select cron.schedule('dosya-yedek-prova', '20 1 * * *', $$select public.dosya_yedek_cagir('{"a":"prova"}')$$);
