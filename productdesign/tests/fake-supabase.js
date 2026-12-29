// Stands in for the supabase-js client in tests. Queries run as real SQL, under the
// real access rules, in the Postgres from pg.js. Only the network, login and live-update
// plumbing is imitated here.
export async function makeServer({ pg, as, user }) {
  await pg.exec(`
    create table public.test_log (n serial, tbl text, r jsonb);
    create function public.test_note() returns trigger language plpgsql security definer as
      $$ begin insert into public.test_log (tbl, r) values (tg_table_name, to_jsonb(new)); return null; end $$;
    create trigger z after insert or update on public.studio_entries for each row execute function public.test_note();
    create trigger z after insert or update on public.studio_votes for each row execute function public.test_note();
    create trigger z after insert or update on public.studio_comments for each row execute function public.test_note();
    create trigger z after insert or update on public.studio_projects for each row execute function public.test_note();`);
  const accounts = new Map(), clients = [];
  const stored = new Map();
  let sent = 0;

  async function broadcast() {
    const rows = (await pg.query('select n, tbl, r from public.test_log where n > $1 order by n', [sent])).rows;
    if (rows.length) sent = Math.max(sent, rows.at(-1).n);
    for (const { tbl, r } of rows) for (const c of clients) for (const ch of c.channels) for (const l of ch.on_) {
      const [col, v] = l.filter.split('=eq.');
      if (l.table !== tbl || r[col] !== v || c.deaf || !c.uid) continue;
      const pid = tbl === 'studio_projects' ? r.id : r.project_id;     // like Supabase: only rows this user may read
      if ((await as(c.uid, 'select id from studio_projects where id = $1', [pid])).rows.length) setTimeout(() => l.cb({ new: JSON.parse(JSON.stringify(r)) }), 5);
    }
  }

  function createClient() {
    const c = { uid: null, channels: [], deaf: false, down: false, delay: 0, writes: 0, listeners: [] };
    clients.push(c);
    const run = async (sql, params, write) => {
      if (c.delay) await new Promise(r => setTimeout(r, c.delay));
      if (c.down) return { data: null, error: { message: 'TypeError: Failed to fetch' }, status: 0 };
      try {
        const r = await as(c.uid, sql, params);
        if (write) { c.writes++; await broadcast(); }
        return { data: r.rows.map(x => x.j), error: null, status: 200 };
      } catch (e) { return { data: null, error: { message: e.message }, status: 400 }; }
    };
    const from = table => {
      const q = { cols: '*', where: [], order: [], op: 'select' }, p = [];
      const arg = v => { p.push(v !== null && typeof v === 'object' ? JSON.stringify(v) : v); return '$' + p.length; };
      const b = {
        select(cols = '*') { q.cols = cols; q.ret = true; return b; },
        insert(v) { q.op = 'insert'; q.rows = [].concat(v); return b; },
        upsert(v, o) { q.op = 'insert'; q.rows = [].concat(v); q.conflict = o.onConflict; return b; },
        update(v) { q.op = 'update'; q.set = v; return b; },
        eq(k, v) { q.where.push([k, v]); return b; },
        in(k, v) { q.where.push([k, v, 1]); return b; },
        match(o) { Object.entries(o).forEach(x => q.where.push(x)); return b; },
        order(k) { q.order.push(k); return b; },
        range(a, z) { q.range = [a, z]; return b; },
        then(ok, no) {
          const cast = (k, v) => arg(v) + (k === 'data' ? '::jsonb' : '');
          let sql;
          if (q.op === 'insert') {
            const ks = Object.keys(q.rows[0]);
            sql = `insert into ${table} (${ks}) values ${q.rows.map(r => `(${ks.map(k => cast(k, r[k]))})`)}`;
            if (q.conflict) sql += ` on conflict (${q.conflict}) do update set ${ks.map(k => `${k} = excluded.${k}`)}`;
          } else if (q.op === 'update') sql = `update ${table} set ${Object.entries(q.set).map(([k, v]) => `${k} = ${cast(k, v)}`)}`;
          else sql = `select ${q.cols} from ${table}`;
          if (q.where.length) sql += ' where ' + q.where.map(([k, v, many]) => many ? `${k} in (${v.map(arg)})` : `${k} = ${arg(v)}`).join(' and ');
          if (q.order.length) sql += ' order by ' + q.order;
          if (q.range) sql += ` limit ${q.range[1] - q.range[0] + 1} offset ${q.range[0]}`;
          if (q.op !== 'select' && !q.ret) return run(sql, p, true).then(ok, no);
          if (q.op !== 'select') sql += ' returning *';
          return run(`with q as (${sql}) select to_jsonb(q) j from q`, p, q.op !== 'select').then(ok, no);
        }
      };
      return b;
    };
    const emit = (ev, s) => c.listeners.forEach(f => f(ev, s));
    const login = a => { c.uid = a.id; const s = { user: { id: a.id, email: a.email } }; emit('SIGNED_IN', s); return s; };
    c.sb = {
      from,
      rpc: async (fn, args) => { const ks = Object.keys(args); const r = await run(`select to_jsonb(${fn}(${ks.map((k, i) => `${k} => $${i + 1}`)})) j`, Object.values(args), true); return { ...r, data: r.data?.[0] }; },
      // File storage: the bytes are kept here, but every request must pass the real access rules on storage.objects.
      storage: { from: bucket => {
        const q = (sql, p) => run(`with q as (${sql}) select to_jsonb(q) j from q`, p);
        return {
          async upload(path, blob, o) {
            const b = (await pg.query('select * from storage.buckets where id = $1', [bucket])).rows[0];
            if (blob.size > Number(b.file_size_limit) || !b.allowed_mime_types.includes(o.contentType)) return { data: null, error: { message: 'The object exceeded the maximum allowed size or type' } };
            const r = await q('insert into storage.objects (bucket_id, name, metadata) values ($1, $2, $3::jsonb) returning name', [bucket, path, JSON.stringify({ size: blob.size })]);
            if (!r.error) stored.set(path, new Blob([await blob.arrayBuffer()], { type: o.contentType })); return r;
          },
          async download(path) { const r = await q('select name from storage.objects where bucket_id = $1 and name = $2', [bucket, path]); return r.error ? r : r.data.length ? { data: stored.get(path), error: null } : { data: null, error: { message: 'Object not found' } }; },
          async list(dir) { const r = await q("select split_part(name, '/', 2) as name, created_at from storage.objects where bucket_id = $1 and name like $2", [bucket, dir + '/%']); return r; },
          async remove(paths) { const out = []; for (const x of paths) { const r = await q('delete from storage.objects where bucket_id = $1 and name = $2 returning name', [bucket, x]); if (r.error) return r; if (r.data.length) stored.delete(x); out.push(...r.data); } return { data: out, error: null }; }
        }; } },
      channel: () => {
        const ch = { on_: [], on(_, o, cb) { ch.on_.push({ ...o, cb }); return ch; }, subscribe(cb) { c.channels.push(ch); setTimeout(() => cb('SUBSCRIBED'), 5); return ch; } };
        return ch;
      },
      removeChannel: ch => { c.channels = c.channels.filter(x => x !== ch); },
      auth: {
        onAuthStateChange(f) { c.listeners.push(f); setTimeout(() => f('INITIAL_SESSION', c.uid ? { user: { id: c.uid } } : null), 0); },
        async signUp({ email, password, options }) { if (accounts.has(email)) return { data: {}, error: { message: 'User already registered' } }; const a = { email, password, id: await user(email, options.data.name) }; accounts.set(email, a); return { data: { session: login(a) }, error: null }; },
        async signInWithPassword({ email, password }) { const a = accounts.get(email); return a?.password === password ? { data: { session: login(a) }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } }; },
        async signOut() { c.uid = null; emit('SIGNED_OUT', null); return { error: null }; },
        resetPasswordForEmail: async () => ({ data: {}, error: null }), getUser: async () => ({ data: { user: { id: c.uid, email: [...accounts.values()].find(a => a.id === c.uid)?.email } }, error: null }),
        // Like Supabase: a new email waits until the link is opened (c.openLink stands in for that).
        updateUser: async ({ password, email }) => {
          const a = [...accounts.values()].find(x => x.id === c.uid); if (password) a.password = password;
          if (email && accounts.has(email)) return { data: {}, error: { message: 'A user with this email address has already been registered' } };
          if (email) c.openLink = async () => { accounts.delete(a.email); a.email = email; accounts.set(email, a); await pg.query('update auth.users set email = $1 where id = $2', [email, a.id]); };
          return { data: { user: { id: a.id, email: a.email, new_email: email } }, error: null };
        }
      }
    };
    return c;
  }
  return { createClient };
}
