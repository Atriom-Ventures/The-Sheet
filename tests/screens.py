# A tool for looking at screens, not a test: run-all doesn't run it. Made-up data only.
#   python3 tests/screens.py [--out DIR] [--pair] [--setup] [--cover] [--first] ROUTE…
# ROUTE is a place in the app: now, book/sidework, count/items, lead, more.
# Writes <route>-light.png and <route>-dark.png (384×860 at 2x, the clock at 10:40am) to DIR (default: the system
# temp folder, in sheet-screens). --pair also writes <route>-pair.png, light and dark side by side.
# --setup shoots with setup mode on. --cover shoots the quick view at 360×374. --first shoots a phone that isn't set up.
# Needs Chrome and Playwright for Python; exits 2 when they aren't there.
import argparse, base64, datetime, json, os, socket, subprocess, sys, tempfile, time
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
ap = argparse.ArgumentParser(usage='screens.py [--out DIR] [--pair] [--setup] [--cover] [--first] ROUTE…')
ap.add_argument('--out', default=os.path.join(tempfile.gettempdir(), 'sheet-screens'))
for flag in ('pair', 'setup', 'cover', 'first'): ap.add_argument('--' + flag, action='store_true')
ap.add_argument('routes', nargs='*')
args = ap.parse_args()
routes = [r.lstrip('#') for r in args.routes] or (['now'] if args.cover or args.first else [])
if not routes: ap.error('name at least one route, like now')
if args.setup and (args.cover or args.first): ap.error('--setup needs a full phone at full size')
CHROME = next((c for c in ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'] if os.path.exists(c)), None)
try:
    from playwright.sync_api import sync_playwright
except Exception:
    print('skipped: Playwright for Python is not installed'); sys.exit(2)
if not CHROME:
    print('skipped: no Chrome found'); sys.exit(2)
SEED = "import('./tests/lib/fixtures.mjs').then((m) => process.stdout.write(JSON.stringify(m.fullPhone({ clash: false }))))"
seed = None if args.first else json.loads(subprocess.run(['node', '-e', SEED], cwd=ROOT, capture_output=True, text=True, check=True).stdout)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'), st = tx.objectStore('kv'); Object.keys(seed).forEach((k) => st.put(seed[k], k)); tx.oncomplete = () => res(true); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
os.makedirs(args.out, exist_ok=True)
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
size = {'width': 360, 'height': 374} if args.cover else {'width': 384, 'height': 860}
clock = datetime.datetime.now().replace(hour=10, minute=40, second=0, microsecond=0)
errors = []

def go(page, route):
    page.evaluate('(h) => { location.hash = h; }', '#' + route); page.wait_for_timeout(500); page.evaluate('window.scrollTo(0, 0)')

def pair(browser, files, out):
    imgs = ''.join('<img width="%d" src="data:image/png;base64,%s">' % (size['width'], base64.b64encode(open(f, 'rb').read()).decode()) for f in files)
    ctx = browser.new_context(viewport={'width': size['width'] * 2 + 36, 'height': size['height'] + 24}, device_scale_factor=2)
    page = ctx.new_page(); page.set_content('<body style="margin:12px;background:#888;display:flex;gap:12px">' + imgs); page.screenshot(path=out, full_page=True); ctx.close()

try:
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); break
        except OSError: time.sleep(0.1)
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        for route in routes:
            name = ('cover' if args.cover else route.replace('/', '-')) + ('-setup' if args.setup else '') + ('-first' if args.first else '')
            files = []
            for scheme in ('light', 'dark'):
                ctx = browser.new_context(viewport=size, device_scale_factor=2, service_workers='block', color_scheme=scheme)
                page = ctx.new_page(); page.clock.set_fixed_time(clock)
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.route('https://api.github.com/**', lambda r: r.abort())
                page.goto(base + 'manifest.webmanifest')
                if seed: page.evaluate(PUT, seed)
                page.goto(base + 'index.html#' + ('more' if args.setup else route)); page.wait_for_selector('#view > *'); page.wait_for_timeout(500)
                if args.setup:
                    page.click('[data-act="setup-on"]'); go(page, route)
                f = os.path.join(args.out, '%s-%s.png' % (name, scheme)); page.screenshot(path=f); files.append(f); print(f)
                if args.setup: page.click('[data-act="setup-done"]')
                ctx.close()
            if args.pair:
                out = os.path.join(args.out, name + '-pair.png'); pair(browser, files, out); print(out)
        browser.close()
finally:
    server.terminate()
if errors: print('page errors:', ' | '.join(errors[:3])); sys.exit(1)
