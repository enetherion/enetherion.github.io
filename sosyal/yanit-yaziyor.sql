-- Enetherion · yorumlara yanıt + sohbette "yazıyor…". Tekrar çalıştırmak güvenlidir.

-- 1) YORUMA YANIT (gönderi ve video). reply_to = yanıtlanan yorum; parent_id = konunun ilk yorumu (sunucu bulur, tek basamak girinti)
alter table public.comments add column if not exists parent_id bigint references public.comments(id) on delete cascade;
alter table public.comments add column if not exists reply_to bigint references public.comments(id) on delete set null;
alter table public.video_comments add column if not exists parent_id bigint references public.video_comments(id) on delete cascade;
alter table public.video_comments add column if not exists reply_to bigint references public.video_comments(id) on delete set null;
create index if not exists comments_parent_idx on public.comments (parent_id) where parent_id is not null;
create index if not exists comments_reply_idx on public.comments (reply_to) where reply_to is not null;
create index if not exists video_comments_parent_idx on public.video_comments (parent_id) where parent_id is not null;
create index if not exists video_comments_reply_idx on public.video_comments (reply_to) where reply_to is not null;

create or replace function public.tg_yorum_yanit() returns trigger
language plpgsql security definer set search_path = public as $$
declare kisi uuid; kok bigint; gizli boolean;
begin
  new.parent_id := null;
  if new.reply_to is null then return new; end if;
  if tg_table_name = 'comments' then
    select user_id, coalesce(parent_id, id), hidden into kisi, kok, gizli from comments where id = new.reply_to and post_id = new.post_id;
  else
    select user_id, coalesce(parent_id, id), hidden into kisi, kok, gizli from video_comments where id = new.reply_to and video_id = new.video_id;
  end if;
  if kisi is null or gizli then
    raise exception 'Yanıtladığın yorum artık yok. / The comment you replied to is gone.' using errcode = 'P0001';
  end if;
  if exists (select 1 from user_blocks where (blocker = kisi and blocked = new.user_id) or (blocker = new.user_id and blocked = kisi)) then
    raise exception 'Bu kişiye yanıt veremezsin. / You can''t reply to this person.' using errcode = 'P0001';
  end if;
  new.parent_id := kok;
  return new;
end $$;
drop trigger if exists comments_yanit on public.comments;
create trigger comments_yanit before insert on public.comments for each row execute function public.tg_yorum_yanit();
drop trigger if exists video_comments_yanit on public.video_comments;
create trigger video_comments_yanit before insert on public.video_comments for each row execute function public.tg_yorum_yanit();

-- 2) BİLDİRİM: yanıtlanan kişiye "yorumuna yanıt verdi"
alter table public.notifications add column if not exists video_id bigint references public.videos(id) on delete cascade;
alter table public.notifications add column if not exists video_comment_id bigint references public.video_comments(id) on delete cascade;
create index if not exists notifications_video_idx on public.notifications (video_id) where video_id is not null;
create index if not exists notifications_vcomment_idx on public.notifications (video_comment_id) where video_comment_id is not null;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('like','comment','follow','message','friend_req','friend_ok','reply'));

create or replace function public.tg_notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare kisi uuid; sahip uuid; grup bigint;
begin
  select user_id, group_id into sahip, grup from posts where id = new.post_id;
  if new.reply_to is not null then
    select user_id into kisi from comments where id = new.reply_to;
    if kisi is not null and kisi <> new.user_id
       and (grup is null or exists (select 1 from group_members where group_id = grup and user_id = kisi)) then
      insert into notifications (user_id, actor_id, kind, post_id, comment_id) values (kisi, new.user_id, 'reply', new.post_id, new.id);
    end if;
  end if;
  -- Gönderi sahibi aynı yorum için iki bildirim almasın
  if sahip <> new.user_id and sahip is distinct from kisi then
    insert into notifications (user_id, actor_id, kind, post_id, comment_id) values (sahip, new.user_id, 'comment', new.post_id, new.id);
  end if;
  return new;
end $$;

create or replace function public.tg_notify_video_reply() returns trigger
language plpgsql security definer set search_path = public as $$
declare kisi uuid; grup bigint;
begin
  if new.reply_to is null then return new; end if;
  select user_id into kisi from video_comments where id = new.reply_to;
  select group_id into grup from videos where id = new.video_id;
  if kisi is not null and kisi <> new.user_id
     and (grup is null or exists (select 1 from group_members where group_id = grup and user_id = kisi)) then
    insert into notifications (user_id, actor_id, kind, video_id, video_comment_id) values (kisi, new.user_id, 'reply', new.video_id, new.id);
  end if;
  return new;
end $$;
drop trigger if exists video_comments_notify on public.video_comments;
create trigger video_comments_notify after insert on public.video_comments for each row execute function public.tg_notify_video_reply();
revoke all on function public.tg_yorum_yanit(), public.tg_notify_video_reply(), public.tg_notify_comment() from public, anon, authenticated;

-- 3) "YAZIYOR…": hiçbir yere kaydedilmez, yalnızca o sohbettekilere anlık gider (özel kanal yaz:<sohbet no>).
--    Çevrim içi durumunu gizleyen kişi yazdığını göstermez, başkasınınkini de görmez; engelde gönderilmez.
create or replace function public.yaz_izni(konu text, gonder boolean) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare c bigint; ben uuid := auth.uid();
begin
  if ben is null or konu is null or konu !~ '^yaz:[0-9]{1,18}$' then return false; end if;
  c := split_part(konu, ':', 2)::bigint;
  if not is_participant(c) then return false; end if;
  if not coalesce((select show_online from profiles where id = ben), false) then return false; end if;
  if gonder then
    if is_banned() then return false; end if;
    if exists (select 1 from conversations v join user_blocks b
                 on (b.blocker = v.a and b.blocked = v.b) or (b.blocker = v.b and b.blocked = v.a)
               where v.id = c and v.group_id is null) then return false; end if;
  end if;
  return true;
end $$;
revoke all on function public.yaz_izni(text, boolean) from public, anon;
grant execute on function public.yaz_izni(text, boolean) to authenticated;
drop policy if exists yaziyor_oku on realtime.messages;
create policy yaziyor_oku on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast' and (select public.yaz_izni((select realtime.topic()), false)));
drop policy if exists yaziyor_yaz on realtime.messages;
create policy yaziyor_yaz on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast' and (select public.yaz_izni((select realtime.topic()), true)));
