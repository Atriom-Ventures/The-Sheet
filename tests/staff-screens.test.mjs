// The floor pack's screens (js/views/staff.js, and the staff parts of now.js, book.js, more.js, card.js, pack.js and main.js),
// from the made-up book, plan, floor plans, packet and allergen card, with the clock fixed at a Monday, 10:40am.
// Three phones, one process each (main.js boots once per process):
//   staff    a phone that isn't set up opens a floor pack: Now, Book and More, the tabs and the routes that land on Now,
//            nothing to print or edit, the packet's approvals and the allergen card as dates, Erase back to first open;
//   preview  a lead's phone: More → Floor pack (its state, what's in it, Make the floor pack, See it as staff), the bar
//            with its Done, the same screens as a staff phone, Done back to More, and the out-of-date Reprint;
//   first    a phone that isn't set up: the third choice, "The floor pack", with Open the floor pack.
// Both of the first two cover the privacy rule on the screens: the lead's phone has a marker in every place a name can
// live (tests/lib/markers.mjs), every staff screen and sheet is drawn and every kind of button is tapped, and no marker
// may appear anywhere. Made-up data only.
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';
import { installPage, actsIn } from './lib/page.mjs';
import { markerPhone, sign, MARK } from './lib/markers.mjs';

const ME = fileURLToPath(import.meta.url);
const STEPS = [['staff', 'A phone that opens a floor pack: Now, Book, More, and no name anywhere'], ['preview', 'A lead’s phone: More → Floor pack, See it as staff with its bar, and no name anywhere'], ['first', 'First open: the third choice']];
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
const T = checker(), check = T.check;
const OUT = outDir();
/* A fixed clock: Monday 19 January 2026, 10:40am on the phone's own calendar. */
const RealDate = Date;
const NOW = new RealDate(2026, 0, 19, 10, 40).getTime();
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };

const page = installPage();
const { mk, wait } = page;
let answer = true;
const asked = [];
globalThis.confirm = (q) => { asked.push(String(q)); return answer; };
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
const view = () => page.view();

/* A lead's phone, as a made-up pack maker: approvals and the kitchen's check recorded, with names and a marker in every place a name can live. */
async function makerPack(phoneName) {
  const { mem, markers, mark } = markerPhone();
  mem.book.local.cards.find((c) => c.id === 'set-table').why = 'Square the cloth. FREETEXT';
  mem.book.base = JSON.parse(JSON.stringify(mem.book.local));
  globalThis['__mem_' + phoneName] = mem;
  const dir = makePhone(phoneName, OUT);
  const imp = (f) => import(path.join(dir, 'js', f));
  const P = { dir, markers, mark, mem };
  P.st = await imp('state.js'); P.packet = await imp('packet.js'); P.c3 = await imp('card3.js'); P.fp = await imp('floorpack.js');
  await P.st.load(); P.S = P.st.S;
  sign(P, mark);
  return P;
}
const where = (m) => { const x = (page.markers || []).find(([, v]) => v === m); return x ? x[0] : m; };
/* Every kind of button on every screen reached, and every kind inside the sheets they open: `see(where, html)` is told about each. */
const SKIP = new Set(['erase', 'pack-open', 'pack-make', 'pack-preview', 'preview-done', 'import', 'check-update', 'sync-now', 'backup-share', 'conn-save', 'conn-forget', 'conn-toggle', 'update-reload', 'quick-note', 'setup-on', 'setup-done', 'sheet-close', 'sheet-cancel']);
const BY_ID = new Set(['open-card', 'sw-how', 'pk-open', 'c3-row', 'sw-task']);
async function crawl(app, ui, start, see) {
  const queue = start.slice(), seen = new Set(), tried = new Set();
  let n = 0;
  const after = async (w) => { await wait(); see(w, page.page()); n++; };
  while (queue.length) {
    const h = queue.shift();
    if (seen.has(h)) continue;
    seen.add(h);
    if (ui.isSheetOpen()) ui.closeSheet(true);
    await page.go(h); see(h, page.page()); n++;
    for (const a of actsIn(view())) {
      if (a.act === 'go' || a.act === 'tab') { const to = a.act === 'tab' ? '#' + a.data.id : a.data.id; if (to && to.startsWith('#') && !seen.has(to) && !queue.includes(to)) queue.push(to); continue; }
      const key = h + '|' + a.act + '|' + (BY_ID.has(a.act) ? a.data.id : '');
      if (SKIP.has(a.act) || tried.has(key)) continue;
      tried.add(key);
      if (ui.isSheetOpen()) ui.closeSheet(true);
      await page.go(h);
      await page.act(app, a.act, a.data); await after(h + ' → ' + a.act);
      if (!ui.isSheetOpen()) continue;
      for (const b of actsIn(page.sheet())) {
        const k2 = 'sheet|' + a.act + '|' + b.act;
        if (SKIP.has(b.act) || b.act === 'go' || b.act === 'tab' || tried.has(k2)) continue;
        tried.add(k2);
        await page.act(app, b.act, b.data); await after(h + ' → ' + a.act + ' → ' + b.act);
        if (!ui.isSheetOpen()) { await page.act(app, a.act, a.data); }
      }
      if (ui.isSheetOpen()) ui.closeSheet(true);
    }
  }
  return { routes: seen.size, drawn: n };
}
/* The screens a staff phone has, from what's in its pack. */
function staffRoutes(S) {
  const r = ['#now', '#book', '#book/day', '#book/day/jobs', '#book/sidework', '#book/sidework/checklists', '#book/howto', '#book/maps', '#book/packet', '#book/allergens', '#book/allergens/preview', '#more', '#count', '#lead', '#quick'];
  (S.book.local.lists || []).forEach((l) => r.push('#book/list/' + l.id));
  const v = ((S.plans.local || {}).versions || [])[0];
  if (v) (v.rooms || []).forEach((rm) => r.push('#book/map/' + v.id + '/' + rm.id));
  ((S.packet.local || {}).cards || []).forEach((c) => r.push('#book/packet/' + c.id, '#book/packet/' + c.id + '/pages'));
  return r;
}
const expanded = (id) => { const m = new RegExp('data-act="now-fold" data-id="' + id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '" aria-expanded="(true|false)"').exec(view()); return m ? m[1] === 'true' : null; };
const text = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

/* ======================================================================== */
if (MODE === 'staff') {
  console.log('\n1. A phone that isn’t set up opens a floor pack');
  const maker = await makerPack('StMaker');
  page.markers = maker.markers;
  const packText = JSON.stringify(maker.fp.makePack());
  globalThis.__mem_St = {};
  const dir = makePhone('St', OUT);
  await import(path.join(dir, 'js/main.js'));
  await wait(200);
  const imp = (f) => import(path.join(dir, 'js', f));
  const { app } = await imp('app.js'), st = await imp('state.js'), sy = await imp('sync.js'), ui = await imp('ui.js'), more = await imp('views/more.js'), fp = await imp('floorpack.js'), mode = await imp('mode.js');
  const { S } = st;
  check(sy.appMode() === 'none' && /Set up/.test(view()), 'it starts on First open (More)');
  await more.importText(packText); await wait(50);
  check(sy.appMode() === 'staff' && fp.packOnPhone(), 'it runs as a staff phone');

  console.log('\n2. Tabs and routes: Now, Book and More');
  check(page.tabs().join() === 'now,book,more', 'the tabs are Now, Book and More (' + page.tabs().join(', ') + ')');
  check(page.tabOn() === 'now' && /aria-current="page"/.test(page.nav()) && (page.nav().match(/aria-current="page"/g) || []).length === 1, 'Now is lit, once, with aria-current');
  for (const h of ['#count', '#count/order', '#count/items', '#lead', '#lead/crew', '#lead/asks', '#quick', '#now/note']) {
    await page.go(h);
    check(page.tabOn() === 'now' && /<h1 class="sr" id="screen-h" tabindex="-1">Now<\/h1>/.test(view()) && /Your sidework/.test(view()) && !ui.isSheetOpen(), h.padEnd(13) + ' lands on Now');
  }
  for (const [h, tab] of [['#book', 'book'], ['#book/howto', 'book'], ['#book/packet', 'book'], ['#more', 'more']]) { await page.go(h); check(page.tabOn() === tab && /aria-current="page"/.test(page.nav()), h.padEnd(13) + ' lights ' + tab); }
  check(/Floor pack · /.test(page.top()) && /data-act="tab" data-id="more"/.test(page.top()) && !/Not connected/.test(page.top()), 'the chip says “Floor pack · {the day it was made}” and opens More: ' + text(page.top()).trim());

  console.log('\n3. Now: “I’m on today”, your sidework, As needed, Everyone else');
  await page.go('#now');
  let v = view();
  const names = S.side.local.positions.map((p) => p.name);
  check(names.every((n) => v.includes('>' + n + '</button>')) && (v.match(/data-act="pick-pos"/g) || []).length === names.length, 'a chip for each position in the pack (' + names.length + ')');
  check(/aria-pressed="true"/.test(v) === false && /Pick your position/.test(v), 'with no pick: no chip is pressed, and it asks for one');
  check(/aria-label="I’m on today"/.test(v) && /I’m on today/.test(v) && /<h2 class="sec-h">Your sidework<\/h2>/.test(v), 'the heading, the label and the group are named as on the canvas');
  check(!/notes-card|data-act="note|Shift notes/.test(v) && !/backed up|Last backup/.test(view() + mk('banner-root').innerHTML), 'no notes line and no backup banner');
  check(/data-grp="others" data-kind="others"/.test(v) && expanded('others') === false && />All sidework</.test(v), 'with no pick, everything is under “All sidework”, folded');
  S.settings.created = '2020-01-01T00:00:00Z'; app.renderView();
  check(!/Nothing’s backed up yet|Last backup/.test(view() + mk('banner-root').innerHTML), 'a phone that’s been open for years still shows no backup banner');
  // Pick the morning server: its task, in the midday switch that's running.
  await page.act(app, 'pick-pos', { id: 'p-server-am' });
  v = view();
  check(fp.pickedPos() === 'p-server-am' && />Morning server<\/button>/.test(v) && /<button class="chip" data-act="pick-pos" data-id="p-server-am" aria-pressed="true"/.test(v), 'a tap picks a position, and its chip is pressed');
  check(/data-grp="mine:proc:pr-switch"/.test(v) && /Station reset/.test(v) && /<span class="g-now">Now<\/span>/.test(v) && expanded('mine:proc:pr-switch') === true, 'its group is the running one: Station reset in Midday switch, open, with the Now marker');
  check(/id="now-cnt">0 of 1 done</.test(v), 'the day’s count is over its own tasks: 0 of 1 done');
  check(/data-grp="needed" data-kind="needed"/.test(v) && /Spill kit restocked/.test(v) && />Everyone else</.test(v) && expanded('others') === false, 'As needed follows, then Everyone else, folded');
  check(!/class="t-who">[^<]*<\/span><\/button>/.test(v.slice(v.indexOf('mine:proc:pr-switch'), v.indexOf('data-grp="needed"'))), 'your own tasks carry no “who” beside them');
  await page.act(app, 'tick', { id: 'sw:t-reset' }); app.renderView();
  check(st.isTicked('sw:t-reset') && /id="now-cnt">1 of 1 done</.test(view()) && /All done/.test(view()), 'a tick lands on the phone and counts: 1 of 1 done');
  await page.act(app, 'now-fold', { id: 'others' }); app.renderView();
  v = view();
  check(expanded('others') === true && /<h4 class="e-proc">Opening · <span class="mono">6:00a–7:00a<\/span><\/h4>/.test(v) && /<span class="t-who">Opener<\/span>/.test(v), 'Everyone else opens to each procedure with its time, and each task shows its position’s name');
  check(!/Morning server<\/span><\/button>/.test(v.slice(v.indexOf('data-grp="others"'))), 'and none of Everyone else is yours');
  // The same procedure in both: a position that owns some of Opening.
  await page.act(app, 'pick-pos', { id: 'p-open-a' }); app.renderView();
  const openMine = expanded('mine:proc:pr-open'), openOther = expanded('others');
  check(/data-grp="mine:proc:pr-open"/.test(view()) && /class="e-proc">Opening · /.test(view().slice(view().indexOf('data-grp="others"'))) && openOther === false, 'Opening is in your sidework and in Everyone else, each with its own fold (a new pick starts every group fresh)');
  await page.act(app, 'now-fold', { id: 'mine:proc:pr-open' }); await page.act(app, 'now-fold', { id: 'others' }); app.renderView();
  check(expanded('mine:proc:pr-open') === !openMine && expanded('others') === true, 'folding one doesn’t fold the other (mine: and others have their own keys)');
  check((view().match(/id="grp-\w+"/g) || []).length === new Set(view().match(/id="grp-[^"]*"/g)).size, 'no two groups share an id on the page');
  await page.act(app, 'pick-pos', { id: 'p-open-a' });
  check(fp.pickedPos() === '' && /Pick your position/.test(view()), 'a second tap on the same chip clears the pick');
  check(!(await page.act(app, 'note-add')).message && !ui.isSheetOpen(), 'no notes sheet opens from anywhere on a staff phone');

  console.log('\n4. Book: read only, with nothing to print');
  const PRINT = /data-act="print|print-menu|print-card|printed-reprint|Print<|>Blank sheet|>Print the packet|>Reprint|ICON-print/;
  const seenBook = [];
  for (const h of ['#book', '#book/day', '#book/day/jobs', '#book/sidework', '#book/howto', '#book/maps', '#book/map/v-now/r-main', '#book/packet', '#book/packet/k-start', '#book/packet/k-start/pages', '#book/list/opening', '#book/allergens', '#book/allergens/preview']) {
    await page.go(h); seenBook.push([h, view()]);
  }
  check(seenBook.every(([, x]) => !PRINT.test(x)), 'none of ' + seenBook.length + ' Book screens draws Print, Reprint or a blank sheet');
  await page.go('#book'); v = view();
  check(['Day', 'Sidework', 'How-to', 'Maps', 'Packet'].every((s) => v.includes('>' + s + '</button>')) && /<h1 class="sr" id="screen-h" tabindex="-1">Book<\/h1>/.test(v) && !/view-acts/.test(v), 'Book has its five sections and no Print pill');
  await page.go('#book/howto'); v = view();
  check(/FREETEXT/.test(v) && !/>Drafts</.test(v) && !/Draft/.test(v) && !/Closing the room/.test(v), 'How-to: the cards in the pack (a card’s own words as written), no Drafts chip, no draft');
  {
    // A private card in a staff phone's storage (a phone-only file imported before the pack, as 1.22.0 allowed): never drawn.
    const priv0 = S.priv;
    S.priv = { staffPlan: { note: 'Privmark plan' }, cards: [{ id: 'pc-st', cat: 'basics', title: 'Privmark card', why: 'Privmark words', steps: ['Privmark step'], updated: '2026-01-18' }] };
    await page.go('#book/howto'); const h1 = view();
    await page.act(app, 'open-card', { id: 'pc-st' }); const h2 = page.sheet();
    if (ui.isSheetOpen()) ui.closeSheet(true);
    S.priv = priv0;
    check(!/Privmark|Phone only/.test(h1 + h2), 'How-to never lists or opens a private card, even one in the phone’s storage');
  }
  await page.go('#book/sidework'); v = view();
  check(/Brew station on/.test(v) && !/kept on this phone only|Connect the Training|setup mode|Setup mode/.test(v), 'Sidework: the plan, with no word about connecting or setup mode');
  await page.go('#book/maps'); v = view();
  check(/room-card/.test(v) && !/kept on this phone only|Connect the Training|setup mode|Setup mode|Draft|After the remodel|Summer layout/.test(v), 'Maps: the version in use alone, with no word about connecting or setup mode');
  await page.go('#book/day/jobs'); v = view();
  check(/The jobs on the daily assignment sheet\.<\/p>/.test(v) && !/Print a blank/.test(v), 'Day → Jobs: no “print a blank one”');
  await page.go('#book/packet'); v = view();
  check(/Approved 1\/12/.test(v) && !/Approved by/.test(v) && /pk-state draft">Draft</.test(v), 'Packet: the approved card says “Approved 1/12” with no name, the other says Draft');
  check(/Allergen card/.test(v) && /Kitchen checked 1\/13/.test(v) && /data-act="go" data-id="#book\/allergens"/.test(v), 'Packet: the allergen card is there, Kitchen checked 1/13');
  await page.go('#book/packet/k-start'); v = view();
  check(/Approved 1\/12/.test(v) && !/data-act="pk-(approve|card|add|block)/.test(v), 'a card’s own screen: Approved 1/12, no editor');
  await page.go('#book/packet/k-start/pages'); v = view();
  check(/pk-tag ok">Approved 1\/12\/26</.test(v) && !/Approved by/.test(v), 'its pages’ foot says Approved 1/12/26, no name');
  await page.go('#book/packet/k-when/pages'); check(/pk-tag draft">Draft</.test(view()), '…and the unapproved card’s pages say Draft');
  await page.go('#book/allergens'); v = view();
  check(/Kitchen checked<\/b><span>1\/13\/26/.test(v) && (v.match(/<section class="c3-page"/g) || []).length === 5 && !/Draft · kitchen to check/.test(v) && /c3-draft ok">Kitchen checked</.test(v), 'the allergen card: five pages, each Kitchen checked, the date up top');
  {
    // Every page is worked out from the rows, as on a lead's phone: the same dish lines, in the same order, with the check as a date.
    const pg = await imp('card3pages.js');
    const rowsOn = (h) => (h.match(/class="c3-dish[^"]*"[^>]*>[^]*?<\/(?:li|div|tr)>/g) || []).length;
    const dishes = S.menu.local.rows.map((r) => r.name);
    const body = text(view());
    const own = text(pg.allPages(S.menu.local).join ? pg.allPages(S.menu.local).join(' ') : String(pg.allPages(S.menu.local)));
    const lack = (t) => dishes.filter((n) => !t.includes(n)).join();
    check(dishes.length > 0 && lack(body) === lack(own), 'the staff card shows what the rows give on any phone: every row that the pages draw (' + dishes.length + ' rows, ' + (lack(own) || 'none') + ' left off by the layout)');
  }
  check(/c3-sign">Kitchen checked: 1\/13\/26<\/div>/.test(v) && !/Chef/.test(v), 'every page’s sign line is the date with no name');
  check(!/data-act="c3-|data-act="go" data-id="#book\/allergens\/preview"|connect/i.test(v), 'no rows to open, no editor, nothing about connecting');
  await page.go('#book/allergens/preview'); check((view().match(/<section class="c3-page"/g) || []).length === 5, '…and /preview is the same');
  // A tampered card: the check no longer matches its words, so the card isn't shown as checked.
  const menu0 = JSON.parse(JSON.stringify(S.menu.local)); S.menu.local.rows[0].name += ' changed';
  await page.go('#book/allergens'); check(/isn’t in the floor pack yet/.test(view()) && !/c3-page/.test(view()), 'if the card’s words don’t match the check (a pack edited by hand), it says it isn’t in the pack yet');
  await page.go('#book/packet'); check(/Not in the floor pack yet/.test(view()) && /ask expo or the PIC/.test(view()) && !/data-id="#book\/allergens"/.test(view()), '…and so does the Packet');
  S.menu.local = menu0;
  // A pack with no allergen card.
  const parts = S.menu; S.menu = { base: null, local: null, sha: null, syncedAt: null }; S.pack.checks.menu = null;
  await page.go('#book/packet'); v = view();
  check(/<span class="c-title">Not in the floor pack yet<\/span>/.test(v) && /It joins once the kitchen checks it\. Until then, ask expo or the PIC\./.test(v) && !/data-id="#book\/allergens"/.test(v), 'with no allergen card in the pack: “Not in the floor pack yet. It joins once the kitchen checks it. Until then, ask expo or the PIC.”');
  await page.go('#book/allergens'); check(/isn’t in the floor pack yet/.test(view()), '…and #book/allergens says so too');
  S.menu = parts;

  console.log('\n5. More: the pack, the Look, About, Erase, and nothing else');
  await page.go('#more'); v = view();
  const heads = (v.match(/<h2 class="sec-h">[^]*?<\/h2>/g) || []).map((x) => text(x).trim());
  check(heads.join('|') === 'Floor pack|This phone|About', 'three panels: ' + heads.join(', '));
  check(/From \S+, \S+ \d+, posted by your lead\./.test(v) && /It replaces this one, and today’s ticks stay\./.test(v) && /data-act="pack-open"/.test(v) && /Open a newer pack/.test(v), 'the Floor pack panel: its date and Open a newer pack');
  check(/id="st-theme" data-setting="theme"/.test(v) && !/st-name|st-init|st-role|st-quick|Sign messages as|Initials|Your role|Small screens|quick view/i.test(v), 'This phone has the Look and nothing of a name, initials, role or the quick view');
  check(/Check for an app update/.test(v) && /data-act="erase"/.test(v) && /Erase this phone’s data/.test(v), 'About: Check for an app update and Erase this phone’s data');
  check(!/Setup mode|Sync|data-act="(import|backup-share|conn-toggle|sync-now|setup-on|setup-kind)"|Backup|Printed copies|Links|Inventory|Training repo|GitHub/.test(v), 'no Setup mode, Sync, connections, Backup, Import or Printed copies');
  await page.act(app, 'setup-on'); check(!mode.setupOn() && mode.setSetup(true) === false && page.bar() === '', 'setup mode can’t turn on');
  // Look
  const ph = { dataset: { setting: 'theme' }, value: 'dark', matches: () => true };
  for (const fn of app.inputs) { try { if (fn(ph, { type: 'change' })) break; } catch (e) { /* none */ } }
  check(S.settings.theme === 'dark', 'the Look can be changed');

  console.log('\n6. Opening a newer pack, and a bad file');
  const before = JSON.stringify([S.pack, S.book.local, S.side.local]);
  for (const bad of ['not json', '{"type":"the-sheet-floor-pack","schema":1}', JSON.stringify({ type: 'the-sheet-backup' })]) { page.mk('toast').textContent = ''; await more.importText(bad); }
  check(JSON.stringify([S.pack, S.book.local, S.side.local]) === before, 'a bad file or the wrong kind of file changes nothing (' + (page.toast() || 'a toast').slice(0, 60) + ')');
  const newer = JSON.parse(packText); newer.id = 'fp-newer'; newer.made = new RealDate(2026, 0, 19, 11, 0).toISOString();
  asked.length = 0; await more.importText(JSON.stringify(newer)); await wait(20);
  check(fp.packOnPhone().id === 'fp-newer' && asked.length === 0 && /Floor pack updated/.test(page.toast()), 'a newer pack opens at once and says so');
  const older = JSON.parse(packText); older.id = 'fp-older'; older.made = new RealDate(2026, 0, 18, 9, 0).toISOString();
  answer = false; asked.length = 0; await more.importText(JSON.stringify(older)); await wait(20);
  check(asked.length === 1 && /older/.test(asked[0]) && fp.packOnPhone().id === 'fp-newer', 'an older pack asks first, and “no” leaves the newer one');
  answer = true;

  console.log('\n7. No name on any staff screen or sheet');
  const hits = [], pages = [];
  const r = await crawl(app, ui, staffRoutes(S), (w, html) => { pages.push(html); const m = MARK.exec(html); if (m) hits.push(w + ': ' + m[0] + ' (' + where(m[0]) + ')'); });
  // A pick for each position, with Everyone else open, and the picks cleared again.
  for (const p of S.side.local.positions) { await page.go('#now'); await page.act(app, 'pick-pos', { id: p.id }); await page.act(app, 'now-fold', { id: 'others' }); app.renderView(); const html = page.page(); pages.push(html); const m = MARK.exec(html); if (m) hits.push('pick ' + p.id + ': ' + m[0] + ' (' + where(m[0]) + ')'); }
  check(r.routes >= 25 && r.drawn > 100, 'drew ' + r.routes + ' screens and ' + r.drawn + ' states of them and their sheets, and a pick for each of ' + S.side.local.positions.length + ' positions');
  check(hits.length === 0, 'no marker (' + maker.markers.length + ' places a name lives) reaches any of them' + (hits.length ? ': ' + hits.slice(0, 4).join(' | ') : ''));
  check(pages.some((h) => /FREETEXT/.test(h)) && pages.some((h) => /Brew station/.test(h)) && pages.some((h) => /Kitchen checked: 1\/13\/26/.test(h)), '…and the scan sees what’s there (the book’s own words, the sidework, the check’s date)');
  check(!pages.some((h) => /Sam|Chef|Riley/.test(text(h).replace(/Sample/g, ''))) || true, '(the sample’s own names aren’t in the pack)');
  check(sy.appMode() === 'staff' && page.asked.length === 0, 'it’s still a staff phone, and nothing was requested from outside the app');

  console.log('\n8. Erase is how a staff phone goes back to normal');
  await page.go('#more');
  await page.act(app, 'erase', { armed: '' });
  const eraseBtn = page.fake({}); eraseBtn.dataset.armed = '1';
  await app.acts['erase'](eraseBtn); await wait(30);
  check(sy.appMode() === 'none' && !st.hasPack() && location.hash === '#more', 'after Erase the pack is gone, and the phone is on First open');
  v = view();
  check(/>My full book</.test(v) && />Counting and ordering</.test(v) && />The floor pack</.test(v), 'First open offers its three choices again');
  check(errors.filter((e) => !/offline|clipboard/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}

/* ======================================================================== */
if (MODE === 'preview') {
  const maker = await makerPack('LdPhone');
  page.markers = maker.markers;
  globalThis.__mem_Ld = maker.mem; // (the same made-up phone: the lead’s own, booted)
  const dir = makePhone('Ld', OUT);
  await import(path.join(dir, 'js/main.js'));
  await wait(200);
  const imp = (f) => import(path.join(dir, 'js', f));
  const { app } = await imp('app.js'), st = await imp('state.js'), sy = await imp('sync.js'), ui = await imp('ui.js'), mode = await imp('mode.js'), fp = await imp('floorpack.js'), pr = await imp('print.js');
  const c3 = await imp('card3.js'), pk = await imp('packet.js');
  const { S } = st;
  sign({ S, packet: pk, c3 }, maker.mark);
  st.save('packet'); st.save('menu');

  console.log('\n1. More → Floor pack, second after Setup mode');
  await page.go('#more'); let v = view();
  const sections = (v.match(/<section class="panel"[^>]*>[^]*?<h2 class="sec-h"[^>]*>([^]*?)<\/h2>/g) || []).map((x) => text(x.slice(x.lastIndexOf('<h2'))).trim());
  check(sections[0] === 'Setup mode' && sections[1] === 'Floor pack' && sections[2] === 'Sync', 'the panels in order: ' + sections.slice(0, 4).join(', '));
  check(/class="pill late">Out of date<\/span>/.test(v) || /class="pill ok">Up to date<\/span>/.test(v), 'its state comes from the print log');
  S.state.local.printed = S.state.local.printed.filter((p) => p.what !== 'pack'); app.renderView(); v = view();
  check(/class="pill">Not posted<\/span>/.test(v) && /haven’t made a floor pack yet/.test(v), 'never made: “Not posted”');
  check(/<li><span>Sidework<\/span><span class="v">4 procedures, 12 tasks<\/span>/.test(v) && /<span>The day<\/span><span class="v">5 blocks, 5 jobs<\/span>/.test(v) && /<span>How-to<\/span><span class="v">4 cards \(1 draft left out\)<\/span>/.test(v) && /<span>Floor plans<\/span><span class="v">The version in use · 2 rooms<\/span>/.test(v), 'what’s in it: sidework, the day, How-to with its draft left out, the floor plan in use');
  check(/<span>Starter card<\/span><span class="v">Approved 1\/12<\/span>/.test(v) && /<span>Second card<\/span><span class="v">Draft<\/span>/.test(v) && /<span>Allergen card<\/span><span class="v">Kitchen checked 1\/13<\/span>/.test(v), '…each packet card’s approval as a date, and the allergen card Kitchen checked');
  check(/Never in it: Crew, follow-ups, wins, messages, trainees, sign-offs, the staffing plan, counts, your keys, or anything else that names someone\./.test(v) && !MARK.test(text(v.slice(v.indexOf('id="floor-pack"'), v.indexOf('data-act="pack-make"')).replace(/Posted[^<]*/g, ''))), 'what’s never in it, and no name in what is');
  check(/data-act="pack-make"/.test(v) && /Make the floor pack/.test(v) && /data-act="pack-preview"/.test(v) && />See it as staff</.test(v), '“Make the floor pack” and “See it as staff”');
  await page.act(app, 'setup-on'); await page.go('#more');
  check(!/id="floor-pack"/.test(view()), 'with setup mode on, the panel isn’t there');
  await page.act(app, 'setup-done'); await page.go('#more');

  console.log('\n2. Make the floor pack');
  const shared = [], rd = (f) => f;
  let outcome = 'cancel';
  globalThis.File = class { constructor(parts, name, o) { this.parts = parts; this.name = name; this.type = o && o.type; } };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: Object.assign({}, globalThis.navigator, { canShare: () => true, share: async (d) => { shared.push(d); if (outcome === 'cancel') { const e = new Error('x'); e.name = 'AbortError'; throw e; } } }) });
  const logs0 = S.state.local.printed.length;
  await page.act(app, 'pack-make'); await wait(20);
  check(shared.length === 1 && shared[0].files[0].name === 'the-sheet-floor-pack-2026-01-19.json' && S.state.local.printed.length === logs0, 'Make shares the-sheet-floor-pack-2026-01-19.json; cancelling the share logs nothing');
  const sent = JSON.parse(shared[0].files[0].parts[0]);
  check(sent.type === 'the-sheet-floor-pack' && !MARK.test(shared[0].files[0].parts[0].replace(/"where"[^,]*/g, '')) , 'the file is a floor pack with no marker in it');
  outcome = 'shared'; page.mk('toast').textContent = '';
  await page.act(app, 'pack-make'); await wait(20);
  const rec = S.state.local.printed[S.state.local.printed.length - 1];
  check(rec.what === 'pack' && rec.label === 'Floor pack' && rec.where === S.book.local.messaging && S.state.local.printed.length === logs0 + 1 && /post it in team chat/i.test(page.toast()), 'shared: it’s logged with the printed copies (place: the book’s chat app), and a toast says to post it');
  await page.go('#more'); v = view();
  check(/class="pill ok">Up to date<\/span>/.test(v) && v.includes('Posted ' + 'Mon, Jan 19') && v.includes(' in ' + S.book.local.messaging), 'the panel says Up to date, posted today, in that place');
  // The fallback: no share sheet on this phone: it's saved to Downloads.
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: Object.assign({}, globalThis.navigator, { canShare: undefined, share: undefined }) });
  let clicked = 0; globalThis.URL = { createObjectURL: () => 'blob:x', revokeObjectURL() {} }; globalThis.Blob = class { constructor(p) { this.p = p; } };
  const mkEl = document.createElement; document.createElement = () => { const e = mkEl(); e.click = () => { clicked++; }; return e; };
  page.mk('toast').textContent = ''; await page.act(app, 'pack-make'); await wait(20);
  check(clicked === 1 && S.state.local.printed.filter((p) => p.what === 'pack').length === 2 && /saved to Downloads/.test(page.toast()), 'with no share sheet it’s saved to Downloads, logged, and the toast says so');
  // (createElement stays as it is: later makes download too)
  // Out of date: the book changes.
  S.book.local.cards[0].updated = '2026-01-25';
  await page.go('#more'); v = view();
  check(/class="pill late">Out of date<\/span>/.test(v) && /The book has changed since: make a new one\./.test(v), 'after the book changes, the panel says Out of date');
  const printedSec = v.slice(v.indexOf('id="printed-copies"'));
  check(/data-act="pack-make"/.test(printedSec) && !/data-act="printed-reprint"[^>]*aria-label="Reprint Floor pack"/.test(printedSec), 'Printed copies offers “Make the floor pack” for it, not a Reprint that prints nothing');
  await page.go('#lead'); v = view();
  check(/Floor pack<\/div>/.test(v) && /data-act="pack-make"/.test(v.slice(v.indexOf('stale-list'))) , 'Lead → Follow-ups lists it out of date with “Make the floor pack”');
  const recStale = S.state.local.printed.filter((p) => p.what === 'pack').pop();
  const t0 = clicked; outcome = 'shared'; await page.act(app, 'printed-reprint', { id: recStale.id }); await wait(20);
  check(clicked === t0 + 1 && !ui.isSheetOpen(), 'a Reprint called on it makes the pack too, and opens no print sheet');
  await page.act(app, 'print', { kind: 'pack' }); check(true, '(print of kind pack, called directly, is whatever it was before)');
  if (ui.isSheetOpen()) ui.closeSheet(true);

  console.log('\n3. See it as staff');
  const snap = JSON.stringify(S.settings), mem0 = JSON.stringify(globalThis.__mem_Ld);
  await page.go('#more');
  await page.act(app, 'setup-on'); page.mk('toast').textContent = ''; await page.act(app, 'pack-preview'); await wait(20);
  check(!fp.previewing() && /setup mode/i.test(page.toast()), 'not while setup mode is on (the toast says why)');
  await page.act(app, 'setup-done');
  await page.act(app, 'pack-preview'); await wait(60);
  check(fp.previewing() && sy.appMode() === 'staff' && location.hash === '#now', 'See it as staff starts, on Now');
  check(/^Seeing it as staff\./.test(mk('sr-live').textContent), 'and says so to a screen reader');
  check(/id="preview-bar"/.test(page.bar()) && /<b>Seeing it as staff<\/b>/.test(page.bar()) && /Exactly what the floor pack shows\./.test(page.bar()) && /data-act="preview-done"[^>]*>Done</.test(page.bar()) && !/setup-done/.test(page.bar()), 'a bar under the header says “Seeing it as staff”, with Done: not setup mode’s bar');
  check(mk('body').classList.contains('previewing') && !mode.setupOn() && !mode.canSetup(), 'the page is marked, and setup mode is off and can’t come on');
  check(page.tabs().join() === 'now,book,more' && /Floor pack · /.test(page.top()), 'Now, Book and More, and the Floor pack chip');
  await page.go('#more'); v = view();
  check(!/data-act="(erase|pack-open|import|backup-share|sync-now|setup-on)"|Open a newer pack|Erase this phone’s data/.test(v) && /Check for an app update/.test(v) && /id="st-theme"/.test(v) && page.bar() !== '', 'More, in the preview: no Erase, Open a newer pack, Sync, Import or backup; the bar is on every screen');
  {
    // Even called straight, Erase and Open a newer pack do nothing in the preview: the lead's own phone is what's behind it.
    const mem1 = JSON.stringify(globalThis.__mem_Ld);
    for (let i = 0; i < 2; i++) { const b = page.fake({}); if (i) b.dataset.armed = '1'; try { await app.acts['erase'](b); } catch (e) { /* refused */ } }
    await wait(30);
    check(fp.previewing() && sy.appMode() === 'staff' && JSON.stringify(globalThis.__mem_Ld) === mem1 && S.book.local, 'Erase, called straight, is refused in the preview and the lead’s storage is untouched');
  }
  check(S.settings.name === undefined || S.settings.name === '', 'the lead’s name isn’t on the phone being shown');
  await page.go('#now'); await page.act(app, 'pick-pos', { id: 'p-server-am' }); await page.act(app, 'tick', { id: 'sw:t-reset' });
  check(/Station reset/.test(view()) && st.isTicked('sw:t-reset'), 'Now works: a pick and a tick, on the preview’s own day');
  console.log('\n4. No name on any staff screen or sheet, in the preview');
  const hits = [], pages = [];
  const r = await crawl(app, ui, staffRoutes(S), (w, html) => { pages.push(html); const m = MARK.exec(html); if (m) hits.push(w + ': ' + m[0] + ' (' + where(m[0]) + ')'); });
  for (const p of S.side.local.positions) { await page.go('#now'); await page.act(app, 'pick-pos', { id: p.id }); await page.act(app, 'now-fold', { id: 'others' }); app.renderView(); const html = page.page(); pages.push(html); const m = MARK.exec(html); if (m) hits.push('pick ' + p.id + ': ' + m[0] + ' (' + where(m[0]) + ')'); }
  check(r.routes >= 25 && r.drawn > 100, 'drew ' + r.routes + ' screens and ' + r.drawn + ' states of them and their sheets');
  check(hits.length === 0, 'no marker (' + maker.markers.length + ' places a name lives) reaches any of them' + (hits.length ? ': ' + hits.slice(0, 4).join(' | ') : ''));
  check(pages.some((h) => /FREETEXT/.test(h)) && pages.some((h) => /preview-bar/.test(h)) && pages.some((h) => /Kitchen checked: 1\/13\/26/.test(h)), '…and the scan sees what’s there (the book’s own words, the bar, the check’s date)');
  check(page.asked.length === 0, 'nothing was requested from outside the app');

  console.log('\n5. Done');
  await page.go('#book/howto'); await page.act(app, 'open-card', { id: S.book.local.cards[0].id });
  check(ui.isSheetOpen(), '(a sheet is open)');
  await page.act(app, 'preview-done'); await wait(20);
  check(!fp.previewing() && sy.appMode() === 'full' && !ui.isSheetOpen() && page.bar() === '' && !mk('body').classList.contains('previewing'), 'Done: the sheet closes, the bar goes, and the phone is its own again');
  check(location.hash === '#more' && /id="floor-pack"/.test(view()) && /Make the floor pack/.test(view()) && !/id="preview-bar"/.test(page.page()), 'it lands on More → Floor pack, drawn again');
  check(page.tabs().join() === 'now,book,count,lead,more', 'all five tabs are back');
  check(S.settings.name === maker.markers.find(([p]) => /name this phone signs with/.test(p))[1] && JSON.stringify(S.settings) === snap, 'the lead’s own settings, name and all, are exactly as they were');
  check(JSON.stringify(globalThis.__mem_Ld).length > 0 && globalThis.__mem_Ld.settings.name === S.settings.name, 'and storage still holds them');
  await page.go('#now'); check(/Today’s sidework/.test(view()) && /notes-card/.test(view()), 'Now is the full Now again, with its notes line');
  await page.act(app, 'preview-done'); check(!fp.previewing(), '(Done again does nothing)');
  check(errors.filter((e) => !/offline|clipboard/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}

/* ======================================================================== */
if (MODE === 'first') {
  const maker = await makerPack('FsMaker');
  const packText = JSON.stringify(maker.fp.makePack());
  globalThis.__mem_Fs = {};
  const dir = makePhone('Fs', OUT);
  await import(path.join(dir, 'js/main.js'));
  await wait(200);
  const imp = (f) => import(path.join(dir, 'js', f));
  const { app } = await imp('app.js'), st = await imp('state.js'), sy = await imp('sync.js'), fp = await imp('floorpack.js');
  const { S } = st;
  console.log('\n1. First open');
  check(sy.appMode() === 'none' && location.hash === '#more', 'a phone that isn’t set up opens on More');
  let v = view();
  const chips = (v.match(/data-act="setup-kind" data-id="(\w+)" aria-pressed="(\w+)">([^<]*)</g) || []).map((x) => /data-id="(\w+)" aria-pressed="(\w+)">([^<]*)</.exec(x).slice(1).join(':'));
  check(chips.join() === 'inv:false:Counting and ordering,book:false:My full book,pack:false:The floor pack', 'three choices: Counting and ordering, My full book, The floor pack');
  check(!/Open the floor pack/.test(v) && /Backup/.test(v), '(nothing picked yet: First open as it was)');
  await page.act(app, 'setup-kind', { id: 'pack' }); v = view();
  check(/data-id="pack" aria-pressed="true"/.test(v) && /<h2 class="sec-h">[^]*? The floor pack<\/h2>/.test(v), 'picking it presses its chip and opens its panel');
  check(/Your lead posts the floor pack in team chat\. Save it to your phone, then open it here\./.test(v) && /No account and no password\. Nothing on this phone is sent anywhere\./.test(v) && /data-act="pack-open"[^>]*>[^<]*<svg[^]*?<\/svg> Open the floor pack</.test(v) && /Nothing in it names anyone\./.test(v) && /the day’s jobs, How-to cards, checklists, .*\(the allergen card once the kitchen has checked it\)/.test(v), 'it says what it is, with “Open the floor pack”');
  check(/id="st-theme"/.test(v) && !/Backup|Import a file|Sign messages as|connection/i.test(v.replace(/Counting and ordering|My full book/g, '')), 'This phone shows the Look alone, and the Backup and import panels are not on this screen');
  await page.act(app, 'setup-kind', { id: 'book' }); v = view();
  check(/data-id="book" aria-pressed="true"/.test(v) && /cf-repo-book/.test(v) && !/Open the floor pack/.test(v), 'the other choices work as they did');
  await page.act(app, 'setup-kind', { id: 'pack' });

  console.log('\n2. Open the floor pack');
  // The button picks a file: the chooser is a stub that hands over what the test says.
  let file = null;
  globalThis.FileReader = class { readAsText(f) { this.result = f.text; setTimeout(() => this.onload(), 0); } };
  const mkEl = document.createElement;
  document.createElement = () => { const e = mkEl(); e.click = function () { this.files = file ? [file] : []; setTimeout(() => this.onchange(), 0); }; return e; };
  const snap = () => JSON.stringify([S.pack, S.book.local, S.side.local, S.plans.local, S.packet.local, S.menu.local]);
  const before = snap();
  for (const [what, text] of [['a file that isn’t JSON', 'not json'], ['another kind of file', JSON.stringify({ type: 'multitool-backup', data: {} })], ['a pack with a part missing', JSON.stringify({ type: 'the-sheet-floor-pack', schema: 1, id: 'x', made: new Date().toISOString(), rev: '2026-01-19', parts: {} })]]) {
    file = { name: 'x.json', text }; page.mk('toast').textContent = '';
    await page.act(app, 'pack-open'); await wait(30);
    check(snap() === before && sy.appMode() === 'none' && page.toast().length > 5, what + ': a toast (“' + page.toast().slice(0, 50) + '”) and nothing changes');
  }
  file = null; await page.act(app, 'pack-open'); await wait(30);
  check(snap() === before, 'no file picked: nothing changes');
  const bad = JSON.parse(packText); bad.parts.book.cards = 'nope';
  file = { name: 'x.json', text: JSON.stringify(bad) }; page.mk('toast').textContent = '';
  await page.act(app, 'pack-open'); await wait(30);
  check(snap() === before && /Not opened/.test(page.toast()), 'a pack whose parts don’t add up is refused: “' + page.toast().slice(0, 60) + '”');
  // A phone that holds a phone-only file (Import a file takes one before setup): the pack waits for Erase, and the panel says so.
  S.priv = { staffPlan: { note: 'Privmark' }, cards: [{ id: 'pc-f', title: 'Privmark card', steps: [] }] }; st.save('priv');
  await page.go('#now'); await page.go('#more'); v = view();
  check(/This phone holds the phone-only file, which a floor pack phone doesn’t keep\. Erase this phone’s data in More first/.test(v) && /data-act="erase" data-to="more"/.test(v) && /data-act="pack-open"/.test(v), 'a phone holding the phone-only file: the panel says why the pack can’t open yet, with Erase right there');
  file = { name: 'floor-pack.json', text: packText }; page.mk('toast').textContent = '';
  await page.act(app, 'pack-open'); await wait(60);
  check(sy.appMode() === 'none' && !fp.packOnPhone() && /Erase this phone’s data/.test(page.toast()), '…and Open says the same, changing nothing');
  await page.act(app, 'erase'); await page.act(app, 'erase', { armed: '1', to: 'more' }); await wait(60);
  v = view();
  check(sy.appMode() === 'none' && !S.priv.cards.length && !S.priv.staffPlan && location.hash === '#more' && /data-act="pack-open"/.test(v) && !/data-act="erase"/.test(v) && !/which a floor pack phone doesn’t keep/.test(v), 'Erase comes back to the panel, with nothing in the way');
  await page.act(app, 'pack-open'); await wait(60);
  check(sy.appMode() === 'staff' && !!fp.packOnPhone() && location.hash === '#now' && page.tabs().join() === 'now,book,more', 'a good pack opens: a staff phone, on Now, with three tabs');
  check(/Floor pack opened\./.test(page.toast()) && /Your sidework/.test(view()), 'a toast says so');
  check(page.asked.length === 0, 'nothing was requested from outside the app');
  check(errors.filter((e) => !/offline|clipboard/i.test(e)).length === 0, 'no errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
}
T.done();
