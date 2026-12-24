-- SOHBET SİLME (yalnızca kendin için). Tekrar çalıştırılabilir.
-- Kişi sohbeti silince o ana kadarki mesajları bir daha göremez; karşı tarafta durur. Yeni mesaj gelirse sohbet boş geçmişle geri açılır.
-- İki taraf da silmişse mesajlar veritabanından tamamen silinir (şikâyet edilmiş olanlar inceleme için kalır).
create table if not exists public.conv_clears (
  conv_id    bigint not null references public.conversations(id) on delete cascade,
  user_id    uuid   not null references public.profiles(id) on delete cascade,
  upto       bigint not null,                       -- bu mesaja kadar (dahil) gizli
  cleared_at timestamptz not null default now(),
  primary key (conv_id, user_id)
);
alter table public.conv_clears enable row level security;
revoke all on public.conv_clears from anon, authenticated;
grant select on public.conv_clears to authenticated;
grant all on public.conv_clears to service_role;
drop policy if exists conv_clears_own on public.conv_clears;
create policy conv_clears_own on public.conv_clears for select to authenticated using (user_id = auth.uid());

-- Var olan okuma kurallarına EK kısıt: silinen mesaj ve sohbet hiçbir ekranda (eski uygulama sürümü dahil) görünmez
drop policy if exists messages_cleared on public.messages;
create policy messages_cleared on public.messages as restrictive for select to authenticated
  using (not exists (select 1 from public.conv_clears k where k.conv_id = messages.conv_id and k.user_id = auth.uid() and messages.id <= k.upto));
drop policy if exists conversations_cleared on public.conversations;
create policy conversations_cleared on public.conversations as restrictive for select to authenticated
  using (not exists (select 1 from public.conv_clears k where k.conv_id = conversations.id and k.user_id = auth.uid() and conversations.last_at <= k.cleared_at));

create or replace function public.clear_conversation(conv bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c conversations%rowtype; other uuid; son bigint; ortak bigint;
begin
  select * into c from conversations where id = conv for update;
  if me is null or not found or c.group_id is not null or (me is distinct from c.a and me is distinct from c.b) then
    raise exception 'Sohbet bulunamadı.' using errcode = 'P0001';
  end if;
  other := case when c.a = me then c.b else c.a end;
  select coalesce(max(id), 0) into son from messages where conv_id = conv;
  insert into conv_clears (conv_id, user_id, upto, cleared_at) values (conv, me, son, greatest(clock_timestamp(), c.last_at))
    on conflict (conv_id, user_id) do update set upto = excluded.upto, cleared_at = excluded.cleared_at;
  delete from notifications where user_id = me and actor_id = other and kind = 'message' and group_id is null;
  select min(upto) into ortak from conv_clears where conv_id = conv having count(*) = 2;
  if ortak is not null then delete from messages where conv_id = conv and id <= ortak and report_count = 0; end if;
  if ortak is not null and not exists (select 1 from messages where conv_id = conv and id > ortak) then
    update conversations set last_body = '', last_sender = null where id = conv;   -- listede son mesajın özeti de kalmasın
  end if;
end $$;
revoke all on function public.clear_conversation(bigint) from public, anon;
grant execute on function public.clear_conversation(bigint) to authenticated;
