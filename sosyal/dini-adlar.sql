-- Fizik Oyun Alanı · dinî adların kullanıcı adı / görünen ad olarak alınmasını engeller.
-- Tanrı adları, peygamber ve dinî unvanlar, kutsal kitaplar ve kutsal/kötü figürler yasak.
-- Muhammed, Mehmet, Ali, İsa, Musa gibi yaygın kişi adları tek başına SERBEST (gerçek insanların adı);
-- ama "Hz.", "Peygamber", "Mesih" gibi unvanlarla birlikte kullanılamaz.

-- Tekrar eden harfleri birleştirmeden normalleştirme ("allah" -> "allah")
create or replace function public.name_plain(t text) returns text
language plpgsql stable set search_path = public, extensions as $$
declare s text := coalesce(t, '');
begin
  s := replace(replace(s, 'İ', 'i'), 'I', 'i');
  s := lower(s);
  s := translate(s, 'ıаеорсухкмтвніјѕԁһɩιοαερτυνκ', 'iaeopcyxkmtbhijsdhiioaeptuvk');
  s := extensions.unaccent(s);
  s := translate(s, '013457@$!|', 'oieastasil');
  return regexp_replace(s, '[^a-z]', '', 'g');
end $$;

create or replace function public.is_religious_name(t text) returns boolean
language plpgsql stable set search_path = public, extensions as $$
declare
  whole text := public.name_plain(t);
  w text;
  -- adın herhangi bir yerinde geçmesi yeterli olan, karışma ihtimali düşük sözcükler
  inside text[] := array['allah','tanri','peygamber','prophet','jehovah','yahweh','yehova','elohim','messiah',
    'resulullah','rasulullah','hazreti','antichrist','lucifer','deccal','dajjal','seytan','satan','iblis',
    'kuranikerim','kitabimukaddes','holyspirit','ruhulkudus','godfather'];
  -- yalnızca ayrı bir sözcük olarak yasak olanlar (başka sözcüklerin içinde geçebildikleri için)
  words text[] := array['god','gods','goddess','rab','rabb','rabbim','yaradan','yaratan','mevla','hz',
    'jesus','christ','christos','mesih','isamesih','buddha','krishna','shiva','vishnu','brahma','jahve',
    'imam','seyh','pope','halife','caliph','mehdi','mahdi','pir','evliya','kuran','quran','koran','incil',
    'bible','tevrat','torah','zebur','talmud','vatikan','vatican','kabe','kaaba'];
begin
  foreach w in array inside loop
    if position(w in whole) > 0 then return true; end if;
  end loop;
  -- sözcüklere böl: boşluk, nokta, alt çizgi, tire vb. ile
  foreach w in array regexp_split_to_array(coalesce(t,''), '[^[:alnum:]]+') loop
    if public.name_plain(w) = any (words) then return true; end if;
  end loop;
  return whole = any (words);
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
  if public.is_religious_name(new.username::text) or public.is_religious_name(new.display_name) then
    raise exception 'Dinî adlar kullanıcı adı ya da görünen ad olarak kullanılamaz. / Religious names can''t be used as names.' using errcode = 'P0001';
  end if;
  if tg_op = 'UPDATE' and new.username <> old.username then
    raise exception 'Kullanıcı adı değiştirilemez.' using errcode = 'P0001';
  end if;
  return new;
end $$;
