-- PROFİL ŞİKÂYETİ: reports tablosuna kişi hedefi eklenir. Veri silinmez, tekrar çalıştırılabilir.
-- Profil kendiliğinden gizlenmez; şikâyet yalnızca yönetim paneline düşer, kararı yönetici verir.
begin;
alter table public.reports add column if not exists person_id uuid references public.profiles(id) on delete cascade;
alter table public.reports drop constraint if exists reports_one_target;
alter table public.reports add constraint reports_one_target check (num_nonnulls(post_id, comment_id, message_id, person_id) = 1);
alter table public.reports drop constraint if exists reports_not_self;
alter table public.reports add constraint reports_not_self check (person_id is null or person_id <> reporter);
create unique index if not exists reports_once_person on public.reports (reporter, person_id) where person_id is not null;

create or replace function public.tg_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare grp boolean;
begin
  if new.person_id is not null then return null; end if;
  if new.post_id is not null then
    update posts set report_count = report_count + 1,
                     hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.post_id;
  elsif new.comment_id is not null then
    update comments set report_count = report_count + 1,
                        hidden = hidden or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.comment_id;
  else
    select c.group_id is not null into grp from messages m join conversations c on c.id = m.conv_id where m.id = new.message_id;
    update messages set report_count = report_count + 1,
                        hidden = hidden or not coalesce(grp, false) or report_count + 1 >= 3 or new.reason = 'child'
     where id = new.message_id;
  end if;
  return null;
end $$;

create or replace function public.admin_reports() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return coalesce((
    select json_agg(r order by r.created_at desc) from (
      select rp.id, rp.reason, rp.note, rp.created_at,
             rep.username as reporter,
             rp.post_id, rp.comment_id, rp.message_id, rp.person_id,
             coalesce(p.body, c.body, m.body, case when rp.person_id is not null then concat_ws(' · ', au.display_name, nullif(au.bio, '')) end) as body,
             coalesce(p.hidden, c.hidden, m.hidden, false) as hidden,
             coalesce(p.report_count, c.report_count, m.report_count, (select count(*) from reports x where x.person_id = rp.person_id)::int) as report_count,
             au.id as author_id, au.username as author,
             exists (select 1 from bans b where b.user_id = au.id) as author_banned
        from reports rp
        join profiles rep on rep.id = rp.reporter
        left join posts p on p.id = rp.post_id
        left join comments c on c.id = rp.comment_id
        left join messages m on m.id = rp.message_id
        left join profiles au on au.id = coalesce(p.user_id, c.user_id, m.sender, rp.person_id)
       order by rp.created_at desc
       limit 200
    ) r), '[]'::json);
end $$;
commit;
