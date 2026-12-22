// Boots the whole app (js/main.js) with a fake page, then visits every screen and checks each one
// draws without an error. Runs three phones: full app, count-only, and not set up. Then a full phone opened
// straight from an old link, twice (#lead/printed and #book/lists): it lands where the link points.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone, invPhone } from './lib/fixtures.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url);

/* The parent runs one child process per phone, because main.js can only boot once per process. */
if (!process.argv[2]) {
  const out = outDir();
  let bad = 0;
  for (const mode of ['full', 'inv', 'none', 'printed', 'lists', 'staff', 'preview']) {
    console.log('\n== ' + mode);
    const r = spawnSync(process.execPath, [ME, mode], { stdio: 'inherit', env: Object.assign({}, process.env, { THE_SHEET_TEST_OUT: out }) });
    if (r.status !== 0) bad++;
  }
  process.exit(bad ? 1 : 0);
}

const mode = process.argv[2];
const T = checker();
const els = {};
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', classList: { s: new Set(), toggle(c, on) { if (on === false) this.s.delete(c); else this.s.add(c); }, add(c) { this.s.add(c); }, remove(c) { this.s.delete(c); } }, setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() { this.scrolled = (this.scrolled || 0) + 1; }, querySelector: () => null });
const handlers = {};
globalThis.window = globalThis;
globalThis.document = {
  querySelector: (s) => (s.startsWith('#') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id),
  createElement: () => mk('x' + Math.random()), body: mk('body'), documentElement: mk('html'), activeElement: null, contains: () => false,
  visibilityState: 'visible', title: '', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); }
};
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.scrollTo = () => {};
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
globalThis.fetch = async () => { throw new TypeError('offline'); };

const name = { full: 'F', inv: 'I', none: 'N', printed: 'LinkP', lists: 'LinkL', staff: 'S', preview: 'V' }[mode];
const dir = makePhone(name, outDir());
// An old link the app is opened with: a bookmark, a link in a note, or a link tapped in another app.
const LINK = { printed: ['#lead/printed', '#more/printed', 'printed-copies', 'More’s Printed copies'], lists: ['#book/lists', '#book/day/checklists', '', 'Day → Checklists', '#book/list/opening'] }[mode]; // from, to, the part it scrolls to (or none), what that is, and something else on the screen
let packText = '';
if (mode === 'staff') {
  // A lead's phone makes the pack; the phone being tested opens it.
  const mem = fullPhone();
  globalThis.__mem_SMaker = mem;
  const maker = makePhone('SMaker', outDir());
  const ms = await import(path.join(maker, 'js/state.js')); await ms.load();
  const mc3 = await import(path.join(maker, 'js/card3.js')), mpk = await import(path.join(maker, 'js/packet.js'));
  mc3.setStamp(ms.S.menu.local, 'Chef', '2026-01-10', 'AA');
  (ms.S.packet.local.cards || []).forEach((c) => mpk.approve(c.id, 'Sam', '2026-01-10'));
  packText = JSON.stringify((await import(path.join(maker, 'js/floorpack.js'))).makePack());
}
globalThis['__mem_' + name] = mode === 'full' || mode === 'preview' || LINK ? fullPhone() : mode === 'staff' ? {} : mode === 'inv' ? invPhone() : {};
if (LINK) hash = LINK[0];

const errors = [];
const origErr = console.error; console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 300));
const { appMode } = await import(path.join(dir, 'js/sync.js'));
const wait = (ms = 20) => new Promise((r) => setTimeout(r, ms));
if (mode === 'staff') { await (await import(path.join(dir, 'js/views/more.js'))).importText(packText); await wait(60); }
if (mode === 'preview') { T.check(!!(await (await import(path.join(dir, 'js/floorpack.js'))).startPreview()).ok, 'See it as staff starts'); location.hash = '#now'; await wait(60); }
if (LINK) {
  const v = mk('view').innerHTML;
  T.check(location.hash === LINK[1] && v.includes(LINK[2] ? 'id="' + LINK[2] + '"' : LINK[4]) && !/Something went wrong/.test(v), 'opened at ' + LINK[0] + ': the address is now ' + location.hash + ', and the screen has ' + LINK[3]);
  if (LINK[2]) T.check(mk(LINK[2]).scrolled >= 1, '…and it scrolls there, as it does when the link is tapped in the app');
  console.error = origErr;
  T.check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  T.done();
}
T.check(appMode() === (mode === 'preview' ? 'staff' : mode), 'mode is ' + appMode());
const tabs = (mk('nav-in').innerHTML.match(/data-id="(\w+)"/g) || []).map((x) => x.slice(9, -1));
T.check(mode === 'inv' ? tabs.join() === 'count,more' : mode === 'staff' || mode === 'preview' ? tabs.join() === 'now,book,more' : tabs.length === 5, 'tabs: ' + tabs.join(', '));
for (const h of ['#now', '#book', '#book/cards', '#book/sheet', '#book/day', '#count', '#count/stock', '#count/totals', '#count/order', '#count/history', '#count/items', '#lead', '#lead/floor', '#lead/msgs', '#lead/train', '#lead/wins', '#lead/printed', '#lead/asks', '#lead/crew', '#lead/signoffs', '#book/howto', '#book/day/jobs', '#book/sidework/checklists', '#book/day/checklists', '#more/printed', '#more', '#quick', '#book/maps', '#book/map/v-now/r-main', '#book/allergens', '#book/allergens/preview', '#book/sidework', '#book/sidework/setup', '#book/sidework/plan', '#book/packet', '#book/packet/k-start', '#book/packet/k-when', '#book/packet/k-when/pages', '#book/packet/k-start/pages', '#book/packet/not-a-card', '#book/packet/not-a-card/pages']) {
  location.hash = h;
  await new Promise((r) => setTimeout(r, 10));
  const v = mk('view').innerHTML;
  const where = (/class="nav-b on"[^>]*data-id="(\w+)"/.exec(mk('nav-in').innerHTML) || [])[1];
  const broke = /Something went wrong/.test(v);
  T.check(v.length > 50 && !broke, h.padEnd(15) + ' → ' + where + (broke ? ': ' + v.slice(0, 200) : ''));
  T.check(/<h1 class="sr" id="screen-h"/.test(v) && / · The Sheet$/.test(document.title), '   has a page heading and title (' + document.title + ')');
}
if (mode === 'staff' || mode === 'preview') {
  // The routes that aren't the staff's land on Now, with Now's tab lit; Book and More keep theirs.
  for (const [h, tab] of [['#count', 'now'], ['#count/stock', 'now'], ['#count/order', 'now'], ['#lead', 'now'], ['#lead/crew', 'now'], ['#quick', 'now'], ['#now', 'now'], ['#book', 'book'], ['#book/packet', 'book'], ['#book/maps', 'book'], ['#more', 'more']]) {
    location.hash = h; await wait(10);
    const on = (/class="nav-b on"[^>]*data-id="(\w+)"/.exec(mk('nav-in').innerHTML) || [])[1];
    T.check(on === tab && (tab !== 'now' || /Today’s jobs/.test(mk('view').innerHTML)), h.padEnd(13) + ' lights ' + tab + (tab === 'now' ? ' and draws Now' : ''));
  }
  T.check(mode === 'preview' ? /id="preview-bar"/.test(mk('setup-root').innerHTML) && /data-act="preview-done"/.test(mk('setup-root').innerHTML) : mk('setup-root').innerHTML === '', mode === 'preview' ? 'the preview’s bar, with Done, is under the header' : 'a staff phone has no bar');
  T.check(!/data-id="(count|lead)"/.test(mk('nav-in').innerHTML), 'no Count or Lead tab');
}
if (mode === 'inv') T.check(!/data-id="(now|book|lead)"/.test(mk('nav-in').innerHTML), 'count-only phone never shows Now, Book or Lead');
if (mode === 'full') {
  location.hash = '#lead'; location.hash = '#now'; await new Promise((r) => setTimeout(r, 10));
  const nv = mk('view').innerHTML;
  T.check(/data-act="notes"/.test(nv) && /data-act="now-order"/.test(nv) && /data-act="now-crew"/.test(nv) && (nv.match(/class="now-blk"/g) || []).length === 1 && !/class="hero"|Today’s sidework|data-act="sw-/.test(nv), '#now draws Note, Order, Crew and the one time block that’s on');
  for (const [h, want] of [['#book/packet', /data-act="pk-open" data-id="k-when"/], ['#book/packet/k-when', /data-panel="4"/], ['#book/packet/k-when/pages', /class="pk-frame/], ['#book/packet/not-a-card', /data-act="go" data-id="#book\/packet"/]]) {
    location.hash = h; await new Promise((r) => setTimeout(r, 10));
    T.check(mk('view').innerHTML.includes('>Book: Packet</h1>') && want.test(mk('view').innerHTML) && / · The Sheet$/.test(document.title) && document.title.startsWith('Book: Packet'), h.padEnd(30) + ' draws the packet, under its own heading');
  }
}
if (mode === 'full' || mode === 'inv') {
  // Items: a line's panel, and the size opening how it's counted.
  const { app } = await import(path.join(dir, 'js/app.js'));
  const { setSetup } = await import(path.join(dir, 'js/mode.js'));
  location.hash = '#count/items'; await new Promise((r) => setTimeout(r, 10));
  const open = (a, data) => { mk('sheet-root').innerHTML = ''; app.acts[a]({ dataset: data, disabled: false, innerHTML: '', className: '', classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} }); return mk('sheet-root').innerHTML; };
  const pn = open('item-open', { id: 'ln-cups' });
  T.check(/role="dialog"/.test(pn) && /On hand/.test(pn) && /Case size/.test(pn) && /Order this time/.test(pn) && !/More:/.test(pn) && !/Something went wrong/.test(pn), 'Items: a line’s panel opens, in daily mode without its editor');
  setSetup(true);
  T.check(/More:/.test(open('item-open', { id: 'ln-cups' })), '…and in setup mode with it, behind More');
  const how = open('inv-how', { line: 'ln-cups' });
  T.check(/How it’s counted/.test(how) && /data-ie="unit"/.test(how), 'Items: in setup mode, tapping a size opens how it’s counted');
  setSetup(false);
  // The Order tab once its last line is removed.
  location.hash = '#count/order'; await new Promise((r) => setTimeout(r, 10));
  app.acts['ord-remove']({ dataset: { line: 'ln-tea' }, classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {} });
  app.renderView(); // this fake page has an element for every id, so the act takes it for Count and doesn't redraw
  const ov = mk('view').innerHTML;
  T.check(/Nothing is flagged yet/.test(ov) && /data-act="go" data-id="#count"/.test(ov) && !/Something went wrong/.test(ov), 'Order: removing the last line leaves the empty list, with a way to Count');
}
T.check(/Not connected|Synced|Changes|Sync problem|Connected|Syncing|Floor pack/.test(mk('top-in').innerHTML), 'status chip shows');
console.error = origErr;
T.check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
