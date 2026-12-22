-- =====================================================================
-- Enetherion · Sohbet: yanıt, emoji tepkisi, çevrim içi / son görülme
-- Supabase SQL Editor'de bir kez çalıştırılır; tekrar çalıştırmak güvenlidir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1) BELİRLİ BİR MESAJA YANIT
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists reply_to bigint references public.messages(id) on delete set null;

-- Yanıtlanan mesaj aynı sohbette olmalı (başka sohbetten içerik sızmasın)
create or replace function public.tg_reply_same_conv() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.reply_to is not null and not exists (
       select 1 from messages m where m.id = new.reply_to and m.conv_id = new.conv_id) then
    new.reply_to := null;
  end if;
  return new;
end $$;
drop trigger if exists messages_reply_same_conv on public.messages;
create trigger messages_reply_same_conv before insert on public.messages
  for each row execute function public.tg_reply_same_conv();

-- ---------------------------------------------------------------------
-- 2) EMOJİ TEPKİLERİ (kişi başı mesaj başına bir tepki; yeniden seçince değişir)
-- ---------------------------------------------------------------------
create table if not exists public.dm_reactions (
  message_id bigint not null references public.messages(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  emoji      text not null check (emoji in ('👍','❤️','😂','😮','😢','🙏','🔥','🤯','👏','🧪')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
alter table public.dm_reactions enable row level security;
revoke all on public.dm_reactions from anon, authenticated;
grant select, insert, update, delete on public.dm_reactions to authenticated;
grant all on public.dm_reactions to service_role;

create or replace function public.dm_react_ok(mid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from messages m where m.id = mid and not m.hidden and public.is_participant(m.conv_id));
$$;
grant execute on function public.dm_react_ok(bigint) to authenticated;

drop policy if exists dm_reactions_read on public.dm_reactions;
create policy dm_reactions_read on public.dm_reactions for select to authenticated
  using (exists (select 1 from messages m where m.id = message_id and public.is_participant(m.conv_id)));
drop policy if exists dm_reactions_write on public.dm_reactions;
create policy dm_reactions_write on public.dm_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.dm_react_ok(message_id) and not public.is_banned());
drop policy if exists dm_reactions_change on public.dm_reactions;
create policy dm_reactions_change on public.dm_reactions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and public.dm_react_ok(message_id));
drop policy if exists dm_reactions_remove on public.dm_reactions;
create policy dm_reactions_remove on public.dm_reactions for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- 3) ÇEVRİM İÇİ / SON GÖRÜLME
--    last_seen herkese açık DEĞİL: yalnızca seninle sohbeti olan kişiler görür
--    ve kişi "çevrim içi durumumu göster" ayarını kapatabilir (kapatan da başkasınınkini göremez).
-- ---------------------------------------------------------------------
create table if not exists public.presence (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);
alter table public.presence enable row level security;
revoke all on public.presence from anon, authenticated;
grant all on public.presence to service_role;

alter table public.profiles add column if not exists show_online boolean not null default true;

-- Sitede açıkken her dakika çağrılır
create or replace function public.touch_presence() returns void
language sql security definer set search_path = public as $$
  insert into presence (user_id, last_seen) values (auth.uid(), now())
  on conflict (user_id) do update set last_seen = excluded.last_seen
  where presence.last_seen < now() - interval '30 seconds';
$$;
revoke all on function public.touch_presence() from public, anon;
grant execute on function public.touch_presence() to authenticated;

-- Karşı tarafın son görülmesi (yalnızca aranızda sohbet varsa ve ikiniz de paylaşıyorsanız)
create or replace function public.chat_presence(target uuid) returns timestamptz
language sql stable security definer set search_path = public as $$
  select p.last_seen from presence p
  join profiles t on t.id = p.user_id and t.show_online
  join profiles me on me.id = auth.uid() and me.show_online
  where p.user_id = target
    and exists (select 1 from conversations c
                where c.a = least(auth.uid(), target) and c.b = greatest(auth.uid(), target));
$$;
revoke all on function public.chat_presence(uuid) from public, anon;
grant execute on function public.chat_presence(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4) CANLI GÜNCELLEME: tepkiler ve "görüldü" (read_at) anında karşı tarafa gitsin
-- ---------------------------------------------------------------------
do $$ begin
  begin alter publication supabase_realtime add table public.dm_reactions; exception when duplicate_object then null; end;
end $$;
