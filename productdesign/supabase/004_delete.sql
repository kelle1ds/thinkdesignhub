-- Product Design Studio: lets the developer delete accounts, teams and projects from Site admin.
-- Run this once, in this app's own project, after 003_storage.sql: SQL Editor > New query > paste > Run.
-- Running it deletes nothing. Existing accounts, teams, projects and pictures are kept.
--
-- Teams and projects go in two steps. Deleting one hides it, and it can be restored. Only then can
-- it be deleted for good. Deleting an account is always for good, and needs its email address typed.
-- The developer sees the names of projects and how large they are, but still not what is in them.

begin;

-- When the developer deleted a team. Its members and instructor cannot see or change it from then on.
alter table public.teams add column deleted_at timestamptz;

-- ---------- The access rules, as before, but closed for a deleted team ----------

create or replace function private.is_member(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members m join public.teams x on x.id = m.team_id
    where m.team_id = t and m.user_id = auth.uid() and x.deleted_at is null);
$$;

create or replace function private.is_owner(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members m join public.teams x on x.id = m.team_id
    where m.team_id = t and m.user_id = auth.uid() and m.role = 'owner' and x.deleted_at is null);
$$;

create or replace function private.studio_open(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_projects j where j.id = p and private.is_member(j.team_id));
$$;

create or replace function private.shares_team(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
    join public.teams x on x.id = a.team_id
    where a.user_id = auth.uid() and b.user_id = u and x.deleted_at is null);
$$;

create or replace function private.teaches(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams x join public.classes c on c.id = x.class_id
    where x.id = t and c.instructor_id = auth.uid() and c.active and x.deleted_at is null);
$$;

create or replace function private.class_link(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c join public.teams t on t.class_id = c.id
    join public.team_members m on m.team_id = t.id
    where t.deleted_at is null
      and ((c.instructor_id = auth.uid() and c.active and m.user_id = u) or (c.instructor_id = u and m.user_id = auth.uid())));
$$;

create or replace function private.in_class(k uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams t join public.team_members m on m.team_id = t.id
    where t.class_id = k and m.user_id = auth.uid() and t.deleted_at is null);
$$;

create or replace function public.join_team(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into t from public.teams
    where join_code = substr(c, 1, 5) || '-' || substr(c, 6) and personal_for is null and deleted_at is null;
  if t is null then raise exception 'No team has that code'; end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

-- ---------- Pictures left behind ----------
-- Files can only be deleted through the storage service, so the app does it, and the developer is
-- allowed to only when the project is already gone.

create function private.left_behind(path text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.is_developer() and not exists (select 1 from public.studio_projects p where p.id::text = split_part(path, '/', 1));
$$;
create policy "studio: developer finds pictures left behind" on storage.objects for select to authenticated
  using (bucket_id = 'studio' and private.left_behind(name));
create policy "studio: developer removes pictures left behind" on storage.objects for delete to authenticated
  using (bucket_id = 'studio' and private.left_behind(name));

create function public.site_left_behind() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return (select coalesce(jsonb_agg(x.name), '[]') from (select o.name from storage.objects o
    where o.bucket_id = 'studio' and private.left_behind(o.name) order by o.name limit 100) x);
end $$;

-- ---------- What the developer can do ----------

-- The projects of one team, or of one person working alone.
create function public.site_projects(holder uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'deleted', p.deleted,
      'cards', (select count(*) from public.studio_entries e where e.project_id = p.id and not e.deleted
        and e.kind not in ('brief', 'axes', 'scores', 'combo', 'ticks')),
      'pictures', (select count(*) from storage.objects o where o.bucket_id = 'studio' and o.name like p.id::text || '/%'),
      'last', (select max(e.updated_at) from public.studio_entries e where e.project_id = p.id))
      order by p.deleted, p.created_at, p.id)
    from public.studio_projects p join public.teams t on t.id = p.team_id where t.id = holder or t.personal_for = holder), '[]');
end $$;

create function public.site_hide_project(project uuid, hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  update public.studio_projects set deleted = hide where id = project;
  if not found then raise exception 'That project no longer exists'; end if;
end $$;

create function public.site_delete_project(project uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  delete from public.studio_projects where id = project and deleted;
  if not found then raise exception 'That project has been restored, or no longer exists'; end if;
end $$;

create function public.site_hide_team(team uuid, hide boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  update public.teams set deleted_at = case when hide then coalesce(deleted_at, now()) end where id = team and personal_for is null;
  if not found then raise exception 'That team no longer exists'; end if;
end $$;

create function public.site_delete_team(team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  delete from public.teams where id = team and personal_for is null and deleted_at is not null;
  if not found then raise exception 'That team has been restored, or no longer exists'; end if;
end $$;

-- Teams keep the person's cards without their name. If they led a team, whoever has been on it
-- longest takes over. Their own online projects and any classes they taught go with the account.
create function public.site_delete_account(target uuid, address text) returns void
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  if target = auth.uid() or exists (select 1 from public.site_roles r where r.user_id = target and r.developer) then
    raise exception 'The developer account cannot be deleted here';
  end if;
  if not exists (select 1 from auth.users a where a.id = target) then raise exception 'That account no longer exists'; end if;
  if not exists (select 1 from auth.users a where a.id = target and lower(a.email) = lower(btrim(address))) then
    raise exception 'That is not the email address of this account';
  end if;
  for t in select m.team_id from public.team_members m join public.teams x on x.id = m.team_id
      where m.user_id = target and x.personal_for is null order by m.team_id loop
    perform 1 from public.teams where id = t for update;
    delete from public.team_members where team_id = t and user_id = target;
    if not exists (select 1 from public.team_members where team_id = t and role = 'owner') then
      update public.team_members set role = 'owner' where team_id = t and user_id =
        (select user_id from public.team_members where team_id = t order by joined_at, user_id limit 1);
    end if;
  end loop;
  delete from auth.users where id = target;
end $$;

-- ---------- The developer's lists, as before, but aware of deleted teams ----------

create or replace function public.site_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'title', p.title, 'org', p.org, 'email', a.email,
        'confirmed', a.email_confirmed_at is not null, 'created', a.created_at,
        'developer', coalesce(r.developer, false), 'instructor', coalesce(r.instructor, false), 'asked', r.asked_at,
        'teams', (select count(*) from public.team_members m join public.teams x on x.id = m.team_id
          where m.user_id = p.id and x.personal_for is null and x.deleted_at is null),
        'leads', (select count(*) from public.team_members m join public.teams x on x.id = m.team_id
          where m.user_id = p.id and m.role = 'owner' and x.personal_for is null and x.deleted_at is null),
        'classes', (select count(*) from public.classes c where c.instructor_id = p.id),
        'own', (select count(*) from public.studio_projects j join public.teams x on x.id = j.team_id where x.personal_for = p.id)) order by lower(p.name), p.id)
      from public.profiles p join auth.users a on a.id = p.id left join public.site_roles r on r.user_id = p.id), '[]'),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'instructor', p.name, 'active', c.active,
        'teams', (select count(*) from public.teams t where t.class_id = c.id and t.deleted_at is null)) order by lower(c.name), c.id)
      from public.classes c join public.profiles p on p.id = c.instructor_id), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'removed', t.deleted_at, 'name', t.name, 'class', c.name,
        'members', (select count(*) from public.team_members m where m.team_id = t.id),
        'projects', (select count(*) from public.studio_projects j where j.team_id = t.id and not j.deleted),
        'last', (select max(e.updated_at) from public.studio_projects j join public.studio_entries e on e.project_id = j.id
          where j.team_id = t.id),
        'leader', (select string_agg(p.name, ', ') from public.team_members m join public.profiles p on p.id = m.user_id
          where m.team_id = t.id and m.role = 'owner')) order by lower(t.name), t.id)
      from public.teams t left join public.classes c on c.id = t.class_id where t.personal_for is null), '[]'));
end $$;

create or replace function public.site_usage(zone text default 'UTC') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare first_week timestamp;
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  begin
    first_week := date_trunc('week', now() at time zone zone) - interval '7 weeks';
  exception when others then
    zone := 'UTC'; first_week := date_trunc('week', now() at time zone zone) - interval '7 weeks';
  end;
  return (
    with live as (select p.id, t.personal_for is not null as solo from public.studio_projects p join public.teams t on t.id = p.team_id
        where not p.deleted and not p.sample and t.deleted_at is null),
      cards as (select e.project_id, e.kind, e.created_at, e.created_by, e.updated_at, e.deleted,
          e.kind in ('brief', 'axes', 'scores', 'combo', 'ticks') as box
        from public.studio_entries e join public.studio_projects p on p.id = e.project_id
        where not p.sample and (e.kind <> 'brief' or e.rev > 1 or e.created_at > p.created_at + interval '1 minute')),
      acts as (select c.created_by as who, c.created_at as at from cards c
        union all select m.author_id, m.created_at from public.studio_comments m join public.studio_projects p on p.id = m.project_id where not p.sample),
      weeks as (select first_week + n * interval '7 days' as day,
          (first_week + n * interval '7 days') at time zone zone as a,
          (first_week + (n + 1) * interval '7 days') at time zone zone as b from generate_series(0, 7) n)
    select jsonb_build_object(
      'accounts', (select count(*) from public.profiles),
      'projects', (select count(*) from live),
      'solo', (select count(*) from live where solo),
      'worked7', (select count(distinct c.project_id) from cards c join live l on l.id = c.project_id where c.updated_at > now() - interval '7 days'),
      'worked30', (select count(distinct c.project_id) from cards c join live l on l.id = c.project_id where c.updated_at > now() - interval '30 days'),
      'weeks', (select jsonb_agg(jsonb_build_object('week', to_char(w.day, 'YYYY-MM-DD'),
          'people', (select count(distinct x.who) from acts x where x.at >= w.a and x.at < w.b),
          'accounts', (select count(*) from auth.users u join public.profiles p on p.id = u.id where u.created_at >= w.a and u.created_at < w.b),
          'projects', (select count(*) from public.studio_projects p where not p.sample and p.created_at >= w.a and p.created_at < w.b),
          'cards', (select count(*) from cards c where not c.box and c.created_at >= w.a and c.created_at < w.b)) order by w.day desc) from weeks w),
      'phases', (select jsonb_object_agg(g.phase, jsonb_build_object('projects', g.projects, 'cards', g.cards)) from (
          select k.phase, count(distinct c.project_id) as projects, count(*) filter (where not c.box) as cards
          from cards c join live l on l.id = c.project_id
          join (values ('brief', 'brief'), ('plan', 'brief'), ('people', 'research'), ('market', 'research'), ('body', 'research'),
            ('insights', 'define'), ('crit', 'define'), ('look', 'define'), ('ideas', 'ideate'), ('morph', 'ideate'),
            ('scores', 'develop'), ('models', 'develop'), ('tests', 'develop'), ('crits', 'develop'), ('loops', 'develop'),
            ('cmf', 'detail'), ('parts', 'detail'), ('boards', 'present')) k (kind, phase) on k.kind = c.kind
          where not c.deleted group by k.phase) g)));
end $$;

create or replace function public.site_storage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return (
    with files as (select o.bucket_id, split_part(o.name, '/', 1) as folder, coalesce((o.metadata->>'size')::bigint, 0) as size
        from storage.objects o),
      folders as (select f.folder, count(*) as files, sum(f.size) as bytes from files f where f.bucket_id = 'studio' group by f.folder),
      owned as (select d.files, d.bytes, p.deleted or t.deleted_at is not null as deleted, t.personal_for is not null as solo,
          case when t.personal_for is null then t.name else w.name end as who
        from folders d join public.studio_projects p on p.id::text = d.folder join public.teams t on t.id = p.team_id
        left join public.profiles w on w.id = t.personal_for)
    select jsonb_build_object(
      -- Every database on the server, which is how Supabase measures it.
      'database', (select sum(pg_catalog.pg_database_size(b.oid)) from pg_catalog.pg_database b),
      'bytes', (select coalesce(sum(f.size), 0) from files f),
      'pictures', (select count(*) from files f where f.bucket_id = 'studio'),
      'max_pictures', 3000,   -- the limit set in schema.sql
      'largest', coalesce((select jsonb_agg(to_jsonb(x) order by x.bytes desc, x.files desc) from (
          select * from owned order by bytes desc, files desc limit 5) x), '[]'),
      -- Pictures whose project no longer exists, because it was deleted for good.
      'left_files', (select coalesce(sum(d.files), 0) from folders d where not exists (select 1 from public.studio_projects p where p.id::text = d.folder)),
      'left_bytes', (select coalesce(sum(d.bytes), 0) from folders d where not exists (select 1 from public.studio_projects p where p.id::text = d.folder))));
end $$;

revoke execute on function private.left_behind(text) from public, anon;
grant execute on function private.left_behind(text) to authenticated;
revoke execute on function public.site_left_behind(), public.site_projects(uuid), public.site_hide_project(uuid, boolean),
  public.site_delete_project(uuid), public.site_hide_team(uuid, boolean), public.site_delete_team(uuid),
  public.site_delete_account(uuid, text) from public, anon;
grant execute on function public.site_left_behind(), public.site_projects(uuid), public.site_hide_project(uuid, boolean),
  public.site_delete_project(uuid), public.site_hide_team(uuid, boolean), public.site_delete_team(uuid),
  public.site_delete_account(uuid, text) to authenticated;

commit;
