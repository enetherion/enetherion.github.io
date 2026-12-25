-- Enetherion · bildirim sesi/titreşimi. Aynı sohbet (ya da beğeni/yorum gibi etkinlikler) bir kez öter, sonrakiler sessiz gelir.
-- Kişi bildirimi görmediyse 1 saat sonra bir kez daha, ondan sonra en çok günde bir. Görünce sayaç sıfırlanır (en az 2 dk ara).
create table if not exists public.push_ses (
  user_id uuid not null references public.profiles(id) on delete cascade,
  konu    text not null,
  son     timestamptz not null default now(),
  sayi    int not null default 1,
  primary key (user_id, konu)
);
alter table public.push_ses enable row level security;
revoke all on public.push_ses from anon, authenticated;

create or replace function public.push_konu(n public.notifications) returns text
language sql immutable set search_path = public as $$
  select case when n.group_id is not null then 'g' || n.group_id when n.kind = 'message' then 'm' || n.actor_id else 'e' end;
$$;

-- Bu bildirim ses çıkarsın mı? Yalnızca push fonksiyonu sorar; "evet" cevabı kaydedilir.
create or replace function public.push_sesli(p_id bigint) returns boolean
language plpgsql security definer set search_path = public as $$
declare n notifications; k text; r int;
begin
  select * into n from notifications where id = p_id;
  if not found then return false; end if;
  k := push_konu(n);
  insert into push_ses as p (user_id, konu) values (n.user_id, k)
  on conflict (user_id, konu) do update set son = now(), sayi = p.sayi + 1
    where p.son < now() - case p.sayi when 0 then interval '2 minutes' when 1 then interval '1 hour' else interval '24 hours' end
  returning sayi into r;
  return r is not null;
end $$;

create or replace function public.tg_push_goruldu() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update push_ses set sayi = 0 where user_id = new.user_id and konu = push_konu(new) and sayi > 0;
  return null;
end $$;
drop trigger if exists notifications_goruldu on public.notifications;
create trigger notifications_goruldu after update of read on public.notifications
  for each row when (new.read and not old.read) execute function public.tg_push_goruldu();

revoke all on function public.push_konu(public.notifications), public.push_sesli(bigint), public.tg_push_goruldu() from public, anon, authenticated;
grant execute on function public.push_sesli(bigint) to service_role;

-- Sessiz kanalı olan uygulama sürümleri (0.13.0+) kendini bildirir; eskilerde sessiz mesaj hiç gönderilmez (ilk bildirim zaten ekranda)
alter table public.app_push_tokens add column if not exists sessiz boolean not null default false;
drop function if exists public.app_push_register(text, text);
create or replace function public.app_push_register(p_token text, p_lang text default 'tr', p_sessiz boolean default false)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into app_push_tokens (token, user_id, lang, sessiz)
  values (p_token, auth.uid(), case when p_lang = 'en' then 'en' else 'tr' end, coalesce(p_sessiz, false))
  on conflict (token) do update set user_id = excluded.user_id, lang = excluded.lang, sessiz = excluded.sessiz, created_at = now();
  delete from app_push_tokens where token in (
    select token from app_push_tokens where user_id = auth.uid() order by created_at desc offset 10);
end $$;
revoke all on function public.app_push_register(text, text, boolean) from public, anon;
grant execute on function public.app_push_register(text, text, boolean) to authenticated;
