// What Now shows: the time block that's on, with the checks this phone's person makes in it, and what's left from
// the blocks before it. Read only: nothing here writes, and nothing here escapes anything, so the screens
// (views/now.js, views/quick.js) put every word through esc().
//
// The checks are a role's own lists in the book: the lead's, unless More → This phone picks another role that has
//   one. Standards lists and drafts never show. The day's jobs aren't here: they're the assignment sheet's (Book →
//   Day → Jobs), and the sheet says who has each one. The sidework plan isn't either: it's setup mode's.
// Which block: the one running. Before the first, the first (when: 'before'). After the last, the last, until the
//   date changes, because closing runs late (when: 'after').
// A list that goes by block has each item in its own; any other list sits in the first of its blocks. An item whose
//   block the day doesn't have, or that never had one, is an any-time check: it shows all day, so none goes missing.
// Ticks are the items' own ids, and count only on the day they were made.

import { S, B, blocks, tasksOf as listItems, isLeadRole } from './state.js';
import { keyOf } from './util.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v) => (v == null || typeof v === 'object' ? '' : String(v));
const arr = (v) => (Array.isArray(v) ? v.filter(isObj) : []);

/* A role's lists that can show on Now: not a standards list, not a draft. None for a role the book doesn't have. */
export function roleLists(role = nowRole()) {
  if (typeof role !== 'string' || !role || !arr(B().roles).some((r) => r.id === role)) return [];
  return arr(B().lists).filter((l) => l.role === role && !l.standards && !l.draft);
}
/* The roles More → This phone offers: each with a list that can show on Now. */
export const nowRoles = () => arr(B().roles).filter((r) => roleLists(r.id).some((l) => listItems(l.id).length));
/* The role whose checks Now shows: the one picked on this phone while it has a list for Now, else the lead's. ''
   when neither has one. */
export function nowRole() {
  const rs = nowRoles(), r = rs.find((x) => x.id === S.settings.role) || rs.find((x) => isLeadRole(x.id));
  return r ? r.id : '';
}

/* Now, for the moment `now` (a Date; the clock without one):
   { block: { id, name, start, end, items } or null (the book has no blocks), when: 'before' | 'now' | 'after' | '',
     any: [any-time items], earlier: [the blocks before it that have checks, in order, shaped like block],
     left: how many of the earlier ones aren't ticked }.
   start and end are minutes after midnight. An item is { id, text, card (a How-to card's id, or ''), done }. */
export function today(now) {
  const d = now && typeof now.getTime === 'function' && !isNaN(now.getTime()) ? now : new Date();
  const t = d.getHours() * 60 + d.getMinutes();
  const ticks = new Set(S.day && S.day.date === keyOf(d) && Array.isArray(S.day.ticks) ? S.day.ticks : []);
  const bl = blocks(), by = new Map(bl.map((b) => [b.id, []])), any = [];
  const item = (x) => ({ id: x.id, text: str(x.text), card: str(x.card), done: ticks.has(x.id) });
  roleLists().forEach((l) => {
    const first = bl.find((b) => Array.isArray(l.blocks) && l.blocks.includes(b.id));
    listItems(l.id).filter((x) => isObj(x) && typeof x.id === 'string').forEach((x) => {
      const id = l.byBlock ? x.block : first && first.id;
      (by.get(id) || any).push(item(x));
    });
  });
  let at = -1;
  bl.forEach((b, i) => { if (b.s <= t) at = i; });
  const when = !bl.length ? '' : at < 0 ? 'before' : t < bl[at].e ? 'now' : 'after';
  const group = (b) => ({ id: b.id, name: str(b.name), start: b.s, end: b.e, items: by.get(b.id) });
  const earlier = bl.slice(0, Math.max(at, 0)).map(group).filter((g) => g.items.length);
  return {
    block: bl.length ? group(bl[Math.max(at, 0)]) : null, when, any, earlier,
    left: earlier.reduce((n, g) => n + g.items.filter((i) => !i.done).length, 0)
  };
}
