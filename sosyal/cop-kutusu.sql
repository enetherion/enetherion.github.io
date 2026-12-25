-- SOHBET ÇÖP KUTUSU. sohbet-sil.sql'den sonra çalışır; tekrar çalıştırılabilir.
-- Silinen sohbet 30 gün çöpte durur ve geri getirilebilir. kalici: bu mesaja kadar kalıcı silinmiş; upto: şu an gizli olan son mesaj.
-- upto > kalici ise sohbet çöptedir. Mesajlar, iki taraf da kalıcı silince veritabanından gider (şikâyet edilmişler inceleme için kalır).
alter table public.conv_clears add column if not exists kalici bigint;
update public.conv_clears set kalici = upto where kalici is null;   -- eskiden silinenler "geri getirilemez" denerek silindi: öyle kalır
alter table public.conv_clears alter column kalici set default 0;
alter table public.conv_clears alter column kalici set not null;

-- İç işlev: iki tarafın da kalıcı sildiği mesajları veritabanından kaldırır
create or replace function public.sohbet_supur(conv bigint) returns void
language plpgsql security definer set search_path = public as $$
declare ortak bigint;
begin
  select min(kalici) into ortak from conv_clears where conv_id = conv having count(*) = 2;
  if coalesce(ortak, 0) = 0 then return; end if;
  delete from messages where conv_id = conv and id <= ortak and report_count = 0;
  if not exists (select 1 from messages where conv_id = conv and id > ortak) then
    update conversations set last_body = '', last_sender = null where id = conv;
  end if;
end $$;
-- İç işlev: 30 günü dolanları kalıcı siler (her gece ve çöp kutusu kullanıldıkça)
create or replace function public.cop_suresi() returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in update conv_clears set kalici = upto where upto > kalici and cleared_at < now() - interval '30 days' returning conv_id loop
    perform sohbet_supur(r.conv_id);
  end loop;
end $$;

create or replace function public.clear_conversation(conv bigint) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); c conversations%rowtype; other uuid; son bigint;
begin
  select * into c from conversations where id = conv for update;
  if me is null or not found or c.group_id is not null or (me is distinct from c.a and me is distinct from c.b) then
    raise exception 'Sohbet bulunamadı.' using errcode = 'P0001';
  end if;
  perform cop_suresi();
  other := case when c.a = me then c.b else c.a end;
  select coalesce(max(id), 0) into son from messages where conv_id = conv;
  insert into conv_clears (conv_id, user_id, upto, cleared_at) values (conv, me, son, greatest(clock_timestamp(), c.last_at))
    on conflict (conv_id, user_id) do update set upto = greatest(conv_clears.upto, excluded.upto), cleared_at = excluded.cleared_at;
  delete from notifications where user_id = me and actor_id = other and kind = 'message' and group_id is null;
end $$;

create or replace function public.sohbet_geri(conv bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform cop_suresi();
  update conv_clears set upto = kalici, cleared_at = '-infinity' where conv_id = conv and user_id = auth.uid() and upto > kalici;
  if not found then raise exception 'Sohbet çöp kutusunda değil.' using errcode = 'P0001'; end if;
end $$;

-- conv boşsa çöp kutusunun tamamı
create or replace function public.cop_bosalt(conv bigint default null) returns void
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in update conv_clears set kalici = upto where user_id = auth.uid() and upto > kalici and (conv is null or conv_id = conv) returning conv_id loop
    perform sohbet_supur(r.conv_id);
  end loop;
end $$;

create or replace function public.cop_kutusu()
returns table (id bigint, silindi timestamptz, son_tarih timestamptz, ozet text, benden boolean, kisi jsonb)
language plpgsql security definer set search_path = public as $$
begin
  perform cop_suresi();
  return query
    select k.conv_id, k.cleared_at, k.cleared_at + interval '30 days',
      left(btrim(case m.kind when 'image' then '📷 ' when 'video' then '🎬 ' when 'gif' then '🎞️ GIF ' when 'sticker' then '😺 ' when 'sim' then '🧪 ' when 'poll' then '📊 ' || coalesce(m.data->>'q','') || ' ' else '' end || m.body), 80),
      m.sender = k.user_id,
      jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name, 'avatar', p.avatar, 'photo', p.photo)
    from conv_clears k
    join conversations c on c.id = k.conv_id
    join profiles p on p.id = case when c.a = k.user_id then c.b else c.a end
    join lateral (select x.kind, x.body, x.sender, x.data from messages x where x.conv_id = k.conv_id and x.id > k.kalici and x.id <= k.upto and not x.hidden order by x.id desc limit 1) m on true
    where k.user_id = auth.uid() and k.upto > k.kalici
    order by k.cleared_at desc limit 200;
end $$;

revoke all on function public.sohbet_supur(bigint), public.cop_suresi() from public, anon, authenticated;
revoke all on function public.clear_conversation(bigint), public.sohbet_geri(bigint), public.cop_bosalt(bigint), public.cop_kutusu() from public, anon;
grant execute on function public.clear_conversation(bigint), public.sohbet_geri(bigint), public.cop_bosalt(bigint), public.cop_kutusu() to authenticated;

-- Her gece 03:20 (UTC) süresi dolanları sil
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('cop-suresi', '20 3 * * *', 'select public.cop_suresi()');
  end if;
end $$;
