-- Design Challenge Studio: classes, instructor view and comments.
-- Run this once, after schema.sql: SQL Editor > New query > paste > Run.
-- It only adds to what is there. Existing teams, projects and cards are kept.
--
-- An instructor creates a class and shares its code. A team owner enters the code,
-- and from then on the instructor can READ that team's work and comment on it.
-- Instructors cannot change a team's work, and a team can leave the class at any time.

begin;

create table public.classes (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  instructor_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index on public.classes (instructor_id);

alter table public.teams add column class_id uuid references public.classes (id) on delete set null;
create index on public.teams (class_id);

-- When each card last changed, for "last activity". Existing cards start from their creation time.
alter table public.entries add column updated_at timestamptz not null default clock_timestamp();
update public.entries set updated_at = created_at;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null check (kind in ('project', 'phase', 'interviews', 'empathy', 'needs', 'reqs', 'ideas',
    'protos', 'builds', 'tests', 'feedback', 'loops', 'actions', 'risks')),
  target text not null default '' check (char_length(target) <= 170),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  author_id uuid default auth.uid() references public.profiles (id) on delete set null,
  from_instructor boolean not null default false,
  done boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default clock_timestamp()
);
create index on public.comments (project_id);

-- ---------- Who may see what ----------

create function private.teaches(t uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams x join public.classes c on c.id = x.class_id
    where x.id = t and c.instructor_id = auth.uid());
$$;

-- Members and the team's instructor may read. (can_open, used for every change, stays members only.)
create function private.can_view(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projects j where j.id = p
    and (private.is_member(j.team_id) or private.teaches(j.team_id)));
$$;

-- Names: an instructor sees their students, and students see their instructor.
create function private.class_link(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.classes c join public.teams t on t.class_id = c.id
    join public.team_members m on m.team_id = t.id
    where (c.instructor_id = auth.uid() and m.user_id = u) or (c.instructor_id = u and m.user_id = auth.uid()));
$$;

create function private.in_class(k uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.teams t join public.team_members m on m.team_id = t.id
    where t.class_id = k and m.user_id = auth.uid());
$$;

alter policy "see self and teammates" on public.profiles
  using (id = (select auth.uid()) or private.shares_team(id) or private.class_link(id));
alter policy "members see their teams" on public.teams
  using (private.is_member(id) or private.teaches(id));
alter policy "members see the member list" on public.team_members
  using (private.is_member(team_id) or private.teaches(team_id));
alter policy "members read projects" on public.projects
  using (private.is_member(team_id) or private.teaches(team_id));
alter policy "members read entries" on public.entries using (private.can_view(project_id));
alter policy "members read votes" on public.votes using (private.can_view(project_id));

alter table public.classes enable row level security;
alter table public.comments enable row level security;

create policy "see your classes" on public.classes for select to authenticated
  using (instructor_id = (select auth.uid()) or private.in_class(id));
create policy "read comments" on public.comments for select to authenticated
  using (private.can_view(project_id));
create policy "write comments" on public.comments for insert to authenticated
  with check (private.can_view(project_id) and author_id = (select auth.uid()));
create policy "mark comments" on public.comments for update to authenticated
  using (private.can_view(project_id)) with check (private.can_view(project_id));

revoke all on public.classes, public.comments from public, anon, authenticated;
grant select on public.classes, public.comments to authenticated;
grant insert (id, project_id, kind, target, body) on public.comments to authenticated;
grant update (done, deleted) on public.comments to authenticated;

-- ---------- Automatic bookkeeping ----------

create or replace function private.entry_changed() returns trigger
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

create function private.comment_added() returns trigger
language plpgsql security definer set search_path = '' as $$
declare t uuid;
begin
  if (select count(*) from public.comments c where c.project_id = new.project_id) >= 2000 then
    raise exception 'This project has reached its limit of 2000 comments';
  end if;
  select team_id into t from public.projects where id = new.project_id;
  new.from_instructor := private.teaches(t) and not private.is_member(t);
  return new;
end $$;
create trigger comment_added before insert on public.comments
  for each row execute function private.comment_added();

create function private.comment_changed() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.deleted is distinct from old.deleted and old.author_id is distinct from auth.uid() then
    raise exception 'Only the author can delete a comment';
  end if;
  return new;
end $$;
create trigger comment_changed before update on public.comments
  for each row execute function private.comment_changed();

-- ---------- Class actions the app can call ----------

create function public.create_class(class_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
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
  select id into k from public.classes where join_code = substr(c, 1, 5) || '-' || substr(c, 6);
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

revoke execute on function public.create_class(text), public.join_class(uuid, text), public.leave_class(uuid),
  public.reset_class_code(uuid), public.delete_class(uuid) from public, anon;
grant execute on function public.create_class(text), public.join_class(uuid, text), public.leave_class(uuid),
  public.reset_class_code(uuid), public.delete_class(uuid) to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.teaches(uuid), private.can_view(uuid),
  private.class_link(uuid), private.in_class(uuid) to authenticated;

alter publication supabase_realtime add table public.comments;

commit;
