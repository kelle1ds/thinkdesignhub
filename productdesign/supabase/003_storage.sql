-- Product Design Studio: the Storage section on the developer's Site admin page.
-- Run this once, in this app's own project, after 002_usage_and_details.sql: SQL Editor > New query > paste > Run.
-- It only adds one function, which measures and changes nothing.
--
-- It returns sizes and counts. The projects using the most space for pictures are listed by
-- team, or by the name of the person working alone, never by the project's own name.

begin;

create function public.site_storage() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_developer() then raise exception 'Only the developer can do that'; end if;
  return (
    with files as (select o.bucket_id, split_part(o.name, '/', 1) as folder, coalesce((o.metadata->>'size')::bigint, 0) as size
        from storage.objects o),
      folders as (select f.folder, count(*) as files, sum(f.size) as bytes from files f where f.bucket_id = 'studio' group by f.folder),
      owned as (select d.files, d.bytes, p.deleted, t.personal_for is not null as solo,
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
      -- Pictures whose project no longer exists, because its owner's account was deleted.
      'left_files', (select coalesce(sum(d.files), 0) from folders d where not exists (select 1 from public.studio_projects p where p.id::text = d.folder)),
      'left_bytes', (select coalesce(sum(d.bytes), 0) from folders d where not exists (select 1 from public.studio_projects p where p.id::text = d.folder))));
end $$;

revoke execute on function public.site_storage() from public, anon;
grant execute on function public.site_storage() to authenticated;

commit;
