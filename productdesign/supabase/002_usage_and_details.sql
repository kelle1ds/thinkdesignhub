-- Industrial Design Studio: the Usage section for the developer, and more details in your account.
-- Run this once, after schema.sql: SQL Editor > New query > paste > Run.
-- Run it in Industrial Design Studio's own project, before uploading the app that goes with it.
-- Existing accounts, teams and projects are kept.
--
-- Usage is worked out from dates already stored with accounts, projects, cards and comments. Only
-- counts and dates come back: no project names, card text or comments, and nothing about what one
-- person did. Left out: copies of the worked example, and the answers that come with a starter
-- brief (stored within a minute of the project starting, and never changed since).

begin;

-- Optional details people can add about themselves. Whoever can see your name can see these:
-- yourself, your teammates, and the instructor of a class you are in.
alter table public.profiles
  add column title text not null default '' check (char_length(title) <= 80),
  add column org text not null default '' check (char_length(org) <= 80);
grant update (title, org) on public.profiles to authenticated;

-- "zone" is the browser's time zone, so weeks begin on Monday where the developer is.
create function public.site_usage(zone text default 'UTC') returns jsonb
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
        where not p.deleted and not p.sample),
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

-- As before, with account details, and each team's projects and the last time its work changed.
create or replace function public.site_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return jsonb_build_object(
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'title', p.title, 'org', p.org, 'email', a.email,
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
        'projects', (select count(*) from public.studio_projects j where j.team_id = t.id and not j.deleted),
        'last', (select max(e.updated_at) from public.studio_projects j join public.studio_entries e on e.project_id = j.id
          where j.team_id = t.id),
        'leader', (select string_agg(p.name, ', ') from public.team_members m join public.profiles p on p.id = m.user_id
          where m.team_id = t.id and m.role = 'owner')) order by lower(t.name), t.id)
      from public.teams t left join public.classes c on c.id = t.class_id where t.personal_for is null), '[]'));
end $$;

revoke execute on function public.site_usage(text) from public, anon;
grant execute on function public.site_usage(text) to authenticated;

commit;
