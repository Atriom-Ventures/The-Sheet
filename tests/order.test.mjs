// The Order home (js/views/order.js, since 1.24): the pad of lines ordered most, the rest of the order sheet, search,
// the bar and its one Ordered button, and the routes around it. Boots the whole app on a fake page with the made-up
// sample inventory and made-up filed orders. Layout, focus and the fixed bar are checked in now-phone.py (real Chrome).
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone, orderHistory } from './lib/fixtures.mjs';
import { installPage } from './lib/page.mjs';

const T = checker();
const check = T.check;
const P = installPage();

const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const seed = fullPhone({ clash: false });
for (const k of ['base', 'local']) delete seed.inv[k].lines.find((l) => l.id === 'ln-tea').flag;
const counts = orderHistory([
  { date: ago(20), lines: [['ln-cups', 2, 'case'], ['ln-soap', 3, 'each']] },
  { date: ago(13), lines: [['ln-cups', 2, 'case'], ['ln-soap', 3, 'each']] },
  { date: ago(6), lines: [['ln-cups', 2, 'case'], ['ln-napkins', 1, 'case']] },
  { date: ago(5), lines: [['ln-napkins', 1, 'case']], status: 'received' }
]);
seed.counts.local = counts; seed.counts.base = JSON.parse(JSON.stringify(counts));
globalThis.__mem_Order = seed;
const dir = makePhone('Order', outDir());
const errors = [];
console.error = (...a) => { errors.push(a.map(String).join(' ')); };
await import(path.join(dir, 'js/main.js'));
await P.wait(200);
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, I, C } = await import(path.join(dir, 'js/state.js'));
const { orderList } = await import(path.join(dir, 'js/stock.js'));

const view = () => { app.renderView(); return P.view(); };
const go = async (h) => { await P.go(h); return view(); };
const act = (a, data) => P.act(app, a, data);
const type = (value) => app.inputs.some((fn) => fn(Object.assign(P.fake({ search: 'ord' }), { value }), { type: 'input' }));
const onList = () => orderList().map((o) => o.l.id + ':' + o.n + ' ' + o.unit).join();
const rows = (h) => Array.from(h.matchAll(/<li class="po-row[^"]*" id="H-([^"]+)"/g)).map((m) => m[1]);
const row = (h, id) => { const i = h.indexOf('id="H-' + id + '"'); return i < 0 ? '' : h.slice(i, h.indexOf('</li>', i)); };
const buyAgain = (h) => { const i = h.indexOf('>Buy again<'), j = h.indexOf('>Everything else<'); return i < 0 ? [] : rows(h.slice(i, j < 0 ? undefined : j)); };
const results = () => P.mk('po-list').innerHTML;

console.log('\n1. #count is the Order home: a pad of the lines ordered most, then the rest');
let v = await go('#count');
check(/data-id="home" aria-pressed="true">Order<\/button>.*data-id="history".*>History<.*data-id="stock".*>Stock<.*data-id="items".*>Items</.test(v), 'the row across the top: Order · History · Stock · Items, Order lit');
check(/<span>Order<\/span>/.test(P.nav()) && !/<span>Count<\/span>/.test(P.nav()) && P.tabOn() === 'count', 'the bottom tab says Order');
check(!/data-act="print"/.test(v) && !/id="inv-q"/.test(v), 'no count sheet button and no count boxes here');
check(/<label class="sr" for="ord-q">/.test(v) && /id="ord-q"[^>]*placeholder="Name, brand or item #"/.test(v), 'a labelled search box');
check(buyAgain(v).join() === 'ln-cups,ln-napkins,ln-soap,ln-coffee', 'Buy again: most ordered first, then How often: ' + buyAgain(v).join());
check(/Every ~7 days · last /.test(row(v, 'ln-cups')) && /From How often: Every few days/.test(row(v, 'ln-coffee')), 'each says how often and when last, or that it comes from How often');
check(/data-act="ord-usual" data-line="ln-cups"[^>]*>\+ 2 cases</.test(row(v, 'ln-cups')) && /\+ 3 each</.test(row(v, 'ln-soap')), 'the button is the usual amount: + 2 cases, + 3 each');
const all = rows(v), onSheet = I().lines.filter((l) => l.state === 'active').map((l) => l.id);
check(all.length === onSheet.length && onSheet.every((id) => all.includes(id)) && new Set(all).size === all.length, 'Everything else holds every other line on the order sheet, once, and nothing off it');
check(!/po-bar"/.test(v), 'no bar while the list is empty');

console.log('\n2. The other addresses');
v = await go('#count/stock');
check(/id="inv-q"/.test(v) && /data-act="print" data-kind="count"/.test(v) && /data-id="stock" aria-pressed="true"/.test(v), '#count/stock is the room count, with its Sheet button');
v = await go('#count/count'); check(location.hash === '#count/stock' && /id="inv-q"/.test(v), 'the old room-count address lands on Stock');
v = await go('#count/order');
check(/data-id="#count"><svg.{0,200} Keep adding</.test(v) && /Nothing is flagged yet\. Tap \+ on anything on Order\./.test(v) && />Find items</.test(v) && /data-id="home" aria-pressed="true"/.test(v), '#count/order is Review, with a way back');
check(document.title.startsWith('Order: Review'), 'titled Order: Review');

console.log('\n3. + adds the usual amount, in place');
await go('#count');
P.mk('view').innerHTML += '<!--drawn-->';
await act('ord-usual', { line: 'ln-cups' });
check(onList() === 'ln-cups:2 case', 'on the list, for 2 cases: ' + onList());
const cell = P.mk('HC-ln-cups').innerHTML;
check(/id="hoq-ln-cups" data-oline="ln-cups"[^>]*value="2"/.test(cell) && /id="hOU-ln-cups">cases</.test(cell), 'the button becomes a stepper at 2, with ids of its own');
check(P.view().endsWith('<!--drawn-->'), 'the screen isn’t drawn again, so nothing moves');
check(/<b>1 on this order<\/b>/.test(P.mk('po-barbox').innerHTML) && /Paper cups, 12 oz/.test(P.mk('po-barbox').innerHTML) && /data-id="#count\/order">Review</.test(P.mk('po-barbox').innerHTML) && /data-act="order-place"/.test(P.mk('po-barbox').innerHTML), 'the bar: how many, the names, Review and Ordered');
await act('ord-usual', { line: 'ln-lids' });
check(onList() === 'ln-lids:1 sleeve,ln-cups:2 case' || onList() === 'ln-cups:2 case,ln-lids:1 sleeve', 'a line never ordered adds 1 in the unit it’s ordered in');
await act('ord-dec', { line: 'ln-lids' });
check(onList() === 'ln-cups:2 case' && /data-act="ord-usual" data-line="ln-lids"/.test(P.mk('HC-ln-lids').innerHTML), 'minus at 1 takes it off, and + comes back');
await act('ord-usual', { line: 'ln-cocoa' });
check(onList() === 'ln-cups:2 case', 'a line off the order sheet can’t be added');

console.log('\n4. Search');
type('a-lids'); check(rows(results()).join() === 'ln-lids', 'by item number');
type('other co'); check(rows(results()).sort().join() === 'ln-boxes,ln-straws', 'by brand');
type('cocoa');
check(rows(results()).join() === 'ln-cocoa' && /Change in Items/.test(results()) && />Use up</.test(results()) && !/ord-usual/.test(results()), 'a line off the sheet says so, with a way to Items and no +');
type('zzzz'); check(/Nothing matches\./.test(results()), 'nothing found says so');
await act('ord-clear-search'); check(/>Buy again</.test(results()), 'clearing brings the pad back');

console.log('\n5. Ordered: two taps, then the list is filed and cleared');
await go('#count');
const before = C().history.length, btn = P.fake({ act: 'order-place', arm: 'Tap again: ordered' });
app.acts['order-place'](btn);
check(C().history.length === before && onList() === 'ln-cups:2 case' && btn.textContent === 'Tap again: ordered', 'the first tap only asks');
app.acts['order-place'](btn);
const rec = C().history[C().history.length - 1];
check(C().history.length === before + 1 && rec.kind === 'order' && rec.order.status === 'placed' && JSON.stringify(rec.lines.map((l) => [l.line, l.n, l.unit])) === '[["ln-cups",2,"case"]]', 'the second files it in History');
check(onList() === '' && location.hash === '#count', 'the list is clear, and you stay on the pad');
check(/Ordered: 1 line filed in History\./.test(P.toast()), 'it says so: ' + P.toast());
v = view();
check(!/po-bar"/.test(v) && /<p class="po-open">Ordered today · 1 item, not received yet\. <button[^>]*data-id="#count\/history">See it/.test(v), 'the bar is gone, and one line says it’s on its way, with See it');

console.log('\n6. Now’s Order button opens the pad');
type('soap'); await go('#now');
check(/data-act="now-order"/.test(P.view()), 'Now has its Order button');
await act('now-order'); await P.wait(20); v = view();
check(location.hash === '#count' && /id="ord-q"[^>]*value=""/.test(v) && buyAgain(v).length > 0, 'it goes to the pad, with no old search');

console.log('\n7. Shared text is shown as text');
const cups = I().lines.find((l) => l.id === 'ln-cups'), keep = JSON.stringify(cups);
cups.name = '<u>MARK</u>'; cups.products[0].brand = '<u>MARK</u>'; cups.note = '<u>MARK</u>';
await act('ord-usual', { line: 'ln-cups' });
v = view(); type('mark'); const found = results();
check(!/<u>/.test(v + found + P.mk('po-barbox').innerHTML + P.mk('HC-ln-cups').innerHTML) && /&lt;u&gt;MARK/.test(v) && /&lt;u&gt;MARK/.test(found), 'on the pad, in results and in the bar');
await act('ord-dec', { line: 'ln-cups' }); await act('ord-dec', { line: 'ln-cups' });
Object.assign(cups, JSON.parse(keep)); await act('ord-clear-search');

console.log('\n8. A new phone, and a view-only one');
const hist = C().history; C().history = [];
const often = I().lines.map((l) => l.freq); I().lines.forEach((l) => { delete l.freq; });
v = view(); check(!/>Buy again</.test(v) && /The lines you order most will show up here\./.test(v) && rows(v).length === onSheet.length, 'no orders and no How often: a line saying what the top is for, and every line below');
C().history = hist; I().lines.forEach((l, i) => { if (often[i]) l.freq = often[i]; });
await act('ord-usual', { line: 'ln-cups' });
S.settings.perm.inv.push = false;
v = view();
check(!/data-act="ord-usual"|data-act="ord-inc"|data-act="order-place"/.test(v) && /View only/.test(v), 'view only: no +, no stepper, no Ordered');
const list = onList(); await act('ord-usual', { line: 'ln-lids' });
check(onList() === list, '…and + does nothing even if reached');
S.settings.perm.inv.push = true;

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
