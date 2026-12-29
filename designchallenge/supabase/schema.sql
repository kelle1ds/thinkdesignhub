-- Design Challenge Studio: database for accounts, teams and shared projects.
-- Run this once in a NEW Supabase project: SQL Editor > New query > paste > Run.
-- Every table is locked down so people can only reach the teams they belong to.

begin;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------- Tables ----------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60)
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  created_at timestamptz not null default now()
);

create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  joined_at timestamptz not null default clock_timestamp(),
  primary key (team_id, user_id)
);
create index on public.team_members (user_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  challenge text not null default '' check (char_length(challenge) <= 5000),
  datum text not null default '' check (char_length(datum) <= 80),
  chosen text not null default '' check (char_length(chosen) <= 80),
  why text not null default '' check (char_length(why) <= 5000),
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index on public.projects (team_id);

-- One row per card, so two people working on different cards never collide.
-- "rev" goes up on each change and lets the app notice a clash on the same card.
create table public.entries (
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('interviews', 'empathy', 'needs', 'reqs', 'ideas', 'pugh',
    'protos', 'builds', 'tests', 'feedback', 'loops', 'actions', 'risks')),
  id text not null check (char_length(id) between 1 and 170),
  data jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 20000),
  deleted boolean not null default false,
  rev bigint not null default 1,
  created_at timestamptz not null default clock_timestamp(),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  primary key (project_id, kind, id)
);

create table public.votes (
  project_id uuid not null references public.projects (id) on delete cascade,
  entry_id text not null check (char_length(entry_id) between 1 and 80),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  active boolean not null default true,
  primary key (project_id, entry_id, user_id)
);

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

create function private.can_open(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects j join public.team_members m on m.team_id = j.team_id
    where j.id = p and m.user_id = auth.uid());
$$;

create function private.shares_team(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.team_members a join public.team_members b on a.team_id = b.team_id
    where a.user_id = auth.uid() and b.user_id = u);
$$;

alter table public.profiles enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.projects enable row level security;
alter table public.entries enable row level security;
alter table public.votes enable row level security;

create policy "see self and teammates" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.shares_team(id));
create policy "rename self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "members see their teams" on public.teams for select to authenticated
  using (private.is_member(id));
create policy "members see the member list" on public.team_members for select to authenticated
  using (private.is_member(team_id));

create policy "members read projects" on public.projects for select to authenticated
  using (private.is_member(team_id));
create policy "members add projects" on public.projects for insert to authenticated
  with check (private.is_member(team_id));
create policy "members change projects" on public.projects for update to authenticated
  using (private.is_member(team_id)) with check (private.is_member(team_id));

create policy "members read entries" on public.entries for select to authenticated
  using (private.can_open(project_id));
create policy "members add entries" on public.entries for insert to authenticated
  with check (private.can_open(project_id));
create policy "members change entries" on public.entries for update to authenticated
  using (private.can_open(project_id)) with check (private.can_open(project_id));

create policy "members read votes" on public.votes for select to authenticated
  using (private.can_open(project_id));
create policy "vote as yourself" on public.votes for insert to authenticated
  with check (user_id = (select auth.uid()) and private.can_open(project_id));
create policy "change your own vote" on public.votes for update to authenticated
  using (user_id = (select auth.uid()) and private.can_open(project_id))
  with check (user_id = (select auth.uid()) and private.can_open(project_id));

-- Column-level rights. Nobody can set created_by, rev or a join code by hand,
-- and nothing can be hard-deleted from the app: deleting a card only marks it.
revoke all on public.profiles, public.teams, public.team_members, public.projects, public.entries, public.votes
  from public, anon, authenticated;
grant select on public.profiles, public.teams, public.team_members, public.projects, public.entries, public.votes to authenticated;
grant update (name) on public.profiles to authenticated;
grant insert (id, team_id, name, challenge, datum, chosen, why) on public.projects to authenticated;
grant update (name, challenge, datum, chosen, why, deleted) on public.projects to authenticated;
grant insert (project_id, kind, id, data, deleted) on public.entries to authenticated;
grant update (project_id, kind, id, data, deleted) on public.entries to authenticated;
grant insert (project_id, entry_id, user_id, active) on public.votes to authenticated;
grant update (project_id, entry_id, user_id, active) on public.votes to authenticated;

-- ---------- Automatic bookkeeping ----------

create function private.new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(left(btrim(new.raw_user_meta_data ->> 'name'), 60), ''), 'New member'));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.new_user();

create function private.entry_changed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (new.project_id, new.kind, new.id) is distinct from (old.project_id, old.kind, old.id) then
    raise exception 'A card cannot be moved';
  end if;
  if new.data is distinct from old.data or new.deleted is distinct from old.deleted then
    new.rev := old.rev + 1;
    new.updated_by := auth.uid();
  end if;
  return new;
end $$;
create trigger entry_changed before update on public.entries
  for each row execute function private.entry_changed();

create function private.vote_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.project_id, new.entry_id, new.user_id) is distinct from (old.project_id, old.entry_id, old.user_id) then
    raise exception 'A vote cannot be moved';
  end if;
  return new;
end $$;
create trigger vote_changed before update on public.votes
  for each row execute function private.vote_changed();

-- Limits, so one account cannot fill the database.
create function private.limit_projects() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.projects p where p.team_id = new.team_id) >= 50 then
    raise exception 'This team has reached its limit of 50 projects';
  end if;
  return new;
end $$;
create trigger limit_projects before insert on public.projects
  for each row execute function private.limit_projects();

create function private.limit_entries() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.entries e where e.project_id = new.project_id) >= 3000 then
    raise exception 'This project has reached its limit of 3000 cards';
  end if;
  return new;
end $$;
create trigger limit_entries before insert on public.entries
  for each row execute function private.limit_entries();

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
  if (select count(*) from public.team_members m where m.user_id = auth.uid() and m.role = 'owner') >= 20 then
    raise exception 'You already own 20 teams';
  end if;
  insert into public.teams (name, join_code) values (btrim(team_name), private.new_code()) returning id into t;
  insert into public.team_members (team_id, user_id, role) values (t, auth.uid(), 'owner');
  return t;
end $$;

create function public.join_team(code text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare t uuid; c text := upper(regexp_replace(coalesce(code, ''), '[^0-9A-Fa-f]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  select id into t from public.teams where join_code = substr(c, 1, 5) || '-' || substr(c, 6);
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

revoke execute on all functions in schema public from public, anon;
grant execute on function public.create_team(text), public.join_team(text),
  public.remove_member(uuid, uuid), public.reset_join_code(uuid) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.is_member(uuid), private.is_owner(uuid),
  private.can_open(uuid), private.shares_team(uuid) to authenticated;

-- ---------- Live updates ----------

alter publication supabase_realtime add table public.entries, public.votes, public.projects;

commit;
