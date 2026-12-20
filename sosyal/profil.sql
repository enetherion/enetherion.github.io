-- Fizik Oyun Alanı · gelişmiş profil (fotoğraf, kapak, konum, bağlantılar) ve yönetim kaydı
-- Supabase SQL Editor'da bir kez çalıştırılır; tekrar çalıştırmak güvenlidir.

-- ---------------------------------------------------------------------
-- PROFİL ALANLARI
-- ---------------------------------------------------------------------
alter table public.profiles add column if not exists photo    text;
alter table public.profiles add column if not exists banner   text;
alter table public.profiles add column if not exists location text  not null default '';
alter table public.profiles add column if not exists links    jsonb not null default '[]'::jsonb;

-- Tanıtım yazısı 160 yerine 300 karakter
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.profiles'::regclass and contype = 'c'
             and pg_get_constraintdef(oid) like '%char_length(bio)%' loop
    execute format('alter table public.profiles drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.profiles add constraint profiles_bio_len check (char_length(bio) <= 300);
alter table public.profiles drop constraint if exists profiles_location_len;
alter table public.profiles add constraint profiles_location_len check (char_length(location) <= 40);

create or replace function public.tg_profile_extra() returns trigger
language plpgsql set search_path = public as $$
declare l jsonb;
begin
  if new.photo is not null and new.photo !~ ('^' || new.id || '/p_[a-z0-9]{6,24}\.webp$') then
    raise exception 'Geçersiz profil fotoğrafı.' using errcode = 'P0001';
  end if;
  if new.banner is not null and new.banner !~ ('^' || new.id || '/b_[a-z0-9]{6,24}\.webp$') then
    raise exception 'Geçersiz kapak görseli.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(new.links) <> 'array' or jsonb_array_length(new.links) > 5 then
    raise exception 'En fazla 5 bağlantı ekleyebilirsin.' using errcode = 'P0001';
  end if;
  for l in select * from jsonb_array_elements(new.links) loop
    if jsonb_typeof(l) <> 'string' or char_length(l #>> '{}') > 200
       or (l #>> '{}') !~ '^https://[A-Za-z0-9.-]+\.[A-Za-z]{2,}(:[0-9]{2,5})?(/[^\s<>"''`]*)?$' then
      raise exception 'Bağlantılar https:// ile başlayan geçerli adresler olmalı.' using errcode = 'P0001';
    end if;
  end loop;
  if public.is_religious_name(new.location) then
    raise exception 'Dinî adlar kullanılamaz.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_extra on public.profiles;
create trigger profiles_extra before insert or update on public.profiles
  for each row execute function public.tg_profile_extra();

-- ---------------------------------------------------------------------
-- PROFİL FOTOĞRAFI / KAPAK DEPOSU
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp'])
on conflict (id) do update set public = true, file_size_limit = 2097152, allowed_mime_types = array['image/webp'];

drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select using (bucket_id = 'avatars');
drop policy if exists avatars_insert on storage.objects;
create policy avatars_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text and not public.is_banned());
drop policy if exists avatars_delete on storage.objects;
create policy avatars_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));

-- ---------------------------------------------------------------------
-- YÖNETİM KAYDI: silinen hesaplar ve engellemeler sebebiyle saklanır
-- ---------------------------------------------------------------------
create table if not exists public.admin_log (
  id         bigserial primary key,
  admin_id   uuid references public.profiles(id) on delete set null,
  action     text not null check (action in ('delete','ban','unban')),
  target     text not null,
  reason     text not null default '',
  created_at timestamptz not null default now()
);
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
grant select on public.admin_log to authenticated;
drop policy if exists admin_log_read on public.admin_log;
create policy admin_log_read on public.admin_log for select using (public.is_admin());

drop function if exists public.admin_delete_user(uuid);
create or replace function public.admin_delete_user(target uuid, why text) returns void
language plpgsql security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if exists (select 1 from admins where user_id = target) then raise exception 'cannot delete an admin'; end if;
  if char_length(trim(coalesce(why, ''))) < 2 then
    raise exception 'Silme sebebi gerekli.' using errcode = 'P0001';
  end if;
  insert into admin_log (admin_id, action, target, reason)
    select auth.uid(), 'delete', '@' || p.username || ' (' || p.display_name || ')', left(trim(why), 300)
    from profiles p where p.id = target;
  delete from auth.users where id = target;
end $$;
revoke all on function public.admin_delete_user(uuid, text) from public, anon;
grant execute on function public.admin_delete_user(uuid, text) to authenticated;

-- Engelleme / engel kaldırma da kayda geçer
create or replace function public.tg_ban_log() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    insert into admin_log (admin_id, action, target, reason)
      select auth.uid(), 'unban', '@' || username, '' from profiles where id = old.user_id;
    return old;
  end if;
  insert into admin_log (admin_id, action, target, reason)
    select auth.uid(), 'ban', '@' || username, new.reason from profiles where id = new.user_id;
  return new;
end $$;
drop trigger if exists bans_log on public.bans;
create trigger bans_log after insert or delete on public.bans
  for each row execute function public.tg_ban_log();

create or replace function public.admin_history() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return coalesce((select json_agg(x order by x.created_at desc) from (
    select l.action, l.target, l.reason, l.created_at, a.username as by
    from admin_log l left join profiles a on a.id = l.admin_id
    order by l.created_at desc limit 100) x), '[]'::json);
end $$;
revoke all on function public.admin_history() from public, anon;
grant execute on function public.admin_history() to authenticated;
