# Book, Lead and More in a real browser, at a phone's width (384px), light and dark. Book's four sections sit on
# one row (five in setup mode, with Sidework); Lead's five wrap onto two; nothing on any of these screens scrolls sideways and no section label is
# cut off; the Printed copies in More fit. Needs Chrome and Playwright for Python; exits 2 (skipped) when they
# aren't there. Made-up data only. Set SHEET_SHOTS=<folder> to keep a picture of each screen.
import json, os, subprocess, sys, socket, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CHROME = next((c for c in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(c)), None)
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print('skipped: Playwright for Python is not installed'); sys.exit(2)
if not CHROME:
    print('skipped: no Chrome found'); sys.exit(2)

seed = json.loads(subprocess.run(['node', '-e', "import('./tests/lib/fixtures.mjs').then(m => console.log(JSON.stringify(m.fullPhone({ clash: false }))))"], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
# Enough follow-ups and out-of-date copies that the longest label, "Follow-ups (14)", has to fit.
st = seed['state']['local']
for i in range(10):
    st['follow'].append({'id': 'fx%d' % i, 'text': 'Made-up ask %d' % i, 'to': 'Chef', 'created': '2026-01-10', 'status': 'open', 'kind': 'ask', 'updated': '2026-01-10'})
st['printed'] += [{'id': 'px1', 'what': 'cards', 'label': 'All cards', 'where': 'Wall by the walk-in cooler, second shelf', 'date': '2026-01-03', 'rev': '2026-01-01', 'updated': '2026-01-03'},
                  {'id': 'px2', 'what': 'sheet', 'label': 'Blank assignment sheet', 'where': 'Binder', 'date': '2026-01-04', 'rev': '2999-01-01', 'updated': '2026-01-04'}]
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); for (const [k, v] of Object.entries(seed)) tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
# The buttons of one section row: where each is, whether its words are cut off, and whether the row scrolls.
ROW = """(act) => { const bs = [...document.querySelectorAll('#view [data-act="' + act + '"]')]; if (!bs.length) return null; const c = bs[0].parentElement, r = c.getBoundingClientRect();
  return { n: bs.length, tops: [...new Set(bs.map((b) => Math.round(b.getBoundingClientRect().top)))].length, cut: bs.filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent), scrolls: c.scrollWidth > c.clientWidth + 1,
    inside: bs.every((b) => { const x = b.getBoundingClientRect(); return x.left >= r.left - 0.5 && x.right <= r.right + 0.5; }), minH: Math.min(...bs.map((b) => b.getBoundingClientRect().height)), minW: Math.min(...bs.map((b) => b.getBoundingClientRect().width)) }; }"""
PAGE = """() => ({ doc: document.documentElement.scrollWidth, win: window.innerWidth, wide: [...document.querySelectorAll('#view *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 0.5 && getComputedStyle(e).position !== 'fixed').length })"""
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
            ctx = b.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block', color_scheme=scheme)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text else None)
            page.route('https://api.github.com/**', lambda r: r.abort())
            page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, seed)
            def shot(name):
                if shots: page.screenshot(path=os.path.join(shots, '%s-%s.png' % (name, scheme)))
            def open_(h, sel):
                page.goto(base + 'index.html' + h); page.wait_for_selector(sel); page.wait_for_timeout(120)
            print('\n1. Book: one row of four')
            for h, sel, name in [('#book/day', '.day-list', 'book-day'), ('#book/day/jobs', '[data-act="sheet-shift"]', 'book-jobs'), ('#book/day/checklists', '#view .card-list', 'book-checklists'), ('#book/howto', '#card-q', 'book-howto'), ('#book/maps', '[data-act="go-sub"]', 'book-maps'), ('#book/packet', '[data-act="pk-open"]', 'book-packet')]:
                open_(h, sel); r = page.evaluate(ROW, 'go-sub'); g = page.evaluate(PAGE)
                check(r and r['n'] == 4 and r['tops'] == 1 and not r['cut'] and not r['scrolls'] and r['inside'], '%s: four sections on one row, none cut off (%s)' % (h, r))
                check(g['doc'] <= g['win'] and g['wide'] == 0, '%s: nothing scrolls sideways (page %d of %d, %d wide)' % (h, g['doc'], g['win'], g['wide']))
                check(r and r['minH'] >= 40 and r['minW'] >= 24, '%s: every section button is at least 24 wide (WCAG 2.2) and 40 tall (%.0f x %.0f)' % (h, r['minW'], r['minH']))
                shot(name)
            open_('#book/day', '.day-list')
            pr = page.evaluate("(() => { const p = document.querySelector('[data-act=\"print-menu\"]').getBoundingClientRect(), s = document.querySelector('[data-act=\"go-sub\"]').getBoundingClientRect(); return p.top > s.bottom - 1; })()")
            check(pr, 'Print sits on its own row under the sections')
            r = page.evaluate(ROW, 'go-dsub'); check(r and r['n'] == 3 and r['tops'] == 1 and not r['cut'] and not r['scrolls'], 'Day: Blocks, Jobs and Checklists on one row')
            open_('#book/day/checklists', '#view .card-list')
            check(page.evaluate("[...document.querySelectorAll('#view .card-list button')].every((b) => b.getBoundingClientRect().height >= 44)"), 'Checklists: each row is a 44px target')
            open_('#book/sidework', '[data-act="sheet-shift"]')
            check(page.query_selector('[data-act="sw-sub"]') is None and page.query_selector('.sw-row') is None, 'an old Sidework link shows the assignment sheet’s jobs, and nothing of the parked plan')

            print('\n2. Lead: two rows, no sideways scroll')
            for h, sel, name in [('#lead/asks', '#ask-text', 'lead-asks'), ('#lead/crew', '.floor', 'lead-crew'), ('#lead/msgs', '.tmpl', 'lead-msgs'), ('#lead/signoffs', '#tr-name', 'lead-signoffs'), ('#lead/wins', '#win-text', 'lead-wins')]:
                open_(h, sel); r = page.evaluate(ROW, 'go-lsub'); g = page.evaluate(PAGE)
                check(r and r['n'] == 5 and r['tops'] == 2 and not r['cut'] and not r['scrolls'] and r['inside'], '%s: five sections on two rows, none cut off (%s)' % (h, r))
                check(g['doc'] <= g['win'] and g['wide'] == 0, '%s: nothing scrolls sideways (page %d of %d, %d wide)' % (h, g['doc'], g['win'], g['wide']))
                shot(name)
            open_('#lead/asks', '#ask-text')
            t = page.inner_text('[data-act="go-lsub"][aria-pressed="true"]'); check(t == 'Follow-ups (14)', 'the number reads open asks plus out-of-date copies (%s)' % t)
            check(page.evaluate("document.body.innerText.indexOf('Out of date on paper') < document.body.innerText.indexOf('Chef')"), 'out-of-date copies come before the people’s asks')

            print('\n3. More')
            open_('#more', '[data-act="setup-on"]'); g = page.evaluate(PAGE)
            check(g['doc'] <= g['win'] and g['wide'] == 0, '#more: nothing scrolls sideways (page %d of %d, %d wide)' % (g['doc'], g['win'], g['wide']))
            check(page.evaluate("document.querySelector('#printed-copies').getBoundingClientRect().top > document.querySelector('.conns').getBoundingClientRect().bottom"), 'Printed copies come after Sync')
            shot('more')
            open_('#lead/printed', '#printed-copies'); g = page.evaluate(PAGE)
            check(page.url.endswith('#more/printed') and g['doc'] <= g['win'], '#lead/printed lands in More, at Printed copies (%s)' % page.url.split('#')[-1])
            top = page.evaluate("document.querySelector('#printed-copies').getBoundingClientRect().top")
            check(0 <= top < 200, 'Printed copies is scrolled into view, under the header (%.0f px down)' % top)
            check(page.evaluate("[...document.querySelectorAll('#printed-copies [data-act=\"printed-reprint\"]')].every((b) => b.getBoundingClientRect().height >= 36 && b.getBoundingClientRect().width >= 44)"), 'Reprint is a real target')
            shot('more-printed')

            print('\n4. Setup mode')
            page.goto(base + 'index.html#more'); page.click('[data-act="setup-on"]'); page.wait_for_selector('#setup-bar')
            open_('#book/sidework', '[data-act="sw-sub"]'); r = page.evaluate(ROW, 'sw-sub'); r5 = page.evaluate(ROW, 'go-sub'); g = page.evaluate(PAGE)
            check(r and r['n'] == 3 and not r['cut'] and not r['scrolls'] and g['doc'] <= g['win'] and g['wide'] == 0, 'Sidework in setup mode: Tasks, Setup and Plan a day, none cut off (%s)' % r)
            check(r5 and r5['n'] == 5 and r5['tops'] == 1 and not r5['cut'] and not r5['scrolls'] and r5['inside'], 'Book’s five sections in setup mode still sit on one row (%s)' % r5)
            shot('book-sidework-setup')
            open_('#book/day/checklists', '[data-act="list-new"]'); g = page.evaluate(PAGE)
            check(g['doc'] <= g['win'] and g['wide'] == 0, 'Checklists doesn’t scroll sideways with its editors on')
            shot('book-checklists-setup')
            ctx.close()
        check(not errors, 'no errors on the page' + ((': ' + ' | '.join(errors[:3])) if errors else ''))
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
