-- Enetherion · engelleme, uygunsuz söz süzgeci, düzenleme, hata bildirimi, yetki sıkılaştırma. Tekrar çalıştırılabilir.

-- 1) ENGELLEME: engellediğim kişinin gönderi, yorum ve videolarını görmem; o da bana yorum/beğeni/takip yapamaz
create or replace function public.beni_engelledi(kisi uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from user_blocks where blocker = kisi and blocked = auth.uid());
$$;
revoke all on function public.beni_engelledi(uuid) from public, anon;
grant execute on function public.beni_engelledi(uuid) to authenticated;
do $$
declare x text;
begin
  foreach x in array array['posts','comments','videos','video_comments'] loop
    execute format('drop policy if exists %I on public.%I', x || '_engelli', x);
    execute format('create policy %I on public.%I as restrictive for select to authenticated using (user_id = (select auth.uid()) or user_id not in (select b.blocked from public.user_blocks b where b.blocker = (select auth.uid())) or (select public.is_admin()))', x || '_engelli', x);
  end loop;
end $$;
drop policy if exists comments_engel_yaz on public.comments;
create policy comments_engel_yaz on public.comments as restrictive for insert to authenticated
  with check (not exists (select 1 from public.posts p where p.id = post_id and public.beni_engelledi(p.user_id)));
drop policy if exists likes_engel_yaz on public.likes;
create policy likes_engel_yaz on public.likes as restrictive for insert to authenticated
  with check (not exists (select 1 from public.posts p where p.id = post_id and public.beni_engelledi(p.user_id)));
drop policy if exists video_comments_engel_yaz on public.video_comments;
create policy video_comments_engel_yaz on public.video_comments as restrictive for insert to authenticated
  with check (not exists (select 1 from public.videos v where v.id = video_id and public.beni_engelledi(v.user_id)));
drop policy if exists follows_engel_yaz on public.follows;
create policy follows_engel_yaz on public.follows as restrictive for insert to authenticated
  with check (not public.beni_engelledi(followee));
create or replace function public.tg_engel_takip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (follower = new.blocker and followee = new.blocked) or (follower = new.blocked and followee = new.blocker);
  return null;
end $$;
drop trigger if exists user_blocks_takip on public.user_blocks;
create trigger user_blocks_takip after insert on public.user_blocks for each row execute function public.tg_engel_takip();

-- 2) UYGUNSUZ SÖZ SÜZGECİ: herkese açık metinler ve grup sohbetleri (özel mesajlar okunmaz)
-- Yalnızca ağır sözler; sözcük başından bakılır ki "sık sık", "sikke", "(aq)" gibi masum yazılar takılmasın.
create or replace function public.uygunsuz_mu(t text) returns boolean
language sql immutable set search_path = public as $$
  select regexp_replace(translate(lower(replace(replace(coalesce(t, ''), 'İ', 'i'), '_', ' ')), '@$0', 'aso'), '([a-zçğıöşü])\1{2,}', '\1', 'g') ~
    ('\m(siktir|sikey[iı]m|siker[iı]m|sikik|sikiş|sikecem|sikeceğ|amcık|amına|amınako|aminako|amk\M|orospu|oruspu|orosbu|piç\M|piçi|piçler|yarrak|yarrağ|dalyarak|götveren|götlek|kahpe|kaltak|ibne\M|ibneler|puşt|pezevenk|gavat|taşşa|'
     || 'motherfuck|fuck|nigger|nigga|faggot|cunt\M|cunts\M|bitch|whore|slut\M|sluts\M|asshole|dickhead|porno|porn\M|kill yourself)');
$$;
create or replace function public.tg_uygunsuz() returns trigger
language plpgsql security definer set search_path = public as $$
declare y jsonb := to_jsonb(new); e jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else '{}' end; a text;
begin
  if tg_table_name = 'messages' and not exists (select 1 from conversations c where c.id = (y->>'conv_id')::bigint and c.group_id is not null) then return new; end if;
  foreach a in array tg_argv loop
    if (y->>a) is distinct from (e->>a) and uygunsuz_mu(y->>a) then
      raise exception 'Bu yazıda uygunsuz bir söz var. Düzeltip yeniden dene. / This text contains offensive language.' using errcode = 'P0001';
    end if;
  end loop;
  return new;
end $$;
do $$
declare r record;
begin
  for r in select * from (values ('posts','''body'''), ('comments','''body'''), ('video_comments','''body'''), ('messages','''body'''),
      ('videos','''title'',''description'''), ('groups','''name'',''description'''), ('profiles','''username'',''display_name'',''bio''')) v(tab, al) loop
    execute format('drop trigger if exists %I on public.%I', r.tab || '_uygunsuz', r.tab);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.tg_uygunsuz(%s)', r.tab || '_uygunsuz', r.tab, r.al);
  end loop;
end $$;

-- 3) DÜZENLEME: mesaj 15 dakika, gönderi her zaman; şikâyet edilmiş ya da gizlenmiş olan düzenlenemez
alter table public.messages add column if not exists edited_at timestamptz;
alter table public.posts add column if not exists edited_at timestamptz;
create or replace function public.tg_message_update_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.body := old.body; new.sender := old.sender; new.conv_id := old.conv_id; new.created_at := old.created_at;
    new.hidden := old.hidden; new.report_count := old.report_count; new.kind := old.kind; new.data := old.data; new.edited_at := old.edited_at;
  end if;
  return new;
end $$;
create or replace function public.mesaj_duzenle(p_id bigint, p_body text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare m messages%rowtype; metin text := btrim(coalesce(p_body, '')); z timestamptz := now();
begin
  select * into m from messages where id = p_id for update;
  if not found or m.sender is distinct from auth.uid() or not is_participant(m.conv_id) or is_banned() then raise exception 'Mesaj bulunamadı.' using errcode = 'P0001'; end if;
  if m.kind <> 'text' or m.hidden or m.report_count > 0 then raise exception 'Bu mesaj düzenlenemez.' using errcode = 'P0001'; end if;
  if m.created_at < now() - interval '15 minutes' then raise exception 'Mesajlar ilk 15 dakika içinde düzenlenebilir.' using errcode = 'P0001'; end if;
  if metin = '' or char_length(metin) > 4000 then raise exception 'Mesaj boş ya da çok uzun.' using errcode = 'P0001'; end if;
  update messages set body = metin, edited_at = z where id = p_id;
  if not exists (select 1 from messages where conv_id = m.conv_id and id > p_id) then update conversations set last_body = left(metin, 80) where id = m.conv_id; end if;
  return z;
end $$;
create or replace function public.gonderi_duzenle(p_id bigint, p_body text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare p posts%rowtype; z timestamptz := now();
begin
  select * into p from posts where id = p_id for update;
  if not found or p.user_id is distinct from auth.uid() or is_banned() then raise exception 'Gönderi bulunamadı.' using errcode = 'P0001'; end if;
  if p.hidden or p.report_count > 0 then raise exception 'Bu gönderi düzenlenemez.' using errcode = 'P0001'; end if;
  update posts set body = btrim(coalesce(p_body, '')), edited_at = z where id = p_id;
  return z;
end $$;
revoke all on function public.mesaj_duzenle(bigint, text), public.gonderi_duzenle(bigint, text) from public, anon;
grant execute on function public.mesaj_duzenle(bigint, text), public.gonderi_duzenle(bigint, text) to authenticated;

-- 4) HATA BİLDİRİMİ: kimden geldiği tutulmaz; aynı hata tek satırda sayılır, 30 gün sonra silinir
create table if not exists public.hata_kaydi (
  ozet text primary key, yer text not null, surum text not null, sayfa text not null, mesaj text not null,
  kez int not null default 1, ilk timestamptz not null default now(), son timestamptz not null default now());
alter table public.hata_kaydi enable row level security;
revoke all on public.hata_kaydi from anon, authenticated;
grant all on public.hata_kaydi to service_role;
create or replace function public.hata_bildir(p_yer text, p_surum text, p_sayfa text, p_mesaj text) returns void
language plpgsql security definer set search_path = public as $$
declare y text := case when p_yer = 'uygulama' then 'uygulama' else 'site' end; s text := left(coalesce(p_surum, ''), 20); g text := left(split_part(split_part(coalesce(p_sayfa, ''), '?', 1), '#', 1), 80);
        m text := left(regexp_replace(regexp_replace(coalesce(p_mesaj, ''), '[^[:space:]]+@[^[:space:]]+', '(e-posta)', 'g'), '\?[^[:space:])]*', '', 'g'), 300); o text;
begin
  if btrim(m) = '' then return; end if;
  o := md5(y || s || g || m);
  update hata_kaydi set kez = kez + 1, son = now() where ozet = o;
  if found then return; end if;
  delete from hata_kaydi where son < now() - interval '30 days';
  if (select count(*) from hata_kaydi where ilk > now() - interval '1 day') >= 200 then return; end if;
  insert into hata_kaydi (ozet, yer, surum, sayfa, mesaj) values (o, y, s, g, m) on conflict (ozet) do nothing;
end $$;
grant execute on function public.hata_bildir(text, text, text, text) to anon, authenticated;
create or replace function public.admin_hatalar() returns json
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'yetki yok' using errcode = 'P0001'; end if;
  return (select coalesce(json_agg(h), '[]') from (select yer, surum, sayfa, mesaj, kez, son from hata_kaydi order by son desc limit 50) h);
end $$;
revoke all on function public.admin_hatalar() from public, anon;
grant execute on function public.admin_hatalar() to authenticated;

-- 5) YETKİLER: tetikleyiciler dışarıdan çağrılamaz; arama yolu sabit; başkasının klasörü listelenemez
do $$
declare f record;
begin
  for f in select p.oid::regprocedure::text ad from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prorettype = 'trigger'::regtype loop
    execute 'revoke all on function ' || f.ad || ' from public, anon, authenticated';
  end loop;
  for f in select p.oid::regprocedure::text ad from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname in ('tg_post_guard','tg_comment_guard','dm_path_ok','dm_data_ok','dm_file_conv','tg_profile_consent_guard') loop
    execute 'alter function ' || f.ad || ' set search_path = public';
  end loop;
end $$;
revoke all on function public.dm_react_ok(bigint), public.dm_vote_ok(bigint, int) from public, anon;
grant execute on function public.dm_react_ok(bigint), public.dm_vote_ok(bigint, int) to authenticated;
do $$
declare k text;
begin
  foreach k in array array['avatars','media','snapshots'] loop
    execute format('drop policy if exists %I on storage.objects', k || '_read');
    execute format('create policy %I on storage.objects for select to authenticated using (bucket_id = %L and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.is_admin())))', k || '_read', k);
  end loop;
end $$;
