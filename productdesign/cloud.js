// Accounts, teams and syncing. Knows about the database but nothing about the screens.
// makeCloud(supabaseClient, ui) where ui has: changed, status, conflict, error, gone, session, recovery, picture.
//
// How syncing works: every card is one database row. A change shows on screen at once, then
// waits in a queue and is saved in order. Edits carry the row's version number, so if a
// teammate changed the same card first, the save is refused and the user is asked what to do.
window.makeCloud = (sb, ui) => {
  const META = ['name', 'chosen', 'why', 'sample'];
  const MAPS = ['brief', 'axes', 'scores', 'combo', 'ticks'];   // kinds that hold one value each
  const NOROLE = { developer: false, instructor: false, asked_at: null };
  const S = { user: null, name: '', me: {}, role: NOROLE, waiting: 0, names: new Map(), teams: [], space: null, classes: [], every: [], status: 'saved' };
  let P = null;          // the open project: { pid, tid, meta, rows, votes, live, stale, tick, ch }
  let jobs = [], running = false, fails = 0, timer = 0, clashes = new Map(), fetching = null, opening = 0;

  const key = (kind, id) => kind + '\n' + id;
  const canon = o => JSON.stringify(Object.keys(o || {}).sort().map(k => [k, o[k]]));
  const setStatus = s => { if (S.status !== s) { S.status = s; ui.status(); } };
  async function ok(query) {
    const r = await query;
    if (r.error) throw Object.assign(new Error(r.error.message || 'Something went wrong'), { status: r.status });
    return r.data;
  }
  async function all(make) {            // the API returns at most 1000 rows at a time
    const out = [];
    for (let i = 0; ; i += 1000) { const d = await ok(make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; }
  }

  /* ---------- Teams ---------- */
  async function loadTeams() {
    if (!S.user) return;
    const uid = S.user.id;
    const [r, c, t, m, p, j] = await Promise.all([
      ok(sb.from('site_roles').select('developer,instructor,asked_at').eq('user_id', uid)),
      ok(sb.from('classes').select('id,name,join_code,instructor_id,active,created_at').order('created_at')),
      ok(sb.from('teams').select('id,name,join_code,class_id,personal_for,created_at').order('created_at')),
      ok(sb.from('team_members').select('team_id,user_id,role,joined_at').order('joined_at')),
      ok(sb.from('profiles').select('id,name,title,org')),
      ok(sb.from('studio_projects').select('id,team_id,name,deleted,created_at').order('created_at'))]);
    const waiting = r[0]?.developer ? await ok(sb.rpc('site_requests', {})) : 0;
    if (S.user?.id !== uid) return;
    S.role = r[0] || NOROLE; S.waiting = waiting;
    const names = S.names = new Map(p.map(x => [x.id, x.name]));
    S.name = names.get(uid) || 'Me'; S.me = p.find(x => x.id === uid) || {};
    const about = new Map(p.map(x => [x.id, [x.title, x.org].filter(Boolean).join(', ')]));
    const every = t.map(x => {
      const seen = {}, members = m.filter(y => y.team_id === x.id).map(y => {
        const n = names.get(y.user_id) || 'Member', c = seen[n] = (seen[n] || 0) + 1;
        return { id: y.user_id, role: y.role, name: c > 1 ? `${n} (${c})` : n, about: about.get(y.user_id) || '' };
      });
      const k = c.find(y => y.id === x.class_id);
      return { id: x.id, name: x.personal_for ? members[0]?.name || 'Someone' : x.name, personal: !!x.personal_for, code: x.join_code, members, mine: members.some(y => y.id === uid), owner: members.some(y => y.id === uid && y.role === 'owner'),
        projects: j.filter(y => y.team_id === x.id), classId: x.class_id, className: k?.name || '', paused: !!k && !k.active, instructor: k?.active ? names.get(k.instructor_id) || 'The instructor' : '' };
    });
    S.teams = every.filter(x => x.mine && !x.personal);
    S.space = every.find(x => x.personal && x.mine) || null;   // your own online projects, if you have started any
    S.classes = c.filter(x => x.instructor_id === uid && x.active).map(x => ({ id: x.id, name: x.name, code: x.join_code, teams: every.filter(y => y.classId === x.id) }));
    S.every = every;                      // teams you are in, plus teams in classes you teach
  }
  const team = id => S.every.find(t => t.id === id);

  /* ---------- The open project ---------- */
  function project() {
    if (!P?.meta) return null;
    const t = team(P.tid), uid = S.user?.id;
    return { raw: shape(P.pid, P.meta, P.rows.values(), P.votes, t), tid: P.tid, tname: t?.name || '', personal: !!t?.personal, ro: !!t && !t.mine, className: t?.className || '', instructor: t?.instructor || '',
      comments: [...P.comments.values()].filter(c => !c.deleted).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at)).map(c => ({
        id: c.id, kind: c.kind, target: c.target, body: c.body, done: c.done, teacher: c.from_instructor, mine: c.author_id === uid, at: c.created_at,
        by: t?.members.find(m => m.id === c.author_id)?.name || S.names.get(c.author_id) || (c.from_instructor ? 'Instructor' : 'Former member') })) };
  }
  // Turns database rows into the nested project the screens use.
  function shape(pid, meta, all, votes, t) {
    const who = id => t?.members.find(m => m.id === id)?.name || 'Former member';
    const o = { ...meta, id: pid, team: t ? t.members.map(m => m.name) : [] };
    for (const k of MAPS) o[k] = {};
    const rows = [...all].filter(r => !r.deleted).sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at) || (a.id < b.id ? -1 : 1));
    for (const r of rows) {
      if (MAPS.includes(r.kind)) o[r.kind][r.id] = r.data.v;
      else (o[r.kind] ||= []).push({ ...r.data, id: r.id, by: who(r.created_by), votes: r.kind === 'ideas' ? [...votes.values()].filter(v => v.active && v.entry_id === r.id).map(v => v.user_id) : undefined });
    }
    return o;
  }

  // Everything in one class, for the instructor's overview.
  async function classData(id) {
    const k = S.classes.find(x => x.id === id), out = [];
    if (!k) return out;
    const list = k.teams.flatMap(t => t.projects.filter(p => !p.deleted).map(p => ({ t, id: p.id })));
    for (let i = 0; i < list.length; i += 30) {
      const part = list.slice(i, i + 30), ids = part.map(x => x.id);
      const [meta, rows, com] = await Promise.all([
        ok(sb.from('studio_projects').select('*').in('id', ids)),
        all(() => sb.from('studio_entries').select('*').in('project_id', ids).eq('deleted', false).order('project_id').order('kind').order('id')),
        all(() => sb.from('studio_comments').select('id,project_id,kind,target,done').in('project_id', ids).eq('deleted', false).order('id'))]);
      for (const { t, id: pid } of part) {
        const m = meta.find(x => x.id === pid), mine = rows.filter(r => r.project_id === pid);
        if (!m || m.deleted) continue;
        const open = new Set(com.filter(c => c.project_id === pid && !c.done).map(c => key(c.kind, c.target)));
        out.push({ tid: t.id, id: pid, raw: shape(pid, m, mine, new Map(), t), open: open.size, last: Math.max(0, ...mine.map(r => Date.parse(r.updated_at))),
          counts: t.members.map(u => [u.name, mine.filter(r => r.created_by === u.id && !MAPS.includes(r.kind)).length]) });
      }
    }
    return out;
  }
  const busy = p => jobs.some(j => j.p === p);

  async function refetch() {
    const p = P;
    if (!p) return;
    if (busy(p) || fetching === p) { p.stale = true; return; }
    fetching = p; p.stale = false;
    const tick = p.tick;
    try {
      const [meta, rows, votes, comments] = await Promise.all([
        ok(sb.from('studio_projects').select('*').eq('id', p.pid)),
        all(() => sb.from('studio_entries').select('*').eq('project_id', p.pid).order('kind').order('id')),
        all(() => sb.from('studio_votes').select('*').eq('project_id', p.pid).order('entry_id').order('user_id')),
        all(() => sb.from('studio_comments').select('*').eq('project_id', p.pid).order('id'))]);
      if (P !== p) return;
      if (!meta[0] || meta[0].deleted) { close(); ui.gone(); return; }
      if (busy(p) || p.tick !== tick) { p.stale = true; return; }   // something moved while loading: go again
      p.meta = Object.fromEntries(META.map(k => [k, meta[0][k]])); p.tid = meta[0].team_id;
      for (const [k, r] of p.rows) if (!r.rev) p.rows.delete(k);     // additions the server refused
      for (const r of rows) { const k = key(r.kind, r.id), have = p.rows.get(k); r.rev = Number(r.rev); if (!have || r.rev >= have.rev) p.rows.set(k, r); }
      p.votes = new Map(votes.map(v => [key(v.entry_id, v.user_id), v]));
      p.comments = new Map(comments.map(c => [c.id, c]));
      const known = team(p.tid)?.members;
      if (!known || rows.some(r => r.created_by && !known.some(m => m.id === r.created_by))) await loadTeams().catch(() => {});
      if (P !== p) return;
      ui.changed();
      for (const c of clashes.values()) {
        const now = p.rows.get(key(c.kind, c.id));
        if (now && !now.deleted && canon(now.data) === canon(c.data)) continue;   // it had saved after all
        ui.conflict({ kind: c.kind, id: c.id, data: c.data, who: team(p.tid)?.personal ? 'Another of your devices' : team(p.tid)?.members.find(m => m.id === now?.updated_by)?.name || 'A teammate', deleted: !now || now.deleted });
      }
      clashes.clear();
    } finally {
      if (fetching === p) fetching = null;
      if (P === p && p.stale && !busy(p)) setTimeout(() => P === p && refetch().catch(() => {}), 150);
    }
  }

  function onEntry(p, n) {
    if (P !== p || !n?.id) return;
    const k = key(n.kind, n.id), have = p.rows.get(k);
    if (jobs.some(j => j.p === p && j.key === k)) { p.stale = true; return; }
    n = { ...n, rev: Number(n.rev) };
    if (have && n.rev <= have.rev) return;
    p.rows.set(k, n); ui.changed();
    if (n.created_by && !team(p.tid)?.members.some(m => m.id === n.created_by)) loadTeams().then(ui.changed).catch(() => {});
  }
  function onVote(p, v) {
    if (P !== p || !v?.entry_id) return;
    p.tick++;
    if (jobs.some(j => j.p === p && j.key === key('vote', v.entry_id)) && v.user_id === S.user?.id) return;
    p.votes.set(key(v.entry_id, v.user_id), v); ui.changed();
  }
  function onComment(p, c) {
    if (P !== p || !c?.id) return;
    p.tick++; p.comments.set(c.id, c); ui.changed();
    if (c.author_id && !S.names.has(c.author_id)) loadTeams().then(ui.changed).catch(() => {});
  }
  function onMeta(p, m) {
    if (P !== p || !m?.id) return;
    p.tick++;
    if (m.deleted) { close(); ui.gone(); return; }
    if (jobs.some(j => j.p === p && j.key === 'meta')) { p.stale = true; return; }
    p.meta = Object.fromEntries(META.map(k => [k, m[k]])); ui.changed();
  }

  async function open(pid) {
    close();
    const p = P = { pid, tid: null, meta: null, rows: new Map(), votes: new Map(), comments: new Map(), pics: new Map(), live: false, stale: false, tick: 0, ch: null };
    const turn = ++opening;
    try { await refetch(); } catch (e) { if (P === p) close(); throw e; }
    if (P !== p || turn !== opening || !p.meta) return false;
    const f = { event: '*', schema: 'public' }, mine = `project_id=eq.${pid}`;
    p.ch = sb.channel('studio:' + pid)
      .on('postgres_changes', { ...f, table: 'studio_entries', filter: mine }, x => onEntry(p, x.new))
      .on('postgres_changes', { ...f, table: 'studio_votes', filter: mine }, x => onVote(p, x.new))
      .on('postgres_changes', { ...f, table: 'studio_comments', filter: mine }, x => onComment(p, x.new))
      .on('postgres_changes', { ...f, table: 'studio_projects', filter: `id=eq.${pid}` }, x => onMeta(p, x.new))
      .subscribe(st => { p.live = st === 'SUBSCRIBED'; if (p.live && P === p) refetch().catch(() => {}); });
    if (team(p.tid)?.mine) sweep(p).catch(() => {});
    return true;
  }
  function close() { const p = P; P = null; opening++; if (p?.ch) sb.removeChannel(p.ch); if (p) for (const x of p.pics.values()) if (x.url) URL.revokeObjectURL(x.url); }

  /* ---------- Pictures on cards ---------- */
  // A card holds a picture id. The files are in private storage, and are fetched the first time they are shown.
  const files = () => sb.storage.from('studio'), at = (p, id) => `${p.pid}/${id}.jpg`;
  function keep(p, id, blob) { const x = { blob, url: URL.createObjectURL(blob) }; p.pics.set(id, x); return x; }
  function pic(id) {
    const p = P, have = p?.pics.get(id);
    if (!p || have && !(have.bad && Date.now() - have.bad > 15000)) return have || {};
    const x = { ready: ok(files().download(at(p, id))).then(b => { if (P === p) { keep(p, id, b); ui.picture(id); } return b; }, () => { x.bad = Date.now(); if (P === p) ui.picture(id); return null; }) };
    p.pics.set(id, x); return x;
  }
  async function addPic(blob) {
    const p = P, id = crypto.randomUUID();
    try { await ok(files().upload(at(p, id), blob, { contentType: 'image/jpeg', cacheControl: '604800', upsert: false })); }
    catch (e) {
      if (/fetch|network|load failed/i.test(e.message)) throw e;
      if (/bucket not found/i.test(e.message)) throw new Error('Pictures are not set up on this site yet.');
      throw new Error('The picture was not saved. The project may have reached its limit of 100 pictures, or you may no longer be on this team.');
    }
    if (P !== p) throw new Error('You left the project before the picture was saved.');
    keep(p, id, blob); return id;
  }
  // Removing a picture from a card leaves the file for a while, so undo works. Files no card uses are
  // cleared when the project is opened, but only after a full day without changes to any card.
  async function sweep(p) {
    const day = Date.now() - 864e5, cards = [...p.rows.values()].filter(r => !MAPS.includes(r.kind));
    if (cards.some(r => !(Date.parse(r.updated_at) < day))) return;
    const used = new Set(cards.filter(r => !r.deleted && r.data.pic).map(r => at(p, r.data.pic)));
    const old = (await ok(files().list(p.pid, { limit: 1000 }))).filter(f => Date.parse(f.created_at) < day).map(f => p.pid + '/' + f.name).filter(n => !used.has(n));
    if (old.length && P === p && !busy(p) && !p.stale) await ok(files().remove(old));
  }

  // If live updates drop out, check for changes every 20 seconds instead.
  setInterval(() => { if (P && !P.live && !document.hidden) refetch().catch(() => {}); }, 20000);
  document.addEventListener('visibilitychange', () => { if (P && !document.hidden) refetch().catch(() => {}); });
  addEventListener('online', () => { fails = 0; run(); });
  addEventListener('beforeunload', e => { if (jobs.length) e.preventDefault(); });

  /* ---------- Saving ---------- */
  // ops: { t: 'entry', kind, id, before, after } | { t: 'meta', id, after } | { t: 'vote', id, after }
  function push(ops) {
    const p = P, meta = {};
    for (const op of ops) {
      if (op.t === 'meta') { p.meta[op.id] = meta[op.id] = op.after; continue; }
      if (op.t === 'vote') {
        const active = !!op.after, uid = S.user.id;
        p.votes.set(key(op.id, uid), { entry_id: op.id, user_id: uid, active });
        jobs.push({ p, key: key('vote', op.id), go: () => ok(sb.from('studio_votes').upsert({ project_id: p.pid, entry_id: op.id, user_id: uid, active }, { onConflict: 'project_id,entry_id,user_id' })) });
        continue;
      }
      const k = key(op.kind, op.id), at = { project_id: p.pid, kind: op.kind, id: op.id };
      let row = p.rows.get(k);
      if (!row) p.rows.set(k, row = { ...at, rev: 0, created_by: S.user.id, created_at: new Date().toISOString() });
      if (op.after) row.data = op.after;
      row.deleted = !op.after;
      jobs.push({ p, key: k, go: async () => {
        const r = !op.after ? await ok(sb.from('studio_entries').update({ deleted: true }).match(at).select())
          : !row.rev || !op.before ? await ok(sb.from('studio_entries').upsert({ ...at, data: op.after, deleted: false }, { onConflict: 'project_id,kind,id' }).select())
          : await ok(sb.from('studio_entries').update({ data: op.after }).match(at).eq('rev', row.rev).select());
        if (r.length) { row.rev = Number(r[0].rev); row.created_by = r[0].created_by; row.created_at = r[0].created_at; row.updated_by = r[0].updated_by; }
        else { p.stale = true; if (op.after) clashes.set(k, { kind: op.kind, id: op.id, data: op.after }); }
      } });
    }
    if (Object.keys(meta).length) jobs.push({ p, key: 'meta', go: () => ok(sb.from('studio_projects').update(meta).eq('id', p.pid)) });
    if (jobs.length) { if (S.status !== 'offline') setStatus('saving'); run(); }
  }
  async function run() {
    if (running) return;
    running = true; clearTimeout(timer);
    while (jobs.length) {
      const j = jobs[0];
      try { await j.go(); if (jobs[0] === j) jobs.shift(); if (fails) { fails = 0; setStatus('saving'); } }
      catch (e) {
        if (jobs[0] !== j) continue;                                  // signed out meanwhile
        if (!e.status || e.status >= 500 || e.status === 429 || e.status === 401) {   // connection trouble: keep it and retry
          fails++; setStatus('offline'); timer = setTimeout(run, Math.min(30000, 1000 * 2 ** fails)); break;
        }
        jobs.shift(); j.p.stale = true; ui.error('That change could not be saved. ' + friendly(e));
      }
    }
    running = false;
    if (!jobs.length) { setStatus('saved'); if (P?.stale) refetch().catch(() => {}); }
  }

  /* ---------- Accounts ---------- */
  const here = () => location.origin + location.pathname;
  function friendly(e) {
    const m = e?.message || '';
    if (/invalid login/i.test(m)) return 'That email and password don’t match an account.';
    if (/already registered/i.test(m)) return 'There is already an account with that email. Sign in instead.';
    if (/not confirmed/i.test(m)) return 'Open the confirmation link in your email first, then sign in.';
    if (/not authorized|sending .*email/i.test(m)) return 'This site can’t send email yet. Ask your instructor for help.';
    if (/rate limit|too many/i.test(m) || e?.status === 429) return 'Too many tries. Wait a few minutes and try again.';
    if (/fetch|network|load failed/i.test(m)) return 'Can’t reach the server. Check your connection and try again.';
    if (/schema cache|relation .*studio_/i.test(m)) return 'Online projects are not set up on this site yet.';
    if (/check constraint/i.test(m)) return 'It is too long.';
    if (/row-level security|permission denied/i.test(m)) return 'You no longer have access to this team.';
    if (/only a team owner/i.test(m)) return 'Only the team leader can do that.';
    if (/should be different|same.*password/i.test(m)) return 'Choose a password you are not using now.';
    return m || 'Something went wrong. Try again.';
  }
  const auth = async q => { const { data, error } = await q; if (error) throw error; return data; };
  // Asks for the password again, so nobody can take over an account left open on a shared computer.
  async function prove(password) {
    const { data } = await sb.auth.getUser(), email = data?.user?.email || S.user.email;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw /invalid login/i.test(error.message) ? new Error('Your current password is not right.') : error;
  }
  function setUser(u) {
    if ((u?.id || null) === (S.user?.id || null)) { if (u) S.user = u; return; }   // the email may have changed
    if (S.user) { close(); jobs = []; clashes.clear(); clearTimeout(timer); fails = 0; setStatus('saved'); S.teams = []; S.space = null; S.role = NOROLE; S.waiting = 0; S.classes = []; S.every = []; S.names = new Map(); S.name = ''; S.me = {}; }
    S.user = u || null;
    if (!u) return ui.session();
    loadTeams().catch(e => ui.error(friendly(e))).then(() => S.user?.id === u.id && ui.session());
  }
  // Supabase warns against calling it back from inside this callback, hence the timeout.
  sb.auth.onAuthStateChange((ev, s) => setTimeout(() => { setUser(s?.user); if (ev === 'PASSWORD_RECOVERY') ui.recovery(); }, 0));

  // The developer's deletions. If the project on screen is gone afterwards, it is closed.
  async function manage(fn, args) {
    await ok(sb.rpc(fn, args)); await loadTeams();
    if (P && !S.every.some(t => t.projects.some(p => p.id === P.pid && !p.deleted))) { close(); ui.gone(); }
  }
  // Pictures of projects deleted for good. Files have to go through the storage service, 100 at a time.
  async function clearPics() {
    for (let n = 0; ;) {
      const names = await ok(sb.rpc('site_left_behind', {}));
      if (!names.length) return n;
      const done = await ok(files().remove(names));
      if (!done?.length) throw new Error('Some pictures could not be deleted. Try again from Storage, on this page.');
      n += done.length;
    }
  }

  return {
    S, project, open, close, push, refetch, loadTeams, friendly, team, classData, pic, addPic,
    async picBlob(id) { const x = pic(id); return x.blob || await x.ready || null; },
    // Comments are saved straight away rather than queued, so a problem shows beside what you typed.
    async comment(kind, target, body) {
      const p = P, [c] = await ok(sb.from('studio_comments').insert({ id: crypto.randomUUID(), project_id: p.pid, kind, target, body }).select());
      onComment(p, c);
    },
    async markDone(kind, target, done) { const p = P; for (const c of await ok(sb.from('studio_comments').update({ done }).match({ project_id: p.pid, kind, target }).select())) onComment(p, c); },
    async dropComment(id) { const p = P; for (const c of await ok(sb.from('studio_comments').update({ deleted: true }).eq('id', id).select())) onComment(p, c); },
    async createClass(name) { const id = await ok(sb.rpc('create_class', { class_name: name })); await loadTeams(); return id; },
    async joinClass(t, code) { await ok(sb.rpc('join_class', { team: t, code })); await loadTeams(); },
    async leaveClass(t) { await ok(sb.rpc('leave_class', { team: t })); if (P?.tid === t && !team(t)?.mine) close(); await loadTeams(); },
    async resetClassCode(id) { await ok(sb.rpc('reset_class_code', { class: id })); await loadTeams(); },
    async deleteClass(id) { await ok(sb.rpc('delete_class', { class: id })); if (P && team(P.tid)?.classId === id && !team(P.tid).mine) close(); await loadTeams(); },
    async askInstructor() { await ok(sb.rpc('ask_instructor', {})); await loadTeams(); },
    async setInstructor(target, allowed) { await ok(sb.rpc('set_instructor', { target, allowed })); await loadTeams(); },
    overview: () => ok(sb.rpc('site_overview', {})),
    storage: () => ok(sb.rpc('site_storage', {})),
    usage: () => ok(sb.rpc('site_usage', { zone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' })),
    projectsOf: holder => ok(sb.rpc('site_projects', { holder })),
    hideProject: (project, hide) => manage('site_hide_project', { project, hide }),
    deleteProject: project => manage('site_delete_project', { project }),
    hideTeam: (team, hide) => manage('site_hide_team', { team, hide }),
    deleteTeam: team => manage('site_delete_team', { team }),
    deleteAccount: (target, address) => manage('site_delete_account', { target, address }),
    clearPics,
    async makeLeader(t, member) { await ok(sb.rpc('make_leader', { team: t, member })); await loadTeams(); },
    async changePassword(now, next) {
      await prove(now); await auth(sb.auth.updateUser({ password: next }));
    },
    // Supabase emails a link first, and the old address keeps working until it is opened. True if the change was immediate.
    async changeEmail(now, email) {
      await prove(now); const { user } = await auth(sb.auth.updateUser({ email }, { emailRedirectTo: here() }));
      return user?.email?.toLowerCase() === email.toLowerCase();
    },
    pending: () => jobs.length,
    signUp: async (name, email, password) => !!(await auth(sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: here() } }))).session,
    signIn: (email, password) => auth(sb.auth.signInWithPassword({ email, password })),
    forgot: email => auth(sb.auth.resetPasswordForEmail(email, { redirectTo: here() })),
    setPassword: password => auth(sb.auth.updateUser({ password })),
    async signOut() {
      if (jobs.length) throw new Error('Your last change is still being saved. Try again in a moment.');
      await auth(sb.auth.signOut({ scope: 'local' })); setUser(null);
    },
    async saveDetails(d) { await ok(sb.from('profiles').update(d).eq('id', S.user.id)); await loadTeams(); },
    async mySpace() { if (S.space) return S.space.id; const id = await ok(sb.rpc('my_space', {})); await loadTeams(); return id; },
    async createTeam(name) { const id = await ok(sb.rpc('create_team', { team_name: name })); await loadTeams(); return id; },
    async joinTeam(code) { const id = await ok(sb.rpc('join_team', { code })); await loadTeams(); return id; },
    async removeMember(t, member) { await ok(sb.rpc('remove_member', { team: t, member })); if (member === S.user.id && P?.tid === t) close(); await loadTeams(); },
    async resetCode(t) { await ok(sb.rpc('reset_join_code', { team: t })); await loadTeams(); },
    async setDeleted(pid, deleted) { await ok(sb.from('studio_projects').update({ deleted }).eq('id', pid)); if (deleted && P?.pid === pid) close(); await loadTeams(); },
    // Creates a shared project. make(put) returns its cards, [{ kind, id, data }], and can store pictures with put(blob).
    async create(tid, meta, make) {
      const pid = crypto.randomUUID();
      await ok(sb.from('studio_projects').insert({ ...meta, id: pid, team_id: tid }));
      try {
        const entries = make ? await make(async blob => { const id = crypto.randomUUID(); await ok(files().upload(`${pid}/${id}.jpg`, blob, { contentType: 'image/jpeg', cacheControl: '604800', upsert: false })); return id; }) : [];
        for (let i = 0; i < entries.length; i += 200) await ok(sb.from('studio_entries').insert(entries.slice(i, i + 200).map(x => ({ project_id: pid, kind: x.kind, id: x.id, data: x.data }))));
      } catch (e) { await sb.from('studio_projects').update({ deleted: true }).eq('id', pid); throw e; }   // no half-copied projects
      await loadTeams();
      return pid;
    }
  };
};
