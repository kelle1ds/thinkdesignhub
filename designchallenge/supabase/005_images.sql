-- Design Challenge Studio: images on idea cards.
-- Run this once, after 004_personal.sql: SQL Editor > New query > paste > Run.
-- It only adds to what is there. Existing teams, projects and cards are kept.
--
-- Images are kept in a private storage bucket, one folder per project:
--   sketches/<project id>/<image id>.jpg
-- People who can read a project can see its images. Only its members can add or remove them.
-- An image cannot be replaced, only added or removed.

begin;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('sketches', 'sketches', false, 307200, array['image/jpeg']);

-- The project an image belongs to, or null if the path is not exactly in the form above.
create function private.sketch_project(path text) returns uuid
language sql immutable set search_path = '' as $$
  select case when path ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\.jpg$'
    then split_part(path, '/', 1)::uuid end;
$$;

-- Limits, so one project or account cannot fill the storage: 100 images in a project, and 3000 in all.
-- At 300 KB each, 3000 images stay under the 1 GB of the free plan. Raise it here if you move to a paid plan.
create function private.sketch_room(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from storage.objects o where o.bucket_id = 'sketches' and o.name like p::text || '/%') < 100
    and (select count(*) from storage.objects o where o.bucket_id = 'sketches') < 3000;
$$;

create policy "see images of projects you can read" on storage.objects for select to authenticated
  using (bucket_id = 'sketches' and private.can_view(private.sketch_project(name)));
create policy "members add images" on storage.objects for insert to authenticated
  with check (bucket_id = 'sketches' and private.can_open(private.sketch_project(name))
    and private.sketch_room(private.sketch_project(name)));
create policy "members remove images" on storage.objects for delete to authenticated
  using (bucket_id = 'sketches' and private.can_open(private.sketch_project(name)));

revoke execute on function private.sketch_project(text), private.sketch_room(uuid) from public, anon;
grant execute on function private.sketch_project(text), private.sketch_room(uuid) to authenticated;

commit;
