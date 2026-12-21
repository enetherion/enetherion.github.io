-- Fizik Oyun Alanı · GRUPLAR
-- Açık grup: herkes içeriği görür ve katılır. Gizli grup: adı ve açıklaması görünür, içeriği yalnızca
-- üyeler görür; katılmak için istek (yönetici onayı) ya da davet bağlantısı gerekir.
-- Her grupta: grup akışı (posts.group_id), grup sohbeti (conversations.group_id, mesajlaşma altyapısı),
-- grup videoları (videos.group_id).
-- Kurucu (owner) > yardımcı yönetici (mod) > üye. Site yöneticisi her gruba müdahale edebilir.
-- Tüm yazma işlemleri aşağıdaki fonksiyonlarla yapılır. Tekrar çalıştırmak güvenlidir.

-- ---------------------------------------------------------------------
-- TABLOLAR
-- ---------------------------------------------------------------------
create table if not exists public.groups (
  id           bigint generated always as identity primary key,
  slug         text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  name         text not null check (char_length(btrim(name)) between 3 and 60),
  description  text not null default '' check (char_length(description) <= 500),
  emoji        text not null default '🔭' check (char_length(emoji) between 1 and 8),
  privacy      text not null default 'open' check (privacy in ('open','private')),
  owner        uuid not null references public.profiles(id) on delete cascade,
  member_count int not null default 0,
  invite_code  text not null default encode(extensions.gen_random_bytes(9), 'hex'),
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists groups_members on public.groups (member_count desc) where not hidden;

create table if not exists public.group_members (
  group_id   bigint not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  role       text not null default 'member' check (role in ('owner','mod','member')),
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index if not exists group_members_user on public.group_members (user_id);

create table if not exists public.group_requests (
  group_id   bigint not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create table if not exists public.group_bans (
  group_id   bigint not null references public.groups(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- Grup içerikleri
alter table public.posts  add column if not exists group_id bigint references public.groups(id) on delete cascade;
alter table public.videos add column if not exists group_id bigint references public.groups(id) on delete cascade;
create index if not exists posts_group on public.posts (group_id, created_at desc) where group_id is not null;
create index if not exists videos_group on public.videos (group_id, created_at desc) where group_id is not null;

-- Grup sohbeti: her grubun tek bir "sohbeti" olur (a ve b boş, group_id dolu)
alter table public.conversations alter column a drop not null;
alter table public.conversations alter column b drop not null;
alter table public.conversations add column if not exists group_id bigint unique references public.groups(id) on delete cascade;
alter table public.conversations drop constraint if exists conversations_kind_check;
alter table public.conversations add constraint conversations_kind_check check (
  (group_id is null and a is not null and b is not null) or (group_id is not null and a is null and b is null));

-- ---------------------------------------------------------------------
-- YARDIMCILAR
-- ---------------------------------------------------------------------
create or replace function public.group_role(gid bigint) returns text
language sql stable security definer set search_path = public as $$
  select role from group_members where group_id = gid and user_id = auth.uid();
$$;
create or replace function public.is_group_member(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;
create or replace function public.is_group_mod(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid() and role in ('owner','mod'))
         or public.is_admin();
$$;
-- İçeriği görebilir miyim? (açık ve gizlenmemiş grup, ya da üye, ya da site yöneticisi)
create or replace function public.can_see_group(gid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from groups g where g.id = gid and
                 ((g.privacy = 'open' and not g.hidden) or public.is_group_member(gid) or public.is_admin()));
$$;
revoke all on function public.group_role(bigint), public.is_group_member(bigint), public.is_group_mod(bigint), public.can_see_group(bigint) from public;
grant execute on function public.group_role(bigint), public.is_group_member(bigint), public.is_group_mod(bigint), public.can_see_group(bigint) to anon, authenticated;

-- Üye sayısı
create or replace function public.tg_group_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update groups set member_count = member_count + 1 where id = new.group_id;
  else update groups set member_count = greatest(member_count - 1, 0) where id = old.group_id; end if;
  return null;
end $$;
drop trigger if exists group_members_count on public.group_members;
create trigger group_members_count after insert or delete on public.group_members
  for each row execute function public.tg_group_count();

-- Grup adı/açıklaması: kurucu adı ve dinî adlar kullanılamaz
create or replace function public.tg_group_names() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
begin
  new.name := btrim(new.name); new.description := btrim(coalesce(new.description, ''));
  if not public.is_admin() and (public.looks_like_founder(new.name) or public.looks_like_founder(new.slug)
     or public.is_religious_name(new.name) or public.is_religious_name(new.slug)
     or new.slug ~ '(admin|moderat|yonetic|resmi|official|destek|support)') then
    raise exception 'Bu grup adı kullanılamaz.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists groups_names on public.groups;
create trigger groups_names before insert or update of name, slug on public.groups
  for each row execute function public.tg_group_names();

-- ---------------------------------------------------------------------
-- İZİNLER (doğrudan yazma yok; davet kodu sütunu gizli)
-- ---------------------------------------------------------------------
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.group_requests enable row level security;
alter table public.group_bans enable row level security;
revoke all on public.groups, public.group_members, public.group_requests, public.group_bans from anon, authenticated;
grant select (id, slug, name, description, emoji, privacy, owner, member_count, hidden, created_at) on public.groups to anon, authenticated;
grant select on public.group_members to anon, authenticated;
grant select on public.group_requests to authenticated;
grant select on public.group_bans to authenticated;
grant all on public.groups, public.group_members, public.group_requests, public.group_bans to service_role;

drop policy if exists groups_read on public.groups;
create policy groups_read on public.groups for select using (not hidden or public.is_group_member(id) or public.is_admin());
drop policy if exists group_members_read on public.group_members;
create policy group_members_read on public.group_members for select using (public.can_see_group(group_id) or user_id = auth.uid());
drop policy if exists group_requests_read on public.group_requests;
create policy group_requests_read on public.group_requests for select to authenticated using (user_id = auth.uid() or public.is_group_mod(group_id));
drop policy if exists group_bans_read on public.group_bans;
create policy group_bans_read on public.group_bans for select to authenticated using (public.is_group_mod(group_id));

-- ---------------------------------------------------------------------
-- GRUP İŞLEMLERİ
-- ---------------------------------------------------------------------
create or replace function public.group_create(p_name text, p_slug text, p_desc text, p_emoji text, p_privacy text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); gid bigint; cid bigint;
begin
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'Önce profil oluştur.' using errcode = 'P0001'; end if;
  if is_banned() then raise exception 'Hesabın engellendi.' using errcode = 'P0001'; end if;
  if not is_admin() then
    if (select count(*) from groups where owner = me) >= 5 then
      raise exception 'En fazla 5 grup kurabilirsin.' using errcode = 'P0001'; end if;
    if (select count(*) from groups where owner = me and created_at > now() - interval '1 day') >= 2 then
      raise exception 'Bugün en fazla 2 grup kurabilirsin.' using errcode = 'P0001'; end if;
  end if;
  if exists (select 1 from groups where slug = lower(btrim(p_slug))) then
    raise exception 'Bu grup adresi alınmış.' using errcode = 'P0001'; end if;
  insert into groups (slug, name, description, emoji, privacy, owner)
    values (lower(btrim(p_slug)), p_name, coalesce(p_desc, ''), coalesce(nullif(btrim(p_emoji), ''), '🔭'), coalesce(p_privacy, 'open'), me)
    returning id into gid;
  insert into group_members (group_id, user_id, role) values (gid, me, 'owner');
  insert into conversations (group_id, created_by) values (gid, me) returning id into cid;
  return gid;
end $$;

create or replace function public.group_update(gid bigint, p_name text, p_desc text, p_emoji text, p_privacy text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (group_role(gid) = 'owner' or is_admin()) then raise exception 'Yalnızca grup kurucusu değiştirebilir.' using errcode = 'P0001'; end if;
  update groups set name = p_name, description = coalesce(p_desc, ''), emoji = coalesce(nullif(btrim(p_emoji), ''), emoji),
                    privacy = coalesce(p_privacy, privacy) where id = gid;
end $$;

-- Katıl: açık grupta hemen üye, gizli grupta istek
create or replace function public.group_join(gid bigint) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g groups;
begin
  select * into g from groups where id = gid;
  if g.id is null or (g.hidden and not is_admin()) then raise exception 'Grup bulunamadı.' using errcode = 'P0001'; end if;
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'Önce profil oluştur.' using errcode = 'P0001'; end if;
  if is_banned() or exists (select 1 from group_bans where group_id = gid and user_id = me) then
    raise exception 'Bu gruba katılamazsın.' using errcode = 'P0001'; end if;
  if exists (select 1 from group_members where group_id = gid and user_id = me) then return 'member'; end if;
  if (select count(*) from group_members where user_id = me) >= 100 then
    raise exception 'En fazla 100 gruba üye olabilirsin.' using errcode = 'P0001'; end if;
  if g.privacy = 'open' then
    insert into group_members (group_id, user_id) values (gid, me) on conflict do nothing;
    return 'member';
  end if;
  insert into group_requests (group_id, user_id) values (gid, me) on conflict do nothing;
  return 'requested';
end $$;

-- Davet bağlantısıyla katıl (gizli gruplar için)
create or replace function public.group_join_invite(p_slug text, p_code text) returns bigint
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); g groups;
begin
  select * into g from groups where slug = p_slug and invite_code = p_code and not hidden;
  if g.id is null then raise exception 'Davet bağlantısı geçersiz ya da yenilenmiş.' using errcode = 'P0001'; end if;
  if me is null or not exists (select 1 from profiles where id = me) then raise exception 'Önce profil oluştur.' using errcode = 'P0001'; end if;
  if is_banned() or exists (select 1 from group_bans where group_id = g.id and user_id = me) then
    raise exception 'Bu gruba katılamazsın.' using errcode = 'P0001'; end if;
  if (select count(*) from group_members where user_id = me) >= 100 then
    raise exception 'En fazla 100 gruba üye olabilirsin.' using errcode = 'P0001'; end if;
  insert into group_members (group_id, user_id) values (g.id, me) on conflict do nothing;
  delete from group_requests where group_id = g.id and user_id = me;
  return g.id;
end $$;

create or replace function public.group_leave(gid bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if group_role(gid) = 'owner' then raise exception 'Kurucu gruptan ayrılamaz; grubu silebilirsin.' using errcode = 'P0001'; end if;
  delete from group_members where group_id = gid and user_id = auth.uid();
  delete from group_requests where group_id = gid and user_id = auth.uid();
end $$;

create or replace function public.group_invite(gid bigint, renew boolean default false) returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if not is_group_mod(gid) then raise exception 'forbidden'; end if;
  if renew then update groups set invite_code = encode(extensions.gen_random_bytes(9), 'hex') where id = gid; end if;
  select invite_code into c from groups where id = gid;
  return c;
end $$;

create or replace function public.group_answer(gid bigint, target uuid, approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_group_mod(gid) then raise exception 'forbidden'; end if;
  if not exists (select 1 from group_requests where group_id = gid and user_id = target) then return; end if;
  delete from group_requests where group_id = gid and user_id = target;
  if approve then insert into group_members (group_id, user_id) values (gid, target) on conflict do nothing; end if;
end $$;

-- Üyeyi çıkar (isteğe bağlı: bir daha katılamasın)
create or replace function public.group_kick(gid bigint, target uuid, ban boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r text; mine text := group_role(gid);
begin
  if not is_group_mod(gid) then raise exception 'forbidden'; end if;
  select role into r from group_members where group_id = gid and user_id = target;
  if r = 'owner' then raise exception 'Kurucu çıkarılamaz.' using errcode = 'P0001'; end if;
  if r = 'mod' and mine <> 'owner' and not is_admin() then raise exception 'Yardımcı yöneticiyi yalnızca kurucu çıkarabilir.' using errcode = 'P0001'; end if;
  delete from group_members where group_id = gid and user_id = target;
  delete from group_requests where group_id = gid and user_id = target;
  if ban then insert into group_bans (group_id, user_id) values (gid, target) on conflict do nothing;
  else delete from group_bans where group_id = gid and user_id = target; end if;
end $$;

create or replace function public.group_set_role(gid bigint, target uuid, p_role text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not (group_role(gid) = 'owner' or is_admin()) then raise exception 'Yalnızca kurucu yetki verebilir.' using errcode = 'P0001'; end if;
  if p_role not in ('mod','member') then raise exception 'role'; end if;
  update group_members set role = p_role where group_id = gid and user_id = target and role <> 'owner';
end $$;

-- Grubu sil (kurucu ya da site yöneticisi). Videoları olan grup önce videolarını silmeli (dosyalar Backblaze'de).
create or replace function public.group_delete(gid bigint, why text default '') returns void
language plpgsql security definer set search_path = public as $$
declare g groups;
begin
  select * into g from groups where id = gid;
  if g.id is null then return; end if;
  if not (g.owner = auth.uid() or is_admin()) then raise exception 'forbidden'; end if;
  if exists (select 1 from videos where group_id = gid) then
    raise exception 'Önce grubun videolarını sil.' using errcode = 'P0001'; end if;
  if is_admin() and g.owner <> auth.uid() then
    insert into admin_log (admin_id, action, target, reason) values (auth.uid(), 'group_delete', 'grup ' || g.slug || ' ' || left(g.name, 60), coalesce(why, ''));
  end if;
  delete from groups where id = gid;
end $$;

create or replace function public.admin_group_hide(gid bigint, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update groups set hidden = hide where id = gid;
  insert into admin_log (admin_id, action, target, reason)
    select auth.uid(), case when hide then 'group_hide' else 'group_show' end, 'grup ' || slug || ' ' || left(name, 60), '' from groups where id = gid;
end $$;

-- Grubun sohbet numarası (üyeler için)
create or replace function public.group_conv(gid bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select id from conversations where group_id = gid and (public.is_group_member(gid) or public.is_admin());
$$;

revoke all on function public.group_create(text,text,text,text,text), public.group_update(bigint,text,text,text,text), public.group_join(bigint),
  public.group_join_invite(text,text), public.group_leave(bigint), public.group_invite(bigint,boolean), public.group_answer(bigint,uuid,boolean),
  public.group_kick(bigint,uuid,boolean), public.group_set_role(bigint,uuid,text), public.group_delete(bigint,text),
  public.admin_group_hide(bigint,boolean), public.group_conv(bigint) from public, anon;
grant execute on function public.group_create(text,text,text,text,text), public.group_update(bigint,text,text,text,text), public.group_join(bigint),
  public.group_join_invite(text,text), public.group_leave(bigint), public.group_invite(bigint,boolean), public.group_answer(bigint,uuid,boolean),
  public.group_kick(bigint,uuid,boolean), public.group_set_role(bigint,uuid,text), public.group_delete(bigint,text),
  public.admin_group_hide(bigint,boolean), public.group_conv(bigint) to authenticated;

-- Yönetim kaydı: grup işlemleri
do $$
declare c record;
begin
  for c in select conname from pg_constraint
           where conrelid = 'public.admin_log'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%action%' loop
    execute format('alter table public.admin_log drop constraint %I', c.conname);
  end loop;
end $$;
alter table public.admin_log add constraint admin_log_action_check
  check (action in ('delete','ban','unban','video_science_ok','video_science_no','video_hide','video_show','video_delete',
                    'group_delete','group_hide','group_show'));

-- ---------------------------------------------------------------------
-- GRUP AKIŞI: gönderi, beğeni, yorum
-- ---------------------------------------------------------------------
drop policy if exists posts_read on public.posts;
create policy posts_read on public.posts for select using (
  (not hidden or auth.uid() = user_id or public.is_admin() or (group_id is not null and public.is_group_mod(group_id)))
  and (group_id is null or public.can_see_group(group_id)));
drop policy if exists posts_insert on public.posts;
create policy posts_insert on public.posts for insert with check (
  auth.uid() = user_id and not public.is_banned() and (group_id is null or public.is_group_member(group_id)));
drop policy if exists posts_delete on public.posts;
create policy posts_delete on public.posts for delete using (
  auth.uid() = user_id or public.is_admin() or (group_id is not null and public.is_group_mod(group_id)));

-- Beğeni/yorum yalnızca görülebilen gönderiye; gizli grubun yorumları yalnızca üyelere görünür
drop policy if exists likes_insert on public.likes;
create policy likes_insert on public.likes for insert with check (
  auth.uid() = user_id and not public.is_banned() and exists (select 1 from posts p where p.id = post_id));
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (
  (not hidden or auth.uid() = user_id or public.is_admin()) and exists (select 1 from posts p where p.id = post_id));
drop policy if exists comments_insert on public.comments;
create policy comments_insert on public.comments for insert with check (
  auth.uid() = user_id and not public.is_banned() and exists (select 1 from posts p where p.id = post_id
    and (p.group_id is null or public.is_group_member(p.group_id))));
drop policy if exists comments_delete on public.comments;
create policy comments_delete on public.comments for delete using (
  auth.uid() = user_id or public.is_admin()
  or exists (select 1 from posts p where p.id = post_id and p.group_id is not null and public.is_group_mod(p.group_id)));

-- ---------------------------------------------------------------------
-- GRUP SOHBETİ (mesajlaşma altyapısı)
-- ---------------------------------------------------------------------
create or replace function public.is_participant(conv bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from conversations c where c.id = conv and
                 (auth.uid() in (c.a, c.b) or (c.group_id is not null and public.is_group_member(c.group_id))));
$$;
drop policy if exists conversations_read on public.conversations;
create policy conversations_read on public.conversations for select to authenticated
  using (auth.uid() in (a, b) or (group_id is not null and public.is_group_member(group_id)));
drop policy if exists messages_delete on public.messages;
create policy messages_delete on public.messages for delete to authenticated using (
  sender = auth.uid() or public.is_admin()
  or exists (select 1 from conversations c where c.id = conv_id and c.group_id is not null and public.is_group_mod(c.group_id)));

create or replace function public.tg_message_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid; gid bigint;
begin
  select group_id, case when c.a = new.sender then c.b else c.a end into gid, other from conversations c where c.id = new.conv_id;
  if gid is not null then
    if not exists (select 1 from group_members where group_id = gid and user_id = new.sender) or is_banned() then
      raise exception 'Bu gruba mesaj gönderemezsin.' using errcode = 'P0001'; end if;
  else
    if other is null then raise exception 'Sohbet bulunamadı.' using errcode = 'P0001'; end if;
    if not can_message(other) then raise exception 'Bu kişiye mesaj gönderemezsin.' using errcode = 'P0001'; end if;
  end if;
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 day') >= 2000 then
    raise exception 'Günlük mesaj sınırına ulaştın.' using errcode = 'P0001';
  end if;
  if (select count(*) from messages where sender = new.sender and created_at > now() - interval '1 minute') >= 60 then
    raise exception 'Çok hızlı mesaj gönderiyorsun, biraz yavaşla.' using errcode = 'P0001';
  end if;
  new.body := btrim(coalesce(new.body, ''));
  new.kind := coalesce(new.kind, 'text');
  if new.kind = 'text' and new.body = '' then raise exception 'Boş mesaj gönderilemez.' using errcode = 'P0001'; end if;
  if not dm_data_ok(new.kind, new.data, new.conv_id) then
    raise exception 'Ek geçersiz.' using errcode = 'P0001';
  end if;
  new.created_at := now(); new.read_at := null; new.hidden := false; new.report_count := 0;
  return new;
end $$;

-- Grup mesajında bildirim gönderilmez (her mesajda herkese bildirim gitmesin)
create or replace function public.tg_message_after() returns trigger
language plpgsql security definer set search_path = public as $$
declare other uuid; gid bigint; prev text;
begin
  prev := case new.kind
    when 'image' then '📷 ' when 'video' then '🎬 ' when 'gif' then '🎞️ GIF '
    when 'sticker' then '😺 ' when 'sim' then '🧪 ' when 'poll' then '📊 ' || coalesce(new.data->>'q','') || ' '
    else '' end || new.body;
  update conversations set last_at = new.created_at, last_body = left(btrim(prev), 80), last_sender = new.sender
   where id = new.conv_id returning group_id, case when a = new.sender then b else a end into gid, other;
  if gid is null then
    delete from notifications where user_id = other and actor_id = new.sender and kind = 'message' and not read;
    insert into notifications (user_id, actor_id, kind) values (other, new.sender, 'message');
  end if;
  return null;
end $$;

-- Şikâyet: özel sohbette mesaj hemen gizlenir; grup sohbetinde 3 farklı şikâyette (ya da çocuk istismarında)
create or replace function public.tg_report() returns trigger
language plpgsql security definer set search_path = public as $$
declare grp boolean;
begin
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

-- ---------------------------------------------------------------------
-- GRUP VİDEOLARI
-- ---------------------------------------------------------------------
drop policy if exists videos_read on public.videos;
create policy videos_read on public.videos for select using (
  (not hidden or user_id = auth.uid() or public.is_admin() or (group_id is not null and public.is_group_mod(group_id)))
  and (group_id is null or public.can_see_group(group_id)));
drop policy if exists video_comments_add on public.video_comments;
create policy video_comments_add on public.video_comments for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned()
              and exists (select 1 from videos v where v.id = video_id and not v.hidden
                          and (v.group_id is null or public.is_group_member(v.group_id))));
drop policy if exists video_comments_read on public.video_comments;
create policy video_comments_read on public.video_comments for select using (
  (not hidden or user_id = auth.uid() or public.is_admin()) and exists (select 1 from videos v where v.id = video_id));
drop policy if exists video_likes_add on public.video_likes;
create policy video_likes_add on public.video_likes for insert to authenticated
  with check (user_id = auth.uid() and not public.is_banned()
              and exists (select 1 from videos v where v.id = video_id and not v.hidden));

-- Gizli grup videosu herkese açık izlenme sayacına da düşmez
create or replace function public.video_view(vid bigint) returns void
language sql security definer set search_path = public as $$
  update videos set views = views + 1 where id = vid and not hidden and (group_id is null or public.can_see_group(group_id));
$$;

grant select on public.group_members, public.groups, public.conversations to service_role;
