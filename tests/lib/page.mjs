// A fake page for tests that boot the whole app (js/main.js), draw its screens, and tap what's on them: elements by id,
// a hash that fires hashchange, the stubs the app needs, and small helpers to read a screen's buttons and tap one.
// One phone per process: main.js can only boot once. Made-up data only.
export const unesc = (s) => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, '\'').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const camel = (s) => s.replace(/-([a-z])/g, (m, c) => c.toUpperCase());
const attrsOf = (s) => { const a = {}; for (const m of String(s).matchAll(/([\w:.-]+)(?:\s*=\s*"([^"]*)")?/g)) a[m[1].toLowerCase()] = m[2] == null ? '' : unesc(m[2]); return a; };
const dataOf = (a) => { const d = {}; for (const k of Object.keys(a)) if (k.startsWith('data-')) d[camel(k.slice(5))] = a[k]; return d; };

/* Every element with a data-act in some markup: [{ act, data, html }]. */
export function actsIn(html) {
  const out = [];
  for (const m of String(html).matchAll(/<(\w+)\b([^>]*\bdata-act="[^"]*"[^>]*)>/g)) { const a = attrsOf(m[2]); out.push({ act: a['data-act'], data: dataOf(a), tag: m[1], attrs: a }); }
  return out;
}

export function installPage({ toasts } = {}) {
  const els = {}, handlers = {};
  const classes = () => { const s = new Set(); return { s, add: (c) => s.add(c), remove: (c) => s.delete(c), contains: (c) => s.has(c), toggle(c, on) { if (on === undefined ? !s.has(c) : on) s.add(c); else s.delete(c); } }; };
  const mk = (id) => (els[id] = els[id] || { id, innerHTML: '', textContent: '', value: '', dataset: {}, style: { setProperty() {} }, classList: classes(), attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; }, focus() {}, remove() {}, appendChild() {}, scrollIntoView() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, addEventListener() {}, contains: () => false });
  globalThis.window = globalThis;
  globalThis.document = { querySelector: (s) => (s.startsWith('#') && !s.includes(' ') ? mk(s.slice(1)) : null), querySelectorAll: () => [], getElementById: (id) => mk(id), createElement: () => mk('x' + Math.random()), body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, contains: () => false, visibilityState: 'visible', title: '', addEventListener: (t, f) => { (handlers['doc:' + t] = handlers['doc:' + t] || []).push(f); } };
  globalThis.addEventListener = (t, f) => { (handlers['win:' + t] = handlers['win:' + t] || []).push(f); };
  globalThis.removeEventListener = () => {};
  globalThis.scrollTo = () => {}; globalThis.print = () => {}; globalThis.requestAnimationFrame = (f) => setTimeout(f, 0);
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  let hash = '';
  globalThis.location = { get hash() { return hash; }, set hash(h) { hash = h.startsWith('#') ? h : '#' + h; (handlers['win:hashchange'] || []).forEach((f) => f()); }, replace(h) { hash = h; }, reload() {} };
  globalThis.history = { state: null, replaceState: (a, b, h) => { hash = h; }, pushState() {}, back() {} };
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { userAgent: 'test', platform: 'Linux', maxTouchPoints: 0, onLine: false, storage: null } });
  const asked = [];
  globalThis.fetch = async (url) => { asked.push(String(url)); throw new TypeError('offline'); };
  const kept = [];
  const store = (name) => ({ setItem: (k, v) => kept.push(name + ' ' + k + '=' + v), getItem: () => null, removeItem() {}, clear() {}, key: () => null, length: 0 });
  globalThis.localStorage = store('localStorage'); globalThis.sessionStorage = store('sessionStorage');
  const wait = (ms = 0) => new Promise((r) => setTimeout(r, ms));
  const P = {
    mk, els, wait, asked, kept,
    view: () => mk('view').innerHTML, sheet: () => mk('sheet-root').innerHTML, bar: () => mk('setup-root').innerHTML, nav: () => mk('nav-in').innerHTML, top: () => mk('top-in').innerHTML, toast: () => mk('toast').textContent,
    /* Everything a screen shows at once. */
    page: () => ['top-in', 'setup-root', 'banner-root', 'view', 'nav-in', 'sheet-root', 'toast'].map((x) => mk(x).innerHTML + mk(x).textContent).join('\n'),
    fake: (data) => ({ dataset: Object.assign({}, data), disabled: false, innerHTML: '', textContent: '', value: '', className: '', classList: classes(), setAttribute() {}, removeAttribute() {}, getAttribute: () => null, hasAttribute: () => false, focus() {}, closest: () => null, contains: () => false, querySelector: () => null, querySelectorAll: () => [] }),
    go: async (h) => { location.hash = h; await wait(5); },
    /* Runs what's listening for an event: fire('doc:visibilitychange'), fire('win:popstate'). */
    fire: (t, ev = {}) => (handlers[t] || []).forEach((f) => f(ev)),
    /* The tab lit in the nav, and the tabs there. */
    tabOn: () => (/class="nav-b on"[^>]*data-id="(\w+)"/.exec(mk('nav-in').innerHTML) || [])[1],
    tabs: () => (mk('nav-in').innerHTML.match(/data-id="(\w+)"/g) || []).map((x) => x.slice(9, -1))
  };
  P.act = async (app, a, data = {}) => {
    const fn = app.acts[a];
    if (!fn) return 'none';
    try { const r = fn(P.fake(data), { type: 'click', preventDefault() {} }); if (r && r.then) await r; } catch (e) { return e; }
    return 'ran';
  };
  return P;
}
