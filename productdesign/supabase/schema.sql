-- Industrial Design Studio: accounts, teams, classes and online projects.
-- Run this once in a NEW, empty Supabase project: SQL Editor > New query > paste > Run.
-- Do not run it in Design Challenge Studio's project. The two apps have separate accounts.
-- Every table is locked down so people can only reach the teams and classes they belong to.
--
-- Developer:   one person. Approves instructors and sees lists of accounts, classes and teams.
--              Has no extra access to projects.
-- Instructor:  approved by the developer. Reads the work of teams in their classes, and comments.
-- Team leader: whoever creates a team. Stored as role 'owner' in team_members.
-- Member:      anyone who joins a team with its code.
--
-- To choose the developer, run this separately, after that person has created an account and
-- confirmed their email. Do not save the address in this file if the repository is public.
--   select private.make_developer('you@example.com');

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------- Accounts, teams and classes ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60)
);

-- A class only works while its instructor is approved ("active").
create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  instructor_id uuid not null references public.profiles (id) on delete cascade,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.classes (instructor_id);

-- A person working alone has a team with one member, marked with "personal_for".
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  class_id uuid references public.classes (id) on delete set null,
  personal_for uuid unique references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.teams (class_id);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (team_id, user_id)
);
create index on public.team_members (user_id);

create table public.site_roles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  developer boolean not null default false,
  instructor boolean not null default false,
  asked_at timestamptz                       -- set while a request to be an instructor is waiting
);
create unique index one_developer on public.site_roles (developer) where developer;

-- ---------- Who may see what ----------
-- These run with elevated rights so the rules below can look up membership
-- without triggering themselves. They only ever answer yes or no.

create function private.is_member(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members m where m.team_id = t and m.user_id = auth.uid());
$$;

create function private.is_owner(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members m where m.team_id = t and m.user_id = auth.uid() and m.role = 'owner');
$$;

create function private.shares_team(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
    where a.user_id = auth.uid() and b.user_id = u);
$$;

create function private.teaches(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams x join public.classes c on c.id = x.class_id
    where x.id = t and c.instructor_id = auth.uid() and c.active);
$$;

create function private.class_link(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c join public.teams t on t.class_id = c.id
    join public.team_members m on m.team_id = t.id
    where (c.instructor_id = auth.uid() and c.active and m.user_id = u) or (c.instructor_id = u and m.user_id = auth.uid()));
$$;

create function private.in_class(k uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams t join public.team_members m on m.team_id = t.id
    where t.class_id = k and m.user_id = auth.uid());
$$;

create function private.is_developer() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_roles r where r.user_id = auth.uid() and r.developer);
$$;

alter table public.profiles enable row level security;
alter table public.classes enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.site_roles enable row level security;

create policy "see self, teammates and class" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_team(id) or private.class_link(id));
create policy "rename self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "see your classes" on public.classes for select to authenticated
  using (instructor_id = (select auth.uid()) or private.in_class(id));
create policy "see your teams" on public.teams for select to authenticated
  using (private.is_member(id) or private.teaches(id));
create policy "see the member list" on public.team_members for select to authenticated
  using (private.is_member(team_id) or private.teaches(team_id));
create policy "see your own roles" on public.site_roles for select to authenticated
  using (user_id = (select auth.uid()));

-- Apart from your own name, these tables only change through the actions below.
revoke all on public.profiles, public.classes, public.teams, public.team_members, public.site_roles
  from public, anon, authenticated;
grant select on public.profiles, public.classes, public.teams, public.team_members, public.site_roles to authenticated;
grant update (name) on public.profiles to authenticated;

create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 60), ''), 'New member'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.new_user();

-- ---------- Team actions the app can call ----------

create function private.new_code() returns text
language sql volatile set search_path = '' as $$
  select upper(substr(u, 1, 5) || '-' || substr(u, 6, 5))
  from (select replace(gen_random_uuid()::text, '-', '') as u) s;
$$;

create function public.create_team(team_name text) returns uuid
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

create function public.join_team(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into t from public.teams where join_code = substr(c, 1, 5) || '-' || substr(c, 6) and personal_for is null;
  if t is null then raise exception 'No team has that code'; end if;
  insert into public.team_members (team_id, user_id) values (t, auth.uid()) on conflict do nothing;
  return t;
end $$;

-- Owners can remove anyone. Anyone can remove themselves. If the last owner
-- leaves, the longest-standing member takes over.
create function public.remove_member(team uuid, member uuid) returns void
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

create function public.reset_join_code(team uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code();
begin
  if not private.is_owner(team) then raise exception 'Only a team owner can do that'; end if;
  update public.teams set join_code = c where id = team;
  return c;
end $$;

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

-- ---------- Class actions the app can call ----------

create function public.create_class(class_name text) returns uuid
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

create function public.join_class(team uuid, code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if not private.is_owner(team) then raise exception 'Only a team owner can do that'; end if;
  select id into k from public.classes where join_code = substr(c, 1, 5) || '-' || substr(c, 6) and active;
  if k is null then raise exception 'No class has that code'; end if;
  update public.teams set class_id = k where id = team;
  return k;
end $$;

create function public.leave_class(team uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner(team) and not private.teaches(team) then
    raise exception 'Only a team owner or the instructor can do that';
  end if;
  update public.teams set class_id = null where id = team;
end $$;

create function public.reset_class_code(class uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare c text := private.new_code();
begin
  update public.classes set join_code = c where id = class and instructor_id = auth.uid();
  if not found then raise exception 'Only the instructor can do that'; end if;
  return c;
end $$;

create function public.delete_class(class uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.classes where id = class and instructor_id = auth.uid();
  if not found then raise exception 'Only the instructor can do that'; end if;
end $$;

create function public.ask_instructor() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.site_roles as r (user_id, asked_at) values (auth.uid(), now())
    on conflict (user_id) do update set asked_at = coalesce(r.asked_at, now()) where not r.instructor;
end $$;

-- ---------- Developer ----------
-- Removing an instructor pauses their classes: they can no longer read or comment,
-- and teams keep all their work.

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

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_team(text), public.my_space(), public.join_team(text),
  public.remove_member(uuid, uuid), public.reset_join_code(uuid), public.make_leader(uuid, uuid),
  public.create_class(text), public.join_class(uuid, text), public.leave_class(uuid),
  public.reset_class_code(uuid), public.delete_class(uuid), public.ask_instructor(),
  public.set_instructor(uuid, boolean), public.site_requests(), public.site_overview() to authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_member(uuid), private.is_owner(uuid), private.shares_team(uuid),
  private.teaches(uuid), private.class_link(uuid), private.in_class(uuid) to authenticated;

-- ---------- Projects, cards, votes and comments ----------

create table public.studio_projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  chosen text not null default '' check (char_length(chosen) <= 80),
  why text not null default '' check (char_length(why) <= 5000),
  sample boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index on public.studio_projects (team_id);

-- One row per card. The last five kinds hold single values: one answer in the brief,
-- one score, one tick. That way two people filling in different boxes never collide.
create table public.studio_entries (
  project_id uuid not null references public.studio_projects (id) on delete cascade,
  kind text not null check (kind in ('plan', 'people', 'market', 'body', 'insights', 'crit', 'look', 'ideas', 'morph',
    'models', 'tests', 'crits', 'loops', 'cmf', 'parts', 'boards', 'brief', 'axes', 'scores', 'combo', 'ticks')),
  id text not null check (char_length(id) between 1 and 170),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 40000),
  deleted boolean not null default false,
  rev bigint not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  primary key (project_id, kind, id)
);

create table public.studio_votes (
  project_id uuid not null references public.studio_projects (id) on delete cascade,
  entry_id text not null check (char_length(entry_id) between 1 and 80),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  active boolean not null default true,
  primary key (project_id, entry_id, user_id)
);

create table public.studio_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.studio_projects (id) on delete cascade,
  kind text not null check (kind in ('project', 'phase', 'plan', 'people', 'market', 'body', 'insights', 'crit', 'look',
    'ideas', 'morph', 'models', 'tests', 'crits', 'loops', 'cmf', 'parts', 'boards')),
  target text not null default '' check (char_length(target) <= 170),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  from_instructor boolean not null default false,
  done boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.studio_comments (project_id);

-- ---------- Who may see what ----------
-- Members can read and change. The instructor of the team's class can read and comment.

create function private.studio_open(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_projects j where j.id = p and private.is_member(j.team_id));
$$;

create function private.studio_view(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.studio_projects j where j.id = p
    and (private.is_member(j.team_id) or private.teaches(j.team_id)));
$$;

alter table public.studio_projects enable row level security;
alter table public.studio_entries enable row level security;
alter table public.studio_votes enable row level security;
alter table public.studio_comments enable row level security;

create policy "read projects" on public.studio_projects for select to authenticated
  using (private.is_member(team_id) or private.teaches(team_id));
create policy "members add projects" on public.studio_projects for insert to authenticated
  with check (private.is_member(team_id));
create policy "members change projects" on public.studio_projects for update to authenticated
  using (private.is_member(team_id)) with check (private.is_member(team_id));

create policy "read entries" on public.studio_entries for select to authenticated
  using (private.studio_view(project_id));
create policy "members add entries" on public.studio_entries for insert to authenticated
  with check (private.studio_open(project_id));
create policy "members change entries" on public.studio_entries for update to authenticated
  using (private.studio_open(project_id)) with check (private.studio_open(project_id));

create policy "read votes" on public.studio_votes for select to authenticated
  using (private.studio_view(project_id));
create policy "vote as yourself" on public.studio_votes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.studio_open(project_id));
create policy "change your own vote" on public.studio_votes for update to authenticated
  using (user_id = (select auth.uid()) and private.studio_open(project_id))
  with check (user_id = (select auth.uid()) and private.studio_open(project_id));

create policy "read comments" on public.studio_comments for select to authenticated
  using (private.studio_view(project_id));
create policy "write comments" on public.studio_comments for insert to authenticated
  with check (private.studio_view(project_id) and author_id = (select auth.uid()));
create policy "mark comments" on public.studio_comments for update to authenticated
  using (private.studio_view(project_id)) with check (private.studio_view(project_id));

-- Nobody can set an author, a version or "from the instructor" by hand, and nothing can be
-- hard-deleted from the app: deleting only marks a row.
revoke all on public.studio_projects, public.studio_entries, public.studio_votes, public.studio_comments
  from public, anon, authenticated;
grant select on public.studio_projects, public.studio_entries, public.studio_votes, public.studio_comments to authenticated;
grant insert (id, team_id, name, chosen, why, sample) on public.studio_projects to authenticated;
grant update (name, chosen, why, deleted) on public.studio_projects to authenticated;
grant insert (project_id, kind, id, data, deleted) on public.studio_entries to authenticated;
grant update (project_id, kind, id, data, deleted) on public.studio_entries to authenticated;
grant insert (project_id, entry_id, user_id, active) on public.studio_votes to authenticated;
grant update (project_id, entry_id, user_id, active) on public.studio_votes to authenticated;
grant insert (id, project_id, kind, target, body) on public.studio_comments to authenticated;
grant update (done, deleted) on public.studio_comments to authenticated;

-- ---------- Automatic bookkeeping and limits ----------

create function private.studio_entry_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.project_id, new.kind, new.id) is distinct from (old.project_id, old.kind, old.id) then
    raise exception 'A card cannot be moved';
  end if;
  if new.data is distinct from old.data or new.deleted is distinct from old.deleted then
    new.rev := old.rev + 1;
    new.updated_by := auth.uid();
    new.updated_at := clock_timestamp();
  end if;
  return new;
end $$;
create trigger studio_entry_changed before update on public.studio_entries
  for each row execute function private.studio_entry_changed();

create function private.studio_vote_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.project_id, new.entry_id, new.user_id) is distinct from (old.project_id, old.entry_id, old.user_id) then
    raise exception 'A vote cannot be moved';
  end if;
  return new;
end $$;
create trigger studio_vote_changed before update on public.studio_votes
  for each row execute function private.studio_vote_changed();

create function private.studio_comment_added() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if (select count(*) from public.studio_comments c where c.project_id = new.project_id) >= 2000 then
    raise exception 'This project has reached its limit of 2000 comments';
  end if;
  select team_id into t from public.studio_projects where id = new.project_id;
  new.from_instructor := private.teaches(t) and not private.is_member(t);
  return new;
end $$;
create trigger studio_comment_added before insert on public.studio_comments
  for each row execute function private.studio_comment_added();

create function private.studio_comment_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.deleted is distinct from old.deleted and old.author_id is distinct from auth.uid() then
    raise exception 'Only the author can delete a comment';
  end if;
  return new;
end $$;
create trigger studio_comment_changed before update on public.studio_comments
  for each row execute function private.studio_comment_changed();

create function private.studio_limit_projects() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.studio_projects p where p.team_id = new.team_id) >= 50 then
    raise exception 'This team has reached its limit of 50 projects';
  end if;
  return new;
end $$;
create trigger studio_limit_projects before insert on public.studio_projects
  for each row execute function private.studio_limit_projects();

create function private.studio_limit_entries() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.studio_entries e where e.project_id = new.project_id) >= 3000 then
    raise exception 'This project has reached its limit of 3000 cards';
  end if;
  return new;
end $$;
create trigger studio_limit_entries before insert on public.studio_entries
  for each row execute function private.studio_limit_entries();

-- ---------- Pictures ----------
-- Private store, one folder per project: studio/<project id>/<picture id>.jpg
-- Limits: 100 pictures in a project. 3000 in all, to fit in 1 GB.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('studio', 'studio', false, 307200, array['image/jpeg']);

-- The project a picture belongs to, or null if the path is not exactly in the form above.
create function private.studio_pic(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    then split_part(path, '/', 1)::uuid end;
$$;

create function private.studio_room(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects o where o.bucket_id = 'studio' and o.name like p::text || '/%') < 100
    and (select count(*) from storage.objects o where o.bucket_id = 'studio') < 3000;
$$;

create policy "studio: see pictures of projects you can read" on storage.objects for select to authenticated
  using (bucket_id = 'studio' and private.studio_view(private.studio_pic(name)));
create policy "studio: members add pictures" on storage.objects for insert to authenticated
  with check (bucket_id = 'studio' and private.studio_open(private.studio_pic(name))
    and private.studio_room(private.studio_pic(name)));
create policy "studio: members remove pictures" on storage.objects for delete to authenticated
  using (bucket_id = 'studio' and private.studio_open(private.studio_pic(name)));

revoke execute on function private.studio_open(uuid), private.studio_view(uuid), private.studio_pic(text),
  private.studio_room(uuid), private.studio_entry_changed(), private.studio_vote_changed(), private.studio_comment_added(),
  private.studio_comment_changed(), private.studio_limit_projects(), private.studio_limit_entries() from public, anon;
grant execute on function private.studio_open(uuid), private.studio_view(uuid), private.studio_pic(text),
  private.studio_room(uuid) to authenticated;

-- ---------- Live updates ----------

alter publication supabase_realtime add table public.studio_projects, public.studio_entries,
  public.studio_votes, public.studio_comments;

commit;
