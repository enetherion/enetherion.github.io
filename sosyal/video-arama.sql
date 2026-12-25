-- VİDEO ve KANAL ARAMA. Tekrar çalıştırılabilir. (gonderi-arama.sql ve arkadas.sql'den sonra)
-- Her sözcük; başlık, etiket, kanal adı, kategori, deney ya da açıklamadaki bir sözcüğün başıyla eşleşmeli.
-- "security invoker": satır kuralları aynen geçerli, kişinin göremediği video sonuçta çıkmaz. Grup videoları aranmaz.
create or replace function public.ara_sozcuk(q text) returns text[]
language sql stable parallel safe set search_path = public as $$
  select array_agg('% ' || w || '%') from (select w from regexp_split_to_table(btrim(ara_sade(left(q, 60))), '\s+') w where w <> '' limit 6) x where char_length(btrim(q)) >= 2;
$$;
-- p_sira: ilgi | yeni | izlenme · p_sure: hepsi | kisa (2 dk altı) | orta (2-5 dk) | uzun (5 dk üstü)
create or replace function public.ara_video(q text, p_sira text default 'ilgi', p_sure text default 'hepsi', p_atla int default 0) returns table (id bigint, puan int)
language sql stable security invoker set search_path = public as $$
  with soz as (select ara_sozcuk(q) as l),
  b as (
    select v.id, v.views, v.created_at,
           case when ara_sade(v.title) like all (soz.l) then 3
                when ara_sade(concat_ws(' ', v.title, array_to_string(v.tags, ' '), p.display_name, p.username, v.category, v.sim)) like all (soz.l) then 2 else 1 end as puan
      from videos v join profiles p on p.id = v.user_id, soz
     where soz.l is not null and v.group_id is null and not v.hidden
       and (p_sure = 'hepsi' or (p_sure = 'kisa' and v.duration < 120) or (p_sure = 'orta' and v.duration between 120 and 300) or (p_sure = 'uzun' and v.duration > 300))
       and ara_sade(concat_ws(' ', v.title, array_to_string(v.tags, ' '), p.display_name, p.username, v.category, v.sim, v.description)) like all (soz.l))
  select b.id, b.puan from b
   order by case when p_sira = 'ilgi' then b.puan end desc nulls last, case when p_sira in ('ilgi','izlenme') then b.views end desc nulls last, b.created_at desc, b.id desc
   limit 24 offset greatest(0, least(coalesce(p_atla, 0), 480));
$$;
-- Kanal: herkese açık en az bir videosu olan kişi
create or replace function public.ara_kanal(q text) returns table (id uuid, username text, display_name text, avatar text, photo text, video int)
language sql stable security invoker set search_path = public as $$
  select p.id, p.username::text, p.display_name::text, p.avatar::text, p.photo::text, c.n::int
    from (select ara_sozcuk(q) as l) soz, profiles p
    cross join lateral (select count(*) n from videos v where v.user_id = p.id and v.group_id is null and not v.hidden and v.visibility = 'public') c
   where soz.l is not null and ara_sade(p.display_name || ' ' || p.username) like all (soz.l) and c.n > 0
   order by c.n desc, p.username limit 20;
$$;
revoke all on function public.ara_sozcuk(text), public.ara_video(text, text, text, int), public.ara_kanal(text) from public;
grant execute on function public.ara_sozcuk(text), public.ara_video(text, text, text, int), public.ara_kanal(text) to anon, authenticated;
