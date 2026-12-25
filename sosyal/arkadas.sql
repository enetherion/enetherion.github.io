-- Enetherion · ARKADAŞLAR ve YAKIN ARKADAŞLAR. Tekrar çalıştırılabilir. (guvenlik-2.sql, video-ayrinti.sql ve yasal.sql'den sonra)
-- Arkadaşlık karşılıklıdır: istek + kabul. Arkadaş listesini yalnızca sahibi görür.
-- Yakın arkadaş listesi tek taraflı ve gizlidir: eklenen kişiye haber verilmez, liste hiçbir fonksiyondan başkasına dönmez.
-- Tablolara istemci dokunamaz; her şey aşağıdaki fonksiyonlardan geçer.
create table if not exists public.arkadasliklar (
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  isteyen uuid not null,
  durum text not null check (durum in ('bekliyor','arkadas','ret','geri')),   -- ret: karşı taraf istemedi · geri: isteyen vazgeçti
  istek_zamani timestamptz not null default now(),
  zaman timestamptz not null default now(),
  primary key (a, b), check (a < b), check (isteyen in (a, b)));
create index if not exists arkadasliklar_b on public.arkadasliklar (b);
create index if not exists arkadasliklar_isteyen on public.arkadasliklar (isteyen, istek_zamani);
create table if not exists public.yakin_arkadaslar (
  sahip uuid not null references public.profiles(id) on delete cascade,
  kisi uuid not null references public.profiles(id) on delete cascade,
  zaman timestamptz not null default now(),
  primary key (sahip, kisi), check (sahip <> kisi));
create index if not exists yakin_arkadaslar_kisi on public.yakin_arkadaslar (kisi);
alter table public.arkadasliklar enable row level security;
alter table public.yakin_arkadaslar enable row level security;
revoke all on public.arkadasliklar, public.yakin_arkadaslar from anon, authenticated;
grant all on public.arkadasliklar, public.yakin_arkadaslar to service_role;

alter table public.profiles add column if not exists friend_policy text not null default 'everyone';
alter table public.profiles drop constraint if exists profiles_friend_policy_check;
alter table public.profiles add constraint profiles_friend_policy_check check (friend_policy in ('everyone','following','nobody'));
grant update (friend_policy) on public.profiles to authenticated;

-- Bildirim türleri (bildirim.sql'deki tekil dizin beğeni/takip için kalır)
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('like','comment','follow','message','friend_req','friend_ok'));
create unique index if not exists notifications_arkadas on public.notifications (user_id, actor_id, kind) where kind in ('friend_req','friend_ok');

create or replace function public.arkadas_mi(kisi uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from arkadasliklar where a = least(kisi, auth.uid()) and b = greatest(kisi, auth.uid()) and durum = 'arkadas');
$$;
-- Bu kitleye açılmış içeriği ben görebilir miyim?
create or replace function public.kitle_gorur(sahip uuid, kitle text) returns boolean
language sql stable security definer set search_path = public as $$
  select case when kitle in ('herkes','public') or sahip = auth.uid() then true
    when auth.uid() is null then false
    when kitle in ('arkadas','friends') then arkadas_mi(sahip)
    when kitle in ('yakin','close') then exists (select 1 from yakin_arkadaslar y where y.sahip = kitle_gorur.sahip and y.kisi = auth.uid())
    else false end;
$$;

-- İSTEK GÖNDER (karşıdan bekleyen istek varsa doğrudan arkadaş olunur)
create or replace function public.arkadas_iste(p_kisi uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x uuid := least(auth.uid(), p_kisi); y uuid := greatest(auth.uid(), p_kisi); r arkadasliklar%rowtype; pol text; haber boolean := true;
begin
  if me is null or p_kisi is null or p_kisi = me or is_banned() or not exists (select 1 from profiles where id = me) then raise exception 'İstek gönderilemedi. / Could not send the request.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('arkadas' || me::text));
  select friend_policy into pol from profiles where id = p_kisi;
  if pol is null or exists (select 1 from user_blocks where (blocker = me and blocked = p_kisi) or (blocker = p_kisi and blocked = me)) then
    raise exception 'Bu kişiye arkadaşlık isteği gönderilemiyor. / This person can''t receive friend requests.' using errcode = 'P0001'; end if;
  select * into r from arkadasliklar where a = x and b = y for update;
  if r.durum = 'arkadas' then return 'arkadas'; end if;
  if r.durum = 'bekliyor' then
    if r.isteyen = me then return 'giden'; end if;
    return arkadas_yanit(p_kisi, true);
  end if;
  if (r.durum = 'ret' and r.isteyen = me and r.zaman > now() - interval '30 days')
     or pol = 'nobody' or (pol = 'following' and not exists (select 1 from follows where follower = p_kisi and followee = me)) then
    raise exception 'Bu kişiye arkadaşlık isteği gönderilemiyor. / This person can''t receive friend requests.' using errcode = 'P0001'; end if;
  if (select count(*) from arkadasliklar where isteyen = me and istek_zamani > now() - interval '1 day') >= 30 then
    raise exception 'Bugünlük istek sınırına ulaştın. Yarın devam edebilirsin. / You reached today''s request limit.' using errcode = 'P0001'; end if;
  -- Gönder / vazgeç döngüsüyle karşı tarafa tekrar tekrar bildirim gitmesin
  haber := r.a is null or r.isteyen <> me or r.istek_zamani < now() - interval '1 day';
  insert into arkadasliklar (a, b, isteyen, durum) values (x, y, me, 'bekliyor')
    on conflict (a, b) do update set isteyen = me, durum = 'bekliyor', zaman = now(), istek_zamani = case when haber then now() else arkadasliklar.istek_zamani end;
  if haber then
    delete from notifications where user_id = p_kisi and actor_id = me and kind = 'friend_req';
    insert into notifications (user_id, actor_id, kind) values (p_kisi, me, 'friend_req');
  end if;
  return 'giden';
end $$;

-- YANITLA: kabul ya da ret. Ret karşı tarafa bildirilmez.
create or replace function public.arkadas_yanit(p_kisi uuid, p_kabul boolean) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); n int;
begin
  if me is null or is_banned() then raise exception 'yetki yok' using errcode = 'P0001'; end if;
  update arkadasliklar set durum = case when p_kabul then 'arkadas' else 'ret' end, zaman = now()
   where a = least(me, p_kisi) and b = greatest(me, p_kisi) and durum = 'bekliyor' and isteyen = p_kisi;
  get diagnostics n = row_count;
  if n = 0 then
    if arkadas_mi(p_kisi) then return 'arkadas'; end if;
    raise exception 'Bu istek geri çekilmiş. / This request was withdrawn.' using errcode = 'P0001'; end if;
  delete from notifications where user_id = me and actor_id = p_kisi and kind = 'friend_req';
  if p_kabul then
    delete from notifications where user_id = p_kisi and actor_id = me and kind = 'friend_ok';
    insert into notifications (user_id, actor_id, kind) values (p_kisi, me, 'friend_ok');
    return 'arkadas';
  end if;
  return 'yok';
end $$;

-- ÇIKAR ya da gönderdiğin istekten VAZGEÇ. Karşı tarafa bildirim gitmez.
create or replace function public.arkadas_sil(p_kisi uuid) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); x uuid := least(auth.uid(), p_kisi); y uuid := greatest(auth.uid(), p_kisi);
begin
  if me is null then raise exception 'yetki yok' using errcode = 'P0001'; end if;
  delete from arkadasliklar where a = x and b = y and durum = 'arkadas';
  update arkadasliklar set durum = 'geri', zaman = now() where a = x and b = y and durum = 'bekliyor' and isteyen = me;
  delete from yakin_arkadaslar where (sahip = me and kisi = p_kisi) or (sahip = p_kisi and kisi = me);
  delete from notifications where kind in ('friend_req','friend_ok') and actor_id = me and user_id = p_kisi;
  return 'yok';
end $$;

create or replace function public.yakin_ayarla(p_kisi uuid, p_yakin boolean) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'yetki yok' using errcode = 'P0001'; end if;
  if not coalesce(p_yakin, false) then delete from yakin_arkadaslar where sahip = auth.uid() and kisi = p_kisi; return false; end if;
  if not arkadas_mi(p_kisi) then raise exception 'Önce arkadaş olmalısınız. / You need to be friends first.' using errcode = 'P0001'; end if;
  insert into yakin_arkadaslar (sahip, kisi) values (auth.uid(), p_kisi) on conflict do nothing;
  return true;
end $$;

-- Benimle bu kişi arasındaki durum: yok | giden | gelen | arkadas
create or replace function public.arkadas_durum(p_kisi uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'durum', coalesce((select case when durum = 'arkadas' then 'arkadas' when durum = 'bekliyor' then case when isteyen = auth.uid() then 'giden' else 'gelen' end end
                       from arkadasliklar where a = least(p_kisi, auth.uid()) and b = greatest(p_kisi, auth.uid())), 'yok'),
    'yakin', exists (select 1 from yakin_arkadaslar where sahip = auth.uid() and kisi = p_kisi));
$$;
-- Yalnızca KENDİ listem
create or replace function public.arkadaslarim() returns table (id uuid, username text, display_name text, avatar text, photo text, bio text, durum text, yakin boolean, zaman timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.username::text, p.display_name::text, p.avatar::text, p.photo::text, p.bio::text,
         case when f.durum = 'arkadas' then 'arkadas' when f.isteyen = auth.uid() then 'giden' else 'gelen' end,
         exists (select 1 from yakin_arkadaslar y where y.sahip = auth.uid() and y.kisi = p.id), f.zaman
    from arkadasliklar f join profiles p on p.id = case when f.a = auth.uid() then f.b else f.a end
   where auth.uid() in (f.a, f.b) and f.durum in ('arkadas','bekliyor')
   order by lower(p.display_name), p.id;
$$;
revoke all on function public.arkadas_mi(uuid), public.arkadas_iste(uuid), public.arkadas_yanit(uuid, boolean), public.arkadas_sil(uuid),
  public.yakin_ayarla(uuid, boolean), public.arkadas_durum(uuid), public.arkadaslarim(), public.kitle_gorur(uuid, text) from public, anon;
grant execute on function public.arkadas_mi(uuid), public.arkadas_iste(uuid), public.arkadas_yanit(uuid, boolean), public.arkadas_sil(uuid),
  public.yakin_ayarla(uuid, boolean), public.arkadas_durum(uuid), public.arkadaslarim() to authenticated;
grant execute on function public.kitle_gorur(uuid, text) to anon, authenticated;   -- satır kurallarında kullanılır

-- Engelleyince arkadaşlık ve yakın listesi iki yönde de biter
create or replace function public.tg_engel_takip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows where (follower = new.blocker and followee = new.blocked) or (follower = new.blocked and followee = new.blocker);
  delete from arkadasliklar where a = least(new.blocker, new.blocked) and b = greatest(new.blocker, new.blocked);
  delete from yakin_arkadaslar where (sahip = new.blocker and kisi = new.blocked) or (sahip = new.blocked and kisi = new.blocker);
  delete from notifications where kind in ('friend_req','friend_ok') and ((user_id = new.blocker and actor_id = new.blocked) or (user_id = new.blocked and actor_id = new.blocker));
  return null;
end $$;
revoke all on function public.tg_engel_takip() from public, anon, authenticated;

-- GÖNDERİ KİTLESİ. Grup gönderisi grubun kurallarına uyar, ayrıca kitle almaz.
alter table public.posts add column if not exists kitle text not null default 'herkes';
alter table public.posts drop constraint if exists posts_kitle_check;
alter table public.posts add constraint posts_kitle_check check (kitle in ('herkes','arkadas','yakin') and (group_id is null or kitle = 'herkes'));
-- Yönetici kapalı gönderileri okumaz; yalnızca şikâyet edilmişse görür.
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  (not hidden or auth.uid() = user_id or public.is_admin() or (group_id is not null and public.is_group_mod(group_id)))
  and (group_id is null or public.can_see_group(group_id))
  and (kitle = 'herkes' or user_id = (select auth.uid()) or public.kitle_gorur(user_id, kitle) or (report_count > 0 and public.is_admin())));
drop policy if exists likes_read on public.likes;
create policy likes_read on public.likes for select using (user_id = (select auth.uid()) or exists (select 1 from public.posts p where p.id = post_id));

-- VİDEO: friends / close
alter table public.videos drop constraint if exists videos_ayrinti_check;
alter table public.videos add constraint videos_ayrinti_check check (
  visibility in ('public','followers','friends','close','private')
  and category in ('fizik','uzay','kimya','biyoloji','matematik','teknoloji','dunya','saglik','tarih','deney','egitim','gunluk','eglence','muzik','oyun','diger')
  and level in ('herkes','orta','ileri') and lang in ('tr','en','de','es','fr','ar','ru','yok','diger')
  and license in ('standart','ccby','kamu') and (sim is null or sim ~ '^[a-z-]{2,20}$')
  and public.video_tags_ok(tags) and public.video_sources_ok(sources));
create or replace function public.can_see_video(sahip uuid, gorunum text) returns boolean
language sql stable security definer set search_path = public as $$
  select gorunum = 'public' or sahip = auth.uid() or public.is_admin()
         or (gorunum = 'followers' and exists (select 1 from follows where follower = auth.uid() and followee = sahip))
         or (gorunum in ('friends','close') and public.kitle_gorur(sahip, gorunum));
$$;

-- MESAJ: "yalnızca takip ettiklerim" seçiliyken arkadaşlar da ilk mesajı atabilir
do $$
declare d text := pg_get_functiondef('public.can_message(uuid)'::regprocedure);
begin
  if position('arkadas_mi' in d) = 0 then
    d := replace(d, 'if pol = ''following'' then return', 'if pol = ''following'' and arkadas_mi(target) then return true; end if;' || chr(10) || '  if pol = ''following'' then return');
    if position('arkadas_mi' in d) = 0 then raise exception 'can_message guncellenemedi'; end if;
    execute d;
  end if;
end $$;
-- "Verilerimi indir"
do $$
declare d text := pg_get_functiondef('public.export_my_data()'::regprocedure);
begin
  if position('yakin_arkadaslar' in d) = 0 then
    d := replace(d, '''engellediklerin'',', '''arkadaslarin'', coalesce((select jsonb_agg(jsonb_build_object(''ad'', x.username, ''durum'', x.durum, ''zaman'', x.zaman)) from arkadaslarim() x), ''[]''),' || chr(10)
      || '    ''yakin_arkadaslar'', coalesce((select jsonb_agg(pr.username) from yakin_arkadaslar y join profiles pr on pr.id = y.kisi where y.sahip = me), ''[]''),' || chr(10) || '    ''engellediklerin'',');
    if position('yakin_arkadaslar' in d) = 0 then raise exception 'export_my_data guncellenemedi'; end if;
    execute d;
  end if;
end $$;
