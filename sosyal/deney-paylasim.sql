-- Yeni deneylerin toplulukta ve mesajlarda paylaşılabilmesi.
-- Eskiden iki denetim yalnızca ilk 14 deneyin adını kabul ediyordu. Artık ad biçimi denetlenir
-- (küçük harf ve tire, 2-40 karakter); hangi adın gerçek bir deney olduğunu site ve uygulama kendi listesinden bilir.
-- Var olan gönderi ve mesajlara dokunmaz.
begin;
alter table public.posts drop constraint if exists posts_sim_check;
alter table public.posts add constraint posts_sim_check check (sim is null or sim ~ '^[a-z][a-z-]{1,39}$');
do $$
declare f record; d text; y text; n int := 0;
begin
  for f in select p.oid from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname = 'public' and p.prosrc like '%''cift-sarkac''%' loop
    d := pg_get_functiondef(f.oid);
    y := regexp_replace(d, '\(d->>''sim''\) in \(''cift-sarkac''[^)]*\)', '(d->>''sim'') ~ ''^[a-z][a-z-]{1,39}$''');
    if y = d then raise exception 'mesaj denetimi beklenen biçimde değil'; end if;
    execute y; n := n + 1;
  end loop;
  if n <> 1 then raise exception 'beklenen 1 işlev, bulunan %', n; end if;
end $$;
commit;
