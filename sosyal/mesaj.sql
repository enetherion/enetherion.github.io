-- Fizik Oyun Alanı · özel mesajlaşma (DM)
-- Güvenlik ilkeleri:
--  * Mesajları yalnızca sohbetin iki tarafı görebilir; yöneticiler bile yalnızca ŞİKÂYET EDİLEN mesajı görür.
--  * Kimin ilk mesajı atabileceğini kullanıcı seçer: herkes / takip ettiklerim (varsayılan) / kimse.
--  * Engellenen kişi mesaj atamaz. Yönetimce engellenen hesap mesaj atamaz.
--  * Günlük sınırlar: 300 mesaj, 20 yeni sohbet.
-- Supabase SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak güvenlidir.

-- ---------------------------------------------------------------------
-- MESAJ İZNİ ve KİŞİ ENGELLEME
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists dm_policy text not null default 'following';
alter table public.profiles drop constraint if exists profiles_dm_policy_check;
alter table public.profiles add constraint profiles_dm_policy_check check (dm_policy in ('everyone','following','nobody'));

create table if not exists public.user_blocks (
  blocker    uuid not null references public.profiles(id) on delete cascade,
  blocked    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.user_blocks enable row level security;
revoke all on public.user_blocks from anon, authenticated;
grant select, insert, delete on public.user_blocks to authenticated;
drop policy if exists user_blocks_own on public.user_blocks;
create policy user_blocks_own on public.user_blocks for all to authenticated
  using (blocker = auth.uid()) with check (blocker = auth.uid());

-- ---------------------------------------------------------------------
-- SOHBETLER ve MESAJLAR
-- ---------------------------------------------------------------------
create table if not exists public.conversations (
  id          bigint generated always as identity primary key,
  a           uuid not null references public.profiles(id) on delete cascade,
  b           uuid not null references public.profiles(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  last_at     timestamptz not null default now(),
  last_body   text not null default '',
  last_sender uuid,
  check (a < b),
  unique (a, b)
);
create index if not exists conversations_a on public.conversations (a, last_at desc);
create index if not exists conversations_b on public.conversations (b, last_at desc);

create table if not exists public.messages (
  id           bigint generated always as identity primary key,
  conv_id      bigint not null references public.conversations(id) on delete cascade,
  sender       uuid not null references public.profiles(id) on delete cascade,
  body         text not null check (char_length(body) between 1 and 1000),
  created_at   timestamptz not null default now(),
  read_at      timestamptz,
  hidden       boolean not null default false,
  report_count int not null default 0
);
create index if not exists messages_conv on public.messages (conv_id, id desc);
create index if not exists messages_unread on public.messages (conv_id) where read_at is null;

alter table public.conversations enable row level security;
alter table public.messages enable row level security;
revoke all on public.conversations, public.messages from anon, authenticated;
grant select on public.conversations to authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;
grant all on public.conversations, public.messages, public.user_blocks to service_role;

create or replace function public.is_participant(conv bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations c where c.id = conv and auth.uid() in (c.a, c.b));
$$;

-- Bu kişiye mesaj atabilir miyim?
create or replace function public.can_message(target uuid) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid(); pol text;
begin
  if me is null or target is null or me = target then return false; end if;
  if is_banned() then return false; end if;
  if not exists (select 1 from profiles where id = me) then return false; end if;
  if exists (select 1 from user_blocks where (blocker = target and blocked = me) or (blocker = me and blocked = target)) then
    return false;
  end if;
  if is_admin() then return true; end if;
  select dm_policy into pol from profiles where id = target;
  if pol is null then return false; end if;
  -- Karşı taraf bana daha önce yazdıysa yanıt verebilirim
  if exists (select 1 from conversations c join messages m on m.conv_id = c.id
             where c.a = least(me, target) and c.b = greatest(me, target) and m.sender = target) then
    return true;
  end if;
  if pol = 'everyone' then return true; end if;
  if pol = 'following' then return exists (select 1 from follows where follower = target and followee = me); end if;
  return false;
end $$;

drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations for select to authenticated using (auth.uid() in (a, b));

drop policy if exists messages_read on public.messages;
create policy messages_read on public.messages for select to authenticated
  using (public.is_participant(conv_id) and (not hidden or sender = auth.uid()));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
  with check (sender = auth.uid() and public.is_participant(conv_id) and not public.is_banned());
drop policy if exists messages_mark_read on public.messages;
create policy messages_mark_read on public.messages for update to authenticated
  using (public.is_participant(conv_id) and sender <> auth.uid())
  with check (public.is_participant(conv_id) and sender <> auth.uid());
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated
  using (sender = auth.uid() or public.is_admin());

-- Sohbet başlat (varsa mevcut olanı döndürür)
create or replace function public.start_conversation(target uuid) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); cid bigint;
begin
  select id into cid from conversations where a = least(me, target) and b = greatest(me, target);
  if cid is not null then return cid; end if;
  if not can_message(target) then
    raise exception 'Bu kişiye mesaj gönderemezsin.' using errcode = 'P0001';
  end if;
  if (select count(*) from conversations where created_by = me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'Bugün çok fazla yeni sohbet başlattın. Yarın tekrar dene.' using errcode = 'P0001';
  end if;
  insert into conversations (a, b, created_by) values (least(me, target), greatest(me, target), me)
    on conflict (a, b) do nothing returning id into cid;
  if cid is null then select id into cid from conversations where a = least(me, target) and b = greatest(me, target); end if;
  return cid;
end $$;
revoke all on function public.start_conversation(uuid), public.can_message(uuid), public.is_participant(bigint) from public, anon;
grant execute on function public.start_conversation(uuid), public.can_message(uuid), public.is_participant(bigint) to authenticated;

-- Mesaj gönderilmeden önce: izin, engel ve sınır kontrolü; kullanıcı alanları elle ayarlayamaz
create or replace function public.tg_message_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  select case when c.a = new.sender then c.b else c.a end into other from conversations c where c.id = new.conv_id;
  if other is null then raise exception 'Sohbet bulunamadı.' using errcode = 'P0001'; end if;
  if not can_message(other) then
    raise exception 'Bu kişiye mesaj gönderemezsin.' using errcode = 'P0001';
  end if;
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 day') >= 300 then
    raise exception 'Günlük mesaj sınırına ulaştın.' using errcode = 'P0001';
  end if;
  new.body := btrim(new.body);
  new.created_at := now(); new.read_at := null; new.hidden := false; new.report_count := 0;
  return new;
end $$;
drop trigger if exists messages_guard on public.messages;
create trigger messages_guard before insert on public.messages
  for each row execute function public.tg_message_guard();

-- Okundu işaretinden başka hiçbir alan değiştirilemez
create or replace function public.tg_message_update_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.body := old.body; new.sender := old.sender; new.conv_id := old.conv_id; new.created_at := old.created_at;
    new.hidden := old.hidden; new.report_count := old.report_count;
  end if;
  return new;
end $$;
drop trigger if exists messages_update_guard on public.messages;
create trigger messages_update_guard before update on public.messages
  for each row execute function public.tg_message_update_guard();

-- Gönderildikten sonra: sohbet özetini güncelle, alıcıya bildirim (aynı kişiden okunmamış tek bildirim)
create or replace function public.tg_message_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid;
begin
  update conversations set last_at = new.created_at, last_body = left(new.body, 80), last_sender = new.sender
   where id = new.conv_id returning case when a = new.sender then b else a end into other;
  delete from notifications where user_id = other and actor_id = new.sender and kind = 'message' and not read;
  insert into notifications (user_id, actor_id, kind) values (other, new.sender, 'message');
  return null;
end $$;
drop trigger if exists messages_after on public.messages;
create trigger messages_after after insert on public.messages
  for each row execute function public.tg_message_after();

-- ---------------------------------------------------------------------
-- BİLDİRİM TÜRÜ: 'message'
-- ---------------------------------------------------------------------
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.notifications'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%kind%' loop
    execute format('alter table public.notifications drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('like', 'comment', 'follow', 'message'));

-- ---------------------------------------------------------------------
-- MESAJ ŞİKÂYETİ: yalnızca sohbetin karşı tarafı şikâyet edebilir; şikâyet edilen mesaj gizlenir
-- ---------------------------------------------------------------------
alter table public.reports add column if not exists message_id bigint references public.messages(id) on delete cascade;
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.reports'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%post_id IS NULL%' loop
    execute format('alter table public.reports drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.reports drop constraint if exists reports_one_target;
alter table public.reports add constraint reports_one_target check (num_nonnulls(post_id, comment_id, message_id) = 1);
create unique index if not exists reports_once_message on public.reports (reporter, message_id) where message_id is not null;

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert with check (
  auth.uid() = reporter and (
    message_id is null or exists (select 1 from messages m
      where m.id = message_id and public.is_participant(m.conv_id) and m.sender <> auth.uid())));

create or replace function public.tg_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.post_id is not null then
    update posts set report_count = report_count + 1,
                     hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.post_id;
  elsif new.comment_id is not null then
    update comments set report_count = report_count + 1,
                        hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.comment_id;
  else
    update messages set report_count = report_count + 1, hidden = true where id = new.message_id;
  end if;
  return null;
end $$;

create or replace function public.admin_reports() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select json_agg(r order by r.created_at desc) from (
      select rp.id, rp.reason, rp.note, rp.created_at,
             rep.username as reporter,
             rp.post_id, rp.comment_id, rp.message_id,
             coalesce(p.body, c.body, m.body) as body,
             coalesce(p.hidden, c.hidden, m.hidden) as hidden,
             coalesce(p.report_count, c.report_count, m.report_count) as report_count,
             au.id as author_id, au.username as author,
             exists (select 1 from bans b where b.user_id = au.id) as author_banned
        from reports rp
        join profiles rep on rep.id = rp.reporter
        left join posts p on p.id = rp.post_id
        left join comments c on c.id = rp.comment_id
        left join messages m on m.id = rp.message_id
        left join profiles au on au.id = coalesce(p.user_id, c.user_id, m.sender)
       limit 200
    ) r), '[]'::json);
end $$;

-- ---------------------------------------------------------------------
-- CANLI GÜNCELLEME
-- ---------------------------------------------------------------------
do $$
begin
  begin alter publication supabase_realtime add table public.messages; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.conversations; exception when duplicate_object then null; end;
end $$;
