# Now on a lead's phone, in a real browser at a phone's width (384px), light and dark, at 2:10 in the afternoon. From the
# top: Note and Order, Crew (its sheet is crew-phone.py's), the one block that's on, any-time checks, the line for what's left from earlier, an earlier
# shift's notes. Checks that nothing scrolls sideways and the first check is on the screen without scrolling; that a
# tick changes its row and the counts in place and moves nothing; that the line for earlier opens, counts down and
# folds; that Order lands in Count's search box with room to see what it finds; that a tap straight after typing is
# never lost, there or in the count boxes or How-to's search; that Note opens and its line keeps up; and that the next
# block takes over by the clock. Taps are finger taps. Needs Chrome and Playwright for Python; exits 2 (skipped) when they
# aren't there. Made-up data only. Set SHEET_SHOTS=<folder> to keep pictures.
import datetime, json, os, subprocess, sys, socket, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CHROME = next((c for c in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(c)), None)
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print('skipped: Playwright for Python is not installed'); sys.exit(2)
if not CHROME:
    print('skipped: no Chrome found'); sys.exit(2)

seed = json.loads(subprocess.run(['node', '-e', "import('./tests/lib/fixtures.mjs').then(m => console.log(JSON.stringify(m.fullPhone({ clash: false }))))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
# A lead's checklist that covers the whole day, with a long check, a how-to, an unknown amount and one with no block.
book = seed['book']['local']; card = book['cards'][0]['id']
book['lists'].append({'id': 'lead-day', 'name': 'Lead, the whole day', 'short': 'Lead day', 'role': 'lead', 'byBlock': True})
DAY = [('o1', 'open', 'Read the notes from last night'), ('o2', 'open', 'Walk every room'), ('o3', 'open', 'Coffee checked'),
       ('l1', 'lunch', 'Doors open on time'), ('l2', 'lunch', 'Eat before the rush'),
       ('p1', 'pm', 'Set up the evening: station cards, who has which tables, anything borrowed from another room, and what ran out'), ('p2', 'pm', 'Count the clean linen, [N] stacks'), ('p3', 'pm', 'Breaks done'),
       ('d1', 'dinner', 'Every table greeted'), ('x1', None, 'Hallway kept clear')]
for i, block, text in DAY: book['tasks'].append(dict({'id': i, 'list': 'lead-day', 'text': text}, **({'block': block} if block else {}), **({'card': card} if i in ('p1', 'o2') else {})))
seed['settings']['role'] = ''
seed['day']['ticks'] = ['o1']
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
today = datetime.datetime.now().replace(second=0, microsecond=0)
at = lambda h, m: today.replace(hour=h, minute=m)
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); for (const [k, v] of Object.entries(seed)) tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
PAGE = """() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth, wide: [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5 && getComputedStyle(e).position !== 'fixed').length })"""
# Where each row is and what it says, to see that a tick moved nothing.
ROWS = """() => [...document.querySelectorAll('#view .task')].filter((e) => e.offsetParent).map((e) => ({ id: e.dataset.tid, top: Math.round(e.getBoundingClientRect().top + scrollY), h: Math.round(e.getBoundingClientRect().height), done: e.classList.contains('done'), on: e.querySelector('[data-act=tick]').getAttribute('aria-pressed') }))"""
TOPS = """(sels) => sels.map((s) => { const e = document.querySelector('#view ' + s); return e ? Math.round(e.getBoundingClientRect().top) : null; })"""
shots = os.environ.get('SHEET_SHOTS')
if shots: os.makedirs(shots, exist_ok=True)
try:
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); break
        except OSError: time.sleep(0.1)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        errors = []
        for scheme in ['light', 'dark']:
            print('\n== %s' % scheme)
            ctx = b.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block', color_scheme=scheme, has_touch=True)
            page = ctx.new_page(); page.clock.set_fixed_time(at(14, 10))
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text else None)
            page.route('https://api.github.com/**', lambda r: r.abort())
            page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, seed)
            page.goto(base + 'index.html#now'); page.wait_for_selector('#now-list'); page.wait_for_timeout(200)
            text = lambda sel: page.inner_text('#view ' + sel).strip()
            tap = lambda sel: (page.tap('#view ' + sel), page.wait_for_timeout(120))
            tab = lambda id: (page.tap('#nav-in [data-id="%s"]' % id), page.wait_for_timeout(200))
            rows = lambda: page.evaluate(ROWS)
            def fits(what):
                g = page.evaluate(PAGE); check(g['doc'] <= g['win'] and g['wide'] == 0, '%s: nothing scrolls sideways (page %d of %d, %d wide)' % (what, g['doc'], g['win'], g['wide']))
            def shot(name):
                if shots: page.screenshot(path=os.path.join(shots, '%s-%s.png' % (name, scheme)), full_page=True)

            print('\n1. From the top')
            shot('now')
            fits('Now')
            tops = page.evaluate(TOPS, ['.now-acts', '.now-blk', '.now-any', '[data-act="now-fold"]', '.nc-held'])
            check(None not in tops and tops == sorted(tops), 'Note, Order and Crew, the block, any-time checks, what’s left, earlier notes, in that order (%s)' % tops)
            acts = page.evaluate("[...document.querySelectorAll('.now-act')].map((e) => { const r = e.getBoundingClientRect(); return [e.dataset.act, Math.round(r.top), Math.round(r.height), Math.round(r.width)]; })")
            check([a[0] for a in acts] == ['notes', 'now-order', 'now-crew'] and acts[0][1] == acts[1][1] < acts[2][1] and all(a[2] >= 56 and a[3] >= 150 for a in acts), 'Note and Order sit side by side, Crew under them, each a big target (%s)' % acts)
            check(text('.now-blk h2').lower() == 'afternoon' and [r['id'] for r in rows()] == ['p1', 'p2', 'p3', 'x1'], 'one block, with the lead’s own checks and the any-time one, and no other row')
            seen = page.inner_text('#view').lower()
            check(not any(w in seen for w in ['dinner', 'lunch', 'doors open', 'every table greeted', 'restock napkins']), 'no later block, no server’s list, and what’s left stays folded')
            first = page.evaluate("document.querySelector('#now-list .task').getBoundingClientRect().bottom")
            check(first < 860 - 70, 'the first check is on the screen without scrolling (%d px down)' % first)
            check(all(r['h'] >= 44 for r in rows()), 'every row is at least 44 tall')

            print('\n2. A tick changes its row and the count, and moves nothing')
            check(text('#now-cnt') == '0 of 3 done', 'the count starts at %s' % text('#now-cnt'))
            was = rows(); tap('[data-tid="p2"] [data-act="tick"]'); now = rows()
            check([r['top'] for r in was] == [r['top'] for r in now], 'nothing moved')
            check([r['id'] for r in now if r['done'] and r['on'] == 'true'] == ['p2'] and text('#now-cnt') == '1 of 3 done', 'that row is ticked, and %s' % text('#now-cnt'))
            tap('[data-tid="p1"] [data-act="tick"]'); tap('[data-tid="p3"] [data-act="tick"]')
            check(text('#now-cnt') == 'All done', 'the last one says All done')
            tap('[data-tid="p3"] [data-act="tick"]')
            check(text('#now-cnt') == '2 of 3 done', 'a second tap takes one back')

            print('\n3. What’s left from earlier')
            line = '[data-act="now-fold"][data-id="left"]'
            check(text('#now-left-n') == '4 left from earlier' and not page.is_visible('#now-left'), 'one folded line: %s' % text('#now-left-n'))
            tap(line)
            check(page.is_visible('#now-left') and [r['id'] for r in rows()][-4:] == ['o2', 'o3', 'l1', 'l2'] and page.get_attribute('#view ' + line, 'aria-expanded') == 'true', 'a tap opens it to the four that aren’t ticked, by block')
            fits('Now, with the line open'); shot('now-left-open')
            was = rows(); tap('[data-tid="o3"] [data-act="tick"]'); now = rows()
            check([(r['id'], r['top']) for r in was] == [(r['id'], r['top']) for r in now] and text('#now-left-n') == '3 left from earlier', 'one ticked there stays where it is, and the line says %s' % text('#now-left-n'))
            tab('book'); tab('now')
            check(page.query_selector('#view [data-tid="o3"]') is None and text('#now-left-n') == '3 left from earlier', 'away and back: it’s gone from the line')
            if page.is_visible('#now-left'): tap(line)
            check(not page.is_visible('#now-left'), 'a tap folds it')

            print('\n4. Order')
            check(text('[data-act="now-order"] .na-l') == '1 on the list', 'the button says %s' % text('[data-act="now-order"] .na-l'))
            tap('[data-act="now-order"]'); page.wait_for_selector('#po-list'); page.wait_for_timeout(400)
            check(page.evaluate("location.hash === '#count' && document.activeElement.id !== 'ord-q' && scrollY === 0"), 'it opens the pad at the top, with no keyboard up')
            check(page.is_visible('.po-bar') and text('.po-sum b') == '1 on this order', 'what’s already on the list is in the bar')
            fits('Order, the pad'); shot('order-pad')
            box = lambda sel: page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), h: Math.round(r.height) }; }", sel)
            bar, nav = box('.po-bar'), box('.nav')
            check(bar['bottom'] <= nav['top'] + 1 and bar['top'] > 500, 'the bar sits just above the bottom tabs (bar %s, tabs from %d)' % (bar, nav['top']))
            page.tap('#ord-q'); page.keyboard.type('soap'); page.wait_for_timeout(300)
            add = '#po-list [data-act="ord-usual"][data-line="ln-soap"]'
            was = box(add)
            check(page.locator('#po-list .po-row').count() == 1 and was['bottom'] < 480 and was['h'] >= 44, 'four letters find the item, its + above where a keyboard sits and big enough to tap (%s)' % was)
            page.tap(add); page.wait_for_timeout(200)
            check(page.evaluate("document.activeElement.dataset.act") == 'ord-inc' and page.input_value('#po-list [data-oline="ln-soap"]') == '1', 'one tap adds it: a stepper in its place, focus on its +')
            check(text('.po-sum b') == '2 on this order', 'the bar counts it at once')
            page.tap('#ord-qx'); page.wait_for_timeout(200)
            check(page.input_value('#ord-q') == '' and page.locator('#po-list .po-row').count() > 3, 'the cross clears the search and the pad is back')
            page.evaluate("window.scrollTo(0, document.body.scrollHeight)"); page.wait_for_timeout(300)
            last = page.evaluate("Math.round([...document.querySelectorAll('#po-list .po-row')].pop().getBoundingClientRect().bottom)")
            check(last <= box('.po-bar')['top'] + 1, 'scrolled to the end, the last line is clear of the bar (%d)' % last)
            page.evaluate("window.scrollTo(0, 0)")
            tap('.po-bar [data-act="order-place"]')
            armed = box('.po-bar [data-act="order-place"]')
            check(text('.po-bar [data-act="order-place"]') == 'Tap again: ordered' and armed['bottom'] <= nav['top'] and page.evaluate("document.documentElement.scrollWidth <= innerWidth"), 'the first tap asks again, still on screen')
            tab('now')
            check(text('[data-act="now-order"] .na-l') == '2 on the list', 'back on Now, the button says %s' % text('[data-act="now-order"] .na-l'))
            check(page.query_selector('.po-bar') is None, 'the bar stays on Order')

            print('\n5. A tap straight after typing is never lost')
            tab('count'); tap('[data-act="go-csub"][data-id="stock"]'); page.wait_for_selector('#inv-q')
            page.fill('#inv-q', ''); page.wait_for_timeout(100)
            # Typing a count adds a Clear line to its card, which pushes everything below it down.
            page.tap('#q-p-decaf'); page.fill('#q-p-decaf', '4'); page.tap('#L-ln-decaf [data-act="inv-flag"]'); page.wait_for_timeout(200)
            check(page.get_attribute('#L-ln-decaf [data-act="inv-flag"]', 'aria-pressed') == 'true', 'a count typed, then Order on the same row: it’s marked')
            below = page.evaluate("(() => { const all = [...document.querySelectorAll('#inv-list .line')].filter((e) => e.offsetParent), i = all.findIndex((e) => e.id === 'L-ln-tea'), n = all.slice(i + 1).find((e) => e.querySelector('.step[data-d=\"1\"]')); return n && n.id; })()")
            boxes = "(id) => [...document.querySelectorAll('#' + id + ' input')].map((x) => x.value).join()"
            was = page.evaluate(boxes, below); page.tap('#q-p-tea'); page.fill('#q-p-tea', '6'); page.tap('#' + below + ' .step[data-d="1"]'); page.wait_for_timeout(200); now = page.evaluate(boxes, below)
            check(was != now and page.input_value('#q-p-tea') == '6', 'a count typed, then + on the row below: both counts are in (%s → %s)' % (was, now))
            page.tap('#ql-p-cups'); page.fill('#ql-p-cups', '45'); page.tap('#qc-p-cups'); page.wait_for_timeout(200)
            check(page.evaluate("document.activeElement.id") == 'qc-p-cups' and page.input_value('#qc-p-cups') == '2' and page.input_value('#ql-p-cups') == '5', '45 loose typed (20 a case), then the cases box: it already says 2, with 5 loose')
            page.evaluate("location.hash = '#book/howto'"); page.wait_for_selector('#card-q'); page.fill('#card-q', book['cards'][0]['title'][:5]); page.tap('#view [data-act="open-card"]'); page.wait_for_timeout(300)
            check(page.query_selector('#sheet-title') is not None, 'How-to: a search, then a card: it opens')
            page.keyboard.press('Escape'); page.wait_for_timeout(300); tab('now')

            print('\n6. Note')
            check(text('[data-act="notes"] .na-l') == 'Jot it down' and 'AM' in text('.nc-held'), 'nothing yet this shift, and this morning’s notes wait in their own line (%s)' % text('.nc-held'))
            tap('[data-act="notes"]'); page.wait_for_selector('#note-text'); page.fill('#note-text', 'Ran out of oat milk'); page.tap('[data-act="note-add"]'); page.wait_for_timeout(200)
            check(page.inner_text('#notes-list').count('Ran out of oat milk') == 1, 'a note goes in with one tap')
            check(page.is_visible('[data-act="notes-seg"][data-id="report"]'), 'the report is one tap inside Note'); shot('note')
            page.keyboard.press('Escape'); page.wait_for_selector('#note-text', state='detached'); page.wait_for_timeout(300)
            check(text('[data-act="notes"] .na-l') == '1 note · not sent', 'after closing it, the button says %s' % text('[data-act="notes"] .na-l'))

            print('\n7. The next block takes over by the clock')
            page.clock.set_fixed_time(at(16, 31)); page.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); page.wait_for_timeout(300)
            check(text('.now-blk h2').lower() == 'dinner' and text('#now-cnt') == '0 of 1 done', 'at 4:31 it’s Dinner')
            check(text('#now-left-n') == '4 left from earlier', 'the one not done this afternoon joins the line (%s)' % text('#now-left-n'))
            shot('now-dinner'); fits('Now, the next block')
            ctx.close()
        check(not errors, 'no errors on the page' + ((': ' + ' | '.join(errors[:3])) if errors else ''))
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
