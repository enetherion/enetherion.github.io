-- Enetherion · GRUP MESAJI BİLDİRİMLERİ
-- gruplar.sql ve uygulama-bildirim.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Grup bildirimi de 'message' türündedir, farkı group_id'nin dolu olmasıdır (eski uygulama sürümleri bozulmaz).
-- Kişi başına grup başına en fazla bir bildirim satırı durur. Okunmamış bildirim 2 dakikadan yeniyse
-- telefon yeniden çalmaz; kişinin kendi mesajına yanıt gelmişse hemen çalar. Sessize alan kişiye gitmez.

-- 1. BÖLÜM: tablo değişiklikleri ("push" fonksiyonu yayınlanmadan ÖNCE)
alter table public.notifications add column if not exists group_id bigint references public.groups(id) on delete cascade;
create index if not exists notifications_group on public.notifications (group_id, user_id) where group_id is not null;

-- Sessize alma kişiye özeldir; kimse başkasının sessize aldığını göremez. Üyelik bitince kendiliğinden silinir.
create table if not exists public.group_mutes (
  group_id   bigint not null,
  user_id    uuid not null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id),
  foreign key (group_id, user_id) references public.group_members(group_id, user_id) on delete cascade
);
alter table public.group_mutes enable row level security;
revoke all on public.group_mutes from anon, authenticated;
grant select, insert, delete on public.group_mutes to authenticated;
grant all on public.group_mutes to service_role;
drop policy if exists group_mutes_own on public.group_mutes;
create policy group_mutes_own on public.group_mutes for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- 2. BÖLÜM: tetikleyiciler ("push" fonksiyonunun grup destekli sürümü yayınlandıktan SONRA)
create or replace function public.tg_message_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid; gid bigint; prev text; yanit uuid;
begin
  prev := case new.kind
    when 'image' then '📷 ' when 'video' then '🎬 ' when 'gif' then '🎞️ GIF '
    when 'sticker' then '😺 ' when 'sim' then '🧪 ' when 'poll' then '📊 ' || coalesce(new.data->>'q','') || ' '
    else '' end || new.body;
  update conversations set last_at = new.created_at, last_body = left(btrim(prev), 80), last_sender = new.sender
   where id = new.conv_id returning group_id, case when a = new.sender then b else a end into gid, other;
  if gid is null then
    delete from notifications where user_id = other and actor_id = new.sender and kind = 'message' and group_id is null and not read;
    insert into notifications (user_id, actor_id, kind) values (other, new.sender, 'message');
    return null;
  end if;
  select sender into yanit from messages where id = new.reply_to;
  delete from notifications n where n.group_id = gid and n.kind = 'message' and n.user_id <> new.sender
     and (n.read or n.user_id = yanit or n.created_at < now() - interval '2 minutes');
  insert into notifications (user_id, actor_id, kind, group_id)
  select m.user_id, new.sender, 'message', gid from group_members m
   where m.group_id = gid and m.user_id <> new.sender
     and not exists (select 1 from group_mutes s where s.group_id = gid and s.user_id = m.user_id)
     and not exists (select 1 from user_blocks b where (b.blocker = m.user_id and b.blocked = new.sender)
                                                    or (b.blocker = new.sender and b.blocked = m.user_id))
     and not exists (select 1 from notifications n where n.group_id = gid and n.user_id = m.user_id and n.kind = 'message');
  return null;
end $$;

-- Gruptan ayrılan ya da çıkarılan kişinin o gruba ait bildirimleri de kalkar
create or replace function public.tg_group_left() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from notifications where group_id = old.group_id and user_id = old.user_id;
  return null;
end $$;
drop trigger if exists group_members_left on public.group_members;
create trigger group_members_left after delete on public.group_members
  for each row execute function public.tg_group_left();
