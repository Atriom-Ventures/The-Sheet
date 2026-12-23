// The Crew board (js/views/crew.js) and the times typed into it (readTime in js/util.js): Now's Crew button and its
// line, adding someone (in, name, scheduled break), Start and Back for the actual one, a scheduled break typed on a
// line, a person's sheet with every time on it, whose break is soon or overdue at each point of a day, what happens
// to anything typed and not added, the clock and midnight, and the same board in Lead → Crew. Made-up names only,
// with the clock fixed at a Monday. How it sits under a thumb, and taps right after typing, are in crew-phone.py.
import path from 'node:path';
import { makePhone, outDir, checker } from './lib/phone.mjs';
import { fullPhone } from './lib/fixtures.mjs';
import { installPage } from './lib/page.mjs';

const T = checker(), check = T.check;
const RealDate = Date;
let NOW = new RealDate(2026, 0, 19, 8, 0).getTime();
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(NOW); } static now() { return NOW; } };
const at = (h, m = 0, d = 19) => { NOW = new RealDate(2026, 0, d, h, m).getTime(); };
const minute = []; // the app's every-15-seconds check, run by hand
const realInterval = globalThis.setInterval;
globalThis.setInterval = (fn, ms, ...r) => { if (ms === 15000) { minute.push(fn); return 0; } return realInterval(fn, ms, ...r); };
const errors = []; console.error = (...a) => errors.push(a.map(String).join(' '));

const P = installPage(), { mk, wait, go, view, sheet, toast } = P;
let copied = ''; navigator.clipboard = { writeText: async (t) => { copied = t; } };
const seed = fullPhone({ clash: false });
seed.floor.people = []; seed.settings.floorNames = ['Riley', 'Sam', 'Jordan'];
globalThis.__mem_Crew = seed;
const dir = makePhone('Crew', outDir());
await import(path.join(dir, 'js/main.js')); await wait(200);
const { app } = await import(path.join(dir, 'js/app.js'));
const { S, rollDay } = await import(path.join(dir, 'js/state.js'));
const { readTime } = await import(path.join(dir, 'js/util.js'));
const ui = await import(path.join(dir, 'js/ui.js'));
const crew = await import(path.join(dir, 'js/views/crew.js'));
const { startPreview, endPreview } = await import(path.join(dir, 'js/floorpack.js'));

const act = (a, data) => app.acts[a](P.fake(data));
const twice = (a, data) => { const el = P.fake(data); el.setAttribute = () => {}; app.acts[a](el); app.acts[a](el); };
const tell = (el, type) => { for (const fn of app.inputs) if (fn(el, { type })) return true; return false; };
/* Types into one of the Add boxes, and leaves it if asked. */
const type = (k, v, leave) => { const el = mk('crew-' + k); el.dataset = { crew: k }; el.value = v; tell(el, 'input'); if (leave) tell(el, 'change'); return el.value; };
const add = (inT, name, brk = '') => { type('in', inT); type('name', name); type('brk', brk); act('crew-add'); };
const plan = (id, v) => { const el = Object.assign(P.fake({ cb: id }), { value: v }); tell(el, 'change'); return el.value; };
const people = () => S.floor.people, who = (n) => people().find((p) => p.name === n);
const board = (list) => { S.floor = { date: S.floor.date, people: list.map((p, i) => Object.assign({ id: 'p' + (i + 1), station: '', in: '', out: '', brk: '', breaks: [] }, p)) }; return S.floor.people; };
/* The lines of the board in some markup. */
const rows = (h) => [...h.matchAll(/<li class="fp( \w+)?" id="fp-row-([^"]*)">([\s\S]*?)<\/li>/g)].map(([, c, id, b]) => ({ id, cls: (c || '').trim(), in: /class="fp-in mono">([^<]*)</.exec(b)[1], name: /class="fp-n">([^<]*)/.exec(b)[1].trim(),
  plan: /data-cb="[^"]*" value="([^"]*)"/.exec(b)[1], start: /data-act="brk-start"/.test(b), back: /data-act="brk-end"/.test(b), times: [...b.matchAll(/class="fp-span">([^<]*)</g)].map((x) => x[1]).join(), text: (/class="fp-t">([^<]*)</.exec(b) || [])[1] || '' }));
const lead = async () => { await go('#lead'); await go('#lead/crew'); return rows(view()); };
const line = async () => { await go('#lead'); await go('#now'); return (/data-act="now-crew">[\s\S]*?<b>Crew<\/b><span class="na-l">([^<]*)</.exec(view()) || [])[1]; };
const shut = async () => { ui.closeSheet(true); await wait(2); };

console.log('\n1. Times, typed the way they go on a whiteboard');
const DAY = 330; // 5:30 in the morning
const reads = (list, from) => list.filter(([t, want]) => readTime(t, from) !== want).map(([t, want]) => t + ' → ' + readTime(t, from) + ', not ' + want);
let bad = reads([['6', '06:00'], ['630', '06:30'], ['6:30', '06:30'], ['6.30', '06:30'], ['6 30', '06:30'], ['7', '07:00'], ['11', '11:00'], ['12', '12:00'], ['1', '13:00'], ['115', '13:15'], ['2', '14:00'], ['4', '16:00'], ['5', '17:00'], ['530', '05:30']], DAY);
check(!bad.length, 'an in time: 6 is the morning, 1 to 5 the afternoon, with or without a colon' + (bad.length ? ': ' + bad.join(' | ') : ''));
bad = reads([['1030', '10:30'], ['11', '11:00'], ['1', '13:00']], 360).concat(reads([['5', '17:00'], ['530', '17:30'], ['6', '18:00'], ['9', '21:00']], 840), reads([['1', '13:00'], ['3', '15:00']], 660));
check(!bad.length, 'a break: the next such time after they come in' + (bad.length ? ': ' + bad.join(' | ') : ''));
bad = reads([['2p', '14:00'], ['2 pm', '14:00'], ['6a', '06:00'], ['12a', '00:00'], ['12p', '12:00'], ['14', '14:00'], ['1430', '14:30'], ['06:00', '06:00'], ['0600', '06:00'], ['18:05', '18:05']], 900);
check(!bad.length, 'said outright (a, p, or a 24-hour clock), it’s taken at its word' + (bad.length ? ': ' + bad.join(' | ') : ''));
bad = reads([['', ''], ['   ', ''], [null, ''], ['10:30a1045', '10:45'], ['6:00a7', '07:00']], DAY).concat(['25', '6:75', '10:3', '24', '13p', '0a', '12345', '6-7', 'soon', '<b>'].filter((x) => readTime(x, DAY) !== null));
check(!bad.length, 'nothing typed is nothing; typed after what was there, the new time counts; and what isn’t a time is refused' + (bad.length ? ': ' + bad.join(' | ') : ''));

console.log('\n2. Now’s Crew button');
at(8); check(await line() === 'Add who’s on', 'nobody on yet: Add who’s on');
let v = view();
check(v.indexOf('data-act="now-order"') < v.indexOf('data-act="now-crew"') && v.indexOf('data-act="now-crew"') < v.indexOf('class="now-blk"'), 'it sits under Note and Order, over the block that’s on');
act('now-crew'); await wait(2);
let s = sheet();
check(ui.isSheetOpen() && /<div class="sheet-eb">Mon, Jan 19<\/div><h2[^>]*>Crew</.test(s) && /class="sheet tall"/.test(s), 'it opens the crew in a sheet over Now, for today');
const order = ['for="crew-in"', 'for="crew-name"', 'for="crew-brk"', 'data-act="crew-add"'].map((x) => s.indexOf(x));
check(order.every((x, i) => x > 0 && (!i || x > order[i - 1])) && !rows(s).length, 'with nobody on, the boxes are there at once: In, Name, Break, Add');
check(/data-act="crew-pick" data-id="Riley">Riley</.test(s) && /data-id="Sam"/.test(s), 'and the names used before, one tap each');

console.log('\n3. Adding people');
check(type('in', '6', true) === '6:00a' && type('brk', '1030', true) === '10:30a', 'leaving a time shows how it was read: 6:00a, 10:30a');
act('crew-pick', { id: 'Sam' });
check(mk('crew-name').value === 'Sam' && !people().length, 'a tap on a name fills it in, and nothing is added yet');
act('crew-add');
check(people().length === 1 && people()[0].name === 'Sam' && people()[0].in === '06:00' && people()[0].brk === '10:30' && !people()[0].out && !people()[0].breaks.length, 'Add puts them on the board with their in time and scheduled break');
check(['in', 'name', 'brk'].every((k) => mk('crew-' + k).value === '') && !S.floor.draft && mk('crew-said').textContent === 'Sam added.', 'the boxes are empty for the next one, and it says who went on');
add('2', '  Noor   K ', '5'); add('7', 'riley'); add('6', 'Jordan', '11');
check(who('Noor K') && who('Noor K').in === '14:00' && who('Noor K').brk === '17:00', 'an afternoon in time, and its evening break; spare spaces in a name go');
check(!!who('Riley') && who('Riley').brk === '' && !who('riley'), 'a name used before is written the way it was; the break can wait');
let r = await (async () => { await shut(); return lead(); })();
check(r.map((x) => x.in + ' ' + x.name).join() === '6:00a Sam,6:00a Jordan,7:00a Riley,2:00p Noor K', 'the board goes by when they’re in, then as added (' + r.map((x) => x.name).join() + ')');
check(r.map((x) => x.plan).join() === '10:30a,11:00a,,5:00p', 'with each scheduled break');
check(JSON.stringify(S.settings.floorNames.slice(0, 3)) === '["Jordan","Riley","Noor K"]', 'names are remembered, the newest first');
act('now-crew'); s = sheet();
check(!/id="crew-in"/.test(s) && rows(s).length === 4 && /data-act="fp-new"/.test(s), 'opened again with people on: the board, with Add person instead of the boxes');
act('fp-new'); check(/id="crew-in"/.test(mk('crew-board').innerHTML) && !/data-id="(Sam|Riley|Jordan|Noor K)">/.test(mk('crew-board').innerHTML.split('id="crew-list"')[0]), 'Add person brings the boxes back; nobody on the board is offered again');
type('name', 'no'); add('8', 'Casey'); await shut(); act('now-crew'); act('fp-new');
S.settings.floorNames.push('Ana Lee', 'Lena'); type('name', 'le');
check([...mk('crew-names').innerHTML.matchAll(/data-id="([^"]*)"/g)].map((m) => m[1]).join() === 'Ana Lee,Lena', 'typing narrows the names, by first or last');
S.settings.floorNames.splice(-2); type('name', '');

console.log('\n4. What can’t be added, and what happens to it');
const before = JSON.stringify(people());
add('6', ''); check(JSON.stringify(people()) === before && mk('crew-said').textContent === 'Add a name.', 'no name: it says so, where the typing is');
add('25', 'Drew'); check(JSON.stringify(people()) === before && /isn’t a time/.test(mk('crew-said').textContent) && S.floor.draft.name === 'Drew', 'an in time that isn’t one: refused, with what was typed still there');
add('6', 'Drew', '1x'); check(JSON.stringify(people()) === before, 'a break that isn’t a time: the same');
add('9', 'SAM', '1'); check(JSON.stringify(people()) === before && /^Sam is on the board already/.test(mk('crew-said').textContent), 'a name that’s on the board already: refused, so nobody’s times are written over');
add('9', 'Sam B', '1'); check(who('Sam').in === '06:00' && who('Sam B').in === '09:00', 'an initial tells two of them apart');
type('in', '9'); type('name', 'Drew'); await shut();
check(!!who('Drew') && who('Drew').in === '09:00' && /Drew added/.test(toast()) && !S.floor.draft, 'closed with a name typed but not added: they’re added');
act('now-crew'); act('fp-new'); await wait(200); type('in', '77'); type('name', 'Kit'); await wait(200);
check(globalThis.__mem_Crew.floor.draft.name === 'Kit', 'what’s typed is on the phone as it’s typed, in case the app closes'); await shut();
check(!who('Kit') && S.floor.draft.name === 'Kit' && /Kit isn’t added yet/.test(toast()), 'one that can’t be added is kept, and it says so');
act('now-crew'); check(/id="crew-name"[^>]*value="Kit"/.test(sheet()) && /id="crew-in"[^>]*value="77"/.test(sheet()), '…and in the boxes when it’s opened again');
type('in', '10'); act('crew-add'); check(!!who('Kit'), 'put right, it goes on'); await shut();
await go('#lead/crew'); act('fp-new'); type('name', 'Lou'); type('in', '3'); await go('#lead/wins');
check(!!who('Lou') && who('Lou').in === '15:00' && /Lou added/.test(toast()), 'the same in Lead → Crew, on the way to another screen');

console.log('\n5. Start and Back: the actual break');
board([{ name: 'Sam', in: '06:00', brk: '10:30' }, { name: 'Noor', in: '14:00', brk: '17:00' }, { name: 'Lou' }]);
at(10, 20); r = await lead();
check(r.map((x) => x.name + (x.start ? '+' : '')).join() === 'Sam+,Noor,Lou+', 'Start is there for whoever is in, or has no in time; not for someone still to come');
at(10, 34); act('brk-start', { id: 'p1' }); at(10, 46); r = await lead();
check(who('Sam').breaks[0].start === '10:34' && r[0].cls === 'on' && r[0].back && !r[0].start && r[0].text === 'On break since 10:34a · 12 min', 'Start notes when they went: on break since 10:34a · 12 min');
act('brk-start', { id: 'p1' }); check(who('Sam').breaks.length === 1, 'a second Start does nothing');
at(11, 5); act('brk-end', { id: 'p1' }); r = await lead();
check(who('Sam').breaks[0].end === '11:05' && r[0].times === '10:34–11:05a' && />31 min</.test(view()) && !r[0].start && !r[0].back && !r[0].cls, 'Back notes when they were back: 10:34–11:05a, 31 min, and that’s their break done');
check(r[0].plan === '10:30a', 'the scheduled time stays beside it');
act('brk-start', { id: 'p3' }); act('brk-end', { id: 'p3' });
check(who('Lou').breaks.length === 0 && /Under a minute/.test(toast()), 'started and ended in the same minute: a slip, so it isn’t kept');
at(11, 50); act('brk-start', { id: 'p3' }); at(12, 20); act('brk-end', { id: 'p3' }); r = await lead();
check(r.find((x) => x.name === 'Lou').times === '11:50a–12:20p', 'one across noon says so');

console.log('\n6. Whose break is soon, and whose is overdue');
/* The state of one person at each time: [h, m, class, words]. */
const day = (p, steps, msg) => { board([p]); const off = steps.filter(([h, m, cls, text]) => { at(h, m); const x = crew.personStatus(people()[0]); return x.cls !== cls || (text != null && x.text !== text); }).map(([h, m]) => { at(h, m); const x = crew.personStatus(people()[0]); return h + ':' + m + ' ' + x.cls + ' “' + x.text + '”'; }); check(!off.length, msg + (off.length ? ': ' + off.join(' | ') : '')); };
day({ name: 'A', in: '06:00', brk: '10:30' }, [[5, 0, '', 'In at 6:00a'], [9, 30, '', 'Break at 10:30a'], [10, 14, '', null], [10, 15, 'soon', 'Break in 15 min'], [10, 30, 'soon', 'Break was due at 10:30a'], [11, 0, 'soon', null], [11, 1, 'late', 'No break by 11:00a, 5 hours in']],
  'scheduled: nothing at the 3-hour mark, soon from 15 minutes before, and overdue only 5 hours in');
day({ name: 'A', in: '06:00', brk: '12:00' }, [[10, 59, '', null], [11, 1, 'late', null]], 'one scheduled too late is overdue at 5 hours all the same');
day({ name: 'A', in: '16:00', out: '20:30', brk: '18:30' }, [[18, 20, 'soon', null], [19, 0, 'soon', null], [19, 1, 'late', 'No break by 7:00p'], [20, 30, 'off', 'Off at 8:30p']], 'on a shift of 5 hours or less, it’s 3 hours; and nobody’s watched after they’ve gone');
day({ name: 'A', in: '06:00', brk: '10:30', breaks: [{ start: '10:34', end: '11:05' }] }, [[11, 6, '', 'Break done'], [14, 10, '', null], [20, 0, '', null]], 'once they’ve had it, and with no out time, nothing more all day');
day({ name: 'A', in: '06:00', brk: '10:30', breaks: [{ start: '10:20', end: '10:28' }] }, [[10, 40, '', 'Break done']], 'gone a few minutes early, and only for ten, still counts as the scheduled one');
day({ name: 'A', in: '06:00', brk: '10:30', breaks: [{ start: '08:00', end: '08:10' }] }, [[8, 15, '', 'Break at 10:30a'], [10, 31, 'soon', null], [11, 1, 'late', 'No meal break by 11:00a, 5 hours in']], 'a ten-minute rest earlier on doesn’t use it up');
at(8, 15); r = await lead(); check(r[0].start && r[0].times === '8:00–8:10a', '…and Start stays, beside the rest they took');
day({ name: 'A', in: '07:00' }, [[9, 39, '', null], [9, 40, 'soon', 'Rest due by 10:00a'], [10, 5, 'soon', null], [15, 0, 'soon', null]], 'nothing scheduled and no out time: a nudge at the 3-hour mark, and never overdue');
day({ name: 'A', in: '07:00', out: '15:00' }, [[9, 55, 'soon', 'Rest due by 10:00a · Meal 9:00a–12:00p'], [10, 5, 'late', null], [15, 0, 'off', null]], 'with an out time, the card’s marks count as they did before');
day({ name: 'A', in: '07:00', out: '15:00', brk: '10:00', breaks: [{ start: '10:00', end: '10:30' }] }, [[11, 0, '', 'Rest due by 1:30p'], [13, 31, 'late', null]], '…and after their break, the next rest');
at(11); const quiet = (await lead())[0]; at(13, 15); r = await lead(); check(!quiet.start && r[0].start && r[0].times === '10:00–10:30a', '…when Start comes back, beside the break they had');
day({ name: 'A', brk: '10:30' }, [[9, 0, '', 'Break at 10:30a'], [10, 45, 'soon', null], [20, 0, 'soon', null]], 'no in time: the scheduled break still counts, and nothing is overdue');
day({ name: 'A' }, [[9, 0, '', '']], 'only a name: nothing to say');

console.log('\n7. The line on Now');
board([{ name: 'Sam', in: '06:00', brk: '10:30' }, { name: 'Riley', in: '06:00', brk: '10:00' }, { name: 'Noor', in: '14:00', brk: '17:00' }, { name: 'Lou', in: '07:00' }]);
at(9); check(await line() === '4 on · next break Riley 10:00a', 'how many, and whose break is next (' + await line() + ')');
at(10, 2); act('brk-start', { id: 'p2' }); check(await line() === '4 on · Riley on break · next break Sam 10:30a', 'who’s on one, and who goes when they’re back');
act('brk-start', { id: 'p1' }); check(await line() === '4 on · 2 on break · next break Noor 5:00p', 'two at once');
at(10, 40); act('brk-end', { id: 'p1' }); act('brk-end', { id: 'p2' }); at(18, 0);
v = (await line(), view());
check(/4 on · next break Noor 5:00p/.test(v) && !/overdue|was due|warn|late/.test(v.slice(v.indexOf('now-crew'), v.indexOf('class="now-blk"'))), 'past its time it still only says whose is next: no flag on Now');
at(9); await go('#quick'); board([{ name: 'Sam', in: '03:00', brk: '07:30' }]); app.renderView();
check(/<b>Crew<\/b><span>1 on · Sam break overdue<\/span>/.test(view()), 'the quick view’s tile does say overdue');
board([{ name: 'Sam', in: '06:00', brk: '08:55' }]); app.renderView(); check(/1 on · Sam due now</.test(view()), '…and due now');

console.log('\n8. A scheduled break typed on someone’s line');
board([{ name: 'Sam', in: '06:00' }, { name: 'Noor', in: '14:00', brk: '17:00' }]); at(8); await lead();
check(plan('p1', '1045') === '10:45a' && who('Sam').brk === '10:45', '1045 on Sam’s line: 10:45a');
check(plan('p2', '6') === '6:00p' && who('Noor').brk === '18:00', '6 on the line of someone in at 2: 6:00p');
check(plan('p2', '6:00p630') === '6:30p' && who('Noor').brk === '18:30', 'typed after the old one, the new one counts');
check(plan('p1', 'x9') === 'x9' && who('Sam').brk === '10:45' && /isn’t a time/.test(toast()), 'not a time: it says so, and the old one stays');
check(plan('p1', '') === '' && who('Sam').brk === '', 'emptied, there’s none');
const half = (v) => tell(Object.assign(P.fake({ cb: 'p1' }), { value: v }), 'input');
half('7'); check(who('Sam').brk === '', 'half typed, nothing is kept yet');
half('930'); await go('#lead/wins'); check(who('Sam').brk === '09:30', 'gone to another screen with the cursor still in the box: it’s kept');
await go('#now'); act('now-crew'); half('10'); await shut(); check(who('Sam').brk === '10:00', '…and when the sheet closes');
half('1015'); document.visibilityState = 'hidden'; P.fire('doc:visibilitychange'); document.visibilityState = 'visible'; await wait(5);
check(who('Sam').brk === '10:15' && globalThis.__mem_Crew.floor.people[0].brk === '10:15', '…and when the app goes to the background, on the phone too');
half('9x'); await shut(); await go('#lead'); check(who('Sam').brk === '10:15', '…but not something that isn’t a time');

console.log('\n9. A person’s sheet');
board([{ name: 'Sam', in: '06:00', brk: '10:30', breaks: [{ start: '08:00', end: '08:10', type: 'rest' }] }, { name: 'Riley', in: '07:00' }]); at(12);
await go('#now'); act('now-crew'); act('fp-edit', { id: 'p1' }); s = sheet();
check(/<h2[^>]*>Sam</.test(s) && /id="fp-in" type="time" value="06:00"/.test(s) && /id="fp-brk" type="time" value="10:30"/.test(s) && /id="fp-w0" type="time" value="08:00"/.test(s) && /id="fp-b0" type="time" value="08:10"/.test(s), 'every time on it: in, out, the scheduled break, and when they went and were back');
const form = (o) => Object.entries(Object.assign({ name: 'Sam', in: '06:00', out: '', brk: '10:30', station: '', w0: '', b0: '', w1: '', b1: '' }, o)).forEach(([k, x]) => { mk('fp-' + k).value = x; });
form({ w0: '08:00', b0: '08:10' }); act('fp-more');
check(/id="fp-w1"/.test(mk('sheet-b').innerHTML) && /Went again/.test(mk('sheet-b').innerHTML), 'Another break gives it another pair of boxes');
form({ w0: '10:40', b0: '11:12', w1: '08:00', b1: '08:10', out: '14:00' }); act('fp-save');
check(who('Sam').breaks.map((b) => b.start + '-' + b.end).join() === '08:00-08:10,10:40-11:12' && who('Sam').out === '14:00', 'an actual break written in afterwards is kept, in the order they happened');
check(ui.isSheetOpen() && /<h2[^>]*>Crew</.test(sheet()) && rows(sheet())[0].times === '8:00–8:10a,10:40–11:12a', 'Save goes back to the board it was opened from');
const refuse = (o, want, msg) => { const was = JSON.stringify(people()); act('now-crew'); act('fp-edit', { id: 'p1' }); form(o); act('fp-save'); check(JSON.stringify(people()) === was && want.test(toast()) && /<h2[^>]*>Sam</.test(sheet()), msg); };
refuse({ w0: '10:40', b0: '10:20' }, /before they went/, 'back before they went: refused, and the sheet stays');
refuse({ b0: '10:20' }, /when they went/, 'back without when they went: the same');
refuse({ name: '' }, /Add a name/, 'no name: the same');
refuse({ name: 'riley' }, /on the board already/, 'someone else’s name: the same');
refuse({ w0: '08:00', w1: '10:40', b1: '11:12' }, /earlier break/, 'an earlier break with no end: the same');
form({ w0: '08:00', b0: '08:10', w1: '10:40', b1: '11:10', out: '14:00' }); ui.dismissSheet(); await wait(2);
check(ui.isSheetOpen() && /<h2[^>]*>Crew</.test(sheet()) && who('Sam').breaks[1].end === '11:10', 'closed by hand, it goes back to the board, and what was typed is kept');
act('fp-edit', { id: 'p1' }); form({ w0: '08:00', b0: '07:10' }); ui.dismissSheet(); await wait(2);
check(/<h2[^>]*>Crew</.test(sheet()) && who('Sam').breaks[0].end === '08:10' && /^Not saved\. They can’t be back/.test(toast()), '…unless it can’t be: then it says why, and nothing changed');
ui.dismissSheet(); await wait(2); check(!ui.isSheetOpen(), 'and closing the board goes back to Now');
await go('#lead/crew'); act('fp-edit', { id: 'p1' }); form({ name: 'Sam', station: 'Patio', w0: '', b0: '' }); act('fp-save');
check(!ui.isSheetOpen() && who('Sam').station === 'Patio' && !who('Sam').breaks.length, 'from Lead → Crew it closes on the screen; emptied boxes take a break off');
act('fp-edit', { id: 'p2' }); twice('fp-del', { id: 'p2' }); check(people().length === 1 && S.settings.floorNames.includes('Riley'), 'Remove (two taps) takes them off today; a name used before stays on offer');
await go('#now'); add('8', 'Smm'); act('fp-edit', { id: who('Smm').id }); form({ name: 'Sim', in: '08:00' }); act('fp-save');
check(!!who('Sim') && S.settings.floorNames[0] === 'Sim' && !S.settings.floorNames.includes('Smm'), 'a new name put right: the slip isn’t offered again');
act('fp-edit', { id: who('Sim').id }); twice('fp-del', { id: who('Sim').id }); check(!S.settings.floorNames.includes('Sim'), '…nor is one taken off the day it was first typed'); await shut();

console.log('\n10. The clock, and overnight');
board([{ name: 'Sam', in: '06:00', brk: '10:30' }]); at(10, 0); await go('#now'); act('now-crew');
mk('crew-list').innerHTML = ''; at(10, 20); minute.forEach((f) => f());
check(rows(mk('crew-list').innerHTML)[0].cls === 'soon', 'with the sheet open, the minute redraws the lines: soon at 10:20');
document.activeElement = { matches: () => true, dataset: {} }; mk('crew-list').innerHTML = 'typing'; at(11, 30); minute.forEach((f) => f());
check(mk('crew-list').innerHTML === 'typing', '…but not while someone’s typing'); document.activeElement = null;
type('name', 'Pat'); at(7, 0, 20); minute.forEach((f) => f());
check(!people().length && !S.floor.draft && S.floor.date === '2026-01-20' && /Tue, Jan 20/.test(sheet()) && !rows(sheet()).length && /id="crew-name"[^>]*value=""/.test(sheet()), 'left open overnight: it’s empty, and for today');
await shut(); at(8, 0); rollDay();

console.log('\n11. Copy status, and markup in a name');
board([{ name: 'Sam', in: '06:00', brk: '10:30', breaks: [{ start: '10:34', end: '11:05' }] }, { name: 'Riley', in: '07:00', station: 'Patio', breaks: [{ start: '11:00' }] }, { name: 'Lou' }]); at(11, 10); S.settings.name = '';
act('floor-copy'); await wait(2);
check(copied === 'Crew · 11:10a\n• 6:00a Sam: break 10:30a, took 10:34–11:05a\n• 7:00a Riley (Patio): on break since 11:00a\n• Lou', 'the board in plain words (' + copied.replace(/\n/g, ' / ') + ')');
const X = '<img src=x onerror=alert(1)>', Q = 'O"Neil ' + X;
board([{ id: 'x"' + X, name: Q, station: X, in: '06:00', brk: '10:30' }, { name: 'Lou' + X, in: '07:00', brk: '11:00', breaks: [{ start: '10:00' }] }]); S.settings.floorNames = ['Pat' + X]; S.floor.draft = { in: X, name: 'pat', brk: X };
const seen = []; await go('#now'); seen.push(view()); act('now-crew'); seen.push(sheet()); act('fp-edit', { id: 'x"' + X }); seen.push(sheet()); await shut(); await lead(); seen.push(view()); await go('#quick'); seen.push(view());
check(seen.every((h) => !h.includes('<img')) && seen.every((h) => h.includes('&lt;img')) && rows(seen[1]).length === 2 && /data-act="crew-pick" data-id="Pat&lt;img[^"]*">Pat&lt;img/.test(seen[1]), 'on Now, in the sheet, in a person’s sheet, in Lead → Crew and in the quick view, it shows as text');

console.log('\n12. Only on a lead’s own phone');
board([{ name: 'Sam', in: '06:00', brk: '10:30' }]); S.floor.draft = undefined; await go('#now');
const pv = await startPreview(); app.render(); act('now-crew'); await wait(2);
check(pv.ok && !/now-crew|Sam/.test(view()) && !ui.isSheetOpen(), 'See it as staff has no crew, and its button does nothing');
endPreview(); check(who('Sam').brk === '10:30', '…and the board is as it was');

check(!errors.length, 'no console errors' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
T.done();
