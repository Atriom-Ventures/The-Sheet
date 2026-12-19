// Book, Lead and More as of 1.19 (js/views/book.js, side.js, lead.js, more.js and the routes in main.js), on the
// made-up book, plan and follow-ups in tests/fixtures: old links landing on their new places, Book's five
// sections, daily Sidework as a plain list with the leftover checklists at its end (and setup mode's tabs),
// Lead's five sections and its number, Crew without warnings, Printed copies in More with Reprint, out-of-date
// copies at the top of Follow-ups counted once, the three connections' names, and markup in shared values.
// The clock is fixed at a Monday. The section rows at a phone's width are in book-lead-more.py (real Chrome).
import fs from 'node:fs';
import path from 'node:path';
import { makePhone, outDir, checker, ROOT } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';

const T = checker();
const check = T.check;

/* A fixed clock: Monday 19 January 2026, 6:35 in the morning, local time. */
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 6, 35).getTime();
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };

const els = {}, handlers = {};
const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', checked: false, dataset: {}, style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, focus() {}, scrollIntoView() { this.scrolled = (this.scrolled || 0) + 1; }, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {}, getBoundingClientRect: () => ({ top: 0, left: 0, width: 0, height: 0, bottom: 0 }), matches: () => false });
globalThis.window = globalThis;
globalThis.document = { querySelector: (s) => (s.startsWith('#') && !s.includes(' ') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id), createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false, visibilityState: 'visible', title: '', addEventListener() {} };
globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
globalThis.removeEventListener = () => {};
globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
let hash = '';
globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
let copied = '';
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null, clipboard: { writeText: async (t) => { copied = t; } } } });
globalThis.fetch = async () => { throw new TypeError('offline'); };

// The app's every-15-seconds check for a new minute, kept here to run by hand (section 10).
const minuteTicks = [];
const realSetInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...rest) => { if (ms === 15000) { minuteTicks.push(fn); return 0; } return realSetInterval(fn, ms, ...rest); };

const seed = fullPhone({ clash: false });
globalThis.__mem_Blm = seed;
const dir = makePhone('Blm', outDir());
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await new Promise((r) => setTimeout(r, 200));
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, L } = await import(path.join(dir, 'js/state.js'));
const { isStale } = await import(path.join(dir, 'js/print.js'));
const { closeSheet } = await import(path.join(dir, 'js/ui.js'));
const { setSetup, SETUP_ONLY, SETUP_FIELDS } = await import(path.join(dir, 'js/mode.js'));
const lead = await import(path.join(dir, 'js/views/lead.js'));

const fake = (data) => ({ dataset: data || {}, disabled: false, innerHTML: '', textContent: '', value: '', type: 'text', checked: false, id: '', classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, removeAttribute() {}, closest: () => null });
const act = (a, data) => app.acts[a](fake(data));
const go = async (h) => { location.hash = h; await new Promise((r) => setTimeout(r, 5)); app.renderView(); return mk('view').innerHTML; };
const view = () => { app.renderView(); return mk('view').innerHTML; };
const sheetHTML = () => mk('sheet-root').innerHTML;
const here = () => app.route.tab + '/' + app.route.sub + (app.route.id ? '/' + app.route.id : '');
/* The labels of one row of section buttons: the buttons that have this action. */
const row = (v, a) => Array.from(v.matchAll(new RegExp('<button data-act="' + a + '" data-id="[^"]*" aria-pressed="(true|false)">([^<]*)</button>', 'g'))).map((m) => m[2]);
const lit = (v, a) => (new RegExp('<button data-act="' + a + '" data-id="([^"]*)" aria-pressed="true"').exec(v) || [])[1];
const after = (v, a, b) => v.indexOf(a) >= 0 && v.indexOf(b) > v.indexOf(a);
/* Daily screens draw no setup-only action and no setup-only field. */
const noEditors = (v) => !SETUP_ONLY.some((n) => v.includes('data-act="' + n + '"')) && !SETUP_FIELDS.some((n) => new RegExp('\\s' + n + '[=\\s>]').test(v));
const soak = '<img src=x onerror=alert(1)>';

console.log('\n1. Old links land on their new places');
setSetup(false);
const ROUTES = [
  ['#book/lists', '#book/sidework/checklists', 'book/sidework/checklists', /id="sw-checklists"/, 'Checklists: the end of Sidework'],
  ['#book/sheet', '#book/day/jobs', 'book/day/jobs', /data-act="sheet-shift"/, 'Sheet: Day → Jobs'],
  ['#book/cards', '#book/howto', 'book/howto', /id="card-q"/, 'Cards: How-to'],
  ['#book/allergens', '#book/allergens', 'book/allergens', /data-act="c3-filter"|class="c3-/, 'Allergen card: still under Packet'],
  ['#lead/floor', '#lead/crew', 'lead/crew', /id="sw-floor-h"/, 'Floor: Crew'],
  ['#lead/train', '#lead/signoffs', 'lead/signoffs', /data-act="tr-add"/, 'Training: Sign-offs'],
  ['#lead/printed', '#more/printed', 'more/printed', /id="printed-copies"/, 'Printed: More']
];
for (const [from, to, route, want, name] of ROUTES) {
  const v = await go(from);
  check(location.hash === to && here() === route && want.test(v), from.padEnd(18) + ' → ' + to + ' (' + name + ')');
}
check(lit(await go('#book/allergens'), 'go-sub') === 'packet', '…and the allergen card lights Packet in Book’s row');
check(mk('screen-h') && /Printed copies/.test((await go('#lead/printed'), document.title)), '#lead/printed has More’s Printed copies as its page title (' + document.title + ')');
check(mk('printed-copies').scrolled >= 1, '…and scrolls to it');
await go('#book/lists'); check(mk('sw-checklists').scrolled >= 1, '#book/lists scrolls to the checklists at the end of Sidework');
check(/id="sw-checklists"/.test(await go('#book/sidework/checklists')) && lit(await go('#book'), 'go-sub') === 'day', '#book opens Day');
for (const h of ['#book', '#book/day', '#book/day/jobs', '#book/howto', '#book/sidework', '#book/sidework/checklists', '#lead', '#lead/asks', '#lead/crew', '#lead/msgs', '#lead/signoffs', '#lead/wins', '#more', '#more/printed', '#book/list/standards']) {
  const v = await go(h);
  check(!/Something went wrong/.test(v) && v.length > 80 && noEditors(v), h.padEnd(28) + ' draws, with no setup-only action or field in daily mode');
}

console.log('\n2. Book: five sections on one row');
let v = await go('#book/day');
check(JSON.stringify(row(v, 'go-sub')) === JSON.stringify(['Day', 'Sidework', 'How-to', 'Maps', 'Packet']), 'Day, Sidework, How-to, Maps, Packet (' + row(v, 'go-sub').join(', ') + ')');
check(lit(v, 'go-sub') === 'day' && JSON.stringify(row(v, 'go-dsub')) === JSON.stringify(['Blocks', 'Jobs']) && lit(v, 'go-dsub') === 'blocks', 'Day has Blocks and Jobs, Blocks first');
check(/class="view-top book-top"/.test(v) && /data-act="print-menu"/.test(v) && /class="day-list"/.test(v), 'Blocks is the shape of the day, with Print');
v = await go('#book/day/jobs');
check(lit(v, 'go-sub') === 'day' && lit(v, 'go-dsub') === 'jobs' && JSON.stringify(row(v, 'sheet-shift')) === JSON.stringify(['AM', 'PM', 'Everyone']), 'Jobs: AM, PM and Everyone, under Day');
check(!/data-act="pick"|Pick my jobs|Pick yours on the Now screen/.test(v), '…with no “pick my jobs” (Now no longer has them)');
act('go-dsub', { id: 'blocks' }); await new Promise((r) => setTimeout(r, 5)); check(here() === 'book/day', 'Blocks goes back to #book/day');
v = await go('#book/howto');
check(lit(v, 'go-sub') === 'howto' && /Opening solo|opening-solo/.test(v) && /data-act="open-card"/.test(v), 'How-to lists the cards, with its search');
check(!/>Checklists</.test(await go('#book/day')) && !/>Cards</.test(v) && !/>Sheet</.test(v), 'no Checklists, Cards or Sheet in the row');

console.log('\n3. Daily Sidework: a plain list, the leftover checklists at its end');
v = await go('#book/sidework');
check(JSON.stringify(row(v, 'go-sub')) === JSON.stringify(['Day', 'Sidework', 'How-to', 'Maps', 'Packet']) && lit(v, 'go-sub') === 'sidework', 'Sidework lit in Book’s row');
check(!/data-act="sw-sub"|sw-fprio|sw-funsure|data-swfilter|class="chips"|class="chip"|class="badge"|to confirm|Draft|Plan a day|Setup mode/.test(v), 'no sub-tabs, filters, chips, Draft badges, “to confirm”, or pointers to setup mode');
check(/Opening <span class="mono small">6:00a–7:00a<\/span>/.test(v) && /Closing/.test(v) && (v.match(/class="sw-grp"/g) || []).length === 5, 'every procedure and the tasks with no procedure, each a group with its times (5 groups)');
check(/data-act="print" data-kind="swcard" data-id="pr-open" data-drafts="1"/.test(v) && /data-act="print-menu"/.test(v), 'Print for each procedure, and Print at the top');
check(/<span class="swtag p-always">Always<\/span><span class="main"><b>Fridge temps logged <mark class="blank">where\?<\/mark><\/b>/.test(v) && !/swtag p-(must|should|time)/.test(v), 'the Always tag stays, and no other tag');
check(/<span class="sw-who">Opener<\/span>/.test(v) && /Weekly|Mondays|Some days|Mon/.test(v) && /<span class="sub">When needed<\/span>/.test(v), 'who has each task; a task that isn’t every day says when');
const lastGroup = v.lastIndexOf('class="sw-grp"'), ck = v.indexOf('id="sw-checklists"');
check(ck > lastGroup && after(v, 'id="sw-checklists"', '>Server<') && after(v, '>Server<', '>Lead<'), 'the leftover checklists come last, by role');
check(/#book\/list\/opening/.test(v) && /#book\/list\/standards/.test(v) && /#book\/list\/lead-close/.test(v) && !/deep-clean/.test(v), '…every list that isn’t a draft; the drafted one (retired) stays out');
check(!/>Deep clean</.test(v) && !/· Draft/.test(v), '…and nothing says Draft');
v = await go('#book/list/standards');
check(/<button class="back" data-act="go" data-id="#book\/sidework\/checklists"[^>]*>[^<]*<svg[^>]*>.*?<\/svg> Checklists<\/button>/.test(v), 'a checklist’s back button goes back to the checklists, at the end of Sidework');
mk('sw-checklists').scrolled = 0;
v = await go('#book/sidework/checklists');
check(here() === 'book/sidework/checklists' && /id="sw-checklists"/.test(v) && mk('sw-checklists').scrolled >= 1 && noEditors(v), '…which is the daily list, scrolled to the checklists it came from');
v = await go('#book/sidework');
act('sw-fprio', { id: 'always' }); act('sw-task', { id: 't-brew' });
check(/Brew station on/.test(view()) && /Fridge temps logged/.test(view()) && !/data-act="sw-task"/.test(sheetHTML()), 'a setup-only action does nothing in daily mode, and the list shows everything');

console.log('\n4. Setup mode: Tasks, Checklists, Setup, Plan a day');
setSetup(true);
v = await go('#book/sidework');
check(JSON.stringify(row(v, 'sw-sub')) === JSON.stringify(['Tasks', 'Checklists', 'Setup', 'Plan a day']) && lit(v, 'sw-sub') === 'tasks', 'four tabs, Tasks first');
check(/data-act="sw-fprio"/.test(v) && /data-swfilter="pos"/.test(v) && /class="badge">Draft/.test(v) && /to confirm/.test(v) && !/id="sw-checklists"/.test(v), 'Tasks: the filters, the chips, Draft badges and what’s to confirm; no leftover list');
v = await go('#book/sidework/checklists');
check(lit(v, 'sw-sub') === 'checklists' && /Lists the procedures don’t cover/.test(v) && (v.match(/data-act="go" data-id="#book\/list\//g) || []).length === 5 && /Deep clean/.test(v) && /· Draft/.test(v) && /data-act="list-new"/.test(v), 'Checklists: every list (5), the retired one marked Draft, and New checklist');
check(/<h2 class="sec-h">Server<\/h2>/.test(v) && !/<h3 class="sec-h">Server/.test(v), '…with role headings one level under the page’s');
v = await go('#book/sidework/setup'); check(lit(v, 'sw-sub') === 'setup' && /data-act="sw-pos-edit"/.test(v), 'Setup: positions, procedures, lineups');
v = await go('#book/sidework/plan'); check(lit(v, 'sw-sub') === 'plan' && /id="sw-pday"/.test(v) && /Who covers what/.test(v), 'Plan a day');
v = await go('#book/list/standards');
check(/data-id="#book\/sidework\/checklists"[^>]*>[^<]*<svg[^>]*>.*?<\/svg> Checklists<\/button>/.test(v), 'in setup mode a checklist’s back button goes to the Checklists tab');
check(/data-act="list-edit"/.test(v), '…and its editor shows');
setSetup(false);
v = await go('#book/sidework/plan');
check(!/id="sw-pday"/.test(v) && /id="sw-checklists"/.test(v) && noEditors(v), 'turning setup mode off: the same address is the daily list again');

console.log('\n5. Lead: five sections, Follow-ups’ number, out-of-date copies');
const openN = () => (L().follow || []).filter((f) => f.status !== 'done').length;
const staleN = () => (L().printed || []).filter((p) => isStale(p).stale).length;
check(openN() === 2 && staleN() === 1, 'the made-up log has 2 open asks and 1 out-of-date copy');
v = await go('#lead');
check(JSON.stringify(row(v, 'go-lsub')) === JSON.stringify(['Follow-ups (3)', 'Crew', 'Messages', 'Sign-offs', 'Wins']), 'Follow-ups (3), Crew, Messages, Sign-offs, Wins (' + row(v, 'go-lsub').join(', ') + ')');
check(/class="view-top lead-top"/.test(v) && !/scroll-seg/.test(v), 'the row wraps (a grid), instead of scrolling sideways');
const staleHead = v.indexOf('Out of date on paper'), firstGroup = v.indexOf('<h2 class="sec-h">Manager');
check(staleHead > 0 && staleHead < firstGroup && v.indexOf('class="ask-add"') < staleHead, 'out-of-date copies sit at the top of Follow-ups: under Add, above the people’s asks');
check((v.match(/data-act="printed-reprint"/g) || []).length === 1 && /Full book/.test(v) && /Out of date<\/span>/.test(v), '…each once, with a reprint button');
check(!/data-act="printed-del"/.test(v) && /data-id="#more\/printed"/.test(v), '…and the full log is in More (no Remove here)');
L().printed.push({ id: 'pr2', what: 'cards', label: 'All cards', where: 'Wall', date: '2026-01-03', rev: '2026-01-01', updated: '2026-01-03' });
v = await go('#lead');
check(staleN() === 2 && row(v, 'go-lsub')[0] === 'Follow-ups (4)' && (v.match(/data-act="printed-reprint"/g) || []).length === 2, 'a second out-of-date copy: the number goes up by one, and it shows once');
L().printed.find((p) => p.id === 'pr2').rev = '2999-01-01';
v = await go('#lead');
check(staleN() === 1 && row(v, 'go-lsub')[0] === 'Follow-ups (3)', 'a copy that’s current doesn’t count');
// Reprints: a newer print of the same thing to the same place replaces the older copy, worked out as the log is
// read (state.json is synced, and another phone may still hold the old record).
const bookRev = isStale(L().printed.find((p) => p.id === 'pr1')).rev;
L().printed.push({ id: 'pr6', what: 'book', label: 'Full book', where: 'Wall', date: '2026-01-10', rev: bookRev, updated: '2026-01-10' },
  { id: 'pr7', what: 'cards', label: 'All cards', where: 'Back office binder', date: '2026-01-10', rev: '2999-01-01', updated: '2026-01-10' },
  { id: 'pr8', what: 'book', label: 'Full book with drafts', where: 'Back office binder', drafts: true, date: '2026-01-10', rev: '2999-01-01', updated: '2026-01-10' });
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (3)' && /data-act="printed-reprint" data-id="pr1"/.test(v), 'the same thing printed to another place, another thing to the same place, or a review copy with drafts: none of them replaces the old copy');
L().printed.splice(-3, 3);
const [ca, cb] = S.book.local.cards;
L().printed.push({ id: 'pr-ca', what: 'card', ref: ca.id, label: 'Card: ' + ca.title, where: 'Wall', date: '2026-01-02', rev: '2026-01-01', updated: '2026-01-02' },
  { id: 'pr-cb', what: 'card', ref: cb.id, label: 'Card: ' + cb.title, where: 'Wall', date: '2026-01-10', rev: '2999-01-01', updated: '2026-01-10' });
v = await go('#lead');
check(isStale(L().printed.find((p) => p.id === 'pr-ca')).stale && row(v, 'go-lsub')[0] === 'Follow-ups (4)' && /data-act="printed-reprint" data-id="pr-ca"/.test(v), '…nor does another card printed to the same wall');
L().printed.splice(-2, 2);
L().printed.push({ id: 'pr9', what: 'book', label: 'Full book', where: ' back office  BINDER ', date: '2026-01-10', rev: bookRev, updated: '2026-01-10' });
const log1 = JSON.stringify(L().printed);
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (2)' && !/Out of date on paper/.test(v) && !/data-act="printed-reprint"/.test(v), 'a newer print of the same thing to the same place: the old copy leaves Follow-ups and its number');
check(JSON.stringify(L().printed) === log1 && lead.staleCount() === 0 && !lead.floorSummary().includes('overdue'), '…worked out as the log is read: the log is exactly as it was');
v = await go('#more');
let pcs = v.slice(v.indexOf('id="printed-copies"'), v.indexOf('Backup</h2>'));
check(/Replaced<\/span>/.test(pcs) && !/data-act="printed-reprint" data-id="pr1"/.test(pcs) && /data-act="printed-del" data-id="pr1"/.test(pcs) && /Current<\/span>/.test(pcs), 'More still lists the old copy, as replaced (Remove, no Reprint), and the new one as current');
L().printed.find((p) => p.id === 'pr9').rev = '2026-01-01';
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (3)' && (v.match(/data-act="printed-reprint"/g) || []).length === 1 && /data-act="printed-reprint" data-id="pr9"/.test(v), 'once the newer copy is out of date too, only it shows, once');
L().printed.unshift({ id: 'pr10', what: 'book', label: 'Full book', where: 'Back office binder', date: '2026-01-10', rev: bookRev, updated: '2026-01-10' });
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (2)', 'a copy printed later the same day, at a newer revision, replaces it, wherever the sync put it in the log');
L().printed.splice(0, L().printed.length, ...JSON.parse(log1).filter((p) => p.id !== 'pr9'));
L().printed.push(Object.assign({}, L().printed.find((p) => p.id === 'pr1'), { id: 'pr11' }));
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (3)' && (v.match(/data-act="printed-reprint"/g) || []).length === 1 && /data-act="printed-reprint" data-id="pr11"/.test(v), 'two copies the same day at the same revision, to the same place: the one further down the log is the newer, and shows once');
L().printed.pop();
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups (3)', 'the reprint taken out of the log again: the old copy is back in Follow-ups');
act('printed-reprint', { id: 'pr1' });
check(/<input id="pr-where" value="Back office binder"/.test(sheetHTML()), 'Reprint fills in where the old copy went');
mk('pr-where').value = 'Back office binder';
act('print-go', { kind: 'book', id: '' });
await new Promise((r) => setTimeout(r, 30));
mk('pr-where').value = '';
v = await go('#lead');
check(L().printed.length === 3 && row(v, 'go-lsub')[0] === 'Follow-ups (2)' && !/Out of date on paper/.test(v), 'printing it logs the new copy, and the old one leaves Follow-ups');
L().printed.length = 0; L().follow.forEach((f) => { f.status = 'done'; });
v = await go('#lead');
check(row(v, 'go-lsub')[0] === 'Follow-ups' && !/Out of date on paper/.test(v), 'nothing open, nothing out of date: plain “Follow-ups”, no section');
check(!/>Printed</.test(v) && !/printedView/.test(v), 'no Printed section in Lead');
act('go-lsub', { id: 'crew' }); await new Promise((r) => setTimeout(r, 5)); check(here() === 'lead/crew', 'a section button goes to its address');

console.log('\n6. Crew: each person’s list, no warnings');
S.floor.people[0].pos = 'p-open-a'; S.floor.people[0].in = '07:00'; S.floor.people[1].pos = 'p-server-am'; S.floor.people[1].in = '07:00';
v = await go('#lead/crew');
const panel = v.slice(v.indexOf('id="sw-floor-h"'));
check(/Each person’s list/.test(panel) && /Sam · Opener/.test(panel) && /Riley · Morning server/.test(panel), 'the panel keeps each person’s list');
check(!/sw-sum|Every must-do|nobody on|Needs someone|Late|late|Moved to a backup|Can wait|Nobody is on then|isn’t in until|tasks? have no time/.test(panel), 'no summary line, Needs someone, Late, Moved or Can wait, though Sam is in after the brew station is due and a must-do has nobody on');
check(/<span class="swtag p-always">Always<\/span>/.test(panel) && !/swtag p-(must|should|time)/.test(panel), 'only the Always tag');
check(/class="view-top lead-top"/.test(v) && /data-act="brk-start"/.test(v), '…and the breaks board is as before');
act('sw-floor-copy', {}); await new Promise((r) => setTimeout(r, 5));
check(/Sam · Opener/.test(copied) && !/Needs someone|late|Late/.test(copied), 'Copy for team chat leaves the warnings out too');
S.floor.people.forEach((p) => { delete p.pos; });
v = await go('#lead/crew');
check(!/Needs someone|nobody on/.test(v), 'with nobody given a position there’s still no warning');
setSetup(true);
v = await go('#book/sidework/plan');
act('sw-ptog', { id: 'p-open-b' });
v = view();
check(/id="sw-pday"/.test(v) && /Moved to a backup/.test(v) && /Second opener is out/.test(v), 'Plan a day, in setup mode, still works out coverage and what moves');
setSetup(false);

console.log('\n7. More: Setup mode, Sync, Printed copies');
L().printed.push({ id: 'pr3', what: 'book', label: 'Full book', where: 'Back office binder', date: '2026-01-02', rev: '2026-01-01', updated: '2026-01-02' }, { id: 'pr4', what: 'cards', label: 'All cards', where: 'Wall', date: '2026-01-05', rev: '2999-01-01', updated: '2026-01-05' });
v = await go('#more');
const pos = (t) => v.indexOf(t);
check(pos('Setup mode') > 0 && pos('Setup mode') < pos('Sync') && pos('Sync') < pos('Printed copies') && pos('Printed copies') < pos('Backup</h2>') && pos('Backup</h2>') < pos('This phone'), 'order: Setup mode, Sync, Printed copies, then Backup and This phone');
const conns = v.slice(v.indexOf('class="conns"'), v.indexOf('Printed copies'));
check(/<b>Floor<\/b><div class="hint">[^<]+<\/div>/.test(conns) && /<b>Inventory<\/b><div class="hint">[^<]+<\/div>/.test(conns) && /<b>Training<\/b><div class="hint">[^<]+<\/div>/.test(conns), 'the connections read Floor, Inventory and Training, each with a line on what it holds');
check(!/<b>Book<\/b>/.test(conns) && !/Training \(/.test(conns), '…not Book, and no long list in the name');
check(/Checklists, cards, the day/.test(conns) && /Items, counts, orders/.test(conns) && /Floor plans, sidework, the packet/.test(conns), '…saying what each holds');
check(/Your role/.test(v) && pos('Your role') > pos('This phone'), '“Your role” is still in This phone');
const pc = v.slice(v.indexOf('id="printed-copies"'), v.indexOf('Backup</h2>'));
check((pc.match(/<li class="ask/g) || []).length === 2 && /Out of date<\/span>/.test(pc) && /Current<\/span>/.test(pc), 'Printed copies lists every logged print, out of date or current');
check((pc.match(/data-act="printed-reprint"/g) || []).length === 1 && /data-act="printed-reprint" data-id="pr3" aria-label="Reprint Full book"[^>]*>[^<]*<svg[^>]*>.*?<\/svg> Reprint<\/button>/.test(pc), 'Reprint only on the one that’s out of date');
act('printed-reprint', { id: 'pr3' });
check(/What to print|Full book/.test(sheetHTML()) && /data-act="print-go" data-kind="book"/.test(sheetHTML()), 'Reprint opens the print sheet for that copy');
closeSheet(true);
act('printed-del', { id: 'pr4' }); v = view();
check(L().printed.length === 1 && !/All cards/.test(v), 'Remove takes a copy out of the log');
L().printed.length = 0; v = await go('#more');
check(/Nothing logged yet/.test(v), 'an empty log says how it fills');

console.log('\n8. Markup in shared values stays text');
L().printed.push({ id: 'pr5', what: 'book', label: soak, where: soak, date: '2026-01-02', rev: '2026-01-01', updated: '2026-01-02' });
for (const h of ['#lead', '#more']) {
  v = await go(h);
  check(v.includes('&lt;img src=x onerror=alert(1)&gt;') && !/<img src=x/.test(v), h + ': a print’s label and place show as text');
}
check(/aria-label="Reprint &lt;img/.test(await go('#more')), '…also in its button’s name');
L().printed.length = 0;
const book = S.book.local;
const keep = [book.lists[0].name, book.assignments[0].text, book.cards[0].title];
book.lists[0].name = soak; book.assignments[0].text = soak; book.cards[0].title = soak;
for (const h of ['#book/sidework', '#book/day/jobs', '#book/howto']) { v = await go(h); check(!/<img src=x/.test(v) && v.includes('&lt;img'), h + ': a list, job and card title show as text'); }
[book.lists[0].name, book.assignments[0].text, book.cards[0].title] = keep;
const W = S.side.local; const pn = W.procedures[0].name, tn = W.tasks[0].name, ps = W.positions[0].name;
W.procedures[0].name = soak; W.tasks[0].name = soak; W.positions[0].name = soak;
v = await go('#book/sidework');
check(!/<img src=x/.test(v) && (v.match(/&lt;img src=x/g) || []).length >= 3, 'daily Sidework: a procedure, task and position name show as text');
[W.procedures[0].name, W.tasks[0].name, W.positions[0].name] = [pn, tn, ps];

console.log('\n9. Words');
v = await go('#lead');
check(/Sign-offs/.test(v) && !/>Training</.test(v) && !/>Floor</.test(v) && /Crew/.test(v), 'Lead’s sections use Crew and Sign-offs, not Floor or Training');
check(lead.floorSummary().includes('Crew') && lead.floorSummary().includes('#lead/crew'), 'the quick view’s tile text and link say Crew');

console.log('\n11. Crew, not Floor, for the crew board (Floor is the book’s repo now)');
closeSheet(true);
/* The quick view's tile for the crew board: the one that goes to Lead. Its address, its name and its line. */
const quickTile = (h) => { const i = h.indexOf('data-act="quick-go" data-id="#lead/'); return i < 0 ? [] : (/^<button class="qt" data-act="quick-go" data-id="([^"]*)">(?:<svg[\s\S]*?<\/svg>)?<b>([^<]*)<\/b><span>([^<]*)<\/span><\/button>/.exec(h.slice(h.lastIndexOf('<button', i))) || []).slice(1); };
v = await go('#quick');
let qt = quickTile(v);
check(JSON.stringify(qt) === JSON.stringify(['#lead/crew', 'Crew', '2 on']), 'the quick view’s tile: Crew, 2 on, and it opens Crew (' + qt.join(' | ') + ')');
const people0 = S.floor.people.slice(); S.floor.people.length = 0;
qt = quickTile(await go('#quick'));
check(qt[1] === 'Crew' && qt[2] === 'Add who’s on', '…with nobody on: Crew, Add who’s on (' + qt.join(' | ') + ')');
S.floor.people.push(...people0);
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
const sc = (manifest.shortcuts || []).find((x) => /lead/.test(x.url));
check(sc && sc.name === 'Crew' && sc.short_name === 'Crew' && sc.url === './#lead/crew' && !(manifest.shortcuts || []).some((x) => /Floor|floor/.test(x.name + x.short_name + x.url)), 'the app icon’s shortcut: Crew, to #lead/crew');
await go('#lead/crew'); act('fp-edit', { id: S.floor.people[0].id });
let sh = sheetHTML();
check(/<div class="sheet-eb">Crew<\/div>/.test(sh) && /aria-label="Remove from Crew"/.test(sh) && !/Floor|the floor/.test(sh), 'the person sheet says Crew, and “Remove from Crew”');
closeSheet(true);
act('floor-copy', {}); await new Promise((r) => setTimeout(r, 5));
check(/^Crew · \d/.test(copied) && !/Floor/.test(copied) && /Crew status copied/.test(mk('toast').textContent), 'Copy status starts “Crew · time”, and says Crew status copied');
setSetup(true);
v = await go('#book/sidework/plan');
check(/today’s Crew board/.test(v) && !/Floor board/.test(v), 'Plan a day: nothing here changes today’s Crew board');
setSetup(false);
v = await go('#more');
check(/the Crew board/.test(v) && /Crew board, trainees/.test(v) && !/floor board/i.test(v) && /Floor repo/.test(v), 'More: Backup and About call it the Crew board; the Floor repo keeps its name');
check(lead.floorSummary().includes('#lead/crew') && !/Floor/.test(lead.floorSummary()), 'nothing on the board’s tile says Floor');

console.log('\n10. Crew keeps time, as Floor did: its breaks are drawn again every minute');
closeSheet(true);
NOW = new RealDate(2026, 0, 19, 9, 55).getTime();
const pp = S.floor.people[0];
pp.in = '07:00'; pp.out = '15:00'; pp.breaks = [];
const keepRest = S.floor.people.slice(1); S.floor.people.length = 1;
await go('#lead/crew');
check(/class="fp soon"/.test(mk('view').innerHTML) && !/class="fp late"/.test(mk('view').innerHTML), 'at 9:55, a rest break due by 10:00 shows as due soon');
NOW = new RealDate(2026, 0, 19, 10, 5).getTime();
minuteTicks.forEach((f) => f());
check(minuteTicks.length > 0 && /class="fp late"/.test(mk('view').innerHTML), 'at 10:05, with nothing tapped, the minute’s redraw shows it overdue');
S.floor.people.push(...keepRest);
check(errors.length === 0, 'no errors in the console' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
