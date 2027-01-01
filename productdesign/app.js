/* Product Design Studio. Text and tools live in content.js; this file draws and saves them. */
{
const { T, PH, DFM, ALWAYS, HAND, TOOLS, DEMOS, CHALLENGES, CITE, REFS, NOTE, AIASK, PROMPTS, sample } = window.ID_CONTENT;
const $ = i => document.getElementById(i), PN = PH.map(h => h.t);
const e = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
const day = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d) };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const find = (l, id) => l.find(x => x.id === id);
const LISTS = Object.keys(T).filter(k => T[k].f);
const BOXES = [...T.brief.form, ...T.aeiou.form, ...T.brand.old];   // AEIOU and early brand answers are saved with the brief

/* Shared helpers, also passed to the functions in content.js */
const u = {
  find, nice: s => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '' },
  links: (l, ids) => (ids || []).map(i => find(l, i)).filter(Boolean),
  concepts: p => p.ideas.filter(x => x.stage === 'Concept'),
  latest: (p, id) => p.tests.map((t, i) => [t, i]).filter(a => a[0].req === id).sort((a, b) => b[0].date.localeCompare(a[0].date) || b[1] - a[1])[0]?.[0],
  opts: r => [...new Set(r.opts.split('\n').map(s => s.trim()).filter(Boolean))],
  mix: (p, m) => p.morph.map(r => { const v = p.combo[m + '|' + r.id]; return [r, u.opts(r).includes(v) ? v : ''] }),
  groups: p => [...DFM.filter(g => p.parts.some(x => x.process === g[1])), ...ALWAYS],
  ticked: (p, g) => g[2].filter((_, i) => p.ticks[g[0] + '-' + i]).length };
// Share of the highest possible total, so projects with different criteria can be compared.
const score = (p, c) => { const mx = p.crit.reduce((s, r) => s + 5 * r.weight, 0); return mx ? Math.round(p.crit.reduce((s, r) => s + (p.scores[r.id + '|' + c.id] || 0) * r.weight, 0) / mx * 100) : 0 };
const scored = (p, c) => p.crit.every(r => p.scores[r.id + '|' + c.id]);

/* ---------- Drawings. The worked examples, in five drawing styles, and one drawing for each phase. ----------
   b, s and h are the body, the second part and the tube. x moves h, s and b apart in the exploded view and joins them with a dashed line.
   r holds the colors of the render: light, middle and dark body, the second part, then the tube's edge and middle. */
const CAN = {
  A: { b: 'M72 62H128L137 126H63Z', s: 'M67 102C40 98 38 62 18 46L25 38C45 54 50 82 70 84Z', h: 'M127 66C170 52 178 108 135 112' },
  B: { b: 'M58 126C48 92 68 80 98 80H122C142 80 150 100 142 126Z', s: 'M59 112C34 104 32 66 12 50L19 42C42 58 46 88 66 90Z', h: 'M68 88C54 -4 146 -4 134 86' },
  C: { b: 'M72 34H112Q122 34 122 44V126H62V44Q62 34 72 34Z', s: 'M63 114C40 108 40 62 26 34L34 30C50 58 50 92 63 96Z', h: 'M80 52H104' },
  D: { b: 'M74 126C62 96 84 82 86 50H108C110 82 132 96 120 126Z', s: 'M88 58C70 40 48 34 22 42L21 34C52 24 82 28 98 50Z', h: '' },
  E: { b: 'M88 56H112V120H88Z', s: 'M78 28H122L112 56H88Z', h: 'M72 122H128' },
  F: { b: 'M70 90H130V116Q130 126 120 126H80Q70 126 70 116Z', s: 'M80 58H120Q128 58 128 66V90H72V66Q72 58 80 58Z', h: 'M84 60C66 4 134 4 116 60', x: [-6, 6, 24, 'M84 46V62M116 46V62M84 92V112M116 92V112'], r: ['#5b7c9b', '#2f4a63', '#1b2c3d', '#ffe9b0', '#a85a12', '#ee9238'], hi: 'M78 97V114' },
  G: { b: 'M52 104H148Q156 104 156 112V118Q156 126 148 126H52Q44 126 44 118V112Q44 104 52 104Z', s: 'M58 104C62 72 138 72 142 104Z', h: '' },
  H: { b: 'M84 90H116V126H84Z', s: 'M88 90V40Q88 26 100 26Q112 26 112 40V90Z', h: '' },
  J: { b: 'M50 42Q50 26 66 24H134Q150 26 150 42Q150 56 134 57H66Q50 56 50 42Z', s: 'M68 106H132V118H68Z', h: 'M60 50C54 86 58 108 74 112M140 50C146 86 142 108 126 112', x: [10, 27, -9, 'M62 50V62M138 50V62M84 121V133M116 121V133'], r: ['#5fa58d', '#2c6b57', '#173c30', '#d5d9dc', '#6d7478', '#bcc2c6'], hi: 'M64 34Q80 30 112 31' },
  K: { b: 'M22 80Q22 62 42 60H108Q122 64 122 80Q122 96 108 100H42Q22 98 22 80Z', s: 'M122 73H172Q182 80 172 87H122Z', h: '' },
  L: { b: 'M52 96C52 62 148 62 148 96Q148 104 140 104H60Q52 104 52 96Z', s: 'M76 104H124V115H76Z', h: 'M74 76C74 32 126 32 126 76' },
  M: { b: 'M89 68H111V118Q111 128 100 128Q89 128 89 118Z', s: 'M64 26H136V37H64Z', h: 'M69 36C70 58 88 60 97 72M131 36C130 58 112 60 103 72' } };
let sid = 0;
function canArt(v, st, bg) {
  const c = CAN[v] || CAN.B, can = 'ABCD'.includes(v), id = 'g' + (++sid), ink = bg ? 'var(--fink)' : '#1b1a17', pap = bg || '#fffdf4';
  const tube = (w, a, b) => c.h ? `<path d="${c.h}" fill="none" stroke="${a}" stroke-width="${w}" stroke-linecap="round"/><path d="${c.h}" fill="none" stroke="${b}" stroke-width="${w - 3.4}" stroke-linecap="round"/>` : '';
  if (st === 'thumb') return `<g fill="none" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"><path d="${c.h}" stroke-width="3.4"/><path d="${c.b}" fill="${pap}"/><path d="${c.s}" fill="${pap}"/>${v === 'C' ? `<path d="${c.h}" stroke-width="7"/>` : v === 'D' ? '<path d="M88 74q9 6 18 0"/>' : ''}</g>`;
  if (st === 'foam' || st === 'render') { const f = st === 'foam', k = c.r || ['#e0604a', '#c8452f', '#96281a', '#b83c28', '#7d2418', '#a8382a'], a = f ? '#9fd0ee' : k[0], b = f ? '#5f9fca' : k[2];
    return `<defs><linearGradient id="${id}" x1="0" x2="1" y1="0" y2=".35"><stop stop-color="${a}"/><stop offset="${f ? '.62' : '.4'}" stop-color="${f ? '#8cc4e8' : k[1]}"/>${f ? '<stop offset=".62" stop-color="#74b1da"/>' : ''}<stop offset="1" stop-color="${b}"/></linearGradient></defs><ellipse cx="108" cy="128" rx="${f ? 56 : 66}" ry="5" fill="#0003"/>${f ? tube(5, '#5b5a55', '#a9a79e') : tube(8.5, k[4], k[5])}<path d="${c.s}" fill="${f ? '#7db9e0' : k[3]}"/><path d="${c.b}" fill="url(#${id})"/>${!can ? f || !c.hi ? '' : `<path d="${c.hi}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".45"/>` : f ? `<path d="M84 126C78 104 86 90 98 81" fill="none" stroke="#5f9fca" stroke-width="1.6"/>` : `<path d="M69 116C64 98 76 88 96 86" fill="none" stroke="#f3a898" stroke-width="3" stroke-linecap="round" opacity=".8"/>`}` }
  if (st === 'blow' && c.x) return `<g transform="translate(17 9) scale(.83)"><g fill="${pap}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"><g transform="translate(0 ${c.x[0]})">${tube(9, ink, pap)}</g><path transform="translate(0 ${c.x[1]})" d="${c.s}"/><path transform="translate(0 ${c.x[2]})" d="${c.b}"/></g><path d="${c.x[3]}" stroke="#c8321c" stroke-width="1.7" stroke-dasharray="4 4" fill="none"/></g>`;
  if (st === 'blow') return `<g fill="${pap}" stroke="${ink}" stroke-width="2" stroke-linejoin="round"><g transform="translate(6 1) scale(.92 .74)">${tube(9, ink, pap)}</g><path transform="translate(-8 -2)" d="${c.s}"/><path transform="translate(6 6)" d="${c.b}"/></g><g stroke="#c8321c" stroke-width="1.4" stroke-dasharray="4 4" fill="none"><path d="M71 68V94M130 66V90M60 98L70 104"/></g><g fill="#c8321c"><circle cx="71" cy="80" r="2.2"/><circle cx="130" cy="78" r="2.2"/></g>`;
  return `<g stroke="#4d92c4" stroke-width="1" opacity=".75"><path d="M4 126H196M100 6V138M40 80H164" stroke-dasharray="6 4"/></g>${tube(9, ink, pap)}<g fill="${pap}" stroke="${ink}" stroke-width="2.3" stroke-linejoin="round"><path d="${c.s}"/><path d="${c.b}"/></g><g fill="none" stroke="${ink}" stroke-width="1" opacity=".55" transform="rotate(-1.2 100 90) translate(1 -1)"><path d="${c.b}"/><path d="${c.s}"/></g>${can ? `<g stroke="${ink}" stroke-width="1.1" opacity=".6"><path d="M118 122l14-24M112 122l16-28M124 122l10-17"/></g>` : ''}`;
}
const svg = (inner, label, cls = '') => `<svg class="${cls}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 140" width="600" height="420" ${label ? `role="img" aria-label="${e(label)}"` : 'aria-hidden="true"'}>${inner}</svg>`;
function stage(i, cls) {
  const I = 'var(--fink)', R = '#c8321c', F = 'var(--field)', c = CAN.B, s = (d, w = 2.2, x = '') => `<path d="${d}" fill="none" stroke="${I}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  return svg([
    () => s('M46 20H154V138H46Z') + s('M60 40H112M60 56H140M60 70H132M60 84H138') + `<path d="M58 104H108" stroke="${R}" stroke-width="4" stroke-linecap="round"/>` + s('M60 120H96'),
    () => canArt('A', 'thumb', F) + `<g stroke="${R}" stroke-width="2" fill="none"><path d="M150 62V126M145 62h10M145 126h10M63 134H137M63 130v8M137 130v8"/></g>` + s('M160 34a13 13 0 1 0 .1 0M170 56l12 14', 3),
    () => `<path d="${c.b}${c.s}" fill="none" stroke="${I}" stroke-width="2" stroke-dasharray="6 5"/><path d="${c.h}" fill="none" stroke="${I}" stroke-width="2" stroke-dasharray="6 5"/><g fill="${R}"><circle cx="100" cy="18" r="6"/><circle cx="16" cy="46" r="6"/><circle cx="100" cy="106" r="6"/></g>` + s('M108 18H176M106 106H176M22 42L34 26H56', 1.4),
    () => ['A', 'B', 'C', 'D'].map((v, n) => `<g transform="translate(${n % 2 * 100 + 4} ${(n > 1) * 66 + 6}) scale(.46)">${canArt(v, 'thumb', F)}</g>`).join('') + `<ellipse cx="149" cy="36" rx="46" ry="32" fill="none" stroke="${R}" stroke-width="3" transform="rotate(-6 149 36)"/>`,
    () => canArt('B', 'foam', F),
    () => canArt('B', 'blow', F),
    () => canArt('B', 'render', F)
  ][i](), '', cls);
}

/* ---------- Pictures. Kept in IndexedDB as small JPEGs; projects hold only their ids. ---------- */
const PIC = new Map(), DATA = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
let idb = null;
const store = (mode, fn) => new Promise((ok, no) => { if (!idb) return ok(); const t = idb.transaction('pics', mode), r = fn(t.objectStore('pics')); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error) });
async function openPics() {
  try { idb = await new Promise((ok, no) => { const r = indexedDB.open('industrial-design-studio', 1); r.onupgradeneeded = () => r.result.createObjectStore('pics', { keyPath: 'id' }); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => no(r.error) }); await loadPics() } catch { idb = null } }
async function loadPics() { for (const x of await store('readonly', s => s.getAll()) || []) if (DATA.test(x.data)) PIC.set(x.id, x.data) }
async function keepPic(data, id = 'pic' + uid()) { PIC.set(id, data); try { await store('readwrite', s => s.put({ id, data, at: Date.now() })) } catch { toast('This browser is out of space for pictures. Download a backup now.') } if (!idb) $('warn').hidden = false; return id }
const used = o => new Set(o.projects.flatMap(p => LISTS.flatMap(k => p[k].map(x => x.pic))).filter(Boolean));
// Removes pictures nothing uses. Waits a day, so another tab's unsaved work is safe.
async function tidyPics() { try { const keep = used(db); for (const x of await store('readonly', s => s.getAll()) || []) if (!keep.has(x.id) && Date.now() - x.at > 864e5) await store('readwrite', s => s.delete(x.id)) } catch { } }
const loadImg = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file could not be read as a picture. Try a JPEG or PNG.')); i.src = src });
async function toJpeg(src, max = 1200) { const i = await loadImg(src), k = Math.min(1, max / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height); return { data: c.toDataURL('image/jpeg', .82), w: c.width, h: c.height } }
async function shrink(file, max) { const url = URL.createObjectURL(file); try { return (await toJpeg(url, max)).data } finally { URL.revokeObjectURL(url) } }
// Pictures in online projects are stored as JPEGs of at most 200 KB. Redrawing them also drops the location a phone saves in a photo.
async function fit(src) { const i = await loadImg(src), c = document.createElement('canvas'), big = Math.max(i.naturalWidth, i.naturalHeight); let side = Math.min(1200, big);
  for (let n = 0; n < 8; n++, side *= .8) { const k = side / big, g = c.getContext('2d'); c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0, c.width, c.height);
    for (const q of [.85, .7, .55]) { const b = await new Promise(r => c.toBlob(r, 'image/jpeg', q)); if (!b) throw new Error('This browser could not prepare the picture.'); if (b.size <= 204800) return b } }
  throw new Error('That picture is too detailed to store. Try a smaller one.') }
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
// The picture as a data URL, from this browser or from the open online project. Empty if it cannot be had.
async function picData(id) { if (!TP) return PIC.get(id) || ''; const b = UUID.test(id) && await C.picBlob(id); return b ? new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b) }) : '' }
/* Made-up sample images for the brands in the demonstration projects: a mood and four colors. They are not the brands' own pictures, and leave out logos on purpose. */
const face = (x, y, c, k = '#1b1a17') => `<circle cx="${x}" cy="${y}" r="22" fill="${c}"/><path d="M${x - 8} ${y - 5}v3M${x + 8} ${y - 5}v3M${x - 9} ${y + 6}q9 8 18 0" fill="none" stroke="${k}" stroke-width="2.6" stroke-linecap="round"/>`;
const BART = {
  headspace: [['#f6c48a', '#ef9a5b', '#8ea3d2', '#2f3a66'], '<path fill="#fbe6c8" d="M0 0h200v124H0z"/><path d="M0 74C40 44 84 52 112 76S176 92 200 66V124H0Z" fill="#f6c48a"/><path d="M0 98C50 74 92 84 130 100S184 104 200 94V124H0Z" fill="#ef9a5b"/><g fill="#8ea3d2"><rect x="28" y="28" width="62" height="18" rx="9"/><rect x="44" y="17" width="32" height="24" rx="12"/><rect x="122" y="40" width="48" height="14" rx="7"/></g><g fill="#2f3a66"><ellipse cx="150" cy="106" rx="19" ry="7"/><ellipse cx="149" cy="94" rx="13" ry="6"/><ellipse cx="150" cy="84" rx="8" ry="5"/></g>'],
  volvo: [['#14304f', '#4d7ea8', '#dfe8ef', '#f2c14e'], '<path fill="#14304f" d="M0 0h200v124H0z"/><g fill="none" stroke-linecap="round" stroke-width="7"><path d="M34 106a66 66 0 0 1 132 0" stroke="#2c5479"/><path d="M50 106a50 50 0 0 1 100 0" stroke="#4d7ea8"/><path d="M66 106a34 34 0 0 1 68 0" stroke="#dfe8ef"/></g><path d="M86 106V90l14-12 14 12v16Z" fill="#f2c14e"/><path d="M24 109H176" stroke="#dfe8ef" stroke-width="3" stroke-linecap="round"/>'],
  mailchimp: [['#f3cf5b', '#1f4b4d', '#fffaf0', '#e58a6b'], '<path fill="#f3cf5b" d="M0 0h200v124H0z"/><path d="M34 16H116Q126 16 126 26V46Q126 56 116 56H52L38 68V56H34Q24 56 24 46V26Q24 16 34 16Z" fill="#fffaf0"/><path d="M92 66H168Q178 66 178 76V94Q178 104 168 104H164V116L150 104H92Q82 104 82 94V76Q82 66 92 66Z" fill="#1f4b4d"/><text x="38" y="41" font-family="Georgia,serif" font-weight="400" font-size="15" fill="#1f4b4d">Hi there.</text><text x="95" y="90" font-family="Georgia,serif" font-weight="400" font-size="13" fill="#fffaf0">We can help.</text><circle cx="52" cy="98" r="11" fill="#e58a6b"/>'],
  nike: [['#16161a', '#f4f4f2', '#e4572e', '#8d8d94'], '<path fill="#16161a" d="M0 0h200v124H0z"/><g fill="none" stroke="#e4572e" stroke-width="13"><path d="M0 112H130A42 42 0 0 0 130 28H0"/></g><g fill="none" stroke="#8d8d94" stroke-width="2"><path d="M0 102H130A32 32 0 0 0 130 38H0M0 122H130A52 52 0 0 0 130 18H0"/></g><text x="16" y="79" font-family="Arial,sans-serif" font-weight="900" font-size="24" fill="#f4f4f2">YOU CAN.</text>'],
  nintendo: [['#f26b5e', '#5aa9e0', '#ffd25e', '#6cbf84'], '<path fill="#f26b5e" d="M0 0h100v62H0z"/><path fill="#5aa9e0" d="M100 0h100v62H100z"/><path fill="#ffd25e" d="M0 62h100v62H0z"/><path fill="#6cbf84" d="M100 62h100v62H100z"/>' + face(50, 31, '#ffe3c9') + face(150, 31, '#8a5a3c', '#fff') + face(50, 93, '#c98d62') + face(150, 93, '#f6d2b0') + '<path d="M36 17q14-16 28 0" fill="none" stroke="#d9d9d9" stroke-width="6" stroke-linecap="round"/><path d="M132 20q18-18 36 0" fill="none" stroke="#2b1c14" stroke-width="8" stroke-linecap="round"/>'],
  dyson: [['#e9eaec', '#9aa0a8', '#3a3f47', '#8a4fc4'], '<path fill="#e9eaec" d="M0 0h200v124H0z"/><g fill="none" stroke="#9aa0a8" stroke-width="2.4" stroke-linejoin="round">' + [3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 18].map((n, i) => `<path d="M${Array.from({ length: n }, (_, j) => { const a = j / n * 2 * Math.PI - 1.5, r = 15 - (j % 2) * (10 - i) * .7; return (35 + i % 4 * 43 + r * Math.cos(a)).toFixed(1) + ' ' + (24 + (i >> 2) * 38 + r * Math.sin(a)).toFixed(1) }).join('L')}Z"/>`).join('') + '</g><circle cx="164" cy="100" r="16" fill="#8a4fc4"/><path d="M157 100l5 5 9-10" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'],
  penguin: [['#e8833a', '#3f7f6b', '#3d6fa3', '#f5ecd9'], '<path fill="#f5ecd9" d="M0 0h200v124H0z"/>' + [['#e8833a', 78], ['#3f7f6b', 70], ['#e8833a', 84], ['#3d6fa3', 74], ['#b9485a', 80], ['#3f7f6b', 86], ['#e8833a', 72]].map(([c, h], i) => `<rect x="${24 + i * 20}" y="${108 - h}" width="18" height="${h}" rx="1.5" fill="${c}"/><rect x="${24 + i * 20}" y="${108 - h + 16}" width="18" height="${h - 44}" fill="#fffaf0"/>`).join('') + '<rect x="12" y="108" width="176" height="6" fill="#6b4a33"/><path d="M166 108l16-70 6 2-12 68Z" fill="#3d6fa3"/>'],
  vespa: [['#a9d8d0', '#f7e7c6', '#e0674c', '#4b8f9a'], '<path fill="#f7e7c6" d="M0 0h200v124H0z"/><circle cx="148" cy="46" r="17" fill="#f2b04c"/><path d="M0 62H200V90H0Z" fill="#4b8f9a"/><path d="M0 90H200V124H0Z" fill="#a9d8d0"/><path d="M10 124C60 112 120 112 112 102S124 92 138 90H145C136 94 126 96 130 102C140 112 90 114 52 124Z" fill="#fffaf0"/><g>' + [0, 1, 2, 3, 4, 5].map(i => `<path d="M${10 + i * 15} 10h15v20a7.500 7.500 0 0 1-15 0Z" fill="${i % 2 ? '#fffaf0' : '#e0674c'}"/>`).join('') + '</g><path d="M176 90V62M176 62q-14-8-20 2M176 62q14-8 20 2M176 62q-6-14-16-12M176 62q6-14 16-12" fill="none" stroke="#2f6a5c" stroke-width="3.400" stroke-linecap="round"/>'],
  patagonia: [['#3f6b5c', '#c9743f', '#e6d3ad', '#35495e'], '<path fill="#35495e" d="M0 0h200v124H0z"/><path d="M0 0H92L78 66H0Z" fill="#3f6b5c"/><path d="M104 54L200 42V124H92Z" fill="#c9743f"/><rect x="62" y="34" width="66" height="54" rx="4" fill="#e6d3ad" transform="rotate(-5 95 61)"/><rect x="67" y="39" width="56" height="44" rx="2" fill="none" stroke="#35495e" stroke-width="2" stroke-dasharray="6 4" transform="rotate(-5 95 61)"/><path d="M82 74C80 54 94 46 110 48C110 66 98 76 82 74ZM82 74L102 55" fill="none" stroke="#3f6b5c" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/><path d="M8 110H82M150 20h40" stroke="#e6d3ad" stroke-width="2" stroke-dasharray="6 4"/>'] };
const sampleArt = k => { const [c, a] = BART[k]; return a + `<path fill="#fffdf4" d="M0 124h200v16H0z"/><text x="6" y="135" font-family="Arial,sans-serif" font-weight="400" font-size="8" fill="#1b1a17">Made-up sample. Add your own image.</text>${c.map((f, i) => `<rect x="${151 + i * 11}" y="127.500" width="9" height="9" fill="${f}" stroke="#0003" stroke-width=".5"/>`).join('')}` };
const drawn = id => { const m = /^svg:(?:([A-HJ-M]):(line|thumb|foam|render|blow)|brand:([a-z]+))$/.exec(id || ''); return m && (!m[3] || Object.hasOwn(BART, m[3])) ? m : null };
function picture(id, alt) { const m = drawn(id); if (m?.[3]) return svg(sampleArt(m[3]), alt); if (m) return svg('<rect width="200" height="140" fill="#fffdf4"/>' + canArt(m[1], m[2]), alt);
  if (TP) { if (!UUID.test(id)) return ''; const s = C.pic(id); return s.url ? `<img src="${s.url}" alt="${e(alt)}">` : `<span class="wait" data-pic="${id}" data-alt="${e(alt)}">${s.bad ? 'Picture not available' : 'Loading picture…'}</span>` }
  const d = PIC.get(id); return d ? `<img src="${d}" alt="${e(alt)}">` : '' }
const picBtn = (id, alt) => { const x = picture(id, alt); return x && `<button class="pic" data-act="zoom" data-id="${e(id)}" data-t="${e(alt)}" aria-label="Enlarge picture: ${e(alt)}">${x}</button>` };

/* ---------- Data ---------- */
const KEY = 'industrial-design-studio-v1';
let db, tabs = {}, undo = [], stored = true, mixNow = 'A', prompt = 0;
let C = null, TP = null, tundo = [], later = false;   // C: accounts and syncing. TP: the open online project, if any.
const MAPS = ['brief', 'axes', 'scores', 'combo', 'ticks'];   // parts of a project that hold one value per box
function clean(o) {
  const s = v => typeof v === 'string' || typeof v === 'number' ? String(v) : '', a = v => Array.isArray(v) ? v.map(s).filter(Boolean) : [], ob = v => v && typeof v === 'object' ? v : {};
  const p = { id: s(o.id) || uid(), name: s(o.name) || 'Untitled project', team: a(o.team), sample: !!o.sample, given: !!o.given, chosen: s(o.chosen), why: s(o.why), brief: {}, axes: {}, scores: {}, combo: {}, ticks: {} };
  if (!p.team.length) p.team = ['Me'];
  for (const [k] of BOXES) p.brief[k] = s(ob(o.brief)[k]);
  for (const k of ['l', 'r', 'b', 't']) p.axes[k] = s(ob(o.axes)[k]);
  for (const k in ob(o.scores)) if ([1, 2, 3, 4, 5].includes(o.scores[k])) p.scores[k] = o.scores[k];
  for (const k in ob(o.combo)) p.combo[k] = s(o.combo[k]);
  for (const k in ob(o.ticks)) if (o.ticks[k]) p.ticks[k] = 1;
  for (const k of LISTS) p[k] = (Array.isArray(o[k]) ? o[k] : []).filter(x => x && typeof x === 'object').map(x => {
    const r = { id: s(x.id) || uid(), by: s(x.by) };
    for (const [f, , ty, op] of T[k].f) { r[f] = ty === 'refs' ? a(x[f]) : s(x[f]); if (ty === 'select' && !op.includes(r[f]) && !T[k].old?.includes(r[f]) && !T[k].brand?.includes(r[f])) r[f] = op[0]; if (ty === 'phase' && !PN.includes(r[f])) r[f] = PN[0]; if (ty === 'color' && !/^#[0-9a-f]{6}$/i.test(r[f])) r[f] = '#888888' }
    if (k === 'ideas') r.votes = [...new Set(a(x.votes))];
    return r });
  return p }
const isBrand = x => T.look.brand.includes(x?.group);   // cards that belong to Brand emulation, not to the mood board
function adopt(o) { if (!o || !Array.isArray(o.projects) || !o.projects.length) return false; db = { cur: String(o.cur || ''), me: String(o.me || ''), projects: o.projects.map(o => {
  // A demonstration project saved before AEIOU was added gets its AEIOU notes.
  const p = clean(o), c = p.sample && T.aeiou.form.every(([k]) => o.brief?.[k] === undefined) && DEMOS.find(x => x[1] === p.name);
  if (c) { const b = c[4](day).brief; for (const [k] of T.aeiou.form) p.brief[k] = b[k] }
  // One saved before Brand emulation asked for three brands gets all three. The old boxes are emptied only if nobody changed them.
  const was = T.brand.old.map(([k]) => p.brief[k]).join('') + p.look.filter(x => / brand$/.test(x.group)).map(x => x.text).join('');
  const bs = p.look.filter(isBrand), single = bs.length === 1 && bs[0].group === 'Brand' && [415, 356, 362].includes((bs[0].text + bs[0].use).length);
  const m = p.sample && (single || o.brief?.brandname === undefined || [997, 1029, 1081].includes(was.length)) && DEMOS.find(x => x[1] === p.name);
  if (m) { for (const [k] of T.brand.old) p.brief[k] = ''; p.look = [...p.look.filter(x => !isBrand(x)), ...clean(m[4](day)).look.filter(isBrand)] }
  // The sample brands got images later. Cards nobody changed get theirs.
  const im = p.sample && p.look.some(x => x.group === 'Brand' && !x.pic) && DEMOS.find(x => x[1] === p.name);
  if (im) { const w = im[4](day).look; for (const x of p.look) if (x.group === 'Brand' && !x.pic) x.pic = w.find(y => y.group === 'Brand' && ['credit', 'text', 'use'].every(f => y[f] === x[f]))?.pic || '' }
  // Texture replaced Avoid on the mood board. The demonstration note is swapped, and notes people wrote themselves are kept.
  const n = p.sample && p.look.find(x => x.group === 'Avoid' && /^(Fake leaves, garden|Red crosses, warning|Hospital beige, and)/.test(x.text)), d = n && DEMOS.find(x => x[1] === p.name);
  if (d) Object.assign(n, { group: 'Texture', text: d[4](day).look.find(x => x.group === 'Texture').text });
  return p }) }; return true }
const local = () => find(db.projects, db.cur) || db.projects[0], cur = () => TP || local();
// Someone signed in is known by their account name, even in a demonstration project. Anyone else picks a name under Working as.
const me = () => { if (C?.S.user && C.S.name) return C.S.name; const t = cur().team; return t.includes(db.me) ? db.me : t[0] }, myKey = () => TP ? C.S.user.id : me();
const dataOf = (k, x) => Object.fromEntries(T[k].f.map(f => [f[0], x[f[0]]]));
function rebuild() { const r = C?.project(); TP = r ? Object.assign(clean(r.raw), { tid: r.tid, tname: r.tname, personal: r.personal, ro: r.ro, className: r.className, instructor: r.instructor, comments: r.comments }) : null }
// A flat picture of a project, one line per card or box, so we can see exactly what an action changed.
function snap(p) {
  const m = new Map(), id = C?.S.user?.id;
  for (const k of LISTS) for (const x of p[k]) m.set('entry\n' + k + '\n' + x.id, JSON.stringify(dataOf(k, x)));
  for (const k of MAPS) for (const i in p[k]) if (p[k][i] !== '') m.set('entry\n' + k + '\n' + i, JSON.stringify({ v: p[k][i] }));
  for (const x of p.ideas) if (x.votes.includes(id)) m.set('vote\n\n' + x.id, 'true');
  for (const k of ['name', 'chosen', 'why']) m.set('meta\n\n' + k, JSON.stringify(p[k]));
  return m }
const diff = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(k => a.get(k) !== b.get(k)).map(k => ({ k, before: a.get(k), after: b.get(k) }));
function send(d, quiet) { C.push(d.map(x => { const [t, kind, id] = x.k.split('\n'); return { t, kind, id, before: x.before && JSON.parse(x.before), after: x.after && JSON.parse(x.after) } })); rebuild(); if (quiet) $('undo').disabled = false; else draw() }
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); stored = true } catch { stored = false } $('warn').hidden = stored }
function change(fn, quiet) {
  if (TP) { if (TP.ro) return; const a = snap(TP); fn(TP); const d = diff(a, snap(TP)); if (d.length) { tundo.push(d); if (tundo.length > 40) tundo.shift(); send(d, quiet) } else if (!quiet) draw(); return }
  undo.push(JSON.stringify(db)); if (undo.length > 40) undo.shift(); fn(cur()); save(); if (quiet) $('undo').disabled = false; else draw() }

/* ---------- Views ---------- */
const tick = on => `<svg viewBox="0 0 20 20" role="img" aria-label="${on ? 'Done' : 'Not done'}"><rect x="1.5" y="1.5" width="17" height="17" fill="${on ? '#1b1a17' : 'none'}" stroke="#1b1a17" stroke-width="2"/>${on ? '<path d="M5 10.5l3.4 3.4L15 6.5" fill="none" stroke="#fff" stroke-width="2.4"/>' : ''}</svg>`;
const goBtn = (k, txt, cls = '') => `<button id="go-${k}" class="${cls}" data-act="tool" data-k="${k}">${txt}</button>`;
const route = () => { const h = location.hash.slice(1); return PH.some(p => p.id === h) || ['toolbox', 'case-study'].includes(h) || h === 'comments' && talks() ? h : h.startsWith('class/') && C?.S.classes.some(k => k.id === h.slice(6)) ? 'class' : h === 'admin' && C?.S.role.developer ? 'admin' : 'overview' };
const done = (h, p) => h.ck.map(c => !!c[2](p, u));
const table = (t, p, l) => `<div class="scroll"><table><thead><tr>${t.cols.map(c => `<th scope="col">${c[0]}</th>`).join('')}</tr></thead><tbody>${l.map(x => `<tr>${t.row(x, p, u).map(c => `<td>${e(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const sorted = (k, p) => T[k].sort ? [...p[k]].sort(T[k].sort) : p[k];

// Ways to begin a project. p is the open project.
const CANNED = sample(day).name, isDemo = (p, n) => p?.name === n && p.sample;
const mine = n => db.projects.some(x => x.name === n) || C?.S.user && shared(C.S.space, n);
function starters(p) {
  if (p?.ro) return '';
  const card = ([k, n, f, b], btn) => `<div class="card"><small>${f}</small><h3>${n}</h3><p>${b.problem}</p><div class="foot">${btn(k, n)}</div></div>`;
  const demo = (k, n) => { const go = db.projects.some(x => isDemo(x, n)) ? 'Continue' : 'Open'; return isDemo(p, n) && !TP ? 'Open now' : `<button id="dm-${k}" data-act="demo" data-w="${k}" aria-label="${go}: ${n}">${go}</button>` };
  const chal = (k, n) => { const go = !teamsNow().length && mine(n) ? 'Continue' : 'Start'; return p?.name === n && !teamsNow().length ? 'Open now' : !C ? 'Needs an account' : !C.S.user ? `<button id="ch-${k}" data-act="acct" aria-label="Sign in to start: ${n}">Sign in to start</button>` : `<button id="ch-${k}" data-act="chal" data-w="${k}" aria-label="${go}: ${n}">${go}</button>` };
  return `<section id="demos"><div class="wrap"><div class="tool"><div><h2>Demonstration projects</h2><p>Try the app with one of these. Each is worked through all seven phases, with a few steps left for you to finish. No account is needed. Your copy is saved only in this browser.</p></div></div>
  <div class="list">${DEMOS.map(x => card(x, demo)).join('')}</div></div></section>
  <section id="challenges"><div class="wrap"><div class="tool"><div><h2>Design Challenges</h2><p>Take one on alone or with your team. The brief is filled in, and three made-up observations show you how to write your own. The real research is yours to do.${C?.S.user ? '' : ' You need an account to start one, so your work is saved online.'}</p><p><b>Have your own idea, or a brief from your instructor?</b> Start a blank project instead.</p></div><button id="pnew" class="go" data-act="pnew">Start a blank project</button></div>
  <div class="list">${CHALLENGES.map(x => card(x, chal)).join('')}</div></div></section>` }
function home(p) {
  const nx = PH.flatMap(h => h.ck.map(c => [h, c])).find(([, c]) => !c[2](p, u)), start = starters(p);
  return `<div class="hero"><div class="wrap"><h1>${e(p.name)}</h1><p>${e(p.brief.problem) || 'Start with the brief: what is the problem, and who has it?'}</p>
  <div class="row">${p.ro ? (C.S.classes.length ? `<a class="btn next" href="#class/${e(C.team(p.tid)?.classId)}">Back to ${e(p.className || 'the class')}</a>` : '') : nx ? `<button id="next" class="next" data-act="tool" data-k="${nx[1][1]}">Next in ${nx[0].t}: ${e(nx[1][0].charAt(0).toLowerCase() + nx[1][0].slice(1))}</button>` : '<a class="btn next" href="#case-study">Every step is done. Open the case study</a>'}${p.sample ? '<small>This is a worked example. Its people, numbers and quotes are made up. Change anything you like.</small>' : ''}${TP ? cbtn('project', '', 'Comment on the project') + `<small>${p.ro ? `This is ${e(p.tname)}’s work. As the instructor you can read it and comment, but not change it.` : (p.personal ? `Saved in your account. Sign in on any computer to open it.${p.instructor ? '' : ' Only you can see it.'}` : `Shared with ${e(p.tname)}. Everyone on the team can edit it.`) + (p.instructor ? ` ${e(p.instructor)} can read it and comment.` : '')}</small>` : ''}</div>
  <div class="line">${PH.map((h, i) => { const d = done(h, p), k = d.filter(Boolean).length; return `<a class="st" href="#${h.id}">${stage(i)}<span><b>${h.t}</b><em>${h.q}</em><i><span class="dots">${d.map((_, j) => `<u class="${j < k ? 'on' : ''}"></u>`).join('')}</span>${k} of ${d.length} steps done</i></span></a>` }).join('')}</div></div></div>
  ${p.sample ? start : ''}
  <section><div class="wrap"><div class="tool"><div><h2>What you should have after each phase</h2><p>If you cannot put these on the table at a review, you are not ready to move on.</p></div></div><div class="scroll"><table><thead><tr><th scope="col">Phase</th><th scope="col">Bring to the review</th><th scope="col">Common tools</th></tr></thead><tbody>${PH.map(h => `<tr><th scope="row"><a href="#${h.id}">${h.t}</a></th><td>${h.out}</td><td>${TOOLS.filter(t => t[2].includes(h.id)).slice(0, 4).map(t => t[0]).join('; ')}</td></tr>`).join('')}</tbody></table></div></div></section>
  <section><div class="wrap"><div class="tool"><div><h2>Where you changed course</h2><p>The phases are drawn in a row, but real projects loop. Each time you go back, note what you learned.</p></div>${goBtn('loops', p.loops.length ? 'Open the list' : 'Record one')}</div>${p.loops.length ? `<div class="list">${p.loops.map(l => `<div class="card"><h3>${e(T.loops.h(l))}</h3><p>${e(l.learned)}</p>${l.change ? `<p><b>What changed:</b> ${e(l.change)}</p>` : ''}</div>`).join('')}</div>` : '<p class="soft">Nothing recorded yet.</p>'}</div></section>${p.sample ? '' : start}${refs('overview')}` }

const foot = (k, x, extra = '') => `<div class="foot">${extra}<span>${e(x.by)}</span><span class="push">${cbtn(k, x.id)}<button id="ed-${e(x.id)}" class="text" data-act="edit" data-k="${k}" data-id="${e(x.id)}" aria-label="Edit ${T[k].one}">Edit</button></span></div>`;
function note(k, x) { const s = k === 'crits' ? [x.from, 'after ' + x.phase].filter(Boolean).join(', ') : x.credit && 'From: ' + x.credit; return `<div class="note">${picBtn(x.pic, x.text)}<p>${e(x.text)}</p>${s ? `<small>${e(s)}</small>` : ''}${foot(k, x)}</div>` }
function card(k, x, p) {
  const t = T[k], g = t.tag?.(x), on = k === 'ideas' && x.votes.includes(myKey());
  return `<div class="card">${k === 'cmf' && !picture(x.pic, '') ? `<div class="swatch" style="background:${e(x.color)}"></div>` : picBtn(x.pic, t.h(x, p, u))}${g ? `<span class="tag ${g[1] || ''}">${e(k === 'ideas' && p.chosen === x.id ? 'Chosen concept' : g[0])}</span>` : ''}<h3>${e(t.h(x, p, u))}</h3><dl>${t.b(x, p, u).filter(b => b[1]).map(b => `<div><dt>${b[0]}</dt><dd>${e(b[1])}</dd></div>`).join('')}</dl>${foot(k, x, k === 'ideas' ? `<button id="vo-${e(x.id)}" data-act="vote" data-id="${e(x.id)}" aria-pressed="${on}" ${on ? 'style="border-color:var(--red)"' : ''}>${plural(x.votes.length, 'vote')}</button>` : '')}</div>` }
// A finished mood board, uploaded as one picture and shown large.
const wholeBoard = x => `<div class="card whole">${picBtn(x.pic, x.text)}<p>${e(x.text)}</p>${x.credit ? `<small>From: ${e(x.credit)}</small>` : ''}${foot('look', x)}</div>`;
const boardOf = (t, l) => [...t.board, ...(t.old || []).filter(g => l.some(x => x.group === g))];   // a part that was removed shows only if it still holds notes
const head = t => `<div class="tool"><div><h2>${t.t}</h2><p>${t.d}</p></div>`;

const VIEW = {
  brief: (p, t = T.brief) => head(t) + `</div><div class="brief">${t.form.map(([k, l, h]) => `<label for="br-${k}">${l}<small>${h}</small><textarea id="br-${k}" data-set="brief.${k}" maxlength="4000">${e(p.brief[k])}</textarea></label>`).join('')}</div>`,
  aeiou: p => VIEW.brief(p, T.aeiou),
  brand(p) { const t = T.brand, l = p.look.filter(x => x.group === 'Brand'), was = t.old.filter(([k]) => p.brief[k]), notes = p.look.filter(x => / brand$/.test(x.group));
    return head(t) + `<div class="row"><button id="add-brand" class="go" data-act="add" data-k="look" data-g="Brand">Add a brand</button></div></div>`
    + (l.length ? `<div class="list">${l.map(x => `<div class="card">${picBtn(x.pic, x.credit) || `<button class="nopic" data-act="edit" data-k="look" data-id="${e(x.id)}" aria-label="Add an image for ${e(x.credit)}">Add an image</button>`}<h3>${e(x.credit)}</h3><dl>${t.b(x).filter(b => b[1]).map(b => `<div><dt>${b[0]}</dt><dd>${e(b[1])}</dd></div>`).join('')}</dl>${foot('look', x).replace('Edit reference', 'Edit brand')}</div>`).join('')}</div>` : `<div class="empty"><h3>No brands yet</h3><p>Add three, each with an image. Think about what each brand stands for and how it makes people feel, not what it sells.</p></div>`)
    + (was.length || notes.length ? `<div id="oldbrand" style="margin-top:32px;--c:${PH[1].c}"><h3>Earlier notes</h3><p class="soft">Written before this page was simplified. Copy anything you want to keep into a brand.</p>${was.map(([k, q]) => `<p style="margin-top:10px"><b>${q}</b> ${e(p.brief[k])}</p>`).join('')}${notes.map(x => note('look', x)).join('')}</div>` : '') },
  matrix(p) {
    const c = u.concepts(p), t = T.matrix;
    if (c.length < 2 || !p.crit.length) return head(t) + `</div><div class="empty"><h3>You need two concepts and a criterion first</h3><p>You have ${plural(c.length, 'concept')} and ${p.crit.length} criteria. Edit a sketch and set its stage to “Concept” to bring it here.</p>${goBtn('ideas', 'Open the sketch wall', 'go')} ${goBtn('crit', 'Open design criteria')}</div>`;
    return head(t) + `</div><details><summary>How to use this tool</summary><ol><li>Score across one row at a time, comparing the concepts with each other. 1 is poor, 3 is acceptable, 5 is excellent.</li><li>Score alone first, then compare with your team. The disagreements are the useful part.</li><li>If the winner feels wrong, ask which criterion is missing or has the wrong weight. Say so in your reason.</li></ol></details>
    <div class="scroll"><table class="grid"><thead><tr><th scope="col">Criterion</th>${c.map(x => `<th scope="col">${picture(x.pic, '')}${e(x.title)}</th>`).join('')}</tr></thead><tbody>${p.crit.map((r, i) => `<tr><th scope="row">${e(r.name)}<br><small>Weight ${r.weight}</small></th>${c.map((x, j) => `<td><select id="sc-${i}-${j}" data-cell="${e(r.id + '|' + x.id)}" aria-label="${e(x.title + ', ' + r.name)}"><option value="">–</option>${[1, 2, 3, 4, 5].map(n => `<option ${p.scores[r.id + '|' + x.id] === n ? 'selected' : ''}>${n}</option>`).join('')}</select></td>`).join('')}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Weighted score<br><small>Out of 100</small></th>${c.map(x => `<td>${score(p, x)}<div class="meter"><i style="width:${score(p, x)}%"></i></div>${scored(p, x) ? '' : '<small>Not finished</small>'}</td>`).join('')}</tr><tr><th scope="row">Your choice</th>${c.map(x => `<td><button id="co-${e(x.id)}" class="${p.chosen === x.id ? 'go' : ''}" data-act="choose" data-id="${e(x.id)}" aria-pressed="${p.chosen === x.id}">${p.chosen === x.id ? 'Chosen' : 'Choose'}</button></td>`).join('')}</tr></tfoot></table></div>
    <label for="why" style="display:block;max-width:680px;margin-top:20px"><b>Why did you choose it?</b><textarea id="why" data-set="why" maxlength="4000" placeholder="Explain it in a sentence or two, especially if it did not have the highest score.">${e(p.why)}</textarea></label>` },
  morph(p, l) {
    if (!l.length) return ''; const m = u.mix(p, mixNow), got = m.filter(x => x[1]);
    return `<div class="row seg"><b>Building mix</b>${['A', 'B', 'C'].map(x => `<button id="mx-${x}" data-act="mixnow" data-m="${x}" aria-pressed="${x === mixNow}">${x}</button>`).join('')}</div><div class="mix">${m.map(([r, v], i) => `<div><h3>${e(r.func)}</h3><div class="row seg">${u.opts(r).map((o, j) => `<button id="op-${i}-${j}" data-act="mix" data-id="${e(r.id)}" data-o="${e(o)}" aria-pressed="${o === v}">${e(o)}</button>`).join('')}</div><button id="ed-${e(r.id)}" class="text" data-act="edit" data-k="morph" data-id="${e(r.id)}" aria-label="Edit ${e(r.func)}">Edit</button></div>`).join('')}</div>
    <div class="prompt"><p>Mix ${mixNow}: ${got.length ? e(got.map(x => x[1]).join(' + ')) : 'pick one way from each row.'}</p><button id="tosketch" data-act="tosketch" ${got.length ? '' : 'disabled'}>Add it to the sketch wall</button></div>` },
  dfm: p => head(T.dfm) + '</div>' + (p.parts.some(x => DFM.some(g => g[1] === x.process)) ? '' : `<p style="margin-bottom:16px">Add parts and choose how each is made, and the right checklists open here. ${goBtn('parts', 'Open the parts list')}</p>`) + [...u.groups(p), ...DFM.filter(g => !u.groups(p).includes(g))].map(g => ticks(p, g, u.groups(p).includes(g))).join(''),
  hand: p => head(T.hand) + '</div>' + ticks(p, HAND[0], true) };
const ticks = (p, g, on) => `<details ${on ? 'open' : ''}><summary>${g[1]} <small>${on ? `${u.ticked(p, g)} of ${g[2].length} checked` : 'not used in your parts list'}</small></summary><ul class="ticks">${g[2].map((x, i) => `<li><label for="tk-${g[0]}-${i}"><input type="checkbox" id="tk-${g[0]}-${i}" data-tick="${g[0]}-${i}" ${p.ticks[g[0] + '-' + i] ? 'checked' : ''}><span>${x}</span></label></li>`).join('')}</ul></details>`;
function map(p) { const x = p.axes, ax = [['l', 'Left'], ['r', 'Right'], ['b', 'Bottom'], ['t', 'Top']];
  return `<div class="four">${ax.map(([k, l]) => `<label for="ax-${k}">${l} end of the map<input id="ax-${k}" data-set="axes.${k}" maxlength="40" value="${e(x[k])}" placeholder="${{ l: 'For example: Plain', r: 'For example: Playful', b: 'For example: Fixed', t: 'For example: Portable' }[k]}"></label>`).join('')}</div>
  <div class="map">${ax.map(([k]) => x[k] ? `<span class="${k}">${e(x[k])}</span>` : '').join('')}${p.market.filter(m => m.x && m.y).map(m => `<button class="${m.kind === 'Our direction' ? 'us' : ''}" style="left:${8 + (m.x - 1) / 9 * 84}%;top:${88 - (m.y - 1) / 9 * 78}%" data-act="edit" data-k="market" data-id="${e(m.id)}" aria-label="Edit ${e(m.name)}">${e(m.name)}</button>`).join('')}</div>` }

// Example observations for a design challenge. They are only shown, never saved with the project.
function examples(p) { const c = !p.sample && CHALLENGES.find(x => x[1] === p.name);
  return c ? `<div id="examples" style="margin-top:32px"><h3>Example observations</h3><p style="margin:6px 0 16px">These people and quotes are made up, to show you what to record. They are not part of your project, so add your own.</p><div class="list">${c[4].map(x => `<div class="card"><span class="tag">Made-up example</span><h3>${e(x.who)}</h3><dl>${T.people.b(x).map(b => `<div><dt>${b[0]}</dt><dd>${e(b[1])}</dd></div>`).join('')}</dl></div>`).join('')}</div></div>` : '' }
function toolView(k, p, ph) {
  if (['brief', 'aeiou', 'brand', 'matrix', 'dfm', 'hand'].includes(k)) return VIEW[k](p);
  const t = T[k], l = k === 'look' ? p.look.filter(x => !isBrand(x)) : sorted(k, p), add = `<button id="add-${k}" class="go" data-act="add" data-k="${k}">Add ${/^[aeiou]/.test(t.one) ? 'an' : 'a'} ${t.one}</button>`;
  let body, pr = [...p.insights.map(n => n.hmw).filter(Boolean), ...PROMPTS];
  if (t.board) body = l.filter(x => x.group === 'Whole board').map(wholeBoard).join('') + `<div class="board" style="--c:${ph.c}">${boardOf(t, l).map((g, i) => `<div><h3>${g}</h3>${l.filter(x => x.group === g).map(x => note(k, x)).join('')}${t.board.includes(g) ? `<button id="add-${k}-${i}" data-act="add" data-k="${k}" data-g="${g}">Add to ${g}</button>` : ''}</div>`).join('')}</div>`;
  else if (!l.length) body = `<div class="empty"><h3>Nothing here yet</h3><p>${t.how[0]}</p></div>`;
  else if (k === 'morph') body = VIEW.morph(p, l);
  else body = `<div class="list">${(k === 'ideas' ? [...l].sort((a, b) => (b.stage === 'Concept') - (a.stage === 'Concept')) : l).map(x => card(k, x, p)).join('')}</div>`;
  const sum = k === 'parts' && l.length ? `<p style="margin-bottom:16px;font-size:20px"><b>$${l.reduce((s, x) => s + x.cost * x.qty, 0).toFixed(2)} in parts</b>${l.some(x => x.cost === '') ? ` <span class="gap">${plural(l.filter(x => x.cost === '').length, 'part')} still without a cost</span>` : ''}</p>` : k === 'models' && l.length ? `<p style="margin-bottom:16px"><b>Spent on models so far: $${l.reduce((s, x) => s + (+x.cost || 0), 0).toFixed(2)}</b></p>` : '';
  return head(t) + (k === 'look' ? `<div><button id="upboard" class="go" data-act="upboard">Upload a mood board</button><p class="soft">One picture: JPEG, PNG or WebP.${TP && !p.ro ? ` ${readers()} can see it.` : ''}</p></div>` : t.board ? '' : `<div class="row">${add}${k === 'plan' ? '<button id="sched" data-act="sched">Fill in from my dates</button>' : ''}</div>`) + `</div><details ${l.length ? '' : 'open'}><summary>How to use this tool</summary><ol>${t.how.map(h => `<li>${h}</li>`).join('')}</ol></details>${k === 'ideas' ? `<div class="prompt"><p>${e(pr[prompt % pr.length])}</p><button id="prompt" data-act="prompt">Another prompt</button></div>` : ''}${k === 'market' ? map(p) : ''}${sum}${body}${k === 'people' ? examples(p) : ''}` }

const kitList = l => `<div class="kit">${l.map(t => `<div><h3>${t[0]}</h3><p>${t[3]}</p><p class="soft">${t[4]}</p></div>`).join('')}</div>`;
function phase(h, p) {
  const k = h.tools.includes(tabs[h.id]) ? tabs[h.id] : h.tools[0], i = PH.indexOf(h), nx = PH[i + 1], d = done(h, p);
  return `<div class="head" style="--c:${h.c}"><div class="wrap">${stage(i, 'big')}<div><h1>${h.t}</h1><p>${h.d}</p><p><b>Bring to the review:</b> ${h.out.charAt(0).toLowerCase() + h.out.slice(1)}.</p></div><div><h3 style="margin-bottom:8px">Before you move on</h3><ul class="checks">${h.ck.map((c, j) => `<li>${tick(d[j])}<span>${c[0]}</span></li>`).join('')}</ul></div></div></div>
  <section><div class="wrap"><div class="tabs">${h.tools.map(t => `<button id="tab-${t}" data-act="tool" data-k="${t}" aria-pressed="${t === k}">${T[t].t}</button>`).join('')}${cbtn('phase', h.id, 'Comment on this phase')}</div>${toolView(k, p, h)}</div></section>
  <section class="noprint"><div class="wrap"><h2>What to use in this phase</h2>${kitList(TOOLS.filter(t => t[2].includes(h.id)))}</div></section>
  ${canSave ? `<section class="noprint"><div class="wrap"><div class="tool" style="margin:0"><div><h2>Download this phase</h2><p>A Word document with everything recorded in ${h.t}, pictures included.</p></div><button id="word" data-act="word" data-h="${h.id}">Download ${h.t} (Word)</button></div></div></section>` : ''}${refs(h.id)}
  <section class="noprint"><div class="wrap row steps">${i ? `<a href="#${PH[i - 1].id}">Back to ${PH[i - 1].t}</a>` : ''}<a class="push" href="#${nx ? nx.id : 'case-study'}"><b>${nx ? 'Continue to ' + nx.t : 'Open the case study'}</b></a></div></section>` }
const refs = k => `<section id="refs"><div class="wrap"><h2>References</h2><p class="soft" style="margin-top:6px">${k === 'overview' ? 'Where this process comes from. Each phase lists the sources for its own tools.' : 'Credit for the methods on this page, and good places to read more.'}</p><ul class="refs">${REFS[k].map(([w, c]) => `<li><b>${w}</b>${CITE[c][0].replace(/ & /g, ' &amp; ')}${CITE[c][1] ? ` <a href="${CITE[c][1]}" target="_blank" rel="noopener">Open the source</a>` : ''}</li>`).join('')}</ul>${NOTE[k] ? `<p class="soft" style="margin-top:14px">${NOTE[k]}</p>` : ''}</div></section>`;
const toolbox = () => `<section><div class="wrap"><h1>Toolbox</h1><p style="margin-top:12px">Common tools in industrial design and what each is good for. Nobody uses all of them. Check what your school already has before you pay for anything.</p></div></section>${['Study', 'Draw', 'Make', '3D software', 'Finish'].map(g => `<section><div class="wrap"><h2>${{ Study: 'Study people and products', Draw: 'Draw and collect', Make: 'Make by hand and machine', '3D software': '3D software', Finish: 'Finish and present' }[g]}</h2>${kitList(TOOLS.filter(t => t[1] === g))}</div></section>`).join('')}`;

/* ---------- Case study ---------- */
function caseStudy(p) {
  const pics = (l, cap) => { const x = l.filter(i => picture(i.pic, '')); return x.length ? `<div class="pics">${x.map(i => `<figure>${picture(i.pic, cap(i))}<figcaption>${e(cap(i))}</figcaption></figure>`).join('')}</div>` : '' };
  const ul = a => a.length ? `<ul>${a.map(x => `<li>${x}</li>`).join('')}</ul>` : '<p class="soft">Nothing recorded yet.</p>', tb = k => p[k].length ? table(T[k], p, sorted(k, p)) : '<p class="soft">Nothing recorded yet.</p>', c = u.concepts(p), ch = find(p.ideas, p.chosen);
  const final = p.boards.find(x => x.kind === 'Hero image' && picture(x.pic, ''));
  return `<h1>${e(p.name)}</h1><p style="margin-top:12px">${e(p.team.join(', '))}</p>${final ? `<div class="pics" style="grid-template-columns:minmax(0,1fr)"><figure>${picture(final.pic, p.name).replace('<svg', '<svg style="height:320px"').replace('<img', '<img style="height:auto;max-height:520px"')}</figure></div>` : ''}
  <h2>The brief</h2>${T.brief.form.filter(f => p.brief[f[0]]).map(f => `<p><b>${f[1]}</b> ${e(p.brief[f[0]])}</p>`).join('') || '<p class="soft">Nothing recorded yet.</p>'}${T.aeiou.form.some(f => p.brief[f[0]]) ? `<h3>The situation (AEIOU)</h3>${T.aeiou.form.filter(f => p.brief[f[0]]).map(f => `<p><b>${f[1]}.</b> ${e(p.brief[f[0]])}</p>`).join('')}` : ''}
  <h2>What we learned</h2>${ul(p.people.map(x => `<b>${e(x.who)}.</b> ${x.quote ? '“' + e(x.quote) + '” ' : ''}${e(x.saw)}`))}<h3>Insights</h3>${ul(p.insights.map(x => e(T.insights.h(x)) + '.'))}<h3>Body and hand sizes</h3>${tb('body')}${p.look.some(x => x.group === 'Brand') ? `<h3>Brands to learn from</h3>${p.look.filter(x => x.group === 'Brand').map(x => `<p><b>${e(x.credit)}.</b> ${e(x.text)}</p>${x.use ? `<p><b>How we could emulate it.</b> ${e(x.use)}</p>` : ''}${pics([x], x => x.credit)}`).join('')}` : ''}
  <h2>What a good answer had to do</h2>${tb('crit')}
  <h2>Exploring</h2><p>${plural(p.ideas.length, 'sketch').replace('sketchs', 'sketches')}, narrowed to ${plural(c.length, 'concept')}.</p>${pics(p.ideas, x => x.title)}
  <h2>Choosing</h2>${c.length && p.crit.length ? `<div class="scroll"><table><thead><tr><th>Concept</th><th>Weighted score, out of 100</th></tr></thead><tbody>${[...c].sort((a, b) => score(p, b) - score(p, a)).map(x => `<tr><td>${e(x.title)}</td><td>${score(p, x)}${scored(p, x) ? '' : ' (not finished)'}</td></tr>`).join('')}</tbody></table></div>` : ''}${ch ? `<p style="margin-top:12px"><b>We chose ${e(ch.title)}.</b> ${e(p.why)}</p>` : '<p class="soft">No concept chosen yet.</p>'}
  <h2>Making and testing</h2>${pics(sorted('models', p).slice().reverse(), x => x.name + (x.learned ? '. ' + x.learned : ''))}${tb('tests')}${p.loops.length ? `<h3>When we went back</h3>${ul(p.loops.map(l => `<b>${e(T.loops.h(l))}.</b> ${e(l.learned)} ${e(l.change)}`))}` : ''}
  <h2>Color, material and finish</h2>${p.cmf.length ? `<div class="chips">${p.cmf.map(x => `<div style="background:${e(x.color)};color:${parseInt(x.color.slice(1, 3), 16) * .3 + parseInt(x.color.slice(3, 5), 16) * .59 + parseInt(x.color.slice(5, 7), 16) * .11 > 140 ? '#1b1a17' : '#fff'}">${e(x.part)}</div>`).join('')}</div>` : ''}${tb('cmf')}
  <h2>Parts and making</h2>${tb('parts')}<h2>Presentation</h2>${ul(p.boards.map(b => `<b>${e(b.kind)}.</b> ${e(b.title)}`))}` }
const caseView = p => `<section class="noprint"><div class="wrap"><div class="tool" style="margin:0"><div><h2>Case study draft</h2><p>Built from what you recorded, in the order a portfolio reviewer expects. Cut it hard before you show it.</p><p class="soft" style="margin-top:8px"><b>Copy for AI</b> adds instructions for writing a final report and leaves out the team list. Remove any other names and private details before you paste it into an AI tool, and follow your course&rsquo;s rules on AI.</p></div><div class="row"><button id="copyr" class="go" data-act="copyr">Copy the text</button><button id="copyai" data-act="copyai">Copy for AI</button>${canSave ? '<button id="wordall" data-act="word">Download everything (Word)</button>' : ''}</div></div></div></section><section><div class="wrap"><article class="report" id="rep">${caseStudy(p)}</article></div></section>`;

function draw() {
  const p = cur(), r = route(), was = document.activeElement, f = was?.id, at = was && /^(TEXTAREA|INPUT)$/.test(was.tagName) && was.type !== 'checkbox' ? [was.selectionStart, was.selectionEnd, was.scrollTop] : null, apart = ['class', 'admin'].includes(r); if (!TP) db.cur = p.id; later = false;
  $('mel').hidden = !!C?.S.user; $('pclose').hidden = apart || p.sample && !TP; $('acct').hidden = !C; $('acct').textContent = C?.S.user ? C.S.name || 'Account' : 'Sign in'; syncText(); roomText(); document.querySelector('nav').hidden = apart;
  $('projects').textContent = apart ? 'Projects' : 'Projects: ' + p.name; $('undo').disabled = !(TP ? tundo : undo).length;
  $('me').innerHTML = p.team.map(t => `<option ${t === me() ? 'selected' : ''}>${e(t)}</option>`).join('');
  const x = $('nav').scrollLeft; $('nav').innerHTML = [['overview', 'Challenge'], ...PH.map(h => [h.id, h.t]), ['toolbox', 'Toolbox'], ['case-study', 'Case study'], ...(talks() ? [['comments', 'Comments' + (n => n ? ` (${n})` : '')(new Set(p.comments.filter(c => !c.done).map(c => c.kind + '\n' + c.target)).size)]] : [])].map(n => `<a id="nav-${n[0]}" href="#${n[0]}" ${n[0] === r ? 'aria-current="page"' : ''}>${n[1]}</a>`).join(''); $('nav').scrollLeft = x;
  $('main').innerHTML = r === 'admin' ? adminView() : r === 'class' ? classView(location.hash.slice(7)) : r === 'comments' ? comments() : r === 'overview' ? home(p) : r === 'toolbox' ? toolbox() : r === 'case-study' ? caseView(p) : phase(PH.find(h => h.id === r), p);
  if (p.ro && !apart) { const q = c => $('main').querySelectorAll(c); for (const b of q('.map [data-act=edit]')) b.removeAttribute('data-act'); for (const b of q('[data-act=add],[data-act=edit],[data-act=sched],[data-act=tosketch],[data-act=upboard]')) b.remove(); for (const b of q('[data-act=vote],[data-act=choose],[data-act=mix],[data-set],[data-cell],[data-tick]')) b.disabled = true }
  if (f && !dlg.open) { const b = $(f); b?.focus({ preventScroll: true }); if (at && b?.setSelectionRange && at[0] !== null) { b.setSelectionRange(at[0], at[1]); b.scrollTop = at[2] } } }
function open(k) { const h = PH.find(x => x.tools.includes(k)); tabs[h.id] = k; if (route() === h.id) draw(); else location.hash = h.id }

/* ---------- Dialogs ---------- */
const dlg = $('dlg'); let form = null, opener = '', busy = false;
function show(html, wide) { document.body.append($('toast')); talking = null; if (!dlg.open) opener = document.activeElement?.id || ''; dlg.className = wide ? 'wide' : ''; dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); dlg.scrollTop = 0 }
dlg.addEventListener('close', () => { if (dlg.open) return; form = null; talking = null; busy = false; document.body.append($('toast')); $(opener)?.focus({ preventScroll: true }); setTimeout(nextClash, 0) });
const label = (k, x) => T[k].h(x, cur(), u);
function field([k, l, ty = 'text', o, req], v, p) {
  const id = 'f-' + k, a = `id="${id}" name="${k}" ${req ? 'required' : ''}`, hint = typeof o === 'string' && !['ref', 'refs'].includes(ty) && o ? `<small>${o}</small>` : '', opt = (val, txt) => `<option value="${e(val)}" ${val === v ? 'selected' : ''}>${e(txt)}</option>`;
  if (ty === 'refs') { const l2 = p[o]; return `<fieldset><legend>${l}</legend>${l2.length ? l2.map((x, i) => `<label><input type="checkbox" id="${id}-${i}" name="${k}" value="${e(x.id)}" ${(v || []).includes(x.id) ? 'checked' : ''}><span>${e(label(o, x))}</span></label>`).join('') : `<p class="soft">Nothing to link yet. Add entries under ${T[o].t} first.</p>`}</fieldset>` }
  if (ty === 'pic') return `<div><label for="${id}-file" ${l === 'Upload an image' ? 'class="uplink"' : ''}><span>${l}</span><small>${l === 'Upload an image' ? 'Show the look of the brand: its colors, lettering, packaging, shop or mood. ' : ''}Choose a file or take a photo. You can also paste a screenshot.${TP ? ` ${readers()} can see it. Leave out faces and private details.` : ''}</small><input id="${id}-file" type="file" data-pic accept="image/jpeg,image/png,image/webp"></label><input type="hidden" id="f-pic" name="pic" value="${e(v)}"><div class="prev" id="prev">${picture(v, 'Current picture')}</div><button type="button" id="nopic" class="text" data-act="nopic" ${picture(v, '') ? '' : 'hidden'}>Remove the picture</button></div>`;
  let c;
  if (ty === 'area') c = `<textarea ${a} maxlength="4000">${e(v)}</textarea>`;
  else if (ty === 'select' || ty === 'phase') c = `<select ${a}>${(ty === 'phase' ? PN : k === 'weight' ? ['1', '2', '3', '4', '5'] : T.look.old.includes(v) ? [...o, v] : isBrand({ group: v }) ? T.look.brand.slice(1) : o).map(x => `<option ${x === (v || (ty === 'phase' ? '' : o[0])) ? 'selected' : ''}>${x}</option>`).join('')}</select>`;
  else if (ty === 'ref') { const l2 = k === 'idea' ? u.concepts(p) : p[o]; c = `<select ${a}>${opt('', l2.length ? 'Choose one' : 'Nothing to link yet')}${l2.map(x => opt(x.id, label(o, x))).join('')}</select>` }
  else if (ty === 'member') c = `<select ${a}>${opt('', 'Nobody yet')}${[...new Set([...p.team, ...(v ? [v] : [])])].map(x => opt(x, x)).join('')}</select>`;
  else if (ty === 'color') c = `<br><input ${a} type="color" value="${e(v || '#888888')}">`;
  else if (ty === 'ten' || ty === 'num') c = `<input ${a} type="number" min="1" ${ty === 'ten' ? 'max="10"' : ''} step="1" inputmode="numeric" value="${e(v || (ty === 'num' ? 1 : ''))}">`;
  else if (ty === 'money') c = `<input ${a} type="number" min="0" step="0.01" inputmode="decimal" value="${e(v)}">`;
  else c = `<input ${a} type="${ty}" maxlength="200" value="${e(v)}" autocomplete="off">`;
  return `<label for="${id}">${l}${hint}${c}</label>` }
const PF = [['name', 'Project name', 'text', '', 1], ['team', 'Team members', 'area', 'One name per line. First names are enough.', 1]];
const SF = [['from', 'Project starts', 'date', '', 1], ['to', 'Final review', 'date', '', 1]];
const fieldsOf = f => f.brand ? T.brand.fields : f.k === 'look' ? T.look.f.filter(a => a[0] !== 'use') : f.k ? T[f.k].f : f.sched ? SF : f.tid || f.id && f.id === TP?.id ? PF.slice(0, 1) : PF;   // an online project's team comes from its members
const projOf = id => TP?.id === id ? TP : find(db.projects, id);
function openForm(f, v, msg) {
  const p = cur(), x = f.id && (f.k ? find(p[f.k], f.id) : projOf(f.id)); if (f.id && !x && !v) return;
  if (TP && f.k && f.id) f.base = x ? JSON.stringify(dataOf(f.k, x)) : '';
  v = v || (x ? (f.k ? x : { ...x, team: x.team.join('\n') }) : { ...(f.k && T[f.k].f.some(a => a[0] === 'date') ? { date: day() } : {}), ...(f.sched ? { from: day(), to: day(98) } : {}), group: f.g, phase: f.k === 'loops' ? '' : PH.find(h => h.id === route())?.t });
  f.brand = f.k === 'look' && v.group === 'Brand';
  show(`<form id="form"><h2 id="dt">${f.brand ? (x ? 'Edit brand' : 'Add a brand') : f.k ? (x ? 'Edit ' : 'New ') + T[f.k].one : f.sched ? 'Fill in a schedule' : x ? 'Project details' : f.tid && !C.team(f.tid)?.personal ? 'New project for ' + e(C.team(f.tid)?.name) : 'New project'}</h2>${f.brand ? `<p class="soft">${T.brand.say}</p>` : f.sched ? '<p class="soft">Adds seven milestones, one for each phase, with more time where projects usually need it. You can edit them all afterward.</p>' : ''}${fieldsOf(f).map(a => field(a, v[a[0]], p)).join('')}<p id="ferr" class="gap" role="alert" ${msg ? '' : 'hidden'}>${e(msg)}</p><div class="row"><button class="go">${f.sched ? 'Add milestones' : 'Save'}</button><button type="button" data-act="close">Cancel</button>${x && f.k ? '<button type="button" class="text push" data-act="del">Delete</button>' : ''}</div></form>`); form = f; busy = false }
function values() { const o = {}, d = new FormData($('form')); for (const [k, , ty] of fieldsOf(form)) o[k] = ty === 'refs' ? d.getAll(k) : String(d.get(k) ?? '').trim(); if (form.brand) o.group = 'Brand'; return o }
const SHARE = [['Brief agreed', 5], ['Research wall and product map', 15], ['Insights, criteria and mood board', 10], ['Sketch review with three or more concepts', 20], ['Models and tests of the chosen concept', 25], ['Final CAD, CMF sheet and parts list', 15], ['Boards, final model and files', 10]];
document.addEventListener('submit', ev => {
  ev.preventDefault(); for (const b of ev.target.querySelectorAll('[data-act=showpw]')) showPw(b, false); if (SUBMIT[ev.target.id]) return act(ev.target, SUBMIT[ev.target.id]); if (ev.target.id !== 'form' || !form) return;
  const o = values(), f = form, fail = m => { $('ferr').textContent = m; $('ferr').hidden = false };
  if (busy) return fail('The picture is still loading. Try again in a moment.');
  const need = fieldsOf(f).find(a => a[4] && !o[a[0]]); if (need) return fail('Fill in “' + need[1] + '” to save.');
  if (f.k === 'loops' && PN.indexOf(o.from) <= PN.indexOf(o.to)) return fail('Choose an earlier phase to go back to.');
  if (f.k === 'morph' && u.opts(o).length < 2) return fail('List at least two ways, one per line.');
  if (f.sched) { const a = new Date(o.from + 'T12:00'), b = new Date(o.to + 'T12:00'), n = Math.round((b - a) / 864e5); if (!(n >= 14)) return fail('The final review needs to be at least two weeks after the start.');
    dlg.close(); return change(p => { let s = 0; SHARE.forEach(([t, w], i) => { s += w; const d = new Date(a); d.setDate(d.getDate() + Math.round(n * s / 100)); p.plan.push({ id: uid(), by: me(), title: t, phase: PN[i], due: iso(d), owner: '', status: 'To do' }) }) }) }
  if (f.base !== undefined && TP) { const x = find(TP[f.k], f.id), now = x ? JSON.stringify(dataOf(f.k, x)) : '';
    if (now !== f.base) { f.base = now; return fail(x ? mate() + ' changed this card while you were editing. Save again to replace that version, or cancel to keep it.' : mate() + ' deleted this card while you were editing. Save again to bring it back, or cancel.') } }
  if (f.tid) return act(ev.target, async () => { const id = await C.create(f.tid, o); dlg.close(); await openTeam(id); scrollTo(0, 0) });
  if (!f.k && o.team !== undefined) { o.team = [...new Set(o.team.split(/[\n,]/).map(s => s.trim()).filter(Boolean))]; if (!o.team.length) return fail('Add at least one team member.') }
  dlg.close(); if (!f.k && !f.id) leaveTeam();
  change(p => { if (f.k) { const x = f.id && find(p[f.k], f.id); if (x) Object.assign(x, o); else p[f.k].push({ id: f.id || uid(), by: me(), ...(f.k === 'ideas' ? { votes: [] } : {}), ...o }) }
    else if (f.id) Object.assign(projOf(f.id), o); else addProject(clean({ ...o, id: uid() })) });
  if (!f.k && !f.id) { location.hash = 'overview'; scrollTo(0, 0) } });
function addProject(p) { db.projects.push(p); db.cur = p.id; tabs = {} }
async function online(file) { const pid = TP.id, url = URL.createObjectURL(file); try { const b = await fit(url); if (TP?.id !== pid) throw new Error('You left the project before the picture was saved.'); return await C.addPic(b) } finally { URL.revokeObjectURL(url) } }
async function takePic(file) { const f = form; if (!file || !$('f-pic')) return; busy = true; $('ferr').hidden = true; try { let id; if (TP) id = await online(file); else { const data = await shrink(file); if (form !== f) return; id = await keepPic(data) } if (form !== f) return; $('f-pic').value = id; $('prev').innerHTML = picture(id, 'New picture'); $('nopic').hidden = false } catch (x) { if (form === f) { $('ferr').textContent = C ? C.friendly(x) : x.message; $('ferr').hidden = false } } finally { if (form === f) busy = false } }
// The file box sits outside the page's main part, so a teammate's change cannot remove it while the picture is being chosen.
async function takeBoard(file) {
  if (!file) return; const id = cur().id, b = $('upboard'); if (b) b.disabled = true; toast('Adding your mood board…');
  try { const pic = TP ? await online(file) : await keepPic(await shrink(file, 1800)); if (cur().id !== id) throw new Error('You left the project before the picture was saved.');
    change(p => p.look.push(clean({ look: [{ text: 'Our mood board', group: 'Whole board', pic, by: me() }] }).look[0])); toast('Mood board added', 1) }
  catch (x) { toast(C ? C.friendly(x) : x.message) } finally { if ($('upboard')) $('upboard').disabled = false } }
document.addEventListener('paste', ev => { const f = [...ev.clipboardData?.files || []].find(x => x.type.startsWith('image/')); if (f && form && $('f-pic')) { ev.preventDefault(); takePic(f) } });
// Shows the menu at once, then again if the server has news and nothing has been typed yet.
function projects(fresh) {
  const on = C?.S.user;
  if (on && fresh !== true) { const seen = () => JSON.stringify([C.S.teams, C.S.space, C.S.classes, C.S.role, C.S.waiting]), was = seen(); C.loadTeams().then(() => { if (dlg.open && $('tjoin') && seen() !== was && ![...dlg.querySelectorAll('input:not([type=file]),textarea')].some(i => i.value)) { const y = dlg.scrollTop; projects(true); dlg.scrollTop = y } }).catch(() => { }) }
  show(`<div class="stackd"><h2 id="dt">Projects</h2>${teamsHtml()}<h3>In this browser</h3><p class="soft">Saved only in this browser. ${on ? 'Copy one online to open it on other computers or share it with a team.' : 'Teammates cannot see them unless you send a backup file, which includes the pictures.'}</p><div>${db.projects.map(p => { const open = !TP && p.id === cur().id; return `<div class="proj"><b>${e(p.name)}${open ? ' <small>(open)</small>' : ''}</b>${open ? `<button data-act="pedit" data-id="${e(p.id)}">Name and team</button>` : `<button data-act="popen" data-id="${e(p.id)}">Open</button>`}${on ? `<button data-act="copyto" data-id="${e(p.id)}">Copy online</button>` : ''}${db.projects.length > 1 ? `<button class="text" data-act="pdel" data-id="${e(p.id)}">Delete</button>` : ''}</div>` }).join('')}</div>
  <div class="row">${on ? '' : '<button class="go" data-act="pnew">Start a blank project</button>'}<button data-act="psample">Open the watering can example</button></div><h3>Back up or move “${e(cur().name)}”</h3><div class="row">${canSave ? '<button data-act="psave">Download a backup</button>' : ''}<button data-act="pcopy">Copy backup text</button></div>
  <label for="file">Open a backup file<input id="file" type="file" accept=".json,application/json"></label><label for="paste">Or paste backup text<textarea id="paste"></textarea></label><p id="perr" class="gap" role="alert" hidden></p><div class="row"><button data-act="pimport">Open pasted text</button><button class="push" data-act="close">Close</button></div></div>`) }
async function backup(p) {
  const q = clean(p), pics = {}; let lost = 0; if (TP) for (const x of q.ideas) x.votes = [];
  for (const id of used({ projects: [q] })) if (!drawn(id)) { const d = await picData(id); if (d) pics[id] = d; else lost++ }
  if (lost) toast(plural(lost, 'picture') + ' could not be included in the backup.'); return JSON.stringify({ app: KEY, project: q, pics }) }
async function importText(s) {
  let o; try { o = JSON.parse(s) } catch { }
  if (o?.app !== KEY || !o.project) { $('perr').textContent = 'That is not a backup from this app. Check that you copied all of it.'; $('perr').hidden = false; return }
  dlg.close(); leaveTeam(); const p = clean({ ...o.project, id: uid() });
  for (const [id, d] of Object.entries(o.pics || {})) if (DATA.test(d)) { const n = await keepPic(d); for (const k of LISTS) for (const x of p[k]) if (x.pic === id) x.pic = n }
  change(() => addProject(p)); location.hash = 'overview'; toast('Opened as a separate project') }

/* ---------- Comments: one thread per card, phase or project. A thread is open until someone marks it done. ---------- */
const talks = () => !!TP && (!!TP.className || TP.comments.length > 0), isOpen = l => l.some(c => !c.done);
const thread = (k, id) => TP.comments.filter(c => c.kind === k && c.target === id);
function cbtn(k, id, txt = 'Comment') {
  if (!talks()) return ''; const l = thread(k, id), o = isOpen(l);
  return `<button id="ct-${k}-${e(id)}" class="talk ${o ? 'open' : ''} ${T[k] ? 'text' : ''}" data-act="talk" data-k="${k}" data-id="${e(id)}">${l.length ? plural(l.length, 'comment') + (o ? '' : ', done') : txt}</button>` }
const toolOf = (k, id) => k === 'look' && isBrand(find(TP.look, id)) ? 'brand' : k;
function about(k, id) {
  if (k === 'project') return 'The whole project'; if (k === 'phase') return find(PH, id)?.t + ' phase';
  const x = find(TP[k] || [], id); return T[toolOf(k, id)].t + ': ' + (!x ? 'a card that was deleted' : x.group === 'Brand' ? x.credit : T[k].h ? T[k].h(x, TP, u) : x.text) }
const said = l => l.map(c => `<div class="said ${c.teacher ? 'teacher' : ''}"><small><b>${e(c.by)}</b>${c.teacher ? ' (instructor)' : ''}, ${new Date(c.at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</small><p>${e(c.body)}</p>${c.mine ? `<div><button class="text" data-act="cdrop" data-id="${e(c.id)}" aria-label="Delete your comment">Delete</button></div>` : ''}</div>`).join('');
const doneBtn = (k, id, l) => `<button data-act="cdone" data-k="${k}" data-id="${e(id)}" data-v="${isOpen(l) ? 1 : ''}">${isOpen(l) ? 'Mark as done' : 'Open again'}</button>`;
function comments() {
  const m = new Map(); for (const c of TP.comments) { const k = c.kind + '\n' + c.target; m.has(k) ? m.get(k).push(c) : m.set(k, [c]) }
  const l = [...m.values()].sort((a, b) => isOpen(b) - isOpen(a) || Date.parse(b.at(-1).at) - Date.parse(a.at(-1).at)), n = l.filter(isOpen).length;
  return `<section><div class="wrap"><div class="tool"><div><h1>Comments</h1><p>${n ? plural(n, 'open conversation') + '. Mark one as done when you have dealt with it.' : 'Nothing is waiting for an answer.'}</p></div>${cbtn('project', '', 'Comment on the project')}</div>
  ${l.length ? `<div class="list">${l.map(x => { const { kind: k, target: id } = x[0]; return `<article class="card"><span class="tag ${isOpen(x) ? 'miss' : 'met'}">${isOpen(x) ? 'Open' : 'Done'}</span><h3>${e(about(k, id))}</h3><div class="thread">${said(x)}</div><div class="row"><button data-act="talk" data-k="${k}" data-id="${e(id)}">Reply</button>${doneBtn(k, id, x)}${k === 'phase' ? `<a href="#${e(id)}">Go to it</a>` : T[k] ? `<button class="text" data-act="tool" data-k="${toolOf(k, id)}">Go to it</button>` : ''}</div></article>` }).join('')}</div>` : '<div class="empty"><h3>No comments yet</h3><p>Use the Comment button on any card, phase or the project itself.</p></div>'}</div></section>` }
let talking = null;
const talkBox = () => { const { k, id } = talking, l = thread(k, id); return `${said(l) || '<p class="soft">No comments yet.</p>'}${l.length ? `<div>${doneBtn(k, id, l)}</div>` : ''}` };
const readers = () => TP.personal ? (TP.ro ? e(TP.tname) : TP.instructor ? 'You and ' + e(TP.instructor) : 'Only you') : `The whole team${TP.instructor ? ' and ' + (TP.ro ? 'you' : e(TP.instructor)) : ''}`;
function talk(k, id) {
  show(`<div class="stackd"><h2 id="dt">${e(about(k, id))}</h2><div id="thread" class="thread"></div><form id="say"><label for="a-body">Add a comment<small>${readers()} can see it.</small><textarea id="a-body" name="body" maxlength="4000" required autofocus></textarea></label>${err}<div class="row"><button class="go">Post comment</button><button type="button" class="push" data-act="close">Close</button></div></form></div>`);
  talking = { k, id }; $('thread').innerHTML = talkBox() }

/* ---------- Site admin and the instructor's class page ---------- */
let adm = null, cls = null;
const when = v => u.nice(iso(new Date(v)));
async function loadAdmin() {
  const mine = adm = { data: adm?.data, use: adm?.use, err: '' };
  try { const [d, n, s] = await Promise.all([C.overview(), C.usage().catch(() => null), C.storage().catch(() => null)]); if (adm === mine) { mine.data = d; mine.use = n; room = s } } catch (x) { mine.err = C.friendly(x) }
  if (adm === mine && route() === 'admin') draw() }
// How full the free plan is. Only the developer is told. Sizes are in millions of bytes, as Supabase counts them.
// The 1 GB for files is shared by both apps in the Supabase account, so each watches its own half.
let room = null;
const mb = n => { n /= 1e6; return (n && n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString()) + ' MB' };
const gauges = s => [['The database', 'Text, tables and accounts', +s.database, 500e6, mb], ['Picture storage', 'This app’s half of the 1 GB it shares with Design Challenge Studio', +s.bytes, 500e6, mb], ['The number of pictures', 'The app accepts no more than this', +s.pictures, +s.max_pictures, n => n.toLocaleString()]]
  .map(([t, d, used, max, f]) => ({ t, d, pct: used / max * 100, of: f(used) + ' of ' + f(max) }));
const pc = n => n > 0 && n < 1 ? 'under 1%' : Math.floor(n) + '%';
function roomText() {
  const l = room && C?.S.role.developer ? gauges(room).filter(g => g.pct >= 75) : [], x = $('room'); x.hidden = !l.length;
  if (l.length) x.firstElementChild.innerHTML = `${l.map(g => `${g.t}: ${pc(g.pct)} of the limit used.`).join(' ')} ${route() === 'admin' ? 'See Storage below.' : '<a href="#admin">Open Site admin</a>'}` }
async function loadRoom() { const id = C.S.user?.id; if (!C.S.role.developer) return; try { const s = await C.storage(); if (C.S.user?.id === id) { room = s; roomText() } } catch { } }
function roomHtml(s, rows) {
  if (!s) return '<p class="gap">The storage numbers could not be loaded. Press Refresh to try again.</p>';
  return `<p class="soft">If a limit is reached, people may not be able to save. You will see a warning at the top of the page from 75%.</p>
  ${gauges(s).map(g => `<div class="gauge"><b>${g.t}</b>: ${g.of} (${pc(g.pct)})${g.pct >= 90 ? ' <span class="gap">Nearly full</span>' : g.pct >= 75 ? ' <span class="gap">Getting full</span>' : ''}<div aria-hidden="true"><i class="${g.pct >= 90 ? 'full' : g.pct >= 75 ? 'high' : ''}" style="width:${Math.min(100, g.pct)}%"></i></div><small>${g.d}</small></div>`).join('')}
  ${s.largest.length ? `<h3 style="margin:22px 0 8px">Projects using the most picture space</h3><p class="soft">Project names are not shown.</p>${rows(['Whose project', 'Pictures', 'Size'], s.largest.map(x => `<tr><th scope="row">${e(x.who || 'No name')}${x.solo ? ' <small>(working alone)</small>' : ''}${x.deleted ? ' <small>(deleted, but can be restored)</small>' : ''}</th><td>${+x.files}</td><td style="white-space:nowrap">${mb(+x.bytes)}</td></tr>`))}` : '<p>No pictures have been added yet.</p>'}
  ${+s.left_files ? `<p style="margin-top:12px">${plural(+s.left_files, 'picture')} (${mb(+s.left_bytes)}) ${+s.left_files === 1 ? 'belongs' : 'belong'} to projects that no longer exist. <button id="aclear" class="text" data-act="aclear">Delete them</button></p>` : ''}
  <p style="margin-top:12px">Data sent and people connected at once are shown only on <a href="https://supabase.com/dashboard/org/_/usage" target="_blank" rel="noopener noreferrer">Supabase’s Usage page</a>.</p>` }
// Counts and dates only. What teams wrote is never sent to this page.
function usageHtml(x, rows) {
  if (!x) return '<p class="gap">The usage numbers could not be loaded. Press Refresh to try again.</p>';
  const n = +x.projects, sub = 'margin:22px 0 8px';
  return `<p class="soft">Online work only. Visitors who don’t sign in, projects kept in one browser and copies of the worked examples are not counted. Your own work is.</p>
  <p><b>${plural(n, 'online project')}</b>${n ? `: ${n - x.solo} in teams and ${+x.solo} in people’s own accounts. ${+x.worked7} worked on in the last 7 days, and ${+x.worked30} in the last 30.` : ' so far.'}</p>
  <h3 style="${sub}">Week by week</h3>${rows(['Week starting', 'People who added something', 'New accounts', 'Projects started', 'Cards added'], x.weeks.map((w, i) => `<tr><th scope="row">${u.nice(w.week)}${i ? '' : ' <small>(this week so far)</small>'}</th><td>${+w.people}</td><td>${+w.accounts}</td><td>${+w.projects}</td><td>${+w.cards}</td></tr>`))}
  <h3 style="${sub}">How far projects get</h3><p class="soft">A project counts for a phase once something is entered there. Answers that come with a starter brief are left out.</p>${rows(['Phase', 'Projects with work here', 'Cards'], PH.map(h => { const y = x.phases?.[h.id] || { projects: 0, cards: 0 }; return `<tr><th scope="row">${h.t}</th><td>${+y.projects} of ${n}</td><td>${+y.cards}</td></tr>` }))}` }
function adminView() {
  if (!adm) loadAdmin(); const d = adm.data, rows = (h, l) => `<div class="scroll"><table><thead><tr>${h.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${l.join('')}</tbody></table></div>`;
  const mail = a => e(a.email) + (a.confirmed ? '' : ' <span class="gap">(not confirmed)</span>'), asks = d ? d.accounts.filter(a => a.asked) : [], live = d ? d.teams.filter(t => !t.removed) : [], gone = d ? d.teams.filter(t => t.removed) : [];
  return `<section class="admin"><div class="wrap"><div class="tool"><div><h1>Site admin</h1><p>Approve instructors, see who is using the site, and delete accounts, teams and projects. You can see the names of projects, but you can open only those of your own teams and classes.</p></div><div class="row"><button id="aload" data-act="aload">Refresh</button><button id="aclose" data-act="aclose">Close</button></div></div>
  ${adm.err ? `<p class="gap" role="alert">${e(adm.err)}</p>` : ''}${!d ? (adm.err ? '' : '<p>Loading…</p>') : `
  <h2>Instructor requests</h2>${asks.length ? `<div class="list">${asks.map(a => `<div class="card"><h3>${e(a.name)}</h3><p>${mail(a)}</p><p class="soft">Anyone can type any name. Approve only an address you recognize.</p><div class="row"><button class="go" data-act="iset" data-id="${e(a.id)}" data-v="1">Approve</button><button data-act="iset" data-id="${e(a.id)}">Decline</button></div></div>`).join('')}</div>` : '<p>Nobody is waiting.</p>'}
  <h2 id="usage">Usage</h2>${usageHtml(adm.use, rows)}
  <h2 id="storage">Storage</h2>${roomHtml(room, rows)}
  <h2>Accounts (${d.accounts.length})</h2>${rows(['Name', 'Email', 'Role', 'Joined', 'Instructor access', 'Manage'], d.accounts.map(a => `<tr><th scope="row">${e(a.name)}${a.title || a.org ? `<br><small>${e([a.title, a.org].filter(Boolean).join(', '))}</small>` : ''}</th><td>${mail(a)}</td><td>${[a.developer && 'Developer', a.instructor && 'Instructor', +a.leads && 'Team leader', +a.teams > +a.leads && 'Member'].filter(Boolean).join(', ') || 'No team yet'}</td><td>${when(a.created)}</td><td>${a.instructor ? `<button class="text" data-act="iset" data-id="${e(a.id)}" data-sure="Remove? Their classes will pause.">Remove</button>` : `<button class="text" data-act="iset" data-id="${e(a.id)}" data-v="1" data-sure="Make them an instructor?">Make instructor</button>`}</td><td>${+a.own ? `<button id="ao-${e(a.id)}" class="text" data-act="aproj" data-id="${e(a.id)}">Own projects (${+a.own})</button>` : ''}${a.developer ? '' : `<button id="ax-${e(a.id)}" class="text" data-act="adel" data-id="${e(a.id)}" aria-label="Delete the account of ${e(a.name)}">Delete</button>`}</td></tr>`))}
  <h2>Classes (${d.classes.length})</h2>${d.classes.length ? rows(['Class', 'Instructor', 'Teams', 'Status'], d.classes.map(k => `<tr><th scope="row">${e(k.name)}</th><td>${e(k.instructor)}</td><td>${k.teams}</td><td>${k.active ? 'Active' : 'Paused'}</td></tr>`)) : '<p>No classes yet.</p>'}
  <h2>Teams (${live.length})</h2>${live.length ? rows(['Team', 'Team leader', 'People', 'Class', 'Projects', 'Last active', 'Manage'], live.map(t => `<tr><th scope="row">${e(t.name)}</th><td>${e(t.leader) || 'Nobody'}</td><td>${t.members}</td><td>${e(t.class) || 'None'}</td><td>${+t.projects || 0}</td><td>${t.last ? when(t.last) : 'No cards yet'}</td><td><button id="am-${e(t.id)}" class="text" data-act="aproj" data-id="${e(t.id)}" aria-label="Manage ${e(t.name)}">Manage</button></td></tr>`)) : '<p>No teams yet.</p>'}
  ${gone.length ? `<h3 id="goneteams" style="margin:22px 0 8px">Deleted teams</h3><p class="soft">Hidden from everyone, and still using space until you delete them for good.</p><div>${gone.map(t => `<div class="proj"><b>${e(t.name)}<br><small>Deleted ${when(t.removed)}</small></b><button id="am-${e(t.id)}" data-act="aproj" data-id="${e(t.id)}" aria-label="Manage ${e(t.name)}">Manage</button></div>`).join('')}</div>` : ''}`}</div></section>` }
// One team, or one person's own projects: what is there, and what the developer can delete.
async function adminBox(id) {
  const l = await C.projectsOf(id), t = find(adm?.data?.teams || [], id), a = find(adm?.data?.accounts || [], id); if (!t && !a) { dlg.close(); return }
  const about = p => [plural(+p.cards, 'card'), +p.pictures ? plural(+p.pictures, 'picture') : '', p.last ? 'last changed ' + when(p.last) : ''].filter(Boolean).join(', '), off = !!t?.removed, on = l.filter(p => !p.deleted), del = l.filter(p => p.deleted);
  const row = p => { const at = `data-h="${e(id)}" data-id="${e(p.id)}"`; return `<div class="proj"><b>${e(p.name)}<br><small>${about(p)}</small></b>${off ? '' : p.deleted ? `<button data-act="aphide" ${at}>Restore</button><button class="text" data-act="apdel" ${at}>Delete for good</button>` : `<button class="text" data-act="aphide" data-v="1" ${at}>Delete</button>`}</div>` };
  show(`<div class="stackd"><h2 id="dt">${t ? e(t.name) : `${e(a.name)}: own projects`}</h2>${off ? '<p>This team is deleted. Nobody on it can see it.</p>' : ''}
  <h3>Projects</h3>${on.length ? `<div>${on.map(row).join('')}</div>` : `<p class="soft">${del.length ? 'None, apart from the deleted ones below.' : 'None.'}</p>`}
  ${del.length ? `<h3>Deleted projects</h3>${off ? '' : `<p class="soft">${t ? 'Anyone on the team' : 'Their owner'} can restore these too, until you delete them for good.</p>`}<div>${del.map(row).join('')}</div>` : ''}
  ${!t ? '' : `<h3>The whole team</h3>${off ? `<p class="soft">Deleting it for good also deletes its projects, comments and pictures. That can’t be undone. Its members keep their accounts.</p><div class="row"><button data-act="athide" data-id="${e(id)}">Restore the team</button><button class="text" data-act="atdel" data-id="${e(id)}">Delete for good</button></div>` : `<p class="soft">Everyone on it loses access to its projects. You can restore it later.</p><div><button data-act="athide" data-v="1" data-id="${e(id)}">Delete this team</button></div>`}`}
  ${err}<div class="row"><button class="push" data-act="close">Close</button></div></div>`) }
function accountBox(id) {
  const a = find(adm?.data?.accounts || [], id); if (!a) return;
  const l = [+a.own && `${+a.own === 1 ? 'The project' : `All ${+a.own} projects`} they made on their own will be deleted, with any pictures.`, +a.teams && `${+a.teams === 1 ? 'Their team keeps' : `Their ${+a.teams} teams keep`} the cards they added, without their name.`, +a.leads && `They lead ${plural(+a.leads, 'team')}. Whoever has been on each team longest becomes its leader.`, +a.classes && `${+a.classes === 1 ? 'The class' : `All ${+a.classes} classes`} they teach will be deleted. Those teams keep their work.`].filter(Boolean);
  show(`<form id="adel" data-id="${e(id)}"><h2 id="dt">Delete the account of ${e(a.name)}?</h2><p>This can’t be undone.</p>${l.length ? `<ul class="ask">${l.map(x => `<li>${x}</li>`).join('')}</ul>` : ''}<label for="a-addr">To confirm, type their email address<small>${e(a.email)}</small><input id="a-addr" name="addr" type="text" inputmode="email" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label>${err}<div class="row"><button class="go">Delete account</button><button type="button" data-act="close">Cancel</button></div></form>`) }
// Clears the pictures of whatever was just deleted for good. The rest is already done, so a problem here is only reported.
async function afterDelete(msg, box) { let bad = ''; try { await C.clearPics() } catch { bad = ' Its pictures are still there: use Delete them under Storage.' } await loadAdmin(); if (box) await adminBox(box); toast(msg + bad) }
async function loadClass(id) {
  const mine = cls = { id, rows: cls?.id === id ? cls.rows : null, err: '' };
  try { await C.loadTeams(); const rows = (await C.classData(id)).map(r => ({ ...r, p: clean(r.raw) })); if (cls === mine) mine.rows = rows } catch (x) { mine.err = C.friendly(x) }
  if (cls === mine && route() === 'class') draw() }
function classView(id) {
  const k = find(C.S.classes, id); if (cls?.id !== id) loadClass(id);
  const row = (t, r) => `<tr><th scope="row">${e(t.name)}<br><small>${r ? r.counts.map(c => e(c[0]) + ' ' + c[1]).join(', ') : e(t.members.map(m => m.name).join(', '))}</small></th>
    ${r ? `<td><button data-act="topen" data-id="${e(r.id)}">Open ${e(r.p.name)}</button></td>${PH.map(h => { const d = done(h, r.p), n = d.filter(Boolean).length; return `<td><span class="dots">${d.map((_, i) => `<u class="${i < n ? 'on' : ''}"></u>`).join('')}</span><small>${n} of ${d.length}</small></td>` }).join('')}<td>${r.last ? when(r.last) : 'No cards yet'}</td><td>${r.open || 'None'}</td>` : `<td colspan="${PH.length + 3}">${cls.rows ? 'No project yet' : 'Loading…'}</td>`}
    <td><button class="text" data-act="kout" data-id="${e(t.id)}">Remove</button></td></tr>`;
  return `<section><div class="wrap"><div class="tool"><div><h1>${e(k.name)}</h1><p>${plural(k.teams.length, 'team')}. You can read their work and comment on it, but not change it.</p></div><button id="kload" data-act="kload" data-id="${e(id)}">Refresh</button></div>
  <div class="team"><p>Give teams this class code: <b>${e(k.code)}</b></p><p class="soft">Each team’s leader enters it under Projects, Team settings. A student working alone enters it under Projects, Settings. Don’t confuse it with a team’s own join code.</p><div class="row"><button data-act="kcopy" data-id="${e(id)}">Copy instructions for teams</button><button data-act="kcode" data-id="${e(id)}">Make a new code</button><button class="text push" data-act="kdel" data-id="${e(id)}">Delete class</button></div></div>
  ${cls.err ? `<p class="gap" role="alert" style="margin-top:18px">${e(cls.err)}</p>` : ''}
  ${k.teams.length ? `<div class="scroll" style="margin-top:22px"><table class="class"><thead><tr><th scope="col">Team</th><th scope="col">Project</th>${PH.map(h => `<th scope="col">${h.t}</th>`).join('')}<th scope="col">Last change</th><th scope="col">Open comments</th><th scope="col">Class</th></tr></thead><tbody>${k.teams.map(t => { const l = (cls.rows || []).filter(r => r.tid === t.id); return l.length ? l.map(r => row(t, r)).join('') : row(t) }).join('')}</tbody></table></div><p class="soft" style="margin-top:14px">Phase columns count finished checklist steps. The number after each name is how many cards that person added. It says nothing about quality, or work done outside the app.</p>` : '<div class="empty" style="margin-top:22px"><h3>No teams yet</h3><p>Teams appear here when their leader enters the class code.</p></div>'}</div></section>` }

/* ---------- Accounts and teams (only when config.js is filled in) ---------- */
const LAST = 'industrial-design-last', SYNC = { saved: 'Saved', saving: 'Saving…', offline: 'Not saved yet. Trying again…' };
let greet = false, clash = [];
const err = '<p id="ferr" class="gap" role="alert" hidden></p>', mate = () => TP?.personal ? 'Another of your devices' : 'A teammate';
function syncText() { $('sync').textContent = TP && !TP.ro ? SYNC[C.S.status] : ''; $('sync').className = TP && C.S.status === 'offline' ? 'gap' : '' }
function remember(id) { try { localStorage.setItem(LAST, id) } catch { } }
function drop() { TP = null; tundo = []; clash = []; remember('') }
function leaveTeam() { if (TP) { C.close(); drop() } }
async function openTeam(id, stay) { tundo = []; clash = []; tabs = {}; TP = null; const ok = await C.open(id); rebuild(); if (ok) remember(id); if (!stay && location.hash !== '#overview') location.hash = 'overview'; draw() }
// Runs a server action: locks the buttons, and shows any problem in place.
async function act(el, fn) {
  const bs = [...el.querySelectorAll('button')], out = dlg.open ? dlg.querySelector('#ferr,#perr') : null; if (out) out.hidden = true; bs.forEach(b => b.disabled = true);
  try { await fn(el) } catch (x) { const m = C.friendly(x); if (out?.isConnected) { out.textContent = m; out.hidden = false; out.scrollIntoView({ block: 'nearest' }) } else toast(m) }
  finally { bs.forEach(b => b.disabled = false) } }
const inDlg = (b, fn) => act(b.closest('.stackd') || b, fn), val = (f, n) => f.elements[n].value.trim();
const sure = (b, q) => { if (b.dataset.ok) return true; b.dataset.ok = 1; b.textContent = q; return false };   // a second click confirms
const inp = (n, l, ty, x = '') => { const f = `<label for="a-${n}">${l}<input id="a-${n}" name="${n}" type="${ty}" required ${x}${ty === 'password' ? ' autocapitalize="off" autocorrect="off" spellcheck="false"' : ''}></label>`; return ty === 'password' ? `<div class="inline pw">${f}<button type="button" data-act="showpw" data-n="${n}" aria-label="Show ${l.replace(/ <.*/, '').toLowerCase()}" aria-pressed="false">Show</button></div>` : f };
function showPw(b, on) { $('a-' + b.dataset.n).type = on ? 'text' : 'password'; b.textContent = on ? 'Hide' : 'Show'; b.setAttribute('aria-pressed', on) }
const say = (t, m) => show(`<div class="stackd"><h2 id="dt">${t}</h2><p>${m}</p><div class="row"><button data-act="close">Close</button></div></div>`);
function authDialog(m = 'in') {
  const up = m === 'up', fg = m === 'forgot';
  show(`<form id="${fg ? 'forgot' : up ? 'signup' : 'signin'}"><h2 id="dt">${fg ? 'Reset your password' : up ? 'Create an account' : 'Sign in'}</h2>${fg ? '' : '<p class="soft">Product Design Studio has its own accounts. An account from Design Challenge Studio does not work here, but you can sign up with the same email.</p>'}
  ${up ? '<p class="soft">Teammates see your name and what you add, but not your email. The person who runs this site can see your email, when you joined and when your team was last active. Don’t put names or private details of the people you study in the app.</p>' + inp('name', 'Your name', 'text', 'maxlength="60" autocomplete="name"') : ''}
  ${inp('email', 'Email', 'email', 'autocomplete="email"')}${fg ? '' : inp('pw', up ? 'Password <small>At least 8 characters</small>' : 'Password', 'password', up ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"')}
  ${err}<div class="row"><button class="go">${fg ? 'Send a reset link' : up ? 'Create account' : 'Sign in'}</button><button type="button" data-act="close">Cancel</button></div>
  <div class="row">${up || fg ? '<button type="button" class="text" data-act="authgo" data-m="in">I have an account</button>' : '<button type="button" class="text" data-act="authgo" data-m="up">Create an account</button><button type="button" class="text" data-act="authgo" data-m="forgot">Forgot your password?</button>'}</div></form>`) }
// Shows the window at once, then again if the server has news and nothing has been typed yet.
function account(fresh) {
  if (!C.S.user) return authDialog(); const { role: r, me: d, waiting } = C.S;
  if (fresh !== true) { const seen = () => JSON.stringify([C.S.role, C.S.waiting, C.S.me]), was = seen(); C.loadTeams().then(() => { if (dlg.open && $('details') && seen() !== was && [...$('details').querySelectorAll('input')].every(i => i.value === i.defaultValue)) account(true) }).catch(() => {}) }
  const box = (n, l, v, x) => `<label for="a-${n}">${l}<input id="a-${n}" name="${n}" value="${e(v || '')}" ${x}></label>`;
  show(`<div class="stackd"><h2 id="dt">Your account</h2><p class="soft">On a shared computer, sign out when you finish.</p>
  <form id="details">${box('name', 'Your name', C.S.name, 'maxlength="60" required autocomplete="name"')}${box('title', 'Major or job title <small>Optional</small>', d.title, 'maxlength="80" autocomplete="organization-title"')}${box('org', 'School or company <small>Optional</small>', d.org, 'maxlength="80" autocomplete="organization"')}<p class="soft">Your teammates, your instructor and the person who runs this site can see these.</p><div class="row"><button class="go">Save details</button></div></form>
  <h3>Signing in</h3><p>Your email is <b style="overflow-wrap:anywhere">${e(C.S.user.email)}</b>. Teammates can’t see it.</p><div class="row"><button id="chm" data-act="chmail">Change email</button><button data-act="chpw">Change password</button></div>
  ${r.developer || r.instructor ? `<p>Your role: <b>${[r.developer && 'Developer', r.instructor && 'Instructor'].filter(Boolean).join(' and ')}</b></p>` : ''}${r.developer ? `<div class="team"><div class="row"><h3>Site admin</h3><button id="ag" class="push" data-act="admin">Open${waiting ? `, ${plural(waiting, 'request')} waiting` : ''}</button></div><p class="soft">Usage, accounts, classes and teams. Only you can open it.</p></div>` : ''}${err}<div class="row"><button id="so" data-act="signout">Sign out</button><button class="push" data-act="close">Close</button></div></div>`) }

const teamsNow = () => C?.S.user ? C.S.teams : [], shared = (t, n) => t?.projects.find(x => !x.deleted && x.name === n), alive = t => t ? t.projects.filter(p => !p.deleted) : [];
const onlineRow = (p, i, j) => `<div class="proj"><b>${e(p.name)}${TP?.id === p.id ? ' <small>(open)</small>' : ''}</b>${TP?.id === p.id ? `<button id="td-${i}-${j}" data-act="pedit" data-id="${e(p.id)}">Rename</button>` : `<button id="to-${i}-${j}" data-act="topen" data-id="${e(p.id)}">Open</button>`}<button id="tx-${i}-${j}" class="text" data-act="tdel" data-id="${e(p.id)}">Delete</button></div>`;
const codeIn = (id, l, note, ph) => `<label for="a-${id}">${l}${note ? `<small>${note}</small>` : ''}<input id="a-${id}" name="${id}" maxlength="20" required autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" placeholder="${ph}"></label>`;
function teamsHtml() {
  if (!C) return '';
  if (!C.S.user) return '<div class="team"><h3>Work online</h3><p>Sign in to save projects in your account, open them on any computer and share them with a team.</p><div class="row"><button class="go" data-act="acct">Sign in</button></div></div>';
  const { role: r, classes, space: s, teams } = C.S, mine = alive(s);
  return (classes.length ? `<div class="team"><h3>Classes you teach</h3><div>${classes.map((k, i) => `<div class="proj"><b>${e(k.name)} <small>${plural(k.teams.length, 'team')}</small></b><button id="kg-${i}" data-act="kopen" data-id="${e(k.id)}">Open class</button></div>`).join('')}</div></div>` : '')
  + `<div class="team" id="mine"><div class="row"><h3>Your online projects</h3><button id="ms" class="text push" data-act="mset">Settings</button></div><p class="soft">Saved in your account, so you can sign in on any computer and carry on. ${s?.instructor ? e(s.instructor) + ' can read them and comment.' : 'Only you can open them.'}</p>${mine.length ? `<div>${mine.map((p, j) => onlineRow(p, 'm', j)).join('')}</div>` : ''}<div class="row"><button id="mnew" class="go" data-act="mnew">Start an online project</button></div></div>`
  + teams.map((t, i) => `<div class="team"><div class="row"><h3>${e(t.name)}</h3><button id="ts-${i}" class="text push" data-act="tset" data-id="${e(t.id)}">Team settings</button></div><p class="soft">${e(t.members.map(m => m.name).join(', '))}</p><div>${alive(t).map((p, j) => onlineRow(p, i, j)).join('') || '<p>No projects yet.</p>'}</div><div class="row"><button id="tn-${i}" class="go" data-act="tnew" data-id="${e(t.id)}">Start a team project</button><span>Join code: <b>${e(t.code)}</b></span></div></div>`).join('')
  + `<form id="tjoin" class="inline">${codeIn('code', 'Join a team', '', 'Join code from a teammate')}<button>Join</button></form><form id="tcreate" class="inline"><label for="a-tname">Create a team<input id="a-tname" name="tname" maxlength="80" required autocomplete="off" placeholder="Team name"></label><button>Create</button></form><details style="margin:0"><summary>${r.instructor ? 'Create a class' : 'Are you an instructor?'}</summary>${r.instructor ? '<form id="kcreate" class="inline" style="padding-bottom:14px"><label for="a-kname">Create a class<small>You get a class code. Teams that enter it let you read their work and comment.</small><input id="a-kname" name="kname" maxlength="80" required autocomplete="off" placeholder="Class name"></label><button>Create class</button></form>' : r.asked_at ? '<p style="padding-bottom:14px">Your request is waiting for approval. Open this menu again later to check.</p>' : '<p>Instructors create classes, read their teams’ work and comment on it. The site’s developer approves each one, and will see your name and email.</p><div style="padding:10px 0 14px"><button id="iask" data-act="iask">Ask for instructor access</button></div>'}</details>` }
function teamSettings(id) {
  const t = C.team(id); if (!t) return projects(); const gone = t.projects.filter(p => p.deleted), solo = t.personal, all = solo ? 'in your online projects' : 'the team records';
  const end = `<h3>Class</h3>${t.classId ? `<p>${solo ? 'You are' : 'This team is'} in <b>${e(t.className)}</b>. ${t.paused ? 'The class is paused, so its instructor can’t see your work now.' : `${e(t.instructor)} can read everything ${all} and comment on it.`}</p>${t.owner ? `<div><button data-act="kleave" data-id="${e(id)}">Leave the class</button></div>` : ''}` : t.owner ? `<form id="kjoin" class="inline" data-id="${e(id)}">${codeIn('kcode', 'Join a class', `Your instructor will be able to read everything ${all} and comment on it.`, 'Class code from your instructor')}<button>Join class</button></form>` : '<p class="soft">Not in a class. The team’s leader can enter a class code here.</p>'}
  ${gone.length ? `<h3>Deleted projects</h3><div>${gone.map(p => `<div class="proj"><b>${e(p.name)}</b><button data-act="trest" data-t="${e(id)}" data-id="${e(p.id)}">Restore</button></div>`).join('')}</div>` : ''}${err}<div class="row"><button data-act="projects">Back to projects</button><button class="push" data-act="close">Close</button></div></div>`;
  if (solo) return show(`<div class="stackd"><h2 id="dt">Your online projects</h2><p class="soft">Working on your own in a class? Enter the class code here. If you are on a team, enter it in the team’s settings instead.</p>${end}`);
  show(`<div class="stackd"><h2 id="dt">${e(t.name)}</h2><p>Give teammates this join code: <b>${e(t.code)}</b></p><p class="soft">Anyone with an account and this code can join and see everything the team has. ${t.owner ? 'Make a new code if it gets out.' : ''}</p>
  <div class="row"><button data-act="tcopy" data-id="${e(id)}">Copy an invitation</button>${t.owner ? `<button data-act="tcode" data-id="${e(id)}">Make a new code</button>` : ''}</div>
  <h3>Members</h3><div>${t.members.map(m => `<div class="proj"><b>${e(m.name)}${m.role === 'owner' ? ' <small>(team leader)</small>' : ''}${m.about ? `<br><small>${e(m.about)}</small>` : ''}</b>${m.id === C.S.user.id ? `<button class="text" data-act="tkick" data-sure="Leave this team?" data-id="${e(id)}" data-m="${e(m.id)}">Leave</button>` : t.owner ? `<button class="text" data-act="tlead" data-id="${e(id)}" data-m="${e(m.id)}">Make leader</button><button class="text" data-act="tkick" data-sure="Remove them?" data-id="${e(id)}" data-m="${e(m.id)}">Remove</button>` : ''}</div>`).join('')}</div>${end}`) }
// Asks which team a project belongs to, or whether it is just yours.
function where(title, note, go, data, device) {
  const row = (n, t, i) => `<div class="proj"><b>${n}</b><button id="wh-${i}" data-act="${go}" ${data} data-t="${e(t)}">Choose</button></div>`;
  show(`<div class="stackd"><h2 id="dt">${title}</h2><p class="soft">${note}</p><div>${C.S.teams.map((t, i) => row(e(t.name), t.id, i)).join('')}${row('Just me, saved in my account', '', 'me')}${device ? row('Only in this browser', 'device', 'device') : ''}</div>${err}<div class="row"><button class="push" data-act="close">Cancel</button></div></div>`) }
// Copies a project online. Its pictures are uploaded first, because the cards point to them.
async function toTeam(tid, p) {
  const ids = [...used({ projects: [p] })].filter(id => PIC.has(id)); if (ids.length > 100) throw new Error(`This project has ${ids.length} pictures, and an online project holds 100.`);
  const id = await C.create(tid, { name: p.name.slice(0, 200), chosen: p.chosen, why: p.why, sample: p.sample }, async put => {
    const to = {}; for (const x of ids) to[x] = await put(await fit(PIC.get(x)));
    return [...LISTS.flatMap(k => p[k].map(x => { const d = dataOf(k, x); if (d.pic && !drawn(d.pic)) d.pic = to[d.pic] || ''; return { kind: k, id: x.id, data: d } })), ...MAPS.flatMap(k => Object.keys(p[k]).filter(i => p[k][i] !== '').map(i => ({ kind: k, id: i, data: { v: p[k][i] } })))] });
  await openTeam(id) }
// Opens the copy that was already started, if there is one, so a team never ends up with two.
async function startOnline(tid, c) {
  await C.loadTeams(); const on = shared(tid ? C.team(tid) : C.S.space, c[1]), here = !tid && !on && db.projects.find(x => x.name === c[1]);
  if (on) await openTeam(on.id); else if (here) { leaveTeam(); db.cur = here.id; tabs = {}; save(); draw() } else await toTeam(tid || await C.mySpace(), clean({ name: c[1], brief: c[3], given: true }));
  if (dlg.open) dlg.close(); goHome(); toast(on ? (tid ? 'Your team already started this one, so here it is.' : 'You already started this one, so here it is.') : here ? 'You began this one in this browser, so here it is.' : tid ? 'Started. Your team can open it now.' : 'Started. It is saved in your account.') }

/* Two people saved the same thing at the same moment: nothing typed is thrown away without asking. */
const getAt = s => { const [a, b] = s.split('.'), p = cur(); return b ? p[a][b] ?? '' : p[a] }, setAt = (p, s, v) => { const [a, b] = s.split('.'); if (b) p[a][b] = v; else p[a] = v };
const same = (a, b) => { const n = s => String(s ?? '').replace(/\r\n?/g, '\n').replace(/^\n/, ''); return n(a) === n(b) };
function textClash(set, mine, who) {
  const f = BOXES.find(x => 'brief.' + x[0] === set);
  show(`<form id="mine" data-set-to="${e(set)}"><h2 id="dt">${f ? f[1] : set === 'why' ? 'Why did you choose it?' : 'Two versions'}</h2><p>${e(who)} changed this while you were writing. Choose what to keep, or combine the two.</p><div><b>Their version</b><p class="soft" style="white-space:pre-wrap">${e(getAt(set)) || '(empty)'}</p></div><label for="a-mine">Your version<textarea id="a-mine" name="mine" maxlength="4000" rows="6">${e(mine)}</textarea></label><div class="row"><button class="go">Use my version</button><button type="button" data-act="close">Keep theirs</button></div></form>`) }
function nextClash() {
  if (dlg.open || !clash.length || !TP) return; const c = clash.shift();
  if (c.kind === 'brief') return textClash('brief.' + c.id, c.data.v, c.who);
  if (MAPS.includes(c.kind)) { toast(c.who + ' changed that first, so that one was kept.'); return nextClash() }
  openForm({ k: c.kind, id: c.id }, c.data, c.deleted ? mate() + ' deleted this card before your change was saved. Save to bring it back with your version, or cancel.' : c.who + ' changed this card just before you did. This is your version. Save it to replace the other one, or cancel to keep the other one.') }
// A teammate's change redraws the page, unless you are in the middle of typing on it.
const typing = () => { const a = document.activeElement; return $('main').contains(a) && (a.tagName === 'SELECT' || a.type !== 'checkbox' && 'defaultValue' in a && a.value !== a.defaultValue) };
function remote() { rebuild(); if (dlg.open && $('thread') && TP && talking) $('thread').innerHTML = talkBox(); if (typing()) later = true; else draw() }
// The short wait lets a click that ended the typing land before the page is redrawn.
document.addEventListener('focusout', () => setTimeout(() => { if (later && !typing()) draw() }, 250));

const SUBMIT = {
  async signin(f) { greet = true; await C.signIn(val(f, 'email'), f.elements.pw.value); dlg.close() },
  async signup(f) { const m = val(f, 'email'); greet = true; if (await C.signUp(val(f, 'name'), m, f.elements.pw.value)) dlg.close(); else say('Check your email', `We sent a link to ${e(m)}. Open it to finish, then sign in here.`) },
  async forgot(f) { await C.forgot(val(f, 'email')); say('Check your email', 'If there is an account with that address, a reset link is on its way.') },
  async newpw(f) { await C.setPassword(f.elements.pw.value); dlg.close(); toast('Password changed') },
  async chpass(f) { await C.changePassword(f.elements.now.value, f.elements.pw.value); dlg.close(); toast('Password changed') },
  async details(f) { await C.saveDetails({ name: val(f, 'name'), title: val(f, 'title'), org: val(f, 'org') }); dlg.close(); rebuild(); draw(); toast('Details saved') },
  async chemail(f) { const m = val(f, 'email'), old = C.S.user.email; if (await C.changeEmail(f.elements.now.value, m)) { dlg.close(); toast('Email changed') } else say('Check your email', `Open the link we sent to ${e(m)}. If a link also arrives at ${e(old)}, open that one too. Until then, keep signing in with ${e(old)}.`) },
  async tjoin(f) { await C.joinTeam(val(f, 'code')); projects(true); toast('You joined the team') },
  async tcreate(f) { teamSettings(await C.createTeam(val(f, 'tname'))) },
  async kcreate(f) { const id = await C.createClass(val(f, 'kname')); dlg.close(); location.hash = 'class/' + id },
  async kjoin(f) { const id = f.dataset.id; await C.joinClass(id, val(f, 'kcode')); rebuild(); draw(); teamSettings(id); toast('You joined the class') },
  async say(f) { await C.comment(talking.k, talking.id, val(f, 'body')); f.reset(); $('thread').lastElementChild?.scrollIntoView({ block: 'nearest' }) },
  async adel(f) { await C.deleteAccount(f.dataset.id, val(f, 'addr')); dlg.close(); await afterDelete('Account deleted.') },
  async mine(f) { const v = f.elements.mine.value; dlg.close(); change(p => setAt(p, f.dataset.setTo, v)) } };
const TEAM_ACT = {
  chmail() { show(`<form id="chemail"><h2 id="dt">Change email</h2><p class="soft">You sign in with this address. We send a link to the new one, and the change happens once you open it.</p>${inp('email', 'New email', 'email', 'autocomplete="email"')}${inp('now', 'Current password', 'password', 'autocomplete="current-password"')}${err}<div class="row"><button class="go">Change email</button><button type="button" data-act="acct">Cancel</button></div></form>`) },
  chpw() { show(`<form id="chpass"><h2 id="dt">Change password</h2>${inp('now', 'Current password', 'password', 'autocomplete="current-password"')}${inp('pw', 'New password <small>At least 8 characters. Don’t reuse one from another site.</small>', 'password', 'minlength="8" autocomplete="new-password"')}${err}<div class="row"><button class="go">Change password</button><button type="button" data-act="acct">Cancel</button></div></form>`) },
  admin() { dlg.close(); if (route() === 'admin') loadAdmin(); else location.hash = 'admin' }, aload(d, b) { b.disabled = true; loadAdmin() }, aclose() { location.hash = 'overview' },
  iask: (d, b) => inDlg(b, async () => { await C.askInstructor(); projects(true); toast('Request sent') }),
  iset: (d, b) => (!d.sure || sure(b, d.sure)) && inDlg(b, async () => { await C.setInstructor(d.id, !!d.v); await loadAdmin(); toast('Saved') }),
  aproj: (d, b) => act(b.closest('td') || b.parentElement, () => adminBox(d.id)), adel: d => accountBox(d.id),
  aphide: (d, b) => (!d.v || sure(b, 'Delete it?')) && inDlg(b, async () => { await C.hideProject(d.id, !!d.v); await loadAdmin(); await adminBox(d.h); toast(d.v ? 'Deleted. You can restore it here.' : 'Restored') }),
  apdel: (d, b) => sure(b, 'For good? This can’t be undone.') && inDlg(b, async () => { await C.deleteProject(d.id); await afterDelete('Deleted for good.', d.h) }),
  athide: (d, b) => (!d.v || sure(b, 'Delete the whole team?')) && inDlg(b, async () => { await C.hideTeam(d.id, !!d.v); dlg.close(); await loadAdmin(); toast(d.v ? 'Team deleted. You can restore it under Deleted teams.' : 'Team restored') }),
  atdel: (d, b) => sure(b, 'For good? This can’t be undone.') && inDlg(b, async () => { await C.deleteTeam(d.id); dlg.close(); await afterDelete('Team deleted for good.') }),
  aclear: (d, b) => sure(b, 'Delete them for good?') && act(b.parentElement, async () => { const n = await C.clearPics(); await loadAdmin(); toast(plural(n, 'picture') + ' deleted') }),
  tlead: (d, b) => sure(b, 'Hand over? You become a member.') && inDlg(b, async () => { await C.makeLeader(d.id, d.m); teamSettings(d.id); toast('The team has a new leader') }),
  talk: d => talk(d.k, d.id), cdone: (d, b) => inDlg(b, () => C.markDone(d.k, d.id, !!d.v)), cdrop: (d, b) => sure(b, 'Delete it?') && inDlg(b, () => C.dropComment(d.id)),
  kopen(d) { dlg.close(); location.hash = 'class/' + d.id }, kload(d, b) { b.disabled = true; loadClass(d.id) },
  kcode: (d, b) => sure(b, 'Stop the old code working?') && inDlg(b, async () => { await C.resetClassCode(d.id); draw(); toast('The old code no longer works. Teams already in the class stay.') }),
  kdel: (d, b) => sure(b, 'Delete this class? Teams keep their work.') && inDlg(b, async () => { await C.deleteClass(d.id); rebuild(); location.hash = 'overview'; draw(); toast('Class deleted') }),
  kout: (d, b) => sure(b, 'Remove this team?') && inDlg(b, async () => { await C.leaveClass(d.id); rebuild(); draw(); toast('Removed. The team keeps its work.') }),
  kleave: (d, b) => sure(b, 'Leave? Your instructor will lose access.') && inDlg(b, async () => { await C.leaveClass(d.id); rebuild(); draw(); teamSettings(d.id) }),
  kcopy(d) { const k = find(C.S.classes, d.id); copy(`Add your team to "${k.name}" in Product Design Studio.\n1. Open ${location.origin + location.pathname} and create an account or sign in.\n2. One person creates a team and shares its join code with teammates. If you already have a team, use it.\n3. That person clicks Projects at the top left, then Team settings, and enters this class code under Join a class: ${k.code}\nWorking alone? Skip steps 2 and 3. Click Projects at the top left, then Settings beside Your online projects, and enter the class code there.\nYour instructor will be able to read everything the team records and comment on it.`) },
  showpw: (d, b) => showPw(b, b.textContent === 'Show'), acct: account, authgo: d => authDialog(d.m), signout: (d, b) => inDlg(b, async () => { await C.signOut(); dlg.close() }),
  topen: (d, b) => inDlg(b, async () => { await openTeam(d.id); dlg.close(); scrollTo(0, 0) }),
  tnew: d => openForm({ tid: d.id }), mnew: (d, b) => inDlg(b, async () => openForm({ tid: await C.mySpace() })), mset: (d, b) => inDlg(b, async () => teamSettings(await C.mySpace())), tset: d => teamSettings(d.id),
  tdel: (d, b) => sure(b, b.closest('#mine') ? 'Delete it?' : 'Delete for the whole team?') && inDlg(b, async () => { await C.setDeleted(d.id, true); if (TP?.id === d.id) { drop(); draw() } projects(true); toast('Deleted. You can restore it in the settings there.') }),
  trest: (d, b) => inDlg(b, async () => { await C.setDeleted(d.id, false); teamSettings(d.t); toast('Restored') }),
  tcode: (d, b) => sure(b, 'Stop the old code working?') && inDlg(b, async () => { await C.resetCode(d.id); teamSettings(d.id); toast('The old code no longer works') }),
  tkick: (d, b) => sure(b, d.sure) && inDlg(b, async () => { await C.removeMember(d.id, d.m); if (TP?.tid === d.id && d.m === C.S.user.id) drop(); else rebuild(); draw(); teamSettings(d.id) }),
  tcopy(d) { const t = C.team(d.id); copy(`Join our team "${t.name}" in Product Design Studio.\n1. Open ${location.origin + location.pathname}\n2. Create an account or sign in.\n3. Click Projects at the top left, then enter this join code: ${t.code}`) },
  copyto(d) { where(`Copy “${e(find(db.projects, d.id).name)}” online`, 'The copy in this browser stays as it is and will not update. In the online copy, every entry is shown as added by you, and votes start again. Pictures are included.', 'copygo', `data-id="${e(d.id)}"`) },
  copygo: (d, b) => inDlg(b, async () => { await toTeam(d.t || await C.mySpace(), find(db.projects, d.id)); dlg.close(); toast(d.t ? 'Copied. Your team can open it now.' : 'Copied. Sign in on any computer to open it.') }),
  chalgo: (d, b) => inDlg(b, () => startOnline(d.t, CHALLENGES.find(x => x[0] === d.w))),
  newgo: (d, b) => d.t === 'device' ? openForm({}) : inDlg(b, async () => openForm({ tid: d.t || await C.mySpace() })) };
async function connect() {
  const c = window.ID_CONFIG; if (window.claude || !c?.url || !c.key || !window.makeCloud) return;
  let role = ''; try { role = JSON.parse(atob(c.key.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role } catch { }
  if (/^sb_secret_/.test(c.key) || role === 'service_role') { $('warn').firstElementChild.textContent = 'Accounts are off: config.js contains a secret key. Replace it with the publishable key, and make a new secret key in Supabase, because this one may have been seen.'; $('warn').hidden = false; return }
  if (!window.supabase) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'; s.integrity = 'sha384-52qrr4g2otI6DO3GY9aVkrMvpcIQmZsUFXzMF3SqV/x7cWDxfdXmNBaNj1lio1MV'; s.crossOrigin = 'anonymous'; s.onload = ok; s.onerror = () => no(new Error('Sign-in could not load')); document.head.append(s) });
  C = window.makeCloud(window.supabase.createClient(c.url, c.key), {
    changed: remote, status: syncText, error: m => toast(m), conflict(x) { clash.push(x); nextClash() },
    picture(id) { for (const b of document.querySelectorAll(`[data-pic="${id}"]`)) b.outerHTML = picture(id, b.dataset.alt) },
    gone() { drop(); if (dlg.open) dlg.close(); draw(); toast('That project was deleted, or is no longer shared with you.') },
    recovery() { show(`<form id="newpw"><h2 id="dt">Choose a new password</h2>${inp('pw', 'New password <small>At least 8 characters</small>', 'password', 'minlength="8" autocomplete="new-password"')}${err}<div class="row"><button class="go">Save password</button></div></form>`) },
    async session() {
      if (!C.S.user) { TP = null; cls = adm = room = null; tundo = []; clash = []; return draw() }
      loadRoom();
      let last = null; try { last = localStorage.getItem(LAST) } catch { } const hello = greet || last === null; greet = false;
      if (last && C.S.every.some(t => t.projects.some(p => p.id === last && !p.deleted))) await openTeam(last, true).catch(x => toast(C.friendly(x)));
      else { if (last === null) remember(''); draw(); if (hello && !['class', 'admin'].includes(route()) && !dlg.open) projects(true) } } });
  draw() }

/* ---------- Copy, download, toast ---------- */
let canSave = !window.claude, downloads = null, tt;
if (window.claude?.use) window.claude.use('downloads').then(d => { if (d) { downloads = d; canSave = true; if (db && !dlg.open && !/TEXTAREA|INPUT|SELECT/.test(document.activeElement?.tagName)) draw() } }).catch(() => { });
const slug = p => p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'project';
async function saveFile(filename, data, type) { try { const b = new Blob([data], { type }); if (downloads) await downloads.save({ filename, data: b }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) } } catch { toast('The file was not saved. Please try again.') } }
async function copy(text) { try { await navigator.clipboard.writeText(text); toast('Copied') } catch { toast('Copying was blocked. Select the text and copy it by hand.') } }
function toast(m, un) { clearTimeout(tt); const t = $('toast'); t.replaceChildren(m); if (un) { const b = document.createElement('button'); b.textContent = 'Undo'; b.dataset.act = un === 1 ? 'undo' : un; t.append(b) } t.hidden = false; (dlg.open ? dlg : document.body).append(t); tt = setTimeout(() => t.hidden = true, 6000) }

/* ---------- Word documents. A .docx file is a zip of XML parts, written here without a library. ---------- */
const wx = s => e(String(s ?? '').replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, ''));
const wr = (t, f = '') => `<w:r>${f ? `<w:rPr>${f}</w:rPr>` : ''}${wx(t).split('\n').map((s, i) => `${i ? '<w:br/>' : ''}<w:t xml:space="preserve">${s}</w:t>`).join('')}</w:r>`;
const wp = (c, st) => `<w:p>${st ? `<w:pPr><w:pStyle w:val="${st}"/></w:pPr>` : ''}${c}</w:p>`, wt = (t, st) => wp(wr(t), st), wl = (l, t) => wp(wr(l + (/[?…]$/.test(l) ? ' ' : ': '), '<w:b/>') + wr(t));
function zip(files) {
  const te = new TextEncoder(), out = [], dir = []; let at = 0, size = 0;
  const crc = b => { let c = -1; for (const x of b) { c ^= x; for (let i = 0; i < 8; i++)c = c >>> 1 ^ (c & 1 ? 0xedb88320 : 0) } return ~c >>> 0 };
  const pack = (...v) => { const b = new Uint8Array(v.reduce((s, x) => s + x[1], 0)), d = new DataView(b.buffer); let o = 0; for (const [x, n] of v) { n === 4 ? d.setUint32(o, x, true) : d.setUint16(o, x, true); o += n } return b };
  for (const [name, body] of files) { const n = te.encode(name), b = typeof body === 'string' ? te.encode(body) : body, h = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc(b), 4], [b.length, 4], [b.length, 4], [n.length, 2], [0, 2]]; out.push(pack([0x04034b50, 4], ...h), n, b); dir.push(pack([0x02014b50, 4], [20, 2], ...h, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]), n); at += 30 + n.length + b.length }
  for (const d of dir) size += d.length;
  const all = [...out, ...dir, pack([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])], r = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of all) { r.set(x, o); o += x.length } return r }
async function docx(phases, p) {
  const media = [], seen = new Map(), W0 = 10080;
  const pic = async (id, alt, wide = 3.2, tall = 3) => { const s = picture(id, ''); if (!s) return ''; if (!seen.has(id)) { const src = drawn(id) ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s) : await picData(id); if (!src) return wt('[Picture not available]'); const j = await toJpeg(src); media.push(Uint8Array.from(atob(j.data.split(',')[1]), c => c.charCodeAt(0))); seen.set(id, { n: media.length, w: j.w, h: j.h }) }
    const i = seen.get(id), k = Math.min(wide / i.w, tall / i.h) * 914400, cx = Math.round(i.w * k), cy = Math.round(i.h * k), no = ++pn;
    return wp(`<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${no}" name="Picture ${no}" descr="${wx(alt)}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${no}" name="Picture ${no}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="img${i.n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`) };
  let pn = 0;
  const tab = (cols, rows, c) => { const sum = cols.reduce((s, x) => s + x[1], 0), w = cols.map(x => Math.floor(x[1] / sum * W0)), cell = (t, i, h) => `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${h ? `<w:shd w:val="clear" w:color="auto" w:fill="${c.slice(1)}"/>` : ''}</w:tcPr>${wp(wr(t, h ? '<w:b/>' : ''))}</w:tc>`;
    return `<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="${w.reduce((a, b) => a + b)}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:cantSplit/><w:tblHeader/></w:trPr>${cols.map((x, i) => cell(x[0], i, 1)).join('')}</w:tr>${rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((x, i) => cell(x, i)).join('')}</w:tr>`).join('')}</w:tbl>${wt('')}` };
  const list = g => wt(g[1], 'Heading3') + g[2].map((x, i) => wt((p.ticks[g[0] + '-' + i] ? '☑ ' : '☐ ') + x)).join('');
  let body = '';
  for (const h of phases) {
    body += wt(h.t, 'Heading1');
    for (const k of h.tools) { const t = T[k], l = k === 'look' ? p.look.filter(x => !isBrand(x)) : t.f ? sorted(k, p) : []; body += wt(t.t, 'Heading2');
      if (k === 'brand') { const q = p.look.filter(x => x.group === 'Brand'); if (!q.length) body += wt('Nothing recorded yet.'); for (const x of q) body += wt(x.credit, 'Heading3') + await pic(x.pic, x.credit) + t.b(x).filter(b => b[1]).map(b => wl(...b)).join(''); continue }
      if (t.form) { body += t.form.map(f => wl(f[1], p.brief[f[0]] || 'Not written yet')).join(''); continue }
      if (k === 'dfm') { body += u.groups(p).map(list).join(''); continue }
      if (k === 'hand') { body += list(HAND[0]); continue }
      if (k === 'matrix') { const c = u.concepts(p), ch = find(p.ideas, p.chosen); body += c.length && p.crit.length ? tab([['Criterion', 2.4], ['Weight', .8], ...c.map(x => [x.title, Math.max(1, 6 / c.length)])], [...p.crit.map(r => [r.name, r.weight, ...c.map(x => p.scores[r.id + '|' + x.id] || '')]), ['Weighted score, out of 100', '', ...c.map(x => score(p, x) + (scored(p, x) ? '' : ' (not finished)'))]], h.c) + (ch ? wl('Chosen', ch.title + '. ' + p.why) : wt('No concept chosen yet.')) : wt('Needs at least one concept and one criterion.'); continue }
      if (!l.length) { body += wt('Nothing recorded yet.'); continue }
      if (t.board) { for (const x of l.filter(x => x.group === 'Whole board')) body += await pic(x.pic, x.text, 6.5, 5) + wt(x.text + (x.credit ? ' (From: ' + x.credit + ')' : '')); for (const g of boardOf(t, l)) { body += wt(g, 'Heading3'); const q = l.filter(x => x.group === g); if (!q.length) body += wt('Nothing recorded yet.'); for (const x of q) body += wt('• ' + x.text + (x.credit ? ' (From: ' + x.credit + ')' : x.from ? ' (' + x.from + ')' : '')) + await pic(x.pic, x.text, 2) } continue }
      if (t.cols) { body += tab(t.cols, l.map(x => t.row(x, p, u)), h.c); for (const x of l) body += await pic(x.pic, t.h(x, p, u)); if (k === 'parts') body += wl('Total cost of parts', '$' + l.reduce((s, x) => s + x.cost * x.qty, 0).toFixed(2) + (l.some(x => x.cost === '') ? ' (some parts have no cost yet)' : '')); continue }
      if (k === 'market' && Object.values(p.axes).some(Boolean)) body += wt(`Map scales: ${p.axes.l || 'left'} to ${p.axes.r || 'right'}, and ${p.axes.b || 'bottom'} to ${p.axes.t || 'top'}, each from 1 to 10.`);
      for (const x of l) body += wt(t.h(x, p, u), 'Heading3') + await pic(x.pic, t.h(x, p, u)) + t.b(x, p, u).filter(b => b[1]).map(b => wl(...b)).join('') + (k === 'market' ? wl('Position', x.x + ' across, ' + x.y + ' up') : '');
      if (k === 'morph') for (const m of ['A', 'B', 'C']) { const g = u.mix(p, m).filter(x => x[1]); if (g.length) body += wl('Mix ' + m, g.map(x => x[1]).join(' + ')) } } }
  const cites = [...new Set(phases.flatMap(h => REFS[h.id].map(r => r[1])))].sort((a, b) => CITE[a][0].localeCompare(CITE[b][0])).map(c => wp(CITE[c][0].split(/<\/?i>/).map((s, i) => s && wr(s, i % 2 ? '<w:i/>' : '')).join('') + (CITE[c][1] ? wr(' ' + CITE[c][1]) : ''))).join('');
  const O = 'http://schemas.openxmlformats.org/', NS = `xmlns:w="${O}wordprocessingml/2006/main" xmlns:r="${O}officeDocument/2006/relationships" xmlns:wp="${O}drawingml/2006/wordprocessingDrawing"`, X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', R = O + 'officeDocument/2006/relationships/', CT = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const st = (id, name, sz, before, lv) => `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="${before}" w:after="80"/>${lv >= 0 ? `<w:outlineLvl w:val="${lv}"/>` : ''}</w:pPr><w:rPr><w:b/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`;
  return zip([
    ['[Content_Types].xml', X + `<Types xmlns="${O}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="${CT}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}styles+xml"/></Types>`],
    ['_rels/.rels', X + `<Relationships xmlns="${O}package/2006/relationships"><Relationship Id="rId1" Type="${R}officeDocument" Target="word/document.xml"/></Relationships>`],
    ['word/_rels/document.xml.rels', X + `<Relationships xmlns="${O}package/2006/relationships"><Relationship Id="rId1" Type="${R}styles" Target="styles.xml"/>${media.map((_, i) => `<Relationship Id="img${i + 1}" Type="${R}image" Target="media/image${i + 1}.jpeg"/>`).join('')}</Relationships>`],
    ['word/styles.xml', X + `<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="100" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:left w:w="108" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>${st('Title', 'Title', 48, 0, -1)}${st('Heading1', 'heading 1', 36, 400, 0)}${st('Heading2', 'heading 2', 28, 260, 1)}${st('Heading3', 'heading 3', 23, 160, 2)}<w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="20"/></w:rPr><w:tblPr><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(x => `<w:${x} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`).join('')}</w:tblBorders></w:tblPr></w:style></w:styles>`],
    ['word/document.xml', X + `<w:document ${NS}><w:body>${wt(p.name, 'Title')}${wl('Team', p.team.join(', '))}${wl('Downloaded', u.nice(day()))}${p.sample ? wt('This is a worked example. Its people, numbers and quotes are made up.') : ''}${body}${wt('References for the methods', 'Heading1')}${cites}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="540" w:footer="540" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ...media.map((m, i) => ['word/media/image' + (i + 1) + '.jpeg', m])]) }

/* ---------- Events ---------- */
const goHome = () => { location.hash = 'overview'; scrollTo(0, 0) };
const ACT = {
  tool: d => open(d.k), add: d => openForm({ k: d.k, g: d.g }), edit: d => openForm({ k: d.k, id: d.id }), close: () => dlg.close(), sched: () => openForm({ sched: 1 }),
  del() { const f = form; dlg.close(); change(p => { p[f.k] = p[f.k].filter(x => x.id !== f.id) }); toast('Deleted', 1) },
  nopic() { $('f-pic').value = ''; $('prev').innerHTML = ''; $('nopic').hidden = true },
  zoom: d => show(`<div class="stackd">${picture(d.id, d.t)}<h2 id="dt" style="font-size:20px">${e(d.t)}</h2><div><button data-act="close" autofocus>Close</button></div></div>`, 1),
  vote: d => change(p => { const x = find(p.ideas, d.id), m = myKey(); if (!x) return; x.votes = x.votes.includes(m) ? x.votes.filter(v => v !== m) : [...x.votes, m] }),
  upboard() { let i = $('boardfile'); if (!i) { i = document.createElement('input'); i.type = 'file'; i.id = 'boardfile'; i.hidden = true; i.accept = 'image/jpeg,image/png,image/webp'; i.onchange = () => { const f = i.files[0]; takeBoard(f); i.value = '' }; document.body.append(i) } i.click() },
  choose: d => change(p => { p.chosen = p.chosen === d.id ? '' : d.id }), prompt() { prompt++; draw() },
  mixnow(d) { mixNow = d.m; draw() }, mix: d => change(p => { const k = mixNow + '|' + d.id; p.combo[k] === d.o ? delete p.combo[k] : p.combo[k] = d.o }),
  tosketch() { const t = u.mix(cur(), mixNow).filter(x => x[1]).map(x => x[0].func + ': ' + x[1]).join('\n'); change(p => p.ideas.push(clean({ ideas: [{ title: 'Mix ' + mixNow, text: t, by: me(), kind: 'Thumbnail' }] }).ideas[0])); toast('Added. Now draw it.') },
  undo() { $('toast').hidden = true;
    if (TP) { const d = tundo.pop(); if (!d) return; const now = snap(TP); if (d.some(x => now.get(x.k) !== x.after)) { draw(); return toast(mate() + ' has changed this since, so it was not undone.') } return send(d.map(x => ({ k: x.k, before: x.after, after: x.before }))) }
    ACT.undol() },
  undol() { if (!undo.length) return; adopt(JSON.parse(undo.pop())); save(); $('toast').hidden = true; draw() },
  ...TEAM_ACT, projects: () => projects(), pnew: () => C?.S.user ? where('Start a blank project', 'Who is it for?', 'newgo', '', 1) : openForm({}), pedit: d => openForm({ id: d.id }),
  // Closing never deletes anything. A project is always open, so closing yours opens a demonstration project, which has no Close button.
  pclose() { if (dlg.open) return; const ok = TP ? TP.ro || C.S.status === 'saved' : stored, online = !!TP; ACT.demo({ w: DEMOS[0][0] }); toast(ok ? 'Project closed. Your work is saved, and it is listed under Projects.' : online ? 'Project closed. Your last changes are still being saved, so keep this page open a moment.' : 'Project closed, but this browser is not saving your work. Reopen it and download a backup.') },
  popen(d) { dlg.close(); leaveTeam(); db.cur = d.id; tabs = {}; save(); draw(); goHome() },
  pdel(d) { dlg.close(); undo.push(JSON.stringify(db)); db.projects = db.projects.filter(p => p.id !== d.id); save(); draw(); toast('Project deleted', 'undol') },
  psample() { const x = db.projects.find(p => isDemo(p, CANNED)); if (x) return ACT.popen({ id: x.id }); dlg.close(); leaveTeam(); change(() => addProject(clean(sample(day)))); goHome() },
  // Opens your copy of a worked example, or makes one. An earlier version filled in only the brief: a copy like that is replaced if nothing was added to it.
  demo(d) { const c = DEMOS.find(x => x[0] === d.w), x = db.projects.find(p => isDemo(p, c[1])); if (x) return ACT.popen({ id: x.id });
    const bare = p => p.name === c[1] && p.given && !p.why && LISTS.every(k => !p[k].length) && BOXES.every(([k]) => p.brief[k] === (c[3][k] || ''));
    leaveTeam(); change(() => { db.projects = db.projects.filter(p => !bare(p)); addProject(clean(c[4](day))) }); goHome() },
  chal(d, b) { if (!C?.S.user) return; const c = CHALLENGES.find(x => x[0] === d.w);
    return C.S.teams.length ? where(`Start “${c[1]}”`, 'Who is it for? If your team has already started it, you will join that copy.', 'chalgo', `data-w="${d.w}"`) : act(b.closest('.card'), () => startOnline('', c)) },
  psave: async () => saveFile(slug(cur()) + '.json', await backup(cur()), 'application/json'), pcopy: async () => copy(await backup(cur())), pimport: () => importText($('paste').value),
  copyr: () => copy($('rep').innerText),
  copyai: () => { const p = cur(), t = $('rep').innerText, names = p.team.join(', '); copy(AIASK + '\n' + (names ? t.replace('\n' + names, () => '\n[Team names left out]') : t)) },
  async word(d, b) { const p = cur(), h = PH.find(x => x.id === d.h); b.disabled = true; try { const f = await docx(h ? [h] : PH, p); await saveFile(slug(p) + '-' + (h ? h.id : 'project') + '.docx', f, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') } catch (x) { toast('The Word file could not be made. ' + x.message) } finally { b.disabled = false } } };
document.addEventListener('click', ev => { const b = ev.target.closest('[data-act]'); if (b) ACT[b.dataset.act]?.(b.dataset, b) });
document.addEventListener('change', ev => { const t = ev.target, s = t.dataset;
  if (t.id === 'me') { db.me = t.value; save(); draw() }
  else if (t.id === 'file' && t.files[0]) t.files[0].text().then(importText);
  else if ('pic' in s) takePic(t.files[0]);
  else if (s.cell) change(p => { t.value === '' ? delete p.scores[s.cell] : p.scores[s.cell] = +t.value });
  else if (s.tick) change(p => { t.checked ? p.ticks[s.tick] = 1 : delete p.ticks[s.tick] });
  // Redrawing here would swallow the click that ended the typing, so only the parts that depend on the text are refreshed.
  else if (s.set) { const now = getAt(s.set); if (same(t.value, now)) return;
    // A teammate changed this text after it was drawn here: ask, rather than replace their words.
    if (TP && !same(now, t.defaultValue)) return textClash(s.set, t.value, mate());
    change(p => setAt(p, s.set, t.value), 1); t.defaultValue = t.value; const p = cur(), h = PH.find(x => x.id === route()); if (h) { const m = document.querySelector('.checks'); if (m) m.innerHTML = h.ck.map((c, j) => `<li>${tick(done(h, p)[j])}<span>${c[0]}</span></li>`).join('') } if (s.set.startsWith('axes')) document.querySelector('.map').outerHTML = map(p).slice(map(p).indexOf('<div class="map">')) } });
addEventListener('hashchange', () => { if (!db) return;   /* still opening: start() draws the right page */ if (dlg.open) dlg.close(); if (route() === 'class') loadClass(location.hash.slice(7)); if (route() === 'admin') loadAdmin(); draw(); scrollTo(0, 0); $('nav-' + route())?.scrollIntoView({ block: 'nearest', inline: 'center' }); $('main').focus({ preventScroll: true }) });
addEventListener('storage', async ev => { if (ev.key === KEY && ev.newValue) { try { const o = JSON.parse(ev.newValue); await loadPics(); if (adopt(o)) { undo = []; if (!dlg.open) draw() } } catch { } } });

async function start(s) {
  await openPics();
  let ok = false; try { ok = adopt(JSON.parse(localStorage.getItem(KEY))) } catch { }
  if (!ok) ok = adopt(s?.db);
  if (!ok) { const p = clean(sample(day)); db = { cur: p.id, me: 'Imani', projects: [p] } }
  tabs = s?.tabs || {}; save(); draw(); $('nav-' + route())?.scrollIntoView({ block: 'nearest', inline: 'center' }); tidyPics();
  if (s?.form) openForm(s.form, s.draft);
  connect().catch(() => toast('Sign-in could not load. You can still work in this browser.')) }
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ db, tabs, form, draft: form && $('form') ? values() : null }));
if (hot?.ready) hot.ready(start); else start(hot?.data);
}
