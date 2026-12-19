# Setup mode in a real browser, at a phone's width. The bar's Done has to be what a finger lands on while a
# sheet is open: if the sheet's backdrop were on top, the tap would close the editor and lose the typing.
# So: Done is tapped over an open editor, what was typed is saved, the sheet keeps clear of the bar, and a
# real reload opens in daily mode. Closing an editor in setup mode (a tap outside it, Android's Back) keeps what
# was typed too, Done sits inside the sheet's dialog where screen readers reach it, and focus lands on the
# screen's heading after it. Needs Chrome and Playwright for Python; exits 2 (skipped) when they
# aren't there. Made-up data only.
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
s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
server = subprocess.Popen([sys.executable, '-m', 'http.server', str(port), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
base = 'http://127.0.0.1:%d/' % port
passes = fails = 0
def check(ok, msg):
    global passes, fails
    passes += bool(ok); fails += (not ok)
    print(('  ok   ' if ok else '  FAIL ') + msg)
PUT = """(seed) => new Promise((res, rej) => { const rq = indexedDB.open('multitool', 1); rq.onupgradeneeded = () => rq.result.createObjectStore('kv'); rq.onsuccess = () => { const tx = rq.result.transaction('kv', 'readwrite'); for (const [k, v] of Object.entries(seed)) tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); }; rq.onerror = () => rej(rq.error); })"""
# Where the over-the-backdrop Done is, whether a tap at its middle lands on it, and where the sheet starts.
OVER = """(() => { const d = document.querySelector('.setup-over [data-act="setup-done"]'), bar = document.getElementById('setup-bar'), sh = document.querySelector('#sheet-root .sheet');
  if (!d || !sh) return null;
  const r = d.getBoundingClientRect(), o = d.closest('.setup-over').getBoundingClientRect(), b = bar.getBoundingClientRect(), s = sh.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { lands: hit === d || d.contains(hit), over: Math.abs(o.top - b.top) < 1.5 && Math.abs(o.left - b.left) < 1.5 && Math.abs(o.width - b.width) < 1.5, clear: s.top >= o.bottom - 0.5, tall: s.height > 400 }; })()"""
# A spot on the dimmed background that nothing covers: between the bar's copy and the top of the sheet.
OUTSIDE = """(() => { const o = document.querySelector('.setup-over'), sh = document.querySelector('#sheet-root .sheet');
  if (!o || !sh) return null;
  const a = o.getBoundingClientRect().bottom, z = sh.getBoundingClientRect().top, x = window.innerWidth / 2, y = (a + z) / 2;
  const hit = document.elementFromPoint(x, y);
  return { x, y, backdrop: z - a > 40 && !!hit && hit.classList.contains('backdrop') }; })()"""
try:
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', port), timeout=0.2).close(); break
        except OSError: time.sleep(0.1)
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        errors = []
        ctx = b.new_context(viewport={'width': 384, 'height': 860}, device_scale_factor=2, service_workers='block')
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'api.github.com' not in m.text and 'ERR_FAILED' not in m.text else None)
        page.route('https://api.github.com/**', lambda r: r.abort())
        page.goto(base + 'manifest.webmanifest'); page.evaluate(PUT, seed)

        print('\n1. Turning it on, from More')
        page.goto(base + 'index.html#more'); page.wait_for_selector('[data-act="setup-on"]')
        check(not page.is_visible('#setup-bar'), 'the app opens in daily mode: no bar')
        page.click('[data-act="setup-on"]'); page.wait_for_selector('#setup-bar')
        top = page.evaluate("document.getElementById('setup-bar').getBoundingClientRect().top")
        head = page.evaluate("document.getElementById('top-in').getBoundingClientRect().bottom")
        check(page.is_visible('#setup-bar [data-act="setup-done"]') and abs(top - head) < 2, 'the bar is right under the header, with Done (%.0f px down)' % top)
        page.goto(base + 'index.html#book/allergens'); page.wait_for_selector('[data-act="c3-row-new"]')
        page.mouse.wheel(0, 900); page.wait_for_timeout(150)
        check(abs(page.evaluate("document.getElementById('setup-bar').getBoundingClientRect().top") - top) < 2, 'it stays put while the screen scrolls under it')
        page.evaluate('window.scrollTo(0, 0)')

        print('\n2. Done, tapped over an open editor')
        row = page.get_attribute('[data-act="c3-row"]', 'data-id')
        page.click('[data-act="c3-row"][data-id="%s"]' % row); page.wait_for_selector('#c3-check')
        page.fill('#c3-check', 'Typed, then Done')
        o = page.evaluate(OVER)
        check(o is not None and o['lands'], 'a tap on Done lands on Done, not on the backdrop behind it')
        check(o is not None and o['over'], 'its copy over the backdrop sits exactly where the bar is')
        check(o is not None and o['clear'] and o['tall'], 'a long sheet stops below the bar instead of covering it')
        page.click('.setup-over [data-act="setup-done"]')
        page.wait_for_selector('#sheet-root .sheet', state='detached')
        check(not page.is_visible('#setup-bar') and page.query_selector('[data-act="c3-row-new"]') is None, 'the sheet is closed, the bar is gone, and so are the editors')
        page.click('[data-act="c3-row"][data-id="%s"]' % row); page.wait_for_selector('#sheet-root .sheet')
        check('Typed, then Done' in page.inner_text('#sheet-root'), 'what was typed was saved: the row says it, read-only now')
        page.keyboard.press('Escape'); page.wait_for_selector('#sheet-root .sheet', state='detached')

        print('\n3. A reload opens in daily mode')
        page.goto(base + 'index.html#more'); page.click('[data-act="setup-on"]'); page.wait_for_selector('#setup-bar')
        page.goto(base + 'index.html#book/cards'); page.wait_for_selector('[data-act="card-new"]')
        page.wait_for_timeout(400)
        page.reload(); page.wait_for_selector('[data-act="open-card"]')
        check(not page.is_visible('#setup-bar') and page.query_selector('[data-act="card-new"]') is None, 'after a reload: no bar, no editors')
        page.goto(base + 'index.html#book/allergens'); page.wait_for_selector('[data-act="c3-row"]')
        page.click('[data-act="c3-row"][data-id="%s"]' % row); page.wait_for_selector('#sheet-root .sheet')
        check('Typed, then Done' in page.inner_text('#sheet-root'), 'and what was saved in setup mode is still there')
        page.keyboard.press('Escape'); page.wait_for_selector('#sheet-root .sheet', state='detached')

        print('\n4. Closing an editor in setup mode keeps what was typed, as Done does')
        page.goto(base + 'index.html#more'); page.click('[data-act="setup-on"]'); page.wait_for_selector('#setup-bar')
        page.goto(base + 'index.html#count/items'); page.wait_for_selector('[data-act="cat-new"]')
        page.click('[data-act="cat-new"]'); page.wait_for_selector('#cat-name')
        page.fill('#cat-name', 'Kept by a tap outside')
        spot = page.evaluate(OUTSIDE)
        check(spot is not None and spot['backdrop'], 'a spot on the dimmed background, between the bar and the sheet, is the backdrop')
        page.mouse.click(spot['x'], spot['y'])
        page.wait_for_selector('#sheet-root .sheet', state='detached')
        check('Kept by a tap outside' in page.inner_text('#view') and page.is_visible('#setup-bar'), 'a tap there closes the sheet, the new section is kept, and setup mode stays on')
        page.goto(base + 'index.html#book/howto'); page.wait_for_selector('[data-act="card-new"]')
        page.click('[data-act="open-card"] >> nth=0'); page.wait_for_selector('#sheet-root [data-act="card-edit"]')
        page.click('#sheet-root [data-act="card-edit"]'); page.wait_for_selector('#ce-title')
        page.fill('#ce-title', 'Kept by Back')
        page.evaluate('history.back()'); page.wait_for_selector('#sheet-root .sheet', state='detached')
        page.wait_for_timeout(200)
        check(page.evaluate('location.hash') == '#book/howto' and 'Kept by Back' in page.inner_text('#view'), 'Android’s Back closes the editor and keeps the new title, staying on the same screen')
        page.click('[data-act="card-new"]'); page.wait_for_selector('#ce-why')
        page.fill('#ce-why', 'A reason, but no title yet')
        page.evaluate('history.back()'); page.wait_for_timeout(400)
        check(page.is_visible('#ce-why') and page.input_value('#ce-why') == 'A reason, but no title yet' and page.evaluate('location.hash') == '#book/howto', 'with no title, Back leaves the new card open with what was typed (it can’t be saved yet)')
        page.evaluate('history.back()'); page.wait_for_timeout(400)
        check(page.is_visible('#ce-why') and page.evaluate('location.hash') == '#book/howto', '…and so does the next Back: the screen behind isn’t left')
        if page.is_visible('#ce-title'):
            page.fill('#ce-title', 'Titled, then Back')
            page.evaluate('history.back()'); page.wait_for_selector('#sheet-root .sheet', state='detached')
            page.wait_for_timeout(200)
        check(page.evaluate('location.hash') == '#book/howto' and 'Titled, then Back' in page.inner_text('#view'), 'with a title, Back saves it and closes')
        if page.evaluate('location.hash') != '#book/howto': page.goto(base + 'index.html#book/howto'); page.wait_for_selector('[data-act="open-card"]')

        print('\n5. Screen readers: Done is inside the open sheet’s dialog')
        page.click('[data-act="open-card"] >> nth=0'); page.wait_for_selector('#sheet-root [data-act="card-edit"]')
        page.click('#sheet-root [data-act="card-edit"]'); page.wait_for_selector('#ce-title')
        cdp = ctx.new_cdp_session(page)
        nodes = cdp.send('Accessibility.getFullAXTree')['nodes']
        by = {n['nodeId']: n for n in nodes}
        val = lambda n, k: (n.get(k) or {}).get('value')
        def in_dialog(n):
            while n is not None:
                if val(n, 'role') == 'dialog' and any(pp.get('name') == 'modal' and (pp.get('value') or {}).get('value') for pp in n.get('properties', [])): return True
                n = by.get(n.get('parentId'))
            return False
        dones = [n for n in nodes if val(n, 'role') == 'button' and val(n, 'name') == 'Done' and not n.get('ignored')]
        check(len(dones) == 1 and in_dialog(dones[0]), 'in Chrome’s accessibility tree, Done is a button inside the modal dialog, where TalkBack and VoiceOver can reach it')
        title = [n for n in nodes if val(n, 'role') == 'textbox' and not n.get('ignored') and in_dialog(n)]
        check(len(title) >= 1, '…along with the editor’s own fields')
        page.fill('#ce-title', 'Saved by Done from the dialog')
        page.focus('.setup-over [data-act="setup-done"]'); page.keyboard.press('Enter')
        page.wait_for_selector('#sheet-root .sheet', state='detached')
        check(page.evaluate('document.activeElement && document.activeElement.id') == 'screen-h' and 'Saved by Done from the dialog' in page.inner_text('#view'), 'after Done, focus is on the screen’s heading, not lost to the page, and the title was saved')
        check(not errors, 'no errors on the page' + ((': ' + ' | '.join(errors[:3])) if errors else ''))
        b.close()
finally:
    server.terminate()
print('\n%d passed, %d failed' % (passes, fails))
sys.exit(1 if fails else 0)
