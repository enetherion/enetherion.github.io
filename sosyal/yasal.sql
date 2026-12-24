-- Fizik Oyun Alanı · YASAL ONAYLAR VE VERİ HAKLARI (KVKK / GDPR)
-- 1) Onay kaydı: hangi kullanıcı, hangi metin sürümünü, ne zaman kabul etti (şartlar, gizlilik, yurt dışı aktarım rızası).
-- 2) Veri talebi formu (herkese açık değil, yalnızca site yöneticisi görür).
-- 3) Verilerimi indir (tek JSON dosyası) ve hesabımı kendim sil.
-- Tekrar çalıştırmak güvenlidir.

-- ---------------------------------------------------------------------
-- 1) ONAYLAR
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists terms_version text;
alter table public.profiles add column if not exists terms_at timestamptz;
alter table public.profiles add column if not exists transfer_ok boolean not null default false;

-- Onay sütunları yalnızca accept_terms() ile değişebilir
create or replace function public.tg_profile_consent_guard() returns trigger
language plpgsql as $$
begin
  if coalesce(current_setting('app.consent', true), '') <> '1' then
    if tg_op = 'INSERT' then
      new.terms_version := null; new.terms_at := null; new.transfer_ok := false;
    else
      new.terms_version := old.terms_version; new.terms_at := old.terms_at; new.transfer_ok := old.transfer_ok;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_consent_guard on public.profiles;
create trigger profiles_consent_guard before insert or update on public.profiles
  for each row execute function public.tg_profile_consent_guard();

-- Kalıcı onay kaydı (hesap silinse de kanıt olarak kalır; yalnızca kullanıcı kimliği tutulur)
create table if not exists public.consent_log (
  id         bigint generated always as identity primary key,
  user_id    uuid not null,
  kind       text not null check (kind in ('terms','privacy','transfer','age13','account_deleted')),
  version    text not null default '',
  granted    boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists consent_log_user on public.consent_log (user_id, created_at desc);
alter table public.consent_log enable row level security;
revoke all on public.consent_log from anon, authenticated;
grant select on public.consent_log to authenticated;
grant all on public.consent_log to service_role;
drop policy if exists consent_log_read on public.consent_log;
create policy consent_log_read on public.consent_log for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.accept_terms(ver text, age13 boolean, transfer boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'Önce profil oluştur.' using errcode = 'P0001'; end if;
  if ver !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'version'; end if;
  if not coalesce(age13, false) then raise exception '13 yaş onayı gerekli.' using errcode = 'P0001'; end if;
  if not coalesce(transfer, false) then raise exception 'Yurt dışı aktarım onayı olmadan hesap kullanılamaz.' using errcode = 'P0001'; end if;
  perform set_config('app.consent', '1', true);
  update profiles set terms_version = ver, terms_at = now(), transfer_ok = true, age_ok = true, terms_ok = true where id = me;
  perform set_config('app.consent', '', true);
  insert into consent_log (user_id, kind, version) values (me, 'age13', ver), (me, 'terms', ver), (me, 'privacy', ver), (me, 'transfer', ver);
end $$;
revoke all on function public.accept_terms(text, boolean, boolean) from public, anon;
grant execute on function public.accept_terms(text, boolean, boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 2) VERİ TALEBİ / İLETİŞİM FORMU
-- ---------------------------------------------------------------------
create table if not exists public.privacy_requests (
  id          bigint generated always as identity primary key,
  user_id     uuid references public.profiles(id) on delete set null,
  username    text not null default '',
  kind        text not null check (kind in ('access','correct','delete','object','other')),
  body        text not null check (char_length(btrim(body)) between 5 and 3000),
  status      text not null default 'open' check (status in ('open','done')),
  answer      text not null default '' check (char_length(answer) <= 3000),
  created_at  timestamptz not null default now(),
  answered_at timestamptz
);
alter table public.privacy_requests enable row level security;
revoke all on public.privacy_requests from anon, authenticated;
grant select on public.privacy_requests to authenticated;
grant all on public.privacy_requests to service_role;
drop policy if exists privacy_requests_read on public.privacy_requests;
create policy privacy_requests_read on public.privacy_requests for select to authenticated using (user_id = auth.uid() or public.is_admin());

create or replace function public.send_privacy_request(p_kind text, p_body text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); rid bigint;
begin
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'Önce profil oluştur.' using errcode = 'P0001'; end if;
  if (select count(*) from privacy_requests where user_id = me and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Günde en fazla 3 talep gönderebilirsin.' using errcode = 'P0001'; end if;
  insert into privacy_requests (user_id, username, kind, body)
    values (me, (select username from profiles where id = me), p_kind, btrim(p_body)) returning id into rid;
  return rid;
end $$;
create or replace function public.admin_answer_request(rid bigint, p_answer text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update privacy_requests set answer = left(btrim(coalesce(p_answer, '')), 3000), status = 'done', answered_at = now() where id = rid;
end $$;
revoke all on function public.send_privacy_request(text, text), public.admin_answer_request(bigint, text) from public, anon;
grant execute on function public.send_privacy_request(text, text), public.admin_answer_request(bigint, text) to authenticated;

-- ---------------------------------------------------------------------
-- 3) VERİLERİMİ İNDİR (yedek_eposta tablosu için önce yedek-eposta.sql çalışmış olmalı)
-- ---------------------------------------------------------------------
create or replace function public.export_my_data() returns jsonb
language plpgsql stable security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); out jsonb;
begin
  if me is null then raise exception 'login'; end if;
  select jsonb_build_object(
    'olusturma_zamani', now(),
    'hesap', (select jsonb_build_object('email', email, 'kayit', created_at, 'son_giris', last_sign_in_at) from auth.users where id = me),
    'yedek_epostalar', coalesce((select jsonb_agg(jsonb_build_object('email', y.email, 'onay', y.onay)) from yedek_eposta y where y.user_id = me and y.onay is not null), '[]'),
    'profil', (select to_jsonb(p) from profiles p where id = me),
    'onaylar', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from consent_log c where user_id = me), '[]'),
    'gonderiler', coalesce((select jsonb_agg(to_jsonb(p) order by p.created_at) from posts p where user_id = me), '[]'),
    'yorumlar', coalesce((select jsonb_agg(to_jsonb(c) order by c.created_at) from comments c where user_id = me), '[]'),
    'begeniler', coalesce((select jsonb_agg(jsonb_build_object('post_id', post_id, 'zaman', created_at)) from likes where user_id = me), '[]'),
    'takip_ettiklerin', coalesce((select jsonb_agg(pr.username) from follows f join profiles pr on pr.id = f.followee where f.follower = me), '[]'),
    'takipcilerin', coalesce((select jsonb_agg(pr.username) from follows f join profiles pr on pr.id = f.follower where f.followee = me), '[]'),
    'engellediklerin', coalesce((select jsonb_agg(pr.username) from user_blocks b join profiles pr on pr.id = b.blocked where b.blocker = me), '[]'),
    'gonderdigin_mesajlar', coalesce((select jsonb_agg(jsonb_build_object('sohbet', m.conv_id, 'tur', m.kind, 'metin', m.body, 'ek', m.data, 'zaman', m.created_at) order by m.id)
                                      from messages m where m.sender = me), '[]'),
    'gruplar', coalesce((select jsonb_agg(jsonb_build_object('grup', g.slug, 'ad', g.name, 'rol', gm.role, 'katilma', gm.created_at))
                         from group_members gm join groups g on g.id = gm.group_id where gm.user_id = me), '[]'),
    'videolar', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'baslik', v.title, 'aciklama', v.description, 'bilim', v.sci_status, 'ayrinti', jsonb_build_object('gorunurluk', v.visibility, 'kategori', v.category, 'duzey', v.level, 'dil', v.lang, 'etiketler', v.tags, 'kaynaklar', v.sources, 'deney', v.sim, 'lisans', v.license),
                                                              'sure', v.duration, 'boyut', v.size_bytes, 'izlenme', v.views, 'zaman', v.created_at) order by v.id)
                          from videos v where v.user_id = me), '[]'),
    'video_yorumlari', coalesce((select jsonb_agg(jsonb_build_object('video', video_id, 'metin', body, 'zaman', created_at)) from video_comments where user_id = me), '[]'),
    'sikayetlerin', coalesce((select jsonb_agg(jsonb_build_object('sebep', reason, 'zaman', created_at)) from reports where reporter = me), '[]'),
    'anlik_bildirim_cihazlari', (select count(*) from push_subscriptions where user_id = me),
    'veri_talepleri', coalesce((select jsonb_agg(to_jsonb(r) order by r.id) from privacy_requests r where user_id = me), '[]')
  ) into out;
  return out;
end $$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------
-- 4) HESABIMI SİL (dosyaları istemci önceden siler; videolar video fonksiyonuyla silinir)
-- ---------------------------------------------------------------------
create or replace function public.delete_my_account(confirm_username text) returns void
language plpgsql security definer set search_path = public, auth as $$
declare me uuid := auth.uid(); uname text;
begin
  if me is null then raise exception 'login'; end if;
  select username into uname from profiles where id = me;
  if exists (select 1 from admins where user_id = me) then
    raise exception 'Yönetici hesabı buradan silinemez.' using errcode = 'P0001'; end if;
  if uname is not null and lower(btrim(coalesce(confirm_username, ''))) <> lower(uname) then
    raise exception 'Onay için kullanıcı adını doğru yaz.' using errcode = 'P0001'; end if;
  if exists (select 1 from videos where user_id = me) then
    raise exception 'Önce videoların silinmeli; tekrar dene.' using errcode = 'P0001'; end if;
  insert into consent_log (user_id, kind, version, granted) values (me, 'account_deleted', '', false);
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_my_account(text) from public, anon;
grant execute on function public.delete_my_account(text) to authenticated;
