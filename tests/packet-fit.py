# The training packet in a real browser: do the made-up cards' pages fit their panels with the fonts the app
# ships, does the app name a panel that runs over, and does the packet print as the right number of Letter
# sheets with no margin of its own? Needs Chrome and Playwright for Python. Exits 2 (skipped) when they aren't
# there. Made-up data only: today's real cards are checked outside the repo (see tests/README.md).
import json, os, re, subprocess, sys, socket, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CHROME = next((c for c in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(c)), None)
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print('skipped: Playwright for Python is not installed'); sys.exit(2)
if not CHROME:
    print('skipped: no Chrome found'); sys.exit(2)

seed = json.loads(subprocess.run(['node', '-e', "import('./tests/lib/fixtures.mjs').then(m => console.log(JSON.stringify(m.fullPhone({ clash: false }))))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
long_seed = json.loads(json.dumps(seed))
for key in ('local', 'base'):  # panel 3 of the first card's front gets far too many bullets
    for c in long_seed['packet'][key]['cards']:
        if c['id'] == 'k-start':
            for b in c['sides']['front']:
                if b['id'] == 'a-greet':
                    b['items'] += [{'lead': 'Extra %d.' % i, 'text': 'A line that takes up room on the card.'} for i in range(30)]

wide_seed = json.loads(json.dumps(seed))
for key in ('local', 'base'):  # the second panel of the first card's front gets a long row of times
    for c in wide_seed['packet'][key]['cards']:
        if c['id'] == 'k-start':
            for b in c['sides']['front']:
                if b['id'] == 'a-times':
                    b['items'] += [{'time': '%d:%02da' % (7 + i, 15 * (i % 4)), 'text': 'Step number %d' % i} for i in range(8)]

s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); for (const k of Object.keys(seed)) tx.objectStore('kv').put(seed[k], k); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
def open_app(browser, data, errors, route, frames):
    ctx = browser.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block')
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text and 'favicon' not in m.location.get('url', '') else None)
    page.route('https://api.github.com/**', lambda r: r.abort())
    page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, data)
    page.goto(base + 'index.html#' + route)
    for _ in range(150):  # the app's rules don't allow scripts from strings, so ask from outside until it's ready
        if page.evaluate("document.querySelectorAll('.pk-frame').length === %d && !/Checking the fit/.test(document.querySelector('#view').textContent)" % frames): break
        page.wait_for_timeout(100)
    return ctx, page
def sheets(page, kind, cid, blank):
    page.evaluate("import('./js/views/pack.js').then(c => { document.querySelector('#print-root').innerHTML = c.printHTML({ kind: '%s', id: '%s', blank: %s }); document.body.classList.add('printing'); })" % (kind, cid, 'true' if blank else 'false'))
    page.wait_for_timeout(300)
    pdf = page.pdf(prefer_css_page_size=True, print_background=True)
    n = len(re.findall(rb'/Type\s*/Page(?![s\w])', pdf)); media = re.search(rb'/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)', pdf)
    return n, media
try:
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); break
        except OSError: time.sleep(0.1)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        errors = []
        print('\n1. The made-up cards fit')
        ctx, page = open_app(b, seed, errors, 'book/packet/k-when/pages', 2)
        txt = page.inner_text('#view')
        check(txt.count('Fits on Letter') == 2 and 'Too long' not in txt, 'both sides of the second card say they fit')
        check(page.locator('.pk-frame.over').count() == 0 and page.locator('.banner.warn').count() == 0, 'no warning shown')
        box = page.evaluate("(() => { const f = document.querySelector('.pk-frame'), g = f.querySelector('.pk-page').getBoundingClientRect(), r = f.getBoundingClientRect(); return [Math.round(g.width), Math.round(r.width), Math.round(g.height), Math.round(r.height)]; })()")
        check(abs(box[0] - box[1]) <= 2 and abs(box[2] - box[3]) <= 3, 'each page is shrunk to the width of the phone, whole (%s)' % box)
        fonts = page.evaluate("[...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/\"/g, '') + ' ' + f.weight)")
        check(all(f in fonts for f in ['Atkinson Hyperlegible 400', 'Atkinson Hyperlegible 700', 'IBM Plex Mono 600', 'Sofia Sans Extra Condensed 800']), 'measured with the fonts that ship with the app')
        grid = page.evaluate("(() => { const g = getComputedStyle(document.querySelector('.pk-page .pk-grid')); const ps = [...document.querySelectorAll('.pk-page')[0].querySelectorAll('.pk-p')].map((e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top)]; }); return [g.gridAutoFlow, ps]; })()")
        pos = grid[1]
        check(grid[0].startswith('column') and pos[0][0] == pos[1][0] and pos[0][1] < pos[1][1] and pos[2][0] == pos[3][0] and pos[2][1] < pos[3][1] and pos[0][0] < pos[2][0] and abs(pos[0][1] - pos[2][1]) <= 1, 'panels 1 and 2 stack down the left, 3 and 4 down the right (%s)' % pos)
        n, media = sheets(page, 'pcard', 'k-when', False)
        check(n == 2, 'a two-sided card prints as 2 sheets (got %d)' % n)
        check(bool(media) and abs(float(media.group(1)) - 612) < 1 and abs(float(media.group(2)) - 792) < 1, 'on Letter paper')
        n, media = sheets(page, 'packet', '', False)
        check(n == 5, 'the packet prints as 5 sheets: one for the first card, two for the second, then the allergen card’s front and back (got %d)' % n)
        n, media = sheets(page, 'packet', '', True)
        check(n == 6, 'with a blank back after a one-sided card: 6 sheets (got %d)' % n)
        rule = page.evaluate("(() => { for (const sh of document.styleSheets) for (const r of sh.cssRules) if (r.constructor.name === 'CSSPageRule' && r.selectorText === 'pk') return [r.style.margin, r.style.size]; return null; })()")
        check(rule is not None and rule[0] in ('0px', '0') and 'letter' in rule[1], 'with no margin added by the print rule (%s)' % rule)
        top = page.evaluate("(() => { const pg = document.querySelector('#print-root .pk-page'); const cs = getComputedStyle(pg); return [cs.width, cs.height]; })()")
        check(top == ['816px', '1056px'], 'each page is laid out at full Letter size (%s)' % top)
        folds = page.evaluate("[...document.querySelectorAll('#print-root .pk-fold')].filter((e) => getComputedStyle(e).display !== 'none').length")
        check(folds == 0, 'no fold lines on the paper')
        # The map is drawn inside its panel on both screen and paper: nothing sticks out of it.
        out = page.evaluate("(() => { const bad = []; document.querySelectorAll('#print-root .pk-p').forEach((p) => { const r = p.getBoundingClientRect(); p.querySelectorAll('svg.map, .pk-bk').forEach((e) => { const q = e.getBoundingClientRect(); if (q.right > r.right + 1 || q.bottom > r.bottom + 1) bad.push(e.className.baseVal || e.className); }); }); return bad; })()")
        check(out == [], 'every block and map sits inside its panel (%s)' % out)
        ctx.close()

        print('\n2. A card with too much in a panel says so')
        ctx, page = open_app(b, long_seed, errors, 'book/packet/k-start/pages', 1)
        txt = page.inner_text('#view')
        check('Too long for the sheet' in txt and page.locator('.pk-frame.over').count() == 1, 'the page that overflows is marked')
        warn = page.inner_text('.banner.warn') if page.locator('.banner.warn').count() == 1 else ''
        check('Front, panel 3' in warn and 'past the bottom' in warn, 'a warning names the side and the panel, and says how far')
        page.goto(base + 'index.html#book/packet/k-start'); page.wait_for_selector('.pk-pn')
        page.wait_for_selector('.banner.warn')
        check(page.locator('.banner.warn').count() == 1, 'the card’s screen shows it too')
        page.goto(base + 'index.html#book/packet'); page.wait_for_selector('.pk-state')
        for _ in range(50):
            if page.locator('.pk-state.over').count(): break
            page.wait_for_timeout(100)
        check(page.locator('.pk-state.over').count() == 1, 'and the packet list marks that card, only')
        page.click('button[data-act="print"][data-kind="packet"]'); page.wait_for_selector('#sheet-root .sheet')
        check('Won’t fit' in page.inner_text('#sheet-root') and 'Front, panel 3' in page.inner_text('#sheet-root'), 'the print sheet warns before printing')
        ctx.close()
        print('\n2b. A long row of times wraps; it doesn’t run off the side of its panel')
        ctx, page = open_app(b, wide_seed, errors, 'book/packet/k-start/pages', 1)
        sides = page.evaluate("[...document.querySelectorAll('.pk-p')].map((p) => [p.scrollWidth - p.clientWidth, p.scrollHeight - p.clientHeight])")
        check(all(w <= 0 for w, h in sides) and page.locator('.pk-frame.over').count() == 0, 'every panel is as wide as it should be, and the page still fits (%s)' % sides)
        rows = page.evaluate("(() => { const t = document.querySelector('.pk-times'); const r = document.createRange(); r.selectNodeContents(t); return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size; })()")
        check(rows >= 2, 'the row took more than one line (%d)' % rows)
        ctx.close()
        print('\n3. The editors lay out in a real browser')
        ctx, page = open_app(b, seed, errors, 'book/packet/k-when', 0)
        page.wait_for_selector('.pk-pn')
        page.goto(base + 'index.html#more'); page.click('[data-act="setup-on"]'); page.goto(base + 'index.html#book/packet/k-when')  # the editors are setup mode's
        page.wait_for_selector('[data-act="pk-block"]')
        page.locator('[data-act="pk-block"]').first.click(); page.wait_for_selector('#sheet-root .checkline')
        rows = page.evaluate("[...document.querySelectorAll('#sheet-root .checkline')].map((l) => { const i = l.querySelector('input').getBoundingClientRect(), t = l.querySelector('span').getBoundingClientRect(); return [Math.round((i.top + i.bottom) / 2 - (t.top + t.bottom) / 2), Math.round(i.width), Math.round(i.height), Math.round(t.left - i.right)]; })")
        check(len(rows) >= 3, 'a block’s editor has its tick boxes (%d)' % len(rows))
        check(all(abs(r[0]) <= 8 and r[1] == 20 and r[2] == 20 and 0 <= r[3] <= 14 for r in rows), 'each tick box is 20px and sits beside its words, not above them (%s)' % rows)
        ctx.close()
        check(not errors, 'no errors in the browser' + (': ' + ' | '.join(errors[:3]) if errors else ''))
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
