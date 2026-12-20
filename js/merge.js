// Three-way merge for synced files.
// base   = the file as it was the last time this phone synced
// local  = this phone's copy now
// remote = the file on GitHub now
// Rules: whoever changed something wins. If both changed the same item, this phone wins and
// the GitHub version is kept in `conflicts` so nothing is silently lost.
// Bookkeeping fields (`updated`, `by`) never count as a clash: the newer date wins, and `by`
// follows this phone, so two people editing different parts of one item don't trip a warning.
// Deletion markers (`gone`, id → when): a record deleted on purpose (today, a saved count) stays
// deleted, even when an old phone or an old backup that still has it syncs for the first time.

import { same, clone } from './util.js';

let PREFER = 'phone'; // 'remote' on a first sync with a repo, or when this phone can't send: GitHub's copy wins differences
let NOTE = '';
let KEPT = new Set(); // ids a deletion clash kept, so their deletion markers are lifted
let JOIN = null; // (path) => true for lists where a clash keeps both sides' entries (see mergeDoc)
let BLANK = null; // (path) => true for a value that goes blank when both sides changed it, instead of picking one

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const isIdArray = (a) => Array.isArray(a) && a.length > 0 && a.every((x) => isObj(x) && typeof x.id === 'string');

function mergeValue(base, local, remote, path, conflicts) {
  if (same(local, remote)) return clone(local);
  if (same(local, base)) return clone(remote);
  if (same(remote, base)) return clone(local);
  // Both sides changed.
  if ((isIdArray(local) || isIdArray(remote) || isIdArray(base)) && [base, local, remote].every((v) => v == null || Array.isArray(v))) {
    return mergeArrays(base || [], local || [], remote || [], path, conflicts);
  }
  if (isObj(local) && isObj(remote)) return mergeObjects(isObj(base) ? base : {}, local, remote, path, conflicts);
  if (JOIN && JOIN(path) && [base, local, remote].every((v) => v == null || Array.isArray(v))) {
    // Some lists are too important to pick a side on (what a dish has in it). Keep every entry either
    // side has, even one the other side took off, and say so: a person decides, not the merge.
    const out = clone(local || []);
    (remote || []).forEach((x) => { if (!out.some((y) => same(x, y))) out.push(clone(x)); });
    conflicts.push({ path, kept: 'both', theirs: clone(remote), ours: clone(local), note: 'Changed on both: every entry from both was kept' });
    return out;
  }
  if (BLANK && BLANK(path)) {
    // A claim neither side can be trusted on once they disagree: keep neither, and say so.
    conflicts.push({ path, kept: 'neither', theirs: clone(remote), ours: clone(local), note: 'Changed on both: left blank for someone to decide' });
    return '';
  }
  if (PREFER === 'remote') { conflicts.push({ path, kept: 'github', theirs: clone(remote), ours: clone(local), note: NOTE || 'First sync with this repo: GitHub’s version kept' }); return clone(remote); }
  conflicts.push({ path, kept: 'phone', theirs: clone(remote), ours: clone(local) });
  return clone(local);
}

const META = new Set(['updated', 'by']);

function mergeObjects(base, local, remote, path, conflicts) {
  const out = {};
  const keys = new Set([...Object.keys(remote), ...Object.keys(local), ...Object.keys(base)]);
  for (const k of keys) {
    if (META.has(k) && (k in local || k in remote) && (typeof local[k] !== 'object' || local[k] === null) && (typeof remote[k] !== 'object' || remote[k] === null)) {
      const l = local[k], r = remote[k], b = base[k];
      let v;
      if (same(l, r) || same(r, b)) v = l;
      else if (same(l, b)) v = r;
      else if (k === 'updated') v = String(l || '') >= String(r || '') ? l : r;
      else v = PREFER === 'remote' ? r : l;
      if (v !== undefined) out[k] = v;
      continue;
    }
    const inL = k in local, inR = k in remote, inB = k in base;
    if (!inL && !inR) continue;
    if (!inL && inB && same(base[k], remote[k])) continue;            // phone removed it, GitHub didn't touch it
    if (!inR && inB && same(base[k], local[k])) continue;             // GitHub removed it, phone didn't touch it
    const v = mergeValue(inB ? base[k] : undefined, inL ? local[k] : (inB ? undefined : remote[k]), inR ? remote[k] : (inB ? undefined : local[k]), path + '.' + k, conflicts);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

function mergeArrays(base, local, remote, path, conflicts) {
  const B = new Map(base.map((x) => [x.id, x]));
  const L = new Map(local.map((x) => [x.id, x]));
  const R = new Map(remote.map((x) => [x.id, x]));
  const result = new Map();
  const ids = new Set([...R.keys(), ...L.keys(), ...B.keys()]);
  for (const id of ids) {
    const b = B.get(id), l = L.get(id), r = R.get(id);
    if (l && r) { result.set(id, mergeValue(b, l, r, path + '[' + id + ']', conflicts)); continue; }
    if (l && !r) {
      if (!b) { result.set(id, clone(l)); continue; }                 // new on the phone
      if (same(l, b)) continue;                                        // GitHub deleted it, phone didn't change it
      conflicts.push({ path: path + '[' + id + ']', kept: 'phone', note: 'Deleted on GitHub, changed on the phone' });
      KEPT.add(id); result.set(id, clone(l)); continue;
    }
    if (r && !l) {
      if (!b) { result.set(id, clone(r)); continue; }                 // new on GitHub
      if (same(r, b)) continue;                                        // phone deleted it, GitHub didn't change it
      conflicts.push({ path: path + '[' + id + ']', kept: 'github', note: 'Deleted on the phone, changed on GitHub' });
      KEPT.add(id); result.set(id, clone(r)); continue;
    }
  }
  // Order: use the phone's order if only the phone reordered, otherwise GitHub's.
  const common = (a) => a.map((x) => x.id).filter((id) => B.has(id) && L.has(id) && R.has(id));
  const phoneReordered = !same(common(local), common(base));
  const githubReordered = !same(common(remote), common(base));
  const primary = phoneReordered && !githubReordered ? local : remote;
  const secondary = primary === local ? remote : local;
  const order = primary.map((x) => x.id).filter((id) => result.has(id));
  // Slot items that only exist on the other side in after their neighbor.
  secondary.forEach((x, i) => {
    if (!result.has(x.id) || order.includes(x.id)) return;
    let at = order.length;
    for (let j = i - 1; j >= 0; j--) { const k = order.indexOf(secondary[j].id); if (k >= 0) { at = k + 1; break; } }
    order.splice(at, 0, x.id);
  });
  return order.map((id) => result.get(id));
}

/* Deletion markers live in the document's top-level `gone` map: { id: when }. */
const GONE = 'gone';
const goneOf = (d) => (isObj(d) && isObj(d[GONE]) ? d[GONE] : {});
const withoutGone = (d) => { if (!isObj(d) || !(GONE in d)) return d; const c = Object.assign({}, d); delete c[GONE]; return c; };

/* Record that a record was deleted on purpose. Call it in the same edit that removes the record. */
export function markGone(doc, id, when) {
  if (!isObj(doc) || typeof id !== 'string' || !id) return;
  if (!isObj(doc[GONE])) doc[GONE] = {};
  doc[GONE][id] = when || new Date().toISOString();
}

/* Remove any record whose id has a deletion marker, at any depth. Changes the doc in place. */
export function dropGone(doc) {
  const g = goneOf(doc);
  if (!Object.keys(g).length) return doc;
  (function walk(node) {
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        const x = node[i];
        if (isObj(x) && typeof x.id === 'string' && Object.prototype.hasOwnProperty.call(g, x.id)) node.splice(i, 1);
        else walk(x);
      }
    } else if (isObj(node)) {
      for (const k of Object.keys(node)) if (node !== doc || k !== GONE) walk(node[k]);
    }
  })(doc);
  return doc;
}

/* Markers merge three ways without ever clashing: a marker added on either side is kept; one that was
   lifted on either side (a deletion clash kept the record) stays lifted. */
function mergeGone(base, local, remote) {
  const b = goneOf(base), l = goneOf(local), r = goneOf(remote);
  const out = {};
  for (const id of new Set([...Object.keys(l), ...Object.keys(r)])) {
    const inL = id in l, inR = id in r, inB = id in b;
    if (inL && inR) out[id] = String(l[id]) <= String(r[id]) ? l[id] : r[id];
    else if (!inB) out[id] = inL ? l[id] : r[id];
  }
  return out;
}

/* opts: prefer, note, join and blank (above), and after(base, local, remote, { doc, conflicts }). */
export function mergeDoc(base, local, remote, opts) {
  const conflicts = [];
  if (local == null) return { doc: dropGone(clone(remote)), conflicts };
  if (remote == null) return { doc: dropGone(clone(local)), conflicts };
  PREFER = opts && opts.prefer === 'remote' ? 'remote' : 'phone';
  NOTE = (opts && opts.note) || '';
  KEPT = new Set();
  JOIN = opts && typeof opts.join === 'function' ? opts.join : null;
  BLANK = opts && typeof opts.blank === 'function' ? opts.blank : null;
  try {
    const marks = isObj(local) && isObj(remote) ? mergeGone(base, local, remote) : null;
    const doc = mergeValue(base == null ? {} : withoutGone(base), withoutGone(local), withoutGone(remote), '', conflicts);
    if (marks && isObj(doc)) {
      KEPT.forEach((id) => { delete marks[id]; });
      if (Object.keys(marks).length) { doc[GONE] = marks; dropGone(doc); }
    }
    const out = { doc, conflicts };
    // A file's own rule across fields, after the field-by-field merge (the allergen card: a diet box and its
    // words are one promise). It may change the merged doc and its notes.
    if (opts && typeof opts.after === 'function') opts.after(base, local, remote, out);
    return out;
  } finally { PREFER = 'phone'; NOTE = ''; KEPT = new Set(); JOIN = null; BLANK = null; }
}

/* Paths in merge notes look like .lines[ln_x].products[p_y].par: a field after a dot, an item id in
   brackets. Only the document's own fields are followed. */
function pathToks(path) {
  const toks = [];
  String(path || '').replace(/\.([^.[\]]+)|\[([^\]]+)\]/g, (m, k, id) => { toks.push(k != null ? { k } : { id }); return m; });
  return toks;
}
const own = (node, k) => isObj(node) && Object.prototype.hasOwnProperty.call(node, k);
const stepInto = (node, t) => (t.k != null ? (own(node, t.k) ? node[t.k] : undefined) : (Array.isArray(node) ? node.find((x) => isObj(x) && x.id === t.id) : undefined));
export function getAtPath(doc, path) {
  let node = doc;
  for (const t of pathToks(path)) { node = stepInto(node, t); if (node === undefined) return undefined; }
  return node;
}
/* Put a value back at a path (the other phone's value, for "Use theirs"). False if the item is gone. */
export function setAtPath(doc, path, value) {
  const toks = pathToks(path);
  if (!toks.length) return false;
  let node = doc;
  for (let i = 0; i < toks.length - 1; i++) { node = stepInto(node, toks[i]); if (!isObj(node) && !Array.isArray(node)) return false; }
  const last = toks[toks.length - 1];
  if (last.k == null || !isObj(node)) return false;
  if (value === undefined) delete node[last.k]; else node[last.k] = clone(value);
  return true;
}
