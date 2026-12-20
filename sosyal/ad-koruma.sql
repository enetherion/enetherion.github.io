-- Fizik Oyun Alanı · "Enetherion" adı koruması v2
-- Benzer görünen harfler (Kiril/Yunan), Türkçe İ/ı, aksanlı harfler, sayı hileleri (3→e, 0→o, 1→i),
-- araya konan işaretler, harf tekrarı ve 1-2 harf farkı da engellenir.
create extension if not exists unaccent with schema extensions;
create extension if not exists fuzzystrmatch with schema extensions;

create or replace function public.name_skeleton(t text) returns text
language plpgsql stable set search_path = public, extensions as $$
declare s text := coalesce(t, '');
begin
  s := replace(replace(s, 'İ', 'i'), 'I', 'i');
  s := lower(s);
  s := translate(s, 'ıаеорсухкмтвніјѕԁһɩιοαερτυνκ', 'iaeopcyxkmtbhijsdhiioaeptuvk');
  s := extensions.unaccent(s);
  s := translate(s, '013457@$!|', 'oieastasil');
  s := regexp_replace(s, '[^a-z]', '', 'g');
  s := regexp_replace(s, '(.)\1+', '\1', 'g');
  return s;
end $$;

-- "enetherion"a çok benziyor mu? (içinde geçiyor ya da herhangi bir parçası en fazla 2 harf farklı)
create or replace function public.looks_like_founder(t text) returns boolean
language plpgsql stable set search_path = public, extensions as $$
declare s text := public.name_skeleton(t); n int := char_length(s); i int; l int;
begin
  if s like '%netherion%' or s like '%enetheri%' then return true; end if;
  for l in 8..12 loop
    for i in 1..greatest(n - l + 1, 0) loop
      if extensions.levenshtein(substr(s, i, l), 'enetherion') <= 2 then return true; end if;
    end loop;
  end loop;
  return n between 6 and 7 and extensions.levenshtein(s, 'enetherion') <= 3;
end $$;

create or replace function public.tg_profile_names() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare
  u text := public.name_skeleton(new.username::text);
  d text := public.name_skeleton(new.display_name);
  admin boolean := exists (select 1 from admins where user_id = new.id);
begin
  if not admin and (
       public.looks_like_founder(new.username::text) or public.looks_like_founder(new.display_name)
    or u in ('admin','administrator','moderator','mod','suport','destek','yonetici','oficial','resmi',
             'staf','team','fizikoyunalani','physicsplayground','rot','system','sistem')
    or d in ('admin','administrator','moderator','yonetici','fizikoyunalani','physicsplayground','kurucu','founder')
  ) then
    raise exception 'Bu ad ayrılmıştır / This name is reserved.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.username <> old.username then
    raise exception 'Kullanıcı adı değiştirilemez.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists profiles_names on public.profiles;
create trigger profiles_names before insert or update on public.profiles
  for each row execute function public.tg_profile_names();
