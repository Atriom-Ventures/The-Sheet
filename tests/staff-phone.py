# The floor pack's screens in a real browser at a phone's width (384px), light and dark. A lead's phone makes the pack and
# sees it as staff; a second, empty phone opens the file the first one made. Checks: nothing sideways at 384px, the tick
# counts in Now, that a staff phone asks for nothing from outside the app (not even api.github.com), and that See it as
# staff leaves the lead's own storage exactly as it was. With PICTURES=<dir> it also saves a picture of each screen.
# Needs Chrome and Playwright for Python; exits 2 (skipped) when they aren't there. Made-up data only.
import json, os, subprocess, sys, socket, time, tempfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CHROME = next((c for c in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(c)), None)
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print('skipped: Playwright for Python is not installed'); sys.exit(2)
if not CHROME:
    print('skipped: no Chrome found'); sys.exit(2)
PICS = os.environ.get('PICTURES')
if PICS: os.makedirs(PICS, exist_ok=True)
seed = json.loads(subprocess.run(['node', os.path.join(ROOT, 'tests', 'lib', 'signed-seed.mjs')], cwd=ROOT, capture_output=True, text=True, check=True, env=dict(os.environ, THE_SHEET_TEST_OUT=tempfile.mkdtemp())).stdout)
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'), st = tx.objectStore('kv'); Object.keys(seed).forEach((k) => st.put(seed[k], k)); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
GET = """() => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onsuccess = () => { const st = rq.result.transaction('kv').objectStore('kv'), out = {}; const c = st.openCursor(); c.onsuccess = () => { const x = c.result; if (x) { out[x.key] = x.value; x.continue(); } else res(JSON.stringify(out)); }; }; rq.onerror = () => rej(rq.error); })"""
WIDE = "document.documentElement.scrollWidth - document.documentElement.clientWidth"
tmp = tempfile.mkdtemp()
def snap(page, name, scheme):
    if PICS: page.evaluate('window.scrollTo(0, 0)'); page.wait_for_timeout(120); page.screenshot(path=os.path.join(PICS, name + '-' + scheme + '.png'))
def small_check(pg, who):
    # A cover screen or a small window: the quick view is the full phone's only (D4), so it never takes over here.
    pg.set_viewport_size({'width': 384, 'height': 500}); pg.wait_for_timeout(900)
    check(not pg.evaluate("document.body.classList.contains('quick')") and pg.query_selector('[data-act="pick-pos"]') is not None, who + ': a small screen keeps staff Now, never the quick view')
    pg.set_viewport_size({'width': 384, 'height': 860}); pg.wait_for_timeout(900)
try:
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); break
        except OSError: time.sleep(0.1)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for scheme in ['light', 'dark']:
            print('\n== ' + scheme)
            errors, outside, github = [], [], []
            def watch(page, git):
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text else None)
                def req(r):
                    u = r.url
                    if u.startswith('data:') or u.startswith('blob:'): return
                    if '127.0.0.1:%d' % port in u: return
                    (git if 'api.github.com' in u else outside).append(u)
                page.on('request', req)
                page.route('https://api.github.com/**', lambda r: r.abort())
            # ---- the lead's phone
            lead = b.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block', color_scheme=scheme, accept_downloads=True)
            page = lead.new_page(); lg = []; watch(page, lg)
            page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, seed)
            print('1. The lead’s phone: Floor pack, make it')
            page.goto(base + 'index.html#more'); page.wait_for_selector('#floor-pack')
            check('not posted' in page.inner_text('#floor-pack').lower(), 'the panel says it hasn’t been made')
            check(page.evaluate(WIDE) <= 0, 'nothing sideways at 384px')
            snap(page, 'mitch-floor-pack-never', scheme)
            with page.expect_download(timeout=8000) as dl: page.click('#floor-pack [data-act="pack-make"]')
            f = os.path.join(tmp, 'pack-' + scheme + '.json'); dl.value.save_as(f)
            check(dl.value.suggested_filename.startswith('the-sheet-floor-pack-') and dl.value.suggested_filename.endswith('.json'), 'it downloads ' + dl.value.suggested_filename)
            page.wait_for_timeout(800)
            check('up to date' in page.inner_text('#floor-pack').lower(), 'then it says Up to date')
            snap(page, 'mitch-floor-pack-made', scheme)
            before = page.evaluate(GET)
            print('2. See it as staff')
            page.click('#floor-pack [data-act="pack-preview"]'); page.wait_for_selector('#preview-bar')
            check('seeing it as staff' in page.inner_text('#preview-bar').lower() and page.is_visible('#preview-bar [data-act="preview-done"]'), 'the bar says what this is, with Done')
            check(page.evaluate("[...document.querySelectorAll('#nav-in [data-id]')].map((x) => x.dataset.id).join()") == 'now,book,more', 'tabs: Now, Book, More')
            top = page.evaluate("document.getElementById('preview-bar').getBoundingClientRect().top"); head = page.evaluate("document.getElementById('top-in').getBoundingClientRect().bottom")
            check(abs(top - head) < 2, 'the bar sits right under the header')
            page.wait_for_selector('[data-act="pick-pos"]')
            snap(page, 'mitch-preview-now', scheme)
            small_check(page, 'the preview'); check(page.is_visible('#preview-bar'), 'the preview: its bar is still there after the small screen')
            page.goto(base + 'index.html#book/allergens') if False else page.evaluate("location.hash = '#book/packet'"); page.wait_for_timeout(300)
            check(page.is_visible('#preview-bar') and page.evaluate(WIDE) <= 0, 'the bar stays on Book, and nothing is sideways')
            page.evaluate("location.hash = '#more'"); page.wait_for_timeout(300)
            check(page.query_selector('[data-act="erase"]') is None and page.query_selector('[data-act="pack-open"]') is None, 'More, in the preview: no Erase, no Open a newer pack')
            snap(page, 'mitch-preview-more', scheme)
            page.click('#preview-bar [data-act="preview-done"]'); page.wait_for_selector('#preview-bar', state='detached')
            page.wait_for_selector('#floor-pack [data-act="pack-make"]')
            check(page.evaluate("[...document.querySelectorAll('#nav-in [data-id]')].length") == 5, 'Done: five tabs again, on More → Floor pack')
            check(page.evaluate(GET) == before, 'the lead’s storage is exactly as it was before the preview')
            check(not outside, 'the lead’s phone asked only api.github.com for anything (%d asks, all refused)' % len(lg))
            lead.close()
            # ---- a staff phone
            staff = b.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block', color_scheme=scheme)
            sp = staff.new_page(); sg = []; watch(sp, sg)
            print('3. A phone that isn’t set up opens the pack')
            sp.goto(base + 'index.html'); sp.wait_for_selector('[data-act="setup-kind"]')
            check(sp.evaluate("[...document.querySelectorAll('[data-act=setup-kind]')].map((x) => x.innerText.trim()).join('|')") == 'Counting and ordering|My full book|The floor pack', 'first open offers three choices')
            snap(sp, 'first-open', scheme)
            sp.click('[data-act="setup-kind"][data-id="pack"]'); sp.wait_for_selector('[data-act="pack-open"]')
            check(sp.evaluate(WIDE) <= 0, 'the third choice fits at 384px')
            snap(sp, 'first-open-floor-pack', scheme)
            with sp.expect_file_chooser() as fc: sp.click('[data-act="pack-open"]')
            bad = os.path.join(tmp, 'bad.json'); open(bad, 'w').write('{"nope":')
            fc.value.set_files(bad); sp.wait_for_timeout(500)
            check(sp.query_selector('[data-act="pack-open"]') is not None and 'floor pack opened' not in sp.inner_text('body').lower(), 'a file that isn’t a pack changes nothing')
            with sp.expect_file_chooser() as fc: sp.click('[data-act="pack-open"]')
            fc.value.set_files(f); sp.wait_for_selector('[data-act="pick-pos"]', timeout=8000)
            check(sp.evaluate("location.hash") == '#now' and sp.evaluate("[...document.querySelectorAll('#nav-in [data-id]')].map((x) => x.dataset.id).join()") == 'now,book,more', 'the good pack opens on Now with three tabs')
            check(sp.evaluate(WIDE) <= 0, 'Now fits at 384px')
            snap(sp, 'staff-now-no-pick', scheme)
            print('4. Now: a pick, and ticks')
            chips = sp.evaluate("[...document.querySelectorAll('[data-act=pick-pos]')].map((x) => x.dataset.id)")
            check(len(chips) >= 2, 'a chip for each position (%d)' % len(chips))
            best = None
            for c in chips:
                sp.click('[data-act="pick-pos"][data-id="%s"]' % c); sp.wait_for_selector('[data-act="pick-pos"][aria-pressed="true"]')
                n = sp.evaluate("document.querySelectorAll('.grp:not([data-kind=others]) .tasks li button, .grp:not([data-kind=others]) .tasks li [data-act=tick]').length")
                if n: best = c; break
            check(best is not None, 'a position with sidework of its own (%s)' % best)
            sp.wait_for_timeout(200)
            snap(sp, 'staff-now-picked', scheme)
            txt0 = sp.inner_text('#now-cnt'); sp.click('.grp:not([data-kind=others]) [data-act="tick"]'); sp.wait_for_timeout(300)
            txt1 = sp.inner_text('#now-cnt')
            check(txt0 != txt1 and sp.evaluate(WIDE) <= 0, 'a tick moves the count in place (%s → %s)' % (txt0, txt1))
            sp.click('[data-act="pick-pos"][aria-pressed="true"]'); sp.wait_for_timeout(200)
            check(sp.query_selector('[data-act="pick-pos"][aria-pressed="true"]') is None, 'a second tap clears the pick')
            small_check(sp, 'a staff phone')
            print('5. Book and More')
            for h, name, want in [('#book/packet', 'staff-packet', 'approved'), ('#book/allergens', 'staff-allergen-card', 'kitchen checked'), ('#book/howto', 'staff-howto', ''), ('#more', 'staff-more', 'floor pack')]:
                sp.evaluate("location.hash = '%s'" % h); sp.wait_for_timeout(500)
                t = sp.inner_text('#view'); tl = t.lower()
                check(want in tl and sp.evaluate(WIDE) <= 0 and 'Sam Sample' not in t and 'Chef Sample' not in t and 'print' not in tl, '%s: %s, no name, nothing to print, nothing sideways' % (h, ('says “' + want + '”') if want else 'draws'))
                snap(sp, name, scheme)
            check(not sg, 'the staff phone asked for nothing from api.github.com (%d)' % len(sg))
            check(not outside, 'and nothing from outside the app: ' + (', '.join(outside[:3]) or 'none'))
            check(not errors, 'no console errors' + (': ' + ' | '.join(errors[:3]) if errors else ''))
            staff.close()
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
