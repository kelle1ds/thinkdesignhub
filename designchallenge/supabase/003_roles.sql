-- Design Challenge Studio: site roles (developer and instructor) and passing on team leadership.
-- Run this once, after 002_instructor.sql: SQL Editor > New query > paste > Run.
-- Existing teams, projects, cards and comments are kept.
--
-- Developer:   one person. Approves instructors and sees lists of accounts, classes and teams.
--              Has no extra access to projects.
-- Instructor:  approved by the developer. Creates classes, reads their teams' work, comments.
-- Team leader: whoever creates a team. Stored as role 'owner' in team_members.
-- Member:      anyone who joins a team with its code.
--
-- To choose the developer, run this separately, after that person has created an account and
-- confirmed their email. Do not save the address in this file if the repository is public.
--   select private.make_developer('you@example.com');

begin;

create table public.site_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  developer boolean not null default false,
  instructor boolean not null default false,
  asked_at timestamptz                       -- set while a request to be an instructor is waiting
);
create unique index one_developer on public.site_roles (developer) where developer;

alter table public.site_roles enable row level security;
create policy "see your own roles" on public.site_roles for select to authenticated
  using (user_id = (select auth.uid()));
revoke all on public.site_roles from public, anon, authenticated;
grant select on public.site_roles to authenticated;

-- A class only works while its instructor is approved.
-- Anyone who made a class before this update has to be approved first.
alter table public.classes add column active boolean not null default true;
update public.classes set active = false;
insert into public.site_roles (user_id, asked_at) select distinct instructor_id, now() from public.classes;

create function private.is_developer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_roles r where r.user_id = auth.uid() and r.developer);
$$;

create or replace function private.teaches(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams x join public.classes c on c.id = x.class_id
    where x.id = t and c.instructor_id = auth.uid() and c.active);
$$;

create or replace function private.class_link(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c join public.teams t on t.class_id = c.id
    join public.team_members m on m.team_id = t.id
    where (c.instructor_id = auth.uid() and c.active and m.user_id = u) or (c.instructor_id = u and m.user_id = auth.uid()));
$$;

-- ---------- Instructors ----------

create or replace function public.create_class(class_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.site_roles r where r.user_id = auth.uid() and r.instructor) then
    raise exception 'Only approved instructors can create a class';
  end if;
  if (select count(*) from public.classes c where c.instructor_id = auth.uid()) >= 20 then
    raise exception 'You already have 20 classes';
  end if;
  insert into public.classes (name, join_code, instructor_id)
    values (btrim(class_name), private.new_code(), auth.uid()) returning id into k;
  return k;
end $$;

create or replace function public.join_class(team uuid, code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if not private.is_owner(team) then raise exception 'Only a team owner can do that'; end if;
  select id into k from public.classes where join_code = substr(c, 1, 5) || '-' || substr(c, 6) and active;
  if k is null then raise exception 'No class has that code'; end if;
  update public.teams set class_id = k where id = team;
  return k;
end $$;

create function public.ask_instructor() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.site_roles as r (user_id, asked_at) values (auth.uid(), now())
    on conflict (user_id) do update set asked_at = coalesce(r.asked_at, now()) where not r.instructor;
end $$;

-- Approves, declines or removes an instructor. Removing one pauses their classes:
-- they can no longer read or comment, and teams keep all their work.
create function private.apply_instructor(target uuid, allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.site_roles as r (user_id, instructor) values (target, allowed)
    on conflict (user_id) do update set instructor = allowed, asked_at = null;
  update public.classes set active = allowed where instructor_id = target;
end $$;

create function public.set_instructor(target uuid, allowed boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  if allowed is null or not exists (select 1 from public.profiles p where p.id = target) then
    raise exception 'That account no longer exists';
  end if;
  perform private.apply_instructor(target, allowed);
end $$;

-- ---------- Developer ----------

-- Only runs from the SQL Editor: no app user is allowed to call it.
create function private.make_developer(address text) returns text
language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  select a.id into u from auth.users a where lower(a.email) = lower(btrim(address)) and a.email_confirmed_at is not null;
  if u is null then raise exception 'No confirmed account has that email'; end if;
  update public.site_roles set developer = false where developer;
  perform private.apply_instructor(u, true);
  update public.site_roles set developer = true where user_id = u;
  return 'Done: that account is now the developer, and an instructor';
end $$;

create function public.site_requests() returns integer
language sql stable security definer set search_path = '' as $$
  select case when private.is_developer()
    then (select count(*)::int from public.site_roles r where r.asked_at is not null) else 0 end;
$$;

-- Lists for the developer's page. Deliberately leaves out projects and join codes.
create function public.site_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', a.email,
        'confirmed', a.email_confirmed_at is not null, 'created', a.created_at,
        'developer', coalesce(r.developer, false), 'instructor', coalesce(r.instructor, false), 'asked', r.asked_at,
        'teams', (select count(*) from public.team_members m where m.user_id = p.id),
        'leads', (select count(*) from public.team_members m where m.user_id = p.id and m.role = 'owner')) order by lower(p.name), p.id)
      from public.profiles p join auth.users a on a.id = p.id left join public.site_roles r on r.user_id = p.id), '[]'),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'instructor', p.name, 'active', c.active,
        'teams', (select count(*) from public.teams t where t.class_id = c.id)) order by lower(c.name), c.id)
      from public.classes c join public.profiles p on p.id = c.instructor_id), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'class', c.name,
        'members', (select count(*) from public.team_members m where m.team_id = t.id),
        'leader', (select string_agg(p.name, ', ') from public.team_members m join public.profiles p on p.id = m.user_id
          where m.team_id = t.id and m.role = 'owner')) order by lower(t.name), t.id)
      from public.teams t left join public.classes c on c.id = t.class_id), '[]'));
end $$;

-- ---------- Team leader ----------

create function public.make_leader(team uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.teams where id = team for update;
  if not private.is_owner(team) then raise exception 'Only a team owner can do that'; end if;
  if not exists (select 1 from public.team_members where team_id = team and user_id = member) then
    raise exception 'That person is no longer on the team';
  end if;
  update public.team_members set role = case when user_id = member then 'owner' else 'member' end where team_id = team;
end $$;

revoke execute on function public.ask_instructor(), public.set_instructor(uuid, boolean),
  public.site_requests(), public.site_overview(), public.make_leader(uuid, uuid) from public, anon;
grant execute on function public.ask_instructor(), public.set_instructor(uuid, boolean),
  public.site_requests(), public.site_overview(), public.make_leader(uuid, uuid) to authenticated;
revoke execute on function private.is_developer(), private.apply_instructor(uuid, boolean),
  private.make_developer(text) from public, anon, authenticated;

commit;
