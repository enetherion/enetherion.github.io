-- GÖNDERİ ARAMA. Tekrar çalıştırılabilir.
-- Yazılan her sözcük, gönderideki ya da eklenen deneyin adındaki bir sözcüğün başıyla eşleşmeli ("kırıl" → "kırılma", ama "ay" → "olay" değil); büyük/küçük harf ve ı/i, ş/s, ğ/g farkı aranmaz.
-- "security invoker": satır kuralları aynen geçerli. Gizlenen, engellenen kişilerin ve kapalı grupların gönderileri çıkmaz; grup gönderileri hiç aranmaz.
create extension if not exists unaccent with schema extensions;
create or replace function public.ara_sade(s text) returns text
language sql stable parallel safe set search_path = '' as $$ select ' ' || pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.lower(extensions.unaccent(coalesce(s, ''))), '[^[:alnum:]]+', ' ', 'g')) $$;
create or replace function public.ara_gonderi(q text, once timestamptz default null) returns setof public.posts
language sql stable security invoker set search_path = public as $$
  with soz as (
    select array_agg('% ' || w || '%') as l
      from (select w from regexp_split_to_table(trim(ara_sade(left(q, 60))), '\s+') w where w <> '' limit 6) x)
  select p.* from posts p, soz
   where char_length(trim(q)) >= 2 and soz.l is not null and p.group_id is null and not p.hidden
     and (once is null or p.created_at < once)
     and ara_sade(p.body || ' ' || coalesce(p.sim, '')) like all (soz.l)
   order by p.created_at desc limit 20;
$$;
revoke all on function public.ara_sade(text), public.ara_gonderi(text, timestamptz) from public;
grant execute on function public.ara_sade(text), public.ara_gonderi(text, timestamptz) to anon, authenticated;
