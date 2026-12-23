-- Enetherion · Android uygulamasına anında bildirim (Firebase Cloud Messaging)
-- Cihaz adresleri burada durur; Firebase gizli anahtarı veritabanında DEĞİL, Supabase Secrets'tadır.
create table if not exists public.app_push_tokens (
  token       text primary key check (char_length(token) between 20 and 4096),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  lang        text not null default 'tr' check (lang in ('tr', 'en')),
  created_at  timestamptz not null default now()
);
create index if not exists app_push_tokens_user_idx on public.app_push_tokens (user_id);
alter table public.app_push_tokens enable row level security;
revoke all on public.app_push_tokens from anon, authenticated;
grant select, delete on public.app_push_tokens to service_role;

-- Aynı telefon başka hesaba geçtiyse eski kayıt o hesaptan düşer; kişi başı en fazla 10 cihaz
create or replace function public.app_push_register(p_token text, p_lang text default 'tr')
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into app_push_tokens (token, user_id, lang)
  values (p_token, auth.uid(), case when p_lang = 'en' then 'en' else 'tr' end)
  on conflict (token) do update set user_id = excluded.user_id, lang = excluded.lang, created_at = now();
  delete from app_push_tokens where token in (
    select token from app_push_tokens where user_id = auth.uid() order by created_at desc offset 10);
end $$;
create or replace function public.app_push_unregister(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from app_push_tokens where token = p_token and user_id = auth.uid();
$$;
revoke all on function public.app_push_register(text, text), public.app_push_unregister(text) from public, anon;
grant execute on function public.app_push_register(text, text), public.app_push_unregister(text) to authenticated;

create or replace function public.tg_push_notify() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  if exists (select 1 from push_subscriptions where user_id = new.user_id)
     or exists (select 1 from app_push_tokens where user_id = new.user_id) then
    perform net.http_post(
      url     := 'https://wjghqvuhbalyocxecqtz.supabase.co/functions/v1/push',
      body    := jsonb_build_object('id', new.id),
      headers := '{"Content-Type": "application/json"}'::jsonb);
  end if;
  return new;
exception when others then
  return new;
end $$;
