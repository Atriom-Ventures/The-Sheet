// The floor pack: what a lead's phone makes for the team's phones. A file, posted in the team's chat, holding what a
// shift needs (sidework, the day and its jobs, How-to cards, checklists, the floor plan in use, the training packet,
// and the allergen card once the kitchen has checked it) and nothing that names anyone. A phone that opens one is a
// staff phone (appMode() 'staff' in sync.js): no keys, no sync, no editors.
//
// Each part is built by allowlist: only the fields listed below are copied, each only when it's plain words, a
// number or yes/no, so a field added to the book later stays out until someone adds it here. Nothing is copied
// whole and then trimmed. Never in a pack:
//   - who changed anything (every `by`), who approved a card, who checked the allergen card;
//   - the book's people list, links, training skills, outlets and the chat app's and POS's names; sidework's
//     lineups; deletion markers; and every phone-only or other part, none of which is read here: follow-ups,
//     wins, the print log, Crew, trainees and sign-offs, the staffing plan, private cards, shift notes, message
//     drafts, inventory, counts, clash notes, settings and keys;
//   - How-to cards and checklists marked draft, and every list of a lead role: one whose name or id starts with
//     "Lead" or "PIC", in any case;
//   - floor plan versions not in use;
//   - the allergen card, until the kitchen has checked it as it is now (card3.js isChecked).
// A job's `by` is a yes-or-no on the assignment sheet (its time is a deadline, "by 3:30"), so it travels as true,
// never as words. Free text goes in as the book has it.
//
// Approvals and the kitchen's check travel as dates only, in `checks`, each with a fingerprint of the words it was
// for, as they are in the pack. The parts never carry an approval or a stamp, so nothing that reads them (approvalOf,
// isChecked) can find one a pack turned on. A staff phone's screens read packApproval() and packChecked(), which
// give a date only while the words still match.
//
// Opening one (loadPack): checked in full first (readPack), so a bad file changes nothing. Its parts become this
// phone's copies, with no connection, and S.pack says which pack it holds. Today's ticks stay: they go by id. A
// phone that isn't set up opens one only when it holds nothing of its own that a staff phone doesn't keep (the
// phone-only file, trainees, Crew, follow-ups, notes, messages): otherwise Erase first (packRefusal).
// See it as staff (startPreview): a pack made in memory, shown in place of the lead's own data, which state.js
// holds aside meanwhile, saving nothing. A reload ends it.
//
// Everything here only reads, except loadPack (the five parts and S.pack), logPack (the print log), pickPos (today's
// pick) and the preview's hold. Nothing here escapes anything: the screens put every value through esc().

import { S, B, W, P, K, M, save, edit, flush, rollDay, hasPack, previewing, holdPhone, releasePhone } from './state.js';
import { clone, uid, todayKey, keyOf } from './util.js';
import { appMode, isSyncing, CONNS, connConfigured } from './sync.js';
import { today } from './today.js';
import { positions } from './sidework.js';
import { approvalOf, fingerprint as cardPrint, KINDS as BLOCK_KINDS, FLAGS, SIDES, FILE_TYPE as PACKET_TYPE } from './packet.js';
import { isChecked, stampOf, fingerprint as menuPrint, ALLERGENS } from './card3.js';
import { setupOn } from './mode.js';
import { isSheetOpen } from './ui.js';

export { previewing };
export const PACK_TYPE = 'the-sheet-floor-pack';
export const PACK_SCHEMA = 1;
const PARTS = ['book', 'side', 'plans', 'packet', 'menu'];
const NAMES = { book: 'book', side: 'sidework', plans: 'floor plans', packet: 'training packet', menu: 'allergen card' };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const arr = (v) => (Array.isArray(v) ? v : []);
const has = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
const word = (v) => typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
const scalar = (v) => word(v) || typeof v === 'boolean';
const okId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 200;
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v);
const dayOf = (v) => (typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v) ? v.slice(0, 10) : '');
const short = (v) => String(v).slice(0, 30);
const text = (v) => (word(v) ? String(v) : '');
const validNow = (now) => (now && typeof now.getTime === 'function' && !isNaN(now.getTime()) ? now : new Date());

/* ---------- the allowlist ---------- */
/* The listed fields that hold plain words, a number or yes/no. Never an object, so nothing rides along inside one. */
function pick(src, keys) { const o = {}; for (const k of keys) if (has(src, k) && scalar(src[k])) o[k] = src[k]; return o; }
const list = (v) => arr(v).filter(scalar);
const items = (v) => arr(v).filter((x) => isObj(x) && okId(x.id));

/* A lead role: its name or its id starts with Lead or PIC, in any case. The id counts whatever the name says, so the
   lead role (id pic in the real book, lead in the sample) stays out however it's renamed. */
export function isLeadRole(id, roles = B().roles) {
  if (typeof id !== 'string' || !id) return false;
  const r = arr(roles).find((x) => isObj(x) && x.id === id), lead = (s) => /^\s*(lead|pic)/i.test(s);
  return lead(id) || (!!r && typeof r.name === 'string' && lead(r.name));
}

const BOOK = ['schema', 'title', 'updated'];
const DAY = ['end', 'pmStart', 'updated'];
const BLOCK = ['id', 'name', 'start', 'focus', 'updated'];
const ROLE = ['id', 'name'];
const CAT = ['id', 'name'];
const CARD = ['id', 'cat', 'title', 'why', 'numbered', 'updated'];
const LIST = ['id', 'name', 'short', 'role', 'byBlock', 'standards', 'note', 'updated'];
const ITEM = ['id', 'list', 'text', 'card', 'block', 'updated'];
const JOB = ['id', 'shift', 'text', 'time', 'card', 'updated'];
/* The book: the day, the jobs, How-to cards and their categories, roles and checklists. The people list, links,
   skills, outlets and the chat app's and POS's names are there, empty, so today's screens still draw. */
function packBook(b) {
  const roles = items(b.roles), lead = (id) => isLeadRole(id, roles);
  const cards = items(b.cards).filter((c) => !c.draft).map((c) => Object.assign(pick(c, CARD), { steps: list(c.steps), watch: list(c.watch) }));
  const cardIds = new Set(cards.map((c) => c.id));
  const linked = (o) => { if (has(o, 'card') && !cardIds.has(o.card)) delete o.card; return o; };
  const lists = items(b.lists).filter((l) => !l.draft && !lead(l.role)).map((l) => Object.assign(pick(l, LIST), Array.isArray(l.blocks) ? { blocks: list(l.blocks) } : {}));
  const listIds = new Set(lists.map((l) => l.id));
  const used = new Set(cards.map((c) => c.cat));
  const day = isObj(b.day) ? b.day : {};
  return Object.assign(pick(b, BOOK), {
    outlets: [], people: [], messaging: '', posName: '',
    day: Object.assign(pick(day, DAY), { blocks: items(day.blocks).map((x) => pick(x, BLOCK)) }),
    roles: roles.filter((r) => !lead(r.id)).map((r) => pick(r, ROLE)),
    lists,
    cats: items(b.cats).filter((c) => used.has(c.id)).map((c) => pick(c, CAT)),
    cards,
    tasks: items(b.tasks).filter((t) => listIds.has(t.list)).map((t) => linked(pick(t, ITEM))),
    assignments: items(b.assignments).map((a) => { const o = linked(pick(a, JOB)); if (a.by) o.by = true; return o; }),
    training: [], links: []
  });
}

const POS = ['id', 'name', 'start', 'end', 'sure', 'note', 'order', 'updated'];
const PROC = ['id', 'name', 'start', 'end', 'owner', 'checker', 'note', 'order', 'draft', 'updated'];
const TASK = ['id', 'name', 'how', 'proc', 'due', 'freq', 'prio', 'pos', 'mins', 'note', 'ok', 'order', 'updated'];
/* Sidework: positions, procedures (drafts too, as Now shows them) and tasks. No lineups. */
function packSide(w) {
  return Object.assign(pick(w, ['schema', 'updated']), {
    positions: items(w.positions).map((x) => pick(x, POS)),
    procedures: items(w.procedures).map((x) => pick(x, PROC)),
    tasks: items(w.tasks).map((x) => Object.assign(pick(x, TASK), Array.isArray(x.days) ? { days: list(x.days) } : {}, Array.isArray(x.backups) ? { backups: list(x.backups) } : {})),
    lineups: []
  });
}

const VERSION = ['id', 'name', 'note', 'wentLive', 'updated'];
const ROOM = ['id', 'name', 'w', 'h', 'closed', 'closedNote', 'updated'];
const THING = ['id', 'kind', 'shape', 'label', 'x', 'y', 'w', 'h', 'updated'];
const point = (q) => Array.isArray(q) && q.length >= 2 && word(q[0]) && word(q[1]);
/* The floor plans: only the version in use. */
function packPlans(p) {
  const live = typeof p.live === 'string' ? p.live : null;
  const v = live === null ? null : items(p.versions).find((x) => x.id === live) || null;
  const room = (r) => Object.assign(pick(r, ROOM), Array.isArray(r.walls) ? { walls: r.walls.filter(point).map((q) => [q[0], q[1]]) } : {}, Array.isArray(r.items) ? { items: items(r.items).map((i) => pick(i, THING)) } : {});
  return Object.assign(pick(p, ['schema', 'updated']), { live: v ? live : null, versions: v ? [Object.assign(pick(v, VERSION), { rooms: items(v.rooms).map(room) })] : [] });
}

const PCARD = ['id', 'name', 'eyebrow', 'accent', 'updated'];
const kindOf = (b) => (typeof b.kind === 'string' && has(BLOCK_KINDS, b.kind) ? BLOCK_KINDS[b.kind] : null);
/* A packet block: its id, kind, panel and flags, and the fields its kind has (packet.js KINDS). */
function packBlock(b) {
  const k = kindOf(b), o = pick(b, ['id', 'kind', 'panel']);
  FLAGS.forEach((f) => { if (b[f.key] === true) o[f.key] = true; });
  k.fields.forEach((f) => {
    if (!has(b, f.key)) return;
    const v = b[f.key];
    if (f.type === 'bool') { if (v === true) o[f.key] = true; } else if (f.type === 'lines') o[f.key] = list(v);
    else if (f.type === 'list') o[f.key] = arr(v).filter(isObj).map((x) => { const y = {}; f.of.forEach((g) => { if (has(x, g.key) && (g.type === 'bool' ? x[g.key] === true : word(x[g.key]))) y[g.key] = x[g.key]; }); return y; });
    else if (word(v)) o[f.key] = v; // text, room, count
  });
  return o;
}
/* The training packet: every card (a draft too: it reads Draft), with no approval on it. */
function packPacket(k) {
  return Object.assign({ type: PACKET_TYPE }, pick(k, ['schema', 'updated']), {
    cards: items(k.cards).map((c) => {
      const sides = {};
      if (isObj(c.sides)) SIDES.forEach((s) => { if (Array.isArray(c.sides[s])) sides[s] = c.sides[s].filter((b) => isObj(b) && okId(b.id) && kindOf(b)).map(packBlock); });
      return Object.assign(pick(c, PCARD), { sides });
    })
  });
}

const ROW = ['id', 'name', 'kind', 'desc', 'check', 'short', 'packaged', 'daily', 'tail', 'veg', 'gf', 'df', 'vegHow', 'gfHow', 'dfHow', 'updated'];
const ENTRY = ['a', 's', 'from', 'list', 'sub'];
const KIT = ['id', 'title', 'text', 'chip', 'legend', 'foot', 'listAs', 'sub', 'menuWord'];
const CARDWORDS = ['eyebrow', 'expoEyebrow', 'title', 'backTitle', 'sub', 'backSub', 'footer', 'packaged', 'dailyTail'];
const refs = (v) => arr(v).filter((x) => scalar(x) || isObj(x)).map((x) => (isObj(x) ? Object.assign(pick(x, ['ref', 't']), Array.isArray(x.meals) ? { meals: list(x.meals) } : {}) : x));
/* The allergen card: every row with every allergen, diet box and word, shared equipment, the notes and the card's
   own words, exactly as card3.js reads them, so every page comes out the same. No stamp, no earlier checker. */
function packMenu(m) {
  const card = isObj(m.card) ? m.card : {}, g = isObj(m.guide) ? m.guide : {}, notes = isObj(m.notes) ? m.notes : {};
  const byAllergen = (o, fn) => Object.fromEntries(ALLERGENS.filter((a) => isObj(o[a.id])).map((a) => [a.id, fn(o[a.id])]));
  const guide = pick(g, ['vegNote', 'stripNote']);
  if (isObj(g.rule)) guide.rule = Object.assign(pick(g.rule, ['title', 'sub']), Array.isArray(g.rule.steps) ? { steps: g.rule.steps.filter(isObj).map((x) => pick(x, ['b', 't'])) } : {});
  if (isObj(g.react)) guide.react = pick(g.react, ['title', 'lead', 'text', 'note']);
  if (Array.isArray(g.words)) guide.words = list(g.words);
  if (isObj(g.allergens)) guide.allergens = byAllergen(g.allergens, (x) => pick(x, ['what', 'hides']));
  return Object.assign(pick(m, ['schema', 'updated']), {
    card: Object.assign(pick(card, CARDWORDS), isObj(card.hours) ? { hours: pick(card.hours, ['B', 'L', 'D', 'LD']) } : {}),
    guide,
    kitchen: items(m.kitchen).map((x) => Object.assign(pick(x, KIT), Array.isArray(x.carries) ? { carries: list(x.carries) } : {}, Array.isArray(x.offWords) ? { offWords: list(x.offWords) } : {})),
    notes: byAllergen(notes, (x) => Object.assign(pick(x, ['back', 'menu', 'off']), Array.isArray(x.ask) ? { ask: list(x.ask) } : {})),
    rows: items(m.rows).map((r) => Object.assign(pick(r, ROW),
      Array.isArray(r.meals) ? { meals: list(r.meals) } : {},
      Array.isArray(r.allergens) ? { allergens: r.allergens.filter(isObj).map((e) => pick(e, ENTRY)) } : {},
      Array.isArray(r.cross) ? { cross: list(r.cross) } : {},
      Array.isArray(r.with) ? { with: refs(r.with) } : {},
      Array.isArray(r.parts) ? { parts: refs(r.parts) } : {}))
  });
}

/* ---------- counts, for More → Floor pack ---------- */
function countsOf(parts, checks, left) {
  const b = parts.book, w = parts.side, k = parts.packet, m = parts.menu, v = parts.plans.versions[0] || null;
  return {
    side: { positions: w.positions.length, procedures: w.procedures.length, tasks: w.tasks.length },
    day: { blocks: b.day.blocks.length, jobs: b.assignments.length },
    howto: { cards: b.cards.length, cats: b.cats.length, left: left.cards },
    lists: { lists: b.lists.length, items: b.tasks.length, left: left.lists },
    plans: { live: !!v, version: v ? text(v.name) : '', rooms: v ? v.rooms.length : 0 },
    packet: k.cards.map((c) => { const a = checks.packet.find((x) => x.card === c.id); return { id: c.id, name: text(c.name), approved: a ? a.date : '' }; }),
    menu: { in: !!m, checked: checks.menu ? checks.menu.date : '', rows: m ? m.rows.length : 0 }
  };
}

/* ---------- making one ---------- */
/* The pack's revision: the newest `updated` anywhere in the five parts it's made from, on this phone, whatever
   was left out of the pack. Unchecking the allergen card or deleting a card changes it too, so a pack posted
   before shows as out of date. */
export function packRev() {
  let r = '';
  const walk = (n, depth) => {
    if (depth > 12) return;
    if (Array.isArray(n)) { n.forEach((x) => walk(x, depth + 1)); return; }
    if (!isObj(n)) return;
    const d = dayOf(n.updated); if (d > r) r = d;
    for (const k of Object.keys(n)) if (n[k] && typeof n[k] === 'object') walk(n[k], depth + 1);
  };
  [B(), W(), P(), K(), M()].forEach((d) => walk(d, 0));
  return r || todayKey();
}
/* The pack from this phone: { type, schema, id, made, rev, parts: { book, side, plans, packet, menu? }, checks,
   counts }. `now`: when it's made (a Date; now without one). */
export function makePack(now) {
  const at = validNow(now);
  const parts = { book: packBook(B()), side: packSide(W()), plans: packPlans(P()), packet: packPacket(K()) };
  const checks = { packet: [], menu: null };
  parts.packet.cards.forEach((c) => {
    const raw = arr(K().cards).find((x) => isObj(x) && x.id === c.id), a = raw ? approvalOf(raw) : null;
    if (a && !checks.packet.some((x) => x.card === c.id)) checks.packet.push({ card: c.id, date: a.date, hash: cardPrint(c) });
  });
  if (isChecked(M())) {
    parts.menu = packMenu(M());
    checks.menu = { date: stampOf(M()).date, hash: menuPrint(parts.menu) };
  }
  const left = { cards: items(B().cards).filter((c) => c.draft).length, lists: items(B().lists).filter((l) => l.draft || isLeadRole(l.role)).length };
  const pack = { type: PACK_TYPE, schema: PACK_SCHEMA, id: uid('fp'), made: at.toISOString(), rev: packRev(), parts, checks };
  pack.counts = countsOf(parts, checks, left);
  return pack;
}

/* ---------- reading one ---------- */
export const isPackFile = (j) => isObj(j) && j.type === PACK_TYPE;
const TOP = new Set(['type', 'schema', 'id', 'made', 'rev', 'parts', 'checks', 'counts']);
const SHAPES = [['book', 'cards', 'How-to card'], ['book', 'lists', 'checklist'], ['book', 'tasks', 'checklist item'], ['book', 'assignments', 'job'], ['book', 'roles', 'role'], ['book', 'cats', 'category'],
  ['side', 'positions', 'position'], ['side', 'procedures', 'procedure'], ['side', 'tasks', 'task'], ['plans', 'versions', 'version'], ['packet', 'cards', 'card'], ['menu', 'rows', 'row'], ['menu', 'kitchen', 'piece of shared equipment']];
const unreadable = (v) => !Array.isArray(v) || v.some((x) => !isObj(x) || !okId(x.id));
/* What's wrong with a pack's parts, as a file: '' when every list is a list of things with ids. */
function shapeError(p) {
  for (const [part, key, one] of SHAPES) {
    if (!has(p[part], key)) continue;
    const v = p[part][key];
    if (!Array.isArray(v)) return 'The ' + NAMES[part] + '’s ' + key + ' aren’t a list';
    const i = v.findIndex((x) => !isObj(x) || !okId(x.id));
    if (i >= 0) return 'A ' + one + ' in the ' + NAMES[part] + ' (number ' + (i + 1) + ') isn’t readable';
  }
  const day = p.book.day;
  if (has(p.book, 'day') && (!isObj(day) || (has(day, 'blocks') && unreadable(day.blocks)))) return 'The book’s day isn’t readable';
  for (const v of arr(p.plans.versions)) {
    if (has(v, 'rooms') && (unreadable(v.rooms) || v.rooms.some((r) => has(r, 'items') && unreadable(r.items)))) return 'A floor plan room isn’t readable';
  }
  for (const c of arr(p.packet.cards)) if (!isObj(c.sides) || Object.keys(c.sides).some((s) => !SIDES.includes(s) || !Array.isArray(c.sides[s]))) return 'A training packet card’s sides aren’t readable';
  return '';
}
/* The approvals and the kitchen's check a file says it has: only those for something in the pack, with a date,
   whose words still match. */
function readChecks(raw, parts) {
  const out = { packet: [], menu: null }, c = isObj(raw) ? raw : {};
  for (const x of arr(c.packet)) {
    if (!isObj(x) || typeof x.card !== 'string' || !isDay(x.date) || typeof x.hash !== 'string' || out.packet.some((y) => y.card === x.card)) continue;
    const card = parts.packet.cards.find((y) => y.id === x.card);
    if (card && cardPrint(card) === x.hash) out.packet.push({ card: x.card, date: x.date, hash: x.hash });
  }
  const m = c.menu;
  if (parts.menu && isObj(m) && isDay(m.date) && typeof m.hash === 'string' && menuPrint(parts.menu) === m.hash) out.menu = { date: m.date, hash: m.hash };
  return out;
}
/* A pack from a file, checked in full before anything changes: { ok: true, pack, counts } or { ok: false, error }.
   It's built again by the same allowlist, so whatever a file adds by hand (a name, an approval, a draft, a Lead
   list) is left out. Counts are worked out again from what's in it (what was left out is only known where it
   was made: left is 0). */
export function readPack(json) {
  const bad = (error) => ({ ok: false, error });
  if (!isPackFile(json)) return bad('That file isn’t a floor pack.');
  if (json.schema !== PACK_SCHEMA) return bad(typeof json.schema === 'number' && json.schema > PACK_SCHEMA ? 'That floor pack was made by a newer version of the app. Check for an app update in More, then open it again.' : 'That floor pack’s schema isn’t one the app knows.');
  for (const k of Object.keys(json)) if (!TOP.has(k)) return bad('That file has something a floor pack doesn’t hold: ' + short(k) + '.');
  if (typeof json.id !== 'string' || !/^[A-Za-z0-9_.~:@+-]{1,120}$/.test(json.id)) return bad('That floor pack has no usable id.');
  if (typeof json.made !== 'string' || isNaN(Date.parse(json.made))) return bad('That floor pack doesn’t say when it was made.');
  if (!isDay(json.rev)) return bad('That floor pack’s revision isn’t a date.');
  const p = json.parts;
  if (!isObj(p)) return bad('That floor pack has nothing in it.');
  for (const k of Object.keys(p)) if (!PARTS.includes(k)) return bad('That floor pack has a part the app doesn’t use: ' + short(k) + '.');
  for (const k of PARTS) if (k !== 'menu' && !isObj(p[k])) return bad('That floor pack is missing its ' + NAMES[k] + '.');
  if (has(p, 'menu') && !isObj(p.menu)) return bad('That floor pack’s allergen card isn’t readable.');
  const e = shapeError(p);
  if (e) return bad(e + '.');
  const parts = { book: packBook(p.book), side: packSide(p.side), plans: packPlans(p.plans), packet: packPacket(p.packet) };
  if (isObj(p.menu)) parts.menu = packMenu(p.menu);
  const checks = readChecks(json.checks, parts);
  const pack = { type: PACK_TYPE, schema: PACK_SCHEMA, id: json.id, made: json.made, rev: json.rev, parts, checks };
  pack.counts = countsOf(parts, checks, { cards: 0, lists: 0 });
  return { ok: true, pack, counts: pack.counts };
}

/* ---------- opening one ---------- */
/* What a phone that isn't set up holds of its own, beyond the Training files a pack replaces (asked about first):
   things that name people, or can. Import a file takes the phone-only file there, and Lead's tab is there before
   setup. A floor pack phone keeps none of it (D2), so a pack doesn't open over it. */
function ownThings() {
  const out = [], pv = isObj(S.priv) ? S.priv : {}, st = isObj(S.state) && isObj(S.state.local) ? S.state.local : {};
  if (pv.staffPlan || arr(pv.cards).length) out.push('the phone-only file');
  if (arr(S.trainees).length) out.push('trainees');
  if ((isObj(S.floor) && arr(S.floor.people).length) || arr(S.settings.floorNames).length) out.push('a Crew board');
  if (arr(st.follow).length || arr(st.wins).length || arr(st.printed).length) out.push('follow-ups');
  if (isObj(S.shift) && (arr(S.shift.notes).length || arr(S.shift.held).length)) out.push('shift notes');
  if (isObj(S.msgs) && Object.keys(S.msgs).length) out.push('message drafts');
  if (arr(S.conflicts).length) out.push('clash notes');
  return out;
}
const and = (xs) => (xs.length > 1 ? xs.slice(0, -1).join(', ') + ' and ' + xs[xs.length - 1] : xs[0] || '');
/* Why this phone can't open a pack, in one sentence, or '' when it can: a phone that isn't set up (with no key and
   nothing of its own on it), or a staff phone, whose pack it replaces. */
export function packRefusal() {
  if (previewing()) return 'Not while you’re seeing it as staff. Tap Done first.';
  const m = appMode();
  if (m === 'full') return 'This phone has the full book, so it doesn’t open a floor pack. To see what the team gets, use See it as staff in More → Floor pack.';
  if (m === 'inv') return 'This phone is set up for counting and ordering, so it can’t hold a floor pack too.';
  if (m === 'none' && CONNS.some((w) => connConfigured(w))) return 'This phone still has a GitHub key on it. Erase this phone’s data in More first, then open the floor pack.';
  const own = m === 'none' ? ownThings() : [];
  if (own.length) return 'This phone holds ' + and(own) + ', which a floor pack phone doesn’t keep. Erase this phone’s data in More first, then open the floor pack.';
  return '';
}
/* The pack this phone holds: { id, made, rev }, or null. */
export const packOnPhone = () => (hasPack() ? { id: S.pack.id, made: text(S.pack.made), rev: text(S.pack.rev) } : null);
/* A pack from readPack against the one on this phone: 'first', 'same', 'newer' or 'older' (made earlier). */
export function packAge(pack) {
  const cur = packOnPhone();
  if (!cur) return 'first';
  if (isObj(pack) && pack.id === cur.id) return 'same';
  return isObj(pack) && Date.parse(pack.made) < Date.parse(cur.made) ? 'older' : 'newer';
}
/* A staff phone's parts and record for a pack from readPack: the parts as copies with no connection. */
function staffPhone(pack) {
  const v = {};
  PARTS.forEach((k) => { v[k] = { base: null, local: pack.parts[k] ? clone(pack.parts[k]) : null, sha: null, syncedAt: null }; });
  v.pack = { id: pack.id, made: pack.made, rev: pack.rev, checks: clone(pack.checks) };
  return v;
}
/* Opens a pack on this phone (asking first about an older one is the screen's job, with packAge). Checked in full
   first: { ok: true, pack, counts }, or { ok: false, error } and nothing changes. Today's ticks stay. */
export function loadPack(json) {
  const why = packRefusal();
  if (why) return { ok: false, error: why };
  const r = readPack(json);
  if (!r.ok) return r;
  const v = staffPhone(r.pack);
  PARTS.forEach((k) => { S[k] = v[k]; save(k); });
  S.pack = v.pack; save('pack');
  return r;
}

/* ---------- approvals and the kitchen's check, as dates ---------- */
/* { date } when the pack on this phone says the card was approved and its words still match; otherwise null. */
export function packApproval(cardId) {
  if (!hasPack() || !isObj(S.pack.checks)) return null;
  const x = arr(S.pack.checks.packet).find((y) => isObj(y) && y.card === cardId);
  const card = x ? arr(K().cards).find((c) => isObj(c) && c.id === cardId) : null;
  return card && isDay(x.date) && typeof x.hash === 'string' && cardPrint(card) === x.hash ? { date: x.date } : null;
}
/* { date } when the pack on this phone holds the allergen card as the kitchen checked it; otherwise null. */
export function packChecked() {
  const c = hasPack() && isObj(S.pack.checks) ? S.pack.checks.menu : null;
  return isObj(c) && S.menu.local && isDay(c.date) && typeof c.hash === 'string' && menuPrint(S.menu.local) === c.hash ? { date: c.date } : null;
}

/* ---------- the print log (print.js) ---------- */
export const printTarget = () => ({ label: 'Floor pack', rev: packRev() });
/* Logs a made pack like a printed copy, so it shows as out of date once the book changes, and a newer pack to the
   same place replaces it. `where`: the place (the book's chat app, else "Team chat"); `pack`: the pack made (its
   revision is logged). Returns the record, or null on a phone without the full book. */
export function logPack(where, pack) {
  if (previewing() || appMode() !== 'full') return null;
  const place = (typeof where === 'string' && where.trim()) || (typeof B().messaging === 'string' && B().messaging.trim()) || 'Team chat';
  const rec = { id: uid('pr'), what: 'pack', ref: '', drafts: false, label: 'Floor pack', where: place, date: todayKey(), rev: isObj(pack) && isDay(pack.rev) ? pack.rev : packRev(), updated: todayKey() };
  edit('state', (s) => { if (!Array.isArray(s.printed)) s.printed = []; s.printed.push(rec); });
  return rec;
}

/* ---------- Now on a staff phone (D5) ---------- */
const isPos = (id) => typeof id === 'string' && !!id && positions(W()).some((p) => p.id === id);
/* Today's "I'm on today": the position picked, or '' (none, or not in the pack). It starts fresh each day. */
export function pickedPos(now) {
  const key = keyOf(validNow(now));
  return S.day && S.day.date === key && isPos(S.day.pos) ? S.day.pos : '';
}
/* Picks today's position ('' for none). False for a position the pack doesn't have. Kept with today's ticks. */
export function pickPos(id) {
  if (id !== '' && !isPos(id)) return false;
  if (!S.day || S.day.date !== todayKey()) rollDay();
  if (id) S.day.pos = id; else delete S.day.pos;
  save('day');
  return true;
}
/* The staff Now: { pos, positions: [{ id, name }], mine, needed, others, done, total }. mine: the groups of the
   tasks the picked position owns, by today()'s rules, with no `who` ([] with no pick); needed: As needed, every
   when-needed task (null when there are none); others: everyone else's tasks, by procedure, each `who` its
   position's name. Never the role lists, and never a name from a Crew board. done and total count mine. */
export function staffNow(now) {
  const d = validNow(now), plan = W(), pos = pickedPos(d);
  const ask = (keep) => today(d, plan, { tasks: keep, lists: false, board: false });
  const mine = pos ? ask((t) => t.pos === pos && t.freq !== 'needed') : [];
  mine.forEach((g) => g.items.forEach((i) => { i.who = ''; }));
  return {
    pos,
    positions: positions(plan).map((p) => ({ id: p.id, name: text(p.name) })),
    mine,
    needed: ask((t) => t.freq === 'needed').find((g) => g.kind === 'needed') || null,
    others: ask((t) => t.freq !== 'needed' && !(pos && t.pos === pos)),
    done: mine.reduce((n, g) => n + g.done, 0),
    total: mine.reduce((n, g) => n + g.total, 0)
  };
}

/* ---------- See it as staff ---------- */
/* It starts only from daily mode with nothing open, so no typing is left in a sheet to be lost, and never in the
   middle of a sync. */
function previewRefusal() {
  if (appMode() !== 'full') return 'Only a phone with the full book can see it as staff.';
  if (setupOn()) return 'Tap Done to finish setup mode first.';
  if (isSheetOpen()) return 'Close what’s open first.';
  if (isSyncing()) return 'Wait for the sync to finish, then try again.';
  return '';
}
/* Shows this phone as a staff phone holding the pack it would make now: { ok: true } or { ok: false, error }.
   Whatever is waiting to be saved goes to storage first, as the phone's own; then, in one step, the pack's
   copies take the phone's place in memory (state.js holdPhone). Nothing saves while it's on. */
export async function startPreview(now) {
  if (previewing()) return { ok: true };
  for (let i = 0; i < 5; i++) {
    let why = previewRefusal();
    if (why) return { ok: false, error: why };
    await flush();
    why = previewRefusal();
    if (why) return { ok: false, error: why };
    const r = readPack(JSON.parse(JSON.stringify(makePack(now))));
    if (!r.ok) return { ok: false, error: r.error };
    const v = staffPhone(r.pack);
    v.settings = { theme: S.settings.theme, setupDone: true };
    if (holdPhone(v)) return { ok: true };
  }
  return { ok: false, error: 'Something was still being saved. Try again.' };
}
/* Done: the phone's own data back, exactly as it was. False when the preview wasn't on. */
export const endPreview = () => releasePhone();
