// A real Postgres (PGlite) in the browser with just enough of Supabase's surroundings to run the
// SQL files as they are.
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
  const run = async url => { const r = await fetch(url, { cache: 'no-store' }); if (!r.ok) throw new Error('Could not load ' + url); await pg.exec(await r.text()); };
  await run('../supabase/schema.sql');
  await run('../supabase/002_usage_and_details.sql');
  await run('../supabase/003_storage.sql');
  await run('../supabase/004_delete.sql');
  // Run one statement as a signed-in user (or as anon when uid is null).
  const as = (uid, sql, params = []) => pg.transaction(async tx => {
    await tx.query(`select set_config('request.uid', $1, true)`, [uid || '']);
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`);
    return tx.query(sql, params);
  });
  const user = async (email, name) => (await pg.query(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, { name }])).rows[0].id;
  return { pg, as, user };
}
