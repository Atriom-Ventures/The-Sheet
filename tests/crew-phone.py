# The Crew board in a real browser at a phone's width (384px), light and dark, with finger taps and real typing: Now's
# Crew button opens it over Now with the cursor in the first box; In, Name and Break fill in a run (Enter is the
# keyboard's Next), a name used before is one tap, and the boxes stay where they are as the board fills up; a tap right
# after typing always lands (a name, Add, Start on another line); Start and Back; a scheduled break typed on a line, then
# Enter on to the next; a person's sheet that goes back to the board at the same place, by Save, its close button and
# Android's Back; a break typed and left with Back is kept; the board is there after a reload; and nothing scrolls
# sideways from 320 to 412 wide, with every target at least 44 tall. Needs Chrome and Playwright for Python; exits 2
# (skipped) when they aren't there. Made-up names only. Set SHEET_SHOTS=<folder> to keep pictures.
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
seed['floor']['people'] = []
seed['settings']['floorNames'] = ['Sam', 'Riley', 'Jordan', 'Alexandra', 'Kim', 'Lee', 'Noor', 'Pat', 'Drew', 'Chris']
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
today = datetime.datetime.now().replace(second=0, microsecond=0)
at = lambda h, m=0: today.replace(hour=h, minute=m)
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); for (const [k, v] of Object.entries(seed)) tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
# What's wider than the screen, on the page or in the sheet.
WIDE = """() => ({ doc: document.documentElement.scrollWidth - innerWidth, sheet: (() => { const b = document.querySelector('#sheet-b'); return b ? b.scrollWidth - b.clientWidth : 0; })(), out: [...document.querySelectorAll('#view *, #sheet-root .sheet *')].filter((e) => e.offsetParent && !e.classList.contains('sr') && e.getBoundingClientRect().right > innerWidth + 0.5).map((e) => e.className).slice(0, 3) })"""
ROWS = """() => [...document.querySelectorAll('#crew-list .fp')].map((e) => { const q = (s) => e.querySelector(s), b = q('[data-act^="brk-"]'); return { name: q('.fp-n').firstChild.textContent.trim(), at: q('.fp-in').textContent, plan: q('.fp-brk').value, btn: b ? b.textContent : '', times: [...e.querySelectorAll('.fp-span')].map((x) => x.textContent).join(), cls: e.className.replace(/^fp ?/, '') }; })"""
# The smallest height of anything to tap or type in on the board, and whether any two of a line's controls overlap.
TARGETS = """() => { const all = [...document.querySelectorAll('#crew-board button, #crew-board input')].filter((e) => e.offsetParent && !e.classList.contains('chip')); const over = [...document.querySelectorAll('#crew-list .fp')].filter((li) => { const r = [...li.querySelectorAll('button, input, .fp-t')].map((e) => e.getBoundingClientRect()); return r.some((a, i) => r.some((b, j) => i < j && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)); }).length; return { min: Math.round(Math.min(...all.map((e) => e.getBoundingClientRect().height))), over }; }"""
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
            page = ctx.new_page(); page.clock.set_fixed_time(at(8))
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text else None)
            page.route('https://api.github.com/**', lambda r: r.abort())
            page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, seed)
            page.goto(base + 'index.html#now'); page.wait_for_selector('[data-act="now-crew"]'); page.wait_for_timeout(200)
            focus = lambda: page.evaluate("(() => { const a = document.activeElement; return a.id || a.dataset.cb && 'cb:' + a.closest('.fp').querySelector('.fp-n').firstChild.textContent.trim() || a.dataset.act || a.tagName; })()")
            rows = lambda: page.evaluate(ROWS)
            row = lambda name: next(r for r in rows() if r['name'] == name)
            box = lambda sel: page.evaluate("(s) => { const r = document.querySelector(s).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)]; }", sel)
            title = lambda: page.inner_text('#sheet-title').lower() if page.query_selector('#sheet-title') else ''
            line = lambda: page.inner_text('[data-act="now-crew"] .na-l').strip()
            typ = lambda t: page.keyboard.type(t)
            enter = lambda: (page.keyboard.press('Enter'), page.wait_for_timeout(60))
            clock = lambda h, m=0: (page.clock.set_fixed_time(at(h, m)), page.evaluate("document.dispatchEvent(new Event('visibilitychange'))"), page.wait_for_timeout(120))
            cell = lambda name: '#crew-list .fp-brk[aria-label^="%s’s"]' % name
            def fits(what):
                g = page.evaluate(WIDE); check(g['doc'] <= 0 and g['sheet'] <= 0 and not g['out'], '%s: nothing scrolls sideways (%s)' % (what, g))
            def shot(name):
                if shots: page.screenshot(path=os.path.join(shots, 'crew-%s-%s.png' % (name, scheme)))

            print('\n1. From Now, with nobody on')
            check(line() == 'Add who’s on', 'the button says %s' % line())
            page.tap('[data-act="now-crew"]'); page.wait_for_timeout(350)
            check(title() == 'crew' and focus() == 'crew-in', 'one tap: the crew, over Now, with the cursor in the first box')
            top = box('#crew-in'); sheet = box('#sheet-root .sheet')
            check(top[0] + top[3] < 330 and sheet[3] > 800, 'the boxes sit above where a keyboard comes up, in a sheet that’s already full height (%s, %s)' % (top, sheet)); shot('empty'); fits('the empty board')

            print('\n2. In, Name, Break, one after the other')
            typ('6'); enter(); check(focus() == 'crew-name' and page.input_value('#crew-in') == '6:00a', 'Next goes on to the name, and 6 reads 6:00a')
            typ('sam'); page.wait_for_timeout(50); check(page.locator('#crew-names .chip').count() == 0 and not page.is_visible('#crew-names'), 'a name typed whole needs no more offers')
            enter(); check(focus() == 'crew-brk', 'on to the break'); typ('1030'); enter()
            check([(r['at'], r['name'], r['plan']) for r in rows()] == [('6:00a', 'Sam', '10:30a')] and focus() == 'crew-in' and page.input_value('#crew-in') == '', 'Done puts Sam on the board, and the cursor is back at the start')
            check(box('#crew-in') == top, 'the boxes haven’t moved')

            print('\n3. A tap right after typing')
            typ('6'); page.tap('#crew-names [data-id="Riley"]'); page.wait_for_timeout(60)
            check(page.input_value('#crew-name') == 'Riley' and page.input_value('#crew-in') == '6:00a' and focus() == 'crew-brk', 'a time typed, then a name tapped: both are in, and the break is next')
            typ('10'); page.tap('[data-act="crew-add"]'); page.wait_for_timeout(60)
            check((row('Riley')['at'], row('Riley')['plan']) == ('6:00a', '10:00a') and focus() == 'crew-in', 'a break typed, then Add: Riley is on')
            for i, n, k in [('7', 'Jordan', ''), ('8', 'Alexandra', '12'), ('1', 'Kim', '4'), ('2', 'Lee', '530'), ('2', 'Noor', '6'), ('2', 'Pat', '615'), ('3', 'Drew', '7')]:
                typ(i); page.tap('#crew-names [data-id="%s"]' % n); page.wait_for_timeout(40); typ(k); enter()
            typ('9'); enter(); typ('Bernadette Ann'); enter(); typ('1'); enter()
            check(' '.join(r['at'] for r in rows()) == '6:00a 6:00a 7:00a 8:00a 9:00a 1:00p 2:00p 2:00p 2:00p 3:00p' and row('Bernadette Ann')['plan'] == '1:00p', 'ten people on, in the order they come in (%s)' % ', '.join(r['name'] for r in rows()))
            check(box('#crew-in') == top, 'and the boxes still haven’t moved'); shot('adding')
            for w in [320, 360, 412, 384]:
                page.set_viewport_size({'width': w, 'height': 860}); page.wait_for_timeout(80); g = page.evaluate(TARGETS)
                fits('%d wide, ten on' % w); check(g['min'] >= 44 and g['over'] == 0, '%d wide: every box and button is at least 44 tall, and none overlap (%s)' % (w, g))
            page.tap('.sheet-h [data-act="sheet-close"]'); page.wait_for_timeout(300)
            check(title() == '' and line() == '10 on · next break Riley 10:00a', 'closed, Now says %s' % line()); fits('Now'); shot('now')

            print('\n4. The actual break')
            clock(10, 2); page.tap('[data-act="now-crew"]'); page.wait_for_timeout(350)
            check(focus() not in ('crew-in', 'crew-name') and not page.query_selector('#crew-in'), 'with people on, it opens on the board, with no keyboard')
            check(row('Riley')['cls'] == 'soon' and row('Riley')['btn'] == 'Start' and row('Kim')['btn'] == '', 'Riley’s is due; nobody starts one before they’re in')
            page.tap('[aria-label="Start Riley’s break"]'); page.wait_for_timeout(100)
            check(row('Riley')['btn'] == 'Back' and row('Riley')['cls'] == 'on' and focus() == 'brk-end', 'Start: on break, with Back in its place')
            clock(10, 14); check('12 min' in page.inner_text('#crew-list .fp.on .fp-t'), 'the minutes go up while it’s open (%s)' % page.inner_text('#crew-list .fp.on .fp-t')); shot('on-break')
            g = page.evaluate(TARGETS); check(g['over'] == 0, 'a line’s second row stays clear of its button (%s)' % g)
            clock(10, 33); page.tap('[aria-label^="Back: Riley"]'); page.wait_for_timeout(100)
            check(row('Riley')['times'] == '10:02–10:33a' and row('Riley')['btn'] == '' and '31 min' in page.inner_text('#crew-list'), 'Back: 10:02–10:33a, 31 min')

            print('\n5. A scheduled break typed on a line')
            page.tap(cell('Jordan')); page.wait_for_timeout(60); typ('11'); page.tap('[aria-label="Start Sam’s break"]'); page.wait_for_timeout(400)
            check(row('Jordan')['plan'] == '11:00a' and row('Sam')['btn'] == 'Back', 'typed for Jordan, then Start on Sam’s line: both are in')
            page.tap(cell('Jordan')); page.wait_for_timeout(80)
            typ('1115'); enter(); page.wait_for_timeout(80)
            check(row('Jordan')['plan'] == '11:15a' and focus() == 'cb:Alexandra', 'typing over one replaces it, and Next goes down to the next person')
            typ('1145'); enter(); page.wait_for_timeout(350); check(row('Alexandra')['plan'] == '11:45a', '…so a whole column goes in one run'); shot('board')

            print('\n6. A person’s sheet, and the way back')
            page.evaluate("document.querySelector('#sheet-b').scrollTop = 140"); page.wait_for_timeout(50); was = page.evaluate("document.querySelector('#sheet-b').scrollTop")
            page.tap('#crew-list .fp:last-child .fp-who'); page.wait_for_timeout(300)
            check(title() == 'drew' and page.input_value('#fp-brk') == '19:00' and page.is_visible('#fp-w0'), 'a tap on a name: every time on it, the actual ones too'); shot('person'); fits('a person’s sheet')
            page.fill('#fp-out', '20:00'); page.tap('[data-act="fp-save"]'); page.wait_for_timeout(300)
            check(title() == 'crew' and abs(page.evaluate("document.querySelector('#sheet-b').scrollTop") - was) <= 1, 'Save goes back to the board, where it was (%d)' % was)
            page.tap('#crew-list .fp:first-child .fp-who'); page.wait_for_timeout(300); page.fill('#fp-w0', '10:33'); page.fill('#fp-b0', '10:50'); page.go_back(); page.wait_for_timeout(350)
            check(title() == 'crew' and row('Sam')['times'] == '10:33–10:50a', 'Android’s Back goes back to the board, and keeps what was typed')
            page.tap(cell('Kim')); page.wait_for_timeout(60); typ('430'); page.go_back(); page.wait_for_timeout(350)
            check(title() == '' and page.url.endswith('#now'), 'Back again closes the board, on Now')
            page.reload(); page.wait_for_selector('[data-act="now-crew"]'); page.wait_for_timeout(300)
            check(line().startswith('10 on · next break Jordan 11:15a'), 'after a reload: %s' % line())
            page.tap('[data-act="now-crew"]'); page.wait_for_timeout(300)
            check(row('Kim')['plan'] == '4:30p' and row('Sam')['times'] == '10:33–10:50a', 'everything is still there, the break left with Back included')

            print('\n7. The same board in Lead → Crew')
            page.keyboard.press('Escape'); page.wait_for_timeout(300); page.tap('#nav-in [data-id="lead"]'); page.wait_for_timeout(150); page.tap('[data-act="go-lsub"][data-id="crew"]'); page.wait_for_timeout(200)
            check(len(rows()) == 10 and page.is_visible('[data-act="floor-copy"]'), 'ten people, with Copy status'); fits('Lead → Crew'); shot('lead')
            page.tap('[data-act="fp-new"]'); page.wait_for_timeout(80); check(focus() == 'crew-in', 'Add person opens the boxes here too')
            typ('4'); enter(); typ('Mo'); page.tap('#nav-in [data-id="now"]'); page.wait_for_timeout(300)
            check(line().startswith('11 on'), 'a name typed and not added goes on when the screen is left (%s)' % line())
            ctx.close()
        check(not errors, 'no errors on the page' + ((': ' + ' | '.join(errors[:3])) if errors else ''))
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
