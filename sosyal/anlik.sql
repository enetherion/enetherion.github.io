-- =====================================================================
-- Fizik Oyun Alanı · Anlık (push) bildirimler
-- bildirim.sql'den SONRA çalıştırılır. Tekrar çalıştırmak güvenlidir.
-- Akış: yeni bildirim -> tetikleyici "push" sunucu fonksiyonunu çağırır ->
-- fonksiyon kullanıcının cihazlarına Web Push gönderir.
-- Gönderim anahtarları (VAPID) fonksiyon tarafından ilk çalışmada üretilir ve
-- yalnızca sunucunun okuyabildiği push_config tablosunda durur.
-- =====================================================================

alter table public.notifications add column if not exists pushed boolean not null default false;

create table if not exists public.push_subscriptions (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) < 1000),
  p256dh      text not null check (char_length(p256dh) between 20 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  lang        text not null default 'tr' check (lang in ('tr', 'en')),
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subs_read on public.push_subscriptions;
create policy push_subs_read on public.push_subscriptions for select using (auth.uid() = user_id);
revoke all on public.push_subscriptions from anon, authenticated;
grant select on public.push_subscriptions to authenticated;

-- Sunucuya özel anahtar tablosu: hiçbir kullanıcı rolü okuyamaz
create table if not exists public.push_config (
  id           int primary key default 1 check (id = 1),
  public_jwk   jsonb not null,
  private_jwk  jsonb not null,
  created_at   timestamptz not null default now()
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
-- Sunucu fonksiyonu (service_role) bu tabloları kullanır
grant all on public.push_config, public.push_subscriptions to service_role;
grant select, update on public.notifications to service_role;
grant select on public.profiles, public.comments to service_role;
grant delete on public.push_subscriptions to service_role;

-- Abone ol / abonelikten çık (aynı cihaz başka hesaba geçtiyse eski kayıt silinir)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_lang text default 'tr')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
  -- kişi başı en fazla 10 cihaz; fazlası en eskiden silinir
  delete from push_subscriptions where id in (
    select id from push_subscriptions where user_id = auth.uid() order by created_at desc offset 9);
  insert into push_subscriptions (user_id, endpoint, p256dh, auth, lang)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, case when p_lang = 'en' then 'en' else 'tr' end);
end $$;
create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke all on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text) from public, anon;
grant execute on function public.push_subscribe(text, text, text, text), public.push_unsubscribe(text) to authenticated;

-- Yeni bildirimde sunucu fonksiyonunu çağır (pg_net, arka planda; hata bildirimi engellemez)
create extension if not exists pg_net with schema extensions;
create or replace function public.tg_push_notify() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if exists (select 1 from push_subscriptions where user_id = new.user_id) then
    perform net.http_post(
      url     := 'https://wjghqvuhbalyocxecqtz.supabase.co/functions/v1/push',
      body    := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  return new;
end $$;
drop trigger if exists notifications_push on public.notifications;
create trigger notifications_push after insert on public.notifications
  for each row execute function public.tg_push_notify();
