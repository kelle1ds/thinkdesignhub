// A real Postgres (PGlite) in the browser with just enough of Supabase's
// surroundings (auth.users, auth.uid(), roles) to run supabase/schema.sql as is.
import { PGlite } from 'https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.6.3/dist/index.js';

export async function makeDb() {
  const pg = new PGlite();
  await pg.exec(`
    create role anon nologin; create role authenticated nologin;
    create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key default gen_random_uuid(), email text unique, raw_user_meta_data jsonb default '{}', email_confirmed_at timestamptz default now(), created_at timestamptz default now());
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    -- Mimic Supabase's older, permissive defaults so the test proves our own revokes work.
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    grant usage on schema public to anon, authenticated;
    create publication supabase_realtime;
    create schema storage; grant usage on schema storage to anon, authenticated;
    create table storage.buckets (id text primary key, name text unique, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, owner uuid default auth.uid(), metadata jsonb, created_at timestamptz default now(), unique (bucket_id, name));
    alter table storage.objects enable row level security; alter table storage.buckets enable row level security;
    grant all on storage.objects, storage.buckets to anon, authenticated;`);
  const file = async f => (await fetch('../supabase/' + f, { cache: 'no-store' })).text();
  await pg.exec(await file('schema.sql'));
  // A card made before the upgrade, to prove the second file keeps existing work.
  await pg.exec(`insert into auth.users (id, email) values ('00000000-0000-4000-8000-000000000001', 'old@example.com');
    insert into public.teams (id, name, join_code) values ('00000000-0000-4000-8000-000000000002', 'Old', 'OLD');
    insert into public.projects (id, team_id, name) values ('00000000-0000-4000-8000-000000000003', '00000000-0000-4000-8000-000000000002', 'Old');
    insert into public.entries (project_id, kind, id, data, created_at) values ('00000000-0000-4000-8000-000000000003', 'ideas', 'old', '{"text":"Old card"}', '2026-01-01');`);
  await pg.exec(await file('002_instructor.sql'));
  await pg.exec(`insert into public.classes (name, join_code, instructor_id) values ('Old', 'OLD', '00000000-0000-4000-8000-000000000001')`);
  await pg.exec(await file('003_roles.sql'));
  const oldClass = (await pg.query(`select c.active, r.instructor, r.asked_at is not null as asked from public.classes c join public.site_roles r on r.user_id = c.instructor_id`)).rows[0];
  const kept = (await pg.query(`select rev::int, updated_at = created_at as same, data->>'text' as text from public.entries`)).rows[0];
  const upgradeOk = kept.rev === 1 && kept.same && kept.text === 'Old card' && !oldClass.active && !oldClass.instructor && oldClass.asked;
  await pg.exec(`delete from public.teams; delete from auth.users;`);
  await pg.exec(await file('004_personal.sql'));
  await pg.exec(await file('005_images.sql'));
  await pg.exec(await file('006_challenge_info.sql'));
  await pg.exec(await file('007_usage.sql'));
  await pg.exec(await file('008_account_details.sql'));
  await pg.exec(await file('009_storage.sql'));
  await pg.exec(await file('010_delete.sql'));
  // Run one statement as a signed-in user (or as anon when uid is null).
  const as = (uid, sql, params = []) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return tx.query(sql, params);
  });
  const user = async (email, name) => (await pg.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, { name }])).rows[0].id;
  return { pg, as, user, upgradeOk };
}
