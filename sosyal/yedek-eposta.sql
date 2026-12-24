-- =====================================================================
-- Enetherion · Yedek e-posta: kişi hesabına ikinci (en çok 2) adres bağlar, o adresle de girebilir.
-- yasal.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Onay iki taraflıdır: adresin sahibi kendi oturumuyla kodu görür (yedek_kod), hesap sahibi kodu yazar (yedek_onayla).
-- Girişte geçişi "yedek" sunucu fonksiyonu yapar (yedek-fonksiyon.ts).
-- =====================================================================
create table if not exists public.yedek_eposta (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  email      text not null check (email = lower(email) and char_length(email) <= 254),
  kod        text not null,
  deneme     int  not null default 0,
  bitis      timestamptz not null,
  goruldu    boolean not null default false,   -- adresin sahibi bağlantıyı açtı mı; açmadan onay olmaz
  onay       timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, email)
);
create unique index if not exists yedek_eposta_tek on public.yedek_eposta (email) where onay is not null;
alter table public.yedek_eposta enable row level security;   -- kural yok: istemci yalnızca aşağıdaki fonksiyonları kullanır
revoke all on public.yedek_eposta from public, anon, authenticated;

-- Oturumdaki kişinin ONAYLI adresi
create or replace function public.yedek_adresim() returns text
language sql stable security definer set search_path = public, auth as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null $$;
revoke all on function public.yedek_adresim() from public, anon, authenticated;

create or replace function public.yedek_liste() returns table (id uuid, email text, onayli boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select y.id, y.email, y.onay is not null, y.created_at from yedek_eposta y
   where y.user_id = auth.uid() and (y.onay is not null or y.bitis > now()) order by y.created_at $$;

create or replace function public.yedek_ekle(p_email text) returns uuid
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); e text := lower(btrim(coalesce(p_email, ''))); yid uuid;
begin
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'login' using errcode = 'P0001'; end if;
  if e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(e) > 254 then raise exception 'gecersiz' using errcode = 'P0001'; end if;
  if exists (select 1 from auth.users where id = me and lower(email) = e) then raise exception 'ayni' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtext('yedek' || me::text));
  if exists (select 1 from yedek_eposta where user_id = me and email = e and onay is not null) then raise exception 'zaten' using errcode = 'P0001'; end if;
  -- Bir saatte en çok 5 istek: başkasının kutusu bağlantıyla doldurulmasın
  if (select count(*) from yedek_eposta where user_id = me and onay is null and created_at > now() - interval '1 hour') >= 5 then raise exception 'cok' using errcode = 'P0001'; end if;
  if (select count(*) from yedek_eposta where user_id = me and onay is not null) >= 2 then raise exception 'dolu' using errcode = 'P0001'; end if;
  delete from yedek_eposta where user_id = me and onay is null and created_at < now() - interval '1 day';
  insert into yedek_eposta (user_id, email, kod, bitis)
    values (me, e, lpad((('x' || encode(substr(uuid_send(gen_random_uuid()), 1, 4), 'hex'))::bit(32)::bigint % 1000000)::text, 6, '0'), now() + interval '30 minutes')
  on conflict (user_id, email) do update set kod = excluded.kod, bitis = excluded.bitis, goruldu = false   -- deneme SIFIRLANMAZ: yeniden isteyerek kod denenemesin
  returning yedek_eposta.id into yid;
  return yid;
end $$;

-- Yedek adresin sahibi (o adresle açılmış oturum) kodu ve hangi hesaba bağlanacağını görür
create or replace function public.yedek_kod(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare y yedek_eposta;
begin
  select * into y from yedek_eposta where id = p_id and onay is null and bitis > now() and email = public.yedek_adresim();
  if not found then return jsonb_build_object('hata', 'yok'); end if;
  if exists (select 1 from profiles where id = auth.uid()) or exists (select 1 from yedek_eposta where email = y.email and onay is not null)
    then return jsonb_build_object('hata', 'baska'); end if;
  update yedek_eposta set goruldu = true where id = y.id;
  return jsonb_build_object('kod', y.kod, 'ad', (select username from profiles where id = y.user_id));
end $$;

-- Hesap sahibi kodu yazar. Yanlış denemeler sayılsın diye hata fırlatmaz, sonuç döndürür.
create or replace function public.yedek_onayla(p_id uuid, p_kod text) returns text
language plpgsql security definer set search_path = public, auth as $$
declare y yedek_eposta;
begin
  select * into y from yedek_eposta where id = p_id and user_id = auth.uid() for update;
  if not found or (y.onay is null and y.bitis <= now()) then return 'yok'; end if;
  if y.onay is not null then return 'ok'; end if;
  if y.deneme >= 10 then return 'cok'; end if;
  if not y.goruldu or y.kod <> regexp_replace(coalesce(p_kod, ''), '[^0-9]', '', 'g') then update yedek_eposta set deneme = deneme + 1 where id = y.id; return 'yanlis'; end if;
  perform pg_advisory_xact_lock(hashtext('yedek' || y.user_id::text));
  if (select count(*) from yedek_eposta where user_id = y.user_id and onay is not null) >= 2 then return 'dolu'; end if;
  if exists (select 1 from auth.users u join profiles p on p.id = u.id where lower(u.email) = y.email)
    or exists (select 1 from yedek_eposta where email = y.email and onay is not null) then return 'baska'; end if;
  update yedek_eposta set onay = now(), kod = '' where id = y.id;
  return 'ok';
exception when unique_violation then return 'baska';
end $$;

-- Onaysız istek silinmez, süresi bitirilir: silip yeniden isteyerek saatlik sınır aşılmasın
create or replace function public.yedek_kaldir(p_id uuid) returns void
language sql security definer set search_path = public as $$
  delete from yedek_eposta where id = p_id and user_id = auth.uid() and onay is not null;
  update yedek_eposta set bitis = now() where id = p_id and user_id = auth.uid() and onay is null $$;

-- Bu oturum bir hesabın yedek adresi mi? (profilsiz girişte istemci sorar)
create or replace function public.yedek_miyim() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from yedek_eposta where email = public.yedek_adresim() and onay is not null) $$;

-- Yalnızca sunucu fonksiyonu: yedek oturumun asıl hesabının adresi
create or replace function public.yedek_asil(p_uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select a.email from auth.users b join yedek_eposta y on y.email = lower(b.email) and y.onay is not null join auth.users a on a.id = y.user_id
   where b.id = p_uid and b.email_confirmed_at is not null and not exists (select 1 from profiles where id = b.id) $$;

revoke all on function public.yedek_liste(), public.yedek_ekle(text), public.yedek_kod(uuid), public.yedek_onayla(uuid, text), public.yedek_kaldir(uuid), public.yedek_miyim() from public, anon;
grant execute on function public.yedek_liste(), public.yedek_ekle(text), public.yedek_kod(uuid), public.yedek_onayla(uuid, text), public.yedek_kaldir(uuid), public.yedek_miyim() to authenticated;
revoke all on function public.yedek_asil(uuid) from public, anon, authenticated;
grant execute on function public.yedek_asil(uuid) to service_role;

-- Yedek adresle ikinci bir profil açılamaz (önce bağlantı kaldırılır)
create or replace function public.tg_yedek_profil() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if exists (select 1 from auth.users u join yedek_eposta y on y.email = lower(u.email) and y.onay is not null where u.id = new.id)
    then raise exception 'Bu e-posta başka bir hesabın yedek adresi.' using errcode = 'P0001'; end if;
  return new;
end $$;
drop trigger if exists profiles_yedek on public.profiles;
create trigger profiles_yedek before insert on public.profiles for each row execute function public.tg_yedek_profil();

-- Bağlantı kalkınca (ya da asıl hesap silinince) yedek adres için açılmış boş giriş kaydı da silinir
create or replace function public.tg_yedek_temizle() returns trigger
language plpgsql security definer set search_path = public, auth as $$
begin
  if old.onay is not null then
    delete from auth.users u where lower(u.email) = old.email and u.id <> old.user_id and not exists (select 1 from profiles p where p.id = u.id);
  end if;
  return old;
end $$;
drop trigger if exists yedek_temizle on public.yedek_eposta;
create trigger yedek_temizle after delete on public.yedek_eposta for each row execute function public.tg_yedek_temizle();
revoke all on function public.tg_yedek_profil(), public.tg_yedek_temizle() from public, anon, authenticated;
