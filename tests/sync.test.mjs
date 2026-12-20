// Sync tests: several phones sync against a fake GitHub, in Node (no browser needed).
// Phone A: the book owner. It starts with data from version 1.0 (one repo), then connects a
// shared inventory repo. Phone B: a coworker on an iPhone who only counts and orders.
// All names and data are made up (tests/fixtures).
import path from 'node:path';
import crypto from 'node:crypto';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fixtureText } from './lib/fixtures.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const OUT = outDir();
const T = checker();
const check = T.check;

/* ---------- browser stubs (shared by both phones) ---------- */
const el = () => ({ classList: { add() {}, remove() {}, toggle() {} }, dataset: {}, style: {}, setAttribute() {}, remove() {}, querySelector: () => null, appendChild() {}, innerHTML: '', textContent: '' });
globalThis.window = globalThis;
globalThis.document = { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, createElement: el, body: el(), activeElement: null, contains: () => false, addEventListener() {} };
globalThis.addEventListener = () => {};
let ua = 'Mozilla/5.0 (Linux; Android 14; SM-F741U) Chrome/130 Mobile Safari/537.36';
let standalone = true;
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { get userAgent() { return ua; }, platform: 'Linux armv8l', maxTouchPoints: 5, onLine: true, get standalone() { return standalone; }, storage: null } });
globalThis.matchMedia = (q) => ({ matches: q.includes('standalone') ? standalone : false, addEventListener() {} });
globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
globalThis.location = { hash: '' };

/* ---------- fake GitHub ---------- */
const GH = { repos: {}, tokens: {}, calls: [] };
const sha = (s) => crypto.createHash('sha1').update(s).digest('hex');
let nextId = 1000;
function addRepo(full, priv = true) { GH.repos[full.toLowerCase()] = { full, priv, files: {}, id: nextId++ }; }
function renameRepo(from, to) { const r = GH.repos[from.toLowerCase()]; delete GH.repos[from.toLowerCase()]; r.full = to; GH.repos[to.toLowerCase()] = r; for (const t of Object.keys(GH.tokens)) GH.tokens[t] = GH.tokens[t].map((x) => (x === from.toLowerCase() ? to.toLowerCase() : x)); }
const readOnly = new Set();
function putRaw(full, p, text) { GH.repos[full.toLowerCase()].files[p] = { text, sha: sha(text + Math.random()) }; }
const readJSON = (full, p) => { const f = GH.repos[full.toLowerCase()].files[p]; return f ? JSON.parse(f.text) : null; };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  const m = /^\/repos\/([^/]+)\/([^/]+)(.*)$/.exec(decodeURIComponent(u.pathname));
  const res = (status, body) => ({ status, ok: status >= 200 && status < 300, headers: { get: () => null }, json: async () => body });
  if (!m) return res(404, {});
  const full = (m[1] + '/' + m[2]).toLowerCase(), rest = m[3];
  const tok = (opts.headers && opts.headers.Authorization || '').replace('Bearer ', '');
  GH.calls.push((opts.method || 'GET') + ' ' + full + rest);
  if (GH.offline) throw new TypeError('Failed to fetch');
  const repo = GH.repos[full];
  if (!repo || !(GH.tokens[tok] || []).includes(full)) return res(404, { message: 'Not Found' });
  const canPush = !readOnly.has(tok);
  if (rest === '') return res(200, { id: repo.id, full_name: repo.full, private: repo.priv, permissions: { push: canPush, pull: true }, default_branch: 'main' });
  if (opts.method === 'PUT' && !canPush) return res(403, { message: 'Resource not accessible by personal access token' });
  const cm = /^\/contents\/(.+)$/.exec(rest);
  if (!cm) return res(404, {});
  const p = cm[1];
  if ((opts.method || 'GET') === 'GET') {
    if (!Object.keys(repo.files).length) return res(404, { message: 'This repository is empty.' });
    const f = repo.files[p];
    if (!f) return res(404, { message: 'Not Found' });
    return res(200, { sha: f.sha, encoding: 'base64', content: Buffer.from(f.text).toString('base64') });
  }
  if (opts.method === 'PUT') {
    const body = JSON.parse(opts.body);
    const f = repo.files[p];
    if (f && !body.sha) return res(422, { message: 'sha wasn’t supplied' });
    if (f && body.sha !== f.sha) return res(409, { message: 'conflict' });
    if (!f && body.sha) return res(422, {});
    const text = Buffer.from(body.content, 'base64').toString('utf8');
    const ns = sha(text + Date.now() + Math.random());
    repo.files[p] = { text, sha: ns, message: body.message };
    if (GH.hold) await GH.hold(p); // the write has landed, but the answer is slow (weak signal)
    return res(200, { content: { sha: ns } });
  }
  return res(405, {});
};

/* ---------- a phone ---------- */
async function boot(name, preload) {
  const dir = makePhone(name, OUT);
  globalThis['__mem_' + name] = preload || {};
  const st = await import(path.join(dir, 'js/state.js'));
  const sy = await import(path.join(dir, 'js/sync.js'));
  const app = (await import(path.join(dir, 'js/app.js'))).app;
  const count = await import(path.join(dir, 'js/views/count.js'));
  const more = await import(path.join(dir, 'js/views/more.js'));
  const stock = await import(path.join(dir, 'js/stock.js'));
  const side = await import(path.join(dir, 'js/sidework.js'));
  const packet = await import(path.join(dir, 'js/packet.js'));
  const mode = await import(path.join(dir, 'js/mode.js'));
  app.register(count); app.register(more);
  app.route = { tab: 'count', sub: '', id: '' };
  await st.load();
  return { name, dir, st, sy, app, count, more, stock, side, packet, mode, S: st.S, act: (a, data = {}) => app.acts[a]({ dataset: data, disabled: false, innerHTML: '', classList: { add() {}, remove() {} }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null }) };
}
const settle = () => new Promise((r) => setTimeout(r, 400));

/* ---------- the world before 1.1 ---------- */
addRepo('owner/book');
addRepo('team/inventory');
for (const f of ['book.json', 'inventory.json', 'state.json']) putRaw('owner/book', f, fixtureText(f));
GH.tokens['tok-a-book'] = ['owner/book'];
GH.tokens['tok-a-inv'] = ['team/inventory'];
GH.tokens['tok-b-inv'] = ['team/inventory'];

const mb = GH.repos['owner/book'].files;
const slot = (f) => ({ base: JSON.parse(mb[f].text), local: JSON.parse(mb[f].text), sha: mb[f].sha, syncedAt: '2026-10-21T19:00:00Z' });
const oldState = slot('state.json');
const inv0 = JSON.parse(mb['inventory.json'].text);
const L1 = inv0.lines.find((l) => l.state === 'active' && l.products.length === 1);
const L2 = inv0.lines.filter((l) => l.state === 'active' && l.products.length === 1)[1];
oldState.local.invHistory = [{ id: 'h-old-1', date: '2026-10-27', savedAt: '2026-10-27T15:00:00Z', by: 'Alex', counts: { [L1.products[0].id]: 2 }, orders: {}, orderCount: 0, text: 'old count', updated: '2026-10-27' }];
const preA = {
  book: slot('book.json'), inv: slot('inventory.json'), state: oldState,
  settings: { owner: 'owner', repo: 'book', branch: 'main', token: 'tok-a-book', name: 'Alex', role: 'floor', theme: 'auto', quick: true, setupDone: true, created: '2026-10-21T00:00:00Z', lastSync: '2026-10-21T19:00:00Z' }
};

console.log('\n1. Phone A updates from 1.0 (old data, book repo only)');
const A = await boot('A', preA);
check(A.sy.appMode() === 'full', 'full mode');
check(!('invHistory' in A.S.state.local), 'saved counts moved out of state.json data');
check(A.S.counts.local && A.S.counts.local.history.length === 1 && A.S.counts.local.history[0].id === 'h-old-1', 'old saved count now in counts');
let r = await A.sy.syncAll();
check(!r.errors.length, 'sync ok: ' + (r.errors.map((e) => e.message).join(' ') || 'no errors'));
check(readJSON('owner/book', 'counts.json').history.length === 1, 'without a shared repo, counts.json goes to the book repo');
check(!('invHistory' in readJSON('owner/book', 'state.json')), 'state.json on GitHub no longer has invHistory');
check(r.conflicts === 0, 'no merge notes (' + r.conflicts + ')');

console.log('\n2. Phone A connects the shared inventory repo (empty)');
Object.assign(A.S.settings, { invOwner: 'team', invRepo: 'inventory', invToken: 'tok-a-inv', invBranch: 'main', initials: 'AA' });
check((await A.sy.testConnection(A.sy.conn('inv'))).private, 'connection test passes');
r = await A.sy.syncAll();
check(!r.errors.length, 'sync ok: ' + (r.errors.map((e) => e.message).join(' ') || 'no errors'));
check(readJSON('team/inventory', 'inventory.json').lines.length === inv0.lines.length, 'inventory.json pushed to shared repo (' + inv0.lines.length + ' lines)');
check(readJSON('team/inventory', 'counts.json').history.length === 1, 'counts.json pushed to shared repo');
check(!GH.repos['team/inventory'].files['book.json'] && !GH.repos['team/inventory'].files['state.json'], 'book and follow-ups did NOT go to the shared repo');
check(/\(AA\)/.test(GH.repos['team/inventory'].files['counts.json'].message), 'commit message carries initials');

console.log('\n3. Phone B sets up on an iPhone');
ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Version/18.1 Mobile/15E148 Safari/604.1'; standalone = false;
const B = await boot('B', {});
check(B.sy.iosBrowserTab() === true, 'Safari tab detected → warning shows');
check(/Add The Sheet to your Home Screen/.test(B.more.render()), 'More screen shows the Home Screen warning in Safari');
standalone = true;
check(B.sy.iosBrowserTab() === false, 'installed home-screen app → no warning');
check(B.sy.appMode() === 'none', 'fresh phone is not set up');
check(B.more.parseRepo('https://github.com/team/inventory.git').repo === 'inventory', 'pasted link parses');
B.more.prefill('team', 'inventory', 'inv');
const setupHtml = B.more.render();
check(/Counting and ordering/.test(setupHtml) && /Inventory repo/.test(setupHtml) && /team\/inventory/.test(setupHtml), 'setup screen offers inventory-only, prefilled');
check(/Resource owner/.test(setupHtml), 'key steps tell them to pick the organization');
Object.assign(B.S.settings, { invOwner: 'team', invRepo: 'inventory', invToken: 'tok-b-inv', invBranch: 'main', initials: 'BB' });
r = await B.sy.syncAll();
check(!r.errors.length, 'sync ok: ' + (r.errors.map((e) => e.message).join(' ') || 'no errors'));
check(B.sy.appMode() === 'inv', 'inventory-only mode');
check(B.S.inv.local.lines.length === inv0.lines.length && B.S.counts.local.history.length === 1, 'got inventory and saved counts');
check(!B.S.book.local && !B.S.state.local, 'got no book, follow-ups or logs');
const bMore = B.more.render();
check(!/>Book</.test(bMore) && /Inventory/.test(bMore), 'More shows only the inventory connection');

console.log('\n4. Both count offline, save, then sync');
GH.offline = true;
A.S.count.counts[L1.products[0].id] = 0; A.S.count.counts[L2.products[0].id] = 1;
A.act('count-save');
B.S.count.counts[L1.products[0].id] = L1.par != null ? L1.par : 1; // at its minimum: B's count has nothing to order
B.act('count-save');
await settle();
check(A.S.counts.local.history.some((h) => h.by === 'AA'), 'A’s count saved with AA');
check(B.S.counts.local.history.some((h) => h.by === 'BB'), 'B’s count saved with BB');
GH.offline = false;
r = await A.sy.syncAll(); check(!r.errors.length, 'A synced');
r = await B.sy.syncAll(); check(!r.errors.length && r.conflicts === 0, 'B synced, no clashes');
r = await A.sy.syncAll(); check(!r.errors.length, 'A synced again');
const ids = (P) => P.S.counts.local.history.map((h) => h.id).sort().join(',');
check(A.S.counts.local.history.length === 3 && ids(A) === ids(B), 'both phones have all 3 saved counts');

console.log('\n5. Order status');
// A flags two lines and places the order. B sees it on its way and marks it received.
A.act('inv-flag', { line: L1.id }); A.act('inv-flag', { line: L2.id });
A.act('order-place', { armed: '1' }); await settle();
const placed = A.S.counts.local.history.find((h) => h.kind === 'order');
check(!!placed && placed.orderCount === 2 && placed.order.status === 'placed' && placed.order.placedBy === 'AA', 'Order placed files an order record: 2 lines, placed by AA');
check(!A.S.inv.local.lines.some((l) => l.flag), '…and clears the flags');
await A.sy.syncAll(); await B.sy.syncAll();
const bOrder = B.count.render({ sub: 'order' });
check(/An order is on its way/.test(bOrder) && /Placed .* by AA/.test(bOrder), 'B’s Order tab says an order is on its way, placed by AA');
B.act('ord-received', { id: placed.id });
await B.sy.syncAll(); await A.sy.syncAll();
check(A.S.counts.local.history.find((h) => h.id === placed.id).order.status === 'received' && A.S.counts.local.history.find((h) => h.id === placed.id).order.receivedBy === 'BB', 'received by BB syncs back to A');
check(!/A saved order|on its way/.test(A.count.render({ sub: 'order' })), 'no open-order banner once received');
// Orders saved before flags rode on a saved count and started as not placed. Those still work.
const localDay = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const oldWay = (id, msAgo) => { const d = new Date(Date.now() - msAgo); return { id, date: localDay(d), savedAt: d.toISOString(), by: 'AA', counts: { [L1.products[0].id]: 0 }, orders: {}, orderCount: 1, text: 'saved the old way', order: { status: 'saved' }, updated: localDay(d) }; };
A.st.edit('counts', (c) => { c.history.push(oldWay('h-oldway-1', 40), oldWay('h-oldway-2', 0)); }); // both newer than the order above
const firstOpen = A.S.counts.local.history.find((h) => h.id === 'h-oldway-1');
check(A.count.orderState(firstOpen) === 'replaced', 'an older unplaced order shows as replaced by a newer one');
check((A.count.render({ sub: 'order' }).match(/A saved order hasn’t been placed/g) || []).length === 1, 'only the newest unplaced order is flagged');
await A.sy.syncAll(); await B.sy.syncAll();
check(/A saved order hasn’t been placed/.test(B.count.render({ sub: 'order' })), 'B’s Order tab shows the unplaced order');
B.act('ord-placed', { id: 'h-oldway-2' });
await B.sy.syncAll(); await A.sy.syncAll();
const aOld = A.S.counts.local.history.find((h) => h.id === 'h-oldway-2');
check(aOld.order.status === 'placed' && aOld.order.placedBy === 'BB' && /An order is on its way/.test(A.count.render({ sub: 'order' })), 'A sees it placed by BB, on its way');
A.act('ord-received', { id: 'h-oldway-2' });
await A.sy.syncAll(); await B.sy.syncAll();
check(B.S.counts.local.history.find((h) => h.id === 'h-oldway-2').order.status === 'received', 'received syncs back to B');

console.log('\n6. Same line, different fields: no clash');
A.S.settings.initials = 'AA';
const editLine = (P, id, fn) => P.st.edit('inv', (inv) => { const l = inv.lines.find((x) => x.id === id); fn(l); l.updated = P.st.S.settings.initials === 'AA' ? '2026-10-29' : '2026-10-30'; l.by = P.st.whoAmI(); });
editLine(A, L1.id, (l) => { l.note = 'top shelf'; });
editLine(B, L1.id, (l) => { l.name = l.name + ' (16 oz)'; });
await A.sy.syncAll(); r = await B.sy.syncAll(); await A.sy.syncAll();
const aL1 = A.S.inv.local.lines.find((l) => l.id === L1.id), bL1 = B.S.inv.local.lines.find((l) => l.id === L1.id);
check(r.conflicts === 0, 'no clash from bookkeeping fields (updated/by)');
check(aL1.note === 'top shelf' && /\(16 oz\)$/.test(aL1.name) && JSON.stringify(aL1) === JSON.stringify(bL1), 'both edits kept on both phones');

console.log('\n7. Same field on both phones: clash, then “use theirs”');
editLine(A, L2.id, (l) => { l.par = 4; });
editLine(B, L2.id, (l) => { l.par = 6; });
await A.sy.syncAll(); r = await B.sy.syncAll();
check(r.review === 1, 'B gets one clash to review');
const clash = B.S.conflicts.find((c) => c.review);
check(clash && clash.ours === 6 && clash.theirs === 4 && clash.who === 'AA', 'clash shows yours 6, AA’s 4');
const bCount = B.count.render({ sub: 'count' });
check(/1 change clashed/.test(bCount) && new RegExp(L2.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ': minimum').test(bCount) && /Use AA’s/.test(bCount), 'Count tab shows the clash with the item name and buttons');
check(B.S.inv.local.lines.find((l) => l.id === L2.id).par === 6, 'B’s value kept until they choose');
B.act('clash-theirs', { id: clash.id });
check(B.S.inv.local.lines.find((l) => l.id === L2.id).par === 4, 'use theirs → 4');
check(!B.S.conflicts.some((c) => c.review), 'clash cleared');
await B.sy.syncAll(); await A.sy.syncAll();
check(A.S.inv.local.lines.find((l) => l.id === L2.id).par === 4 && readJSON('team/inventory', 'inventory.json').lines.find((l) => l.id === L2.id).par === 4, 'everyone ends at 4');
check(!A.S.conflicts.some((c) => c.review), 'A has no clash');

console.log('\n8. Errors stay contained');
B.S.settings.invToken = 'expired';
r = await B.sy.syncAll();
check(r.errors.length === 1 && /Can’t see team\/inventory|Repo not found/.test(r.errors[0].message), 'bad key → clear message: ' + (r.errors[0] && r.errors[0].message));
check(!!B.S.settings.lastSyncError, 'status chip will show a sync problem');
B.S.settings.invToken = 'tok-b-inv';
r = await B.sy.syncAll();
check(!r.errors.length && !B.S.settings.lastSyncError, 'fixed key → problem clears');
GH.tokens['tok-a-inv'] = [];
r = await A.sy.syncAll();
check(r.errors.length && readJSON('owner/book', 'book.json') !== null, 'inventory key failing doesn’t stop the book from syncing');
GH.tokens['tok-a-inv'] = ['team/inventory'];

console.log('\n9. Auto-sync');
const before = GH.calls.length;
B.sy.autoSync('save', 0); await settle();
check(GH.calls.length > before, 'autoSync runs when online');
navigator.onLine = false;
const before2 = GH.calls.length;
B.sy.autoSync('save', 0); await settle();
check(GH.calls.length === before2, 'autoSync skips when offline');
navigator.onLine = true;

console.log('\n10. Moving to a new address: restore a backup on an empty phone');
await A.st.flush();
const backup = JSON.parse(JSON.stringify(globalThis.__mem_A)); delete backup.settings.token; delete backup.settings.invToken; delete backup.conflicts;
const C = await boot('C', backup);
check(C.sy.appMode() === 'full' && !C.sy.configured(), 'restored phone has the book but no keys');
const cMore = C.more.render();
check(/Restored from a backup/.test(cMore) && (cMore.match(/needs its key/g) || []).length === 2 && !/Sync now/.test(cMore), 'More asks only for the two keys, no Sync button');
Object.assign(C.S.settings, { token: 'tok-a-book', invToken: 'tok-a-inv' });
r = await C.sy.syncAll();
check(!r.errors.length && r.conflicts === 0, 'keys pasted → syncs cleanly with no clashes');
check(C.S.counts.local.history.length === A.S.counts.local.history.length, 'saved counts match the old phone');

console.log('\n11. View-only access (someone who should only look)');
GH.tokens['tok-viewer'] = ['team/inventory']; readOnly.add('tok-viewer');
const L = await boot('L', {});
Object.assign(L.S.settings, { invOwner: 'team', invRepo: 'inventory', invToken: 'tok-viewer', invBranch: 'main', initials: 'VV' });
let putsBefore = GH.calls.filter((c) => c.startsWith('PUT')).length;
r = await L.sy.syncAll();
check(!r.errors.length && r.readOnly.includes('inv'), 'syncs, reported as view only');
check(L.S.inv.local && L.S.counts.local.history.length === A.S.counts.local.history.length, 'gets items and saved counts');
check(L.sy.canWrite('counts') === false && L.sy.canWrite('inv') === false, 'app knows it can’t write');
const lOrder = L.count.render({ sub: 'order' });
check(/View only/.test(lOrder) && !/data-act="count-save"/.test(lOrder) && !/data-act="order-place"/.test(lOrder) && !/Mark placed|Mark received/.test(lOrder), 'Order tab: view-only note, no Save count, no Order placed, no order buttons');
check(!/data-act="inv-flag"/.test(L.count.render({ sub: 'count' })), 'no Order buttons on the lines');
check(!/data-act="count-save"|data-act="ord-inc"|data-oline=/.test(L.count.render({ sub: 'count' })) && !/data-act="inv-flag"/.test(L.count.render({ sub: 'totals' })), 'Count: no Save button or order steppers; Totals: no Order buttons');
L.act('inv-flag', { line: L1.id });
check(!L.S.inv.local.lines.some((l) => l.flag), 'flagging refuses');
L.mode.setSetup(true);
check(!/data-act="item-add"/.test(L.count.render({ sub: 'items' })) && !/hist-del/.test(L.count.render({ sub: 'history' })), 'no add-line or delete buttons, even in setup mode');
L.mode.setSetup(false);
L.S.count.counts[L1.products[0].id] = 3; L.act('count-save');
check(!L.S.counts.local.history.some((h) => h.by === 'VV'), 'Save count refuses');
L.st.edit('inv', (inv) => { inv.lines[0].note = 'viewer scribble'; });
r = await L.sy.syncAll();
check(GH.calls.filter((c) => c.startsWith('PUT')).length === putsBefore, 'never sends anything to GitHub');
readOnly.delete('tok-viewer');
r = await L.sy.syncAll();
check(L.sy.canWrite('counts') === true && !/View only/.test(L.count.render({ sub: 'order' })), 'given write access on GitHub → editable on next sync, no new key');

console.log('\n12. Access removed, then given back');
GH.tokens['tok-b-inv'] = [];
r = await B.sy.syncAll();
check(r.errors.length === 1 && /access was removed/.test(r.errors[0].message), 'clear message: ' + (r.errors[0] && r.errors[0].message.slice(0, 80)) + '…');
check(/can’t reach the shared inventory anymore/.test(B.count.render({ sub: 'count' })) && B.sy.canWrite('counts') === false, 'Count tab says access is gone and goes view only');
check(/no access/.test(B.more.render()), 'More shows “no access”');
GH.tokens['tok-b-inv'] = ['team/inventory'];
r = await B.sy.syncAll();
check(!r.errors.length && B.sy.canWrite('counts') && !/can’t reach/.test(B.count.render({ sub: 'count' })), 'access back → normal again');

console.log('\n13. Organization renamed (same repo id)');
renameRepo('team/inventory', 'renamed-team/inventory');
for (const P of [A, B]) P.S.settings.invOwner = 'renamed-team';
const cfBefore = A.S.conflicts.length + B.S.conflicts.length;
r = await A.sy.syncAll(); const r2 = await B.sy.syncAll();
check(!r.errors.length && !r2.errors.length && A.S.conflicts.length + B.S.conflicts.length === cfBefore, 'both sync after the rename with no clashes or resets');
check(String(A.S.inv.src).startsWith('id:'), 'files are tied to the repo id, not its name');

console.log('\n14. Old backup connected to a repo with newer data');
const staleInv = JSON.parse(JSON.stringify(A.S.inv.local)); staleInv.lines.find((l) => l.id === L2.id).par = 9;
const extra = { id: 'h-only-on-old-phone', date: '2026-10-28', savedAt: '2026-10-28T12:00:00Z', by: 'AA', counts: {}, orders: {}, orderCount: 0, text: 'x', updated: '2026-10-28' };
const staleCounts = JSON.parse(JSON.stringify(A.S.counts.local)); staleCounts.history.push(extra);
const D = await boot('D', { inv: { base: staleInv, local: staleInv, sha: 'old', src: 'owner/book' }, counts: { base: null, local: staleCounts, sha: null, src: 'owner/book' }, settings: { invOwner: 'renamed-team', invRepo: 'inventory', invToken: 'tok-a-inv', initials: 'AA' } });
r = await D.sy.syncAll();
check(!r.errors.length && r.review === 0, 'no clash prompts');
check(D.S.inv.local.lines.find((l) => l.id === L2.id).par === 4, 'shared value wins over the stale backup (4, not 9)');
check(D.S.counts.local.history.some((h) => h.id === 'h-only-on-old-phone') && readJSON('renamed-team/inventory', 'counts.json').history.some((h) => h.id === 'h-only-on-old-phone'), 'a saved count only the old phone had is kept and shared');

console.log('\n15. Shared inventory disconnected');
const mbInvBefore = GH.repos['owner/book'].files['inventory.json'].sha;
A.S.settings.invToken = ''; A.S.settings.invOwner = ''; A.S.settings.invRepo = '';
A.st.edit('inv', (inv) => { inv.lines[0].note = 'after disconnect'; });
r = await A.sy.syncAll();
check(GH.repos['owner/book'].files['inventory.json'].sha === mbInvBefore, 'inventory does not fall back to the old book repo');
check(/Not connected/.test(A.more.render()), 'More shows inventory as not connected');

/* Two fresh count-only phones on the (renamed) shared repo for the scenarios below. */
const SHARED = 'renamed-team/inventory';
GH.tokens['tok-e'] = [SHARED]; GH.tokens['tok-f'] = [SHARED];
const invOnly = (tok, ini) => ({ settings: { invOwner: 'renamed-team', invRepo: 'inventory', invToken: tok, invBranch: 'main', initials: ini, setupDone: true, created: '2026-10-30T00:00:00Z' } });
const E = await boot('E', invOnly('tok-e', 'EE'));
const F = await boot('F', invOnly('tok-f', 'FF'));
await E.sy.syncAll(); await F.sy.syncAll();
const wait = (ms) => new Promise((res) => setTimeout(res, ms));
const newest = (P) => P.S.counts.local.history.slice().sort((a, b) => b.savedAt.localeCompare(a.savedAt))[0];
const lineIn = (doc, id) => doc.lines.find((l) => l.id === id);
const puts = () => GH.calls.filter((c) => c.startsWith('PUT')).length;
/* Start a sync and hold GitHub's answer to one file's write until finish() is called. */
async function syncHolding(P, file) {
  let release = null;
  GH.hold = (p) => (p === file ? new Promise((res) => { release = res; }) : null);
  const done = P.sy.syncAll();
  for (let i = 0; i < 400 && !release; i++) await wait(5);
  GH.hold = null;
  return { held: !!release, finish: () => { if (release) release(); return done; } };
}

console.log('\n16. Changes made while a sync is sending');
E.st.edit('inv', (inv) => { lineIn(inv, L1.id).note = 'before the sync'; });
let s = await syncHolding(E, 'inventory.json');
check(s.held, '(setup: an item change is on its way to GitHub)');
E.st.edit('inv', (inv) => { lineIn(inv, L2.id).note = 'while sending'; });
await s.finish();
check(lineIn(E.S.inv.local, L2.id).note === 'while sending' && E.st.dirty('inv'), 'an item change made while sending stays, marked as waiting to go');
await wait(2200);
check(lineIn(readJSON(SHARED, 'inventory.json'), L2.id).note === 'while sending', '…and goes to GitHub on its own right after');
F.st.edit('inv', (inv) => { lineIn(inv, L2.id).name += ' (big)'; });
await F.sy.syncAll(); await E.sy.syncAll();
check(lineIn(E.S.inv.local, L2.id).note === 'while sending' && / \(big\)$/.test(lineIn(E.S.inv.local, L2.id).name), 'after the other phone edits the same line, both changes are there');
GH.offline = true;
F.S.count.counts[L1.products[0].id] = 0; F.act('count-save');
E.S.count.counts[L1.products[0].id] = 1; E.act('count-save');
await wait(700);
GH.offline = false;
await F.sy.syncAll();
s = await syncHolding(E, 'counts.json');
check(s.held, '(setup: E’s counts, merged with F’s, are on their way)');
E.S.count.counts[L1.products[0].id] = 2; E.act('count-save');
const late = newest(E).id;
await s.finish();
check(E.S.counts.local.history.some((h) => h.id === late), 'a count saved while sending is still on the phone');
await wait(2200); await F.sy.syncAll();
check(readJSON(SHARED, 'counts.json').history.some((h) => h.id === late) && F.S.counts.local.history.some((h) => h.id === late), '…and reaches GitHub and the other phone');

console.log('\n17. A clash card that has gone out of date');
const setPar = (P, v) => P.st.edit('inv', (inv) => { lineIn(inv, L2.id).par = v; });
setPar(E, 5); setPar(F, 6);
await E.sy.syncAll(); r = await F.sy.syncAll();
const oldClash = F.S.conflicts.find((c) => c.review) || {};
check(r.review === 1 && oldClash.ours === 6 && oldClash.theirs === 5, '(setup: F has a clash to review, 6 vs EE’s 5)');
await E.sy.syncAll(); setPar(E, 8); await E.sy.syncAll(); // EE sees 6, settles on 8
await F.sy.syncAll();
check(lineIn(F.S.inv.local, L2.id).par === 8 && !F.S.conflicts.some((c) => c.id === oldClash.id), 'once a newer value arrives, the old clash card goes away');
F.act('clash-theirs', { id: oldClash.id }); // a tap on the old card, still on screen
await wait(1200); await F.sy.syncAll(); await E.sy.syncAll();
check([lineIn(E.S.inv.local, L2.id).par, lineIn(F.S.inv.local, L2.id).par, lineIn(readJSON(SHARED, 'inventory.json'), L2.id).par].join() === '8,8,8', 'the newer 8 isn’t undone by the old card');

console.log('\n18. Access changes to view only while a count waits to go');
GH.offline = true;
F.S.count.counts[L1.products[0].id] = 0; F.act('count-save');
await wait(700);
const waiting = newest(F).id;
setPar(F, 11); // and an item change made offline
GH.offline = false;
E.S.count.counts[L1.products[0].id] = 3; E.act('count-save'); setPar(E, 12);
await wait(700); await E.sy.syncAll();
const sharedSince = newest(E).id;
readOnly.add('tok-f');
const putsBefore18 = puts();
r = await F.sy.syncAll();
check(r.readOnly.includes('inv') && puts() === putsBefore18, '(setup: synced view only, nothing sent)');
check(F.S.counts.local.history.some((h) => h.id === waiting) && F.st.dirty('counts'), 'the count saved on the phone is kept, waiting to go');
check(F.S.counts.local.history.some((h) => h.id === sharedSince), 'it still gets everyone else’s new counts');
check(lineIn(F.S.inv.local, L2.id).par === 12, 'where both changed the same thing, GitHub’s version wins, so sending later can’t undo it');
readOnly.delete('tok-f');
r = await F.sy.syncAll();
check(!r.errors.length && readJSON(SHARED, 'counts.json').history.some((h) => h.id === waiting) && lineIn(readJSON(SHARED, 'inventory.json'), L2.id).par === 12, 'write access back → the waiting count goes to GitHub, and the 12 stays');

console.log('\n19. The shared repo is made public by mistake');
GH.repos[SHARED].priv = false;
E.S.count.counts[L1.products[0].id] = 1; E.act('count-save');
const pending = newest(E).id;
const putsBefore19 = puts();
r = await E.sy.syncAll(); await wait(700);
check(r.errors.some((e) => /public/.test(e.message)), 'sync says the repo is public: ' + ((r.errors[0] && r.errors[0].message) || 'no message'));
check(puts() === putsBefore19 && !readJSON(SHARED, 'counts.json').history.some((h) => h.id === pending), 'nothing is sent to a public repo');
check(E.S.counts.local.history.some((h) => h.id === pending), 'the count waits on the phone');
GH.repos[SHARED].priv = true;
r = await E.sy.syncAll();
check(!r.errors.length && readJSON(SHARED, 'counts.json').history.some((h) => h.id === pending), 'private again → it goes');

console.log('\n20. A deleted saved count stays deleted');
GH.tokens['tok-g'] = [SHARED];
await wait(1200); await E.sy.syncAll(); await F.sy.syncAll();
const hasCount = (doc, id) => !!doc && (doc.history || []).some((h) => h.id === id);
const shared = () => readJSON(SHARED, 'counts.json');
const oldCopy = JSON.parse(JSON.stringify(E.S.counts.local)); // what an old phone or an old backup still has
const [X, Y, Z, W] = E.S.counts.local.history.slice(0, 4).map((h) => h.id);
check(W && hasCount(F.S.counts.local, X), '(setup: both phones have the same saved counts)');
E.mode.setSetup(true); F.mode.setSetup(true); // deleting saved counts is setup mode's (mode.js)
E.act('hist-del', { id: X, armed: '1' });
await wait(1000); await E.sy.syncAll(); await F.sy.syncAll();
check(!hasCount(shared(), X) && !hasCount(F.S.counts.local, X), 'deleted on one phone → gone from GitHub and the other phone');
const marks = shared().gone || {};
check(Object.keys(marks).join() === X && /^\d{4}-\d\d-\d\dT/.test(marks[X]), 'GitHub keeps only a marker: the count’s id and when it was deleted');
const G = await boot('G', Object.assign(invOnly('tok-g', 'GG'), { counts: { base: null, local: oldCopy, sha: null, src: null } }));
r = await G.sy.syncAll();
check(!r.errors.length && !hasCount(G.S.counts.local, X) && !hasCount(shared(), X), 'an old phone or old backup that still has it doesn’t bring it back');
check(hasCount(G.S.counts.local, Y) && hasCount(shared(), Y), '…and the counts it should have are all there');
E.S.counts.local.history.push(oldCopy.history.find((h) => h.id === X)); E.st.save('counts');
await E.sy.syncAll();
check(!hasCount(E.S.counts.local, X) && !hasCount(shared(), X), 'if it turns up on a phone again some other way, it isn’t sent back');
GH.offline = true;
E.act('hist-del', { id: Y, armed: '1' });
F.act('ord-placed', { id: Y });
await wait(1000); GH.offline = false;
await F.sy.syncAll(); r = await E.sy.syncAll();
const yOnGH = (shared().history || []).find((h) => h.id === Y);
check(hasCount(E.S.counts.local, Y) && yOnGH && yOnGH.order && yOnGH.order.status === 'placed', 'deleted on one phone while the other marked it placed: kept, so the order isn’t lost');
check(E.S.conflicts.some((c) => /Deleted on the phone/.test(c.note || '') && String(c.path).includes(Y)), '…with a note saying so');
await E.sy.syncAll(); await F.sy.syncAll(); await G.sy.syncAll();
check([E, F, G].every((P) => hasCount(P.S.counts.local, Y)) && hasCount(shared(), Y), '…and it stays on every phone afterwards');
GH.offline = true;
E.act('hist-del', { id: Z, armed: '1' });
await wait(5); // a moment apart, so the two deletion times differ
F.act('hist-del', { id: Z, armed: '1' });
await wait(1000); GH.offline = false;
const cfF = F.S.conflicts.length;
await E.sy.syncAll(); r = await F.sy.syncAll();
check(r.conflicts === 0 && F.S.conflicts.length === cfF, 'both phones delete the same count: no clash');
await E.sy.syncAll(); await G.sy.syncAll();
check([E, F, G].every((P) => !hasCount(P.S.counts.local, Z)) && !hasCount(shared(), Z), '…and it’s gone everywhere');
check(hasCount(shared(), W) && hasCount(G.S.counts.local, W), 'counts nobody deleted are untouched');

console.log('\n21. Floor plans in the Training repo');
addRepo('team/training');
GH.tokens['tok-e-train'] = ['team/training']; GH.tokens['tok-f-train'] = ['team/training']; GH.tokens['tok-v-train'] = ['team/training'];
readOnly.add('tok-v-train');
const trainOf = (P, tok) => Object.assign(P.S.settings, { trainOwner: 'team', trainRepo: 'training', trainToken: tok, trainBranch: 'main' });
const plansOnGH = () => readJSON('team/training', 'floorplans.json');
trainOf(E, 'tok-e-train');
E.st.edit('plans', (d) => Object.assign(d, JSON.parse(fixtureText('floorplans.json'))));
r = await E.sy.syncAll();
check(!r.errors.length && plansOnGH() && plansOnGH().versions.length === 3, 'floor plans go to the Training repo');
check(!GH.repos[SHARED].files['floorplans.json'] && !GH.repos['owner/book'].files['floorplans.json'], '…and to no other repo');
trainOf(F, 'tok-f-train');
await F.sy.syncAll();
check(F.S.plans.local && F.S.plans.local.live === 'v-now' && F.S.plans.local.versions.length === 3, 'another phone with access gets them');
const moveTable = (P, id, y) => P.st.edit('plans', (d) => { d.versions.find((v) => v.id === 'v-next').rooms.find((x) => x.id === 'r-main').items.find((i) => i.id === id).y = y; });
const tableYOnGH = (id) => plansOnGH().versions.find((v) => v.id === 'v-next').rooms.find((x) => x.id === 'r-main').items.find((i) => i.id === id).y;
moveTable(E, 't-1', 12); moveTable(F, 't-2', 13);
await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
check(tableYOnGH('t-1') === 12 && tableYOnGH('t-2') === 13 && r.conflicts === 0, 'two people moving different tables in the same room: both moves kept, no clash');
const Vw = await boot('Vw', { settings: { trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-v-train', trainBranch: 'main', initials: 'VV', setupDone: true } });
r = await Vw.sy.syncAll();
check(r.readOnly.includes('train') && Vw.S.plans.local && Vw.S.plans.local.versions.length === 3 && !Vw.sy.canWrite('plans'), 'a view-only key loads the floor plans but can’t change them');
const putsV = puts();
Vw.st.edit('plans', (d) => { d.live = 'v-next'; });
await Vw.sy.syncAll();
check(puts() === putsV && plansOnGH().live === 'v-now', 'nothing changed on a view-only phone is sent');

console.log('\n22. The allergen card in the Training repo');
const c3 = await import('../js/card3.js'); // no state of its own, so one copy serves every phone
const cardOnGH = () => readJSON('team/training', 'card3.json');
E.st.edit('menu', (d) => Object.assign(d, JSON.parse(fixtureText('card3.json'))));
r = await E.sy.syncAll();
const nRows = JSON.parse(fixtureText('card3.json')).rows.length;
check(!r.errors.length && cardOnGH() && cardOnGH().rows.length === nRows, 'the card goes to the Training repo');
check(!GH.repos[SHARED].files['card3.json'] && !GH.repos['owner/book'].files['card3.json'], '…and to no other repo');
await F.sy.syncAll();
check(F.S.menu.local && F.S.menu.local.rows.length === nRows, 'another phone with access gets it');
// One phone marks it kitchen checked while the other changes a row.
E.st.edit('menu', (d) => { c3.setStamp(d, 'Pat', '2026-01-12', 'EE'); });
F.st.edit('menu', (d) => { d.rows.find((x) => x.id === 'm-pasta').allergens.push({ a: 'egg', s: 'ask', from: 'fresh pasta' }); });
await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
check(cardOnGH().rows.find((x) => x.id === 'm-pasta').allergens.length === 4 && !!cardOnGH().stamp && r.conflicts === 0, 'a kitchen check on one phone and a row change on another both arrive, no clash');
check(!c3.isChecked(cardOnGH()) && !c3.isChecked(E.S.menu.local) && !c3.isChecked(F.S.menu.local), '…and the card is a draft on GitHub and on both phones: the check was for the card before the change');
E.st.edit('menu', (d) => { c3.setStamp(d, 'Pat', '2026-01-13', 'EE'); });
await E.sy.syncAll(); await F.sy.syncAll();
check(c3.isChecked(cardOnGH()) && c3.isChecked(F.S.menu.local), 'checked again with nothing else changing: checked everywhere');
// Both phones add a different allergen to the same row before either syncs. Neither may be dropped.
E.st.edit('menu', (d) => { d.rows.find((x) => x.id === 'm-pasta').allergens.push({ a: 'sesame', s: 'in', from: 'the oil' }); });
F.st.edit('menu', (d) => { d.rows.find((x) => x.id === 'm-pasta').allergens.push({ a: 'fish', s: 'ask', from: 'the stock' }); });
await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
{
  const has = (d) => { const al = d.rows.find((x) => x.id === 'm-pasta').allergens.map((e) => e.a); return al.includes('sesame') && al.includes('fish'); };
  check(has(cardOnGH()) && has(E.S.menu.local) && has(F.S.menu.local), 'two phones add different allergens to one row: both are on GitHub and on both phones');
  check(r.conflicts === 1 && F.S.conflicts.some((cf) => cf.key === 'menu' && cf.kept === 'both' && /m-pasta/.test(cf.path)), '…and the phone that merged them has a note to check the row');
  check(!c3.isChecked(cardOnGH()), '…and the card is a draft: the kitchen checked neither change');
}
E.st.edit('menu', (d) => { c3.setStamp(d, 'Pat', '2026-01-14', 'EE'); });
await E.sy.syncAll(); await F.sy.syncAll();
await Vw.sy.syncAll();
check(Vw.S.menu.local && c3.isChecked(Vw.S.menu.local) && !Vw.sy.canWrite('menu'), 'a view-only key loads the card and can’t change it');
const putsC = puts();
Vw.st.edit('menu', (d) => { d.rows[0].allergens = []; });
await Vw.sy.syncAll();
check(puts() === putsC && cardOnGH().rows[0].allergens.length === 3, 'a change on a view-only phone is not sent');

console.log('\n23. Review fixes: a unit and a minimum changed apart, a menu mark two phones disagree on, notes that can’t be pushed out');
{
  const invOnGH = () => readJSON(SHARED, 'inventory.json');
  const nap = (d) => d.lines.find((l) => l.id === 'ln-napkins');
  const setNap = async (fn) => { E.st.edit('inv', (inv) => fn(nap(inv))); await E.sy.syncAll(); await F.sy.syncAll(); await E.sy.syncAll(); };
  await setNap((n) => { n.unit = 'case'; n.inner = 'sleeve'; n.par = 2; n.products[0].perCase = 20; });
  check(nap(F.S.inv.local).unit === 'case' && nap(F.S.inv.local).par === 2, '(setup: napkins counted in cases, 20 sleeves a case, minimum 2 cases, on both phones)');
  // E switches the line to sleeves (the minimum becomes 40). F, not knowing, raises the minimum to 3 (cases).
  E.count.changeUnit('ln-napkins', 'sleeve');
  F.st.edit('inv', (inv) => { nap(inv).par = 3; });
  F.S.conflicts = F.S.conflicts.filter((c) => !c.review);
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(nap(invOnGH()).unit === 'sleeve' && nap(invOnGH()).par === 40 && nap(F.S.inv.local).par === 40, 'one phone changes the unit, the other the minimum: the minimum isn’t left as 3 sleeves (it’s ' + nap(invOnGH()).par + ' ' + nap(invOnGH()).unit + 's)');
  const note = F.S.conflicts.find((c) => c.review && /ln-napkins\]\.par$/.test(c.path));
  check(r.review === 1 && note && /old unit/.test(note.note) && /Check the minimum/.test(F.count.render({ sub: 'count' })), '…and the phone whose number wasn’t used is told to check the minimum');
  F.act('clash-mine', { id: note.id });
  // The other way round: the phone that changed the unit syncs second.
  await setNap((n) => { n.unit = 'case'; n.inner = 'sleeve'; n.par = 2; });
  F.count.changeUnit('ln-napkins', 'sleeve');
  E.st.edit('inv', (inv) => { nap(inv).par = 3; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  const note2 = F.S.conflicts.find((c) => c.review && /ln-napkins\]\.par$/.test(c.path));
  check(nap(invOnGH()).par === 40 && note2 && !!note2.note && !/Use EE/.test(F.count.render({ sub: 'count' })), 'whichever syncs second: still 40 sleeves, and no “use theirs” button that would put 3 back');
  if (note2) F.act('clash-mine', { id: note2.id });

  // The allergen card: one phone takes a gluten-free mark off, the other changes it to "yes".
  const pasta = (d) => d.rows.find((x) => x.id === 'm-pasta');
  await E.sy.syncAll(); await F.sy.syncAll();
  check(pasta(E.S.menu.local).gf === 'opt' && pasta(F.S.menu.local).gf === 'opt', '(setup: the pasta is marked “can be made gluten-free” on both phones)');
  E.st.edit('menu', (d) => { delete pasta(d).gf; });
  F.st.edit('menu', (d) => { pasta(d).gf = 'yes'; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(!pasta(cardOnGH()).gf && !pasta(E.S.menu.local).gf && !pasta(F.S.menu.local).gf, 'two phones disagree on a gluten-free mark: neither is kept, the box goes blank');
  check(F.S.conflicts.some((cf) => cf.key === 'menu' && cf.kept === 'neither' && /m-pasta\]\.gf$/.test(cf.path)) && !c3.isChecked(cardOnGH()), '…with a note to check the row, and the card is a draft');

  // A flood of ordinary merge notes doesn't push out a clash someone still has to settle.
  E.st.edit('inv', (inv) => { nap(inv).note = 'top shelf'; });
  F.st.edit('inv', (inv) => { nap(inv).note = 'back room'; });
  await E.sy.syncAll(); await F.sy.syncAll();
  const waiting = F.S.conflicts.filter((c) => c.review).length, cardNotes = F.S.conflicts.filter((c) => c.key === 'menu').length;
  check(waiting === 1 && cardNotes >= 1, '(setup: F has an inventory clash to settle and a card row to check)');
  E.st.edit('plans', (d) => { d.versions.forEach((v) => v.rooms.forEach((x) => x.items.forEach((i) => { i.x = (i.x || 0) + 1; i.y = (i.y || 0) + 1; i.label = 'E' + i.label; }))); });
  F.st.edit('plans', (d) => { d.versions.forEach((v) => v.rooms.forEach((x) => x.items.forEach((i) => { i.x = (i.x || 0) + 2; i.y = (i.y || 0) + 2; i.label = 'F' + i.label; }))); });
  await E.sy.syncAll(); r = await F.sy.syncAll();
  check(r.conflicts > 50, '(setup: one sync leaves ' + r.conflicts + ' ordinary merge notes)');
  check(F.S.conflicts.filter((c) => c.review).length === waiting && F.S.conflicts.filter((c) => c.key === 'menu').length === cardNotes, 'the clash to settle and the card’s note are still there');
  check(F.S.conflicts.filter((c) => !c.review && c.key !== 'menu').length === 50, '…and the ordinary notes are still trimmed to the newest 50');
  await E.sy.syncAll();
}

console.log('\n24. Two phones count the two places');
{
  await E.sy.syncAll(); await F.sy.syncAll();
  const cupsOf = (P) => P.stock.totals().lines['ln-cups'];
  GH.offline = true;
  E.S.count.counts['p-cups'] = 43; // the first place: 2 cases + 3 sleeves, at 20 sleeves a case
  E.act('count-save');
  const eCount = newest(E).id;
  F.stock.setRoom('kitchen');
  F.S.count.counts['p-cups'] = 15; F.S.count.counts['p-lids'] = 4;
  F.act('count-save');
  const fCount = newest(F).id;
  await wait(700); GH.offline = false;
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  const placeOnGH = (id) => (readJSON(SHARED, 'counts.json').history.find((h) => h.id === id) || {}).place;
  check(r.conflicts === 0 && placeOnGH(eCount) === 'servery' && placeOnGH(fCount) === 'kitchen', 'two phones save different places offline: both counts reach GitHub with their place, no clash');
  for (const P of [E, F]) {
    const t = P.stock.totals(), c = t.lines['ln-cups'];
    check(c.servery.v === 43 && c.kitchen.v === 15 && c.sum.v === 58 && c.sum.cases === 2 && c.sum.loose === 18, P.name + ': cups are 43 sleeves in one place and 15 in the other, 58 in all (2 cases + 18)');
    check(t.rooms.servery.by === 'EE' && t.rooms.kitchen.by === 'FF' && t.lines['ln-lids'].servery.v == null && t.lines['ln-lids'].sum.v === 4, P.name + ': each place shows who counted it; a line counted in one place only adds just that');
  }
  // The other phone recounts the first place later: its count is the one that stands, everywhere.
  F.stock.setRoom('servery');
  F.S.count.counts['p-cups'] = 10; F.act('count-save');
  await wait(700); await F.sy.syncAll(); await E.sy.syncAll();
  check(cupsOf(E).servery.v === 10 && cupsOf(E).sum.v === 25 && E.stock.totals().rooms.servery.by === 'FF', 'a newer count of the same place from the other phone replaces the older one on both');
  // A unit changes after both places were counted, and the change arrives by sync.
  E.count.changeUnit('ln-cups', 'case');
  await E.sy.syncAll(); await F.sy.syncAll();
  check(cupsOf(F).servery.v === 0.5 && cupsOf(F).kitchen.v === 0.75 && cupsOf(F).sum.v === 1.25 && cupsOf(F).sum.cases === 1 && cupsOf(F).sum.loose === 5, 'the line moves from sleeves to cases on one phone: on the other, both saved counts read in cases (10 + 15 sleeves = 1 case + 5), not as 25 cases');
}

console.log('\n25. The shared order list: flags, clashes, and a cleared flag staying cleared');
{
  const invGH = () => readJSON(SHARED, 'inventory.json');
  const flag = (P, id) => P.stock.flagOf(lineIn(P.S.inv.local, id));
  const both = async (first, second) => { await first.sy.syncAll(); const rr = await second.sy.syncAll(); await first.sy.syncAll(); return rr; };
  const clear = (P) => { P.S.conflicts = P.S.conflicts.filter((c) => !c.review); };
  clear(E); clear(F);
  // Both phones flag the same line before either syncs.
  GH.offline = true;
  E.act('inv-flag', { line: 'ln-lids' }); await wait(5); F.act('inv-flag', { line: 'ln-lids' });
  GH.offline = false;
  r = await both(E, F);
  check(r.conflicts === 0 && flag(E, 'ln-lids').n === 1 && same(lineIn(E.S.inv.local, 'ln-lids').flag, lineIn(F.S.inv.local, 'ln-lids').flag) && same(lineIn(invGH(), 'ln-lids').flag, lineIn(F.S.inv.local, 'ln-lids').flag), 'both phones flag the same line: one flag everywhere, no clash');
  // …then set different amounts.
  E.act('ord-inc', { line: 'ln-lids' }); E.act('ord-inc', { line: 'ln-lids' }); F.act('ord-inc', { line: 'ln-lids' });
  await E.sy.syncAll(); r = await F.sy.syncAll();
  const fc = F.S.conflicts.find((c) => c.review && /ln-lids\]\.flag\.n$/.test(c.path)) || {};
  check(r.review === 1 && fc.ours === 2 && fc.theirs === 3 && fc.who === 'EE' && flag(F, 'ln-lids').n === 2, 'different amounts on the same flag: this phone’s 2 stays, with a clash to settle against EE’s 3');
  const fCount = F.count.render({ sub: 'count' });
  check(/: order amount/.test(fCount) && /Yours: <b>2<\/b>/.test(fCount) && /Use EE’s/.test(fCount), 'the Count tab asks “Keep mine / Use EE’s”');
  F.act('clash-theirs', { id: fc.id });
  await both(F, E);
  check(flag(E, 'ln-lids').n === 3 && flag(F, 'ln-lids').n === 3 && lineIn(invGH(), 'ln-lids').flag.n === 3 && !F.S.conflicts.some((c) => c.review), 'use theirs → 3 everywhere, clash cleared');
  // Two phones set how often on the same line.
  E.stock.setFreq('ln-tea', 'week'); F.stock.setFreq('ln-tea', 'month');
  await E.sy.syncAll(); r = await F.sy.syncAll();
  const qc = F.S.conflicts.find((c) => c.review && /ln-tea\]\.freq$/.test(c.path)) || {};
  check(r.review === 1 && qc.ours === 'month' && qc.theirs === 'week' && /how often/.test(F.count.render({ sub: 'count' })) && /Yours: <b>Monthly<\/b>/.test(F.count.render({ sub: 'count' })), 'how often set two ways: a clash to settle, shown by name');
  F.act('clash-mine', { id: qc.id }); await both(F, E);
  check(E.stock.freqOf(lineIn(E.S.inv.local, 'ln-tea')) === 'month', '…keep mine → monthly everywhere');

  // Order placed on one phone. An old backup, and a phone that changed the amount without knowing, must not bring a flag back.
  E.act('inv-flag', { line: 'ln-tea' });
  await both(E, F);
  const backup = JSON.parse(JSON.stringify(E.S.inv.local)); // lids flagged for 3, tea for 1
  check(!!flag(F, 'ln-lids') && !!flag(F, 'ln-tea'), '(setup: lids and tea are flagged on both phones, and in a backup)');
  GH.offline = true;
  E.act('ord-inc', { line: 'ln-tea' }); // E wants 2, and doesn't know yet that…
  F.act('order-place', { armed: '1' }); // …F has placed the order
  await wait(1000); GH.offline = false;
  await F.sy.syncAll(); r = await E.sy.syncAll(); await F.sy.syncAll();
  const order1 = newest(F);
  check(order1.kind === 'order' && same(order1.lines.map((x) => [x.line, x.n]), [['ln-lids', 3], ['ln-tea', 1]]) && E.S.counts.local.history.some((h) => h.id === order1.id), 'Order placed files the order for both phones: lids 3, tea 1');
  check(!flag(E, 'ln-lids') && !flag(F, 'ln-lids') && !lineIn(invGH(), 'ln-lids').flag && !!lineIn(invGH(), 'ln-lids').cleared, '…and the flag it used is cleared on GitHub and on the other phone');
  check(!flag(E, 'ln-tea') && !lineIn(E.S.inv.local, 'ln-tea').flag && !lineIn(invGH(), 'ln-tea').flag, 'a phone that changed an amount after the order went in elsewhere doesn’t bring the flag back');
  const told = E.S.conflicts.find((c) => c.review && /ln-tea\]\.flag$/.test(c.path)) || {};
  check(/You flagged this for 2 boxes/.test(told.note || '') && /went on an order/.test(E.count.render({ sub: 'count' })), '…and it’s told, on the Count tab, that its 2 boxes weren’t kept');
  GH.tokens['tok-h'] = [SHARED];
  const H = await boot('H', Object.assign(invOnly('tok-h', 'HH'), { inv: { base: null, local: backup, sha: null, src: null } }));
  const putsH = puts();
  r = await H.sy.syncAll();
  check(!r.errors.length && !flag(H, 'ln-lids') && !flag(H, 'ln-tea') && !lineIn(invGH(), 'ln-lids').flag && !lineIn(invGH(), 'ln-tea').flag, 'an old backup that still has the flags doesn’t bring them back, on its own phone or on GitHub');
  check(puts() === putsH && r.review === 0, '…and it has nothing to send and nothing to ask');
  clear(E); clear(F);

  // The other way round: the phone that placed the order syncs second.
  E.act('inv-flag', { line: 'ln-coffee' }); E.act('inv-flag', { line: 'ln-decaf' });
  await both(E, F);
  E.act('ord-inc', { line: 'ln-coffee' }); E.act('ord-inc', { line: 'ln-coffee' }); // coffee: 3 cases…
  await E.sy.syncAll();                                                              // …which reaches GitHub, but not F
  GH.offline = true;
  F.act('order-place', { armed: '1' }); // F places it with coffee at 1
  await wait(20);
  E.act('inv-flag', { line: 'ln-decaf' }); E.act('inv-flag', { line: 'ln-decaf' }); // E takes decaf off and puts it back, after the order
  await wait(1000); GH.offline = false;
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(!!flag(F, 'ln-decaf') && !!flag(E, 'ln-decaf') && !!lineIn(invGH(), 'ln-decaf').flag, 'a line flagged again after the order was placed stays flagged, though the phone that placed the order synced second');
  check(!flag(F, 'ln-coffee') && !flag(E, 'ln-coffee') && !lineIn(invGH(), 'ln-coffee').flag, '…and the one that only had its amount changed before the order stays cleared');
  const heard = F.S.conflicts.find((c) => c.review && /ln-coffee\]\.flag$/.test(c.path)) || {};
  check(/had this down for 3 cases/.test(heard.note || '') && /went in with 1 case/.test(heard.note || '') && heard.who === 'EE', 'the phone that placed the order is told the other one wanted 3 cases when 1 went in');
  check(!F.S.conflicts.some((c) => /ln-decaf\]/.test(c.path)), '…with no note about the line that was flagged again');
  clear(E); clear(F);

  // An amount and its unit travel together.
  E.act('inv-flag', { line: 'ln-soap' });
  await both(E, F);
  for (let i = 0; i < 4; i++) E.act('ord-inc', { line: 'ln-soap' }); // E: 5 (each)
  F.st.edit('inv', (inv) => { lineIn(inv, 'ln-soap').products[0].perCase = 12; }); // F learns it comes 12 to a case…
  F.act('ord-inc', { line: 'ln-soap' }); // …and orders 2 cases
  check(same([lineIn(F.S.inv.local, 'ln-soap').flag.n, lineIn(F.S.inv.local, 'ln-soap').flag.unit], [2, 'case']) && same([lineIn(E.S.inv.local, 'ln-soap').flag.n, lineIn(E.S.inv.local, 'ln-soap').flag.unit], [5, 'each']), '(setup: one phone has 5 each, the other 2 cases)');
  await F.sy.syncAll(); r = await E.sy.syncAll();
  const eSoap = lineIn(E.S.inv.local, 'ln-soap').flag;
  check(eSoap.unit === 'case' && eSoap.n === 1 && flag(E, 'ln-soap').n === 1, 'an amount set in one unit never meets the other phone’s unit: 5 each is 1 case, not 5 cases (it holds ' + eSoap.n + ' ' + eSoap.unit + ')');
  const sc = E.S.conflicts.find((c) => c.review && /ln-soap\]\.flag\.n$/.test(c.path)) || {};
  check(sc.ours === 1 && sc.theirs === 2, '…and the clash compares them in cases: yours 1, theirs 2');
  await both(E, F);
  check(same(lineIn(invGH(), 'ln-soap').flag, lineIn(F.S.inv.local, 'ln-soap').flag) && same(lineIn(E.S.inv.local, 'ln-soap').flag, lineIn(F.S.inv.local, 'ln-soap').flag), '…and both phones and GitHub end up the same');
}

console.log('\n26. From the cold review: two phones file the same order before syncing');
{
  const flag = (P, id) => P.stock.flagOf(lineIn(P.S.inv.local, id));
  const twin = (P) => P.S.conflicts.filter((c) => c.key === 'counts' && /each filed an order/.test(c.note || ''));
  const orders = (doc) => doc.history.filter((h) => h.kind === 'order');
  E.S.conflicts = []; F.S.conflicts = [];
  await E.sy.syncAll(); await F.sy.syncAll();
  for (const o of E.stock.orderList()) E.stock.setFlag(o.l.id, false); // start from an empty list
  E.act('inv-flag', { line: 'ln-lids' }); E.act('inv-flag', { line: 'ln-tea' });
  await E.sy.syncAll(); await F.sy.syncAll();
  const before = orders(readJSON(SHARED, 'counts.json')).length;
  check(F.stock.orderList().map((o) => o.l.id).sort().join() === 'ln-lids,ln-tea', '(setup: lids and tea, and nothing else, are on both phones’ order list)');
  GH.offline = true;
  E.act('order-place', { armed: '1' }); await wait(20); F.act('order-place', { armed: '1' });
  await wait(1000); GH.offline = false;
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(orders(readJSON(SHARED, 'counts.json')).length === before + 2 && orders(E.S.counts.local).length === before + 2, 'both orders are kept, on GitHub and on both phones: each person did say one went in');
  const note = twin(F)[0] || {};
  check(twin(F).length === 1 && r.review >= 1 && note.review === true && /You and EE each filed an order/.test(note.note) && /Cup lids/.test(note.note) && /Tea/.test(note.note), 'the phone that syncs second is told both orders hold the same lines: ' + (note.note || 'no note'));
  const fTab = F.count.render({ sub: 'count' });
  check(/Order from [^<]*<\/div><div class="clash-v">You and EE each filed an order/.test(fTab) && /data-act="clash-mine"/.test(fTab), '…on the Count tab, with an OK button');
  check(!flag(E, 'ln-lids') && !flag(F, 'ln-tea') && !lineIn(readJSON(SHARED, 'inventory.json'), 'ln-tea').flag, 'the flags stay cleared everywhere');
  F.act('clash-mine', { id: note.id });
  // Orders with different lines, or a day apart, are ordinary: no note.
  E.act('inv-flag', { line: 'ln-coffee' }); F.act('inv-flag', { line: 'ln-soap' });
  GH.offline = true;
  E.act('order-place', { armed: '1' }); F.act('order-place', { armed: '1' });
  await wait(1000); GH.offline = false;
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(twin(F).length === 0 && twin(E).length === 0, 'two orders with no line in common: no note');
  E.act('inv-flag', { line: 'ln-decaf' }); await E.sy.syncAll(); await F.sy.syncAll();
  GH.offline = true;
  E.act('order-place', { armed: '1' }); F.act('order-place', { armed: '1' });
  F.st.edit('counts', (c) => { const o = c.history[c.history.length - 1]; o.savedAt = new Date(Date.now() - 3 * 864e5).toISOString(); }); // this phone was offline for days
  await wait(1000); GH.offline = false;
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(twin(F).length === 0 && twin(E).length === 0, 'the same line ordered again days apart: no note');
}

console.log('\n27. Not placed after all on a filed order, across phones');
{
  const flag = (P, id) => P.stock.flagOf(lineIn(P.S.inv.local, id));
  const inHist = (doc, id) => !!doc && (doc.history || []).some((h) => h.id === id);
  const shared = (f) => readJSON(SHARED, f);
  E.S.conflicts = []; F.S.conflicts = [];
  await E.sy.syncAll(); await F.sy.syncAll();
  for (const o of E.stock.orderList()) E.stock.setFlag(o.l.id, false); // start from an empty list
  E.act('inv-flag', { line: 'ln-lids' }); E.act('ord-inc', { line: 'ln-lids' }); E.act('ord-inc', { line: 'ln-lids' });
  E.act('inv-flag', { line: 'ln-tea' });
  await E.sy.syncAll(); await F.sy.syncAll();
  E.act('order-place', { armed: '1' });
  const ord = newest(E), want = ord.lines.map((x) => [x.line, x.n, x.unit]);
  await wait(1000); await E.sy.syncAll(); await F.sy.syncAll();
  check(inHist(F.S.counts.local, ord.id) && !flag(F, 'ln-lids') && !flag(F, 'ln-tea') && want.length === 2, '(setup: E filed an order of lids and tea; F has it, and the list is clear on both)');
  const oldCounts = JSON.parse(JSON.stringify(F.S.counts.local)), oldInv = JSON.parse(JSON.stringify(F.S.inv.local)); // an old backup, from before
  F.act('ord-unplace', { id: ord.id, armed: '1' });
  await wait(1000); await F.sy.syncAll(); r = await E.sy.syncAll(); await F.sy.syncAll();
  const onE = want.map(([id]) => { const f = flag(E, id); return f && [id, f.n, f.unit]; });
  check(same(onE, want), 'the other phone gets the order’s lines back on its list, with the order’s amounts: ' + JSON.stringify(onE));
  check(!inHist(E.S.counts.local, ord.id) && !inHist(shared('counts.json'), ord.id) && !!(shared('counts.json').gone || {})[ord.id], '…and loses the order, as GitHub does (keeping a deletion marker)');
  check(r.review === 0 && !E.S.conflicts.some((c) => c.review) && !F.S.conflicts.some((c) => c.review), '…with nothing for anyone to settle');
  GH.tokens['tok-old'] = [SHARED];
  const O = await boot('Old', Object.assign(invOnly('tok-old', 'OO'), { counts: { base: null, local: oldCounts, sha: null, src: null }, inv: { base: null, local: oldInv, sha: null, src: null } }));
  r = await O.sy.syncAll();
  check(!r.errors.length && !inHist(O.S.counts.local, ord.id) && !inHist(shared('counts.json'), ord.id), 'an old backup that still has the order doesn’t bring it back, on its own phone or on GitHub');
  check(!!flag(O, 'ln-lids') && !!flag(O, 'ln-tea') && !!lineIn(shared('inventory.json'), 'ln-lids').flag, '…and the lines stay on the list');
}

console.log('\n28. Sidework in the Training repo');
{
  const sideOnGH = () => readJSON('team/training', 'sidework.json');
  const taskOn = (doc, id) => (doc && doc.tasks || []).find((t) => t.id === id);
  const plan = JSON.parse(fixtureText('sidework.json'));
  E.S.conflicts = []; F.S.conflicts = [];
  E.st.edit('side', (d) => Object.assign(d, JSON.parse(JSON.stringify(plan))));
  r = await E.sy.syncAll();
  check(!r.errors.length && sideOnGH() && sideOnGH().tasks.length === 12 && r.pushed.includes('side'), 'the sidework plan goes to the Training repo');
  check(!GH.repos[SHARED].files['sidework.json'] && !GH.repos['owner/book'].files['sidework.json'], '…and to no other repo');
  r = await F.sy.syncAll();
  check(F.S.side.local && F.S.side.local.tasks.length === 12 && r.pulled.includes('side'), 'another phone with access gets it');
  // Different tasks changed on two phones: both changes land.
  E.st.edit('side', (d) => { taskOn(d, 't-brew').name = 'Brew station on, both rounds'; });
  F.st.edit('side', (d) => { taskOn(d, 't-ice').due = '06:40'; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(taskOn(sideOnGH(), 't-brew').name === 'Brew station on, both rounds' && taskOn(sideOnGH(), 't-ice').due === '06:40' && r.conflicts === 0, 'two phones changing different tasks: both changes kept, no clash');
  check(taskOn(E.S.side.local, 't-ice').due === '06:40' && taskOn(F.S.side.local, 't-brew').name === 'Brew station on, both rounds', '…and both phones have both');
  // The same task's backups changed two ways: the list is one value, so the phone that syncs second keeps its own, with a note.
  E.st.edit('side', (d) => { taskOn(d, 't-ice').backups = ['p-server-am']; });
  F.st.edit('side', (d) => { taskOn(d, 't-ice').backups = ['p-lead-am']; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(JSON.stringify(taskOn(sideOnGH(), 't-ice').backups) === '["p-lead-am"]' && JSON.stringify(taskOn(E.S.side.local, 't-ice').backups) === '["p-lead-am"]', 'the same task’s backups changed on two phones: one list wins whole, never a mix');
  check(r.conflicts === 1 && r.review === 0 && F.S.conflicts.some((cf) => cf.key === 'side' && cf.kept === 'phone' && /t-ice\]\.backups/.test(cf.path) && JSON.stringify(cf.theirs) === '["p-server-am"]'), '…and the phone that kept its own has a merge note with the other list, nothing to settle');
  // A deleted task stays deleted, even when an old copy of the plan syncs.
  const oldPlan = JSON.parse(JSON.stringify(F.S.side.local));
  check(E.side.removeItem('tasks', 't-spill') === true, '(a task is deleted on one phone)');
  await E.sy.syncAll(); await F.sy.syncAll();
  check(!taskOn(sideOnGH(), 't-spill') && !taskOn(F.S.side.local, 't-spill') && !!(sideOnGH().gone || {})['t-spill'], 'a deleted task leaves GitHub and the other phone, with a deletion marker');
  GH.tokens['tok-old-train'] = ['team/training'];
  const Os = await boot('OldSide', { side: { base: null, local: oldPlan, sha: null, src: null }, settings: { trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-old-train', trainBranch: 'main', initials: 'OS', setupDone: true } });
  r = await Os.sy.syncAll();
  check(!r.errors.length && !taskOn(Os.S.side.local, 't-spill') && !taskOn(sideOnGH(), 't-spill'), 'an old copy that still has it doesn’t bring it back, on its own phone or on GitHub');
  // View only: reads it, sends nothing.
  r = await Vw.sy.syncAll();
  check(Vw.S.side.local && Vw.S.side.local.tasks.length === 11 && !Vw.sy.canWrite('side'), 'a view-only key loads the sidework plan but can’t change it');
  const putsS = puts();
  Vw.st.edit('side', (d) => { d.tasks = []; });
  await Vw.sy.syncAll();
  check(puts() === putsS && sideOnGH().tasks.length === 11, 'a change on a view-only phone isn’t sent');
}

console.log('\n29. Tasks a loaded plan file leaves out stay deleted');
{
  const sideOnGH = () => readJSON('team/training', 'sidework.json');
  const has = (doc, id) => !!(doc && (doc.tasks || []).some((t) => t.id === id));
  E.S.conflicts = []; F.S.conflicts = [];
  await E.sy.syncAll(); await F.sy.syncAll(); await E.sy.syncAll();
  // A copy of the plan that was never synced: a backup made before the Training repo was connected.
  const oldCopy = JSON.parse(JSON.stringify(F.S.side.local)); delete oldCopy.gone;
  check(has(oldCopy, 't-lights') && has(oldCopy, 't-handoff'), '(the old copy has the closing lights and the handoff)');
  // F changes the handoff and hasn't synced. E loads a plan file without the lights or the handoff.
  F.st.edit('side', (d) => { d.tasks.find((t) => t.id === 't-handoff').note = 'Changed on F'; });
  const file = JSON.parse(JSON.stringify(E.S.side.local)); delete file.gone;
  file.tasks = file.tasks.filter((t) => t.id !== 't-lights' && t.id !== 't-handoff');
  const rp = E.side.readPlan(file);
  check(rp.ok, '(the plan file reads)' + (rp.ok ? '' : ': ' + rp.error));
  E.side.replacePlan(rp.doc);
  r = await E.sy.syncAll();
  check(!r.errors.length && !has(sideOnGH(), 't-lights') && !!(sideOnGH().gone || {})['t-lights'], 'a task the loaded file leaves out leaves GitHub with a deletion marker, as a delete does');
  r = await F.sy.syncAll();
  const fh = (F.S.side.local.tasks || []).find((t) => t.id === 't-handoff');
  check(!has(F.S.side.local, 't-lights') && !!fh && fh.note === 'Changed on F' && F.S.conflicts.some((cf) => cf.key === 'side' && /t-handoff/.test(cf.path)), 'the other phone loses it too, but keeps a task it changed meanwhile, with a merge note');
  await E.sy.syncAll();
  check(has(E.S.side.local, 't-handoff') && !has(E.S.side.local, 't-lights'), '…and that task comes back to the phone that loaded the file');
  GH.tokens['tok-oi-train'] = ['team/training'];
  const Oi = await boot('OldImport', { side: { base: null, local: oldCopy, sha: null, src: null }, settings: { trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-oi-train', trainBranch: 'main', initials: 'OI', setupDone: true } });
  r = await Oi.sy.syncAll();
  check(!r.errors.length && !has(Oi.S.side.local, 't-lights') && !has(sideOnGH(), 't-lights'), 'the old copy doesn’t bring the lights back, on its own phone or on GitHub');
  check(has(Oi.S.side.local, 't-handoff') && has(sideOnGH(), 't-handoff'), '…and the handoff, kept by the other phone, stays');
}

console.log('\n30. The training packet in the Training repo');
{
  const pkOnGH = () => readJSON('team/training', 'packet.json');
  const blockOn = (doc, id) => { for (const c of (doc && doc.cards) || []) for (const sd of ['front', 'back']) { const b = ((c.sides || {})[sd] || []).find((x) => x.id === id); if (b) return b; } return null; };
  const P0 = JSON.parse(fixtureText('packet.json'));
  E.S.conflicts = []; F.S.conflicts = [];
  E.st.edit('packet', (d) => Object.assign(d, JSON.parse(JSON.stringify(P0))));
  r = await E.sy.syncAll();
  check(!r.errors.length && pkOnGH() && pkOnGH().cards.length === 2 && r.pushed.includes('packet'), 'the training packet goes to the Training repo');
  check(!GH.repos[SHARED].files['packet.json'] && !GH.repos['owner/book'].files['packet.json'], '…and to no other repo');
  r = await F.sy.syncAll();
  check(F.S.packet.local && F.S.packet.local.cards.length === 2 && r.pulled.includes('packet'), 'another phone with access gets it');
  // Two phones change different points on one card: both land.
  E.st.edit('packet', (d) => { E.packet.setField(d, 'b-p-yes', 'because', 'Changed on E.'); });
  F.st.edit('packet', (d) => { F.packet.setField(d, 'b-p-new', 'action', 'tell your tables first, on F.'); });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(blockOn(pkOnGH(), 'b-p-yes').because === 'Changed on E.' && blockOn(pkOnGH(), 'b-p-new').action === 'tell your tables first, on F.' && r.conflicts === 0, 'two phones changing different points on one card: both changes kept, no clash');
  check(blockOn(E.S.packet.local, 'b-p-new').action === 'tell your tables first, on F.' && blockOn(F.S.packet.local, 'b-p-yes').because === 'Changed on E.', '…and both phones have both');
  // One phone records an approval while the other changes a word.
  check(E.packet.approve('k-when', 'Pat', '2026-01-12') && E.packet.isApproved('k-when'), '(the card is approved on one phone)');
  F.st.edit('packet', (d) => { F.packet.setField(d, 'b-p-look', 'action', 'check the ticket, then fix it.'); });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(blockOn(pkOnGH(), 'b-p-look').action === 'check the ticket, then fix it.' && !!pkOnGH().cards[1].approval && r.conflicts === 0, 'an approval on one phone and a word changed on the other both arrive, no clash');
  check(!E.packet.isApproved('k-when') && !F.packet.isApproved('k-when') && !E.packet.isApproved('k-when', pkOnGH()), '…and the card isn’t approved on GitHub or on either phone: the approval was for the words before the change');
  E.packet.approve('k-when', 'Pat', '2026-01-13');
  await E.sy.syncAll(); await F.sy.syncAll();
  check(E.packet.isApproved('k-when', pkOnGH()) && F.packet.isApproved('k-when') && F.packet.approvalOf('k-when').date === '2026-01-13', 'approved again with nothing else changing: approved everywhere');
  // The same point changed on both phones: the default merge, with a note.
  E.st.edit('packet', (d) => { E.packet.setField(d, 'b-p-away', 'action', 'step back, E.'); });
  F.st.edit('packet', (d) => { F.packet.setField(d, 'b-p-away', 'action', 'step back, F.'); });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(blockOn(pkOnGH(), 'b-p-away').action === 'step back, F.' && blockOn(E.S.packet.local, 'b-p-away').action === 'step back, F.', 'the same point changed on both phones: the phone that syncs second keeps its own…');
  check(r.conflicts === 1 && r.review === 0 && F.S.conflicts.some((cf) => cf.key === 'packet' && cf.kept === 'phone' && /b-p-away\]\.action$/.test(cf.path) && cf.theirs === 'step back, E.'), '…with a merge note holding the other phone’s words, nothing to settle');
  check(!E.packet.isApproved('k-when') && !F.packet.isApproved('k-when'), '…and the card isn’t approved anymore');
  // A deleted block stays deleted, even when an old copy syncs.
  const oldPk = JSON.parse(JSON.stringify(F.S.packet.local));
  check(!!E.packet.removeItem('b-p-new'), '(a point is deleted on one phone)');
  await E.sy.syncAll(); await F.sy.syncAll();
  check(!blockOn(pkOnGH(), 'b-p-new') && !blockOn(F.S.packet.local, 'b-p-new') && !!(pkOnGH().gone || {})['b-p-new'], 'a deleted block leaves GitHub and the other phone, with a deletion marker');
  GH.tokens['tok-oldpk-train'] = ['team/training'];
  const Op = await boot('OldPacket', { packet: { base: null, local: oldPk, sha: null, src: null }, settings: { trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-oldpk-train', trainBranch: 'main', initials: 'OP', setupDone: true } });
  r = await Op.sy.syncAll();
  check(!r.errors.length && !blockOn(Op.S.packet.local, 'b-p-new') && !blockOn(pkOnGH(), 'b-p-new'), 'an old copy that still has it doesn’t bring it back, on its own phone or on GitHub');
  // A loaded file leaves a block out while the other phone has changed another one it leaves out.
  await F.sy.syncAll(); await E.sy.syncAll();
  F.st.edit('packet', (d) => { F.packet.setField(d, 'b-p-look', 'because', 'Changed on F, not synced yet.'); });
  const file = JSON.parse(JSON.stringify(E.S.packet.local)); delete file.gone;
  file.cards[1].sides.front = file.cards[1].sides.front.filter((b) => b.id !== 'b-p-wash' && b.id !== 'b-p-look');
  const rp = E.packet.readPacket(file);
  check(rp.ok, '(the packet file reads)' + (rp.ok ? '' : ': ' + rp.error));
  E.packet.replacePacket(rp.doc);
  r = await E.sy.syncAll();
  check(!r.errors.length && !blockOn(pkOnGH(), 'b-p-wash') && !!(pkOnGH().gone || {})['b-p-wash'], 'a block a loaded file leaves out leaves GitHub with a deletion marker, as a delete does');
  r = await F.sy.syncAll();
  const fl = blockOn(F.S.packet.local, 'b-p-look');
  check(!blockOn(F.S.packet.local, 'b-p-wash') && !!fl && fl.because === 'Changed on F, not synced yet.' && F.S.conflicts.some((cf) => cf.key === 'packet' && /b-p-look/.test(cf.path)), 'the other phone loses it too, but keeps a block it changed meanwhile, with a merge note');
  await E.sy.syncAll();
  check(!!blockOn(E.S.packet.local, 'b-p-look') && !blockOn(E.S.packet.local, 'b-p-wash'), '…and that block comes back to the phone that loaded the file');
  // View only: reads it, sends nothing.
  r = await Vw.sy.syncAll();
  check(Vw.S.packet.local && Vw.S.packet.local.cards.length === 2 && !Vw.sy.canWrite('packet'), 'a view-only key loads the training packet but can’t change it');
  const putsP = puts();
  Vw.st.edit('packet', (d) => { d.cards = []; });
  await Vw.sy.syncAll();
  check(puts() === putsP && pkOnGH().cards.length === 2, 'a change on a view-only phone isn’t sent');
}

console.log('\n31. The allergen card’s diet boxes across two phones (schema 2)');
{
  const C0 = JSON.parse(fixtureText('card3.json'));
  const rowOn = (doc, id) => doc.rows.find((x) => x.id === id);
  const st = (doc, id, k) => { const x = c3.rowsOf(doc).find((y) => y.id === id); return x.diet[k] + (x.dietHow[k] ? ':' + x.dietHow[k] : ''); };
  E.S.conflicts = []; F.S.conflicts = [];
  E.st.edit('menu', (d) => { for (const k of Object.keys(d)) delete d[k]; Object.assign(d, JSON.parse(JSON.stringify(C0))); });
  await E.sy.syncAll(); await F.sy.syncAll();
  check(cardOnGH().schema === 2 && st(F.S.menu.local, 'm-burger', 'gf') === 'opt:GF roll, no wedges' && st(cardOnGH(), 'm-omelet', 'gf') === 'opt:no bread', '(setup: the redesigned card is on GitHub and both phones, its boxes and words with it)');
  // A box changed on one phone and its words on the other: one promise, two answers. Neither is kept.
  E.st.edit('menu', (d) => { rowOn(d, 'm-omelet').gf = 'ask'; delete rowOn(d, 'm-omelet').gfHow; });
  F.st.edit('menu', (d) => { rowOn(d, 'm-omelet').gfHow = 'GF roll'; });
  // The words changed two ways on another row; the same change on both on a third; a change on one side only on a fourth.
  E.st.edit('menu', (d) => { rowOn(d, 'm-wrap').gfHow = 'no wrap'; rowOn(d, 'm-tacos').dfHow = 'no queso'; rowOn(d, 'm-burger').allergens.push({ a: 'soy', s: 'ask', from: 'the patty' }); });
  F.st.edit('menu', (d) => { rowOn(d, 'm-wrap').gfHow = 'GF roll'; rowOn(d, 'm-tacos').dfHow = 'no queso'; rowOn(d, 'm-burger').vegHow = 'falafel'; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  const everywhere = (fn) => [cardOnGH(), E.S.menu.local, F.S.menu.local].every(fn);
  check(everywhere((d) => !rowOn(d, 'm-omelet').gf && !('gfHow' in rowOn(d, 'm-omelet'))), 'one phone sets a box to Ask while the other changes its words: the box goes blank, on GitHub and both phones');
  check(everywhere((d) => !rowOn(d, 'm-wrap').gf && !('gfHow' in rowOn(d, 'm-wrap'))), 'two phones change a box’s words to different things: blank everywhere');
  check(everywhere((d) => st(d, 'm-tacos', 'df') === 'opt:no queso' && st(d, 'm-burger', 'veg') === 'opt:falafel'), 'the same change on both, and a change on one side only, are kept');
  check(everywhere((d) => rowOn(d, 'm-burger').allergens.some((e) => e.a === 'soy') && rowOn(d, 'm-burger').allergens.length === rowOn(C0, 'm-burger').allergens.length + 1), 'an allergen added on one phone while the other changed a box on the same row: both arrive');
  const nb = F.S.conflicts.filter((cf) => cf.key === 'menu' && cf.kept === 'neither').map((cf) => cf.path).sort();
  check(nb.join() === '.rows[m-omelet].gf,.rows[m-wrap].gf', 'the phone that merged them has one note per blanked box, to check the row (' + nb.join(', ') + ')');
  check(everywhere((d) => !c3.problems(d).some((p) => p.level === 'error')), '…and no row is left half a promise (a box without its words, or words without their box)');
  // Kitchen checked on one phone, a box's words changed on the other.
  E.st.edit('menu', (d) => { c3.setStamp(d, 'Pat', '2026-01-20', 'EE'); });
  F.st.edit('menu', (d) => { rowOn(d, 'm-burger').gfHow = 'GF roll, no bread'; });
  await E.sy.syncAll(); r = await F.sy.syncAll(); await E.sy.syncAll();
  check(!!cardOnGH().stamp && st(cardOnGH(), 'm-burger', 'gf') === 'opt:GF roll, no bread' && r.conflicts === 0, 'a kitchen check on one phone and a box’s words changed on the other both arrive, no clash');
  check(!c3.isChecked(cardOnGH()) && !c3.isChecked(E.S.menu.local) && !c3.isChecked(F.S.menu.local), '…and the card is a draft everywhere: the check was for the words before');
  // An older phone (or a hand edit) writes a lunch-only mark: the others read it as Ask, flagged, and say so.
  F.st.edit('menu', (d) => { rowOn(d, 'm-eggs').veg = 'L'; });
  await F.sy.syncAll(); await E.sy.syncAll();
  check(rowOn(cardOnGH(), 'm-eggs').veg === 'L' && st(E.S.menu.local, 'm-eggs', 'veg') === 'ask' && c3.problems(E.S.menu.local).some((p) => p.row === 'm-eggs' && p.key === 'veg' && p.level === 'error'), 'a lunch-only mark arriving from another phone reads as Ask and is flagged, never as Yes');
  // A view-only key reads the boxes and sends nothing.
  await Vw.sy.syncAll();
  check(st(Vw.S.menu.local, 'm-burger', 'gf') === 'opt:GF roll, no bread' && !Vw.sy.canWrite('menu'), 'a view-only key gets the boxes and their words');
  const putsD = puts();
  Vw.st.edit('menu', (d) => { rowOn(d, 'm-burger').gf = 'yes'; });
  await Vw.sy.syncAll();
  check(puts() === putsD && st(cardOnGH(), 'm-burger', 'gf') === 'opt:GF roll, no bread', '…and a box changed on it isn’t sent');
}

console.log('\n32. The floor pack: a staff phone never reaches GitHub, and full phones sync as before');
{
  addRepo('lead/book');
  for (const f of ['book.json', 'state.json']) putRaw('lead/book', f, fixtureText(f));
  GH.tokens['tok-lp-book'] = ['lead/book']; GH.tokens['tok-lp-train'] = ['team/training'];
  const Lp = await boot('Lp', { settings: { owner: 'lead', repo: 'book', token: 'tok-lp-book', branch: 'main', trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-lp-train', trainBranch: 'main', initials: 'LP', setupDone: true } });
  r = await Lp.sy.syncAll();
  check(!r.errors.length && Lp.sy.appMode() === 'full' && !!Lp.S.book.local && !!Lp.S.side.local, '(a lead’s phone, with the book and the Training repo, synced)');
  let lfp = null;
  try { lfp = await import(path.join(Lp.dir, 'js/floorpack.js')); } catch (e) { check(false, 'js/floorpack.js loads: ' + e.message); }
  if (lfp) {
    // Made and logged: the log entry goes to GitHub with the printed copies, as a printout's does.
    const pack = lfp.makePack();
    const rec = lfp.logPack('', pack);
    r = await Lp.sy.syncAll();
    check(!r.errors.length && readJSON('lead/book', 'state.json').printed.some((p) => p.id === rec.id && p.what === 'pack' && p.rev === pack.rev), 'a made pack is logged in state.json on GitHub, with the printed copies');
    // See it as staff with a change waiting to go: nothing reaches GitHub while it's on; after Done the change goes as usual.
    Lp.st.edit('book', (b) => { b.cards[0].why = 'Changed before seeing it as staff.'; });
    const callsP = GH.calls.length, onGH = JSON.stringify(Object.values(GH.repos).map((x) => x.files));
    check((await lfp.startPreview()).ok, '(See it as staff is on)');
    r = await Lp.sy.syncAll();
    for (const why of ['open', 'save', 'online']) Lp.sy.autoSync(why, 0);
    await settle();
    check(r.off === 'preview' && GH.calls.length === callsP && JSON.stringify(Object.values(GH.repos).map((x) => x.files)) === onGH, 'while it’s on, no sync reaches GitHub, whatever starts it');
    lfp.endPreview();
    r = await Lp.sy.syncAll();
    check(!r.errors.length && r.pushed.join() === 'book' && readJSON('lead/book', 'book.json').cards[0].why === 'Changed before seeing it as staff.' && same(readJSON('lead/book', 'book.json'), Lp.S.book.local), 'after Done, the next sync sends the change made before it, and only that, as it always has');
    // A staff phone opens the pack. Nothing it does reaches GitHub, even with working keys put on it.
    const Sp = await boot('Sp', {});
    await Sp.more.importText(JSON.stringify(pack));
    check(Sp.sy.appMode() === 'staff', '(a phone that wasn’t set up opens the pack, and is a staff phone)');
    Object.assign(Sp.S.settings, { owner: 'lead', repo: 'book', token: 'tok-lp-book', invOwner: 'renamed-team', invRepo: 'inventory', invToken: 'tok-e', trainOwner: 'team', trainRepo: 'training', trainToken: 'tok-lp-train' });
    const callsS = GH.calls.length, files = JSON.stringify(Object.values(GH.repos).map((x) => x.files));
    const rs = await Sp.sy.syncAll();
    for (const why of ['open', 'save', 'online']) Sp.sy.autoSync(why, 0);
    await settle();
    let refused = null; try { await Sp.sy.testConnection(Sp.sy.conn('book')); } catch (e) { refused = e; }
    await Sp.act('sync-now');
    Sp.st.toggleTick('sw:' + Sp.S.side.local.tasks[0].id); Sp.st.edit('book', (b) => { b.title = 'Changed on a staff phone'; });
    const rs2 = await Sp.sy.syncAll();
    await settle();
    check(rs.off === 'staff' && rs2.off === 'staff' && !!refused && GH.calls.length === callsS && JSON.stringify(Object.values(GH.repos).map((x) => x.files)) === files, 'a staff phone never calls GitHub: a sync, a sync on its own, a connection test, Sync now, with working keys and a change on it');
    // Full and count-only phones refuse a pack, and stay as they were.
    for (const [P, what] of [[Lp, 'the lead’s phone'], [E, 'a count-only phone']]) {
      await P.st.flush();
      const was = JSON.stringify(globalThis['__mem_' + P.name]), c = GH.calls.length;
      await P.more.importText(JSON.stringify(pack)); await P.st.flush();
      check(JSON.stringify(globalThis['__mem_' + P.name]) === was && P.sy.appMode() !== 'staff' && GH.calls.length === c, what + ' refuses a pack, and nothing changes');
    }
  }
}

T.done();
