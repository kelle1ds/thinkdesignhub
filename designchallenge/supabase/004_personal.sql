-- Design Challenge Studio: online projects for people working alone.
-- Run this once, after 003_roles.sql: SQL Editor > New query > paste > Run.
-- Existing accounts, teams, projects, cards and comments are kept.
--
-- Each account can have one personal space. It is stored as a team with a single member,
-- so all the existing access rules protect it. Nobody else can join it. Its owner can
-- enter a class code, and then that instructor can read and comment, as with a team.
-- Deleting an account deletes its personal space and the projects in it.

begin;

alter table public.teams add column personal_for uuid unique references public.profiles (id) on delete cascade;

-- Returns your personal space, making it the first time.
create function public.my_space() returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.teams (name, join_code, personal_for) values ('Personal', private.new_code(), auth.uid())
    on conflict (personal_for) do nothing;
  select id into t from public.teams where personal_for = auth.uid();
  insert into public.team_members (team_id, user_id, role) values (t, auth.uid(), 'owner') on conflict do nothing;
  return t;
end $$;

-- As before, but a personal space has no working join code.
create or replace function public.join_team(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into t from public.teams where join_code = substr(c, 1, 5) || '-' || substr(c, 6) and personal_for is null;
  if t is null then raise exception 'No team has that code'; end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

-- As before, but nobody can leave their own personal space and lose the way back to it.
create or replace function public.remove_member(team uuid, member uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_member(team) or (member <> auth.uid() and not private.is_owner(team)) then
    raise exception 'Only a team owner can do that';
  end if;
  perform 1 from public.teams where id = team for update;
  if exists (select 1 from public.teams where id = team and personal_for is not null) then
    raise exception 'A personal space cannot be left';
  end if;
  delete from public.team_members where team_id = team and user_id = member;
  if not exists (select 1 from public.team_members where team_id = team and role = 'owner') then
    update public.team_members set role = 'owner' where team_id = team and user_id =
      (select user_id from public.team_members where team_id = team order by joined_at, user_id limit 1);
  end if;
end $$;

-- As before, but the personal space does not count toward the limit of 20 teams.
create or replace function public.create_team(team_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if (select count(*) from public.team_members m join public.teams x on x.id = m.team_id
      where m.user_id = auth.uid() and m.role = 'owner' and x.personal_for is null) >= 20 then
    raise exception 'You already own 20 teams';
  end if;
  insert into public.teams (name, join_code) values (btrim(team_name), private.new_code()) returning id into t;
  insert into public.team_members (team_id, user_id, role) values (t, auth.uid(), 'owner');
  return t;
end $$;

-- As before, but personal spaces are left out of the developer's team list and counts.
create or replace function public.site_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'email', a.email,
        'confirmed', a.email_confirmed_at is not null, 'created', a.created_at,
        'developer', coalesce(r.developer, false), 'instructor', coalesce(r.instructor, false), 'asked', r.asked_at,
        'teams', (select count(*) from public.team_members m join public.teams x on x.id = m.team_id
          where m.user_id = p.id and x.personal_for is null),
        'leads', (select count(*) from public.team_members m join public.teams x on x.id = m.team_id
          where m.user_id = p.id and m.role = 'owner' and x.personal_for is null)) order by lower(p.name), p.id)
      from public.profiles p join auth.users a on a.id = p.id left join public.site_roles r on r.user_id = p.id), '[]'),
    'classes', coalesce((select jsonb_agg(jsonb_build_object('name', c.name, 'instructor', p.name, 'active', c.active,
        'teams', (select count(*) from public.teams t where t.class_id = c.id)) order by lower(c.name), c.id)
      from public.classes c join public.profiles p on p.id = c.instructor_id), '[]'),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'class', c.name,
        'members', (select count(*) from public.team_members m where m.team_id = t.id),
        'leader', (select string_agg(p.name, ', ') from public.team_members m join public.profiles p on p.id = m.user_id
          where m.team_id = t.id and m.role = 'owner')) order by lower(t.name), t.id)
      from public.teams t left join public.classes c on c.id = t.class_id where t.personal_for is null), '[]'));
end $$;

revoke execute on function public.my_space() from public, anon;
grant execute on function public.my_space() to authenticated;

commit;
