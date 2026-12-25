-- Enetherion · Video ayrıntıları: görünürlük, kategori, düzey, dil, etiketler, kaynaklar, ilgili deney, yorum ayarı
-- Tekrar çalıştırmak güvenlidir. (video.sql ve gruplar.sql'den sonra)
create or replace function public.video_tags_ok(t text[]) returns boolean language sql immutable set search_path = public as $$
  select coalesce(cardinality(t), 0) <= 12 and coalesce(bool_and(x is not null and char_length(x) between 2 and 30 and x !~ '[<>"#,[:cntrl:]]'), true) from unnest(t) x;
$$;
create or replace function public.video_sources_ok(s jsonb) returns boolean language plpgsql immutable set search_path = public as $$
declare e jsonb;
begin
  if jsonb_typeof(s) <> 'array' or jsonb_array_length(s) > 10 then return false; end if;
  for e in select * from jsonb_array_elements(s) loop
    if jsonb_typeof(e) <> 'object' or exists (select 1 from jsonb_object_keys(e) k where k not in ('ad','url')) then return false; end if;
    if coalesce(e->>'url', '') !~ '^https?://[^[:space:]"''<>]{4,}$' or char_length(e->>'url') > 400 or char_length(coalesce(e->>'ad', '')) > 120 then return false; end if;
  end loop;
  return true;
end $$;

alter table public.videos
  add column if not exists visibility  text not null default 'public',
  add column if not exists comments_on boolean not null default true,
  add column if not exists category    text not null default 'diger',
  add column if not exists level       text not null default 'herkes',
  add column if not exists lang        text not null default 'tr',
  add column if not exists tags        text[] not null default '{}',
  add column if not exists sources     jsonb not null default '[]',
  add column if not exists sim         text,
  add column if not exists synthetic   boolean not null default false,
  add column if not exists license     text not null default 'standart';
alter table public.videos drop constraint if exists videos_ayrinti_check;
alter table public.videos add constraint videos_ayrinti_check check (
  visibility in ('public','followers','private')
  and category in ('fizik','uzay','kimya','biyoloji','matematik','teknoloji','dunya','saglik','tarih','deney','egitim','gunluk','eglence','muzik','oyun','diger')
  and level in ('herkes','orta','ileri') and lang in ('tr','en','de','es','fr','ar','ru','yok','diger')
  and license in ('standart','ccby','kamu') and (sim is null or sim ~ '^[a-z-]{2,20}$')
  and public.video_tags_ok(tags) and public.video_sources_ok(sources));
create index if not exists videos_kat on public.videos (category, created_at desc);
create index if not exists videos_tags on public.videos using gin (tags);
grant update (visibility, comments_on, category, level, lang, tags, sources, sim, synthetic, license) on public.videos to authenticated;
grant select on public.follows to service_role;

-- Görünürlük: herkese açık / yalnızca takipçiler / yalnızca ben
create or replace function public.can_see_video(sahip uuid, gorunum text) returns boolean
language sql stable security definer set search_path = public as $$
  select gorunum = 'public' or sahip = auth.uid() or public.is_admin()
         or (gorunum = 'followers' and exists (select 1 from follows where follower = auth.uid() and followee = sahip));
$$;
grant execute on function public.can_see_video(uuid, text) to anon, authenticated;
drop policy if exists videos_read on public.videos;
create policy videos_read on public.videos for select using (
  (not hidden or user_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_mod(group_id)))
  and (group_id is null or public.can_see_group(group_id))
  and public.can_see_video(user_id, visibility));
drop policy if exists video_comments_add on public.video_comments;
create policy video_comments_add on public.video_comments for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned()
              and exists (select 1 from videos v where v.id = video_id and not v.hidden and v.comments_on
                          and (v.group_id is null or public.is_group_member(v.group_id))));
drop policy if exists video_likes_read on public.video_likes;
create policy video_likes_read on public.video_likes for select using (user_id = auth.uid() or exists (select 1 from videos v where v.id = video_id));
drop policy if exists video_reports_add on public.video_reports;
create policy video_reports_add on public.video_reports for insert to authenticated
  with check (reporter = auth.uid() and exists (select 1 from videos v where v.id = video_id));
create or replace function public.video_view(vid bigint) returns void
language sql security definer set search_path = public as $$
  update videos set views = views + 1 where id = vid and not hidden and (group_id is null or public.can_see_group(group_id))
                                        and public.can_see_video(user_id, visibility);
$$;

-- "Verilerimi indir" yeni bilgileri de içersin
do $$
declare d text := pg_get_functiondef('public.export_my_data()'::regprocedure);
begin
  if position('v.visibility' in d) = 0 then
    d := replace(d, '''bilim'', v.sci_status,', '''bilim'', v.sci_status, ''ayrinti'', jsonb_build_object(''gorunurluk'', v.visibility, ''kategori'', v.category, ''duzey'', v.level, ''dil'', v.lang, ''etiketler'', v.tags, ''kaynaklar'', v.sources, ''deney'', v.sim, ''lisans'', v.license),');
    if position('v.visibility' in d) = 0 then raise exception 'export_my_data guncellenemedi'; end if;
    execute d;
  end if;
end $$;
