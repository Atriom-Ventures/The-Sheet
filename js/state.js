// All app state, loaded from IndexedDB at start and saved back as it changes.
//
// Synced through one or two private repos:
//   Book connection:
//     book   -> book.json       checklists, cards, assignment sheet, the day
//     state  -> state.json      follow-ups, wins, printed copies
//   Inventory connection (a shared repo; falls back to the book repo if none is set):
//     inv    -> inventory.json  inventory lines and products
//     counts -> counts.json     saved counts and their order status
//   Training connection (a team repo; no fallback, its files stay on the phone until it's connected):
//     plans  -> floorplans.json floor plans, as whole-floor versions
//     menu   -> card3.json      the allergen card: menu rows and the kitchen's check
//     packet -> packet.json     the training packet: the new-hire cards as data (see packet.js)
// Phone only, never synced:
//   count (counts in progress, one per place), day (today's ticks), shift (shift notes), floor (the Crew board, see views/crew.js),
//   trainees, priv (staffing plan and private cards), msgs (message drafts), settings (incl. GitHub key),
//   pack (on a staff phone: the floor pack it holds, see floorpack.js)

import * as db from './db.js';
import { clone, same, todayKey, toMin, nowMin, uid } from './util.js';

export const SYNCED = ['book', 'state', 'inv', 'counts', 'plans', 'menu', 'packet'];
const KEYS = ['book', 'inv', 'state', 'counts', 'plans', 'menu', 'packet', 'count', 'day', 'shift', 'floor', 'trainees', 'priv', 'msgs', 'settings', 'conflicts', 'pack'];

const EMPTY_BOOK = { schema: 3, title: 'Floor Book', subtitle: '', updated: null, outlets: [], people: [], messaging: '', posName: '', day: { end: '21:00', pmStart: '13:00', blocks: [] }, roles: [], lists: [], cats: [], cards: [], tasks: [], assignments: [], training: [], links: [] };
const EMPTY_INV = { schema: 1, title: 'Inventory', updated: null, messaging: '', cats: [], lines: [], seen: null };
const EMPTY_STATE = { schema: 1, updated: null, follow: [], wins: [], printed: [] };
const EMPTY_COUNTS = { schema: 1, updated: null, history: [] };
const EMPTY_PLANS = { schema: 1, updated: null, live: null, versions: [] };
const EMPTY_MENU = { schema: 1, updated: null, card: {}, guide: {}, kitchen: [], notes: {}, rows: [] };
const EMPTY_PACKET = { type: 'the-sheet-packet', schema: 1, updated: null, cards: [] };

const defaults = () => ({
  book: { base: null, local: null, sha: null, syncedAt: null },
  inv: { base: null, local: null, sha: null, syncedAt: null },
  state: { base: null, local: null, sha: null, syncedAt: null },
  counts: { base: null, local: null, sha: null, syncedAt: null },
  plans: { base: null, local: null, sha: null, syncedAt: null },
  menu: { base: null, local: null, sha: null, syncedAt: null },
  packet: { base: null, local: null, sha: null, syncedAt: null },
  count: newCount(),
  day: { date: todayKey(), ticks: [], mine: [] },
  shift: { key: null, notes: [], f: {}, sentAt: null, held: [] },
  floor: { date: todayKey(), people: [] },
  trainees: [],
  priv: { staffPlan: null, cards: [] },
  msgs: {},
  settings: { owner: '', repo: '', branch: 'main', token: '', invOwner: '', invRepo: '', invBranch: 'main', invToken: '', trainOwner: '', trainRepo: '', trainBranch: 'main', trainToken: '', name: '', initials: '', lastSyncError: '', invShared: false, perm: {}, role: '', theme: 'auto', quick: true, showJobs: false, lastExport: null, lastSync: null, setupDone: false, created: new Date().toISOString() },
  conflicts: [],
  pack: null
});

/* A count in progress. `place` says which place it's for (none: the first; see stock.js). The other
   place's count in progress, if there is one, rides along in `parked`. */
export function newCount(place) { const c = { id: uid('c'), started: new Date().toISOString(), counts: {}, orders: {} }; if (place) c.place = place; return c; }

export const S = defaults();
let listeners = [];
export const onChange = (fn) => { listeners.push(fn); };
const emit = (key) => listeners.forEach((fn) => { try { fn(key); } catch (e) { console.error(e); } });

export async function load() {
  let all = {};
  try { all = await db.getAll(); } catch (e) { console.error(e); S.storageError = String(e && e.message || e); }
  const d = defaults();
  for (const k of KEYS) S[k] = all[k] !== undefined ? all[k] : d[k];
  S.settings = Object.assign(d.settings, S.settings || {});
  if (S.settings.invOwner && S.settings.invRepo) S.settings.invShared = true;
  migrateHistory();
  rollDay();
  dropPlan(all.side);
}

/* The sidework plan left the app in 1.26. Its file stays in the Training repo, and this phone's copy goes, unless it
   holds something GitHub never got: then it stays in storage, out of sight. A floor pack phone's always goes. */
function dropPlan(old) {
  if (old === undefined) return;
  const kept = !!old && !!old.local && !same(old.base, old.local) && !hasPack();
  if (!kept) db.del('side').catch((e) => console.error(e));
}

/* Saved counts used to live in state.json as invHistory. They now live in counts.json,
   so both people who order can share them. Moves anything left in the old place. */
export function migrateHistory() {
  const st = S.state && S.state.local;
  if (!st || !('invHistory' in st)) return false;
  const old = st.invHistory || [];
  if (old.length) {
    if (!S.counts.local) S.counts.local = clone(EMPTY_COUNTS);
    const have = new Set(S.counts.local.history.map((h) => h.id));
    const gone = S.counts.local.gone || {}; // deleted on purpose: don't bring back
    old.forEach((h) => { if (!have.has(h.id) && !Object.prototype.hasOwnProperty.call(gone, h.id)) S.counts.local.history.push(h); });
    S.counts.local.updated = todayKey();
    save('counts');
  }
  delete st.invHistory;
  save('state');
  return true;
}

/* Daily things reset on a new day.
   Shift notes: when a new shift starts, notes whose report was copied or shared clear. Notes that were
   never sent are held under "Earlier, not sent" until they're sent or deleted, so a new shift never has
   to wait on them. Everything here stays on this phone. */
export function rollDay() {
  const t = todayKey();
  if (!S.day || S.day.date !== t) { S.day = { date: t, ticks: [], mine: [] }; save('day'); }
  if (!S.floor || S.floor.date !== t) { S.floor = { date: t, people: [] }; save('floor'); }
  const cur = curShiftKey();
  if (!S.shift || !S.shift.key) { S.shift = { key: cur, notes: [], f: {}, sentAt: null, held: (S.shift && S.shift.held) || [] }; save('shift'); }
  else if (S.shift.key !== cur) {
    const held = (S.shift.held || []).filter((h) => !h.sentAt && h.notes && h.notes.length);
    if (S.shift.notes.length && !S.shift.sentAt) held.push({ key: S.shift.key, notes: S.shift.notes, f: S.shift.f || {}, sentAt: null });
    S.shift = { key: cur, notes: [], f: {}, sentAt: null, held, draft: S.shift.draft || '' };
    save('shift');
  }
  // Message drafts marked daily expire overnight.
  let changed = false;
  for (const [k, v] of Object.entries(S.msgs || {})) { if (v && v.__daily && v.__day !== t) { delete S.msgs[k]; changed = true; } }
  if (changed) save('msgs');
}

const timers = {};
const waiting = new Set(); // keys whose save hasn't gone to storage yet
export function save(key) {
  if (held) { emit(key); return; } // "See it as staff": nothing is saved
  clearTimeout(timers[key]);
  waiting.add(key);
  timers[key] = setTimeout(() => { waiting.delete(key); db.put(key, S[key]).catch((e) => { S.storageError = String(e && e.message || e); emit('error'); }); }, 150);
  emit(key);
}
export async function flush() {
  if (held) return;
  const pending = Object.keys(timers);
  waiting.clear();
  await Promise.all(pending.map((k) => { clearTimeout(timers[k]); delete timers[k]; return db.put(k, S[k]); }));
}
export async function eraseAll() {
  if (held) throw new Error('Not while you’re seeing it as staff. Tap Done first.');
  await db.clearAll(); Object.assign(S, defaults()); emit('all');
}

/* ---------- "See it as staff" (floorpack.js) ----------
   While it's on, S holds a staff phone made in memory, and this phone's own data waits here, untouched. Nothing
   is saved: save() and edit() do nothing, flush() writes nothing, Erase is refused, and the storage itself is
   shut (db.lock), so nothing tapped meanwhile can reach this phone's storage. It's never stored anywhere, so a
   reload or a closed app ends it. */
let held = null;
export const previewing = () => !!held;
/* Takes the phone over with `view` (a value for any key in KEYS; the rest start as on a new phone). Refused
   while something is still waiting to be saved: flush() first. */
export function holdPhone(view) {
  if (held || waiting.size) return false;
  const v = view && typeof view === 'object' ? view : {}, d = defaults();
  held = {};
  for (const k of KEYS) { held[k] = S[k]; S[k] = v[k] !== undefined ? v[k] : d[k]; }
  S.settings = Object.assign(d.settings, v.settings || {});
  if (typeof db.lock === 'function') db.lock(true);
  emit('all');
  return true;
}
/* Gives the phone its own data back, exactly as it was. */
export function releasePhone() {
  if (!held) return false;
  for (const k of KEYS) S[k] = held[k];
  held = null;
  if (typeof db.lock === 'function') db.lock(false);
  emit('all');
  return true;
}

/* ---------- synced documents ---------- */
export const B = () => S.book.local || EMPTY_BOOK;
export const I = () => S.inv.local || EMPTY_INV;
export const L = () => S.state.local || EMPTY_STATE;
export const C = () => S.counts.local || EMPTY_COUNTS;
export const P = () => S.plans.local || EMPTY_PLANS;
export const M = () => S.menu.local || EMPTY_MENU;
export const K = () => S.packet.local || EMPTY_PACKET; // the training packet (P is the floor plans)
export const hasBook = () => !!S.book.local;
export const hasInv = () => !!S.inv.local;
/* A staff phone: it holds a floor pack (floorpack.js). So does the phone while See it as staff is on. */
export const hasPack = () => !!(S.pack && typeof S.pack === 'object' && typeof S.pack.id === 'string' && S.pack.id);
const EMPTY = { book: EMPTY_BOOK, inv: EMPTY_INV, state: EMPTY_STATE, counts: EMPTY_COUNTS, plans: EMPTY_PLANS, menu: EMPTY_MENU, packet: EMPTY_PACKET };

export function edit(key, fn) {
  if (held) return; // See it as staff: nothing changes
  if (!S[key].local) S[key].local = clone(EMPTY[key]);
  fn(S[key].local);
  S[key].local.updated = todayKey();
  save(key);
}
export const dirty = (key) => !!S[key].local && !same(S[key].local, S[key].base);
export const anyDirty = () => SYNCED.some(dirty);

/* ---------- book helpers ---------- */
/* Private cards (phone only) never show on a floor pack phone, whatever is in its storage. */
const privCards = () => (hasPack() ? [] : S.priv.cards || []);
export const card = (id) => B().cards.find((c) => c.id === id) || privCards().find((c) => c.id === id) || null;
export const allCards = () => B().cards.concat(privCards().map((c) => Object.assign({}, c, { private: true })));
export const list = (id) => B().lists.find((l) => l.id === id) || null;
export const tasksOf = (lid) => B().tasks.filter((t) => t.list === lid);
export const catName = (id) => { const c = B().cats.find((x) => x.id === id); return c ? c.name : (id || ''); };
export const roleName = (id) => { const r = B().roles.find((x) => x.id === id); return r ? r.name : (id || ''); };
/* A lead role: its name or its id starts with Lead or PIC, in any case. The id counts whatever the name says, so a
   lead role is still one however it's renamed. Now shows its checks (today.js), and a floor pack leaves it out. */
export function isLeadRole(id, roles = B().roles) {
  if (typeof id !== 'string' || !id) return false;
  const r = (Array.isArray(roles) ? roles : []).find((x) => x && typeof x === 'object' && x.id === id), lead = (s) => /^\s*(lead|pic)/i.test(s);
  return lead(id) || (!!r && typeof r.name === 'string' && lead(r.name));
}

export function blocks() {
  const d = B().day || {};
  const end = toMin(d.end);
  const bl = (d.blocks || []).map((b) => ({ id: b.id, name: b.name, start: b.start, focus: b.focus, s: toMin(b.start) }))
    .filter((b) => b.s != null).sort((a, b) => a.s - b.s);
  bl.forEach((b, i) => { b.e = i < bl.length - 1 ? bl[i + 1].s : (end != null && end > b.s ? end : 24 * 60); });
  return bl;
}
export function blockState() {
  const bl = blocks(), t = nowMin();
  if (!bl.length) return { bl, idx: -1, t };
  if (t < bl[0].s) return { bl, idx: -1, before: true, t };
  if (t >= bl[bl.length - 1].e) return { bl, idx: -1, after: true, t };
  let idx = 0; bl.forEach((b, i) => { if (b.s <= t) idx = i; });
  return { bl, idx, t };
}
export const pmStart = () => toMin((B().day || {}).pmStart) || 13 * 60;
export const shiftOfNow = () => (nowMin() < pmStart() ? 'AM' : 'PM');
export const curShiftKey = () => todayKey() + '|' + shiftOfNow();

/* ---------- today's ticks ---------- */
export const isTicked = (id) => S.day.ticks.indexOf(id) >= 0;
export function toggleTick(id) { const i = S.day.ticks.indexOf(id); if (i >= 0) S.day.ticks.splice(i, 1); else S.day.ticks.push(id); save('day'); return i < 0; }

export const signName = () => String(S.settings.name || '').trim();
/* Short initials for "counted by" and "changed by". Set on the More tab, or taken from the name. */
export function initials() {
  const set = String(S.settings.initials || '').replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
  if (set) return set;
  return signName().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
}
export const whoAmI = () => initials() || signName();
export function sign(L2) { const n = signName(); if (n) L2.push('', '— ' + n); }

/* The newest "updated" date among a set of book items, used as the revision stamp on printouts. */
export function revOf(items) {
  let r = '';
  (items || []).forEach((x) => { if (x && x.updated && x.updated > r) r = x.updated; });
  return r || B().updated || todayKey();
}
