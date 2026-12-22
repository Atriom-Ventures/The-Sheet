// Daily mode and setup mode (js/mode.js). Setup mode is one switch, in memory only: daily screens show no
// editors, setup mode shows them with its bar under the header on every screen, Done keeps what's typed in an
// open sheet and closes it, a reload opens in daily mode, a view-only key still sees no editors, and a
// [bracket] blank in Lead → Follow-ups turns setup mode on and opens its editor. Made-up data only.
//
// The sweep keeps no list of screens or sheets of its own. From every route it taps every kind of button it
// finds, and every kind in the sheets those open, then checks what's drawn against the one list of setup-only
// actions (SETUP_ONLY) and fields (SETUP_FIELDS) in js/mode.js. A new screen or sheet is swept as soon as a
// button leads to it; a new editor only needs its actions in that list.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone, invPhone } from './lib/fixtures.mjs';

const ME = fileURLToPath(import.meta.url);
const STEPS = [
  ['sweep', 'Every screen and sheet, in daily mode and in setup mode'],
  ['inv', 'A count-only phone'],
  ['done', 'Done keeps what was typed'],
  ['close', 'Closing a sheet in setup mode keeps what was typed, as Done does'],
  ['blanks', 'A [bracket] blank turns setup mode on'],
  ['viewonly', 'A view-only key, in setup mode'],
  ['reload1', 'Setup mode on, with an edit, then the app closes'],
  ['reload2', '…and opens again in daily mode'],
  ['staff', 'A floor pack phone: setup mode can’t turn on, and no screen has an editor'],
  ['preview', 'See it as staff: the same, and the whole phone is untouched']
];

/* The parent runs one child process per part: main.js can only boot once per process. */
if (!process.argv[2]) {
  const out = outDir();
  let bad = 0;
  for (const [mode, title] of STEPS) {
    console.log('\n== ' + title);
    const r = spawnSync(process.execPath, [ME, mode], { stdio: 'inherit', env: Object.assign({}, process.env, { THE_SHEET_TEST_OUT: out }) });
    if (r.status !== 0) bad++;
  }
  process.exit(bad ? 1 : 0);
}

const MODE = process.argv[2];
const T = checker();
const check = T.check;
const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/* ---------- a fake page ----------
   Like the other tests' fakes, plus a sheet whose fields can be typed in: whenever a sheet (or its body) is
   drawn, its inputs, selects, textareas and toggle buttons are read from the markup, and the app's own
   lookups ($('#id'), querySelectorAll) get those, so typing is setting a value and telling app.inputs. */
const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const camel = (s) => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
function attrsOf(s) { const a = {}; for (const m of String(s).matchAll(/([\w:.-]+)(?:\s*=\s*"([^"]*)")?/g)) a[m[1].toLowerCase()] = m[2] == null ? '' : unesc(m[2]); return a; }
const dataOf = (a) => { const d = {}; for (const k of Object.keys(a)) if (k.startsWith('data-')) d[camel(k.slice(5))] = a[k]; return d; };
function classes(init) {
  const s = new Set(String(init || '').split(/\s+/).filter(Boolean));
  return { s, add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c), toggle(c, on) { if (on === undefined ? !s.has(c) : on) s.add(c); else s.delete(c); } };
}
let fieldList = [], fieldsById = new Map(), sheetIds = new Set();
function fieldEl(tag, a, inner) {
  let value = '';
  if (tag === 'textarea') value = unesc(inner || '');
  else if (tag === 'select') {
    const os = [...String(inner || '').matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({ a: attrsOf(m[1]), t: unesc(m[2]) }));
    const o = os.find((x) => 'selected' in x.a) || os[0];
    value = o ? (o.a.value != null ? o.a.value : o.t) : '';
  } else value = a.value || '';
  const at = Object.assign({}, a);
  const type = (a.type || (tag === 'select' ? 'select-one' : tag)).toLowerCase();
  return {
    tagName: tag.toUpperCase(), id: a.id || '', name: a.name || '', type, value, checked: 'checked' in a, disabled: 'disabled' in a, dataset: dataOf(a),
    classList: classes(a.class), style: { setProperty() {} }, innerHTML: inner || '', textContent: '',
    getAttribute: (k) => (k in at ? at[k] : null), setAttribute: (k, v) => { at[k] = String(v); }, removeAttribute: (k) => { delete at[k]; }, hasAttribute: (k) => k in at,
    focus() {}, blur() {}, select() {}, remove() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [],
    closest: (s) => (s === '#tmpl-form' ? {} : null), matches: (s) => s.split(',').some((x) => x.trim().toUpperCase() === tag.toUpperCase())
  };
}
function readSheet(html) {
  fieldList = []; fieldsById = new Map(); sheetIds = new Set([...String(html).matchAll(/\sid="([^"]+)"/g)].map((m) => unesc(m[1])));
  for (const m of String(html).matchAll(/<(input|select|textarea|button)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?/g)) {
    const tag = m[1], a = attrsOf(m[2]);
    if (tag === 'button' && !('aria-pressed' in a)) continue;
    const f = fieldEl(tag, a, m[3]);
    fieldList.push(f);
    if (f.id) fieldsById.set(f.id, f);
  }
}
function matchOne(f, sel) {
  const m = /^(?:#sheet-(?:b|root|f)\s+)?(\w+)?(\.[\w-]+)?(?:\[([\w-]+)(?:="([^"]*)")?\])?$/.exec(sel.trim());
  if (!m || (!m[1] && !m[2] && !m[3])) return false;
  if (m[1] && f.tagName !== m[1].toUpperCase()) return false;
  if (m[2] && !f.classList.contains(m[2].slice(1))) return false;
  if (m[3] && (f.getAttribute(m[3]) == null || (m[4] != null && f.getAttribute(m[3]) !== m[4]))) return false;
  return true;
}
const pick = (sel) => fieldList.filter((f) => String(sel).split(',').some((s) => matchOne(f, s)));
const els = {};
const ROOTS = new Set(['app', 'top-in', 'setup-root', 'banner-root', 'view', 'nav-in', 'sheet-root', 'sheet-b', 'sheet-f', 'sheet-title', 'toast', 'sr-live', 'print-root', 'screen-h', 'print-stamp', 'body', 'html', 'head']);
function mk(id) {
  if (els[id]) return els[id];
  let html = '';
  const e = {
    id, textContent: '', value: '', checked: false, dataset: {}, style: { setProperty() {} }, classList: classes(), inert: false,
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {}, blur() {}, remove() {}, appendChild() {}, addEventListener() {}, contains: () => false, closest: () => null,
    querySelector: (s) => (id === 'sheet-root' && s === '.sheet' && html ? mk('sheet-dialog') : null),
    querySelectorAll: (s) => (id === 'sheet-b' || id === 'sheet-root' ? pick(s) : []),
    get innerHTML() { return html; },
    set innerHTML(v) { html = String(v); if (id === 'sheet-root' || id === 'sheet-b') readSheet(html); }
  };
  return (els[id] = e);
}
const drawn = () => ['top-in', 'setup-root', 'banner-root', 'view', 'nav-in'].map((x) => mk(x).innerHTML).join('');
function lookup(id) {
  if (fieldsById.has(id)) return fieldsById.get(id);
  if (ROOTS.has(id) || sheetIds.has(id) || drawn().includes('id="' + id + '"')) return mk(id);
  return null;
}
const handlers = {};
globalThis.window = globalThis;
globalThis.document = {
  querySelector: (s) => (/^#[\w-]+$/.test(s) ? lookup(s.slice(1)) : pick(s)[0] || null),
  querySelectorAll: (s) => pick(s), getElementById: (id) => lookup(id),
  createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false,
  visibilityState: 'visible', title: '', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); }
};
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.removeEventListener = () => {};
globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.confirm = () => false;
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
const ghCalls = [];
globalThis.fetch = async (u) => { ghCalls.push(String(u)); throw new TypeError('offline'); };
// Anything the app keeps between visits would go through one of these: setup mode must not.
const kept = [];
const store = (name) => ({ setItem: (k, v) => kept.push(name + ' ' + k + '=' + v), getItem: () => null, removeItem() {}, clear() {}, key: () => null, length: 0 });
globalThis.localStorage = store('localStorage'); globalThis.sessionStorage = store('sessionStorage');

/* ---------- the phone ---------- */
const out = outDir();
const MEM_FILE = path.join(out, 'setup-reload-mem.json');
let mem;
if (MODE === 'reload2') { if (!fs.existsSync(MEM_FILE)) { check(false, 'the part before wrote the phone’s storage'); T.done(); } mem = JSON.parse(fs.readFileSync(MEM_FILE, 'utf8')); }
else if (MODE === 'inv') mem = invPhone();
else if (MODE === 'viewonly') { mem = fullPhone({ clash: false }); mem.settings.perm = { book: { push: true }, inv: { push: false }, train: { push: false } }; }
else if (MODE === 'staff') mem = {}; // a phone that isn't set up: it opens a floor pack below
else mem = fullPhone({ clash: false });
// A blank on the assignment sheet too (made up), so every kind of blank is in Follow-ups.
if (MODE === 'blanks') mem.book.local.assignments[0].text += ' [which tray?]';
const name = 'Setup' + MODE.replace(/\W/g, '');
const dir = makePhone(name, out);
globalThis['__mem_' + name] = mem;
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await wait(300);
const { app } = await import(path.join(dir, 'js/app.js'));
const st = await import(path.join(dir, 'js/state.js'));
const { S } = st;
const ui = await import(path.join(dir, 'js/ui.js'));
let M = null;
try { M = await import(path.join(dir, 'js/mode.js')); } catch (e) { /* checked below */ }
check(!!M && Array.isArray(M.SETUP_ONLY) && Array.isArray(M.SETUP_FIELDS) && typeof M.setupOn === 'function' && typeof M.setSetup === 'function', 'the switch is in js/mode.js: setupOn, setSetup and the lists SETUP_ONLY and SETUP_FIELDS');
if (!M) T.done();
/* A floor pack, made on another phone with the sample book (the lead's), for the staff phone to open. */
let packText = '';
if (MODE === 'staff') {
  const maker = makePhone('SetupMaker', out);
  globalThis.__mem_SetupMaker = fullPhone({ clash: false });
  const ms = await import(path.join(maker, 'js/state.js'));
  await ms.load();
  try { packText = JSON.stringify((await import(path.join(maker, 'js/floorpack.js'))).makePack()); } catch (e) { check(false, 'js/floorpack.js makes a pack: ' + e.message); T.done(); }
}

/* ---------- helpers ---------- */
const page = () => ['top-in', 'setup-root', 'banner-root', 'view', 'nav-in', 'sheet-root'].map((x) => mk(x).innerHTML).join('\n');
const view = () => mk('view').innerHTML, sheet = () => mk('sheet-root').innerHTML, bar = () => mk('setup-root').innerHTML;
const hasAct = (html, a) => html.includes('data-act="' + a + '"');
const setupIn = (html) => M.SETUP_ONLY.filter((a) => hasAct(html, a)).concat(M.SETUP_FIELDS.filter((f) => html.includes(f + '=')));
const fake = (data) => ({ dataset: Object.assign({}, data), disabled: false, innerHTML: '', textContent: '', value: '', className: '', classList: classes(), setAttribute() {}, removeAttribute() {}, getAttribute: () => null, hasAttribute: () => false, focus() {}, closest: () => null, contains: () => false });
function act(a, data = {}) {
  const fn = app.acts[a];
  if (!fn) return 'none';
  try { const r = fn(fake(data), { type: 'click', preventDefault() {} }); if (r && r.catch) r.catch(() => {}); } catch (e) { return e; }
  return 'ran';
}
const go = async (h) => { if (ui.isSheetOpen()) ui.closeSheet(true); location.hash = h; await wait(); };
const shut = async () => { if (ui.isSheetOpen()) ui.closeSheet(true); await wait(); };
function type(id, v) {
  const f = fieldsById.get(id); if (!f) return false;
  if (f.type === 'checkbox' || f.type === 'radio') f.checked = !!v; else f.value = v;
  for (const ev of ['input', 'change']) for (const fn of app.inputs) { try { if (fn(f, { type: ev })) break; } catch (e) { /* the page is fake */ } }
  return true;
}
const toast = () => mk('toast').textContent;
function actsIn(html) {
  const out2 = [];
  for (const m of String(html).matchAll(/<(\w+)\b([^>]*\bdata-act="[^"]*"[^>]*)>/g)) { const a = attrsOf(m[2]); out2.push({ act: a['data-act'], data: dataOf(a) }); }
  return out2;
}
const books = () => S.book.local, W = () => S.side.local, P = () => S.plans.local, Mn = () => S.menu.local, K = () => S.packet.local;
function routesOf() {
  const r = ['#now', '#book', '#book/lists', '#book/cards', '#book/sheet', '#book/day', '#count', '#count/stock', '#count/totals', '#count/order', '#count/history', '#count/items', '#lead', '#lead/floor', '#lead/msgs', '#lead/train', '#lead/wins', '#lead/printed', '#lead/asks', '#lead/crew', '#lead/signoffs', '#book/howto', '#book/day/jobs', '#book/sidework/checklists', '#book/day/checklists', '#more/printed', '#more', '#quick', '#book/maps', '#book/allergens', '#book/allergens/preview', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan', '#book/packet'];
  if (S.book.local) (books().lists || []).forEach((l) => r.push('#book/list/' + l.id));
  if (S.plans.local) (P().versions || []).forEach((v) => (v.rooms || []).forEach((rm) => r.push('#book/map/' + v.id + '/' + rm.id)));
  if (S.packet.local) (K().cards || []).forEach((c) => r.push('#book/packet/' + c.id, '#book/packet/' + c.id + '/pages'));
  return r;
}
/* Taps every kind of button on every screen reached, and every kind in the sheets they open. `see(where, html)`
   is told about each screen and sheet; buttons that leave the app or start setup mode aren't tapped. */
const NO_TAP = new Set(['setup-on', 'setup-done', 'book-blank', 'sw-blank', 'pk-blank', 'erase', 'import', 'backup-share', 'sync-now', 'conn-save', 'conn-forget', 'check-update', 'sheet-close', 'update-reload', 'quick-note', 'pack-make', 'pack-open', 'pack-preview', 'preview-done']);
async function crawl(start, see, keepOn, stay = () => true) {
  const queue = start.slice(), seen = new Set(), tried = new Set();
  let n = 0;
  const after = async (where) => {
    await wait();
    if (keepOn && !M.setupOn()) M.setSetup(true); // a crawl in setup mode stays in it
    const h = location.hash;
    if (!stay(h)) return; // a tap that left the screens being swept
    if (!seen.has(h) && !queue.includes(h)) queue.push(h);
    see(where, page()); n++;
  };
  while (queue.length) {
    const h = queue.shift();
    if (seen.has(h)) continue;
    seen.add(h);
    await go(h); see(h, page()); n++;
    for (const a of actsIn(view() + mk('banner-root').innerHTML)) {
      if (a.act === 'go' || a.act === 'tab') { const to = a.act === 'tab' ? '#' + a.data.id : a.data.id; if (to && to.startsWith('#') && !to.startsWith('#setup=') && stay(to) && !seen.has(to) && !queue.includes(to)) queue.push(to); continue; }
      const key = h + '|' + a.act + '|' + (a.data.kind || '') + '|' + (a.data.what || '');
      if (NO_TAP.has(a.act) || tried.has(key)) continue;
      tried.add(key);
      await go(h);
      act(a.act, a.data);
      await after(h + ' → ' + a.act);
      if (!ui.isSheetOpen()) continue;
      // One level into the sheet it opened.
      const inSheet = actsIn(sheet());
      for (const b of inSheet) {
        const k2 = 'sheet|' + a.act + '|' + b.act + '|' + (b.data.kind || '');
        if (NO_TAP.has(b.act) || b.act === 'go' || b.act === 'tab' || tried.has(k2)) continue;
        tried.add(k2);
        await go(h); act(a.act, a.data); await wait();
        if (!ui.isSheetOpen()) continue;
        act(b.act, b.data);
        await after(h + ' → ' + a.act + ' → ' + b.act);
      }
      await shut();
    }
  }
  return { routes: seen.size, drawn: n };
}

/* ======================================================================== */
if (MODE === 'sweep' || MODE === 'inv') {
  const full = MODE === 'sweep';
  console.log('\n1. Daily mode: no setup-only action or field anywhere');
  check(!M.setupOn() && bar() === '', 'the app opens in daily mode, with no bar');
  const leaks = [], turnedOn = [], broke = [];
  const r1 = await crawl(routesOf(), (where, html) => {
    const s = setupIn(html);
    if (s.length) leaks.push(where + ': ' + s.join(', '));
    if (M.setupOn()) { turnedOn.push(where); M.setSetup(false); }
    if (/Something went wrong/.test(html)) broke.push(where);
  }, false);
  check(r1.routes >= (full ? 40 : 6) && r1.drawn > (full ? 200 : 40), 'swept ' + r1.routes + ' screens and ' + r1.drawn + ' states of them and their sheets');
  check(leaks.length === 0, 'none of them draws a setup-only action or field' + (leaks.length ? ': ' + leaks.slice(0, 6).join(' | ') : ''));
  check(turnedOn.length === 0, 'no daily button turns setup mode on' + (turnedOn.length ? ': ' + turnedOn.slice(0, 4).join(', ') : ''));
  check(broke.length === 0, 'no screen fell over' + (broke.length ? ': ' + broke.slice(0, 4).join(', ') : ''));
  if (full) {
    await go('#book');
    check(!hasAct(page(), 'edit-toggle') && !app.acts['edit-toggle'], 'Book has no Edit button any more, in daily mode…');
  }

  console.log('\n2. More → Setup mode');
  await go('#more');
  const more = view(), first = more.indexOf('<section'), panel = more.slice(first, more.indexOf('</section>', first));
  check(first >= 0 && />Setup mode</.test(panel) && hasAct(panel, 'setup-on') && /Turn on setup mode/.test(panel), 'the first panel on More is Setup mode, with Turn on setup mode');
  check(full ? /checklists/.test(panel) : /inventory items/.test(panel) && !/checklists/.test(panel), 'it says what setup mode is for, on this phone (' + (full ? 'the full app' : 'inventory only') + ')');
  act('setup-on'); await wait();
  check(M.setupOn() && mk('body').classList.contains('setup'), 'Turn on setup mode turns it on');
  check(hasAct(bar(), 'setup-done') && /Setup mode/.test(bar()) && /Changes save as you go/.test(bar()), 'the bar is under the header: Setup mode · Changes save as you go · Done');
  check(/Setup mode is on/.test(view()) && hasAct(view(), 'setup-done') && !hasAct(view(), 'setup-on'), 'the panel says it’s on, with a way to turn it off');
  const tabs = full ? ['#now', '#book', '#count', '#count/stock', '#lead', '#more', '#book/sidework', '#lead/train', '#quick'] : ['#count', '#count/stock', '#count/items', '#more'];
  const noBar = [];
  for (const h of tabs) { await go(h); if (!M.setupOn() || !hasAct(bar(), 'setup-done')) noBar.push(h); }
  check(noBar.length === 0, 'it stays on from tab to tab, with the bar on every screen' + (noBar.length ? ': not on ' + noBar.join(', ') : ''));

  console.log('\n3. Setup mode: every setup-only action and field is there');
  const found = new Set(), lost = [];
  const see = (where, html) => { setupIn(html).forEach((x) => found.add(x)); if (/Something went wrong/.test(html)) lost.push(where); };
  const r2 = await crawl(routesOf(), see, true);
  // States a tap or two deeper than the sweep goes, drawn on purpose.
  const look = async (h, fn) => { await go(h); if (fn) { await fn(); await wait(); } see(h + ' (by hand)', page()); };
  if (full) {
    const W0 = W(), wk = (W0.tasks || []).find((t) => t.freq === 'weekly' || t.freq === 'days'), bk = (W0.tasks || []).find((t) => Array.isArray(t.backups) && t.backups.length);
    if (wk) await look('#book/sidework', () => act('sw-task', { id: wk.id }));
    if (bk) await look('#book/sidework', () => act('sw-task', { id: bk.id }));
    await look('#book/sidework', () => { act('sw-task', { id: W0.tasks[0].id }); act('sw-del', { armed: '1' }); });
    const v0 = P().versions.find((v) => v.id === P().live) || P().versions[0], other = P().versions.find((v) => v.id !== v0.id);
    await look('#book/map/' + v0.id + '/' + v0.rooms[0].id, () => { act('map-walls'); act('map-corner', { id: '1' }); });
    if (other) await look('#book/maps', () => act('map-ver', { id: other.id }));
    const plans0 = S.plans.local; S.plans.local = { schema: 1, updated: null, live: null, versions: [] };
    await look('#book/maps'); S.plans.local = plans0;
    const menu0 = S.menu.local; S.menu.local = null;
    await look('#book/allergens'); S.menu.local = menu0;
    const c3 = await import(path.join(dir, 'js/card3.js'));
    c3.setStamp(Mn(), 'Chef', st.S.day.date, 'AA');
    S.conflicts = [{ id: 'cfm', key: 'menu', file: 'card3.json', at: new Date().toISOString(), review: false, who: '', path: '.rows[' + Mn().rows[0].id + '].allergens', kept: 'both', ours: [], theirs: [] }];
    await look('#book/allergens', () => act('c3-stamp'));
    const refRow = Mn().rows.find((x) => Array.isArray(x.with) && x.with.length || Array.isArray(x.parts) && x.parts.length);
    if (refRow) await look('#book/allergens', () => act('c3-row', { id: refRow.id }));
    S.conflicts = [];
    const pkm = await import(path.join(dir, 'js/packet.js'));
    const pc = K().cards[0];
    pkm.approve(pc.id, 'Sam', st.S.day.date);
    await look('#book/packet/' + pc.id);
    const listBlock = pkm.cards().flatMap((c) => c.sides.front.concat(c.sides.back)).find((b) => pkm.KINDS[b.kind].fields.some((f) => f.type === 'list'));
    if (listBlock) await look('#book/packet/' + pc.id, () => act('pk-block', { id: listBlock.id }));
    await look('#book/packet/' + pc.id, () => { const b = pc.sides.front[0]; act('pk-block', { id: b.id }); act('pk-del', { armed: '1' }); });
  }
  S.inv.local.cats.push({ id: 'cat-none', name: 'Nothing here yet' });
  await look('#count/items');
  const multi = S.inv.local.lines.find((l) => l.products.length > 1);
  if (multi) await look('#count/items', () => act('item-open', { id: multi.id }));
  const want = full ? M.SETUP_ONLY.concat(M.SETUP_FIELDS) : ['item-add', 'item-del', 'item-freq', 'inv-how', 'pc-step', 'prod-add', 'prod-del', 'cat-new', 'cat-rename', 'cat-save', 'cat-del', 'hist-del', 'data-ie', 'data-pe', 'data-pmove', 'data-pref'];
  const missing = want.filter((x) => !found.has(x));
  check(M.setupOn() && r2.routes >= (full ? 40 : 6), 'swept ' + r2.routes + ' screens and ' + r2.drawn + ' states in setup mode');
  check(missing.length === 0, (full ? 'all ' + M.SETUP_ONLY.length + ' setup-only actions and ' + M.SETUP_FIELDS.length + ' fields show up' : 'every inventory editor shows up') + (missing.length ? ': never drawn: ' + missing.join(', ') : ''));
  check(lost.length === 0, 'no screen fell over' + (lost.length ? ': ' + lost.slice(0, 4).join(', ') : ''));
  if (full) {
    await go('#book');
    check(!hasAct(page(), 'edit-toggle'), '…and none in setup mode either');
    await go('#book/cards'); act('open-card', { id: books().cards[0].id }); await wait();
    check(hasAct(sheet(), 'setup-done') && /setup-over/.test(sheet()), 'with a sheet open, the bar is drawn over its backdrop too, so Done stays in reach');
    await shut();
  }

  console.log('\n4. Done turns it off; a setup-only button left on screen does nothing');
  await go(full ? '#book/cards' : '#count/items');
  act('setup-done'); await wait();
  check(!M.setupOn() && bar() === '' && !mk('body').classList.contains('setup') && setupIn(page()).length === 0, 'Done: back in daily mode, no bar, no editors');
  await shut();
  act(full ? 'card-new' : 'cat-new'); await wait();
  check(!ui.isSheetOpen(), 'a setup-only action does nothing in daily mode, even when called directly');
  check(kept.length === 0 && !JSON.stringify(S.settings).includes('setupOn') && !/"setup(Mode)?"\s*:/.test(JSON.stringify(globalThis['__mem_' + name])), 'nothing about setup mode was saved anywhere' + (kept.length ? ': ' + kept.join(', ') : ''));
  if (full) {
    // A delete in setup mode leaves an Undo on the screen; Done on that same screen takes it away too.
    const pkm = await import(path.join(dir, 'js/packet.js')), pc = pkm.cards()[0], blk = pc.sides.front[0];
    M.setSetup(true); await go('#book/packet/' + pc.id);
    act('pk-block', { id: blk.id }); act('pk-del', { armed: '1' }); await wait();
    const u1 = hasAct(view(), 'pk-undo');
    act('setup-done'); await wait();
    check(u1 && !hasAct(page(), 'pk-undo') && setupIn(page()).length === 0, 'a packet block deleted in setup mode shows Undo; Done on that screen takes it away');
    M.setSetup(true); await go('#book/sidework');
    act('sw-task', { id: W().tasks[0].id }); act('sw-del', { armed: '1' }); await wait();
    const u2 = hasAct(view(), 'sw-undo');
    act('setup-done'); await wait();
    check(u2 && !hasAct(page(), 'sw-undo') && setupIn(page()).length === 0, '…and so does a sidework task’s');
  }
}

/* ======================================================================== */
if (MODE === 'done') {
  const card0 = books().cards[0];
  console.log('\n1. A sheet that edits a copy (a card): Done saves it, as its Save does');
  M.setSetup(true);
  await go('#book/cards'); act('card-edit', { id: card0.id }); await wait();
  check(ui.isSheetOpen() && hasAct(sheet(), 'card-save'), 'the card’s editor is open');
  type('ce-title', 'Retitled in setup'); type('ce-steps', 'First step\nA step typed just now');
  act('setup-done'); await wait();
  const c1 = books().cards.find((c) => c.id === card0.id);
  check(c1.title === 'Retitled in setup' && c1.steps.join('|') === 'First step|A step typed just now', 'what was typed is saved: ' + c1.title + ' / ' + c1.steps.join(', '));
  check(!ui.isSheetOpen() && !M.setupOn() && bar() === '', 'the sheet is closed and setup mode is off');
  check(/Saved/.test(toast()), 'and it says so (' + toast() + ')');

  console.log('\n2. A sheet that writes field by field (a sidework task)');
  M.setSetup(true);
  const t0 = W().tasks[0];
  await go('#book/sidework'); act('sw-task', { id: t0.id }); await wait();
  type('sw-t-name', 'Renamed in setup'); type('sw-t-note', 'Typed, not saved yet');
  act('setup-done'); await wait();
  const t1 = W().tasks.find((t) => t.id === t0.id);
  check(t1.name === 'Renamed in setup' && t1.note === 'Typed, not saved yet' && !ui.isSheetOpen() && !M.setupOn(), 'the task keeps what was typed: ' + t1.name + ' / ' + t1.note);

  console.log('\n3. The allergen card: a row typed into, then Done');
  M.setSetup(true);
  const c3 = await import(path.join(dir, 'js/card3.js'));
  c3.setStamp(Mn(), 'Chef', S.day.date, 'AA');
  const row0 = Mn().rows[0];
  await go('#book/allergens'); act('c3-row', { id: row0.id }); await wait();
  check(hasAct(sheet(), 'c3-row-save'), 'its editor is open');
  type('c3-check', 'Ask about the sauce');
  act('setup-done'); await wait();
  const row1 = Mn().rows.find((x) => x.id === row0.id);
  check(row1.check === 'Ask about the sauce' && !ui.isSheetOpen(), 'the row keeps what was typed');
  check(!c3.isChecked(Mn()), 'and, as with any change to a row, the card goes back to a draft for the kitchen to check');

  console.log('\n4. A sheet that saves as you type (an item’s panel in Count)');
  M.setSetup(true);
  const ln = S.inv.local.lines[0];
  await go('#count/items'); act('item-open', { id: ln.id }); await wait();
  check(!!fieldsById.get('ie-note-' + ln.id), 'the item’s panel is open, with its fields');
  type('ie-note-' + ln.id, 'Typed a moment ago');
  act('setup-done'); await wait();
  check(S.inv.local.lines.find((l) => l.id === ln.id).note === 'Typed a moment ago' && !ui.isSheetOpen() && !M.setupOn(), 'the note typed just before Done is saved');

  console.log('\n5. Nothing typed: Done just closes it, and writes nothing');
  M.setSetup(true);
  const before = JSON.stringify(S.book.local);
  await go('#book/cards'); act('card-edit', { id: books().cards[1].id }); await wait();
  act('setup-done'); await wait();
  check(!ui.isSheetOpen() && !M.setupOn() && JSON.stringify(S.book.local) === before, 'closed, off, and the book is exactly as it was');
  M.setSetup(true);
  await go('#book/cards'); act('card-new'); await wait();
  act('setup-done'); await wait();
  check(!ui.isSheetOpen() && !M.setupOn() && books().cards.length === JSON.parse(before).cards.length, 'an empty new card closes without being added');

  console.log('\n6. What was typed can’t be saved as it is: Done leaves it open, and nothing is lost');
  M.setSetup(true);
  await go('#book/cards'); act('card-new'); await wait();
  type('ce-why', 'A reason, but no title yet');
  act('setup-done'); await wait();
  check(ui.isSheetOpen() && M.setupOn() && fieldsById.get('ce-why').value === 'A reason, but no title yet', 'the sheet stays open, setup mode stays on, and the typing is still there');
  check(/title/i.test(toast()), 'the card’s own message says what’s missing (' + toast() + ')');
  type('ce-title', 'Now with a title');
  act('setup-done'); await wait();
  check(books().cards.some((c) => c.title === 'Now with a title' && c.why === 'A reason, but no title yet') && !M.setupOn(), 'with a title added, Done saves it and turns setup mode off');

  console.log('\n7. A sheet that decides something (approving a packet card) is never decided by Done');
  M.setSetup(true);
  const pkm = await import(path.join(dir, 'js/packet.js'));
  const pc = K().cards[0];
  await go('#book/packet/' + pc.id); act('pk-approve', { id: pc.id }); await wait();
  type('pk-ap-name', 'Sam');
  act('setup-done'); await wait();
  check(ui.isSheetOpen() && M.setupOn() && !pkm.isApproved(pc.id) && fieldsById.get('pk-ap-name').value === 'Sam', 'with a name typed in, it stays open: not approved, and the name is still there');
  await shut();
  act('pk-approve', { id: pc.id }); await wait();
  act('setup-done'); await wait();
  check(!ui.isSheetOpen() && !M.setupOn() && !pkm.isApproved(pc.id), 'untouched, Done closes it, and nothing is approved');

  console.log('\n8. More of the editors');
  M.setSetup(true);
  const blk = pc.sides.front.find((b) => pkm.KINDS[b.kind].fields.some((f) => f.type === 'text'));
  const tf = blk && pkm.KINDS[blk.kind].fields.find((f) => f.type === 'text');
  if (blk) {
    await go('#book/packet/' + pc.id); act('pk-block', { id: blk.id }); await wait();
    type('pk-f-' + tf.key, 'Typed into a block');
    act('setup-done'); await wait();
    check(pkm.findBlock(blk.id).block[tf.key] === 'Typed into a block' && !ui.isSheetOpen(), 'a packet block keeps what was typed (' + tf.key + ')');
  }
  M.setSetup(true);
  const v0 = P().versions.find((v) => v.id === P().live) || P().versions[0];
  await go('#book/map/' + v0.id + '/' + v0.rooms[0].id); act('map-room-edit'); await wait();
  type('mr-cnote', 'Closed until the paint dries');
  act('setup-done'); await wait();
  check(P().versions.find((v) => v.id === v0.id).rooms[0].closedNote === 'Closed until the paint dries' && !ui.isSheetOpen(), 'a floor plan room keeps what was typed');
  M.setSetup(true);
  const f0 = S.state.local.follow[0];
  await go('#lead'); act('ask-edit', { id: f0.id }); await wait();
  type('ae2-text', 'A follow-up reworded');
  act('setup-done'); await wait();
  check(S.state.local.follow.find((f) => f.id === f0.id).text === 'A follow-up reworded' && !ui.isSheetOpen(), 'a follow-up being edited (a daily sheet) keeps what was typed too');
  M.setSetup(true);
  await go('#now'); act('notes'); await wait();
  const n0 = S.shift.notes.length;
  type('note-text', 'A note not added yet');
  act('setup-done'); await wait();
  check(S.shift.notes.length === n0 + 1 && !ui.isSheetOpen() && !M.setupOn(), 'shift notes: an unfinished note is added, as closing the sheet always does');

  console.log('\n9. A change made with the sheet’s own buttons, and nothing typed, is kept too');
  // These sheets show the change as a list of names with buttons beside them: no field holds it.
  const posIds = W().positions.map((p) => p.id);
  const tb = W().tasks.find((t) => Array.isArray(t.backups) && t.backups.length && posIds.some((p) => p !== t.pos && !t.backups.includes(p)));
  const addBk = posIds.find((p) => p !== tb.pos && !tb.backups.includes(p)), bk0 = tb.backups.slice();
  M.setSetup(true);
  await go('#book/sidework'); act('sw-task', { id: tb.id }); await wait();
  type('sw-t-bk', addBk); await wait();
  act('setup-done'); await wait();
  const tb1 = W().tasks.find((t) => t.id === tb.id);
  check(JSON.stringify(tb1.backups) === JSON.stringify(bk0.concat([addBk])) && !ui.isSheetOpen() && !M.setupOn(), 'a sidework task: a backup added, then Done, keeps it (' + tb1.backups.join(', ') + ')');
  M.setSetup(true);
  await go('#book/sidework'); act('sw-task', { id: tb.id }); await wait();
  act('sw-bk', { i: '0', d: '0' }); await wait();
  act('setup-done'); await wait();
  const tb2 = W().tasks.find((t) => t.id === tb.id);
  check(JSON.stringify(tb2.backups) === JSON.stringify(bk0.slice(1).concat([addBk])) && !ui.isSheetOpen(), '…and a backup taken off, then Done, stays off (' + tb2.backups.join(', ') + ')');
  const rowsNow = () => Mn().rows;
  const plainRow = rowsNow().find((r) => r.kind !== 'extra' && !(Array.isArray(r.with) && r.with.length));
  const extra = rowsNow().find((r) => r.kind === 'extra' && r.id !== plainRow.id);
  M.setSetup(true);
  await go('#book/allergens'); act('c3-row', { id: plainRow.id }); await wait();
  type('c3-with-pick', extra.id); act('c3-ref-add', { key: 'with' }); await wait();
  check(ui.isSheetOpen() && sheet().includes('>' + extra.name), 'an allergen row: a row added under “Goes out with” shows in its editor');
  act('setup-done'); await wait();
  const pr1 = rowsNow().find((r) => r.id === plainRow.id);
  check(Array.isArray(pr1.with) && pr1.with.some((x) => x && x.ref === extra.id) && !ui.isSheetOpen() && !M.setupOn(), '…and Done keeps it, so its allergens go out with the row on the card');
  const withTwo = rowsNow().find((r) => Array.isArray(r.with) && r.with.length > 1), n2 = withTwo.with.length, gone = JSON.stringify(withTwo.with[n2 - 1]);
  M.setSetup(true);
  await go('#book/allergens'); act('c3-row', { id: withTwo.id }); await wait();
  act('c3-ref-del', { key: 'with', id: String(n2 - 1) }); await wait();
  act('setup-done'); await wait();
  const pr2 = rowsNow().find((r) => r.id === withTwo.id);
  check(pr2.with.length === n2 - 1 && !pr2.with.some((x) => JSON.stringify(x) === gone) && !ui.isSheetOpen(), '…and one taken off, then Done, stays off');
  // A diet box picked with its own buttons, and a word tapped in: nothing typed, and Done keeps both.
  const blankBox = rowsNow().find((r) => r.kind !== 'extra' && !r.daily && r.veg !== 'opt' && Array.isArray(r.meals) && r.meals.length && !(r.allergens || []).some((e) => e && (e.a === 'fish' || e.a === 'shellfish')));
  M.setSetup(true);
  await go('#book/allergens'); act('c3-row', { id: blankBox.id }); await wait();
  act('c3-diet', { k: 'veg', id: 'opt' }); await wait();
  const redrawn = mk('sheet-b').innerHTML; // the sheet draws its body again (setSheetBody)
  const tap = (redrawn.match(/data-act="c3-word" data-k="veg" data-w="([^"]+)"/) || [])[1];
  check(!!tap && /id="c3-vegHow"/.test(redrawn), 'an allergen row: “Ask for it” on a diet box opens its words, with taps');
  act('c3-word', { k: 'veg', w: unesc(tap || '') }); await wait();
  act('setup-done'); await wait();
  const pr3 = rowsNow().find((r) => r.id === blankBox.id);
  check(pr3.veg === 'opt' && pr3.vegHow === unesc(tap || '') && !ui.isSheetOpen() && !M.setupOn(), '…and Done keeps the box and the word tapped in (' + pr3.veg + ': ' + pr3.vegHow + ')');
  M.setSetup(true);
  await go('#book/allergens'); act('c3-row', { id: blankBox.id }); await wait();
  const gf0 = JSON.stringify(rowsNow().find((r) => r.id === blankBox.id).gf);
  act('c3-diet', { k: 'gf', id: 'opt' }); await wait();
  act('setup-done'); await wait();
  check(ui.isSheetOpen() && M.setupOn() && JSON.stringify(rowsNow().find((r) => r.id === blankBox.id).gf) === gf0 && /needs the words/.test(toast()), '…but Done on “Ask for it” with no words saves nothing and stays open, saying why: a box can’t promise without its condition');
  await shut();

  console.log('\n10. Screen readers reach Done inside the open sheet, and focus lands somewhere after it');
  // The element with role="dialog" and aria-modal holds everything a screen reader can reach while a sheet is
  // open (TalkBack and VoiceOver skip what's outside it). Its markup: from its tag to the end of its element.
  const dialogOf = (html) => {
    const m = /<(\w+)\b[^>]*\brole="dialog"[^>]*>/.exec(html); if (!m) return '';
    let depth = 0; const re = new RegExp('<(/?)' + m[1] + '\\b[^>]*>', 'g'); re.lastIndex = m.index;
    for (let t; (t = re.exec(html));) { depth += t[1] ? -1 : 1; if (!depth) return html.slice(m.index, re.lastIndex); }
    return html.slice(m.index);
  };
  M.setSetup(true);
  await go('#book/howto'); act('card-edit', { id: books().cards[0].id }); await wait();
  let dlg = dialogOf(sheet());
  check((sheet().match(/role="dialog"/g) || []).length === 1 && /aria-modal="true"/.test(dlg.slice(0, dlg.indexOf('>'))) && /aria-labelledby="sheet-title"/.test(dlg.slice(0, dlg.indexOf('>'))), 'an editor in setup mode is one modal dialog, named by its title');
  check(/class="setup-bar setup-over"/.test(dlg) && hasAct(dlg, 'setup-done') && /id="sheet-title"/.test(dlg) && hasAct(dlg, 'card-save'), 'the bar’s Done is inside it, with the sheet’s title and its fields');
  check(sheet().indexOf('setup-over') > sheet().indexOf('class="backdrop"') && sheet().indexOf('setup-over') < sheet().search(/class="sheet[\s"]/), 'the bar comes first in reading order, after the backdrop (hidden from screen readers) and before the sheet');
  let focused = '';
  mk('screen-h').focus = () => { focused = 'screen-h'; };
  type('ce-title', 'Saved, then focus moves');
  act('setup-done'); await wait();
  check(!ui.isSheetOpen() && !M.setupOn() && focused === 'screen-h', 'after Done, focus moves to the screen’s heading instead of falling to the page');
  M.setSetup(true); await go('#book/howto'); focused = '';
  act('setup-done'); await wait();
  check(!M.setupOn() && focused === 'screen-h', '…with no sheet open too: the bar it was on is gone');
  M.setSetup(false); await go('#book/howto'); act('open-card', { id: books().cards[0].id }); await wait();
  dlg = dialogOf(sheet());
  check((sheet().match(/role="dialog"/g) || []).length === 1 && /^<div class="sheet\b/.test(dlg) && !/setup-over/.test(sheet()), 'in daily mode a sheet is the dialog, as before, with no bar over it');
  await shut();
  check(errors.filter((e) => !/offline|clipboard|getBoundingClientRect/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}

/* ======================================================================== */
if (MODE === 'close') {
  // Closing by hand, the ways a phone does it: a tap on the dimmed background or the sheet's close button (both
  // data-act="sheet-close", through the page's own click handler), Escape, and Android's Back (popstate).
  const tap = (a) => { const el = { dataset: { act: a }, disabled: false }; (handlers['doc:click'] || []).forEach((f) => f({ target: { closest: (s) => (s === '[data-act]' ? el : null) }, preventDefault() {} })); };
  const pushes = [];
  history.pushState = (s) => { pushes.push(s); };
  const back = () => (handlers['win:popstate'] || []).forEach((f) => f({ state: null }));
  const escKey = () => (handlers['doc:keydown'] || []).forEach((f) => f({ key: 'Escape', target: {}, preventDefault() {} }));
  const card0 = books().cards[0], card1 = books().cards[1];

  console.log('\n1. A sheet that edits a copy (a card), closed three ways in setup mode: each keeps what was typed');
  for (const [how, close] of [['a tap on the dimmed background', () => tap('sheet-close')], ['Escape', escKey], ['Android’s Back', back]]) {
    M.setSetup(true);
    await go('#book/howto'); act('card-edit', { id: card0.id }); await wait();
    type('ce-title', 'Kept by ' + how);
    pushes.length = 0;
    close(); await wait();
    const c = books().cards.find((x) => x.id === card0.id);
    check(c.title === 'Kept by ' + how && !ui.isSheetOpen(), how + ': saved the way its Save does, and closed (' + c.title + ')');
    check(M.setupOn() && hasAct(bar(), 'setup-done'), '   …setup mode stays on: closing a sheet isn’t Done');
    if (how === 'Android’s Back') check(pushes.length === 0, '   …and Back leaves no extra step in the history');
  }
  M.setSetup(true);
  const before = JSON.stringify(S.book.local);
  await go('#book/howto'); act('card-edit', { id: card1.id }); await wait();
  tap('sheet-close'); await wait();
  check(!ui.isSheetOpen() && JSON.stringify(S.book.local) === before, 'nothing typed: it just closes, and writes nothing');

  console.log('\n2. What’s typed can’t be saved as it is: the sheet stays open, with its message, and nothing is lost');
  await go('#book/howto'); act('card-new'); await wait();
  type('ce-why', 'A reason, but no title yet');
  tap('sheet-close'); await wait();
  check(ui.isSheetOpen() && fieldsById.get('ce-why').value === 'A reason, but no title yet' && /title/i.test(toast()), 'a tap outside: still open, the typing still there, and the card says what’s missing (' + toast() + ')');
  pushes.length = 0; back(); await wait();
  check(ui.isSheetOpen() && pushes.length === 1 && pushes[0] && pushes[0].sheet === true, 'Back: still open, and its step goes back into the history, so the next Back works too');
  pushes.length = 0; back(); await wait();
  check(ui.isSheetOpen() && pushes.length === 1, '…and the next Back says the same again');
  type('ce-title', 'Titled after two Backs');
  back(); await wait();
  check(!ui.isSheetOpen() && books().cards.some((c) => c.title === 'Titled after two Backs' && c.why === 'A reason, but no title yet'), 'with a title added, Back saves it and closes');

  console.log('\n3. The allergen card: a kept change goes through the card’s own Save (the merge, and Kitchen checked)');
  const c3 = await import(path.join(dir, 'js/card3.js'));
  const row0 = Mn().rows.find((r) => Array.isArray(r.allergens) && r.allergens.length && !r.allergens.some((e) => e.a === 'sesame'));
  const had = row0.allergens.map((e) => e.a);
  c3.setStamp(Mn(), 'Chef', S.day.date, 'AA');
  check(c3.isChecked(Mn()), 'the card starts checked by the kitchen');
  await go('#book/allergens'); act('c3-row', { id: row0.id }); await wait();
  type('c3-check', 'Ask about the sauce');
  tap('sheet-close'); await wait();
  check(!ui.isSheetOpen() && Mn().rows.find((r) => r.id === row0.id).check === 'Ask about the sauce' && !c3.isChecked(Mn()), 'a tap outside keeps what was typed, and Kitchen checked is cleared, as any change to a row clears it');
  c3.setStamp(Mn(), 'Chef', S.day.date, 'AA');
  await go('#book/allergens'); act('c3-row', { id: row0.id }); await wait();
  type('c3-desc', 'Typed while another phone added an allergen');
  // Meanwhile a sync brings in another phone's change to the same row: an allergen added there.
  Mn().rows.find((r) => r.id === row0.id).allergens.push({ a: 'sesame', s: 'in', from: 'seeds' });
  back(); await wait();
  const row1 = Mn().rows.find((r) => r.id === row0.id);
  check(!ui.isSheetOpen() && row1.desc === 'Typed while another phone added an allergen' && row1.allergens.some((e) => e.a === 'sesame') && had.every((a) => row1.allergens.some((x) => x.a === a)),
    'Back keeps what was typed, merged with what synced in meanwhile: no allergen is dropped (' + row1.allergens.map((e) => e.a).join(', ') + ')');

  console.log('\n4. Sheets that save as you type, decide something, or offer Cancel');
  const ln = S.inv.local.lines[0];
  await go('#count/items'); act('item-open', { id: ln.id }); await wait();
  type('ie-note-' + ln.id, 'Typed, then closed');
  tap('sheet-close'); await wait();
  check(S.inv.local.lines.find((l) => l.id === ln.id).note === 'Typed, then closed' && !ui.isSheetOpen(), 'an item’s panel (saves as you type): kept, and closed');
  const pkm = await import(path.join(dir, 'js/packet.js')), pc = K().cards[0];
  await go('#book/packet/' + pc.id); act('pk-approve', { id: pc.id }); await wait();
  type('pk-ap-name', 'Sam');
  tap('sheet-close'); await wait();
  check(!ui.isSheetOpen() && !pkm.isApproved(pc.id), 'an approval with a name typed in: it closes, as always, and nothing is approved');
  const cats0 = S.inv.local.cats.length;
  await go('#count/items'); act('cat-new'); await wait();
  check(hasAct(sheet(), 'sheet-cancel') && !/data-act="sheet-close">Cancel</.test(sheet()), 'a new section’s Cancel is a Cancel of its own');
  type('cat-name', 'Typed, then Cancel');
  tap('sheet-cancel'); await wait();
  check(!ui.isSheetOpen() && S.inv.local.cats.length === cats0, 'Cancel still throws the typing away');
  act('cat-new'); await wait();
  type('cat-name', 'Typed, then closed');
  tap('sheet-close'); await wait();
  check(!ui.isSheetOpen() && S.inv.local.cats.some((c) => c.name === 'Typed, then closed'), '…while a tap outside keeps it');
  const f0 = S.state.local.follow[0];
  await go('#lead'); act('ask-edit', { id: f0.id }); await wait();
  type('ae2-text', 'Reworded in setup mode');
  tap('sheet-close'); await wait();
  check(S.state.local.follow.find((f) => f.id === f0.id).text === 'Reworded in setup mode' && !ui.isSheetOpen(), 'a follow-up being edited keeps it too, as Done does in setup mode');

  console.log('\n5. Daily mode: closing is as it always was');
  M.setSetup(false);
  const was = S.state.local.follow.find((f) => f.id === f0.id).text;
  await go('#lead'); act('ask-edit', { id: f0.id }); await wait();
  type('ae2-text', 'Typed in daily mode, then closed');
  tap('sheet-close'); await wait();
  check(!ui.isSheetOpen() && S.state.local.follow.find((f) => f.id === f0.id).text === was, 'a tap outside closes it without saving');
  await go('#lead'); act('ask-edit', { id: f0.id }); await wait();
  type('ae2-text', 'Typed in daily mode, then Back');
  pushes.length = 0; back(); await wait();
  check(!ui.isSheetOpen() && pushes.length === 0 && S.state.local.follow.find((f) => f.id === f0.id).text === was, 'Back closes it without saving');
  check(errors.filter((e) => !/offline|clipboard|getBoundingClientRect/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}

/* ======================================================================== */
if (MODE === 'blanks') {
  console.log('\n1. Lead → Follow-ups lists the blanks, in daily mode');
  await go('#lead');
  const h = view(), rows = actsIn(h).filter((a) => ['book-blank', 'sw-blank', 'pk-blank'].includes(a.act));
  const kinds = new Set(rows.map((a) => a.act === 'book-blank' ? a.data.kind : a.act));
  check(['card', 'task', 'asg', 'pk-blank'].every((k) => kinds.has(k)) && !kinds.has('sw-blank'), 'blanks from cards, checklists, the assignment sheet and the packet, and none from the parked sidework plan (' + [...kinds].join(', ') + ')');
  check(setupIn(h).length === 0, 'and none of their rows is a setup-only action');
  console.log('\n2. Tapping one turns setup mode on and opens its editor, with the bar');
  const EDITOR = { card: 'card-save', task: 'task-save', asg: 'asg-save', 'pk-blank': 'pk-save' };
  for (const k of Object.keys(EDITOR)) {
    const a = rows.find((x) => (x.act === 'book-blank' ? x.data.kind : x.act) === k);
    await go('#lead'); M.setSetup(false); await shut();
    act(a.act, a.data); await wait();
    check(M.setupOn() && hasAct(bar(), 'setup-done') && ui.isSheetOpen() && hasAct(sheet(), EDITOR[k]), k.replace('-blank', '') + ': setup mode is on and its editor is open (' + EDITOR[k] + ')');
    act('setup-done'); await wait();
    check(!M.setupOn() && !ui.isSheetOpen(), '   Done closes it and turns setup mode off');
  }
  console.log('\n3. In setup mode, the sidework plan’s blanks are there too');
  M.setSetup(true); await go('#lead');
  const sb = actsIn(view()).find((x) => x.act === 'sw-blank');
  check(!!sb, 'Follow-ups lists them');
  act(sb.act, sb.data); await wait();
  check(ui.isSheetOpen() && hasAct(sheet(), 'sw-save'), '…and a tap opens the task’s editor');
  act('setup-done'); await wait(); check(!M.setupOn() && !ui.isSheetOpen() && !hasAct(view(), 'sw-blank'), 'Done: the editor closes, and they’re off the list again');
  console.log('\n4. With a view-only key for the training repo, its blanks don’t open an editor');
  S.settings.perm.train = { push: false };
  const pb = rows.find((x) => x.act === 'pk-blank');
  await go('#lead'); act(pb.act, pb.data); await wait();
  check(!M.setupOn() && !hasAct(sheet(), 'pk-save'), 'the packet’s: setup mode stays off and no editor opens' + (ui.isSheetOpen() ? ' (it shows how it’s done instead)' : ''));
  await shut();
  M.setSetup(true); await go('#lead'); act(sb.act, sb.data); await wait();
  check(ui.isSheetOpen() && !hasAct(sheet(), 'sw-save') && !hasAct(sheet(), 'sw-task'), 'the plan’s, in setup mode: the task’s How sheet, with no Edit');
  await shut(); M.setSetup(false);
}

/* ======================================================================== */
if (MODE === 'viewonly') {
  console.log('\n1. Setup mode on, with view-only keys for the training and inventory repos');
  M.setSetup(true);
  check(M.setupOn() && hasAct(bar(), 'setup-done'), 'setup mode is on, with its bar');
  // The book's own screens (checklists, cards, jobs, the day) are left out: its key can edit. That includes the old
  // address for Checklists, which was under Sidework. The parked plan's tabs and How sheets are setup mode's, and only look.
  const LOOKS = new Set(['sw-sub', 'sw-how', 'sw-blank']);
  const training = (h) => /^#(book\/(maps|map\/|allergens|sidework(?!\/checklists)|packet)|count)/.test(h);
  const leaks = [];
  const r = await crawl(routesOf().filter(training), (where, html) => { const s = setupIn(html).filter((x) => !LOOKS.has(x)); if (s.length) leaks.push(where + ': ' + s.join(', ')); }, true, training);
  check(r.routes >= 12, 'swept ' + r.routes + ' floor plan, allergen card, sidework, packet and Count screens, and their sheets');
  check(leaks.length === 0, 'none shows an editor, an action or a field that changes anything' + (leaks.length ? ': ' + leaks.slice(0, 5).join(' | ') : ''));
  await go('#book/sidework'); act('sw-how', { id: W().tasks[0].id }); await wait();
  check(ui.isSheetOpen() && !hasAct(sheet(), 'sw-task'), 'a sidework task’s How sheet has no Edit');
  await go('#book/allergens'); act('c3-row', { id: Mn().rows[0].id }); await wait();
  check(ui.isSheetOpen() && !hasAct(sheet(), 'c3-row-save') && !/turn on setup mode/i.test(sheet()), 'an allergen row opens to read, without pointing to setup mode');
  await shut();
  await go('#book/cards');
  check(hasAct(view(), 'card-new'), 'the book’s own editors still show: its key can edit');
}

/* ======================================================================== */
if (MODE === 'reload1') {
  act('setup-on'); await wait();
  check(M.setupOn(), 'setup mode is on');
  const list = books().lists[0];
  await go('#book/list/' + list.id); act('task-add', { list: list.id }); await wait();
  type('te-text', 'Added in setup mode');
  act('task-save', { list: list.id }); await wait();
  check(books().tasks.some((t) => t.text === 'Added in setup mode'), 'an item was added in setup mode');
  await st.flush(); await wait(300);
  fs.writeFileSync(MEM_FILE, JSON.stringify(globalThis['__mem_' + name]));
  check(kept.length === 0 && !/setup(Mode|On)?"\s*:\s*true/.test(JSON.stringify(globalThis['__mem_' + name])), 'nothing about setup mode is in the phone’s storage');
}
if (MODE === 'reload2') {
  check(!M.setupOn() && bar() === '' && !mk('body').classList.contains('setup'), 'the app opens in daily mode, with no bar');
  check(books().tasks.some((t) => t.text === 'Added in setup mode'), 'the item added in setup mode is still there');
  const list = books().lists[0];
  await go('#book/list/' + list.id);
  check(setupIn(page()).length === 0 && !hasAct(view(), 'task-add'), 'and the book shows no editors');
}
/* ======================================================================== */
if (MODE === 'staff') {
  console.log('\n1. A phone that isn’t set up opens a floor pack');
  const more = await import(path.join(dir, 'js/views/more.js')), sy = await import(path.join(dir, 'js/sync.js'));
  await more.importText(packText); await wait(50);
  check(sy.appMode() === 'staff' && st.hasPack(), 'it runs as a staff phone');
  check(!M.canSetup() && M.setSetup(true) === false && !M.setupOn(), 'canSetup() is false: setup mode can’t turn on');
  act('setup-on'); await wait();
  check(!M.setupOn() && bar() === '' && !mk('body').classList.contains('setup'), 'More’s Turn on setup mode does nothing, and there’s no bar');
  console.log('\n2. Every screen and sheet, trying to keep setup mode on all the way');
  const leaks = [], turnedOn = [], broke = [];
  const r = await crawl(routesOf(), (where, html) => {
    const s = setupIn(html);
    if (s.length) leaks.push(where + ': ' + s.join(', '));
    if (M.setupOn() || bar()) turnedOn.push(where);
    if (/Something went wrong/.test(html)) broke.push(where);
  }, true);
  check(r.routes >= 30 && r.drawn > 100, 'swept ' + r.routes + ' screens and ' + r.drawn + ' states of them and their sheets');
  check(leaks.length === 0, 'none of them draws a setup-only action or field' + (leaks.length ? ': ' + leaks.slice(0, 6).join(' | ') : ''));
  check(turnedOn.length === 0, 'setup mode never came on' + (turnedOn.length ? ': ' + turnedOn.slice(0, 4).join(', ') : ''));
  check(broke.length === 0, 'no screen fell over' + (broke.length ? ': ' + broke.slice(0, 4).join(', ') : ''));
  console.log('\n3. Lead lands on Now, so no blank in Follow-ups to tap; the actions behind them, called directly');
  await go('#lead');
  check(location.hash === '#lead' && /class="nav-b on"[^>]*data-id="now"/.test(mk('nav-in').innerHTML) && actsIn(view()).every((a) => !['book-blank', 'sw-blank', 'pk-blank'].includes(a.act)), 'a staff phone sent to #lead gets Now, with no [bracket] blank to tap');
  for (const a of ['book-blank', 'sw-blank', 'pk-blank']) { act(a, { id: 'x', what: 'task', card: 'x' }); await wait(); }
  check(!M.setupOn() && setupIn(sheet()).length === 0 && !ui.isSheetOpen(), 'the blank actions, called directly, don’t start setup mode or open an editor');
  await shut();
  for (const a of ['card-new', 'sw-task', 'pk-card', 'map-start', 'c3-row-new', 'blocks-edit']) act(a, { id: 'x' });
  await wait();
  check(!ui.isSheetOpen() && !M.setupOn(), 'setup-only actions do nothing, however they’re called');
  check(ghCalls.length === 0, 'and nothing reached GitHub');
}

/* ======================================================================== */
if (MODE === 'preview') {
  const fp = await import(path.join(dir, 'js/floorpack.js')), sy = await import(path.join(dir, 'js/sync.js')), more = await import(path.join(dir, 'js/views/more.js'));
  await st.flush(); await wait(300);
  const KEYS = ['book', 'inv', 'state', 'counts', 'plans', 'menu', 'side', 'packet', 'count', 'day', 'shift', 'floor', 'trainees', 'priv', 'msgs', 'settings', 'conflicts', 'pack'];
  const canon = (v) => (Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const memNow = () => canon(globalThis['__mem_' + name]), sNow = () => canon(Object.fromEntries(KEYS.map((k) => [k, S[k]])));
  const writes = () => (globalThis['__writes_' + name] || []).length;
  console.log('\n1. A full phone turns on See it as staff');
  await go('#book/howto'); act('open-card', { id: books().cards[0].id }); await wait();
  const withSheet = await fp.startPreview();
  check(ui.isSheetOpen() && withSheet.ok === false && !fp.previewing(), 'not with a sheet open (“' + withSheet.error + '”)');
  await shut(); await go('#more');
  const ownPack = JSON.stringify(fp.makePack()), backup = more.backupJSON();
  const mem0 = memNow(), s0 = sNow(), refs = KEYS.map((k) => S[k]);
  const r0 = await fp.startPreview();
  const w0 = writes(), c0 = ghCalls.length;
  check(r0.ok && fp.previewing() && sy.appMode() === 'staff', 'it’s on, and the phone runs as a staff phone' + (r0.ok ? '' : ': ' + r0.error));
  check(!M.canSetup() && M.setSetup(true) === false, 'setup mode can’t turn on');
  console.log('\n2. Every screen and sheet, with every kind of button tapped');
  const leaks = [], turnedOn = [], broke = [];
  const r = await crawl(routesOf(), (where, html) => {
    const s = setupIn(html);
    if (s.length) leaks.push(where + ': ' + s.join(', '));
    if (M.setupOn() || hasAct(bar(), 'setup-done')) turnedOn.push(where); // the preview's own bar (Done: preview-done) isn't setup mode's
    if (/Something went wrong/.test(html)) broke.push(where);
  }, true);
  check(r.routes >= 30 && r.drawn > 100, 'swept ' + r.routes + ' screens and ' + r.drawn + ' states of them and their sheets');
  check(leaks.length === 0 && turnedOn.length === 0 && broke.length === 0, 'no setup-only action or field anywhere, setup mode never on, no screen fell over' + (leaks.concat(turnedOn, broke).length ? ': ' + leaks.concat(turnedOn, broke).slice(0, 6).join(' | ') : ''));
  console.log('\n3. Ticks, a fold, a sync, a backup, Erase and Import, all tried');
  await go('#now');
  const jobs = books().assignments.slice(0, 3).map((a) => a.id);
  const was = jobs.map((id) => st.isTicked(id)); // the sweep may have ticked one already
  jobs.forEach((id) => act('tick', { id }));
  act('now-fold', { id: 'jobs-pm' });
  check(jobs.length === 3 && jobs.every((id, i) => st.isTicked(id) !== was[i]), 'ticks tick, in the preview');
  navigator.onLine = true;
  act('sync-now'); await wait(50);
  for (const why of ['open', 'save', 'online']) sy.autoSync(why, 0);
  await wait(80);
  const rs = await sy.syncAll();
  navigator.onLine = false;
  globalThis.confirm = () => true;
  act('erase', { armed: '1' }); act('backup-share'); await wait(50);
  await more.importText(ownPack); await more.importText(backup);
  globalThis.confirm = () => false;
  await st.flush(); await wait(300);
  check(rs.off === 'preview' && ghCalls.length === c0, 'no sync reached GitHub');
  check(writes() === w0, 'nothing tried to write to the phone’s storage' + (writes() > w0 ? ': ' + globalThis['__writes_' + name].slice(w0).join(', ') : ''));
  console.log('\n4. Done');
  check(fp.endPreview() && !fp.previewing() && sy.appMode() === 'full' && M.canSetup(), 'endPreview(): back to the full phone');
  check(KEYS.every((k, i) => S[k] === refs[i]) && sNow() === s0, 'the whole phone is as it was: every key in memory…');
  check(memNow() === mem0 && writes() === w0, '…and in storage');
  check(kept.length === 0, 'nothing went into localStorage or sessionStorage');
  check(errors.filter((e) => !/offline|clipboard|getBoundingClientRect/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}
T.done();
