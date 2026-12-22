// Every screen and sheet, with markup in every value that comes from a shared file.
// The other tests check one screen each against a file someone edited by hand. This one soaks all eight
// synced files at once and draws everything the app can show, so a new screen that forgets esc() is
// caught without anyone remembering to write a test for it. Two passes, each in its own process:
//   text: every word in the files carries markup (ids, units and dates left alone, so screens draw fully)
//   all:  ids, numbers, units and dates carry it too (screens draw less, but nothing may come out raw)
// Then the same two soaks on a staff phone: the soaked files make a floor pack on a lead's phone (the allergen
// card checked, the packet approved, so they're in it), a phone that isn't set up opens it, and every screen is
// drawn as it stands today, before the staff screens exist. Made-up data only.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const MODE = process.argv[2];
const MARK = '<u>MARK</u>';

if (!MODE) {
  const T = checker();
  const me = fileURLToPath(import.meta.url);
  for (const [mode, what, least] of [['text', 'every word', 400], ['all', 'every id, number, unit and date too', 150], ['staff-text', 'every word, in a floor pack on a staff phone', 1500], ['staff-all', 'every id, number, unit and date too, in a floor pack on a staff phone', 700]]) {
    const r = spawnSync(process.execPath, [me, mode], { encoding: 'utf8' });
    let out = null; try { out = JSON.parse(r.stdout.slice(r.stdout.indexOf('{"mode"'))); } catch (e) { /* reported below */ }
    console.log('\nMarkup in ' + what);
    T.check(!!out, 'the pass ran' + (out ? '' : ': ' + (r.stderr || r.stdout).slice(0, 400)));
    if (!out) continue;
    T.check(out.screens > 60 && out.seen >= least, 'drew ' + out.screens + ' screens, sheets and printouts; the markup showed up as plain text ' + out.seen + ' times');
    T.check(out.raw.length === 0, 'none of it reached the page as markup' + (out.raw.length ? ': ' + out.raw.slice(0, 5).map((x) => x.where + ' …' + x.near).join(' | ') : ''));
    T.check(out.broke.length === 0, 'no screen fell over' + (out.broke.length ? ': ' + out.broke.slice(0, 5).join(', ') : ''));
    if (mode.startsWith('staff')) T.check(out.staff === true && out.pack === true, 'the phone opened the pack and ran as a staff phone, with the allergen card and the approved packet in it');
    if (mode === 'text') {
      T.check(out.previewed === true, 'See it as staff started, and every screen was drawn in it');
      T.check(out.links.web === 1 && out.links.script === 0 && out.links.shown, 'a book link opens only when it’s a web address; anything else shows as plain words');
      T.check(!/[\n\r"\\]/.test(out.stamp.inside) && /^@page\{@bottom-left\{content:"[^"]*";font:8pt monospace;color:#444\}\}$/.test(out.stamp.css), 'a name with quotes or a line break can’t break out of the printed footer’s style rule');
    }
  }
  T.done();
} else {
  const staff = MODE.startsWith('staff-');
  const all = MODE === 'all' || MODE === 'staff-all';
  // Left alone in the "text" pass: values the app looks up or switches on, so the screens draw in full.
  const SKIP = new Set(['id', 'cat', 'list', 'block', 'role', 'kind', 'state', 'unit', 'inner', 'shape', 's', 'a', 'tag', 'status', 'ref', 'live', 'type', 'shift', 'veg', 'gf', 'df', 'cross', 'carries', 'meals', 'blocks', 'roles', 'key', 'file', 'path', 'kept', 'src', 'sha', 'theme', 'outlet', 'skill', 'card', 'cards', 'area', 'for', 'when', 'group', 'url', 'pos', 'proc', 'backups', 'on', 'owner', 'checker', 'prio', 'freq', 'room']);
  const dateish = (v) => /^\d{4}-\d\d-\d\d/.test(v) || /^\d\d?:\d\d$/.test(v);
  const soak = (v, key) => {
    if (Array.isArray(v)) return (!all && SKIP.has(key)) ? v : v.map((x) => soak(x, key));
    if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = soak(v[k], k); return o; }
    if (typeof v === 'string') return (!all && (SKIP.has(key) || dateish(v))) ? v : v + MARK;
    if (typeof v === 'number' && all) return v + MARK;
    return v;
  };
  const mem = fullPhone();
  for (const k of ['book', 'state', 'inv', 'counts', 'plans', 'menu', 'side', 'packet']) {
    mem[k].local = soak(mem[k].local, '');
    // The packet keeps its cards under "cards", a key the text pass leaves alone for the book's sake: soak each card in full.
    if (k === 'packet' && !all) mem[k].local.cards = mem[k].local.cards.map((c) => soak(c, ''));
    mem[k].base = JSON.parse(JSON.stringify(mem[k].local));
  }
  // A printed copy that is out of date (its kind and revision are real, so the screens draw it in full): the soak would
  // otherwise change its kind, and it would read as gone. Follow-ups and More both list it.
  for (const d of [mem.state.local, mem.state.base]) d.printed.push({ id: 'pr-old', what: 'book', label: 'Old copy' + MARK, where: 'Wall' + MARK, date: '2026-01-02', rev: '2000-01-01', updated: '2026-01-02' });
  // And one that a newer copy to the same place replaced: More says so, with the newer copy's date.
  for (const d of [mem.state.local, mem.state.base]) d.printed.push({ id: 'pr-was', what: 'cards', label: 'Replaced copy' + MARK, where: 'Binder' + MARK, date: '2026-01-02', rev: '2000-01-01', updated: '2026-01-02' },
    { id: 'pr-now', what: 'cards', label: 'Newer copy' + MARK, where: 'Binder' + MARK, date: '2026-01-03' + (all ? MARK : ''), rev: '2000-01-01', updated: '2026-01-03' });
  if (!all) mem.book.local.links = [{ label: 'Supplier site' + MARK, url: 'https://example.com/order' }, { label: 'Not a link' + MARK, url: 'javascript:alert(1)' }, { label: 'Nor this' + MARK, url: ' data:text/html,<b>x</b>' }];
  const at = new Date().toISOString();
  mem.conflicts = [
    { id: 'cf1', key: 'inv', file: 'inventory.json', at, review: true, who: 'BB' + MARK, path: '.lines[ln-lids' + (all ? MARK : '') + '].par', kept: 'phone', ours: '3' + MARK, theirs: '5' + MARK },
    { id: 'cf2', key: 'inv', file: 'inventory.json', at, review: true, who: 'BB' + MARK, path: '.lines[ln-cups].par', kept: 'phone', ours: 1, theirs: 2, note: 'note' + MARK },
    { id: 'cf3', key: 'menu', file: 'card3.json', at, review: false, who: 'BB' + MARK, path: '.rows[m-tacos' + MARK + '].allergens', kept: 'both', note: 'n' + MARK, ours: [], theirs: [] },
    { id: 'cf4', key: 'menu', file: 'card3.json', at, review: false, who: '', path: '.rows[m-pasta' + (all ? MARK : '') + '].gf', kept: 'neither', note: 'n' + MARK, ours: MARK, theirs: MARK },
    { id: 'cf5', key: 'book', file: 'book.json' + MARK, at, review: false, who: MARK, path: '.cards[x' + MARK + '].title', kept: 'phone', ours: MARK, theirs: MARK, note: MARK }
  ];
  // Typed on this phone, never synced, but drawn the same way.
  mem.shift.notes[0].text += MARK; mem.shift.f = { lead: 'A' + MARK, on: 'B' + MARK, reach: '4' + MARK }; mem.shift.draft = 'd' + MARK;
  mem.floor.people.forEach((p) => { p.name += MARK; p.station += MARK; });
  mem.trainees.forEach((p) => { p.name += MARK; });
  Object.assign(mem.settings, { name: mem.settings.name + MARK, initials: mem.settings.initials + MARK, owner: mem.settings.owner + MARK, repo: mem.settings.repo + MARK, lastSyncError: 'e' + MARK });

  const dir = makePhone('Soak', outDir());
  const els = {}, handlers = {};
  const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, focus() {}, remove() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {} });
  globalThis.window = globalThis;
  globalThis.document = { querySelector: (s) => (s.startsWith('#') && !s.includes(' ') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id), createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false, visibilityState: 'visible', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); } };
  globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
  globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  let hash = '';
  globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
  globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
  globalThis.fetch = async () => { throw new TypeError('offline'); };
  console.error = () => {};
  // A staff phone: the soaked phone is a lead's, which makes the pack; the phone that opens it starts empty.
  let packText = '';
  if (staff) {
    const maker = makePhone('SoakMaker', outDir());
    globalThis.__mem_SoakMaker = mem;
    const ms = await import(path.join(maker, 'js/state.js'));
    await ms.load();
    const mc3 = await import(path.join(maker, 'js/card3.js')), mpk = await import(path.join(maker, 'js/packet.js'));
    mc3.setStamp(ms.S.menu.local, 'Chef' + MARK, '2026-01-10', 'AA' + MARK);
    (ms.S.packet.local.cards || []).forEach((c) => { if (c && typeof c.id === 'string') mpk.approve(c.id, 'Sam' + MARK, '2026-01-10'); });
    packText = JSON.stringify((await import(path.join(maker, 'js/floorpack.js'))).makePack());
    globalThis.__mem_Soak = {};
  } else globalThis.__mem_Soak = mem;
  await import(path.join(dir, 'js/main.js'));
  await new Promise((r) => setTimeout(r, 200));
  const { app } = await import(path.join(dir, 'js/app.js'));
  const { S, B, K } = await import(path.join(dir, 'js/state.js'));
  const { setSetup } = await import(path.join(dir, 'js/mode.js')); // the editors show in setup mode

  const raw = [], broke = []; let seen = 0, screens = 0;
  const scan = (where, html) => {
    html = String(html || ''); screens++;
    seen += html.split('&lt;u&gt;MARK').length - 1;
    const i = html.indexOf(MARK);
    if (i >= 0) raw.push({ where, near: html.slice(Math.max(0, i - 90), i + 20) });
    if (/Something went wrong/.test(html)) broke.push(where);
  };
  const view = (where) => scan(where, mk('view').innerHTML + mk('top-in').innerHTML + mk('setup-root').innerHTML + mk('nav-in').innerHTML + mk('banner-root').innerHTML);
  const fake = (data) => ({ dataset: data, disabled: false, innerHTML: '', textContent: '', value: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, focus() {} });
  const sheet = (a, data = {}) => { mk('sheet-root').innerHTML = ''; try { app.acts[a](fake(data)); } catch (e) { /* an id the soak broke: nothing to draw */ } scan('sheet ' + a, mk('sheet-root').innerHTML); };
  const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); };
  if (staff) {
    const more = await import(path.join(dir, 'js/views/more.js')), sy = await import(path.join(dir, 'js/sync.js'));
    await more.importText(packText);
    await go('#now');
    const isStaff = sy.appMode() === 'staff', hasPack = !!(S.menu.local && S.packet.local && S.book.local);
    const Pl = S.plans.local || { versions: [] }, vv = (Pl.versions || [])[0];
    const routes = ['#now', '#book', '#book/cards', '#book/sheet', '#book/day', '#count', '#count/stock', '#count/totals', '#count/order', '#count/history', '#count/items', '#lead', '#lead/msgs', '#lead/wins', '#lead/asks', '#lead/crew', '#lead/signoffs', '#book/howto', '#book/day/jobs', '#book/sidework/checklists', '#book/day/checklists', '#more/printed', '#more', '#quick', '#book/maps', '#book/allergens', '#book/allergens/preview', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan', '#book/packet'];
    if (vv && Array.isArray(vv.rooms)) vv.rooms.forEach((r) => { if (r && typeof r.id === 'string') routes.push('#book/map/' + vv.id + '/' + r.id); });
    (K().cards || []).forEach((c) => { if (c && typeof c.id === 'string') routes.push('#book/packet/' + c.id, '#book/packet/' + c.id + '/pages'); });
    (B().lists || []).forEach((l) => routes.push('#book/list/' + l.id));
    for (const h of routes) { await go(h); view(h + ' (staff)'); }
    setSetup(true); // it can't, on a staff phone: the screens draw as in daily mode
    for (const h of routes) { await go(h); view(h + ' (staff, setup mode asked for)'); }
    // Now with the other shift's jobs open and every job ticked, and the Floor pack's own screens.
    await go('#now'); try { app.acts['now-fold'](fake({ id: 'jobs-pm' })); app.acts['now-fold'](fake({ id: 'jobs-am' })); } catch (e) { /* only one shift's jobs */ }
    (B().assignments || []).forEach((a) => { try { app.acts['tick'](fake({ id: a.id })); } catch (e) { /* soaked */ } });
    app.renderView(); view('now, folds and ticks (staff)');
    await go('#more'); view('more (staff)');
    await go('#book/howto'); (B().cards || []).forEach((c) => sheet('open-card', { id: c.id }));
    await go('#book/allergens'); (S.menu.local.rows || []).forEach((r) => sheet('c3-row', { id: r.id }));
    const pages = await import(path.join(dir, 'js/card3pages.js'));
    scan('card pages (staff)', pages.allPages(S.menu.local));
    for (const kind of ['book', 'maps', 'card3', 'cards', 'sheet', 'swcards', 'packet', 'pcard']) {
      mk('print-root').innerHTML = '';
      try { app.acts['print'](fake({ kind, id: (K().cards[0] || {}).id || '' })); scan('print sheet ' + kind + ' (staff)', mk('sheet-root').innerHTML); app.acts['print-go'](fake({ kind, id: (K().cards[0] || {}).id || '' })); } catch (e) { /* nothing of that kind to print */ }
      scan('printout ' + kind + ' (staff)', mk('print-root').innerHTML);
    }
    process.stdout.write(JSON.stringify({ mode: MODE, screens, seen, raw, broke, staff: isStaff, pack: hasPack }));
    process.exit(0);
  }
  const P = S.plans.local, v0 = P.versions[0], M = S.menu.local, inv = S.inv.local;

  const routes = ['#now', '#book', '#book/cards', '#book/sheet', '#book/day', '#count', '#count/stock', '#count/totals', '#count/order', '#count/history', '#count/items', '#lead', '#lead/floor', '#lead/msgs', '#lead/train', '#lead/wins', '#lead/printed', '#lead/asks', '#lead/crew', '#lead/signoffs', '#book/howto', '#book/day/jobs', '#book/sidework/checklists', '#book/day/checklists', '#more/printed', '#more', '#quick', '#book/maps', '#book/map/' + v0.id + '/' + v0.rooms[0].id, '#book/allergens', '#book/allergens/preview', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan'];
  (K().cards || []).forEach((c) => { if (c && typeof c.id === 'string') routes.push('#book/packet/' + c.id, '#book/packet/' + c.id + '/pages'); });
  routes.push('#book/packet');
  (B().lists || []).forEach((l) => routes.push('#book/list/' + l.id));
  for (const h of routes) { await go(h); view(h); }
  // The order pad's search results (rows drawn only once something is typed), one line added from them.
  await go('#count');
  app.inputs.some((fn) => fn(Object.assign(fake({ search: 'ord' }), { value: 'mark' }), { type: 'input' }));
  scan('order pad, search results', mk('po-list').innerHTML);
  let previewed = false;
  // See it as staff: the same screens, drawn in the preview from the soaked phone's own pack, with its bar.
  {
    const fpk = await import(path.join(dir, 'js/floorpack.js')), sy2 = await import(path.join(dir, 'js/sync.js'));
    await go('#more'); view('more, Floor pack panel');
    const st = await fpk.startPreview();
    if (st && st.ok !== false && fpk.previewing()) {
      previewed = true;
      await go('#now'); try { app.acts['now-fold'](fake({ id: 'jobs-pm' })); } catch (e) { /* none */ } app.renderView(); view('now, a fold (preview)');
      for (const h of routes) { await go(h); view(h + ' (preview)'); }
      view('preview, ' + sy2.appMode());
      fpk.endPreview(); app.renderView();
    }
  }
  setSetup(true);
  for (const h of routes) { await go(h); view(h + ' (setup mode)'); }
  await go('#book/map/' + v0.id + '/' + v0.rooms[0].id);
  try { app.acts['map-sel'](fake({ id: v0.rooms[0].items[0].id })); } catch (e) { /* soaked id */ } view('floor plan, a table picked');
  sheet('map-room-edit'); sheet('map-ver-edit', { id: v0.id });
  await go('#book/allergens');
  M.rows.forEach((r) => sheet('c3-row', { id: r.id }));
  M.kitchen.forEach((k) => sheet('c3-kit', { id: k.id }));
  ['fish', 'dairy', 'gluten', 'nuts'].forEach((a) => sheet('c3-note', { id: a }));
  sheet('c3-stamp');
  // The diet boxes' editor: every box of every row picked as "ask for it" (its words field and the taps from the
  // card's words), then a word tapped in.
  for (const r of M.rows) {
    if (!r || typeof r.id !== 'string') continue;
    for (const k of ['veg', 'gf', 'df']) {
      mk('sheet-b').innerHTML = '';
      try { app.acts['c3-row'](fake({ id: r.id })); app.acts['c3-diet'](fake({ k, id: 'opt' })); scan('diet box ' + k, mk('sheet-b').innerHTML); app.acts['c3-word'](fake({ k, w: 'w' + MARK })); } catch (e) { /* soaked id */ }
      scan('diet box words ' + k, mk('sheet-b').innerHTML);
    }
  }
  setSetup(false); app.renderView();
  M.rows.slice(0, 6).forEach((r) => sheet('c3-row', { id: r.id }));
  const pages = await import(path.join(dir, 'js/card3pages.js')), c3 = await import(path.join(dir, 'js/card3.js'));
  scan('card pages', pages.allPages(M));
  for (const id of ['front', 'back', 'B', 'L', 'D']) scan('card page ' + id, pages.pageHTML(M, id));
  pages.setFit({ front: 30, D: 12 }); await go('#book/allergens'); view('card, pages too long'); await go('#book/allergens/preview'); view('card pages, too long'); sheet('print', { kind: 'card3' });
  const sch0 = M.schema; M.schema = 1; await go('#book/allergens'); view('card, first layout'); sheet('print', { kind: 'card3' }); M.schema = sch0;
  c3.setStamp(M, 'Chef' + MARK, '2026-01-10', 'AA' + MARK); app.renderView(); view('card, kitchen checked'); scan('card pages, checked', pages.allPages(M)); sheet('c3-stamp');
  M.rows[0].name += 'x'; M.checkedBefore = { name: 'Chef' + MARK, date: '2026-01-10' + MARK }; app.renderView(); view('card, changed since the check');
  await go('#count/items');
  for (const s of ['often', 'az', 'order']) { app.acts['item-sort'](fake({ id: s })); app.renderView(); view('items, sorted ' + s); }
  inv.lines.forEach((l) => sheet('item-open', { id: l.id })); // a line's panel, in daily mode
  setSetup(true);
  inv.lines.forEach((l) => { sheet('item-open', { id: l.id }); sheet('inv-how', { line: l.id }); }); // …in setup mode, and its size tapped
  await go('#count');
  app.acts['count-room'](fake({ id: 'kitchen' })); app.acts['count-new'](fake({})); view('count, second room'); app.acts['count-new-no'](fake({})); app.acts['count-room'](fake({ id: 'servery' }));
  inv.lines.forEach((l) => sheet('inv-how', { line: l.id })); inv.cats.forEach((c) => sheet('cat-rename', { id: c.id }));
  // The Order tab after its message was copied and the shared list changed: amounts differ, and a line is gone.
  S.msgs['order-sent'] = { __daily: true, __day: 'x' + MARK, lines: Object.assign(Object.fromEntries(inv.lines.map((l) => [l.id, [99, 'box' + MARK, 'Was' + MARK]])), { ['gone' + MARK]: [1, 'box' + MARK, 'Gone' + MARK] }) };
  await go('#count/order'); view('order, changed since the message was copied'); delete S.msgs['order-sent'];
  (B().cards || []).forEach((c) => { sheet('open-card', { id: c.id }); sheet('card-edit', { id: c.id }); });
  setSetup(false); (B().cards || []).forEach((c) => sheet('open-card', { id: c.id })); setSetup(true);
  (S.state.local.follow || []).forEach((f) => { sheet('ask-edit', { id: f.id }); sheet('ask-answer', { id: f.id }); });
  // Sidework (setup mode): every editor and How sheet; Plan a day with nobody off; an undo. And Now for each role and
  // for none, at a time with things left from earlier (the line open), with an any-time check and a couple of ticks.
  {
    const Wd = S.side.local;
    await go('#book/sidework');
    (Wd.tasks || []).forEach((t) => { sheet('sw-task', { id: t.id }); sheet('sw-how', { id: t.id }); sheet('sw-blank', { what: 'task', id: t.id }); });
    (Wd.procedures || []).forEach((p) => { sheet('sw-proc', { id: p.id }); sheet('sw-blank', { what: 'procedure', id: p.id }); });
    (Wd.positions || []).forEach((p) => { sheet('sw-pos-edit', { id: p.id }); sheet('sw-blank', { what: 'position', id: p.id }); });
    (Wd.lineups || []).forEach((l) => sheet('sw-lu', { id: l.id }));
    sheet('sw-task', { proc: (Wd.procedures[0] || {}).id }); sheet('sw-lu', { new: '1' });
    S.day.ticks = (B().tasks || []).slice(0, 2).map((t) => t.id);
    const role0 = S.settings.role, D0 = Date, late = new D0(); late.setHours(20, 45, 0, 0);
    B().tasks.push(Object.assign({}, B().tasks.find((t) => t.block), { id: 'any-time', block: 'no-such-block' }));
    globalThis.Date = class extends D0 { constructor(...a) { if (a.length) super(...a); else super(late.getTime()); } static now() { return late.getTime(); } };
    for (const role of (B().roles || []).map((r) => r.id).concat([''])) {
      S.settings.role = role; await go('#more'); await go('#now'); view('now, role ' + role);
      try { app.acts['now-fold'](fake({ id: 'left' })); } catch (e) { /* nothing left */ } app.renderView(); view('now, what’s left from earlier, open');
      app.acts['tick'](fake({ id: S.day.ticks[0] })); app.renderView(); view('now, after a tick');
      await go('#quick'); view('quick view, role ' + role);
    }
    globalThis.Date = D0; B().tasks.pop(); S.settings.role = role0;
    await go('#lead/floor'); view('crew');
    for (const id of ['tasks', 'setup', 'plan']) { await go('#book/sidework' + (id === 'tasks' ? '' : '/' + id)); view('sidework ' + id + ' (setup mode)'); }
    try { app.acts['sw-reorder'](fake({ id: (Wd.procedures[0] || {}).id })); app.renderView(); view('sidework, reordering'); } catch (e) { /* soaked id */ }
    try { sheet('sw-task', { id: Wd.tasks[0].id }); app.acts['sw-del'](fake({})); app.acts['sw-del'](Object.assign(fake({}), { dataset: { armed: '1' } })); app.renderView(); view('sidework, undo after a delete'); } catch (e) { /* soaked id */ }
    await go('#lead'); view('follow-ups with sidework blanks');
  }
  // The training packet: the list, every card's screen and pages (both sides), every block's editor, the card's own
  // editor, Add, the approval sheet, a card approved by a name that's markup, and a card with a room that's closed or gone.
  {
    const pkm = await import(path.join(dir, 'js/packet.js')), pack = await import(path.join(dir, 'js/views/pack.js'));
    await go('#book/packet'); view('packet list (setup mode)');
    for (const c of K().cards || []) {
      if (!c || typeof c.id !== 'string') continue;
      await go('#book/packet/' + c.id); view('packet card (setup mode)');
      sheet('pk-card', { id: c.id }); sheet('pk-approve', { id: c.id });
      for (const side of ['front', 'back']) {
        app.acts['pk-side'](fake({ id: side })); app.renderView(); view('packet card, ' + side + ' (setup mode)');
        sheet('pk-add', { side, panel: '1' });
        for (const b of (c.sides && Array.isArray(c.sides[side]) ? c.sides[side] : [])) if (b && typeof b.id === 'string') { sheet('pk-block', { id: b.id }); sheet('pk-blank', { card: c.id, id: b.id }); }
      }
      setSetup(false);
      await go('#book/packet/' + c.id + '/pages'); view('packet pages');
      pkm.approve(c.id, 'Sam' + MARK, '2026-01-10'); view('packet pages, approved');
      await go('#book/packet/' + c.id); view('packet card, approved'); await go('#book/packet'); view('packet list, approved');
      pack.setFit(c.id, [{ side: 'front', panel: 2, px: 50 }, { side: 'back', panel: 1, px: 10 }]); view('packet list, over');
      await go('#book/packet/' + c.id + '/pages'); view('packet pages, over'); sheet('print', { kind: 'pcard', id: c.id });
      setSetup(true);
    }
    sheet('print', { kind: 'packet' });
    await go('#lead'); view('follow-ups with packet blanks');
  }
  setSetup(true);
  (S.floor.people || []).forEach((p) => sheet('fp-edit', { id: p.id }));
  (S.trainees || []).forEach((t) => sheet('tr-open', { id: t.id }));
  (B().assignments || []).forEach((a) => sheet('asg-edit', { id: a.id }));
  (B().lists || []).forEach((l) => sheet('list-edit', { id: l.id }));
  (B().tasks || []).forEach((t) => sheet('task-edit', { id: t.id }));
  for (const a of ['card-new', 'asg-new', 'list-new', 'blocks-edit', 'skills-edit', 'now-crew', 'print-menu']) sheet(a);
  setSetup(false);
  await go('#lead/msgs');
  Array.from(mk('view').innerHTML.matchAll(/data-act="open-tmpl" data-id="([^"]+)"/g)).forEach((m) => sheet('open-tmpl', { id: m[1].replace(/&lt;u&gt;MARK&lt;\/u&gt;/g, MARK) }));
  S.shift.held = [{ key: '2026-01-14|PM' + MARK, notes: [{ id: 'nh1', t: '18:05', tag: 'equip' + MARK, text: 'Ice' + MARK }], f: {}, sentAt: null }];
  sheet('notes', { seg: 'earlier' }); sheet('notes', { seg: 'report' }); sheet('notes');
  await go('#lead'); await go('#now'); view('now, with earlier notes waiting');
  // Printouts: what goes into the print area for each kind.
  const swDay = '1|' + (S.side.local.positions || []).map((p) => p.id).join(',');
  const swDayT = swDay + '|' + (S.side.local.positions || []).map(() => '07:00-14:00' + MARK).join(','); // one logged by Crew before 1.23, with that day's times
  for (const kind of ['book', 'count', 'maps', 'card3', 'cards', 'sheet', 'swcards', 'swcard', 'swday', 'packet', 'pcard']) {
    for (const id of [v0.id, (B().cards[0] || {}).id, (S.side.local.procedures[3] || {}).id, swDay, swDayT, (K().cards[0] || {}).id, (K().cards[1] || {}).id]) {
      mk('print-root').innerHTML = '';
      try { app.acts['print'](fake({ kind, id, drafts: '1' })); scan('print sheet ' + kind, mk('sheet-root').innerHTML); app.acts['print-go'](fake({ kind, id, drafts: '1' })); } catch (e) { /* nothing of that kind to print */ }
      scan('printout ' + kind, mk('print-root').innerHTML);
    }
  }
  for (const sch of [1, 2]) for (const blank of [false, true]) {
    M.schema = sch; mk('pr-blank').checked = blank; mk('print-root').innerHTML = '';
    for (const kind of ['packet', 'pcard']) for (const c of K().cards || []) { try { app.acts['print'](fake({ kind, id: c.id })); scan('print sheet ' + kind, mk('sheet-root').innerHTML); app.acts['print-go'](fake({ kind, id: c.id })); } catch (e) { /* soaked id */ } scan('printout ' + kind + ' schema ' + sch, mk('print-root').innerHTML); }
  }
  M.schema = 1;
  let links = {}, stamp = {};
  if (!all) {
    await go('#more'); const mh = mk('view').innerHTML;
    links = { web: mh.split('href="https://example.com/order"').length - 1, script: (mh.match(/href="\s*(javascript|data):/gi) || []).length, shown: /Not a link/.test(mh) && /Nor this/.test(mh) };
    const pr = await import(path.join(dir, 'js/print.js'));
    const css = pr.stampCSS('Book "one"\\ · Plans: Main\n}}body{display:none} · Rev 1');
    stamp = { css, inside: css.slice(css.indexOf('content:"') + 9, css.lastIndexOf('";font')) };
  }
  process.stdout.write(JSON.stringify({ mode: MODE, screens, seen, raw, broke, links, stamp, previewed }));
  process.exit(0);
}
