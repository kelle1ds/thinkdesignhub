-- Design Challenge Studio: more details in your account.
-- Run this once, after 007_usage.sql: SQL Editor > New query > paste > Run.
-- It adds two empty boxes to each account, and shows them in the developer's list of accounts.
-- Existing accounts, teams and projects are kept.

begin;

-- Optional details people can add about themselves. Whoever can see your name can see these:
-- yourself, your teammates, and the instructor of a class you are in.
alter table public.profiles
  add column title text not null default '' check (char_length(title) <= 80),
  add column org text not null default '' check (char_length(org) <= 80);
grant update (title, org) on public.profiles to authenticated;

-- As before, with those details in the list of accounts.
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
        'projects', (select count(*) from public.projects j where j.team_id = t.id and not j.deleted),
        'last', (select max(e.updated_at) from public.projects j join public.entries e on e.project_id = j.id
          where j.team_id = t.id and e.id not like 'given-%'),
        'leader', (select string_agg(p.name, ', ') from public.team_members m join public.profiles p on p.id = m.user_id
          where m.team_id = t.id and m.role = 'owner')) order by lower(t.name), t.id)
      from public.teams t left join public.classes c on c.id = t.class_id where t.personal_for is null), '[]'));
end $$;

commit;
