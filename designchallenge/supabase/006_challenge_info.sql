-- Design Challenge Studio: information a team adds to its challenge.
-- Run this once, after 005_images.sql: SQL Editor > New query > paste > Run.
-- It only widens two limits. Existing teams, projects, cards and comments are kept.
--
-- Added information is stored as cards of a new kind, "info", under the same access rules as every
-- other card. These can hold a long brief, so they may be larger than the others.

begin;

alter table public.entries
  drop constraint entries_kind_check,
  add constraint entries_kind_check check (kind in ('info', 'interviews', 'empathy', 'needs', 'reqs', 'ideas', 'pugh',
    'protos', 'builds', 'tests', 'feedback', 'loops', 'actions', 'risks')),
  drop constraint entries_data_check,
  add constraint entries_data_check check (jsonb_typeof(data) = 'object'
    and octet_length(data::text) <= case when kind = 'info' then 200000 else 20000 end);

alter table public.comments
  drop constraint comments_kind_check,
  add constraint comments_kind_check check (kind in ('project', 'phase', 'info', 'interviews', 'empathy', 'needs', 'reqs', 'ideas',
    'protos', 'builds', 'tests', 'feedback', 'loops', 'actions', 'risks'));

-- Large cards are few: at most 40 in a project, so one project cannot fill the database.
create function private.limit_info() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'info' and (select count(*) from public.entries e where e.project_id = new.project_id and e.kind = 'info') >= 40
    and not exists (select 1 from public.entries e where e.project_id = new.project_id and e.kind = 'info' and e.id = new.id) then
    raise exception 'This project has reached its limit of 40 pieces of added information';
  end if;
  return new;
end $$;
create trigger limit_info before insert on public.entries
  for each row execute function private.limit_info();
revoke execute on function private.limit_info() from public, anon;

commit;
