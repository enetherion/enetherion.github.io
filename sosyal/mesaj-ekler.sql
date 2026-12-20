-- Fizik Oyun Alanı · mesaj ekleri (fotoğraf, video, GIF, çıkartma, simülasyon, anket) ve yeni sınırlar
-- mesaj.sql'den SONRA çalıştırılır; tekrar çalıştırmak güvenlidir.
-- Mesaj dosyaları HERKESE AÇIK DEĞİL: "dm" deposundaki dosyayı yalnızca o sohbetin iki tarafı açabilir.

-- ---------------------------------------------------------------------
-- MESAJ TÜRÜ ve EK VERİSİ
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists kind text not null default 'text';
alter table public.messages add column if not exists data jsonb;
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check
  check (kind in ('text','image','video','gif','sticker','sim','poll'));
-- Metin sınırı 1000 → 4000; ekli mesajlarda metin boş olabilir
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.messages'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%char_length(body)%' loop
    execute format('alter table public.messages drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.messages add constraint messages_body_len check (char_length(body) <= 4000);

create or replace function public.dm_path_ok(p text, conv bigint) returns boolean
language plpgsql immutable as $$
begin
  return p ~ ('^' || conv || '/[0-9a-z_-]{4,40}\.(webp|jpg|gif|mp4|webm|mov)$');
end $$;

-- Ek verisini doğrula: yalnızca bilinen alanlar, yalnızca bu sohbetin klasöründeki dosyalar
create or replace function public.dm_data_ok(k text, d jsonb, conv bigint) returns boolean
language plpgsql immutable as $$
declare it jsonb; n int;
begin
  if k = 'text' then return d is null; end if;
  if d is null or jsonb_typeof(d) <> 'object' then return false; end if;
  if k = 'image' then
    if jsonb_typeof(d->'items') <> 'array' then return false; end if;
    n := jsonb_array_length(d->'items'); if n < 1 or n > 4 then return false; end if;
    for it in select * from jsonb_array_elements(d->'items') loop
      if not dm_path_ok(it->>'path', conv) or (it->>'path') !~ '\.(webp|jpg)$' then return false; end if;
    end loop;
    return (select count(*) from jsonb_object_keys(d)) = 1;
  elsif k = 'video' then
    return dm_path_ok(d->>'path', conv) and (d->>'path') ~ '\.(mp4|webm|mov)$'
       and (d->>'poster' is null or (dm_path_ok(d->>'poster', conv) and (d->>'poster') ~ '\.webp$'))
       and coalesce((d->>'dur')::numeric, 0) <= 91;
  elsif k = 'gif' then
    -- Ya cihazdan yüklenen GIF (gizli depoda) ya da KLIPY aramasından gelen GIF bağlantısı
    if d ? 'url' then
      return char_length(d->>'url') <= 400
         and (d->>'url') ~ '^https://static[0-9]?\.klipy\.com/[^[:space:]"''<>]+$'
         and (select count(*) from jsonb_object_keys(d) k2 where k2 not in ('url','w','h')) = 0;
    end if;
    return dm_path_ok(d->>'path', conv) and (d->>'path') ~ '\.gif$';
  elsif k = 'sticker' then
    return (d->>'id') in ('eureka','roket','atom','elma','karadelik','saturn','dna','teleskop','mikroskop','miknatis',
                          'simsek','dunya','alkis','kalp','dusunce','kahkaha','vay','tamam','uyku','yildiz')
       and (select count(*) from jsonb_object_keys(d)) = 1;
  elsif k = 'sim' then
    return (d->>'sim') in ('cift-sarkac','yorunge','dalgalar','elektrik','gaz','optik','kuantum','gorelilik','ruzgar',
                           'devre','manyetizma','roket','karadelik','ses')
       and (d->>'url' is null or (char_length(d->>'url') <= 1500
            and (d->>'url') ~ ('^/' || (d->>'sim') || '/(\?[^<>"''\s]*)?$')));
  elsif k = 'poll' then
    if jsonb_typeof(d->'opts') <> 'array' then return false; end if;
    n := jsonb_array_length(d->'opts'); if n < 2 or n > 6 then return false; end if;
    if char_length(coalesce(d->>'q','')) not between 1 and 200 then return false; end if;
    for it in select * from jsonb_array_elements(d->'opts') loop
      if jsonb_typeof(it) <> 'string' or char_length(btrim(it #>> '{}')) not between 1 and 80 then return false; end if;
    end loop;
    return (select count(*) from jsonb_object_keys(d)) = 2;
  end if;
  return false;
end $$;

-- Gönderim kontrolü: yeni sınırlar (günde 2000 mesaj) ve ek doğrulama
create or replace function public.tg_message_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  select case when c.a = new.sender then c.b else c.a end into other from conversations c where c.id = new.conv_id;
  if other is null then raise exception 'Sohbet bulunamadı.' using errcode = 'P0001'; end if;
  if not can_message(other) then
    raise exception 'Bu kişiye mesaj gönderemezsin.' using errcode = 'P0001';
  end if;
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 day') >= 2000 then
    raise exception 'Günlük mesaj sınırına ulaştın.' using errcode = 'P0001';
  end if;
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'Çok hızlı mesaj gönderiyorsun, biraz yavaşla.' using errcode = 'P0001';
  end if;
  new.body := btrim(coalesce(new.body, ''));
  new.kind := coalesce(new.kind, 'text');
  if new.kind = 'text' and new.body = '' then raise exception 'Boş mesaj gönderilemez.' using errcode = 'P0001'; end if;
  if not dm_data_ok(new.kind, new.data, new.conv_id) then
    raise exception 'Ek geçersiz.' using errcode = 'P0001';
  end if;
  new.created_at := now(); new.read_at := null; new.hidden := false; new.report_count := 0;
  return new;
end $$;

-- Okundu işaretinden başka alan değişmez (tür ve ek dahil)
create or replace function public.tg_message_update_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.body := old.body; new.sender := old.sender; new.conv_id := old.conv_id; new.created_at := old.created_at;
    new.hidden := old.hidden; new.report_count := old.report_count; new.kind := old.kind; new.data := old.data;
  end if;
  return new;
end $$;

-- Sohbet listesindeki özet: ekler için kısa etiket
create or replace function public.tg_message_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid; prev text;
begin
  prev := case new.kind
    when 'image' then '📷 ' when 'video' then '🎬 ' when 'gif' then '🎞️ GIF '
    when 'sticker' then '😺 ' when 'sim' then '🧪 ' when 'poll' then '📊 ' || coalesce(new.data->>'q','') || ' '
    else '' end || new.body;
  update conversations set last_at = new.created_at, last_body = left(btrim(prev), 80), last_sender = new.sender
   where id = new.conv_id returning case when a = new.sender then b else a end into other;
  delete from notifications where user_id = other and actor_id = new.sender and kind = 'message' and not read;
  insert into notifications (user_id, actor_id, kind) values (other, new.sender, 'message');
  return null;
end $$;

-- Yeni sohbet sınırı 20 → 50
create or replace function public.start_conversation(target uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid bigint;
begin
  select id into cid from conversations where a = least(me, target) and b = greatest(me, target);
  if cid is not null then return cid; end if;
  if not can_message(target) then
    raise exception 'Bu kişiye mesaj gönderemezsin.' using errcode = 'P0001';
  end if;
  if (select count(*) from conversations where created_by = me and created_at > now() - interval '1 day') >= 50 then
    raise exception 'Bugün çok fazla yeni sohbet başlattın. Yarın tekrar dene.' using errcode = 'P0001';
  end if;
  insert into conversations (a, b, created_by) values (least(me, target), greatest(me, target), me)
    on conflict (a, b) do nothing returning id into cid;
  if cid is null then select id into cid from conversations where a = least(me, target) and b = greatest(me, target); end if;
  return cid;
end $$;

-- ---------------------------------------------------------------------
-- ANKET OYLARI
-- ---------------------------------------------------------------------
create table if not exists public.dm_votes (
  message_id bigint not null references public.messages(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  opt        int not null check (opt between 0 and 5),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.dm_votes enable row level security;
revoke all on public.dm_votes from anon, authenticated;
grant select, insert, update, delete on public.dm_votes to authenticated;
grant all on public.dm_votes to service_role;

create or replace function public.dm_vote_ok(mid bigint, o int) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages m where m.id = mid and m.kind = 'poll' and not m.hidden
                   and public.is_participant(m.conv_id) and o < jsonb_array_length(m.data->'opts'));
$$;
grant execute on function public.dm_vote_ok(bigint, int) to authenticated;

drop policy if exists dm_votes_read on public.dm_votes;
create policy dm_votes_read on public.dm_votes for select to authenticated
  using (exists (select 1 from messages m where m.id = message_id and public.is_participant(m.conv_id)));
drop policy if exists dm_votes_write on public.dm_votes;
create policy dm_votes_write on public.dm_votes for insert to authenticated
  with check (user_id = auth.uid() and public.dm_vote_ok(message_id, opt));
drop policy if exists dm_votes_change on public.dm_votes;
create policy dm_votes_change on public.dm_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.dm_vote_ok(message_id, opt));
drop policy if exists dm_votes_remove on public.dm_votes;
create policy dm_votes_remove on public.dm_votes for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- GİZLİ DOSYA DEPOSU "dm": klasör adı sohbet numarası; yalnızca iki taraf okuyabilir
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('dm', 'dm', false, 26214400,
        array['image/webp','image/jpeg','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.dm_file_conv(name text) returns bigint
language plpgsql immutable as $$
begin
  if split_part(name, '/', 1) ~ '^[0-9]{1,18}$' then return split_part(name, '/', 1)::bigint; end if;
  return null;
end $$;

drop policy if exists dm_files_read on storage.objects;
create policy dm_files_read on storage.objects for select to authenticated
  using (bucket_id = 'dm' and public.is_participant(public.dm_file_conv(name)));
drop policy if exists dm_files_upload on storage.objects;
create policy dm_files_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'dm' and owner = auth.uid() and not public.is_banned()
              and public.is_participant(public.dm_file_conv(name))
              and name ~ '^[0-9]{1,18}/[0-9a-z_-]{4,40}\.(webp|jpg|gif|mp4|webm|mov)$');
drop policy if exists dm_files_delete on storage.objects;
create policy dm_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'dm' and (owner = auth.uid() or public.is_admin()));

-- ---------------------------------------------------------------------
-- CANLI GÜNCELLEME (anket oyları)
-- ---------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.dm_votes; exception when duplicate_object then null; end;
end $$;
