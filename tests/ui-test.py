# python3 tests/ui-test.py [outdir]   Drives every screen at phone, fold and laptop sizes, with a pretend intervals.icu.
import asyncio, json, sys, os, subprocess, datetime, threading, http.server, functools, urllib.parse, re, shutil
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/coach-shots'; os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or '/usr/bin/google-chrome'
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=HERE)); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_port}/'
class ICU:
    """A pretend intervals.icu: runs, laps, samples, nights and a calendar."""
    def __init__(s, today, mode='ok'): s.today = today; s.mode = mode; s.cal = [{'id': 1, 'category': 'WORKOUT', 'name': 'My own ride', 'start_date_local': str(today) + 'T00:00:00', 'external_id': None}]; s.calls = []; s.n = 10
    async def __call__(s, route):
        q = route.request; u = urllib.parse.urlparse(q.url); s.calls.append((q.method, u.path, u.query, q.headers.get('authorization', ''))); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type,accept', 'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS'}
        async def J(x, st=200): await route.fulfill(status=st, headers=H, content_type='application/json', body=json.dumps(x))
        if q.method == 'OPTIONS': return await route.fulfill(status=204, headers=H)
        if s.mode == 'down': return await route.abort()
        if s.mode == 'badkey': return await J({'status': 401}, 401)
        if s.mode == 'weird': return await J({'hello': 1})
        D = lambda k: str(s.today - datetime.timedelta(days=k)); p = u.path
        if p.endswith('/activities'): return await J([{'id': 'i900', 'type': 'Run', 'name': 'Morning run', 'start_date_local': D(0) + 'T06:10:00', 'distance': 6100, 'moving_time': 2820, 'average_heartrate': 158, 'max_heartrate': 171, 'trainer': True}, {'id': 'i901', 'type': 'Run', 'name': '<img src=x onerror=window.__xss=1>', 'start_date_local': D(3) + 'T06:10:00', 'distance': 5200, 'moving_time': 2520, 'average_heartrate': 149, 'max_heartrate': 160}, {'id': 'i902', 'type': 'Ride', 'name': 'Ride', 'start_date_local': D(2) + 'T06:10:00', 'distance': 30000, 'moving_time': 4000}])
        if p.endswith('/wellness'): return await J([{'id': D(k), 'restingHR': 56 + k % 3, 'hrv': 45 + (k * 7) % 9, 'sleepSecs': 25200} for k in range(20)])
        if p.endswith('/sport-settings'): return await J([{'types': ['Ride'], 'lthr': 165}, {'types': ['Run', 'TrailRun'], 'lthr': 172}])
        if p.endswith('/intervals'): return await J({'icu_intervals': [{'distance': a, 'moving_time': b, 'average_heartrate': c} for a, b, c in ((1500, 720, 142), (680, 240, 160), (100, 60, 150), (680, 240, 163), (100, 60, 150), (670, 240, 164), (100, 60, 151), (660, 240, 165), (1000, 480, 150))]})
        if p.endswith('/streams.json'): return await J([{'type': 'time', 'data': list(range(0, 2820, 5))}, {'type': 'distance', 'data': [i * 2.163 for i in range(0, 2820, 5)]}, {'type': 'heartrate', 'data': [150 + i % 9 for i in range(564)]}])
        if p.endswith('/events/bulk'):
            for e in json.loads(q.post_data):
                k = next((x for x in s.cal if x['external_id'] == e['external_id']), None)
                if k: k.update(e)
                else: s.cal.append({'id': s.n, **e}); s.n += 1
            return await J([])
        if q.method == 'DELETE': s.cal = [e for e in s.cal if str(e['id']) != p.split('/')[-1]]; return await route.fulfill(status=200, headers=H, body='')
        if p.endswith('/events'): return await J(s.cal)
        return await J({}, 404)
SIZES = {'closed': (466, 602), 'closed-narrow': (382, 640), 'open': (951, 669), 'open-portrait': (669, 951), 'half': (466, 368), 'iphone': (393, 740), 'laptop': (1280, 800), 'small': (320, 568)}
fails = []
def check(c, m):
    if not c: fails.append(m); print('FAIL', m)
async def page(b, size, days=None, seed=None, dark=False, icu='ok', key=False, sw=False):
    fx = json.loads(subprocess.check_output(['node', HERE + '/tests/fixture.js', str(days)])) if days is not None else None; data = None
    if fx: fx['settings'].update({'goalMin': 117.985, 'seen': '3.0'}); data = {k: fx[k] for k in ('settings', 'runs', 'days', 'checks')}
    if seed: data = {'settings': {}, 'runs': [], 'days': [], 'checks': [], **(data or {}), **seed}
    w, h = SIZES[size]; cx = await b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, color_scheme='dark' if dark else 'light', timezone_id='America/Los_Angeles', has_touch=True, service_workers='allow' if sw else 'block', permissions=['clipboard-read', 'clipboard-write'], accept_downloads=True); p = await cx.new_page(); p.errs = []
    p.on('pageerror', lambda e: p.errs.append(str(e))); p.on('console', lambda m: p.errs.append(m.text) if m.type == 'error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
    day = datetime.datetime(2026, 12, 30, 15, 0) + datetime.timedelta(days=days or 0); await p.clock.install(time=day.replace(tzinfo=datetime.timezone.utc) + datetime.timedelta(hours=8)); await p.clock.resume()
    p.icu = ICU(day.date(), icu); await cx.route('https://intervals.icu/**', p.icu); p.other = []; p.on('request', lambda r: p.other.append(r.url) if not r.url.startswith((URL, 'https://intervals.icu/', 'data:', 'blob:')) else None)
    await p.add_init_script("if(!sessionStorage.seeded){sessionStorage.seeded=1;" + (f"localStorage.setItem('run-coach-v1',{json.dumps(json.dumps(data))});" if data else '') + ("localStorage.setItem('run-coach-key','testkey1234567890');" if key else '') + '}'); await p.goto(URL); await p.wait_for_selector('#main .hero h1, #start', timeout=8000); await p.evaluate('document.fonts.ready'); await p.wait_for_timeout(350); return p
saved = lambda p: p.evaluate("JSON.parse(localStorage.getItem('run-coach-v1'))")
async def fit(p, name):
    o = await p.evaluate("""()=>{const r=[];for(const e of document.querySelectorAll('.pane')){if(e.offsetParent!==null&&e.scrollWidth>e.clientWidth+1)r.push(e.id+' '+e.scrollWidth+'>'+e.clientWidth)}
    for(const e of document.querySelectorAll('.pane *')){if(e.children.length||!e.textContent.trim()||e.closest('svg'))continue;const f=parseFloat(getComputedStyle(e).fontSize);if(f<13&&e.offsetParent)r.push('small text '+f+' '+e.textContent.slice(0,20))}
    for(const e of document.querySelectorAll('.hero .n,.hero h1,.next .n,.lanes span')){const b=e.getBoundingClientRect(),h=e.closest('.hero,.next,.lanes').getBoundingClientRect(),g=document.createRange();g.selectNodeContents(e);const w=g.getBoundingClientRect();if(b.width&&w.right>h.right+1)r.push('clipped '+e.textContent.slice(0,24))}
    for(const e of document.querySelectorAll('.pane button,nav button')){const b=e.getBoundingClientRect();if(b.width&&(b.height<32||b.width<30))r.push('small target '+e.textContent.slice(0,20)+' '+Math.round(b.width)+'x'+Math.round(b.height))}return [...new Set(r)].slice(0,8)}""")
    check(not o, f'{name}: {o}'); check(not p.errs, f'{name}: errors {p.errs[:3]}')
async def shot(p, n): await p.screenshot(path=f'{OUT}/{n}.png')
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=['--no-sandbox'])
        # 1. A new runner: defaults offered, goal set, plan built, saved on the device, no write loop
        p = await page(b, 'closed'); await fit(p, 'start'); await shot(p, 'start'); check(await p.input_value('#s-goal') == '9:00', 'goal offered'); check(await p.input_value('#s-race') == '2027-10-03', 'race offered'); check(await p.input_value('#s-long') == '', 'no one else\'s numbers')
        await p.click('[data-a=units]'); await p.wait_for_timeout(100); check(await p.input_value('#s-goal') == '5:36', 'goal in km ' + await p.input_value('#s-goal')); await p.click('[data-a=units]'); await p.wait_for_timeout(100)
        await p.fill('#s-long', '6.2'); await p.fill('#s-dist', '6.2'); await p.fill('#s-time', '58:00'); await p.fill('#s-age', '28'); await p.select_option('#s-tread', '1'); await p.click('#start button.go'); await p.wait_for_timeout(300); await shot(p, 'today-new'); await fit(p, 'today-new')
        t = await p.inner_text('#main'); check('days to' in t and 'Goal 9:00 a mile' in t, 'countdown and goal'); await p.wait_for_timeout(1700); s = await saved(p); check(s['settings'].get('hist', {}).get('weeks'), 'plan saved'); check(abs(s['settings']['goalMin'] - 117.98) < 0.1, 'goal saved')
        await p.evaluate("(()=>{const o=Storage.prototype.setItem;window.__w=0;Storage.prototype.setItem=function(k,v){if(k==='run-coach-v1')window.__w++;return o.call(this,k,v)}})()"); await p.wait_for_timeout(2500); check(await p.evaluate('__w') == 0, 'no write loop'); await p.click('[data-a=goal]'); await p.wait_for_timeout(300); await shot(p, 'goal-new'); await fit(p, 'goal-new'); check('Checkpoints' in await p.inner_text('#detail'), 'checkpoints'); await p.click('#detail .x')
        await p.reload(); await p.wait_for_selector('#main .hero h1'); check('days to' in await p.inner_text('#main'), 'still there after a reload')
        # 2. Log a run by hand, rate it, next session shows
        await p.click('[data-a=log]'); await p.fill('#l-dist', '3'); await p.fill('#l-time', '36:00'); await p.fill('#l-hr', '149'); await p.click('#logf button.go'); await p.wait_for_timeout(200); check('Next session' in await p.inner_text('#detail'), 'debrief opens'); await p.click('[data-rr=rpe][data-v="4"]'); await p.wait_for_timeout(100); check(await p.get_attribute('[data-rr=rpe][data-v="4"]', 'aria-pressed') == 'true', 'rating sticks'); await fit(p, 'debrief')
        await p.keyboard.press('Escape'); check(await p.evaluate("!document.querySelector('#app').hasAttribute('data-open')"), 'escape closes')
        # 3. Three months in, every screen at every size, light and dark
        for size in SIZES:
            for dark in ((False, True) if size in ('closed', 'open') else (False,)):
                p = await page(b, size, days=96, dark=dark, key=size != 'half'); n = size + ('-dark' if dark else ''); await shot(p, n + '-today'); await fit(p, n + ' today')
                await p.evaluate("document.querySelector('#main').scrollTop=500"); await p.wait_for_timeout(300); await shot(p, n + '-today2')
                for t in ('plan', 'progress', 'coach'): await p.click(f'nav [data-t={t}]'); await p.wait_for_timeout(250); await shot(p, f'{n}-{t}'); await fit(p, f'{n} {t}')
                for k in await p.evaluate("[...document.querySelectorAll('[data-ask]')].map(b=>b.dataset.ask)"): await p.click(f'[data-ask={k}]'); await p.wait_for_timeout(60); a = await p.inner_text(f'.qa:has([data-ask={k}]) .ans'); check(len(a) > 20 and not re.search('undefined|NaN|null', a), f'answer {k}: {a[:80]}'); await fit(p, f'{n} ask {k}')
                await shot(p, n + '-ask'); await p.click('nav [data-t=progress]'); kinds = await p.evaluate("[...document.querySelectorAll('[data-kind]')].map(b=>b.dataset.kind)"); check(len(kinds) >= 8, 'chart tiles')
                for k in (kinds if size in ('closed', 'open') else kinds[:2]):
                    await p.click(f'[data-kind={k}]'); await p.wait_for_timeout(200); await fit(p, f'{n} chart {k}'); await shot(p, f'{n}-chart-{k}')
                    if not await p.evaluate("document.querySelector('#app').dataset.mode==='wide'"): await p.click('#detail .x')
                await p.click('[data-seg][data-v=runs]'); await p.wait_for_timeout(100); await p.click('#main [data-run]'); await p.wait_for_timeout(250); await fit(p, n + ' run'); await shot(p, n + '-run')
                if await p.evaluate("document.querySelector('#app').dataset.mode!=='wide'"): await p.click('#detail .x')
                await p.click('nav [data-t=today]'); await p.click('[data-a=goal]'); await p.wait_for_timeout(200); await fit(p, n + ' goal'); await shot(p, n + '-goal')
                if await p.evaluate("document.querySelector('#app').dataset.mode!=='wide'"): await p.click('#detail .x')
                await p.click('[data-a=setup]'); await p.wait_for_timeout(100); await fit(p, n + ' setup'); await shot(p, n + '-setup'); await p.evaluate("document.querySelector('#detail').scrollTop=9999"); await shot(p, n + '-setup2'); check(not p.other, f'{n}: contacts another site {p.other[:2]}')
        # 4. Connect a watch: key, first sync, hostile names, laps, samples, nights, then the calendar
        p = await page(b, 'open', days=40); await p.click('[data-a=setup]'); await p.wait_for_timeout(100); await shot(p, 'connect'); await p.fill('#k-key', 'short'); await p.click('#keyf button'); check('does not look like' in await p.inner_text('#toast'), 'bad key caught'); await p.fill('#k-key', 'testkey1234567890'); await p.click('#keyf button'); await p.locator('#detail h2', has_text='How it went').wait_for(timeout=8000); await p.wait_for_timeout(300); await shot(p, 'synced')
        s = await saved(p); r = next(x for x in s['runs'] if x.get('rid') == 'i900'); check(len(r['laps']) == 9 and len(r['pts']) == 120, 'laps and samples saved'); check(not any(x.get('rid') == 'i902' for x in s['runs']), 'rides ignored'); check(not await p.evaluate('window.__xss'), 'names never run as code'); check(any(d.get('hrv') for d in s['days']), 'nights saved'); check('testkey' not in json.dumps(s), 'key is kept apart from training data'); n0 = len(s['runs'])
        await p.click('[data-a=setup]'); await p.wait_for_timeout(100); await p.click('#detail [data-a=sync]'); await p.wait_for_timeout(900); check(len((await saved(p))['runs']) == n0, 'syncing again adds nothing')
        await p.click('nav [data-t=today]'); await p.click('[data-a=setup]'); await p.click('#detail [data-a=push]'); await p.wait_for_timeout(700); ours = [e for e in p.icu.cal if e['external_id']]; check(ours and len(p.icu.cal) == len(ours) + 1, 'week sent, own entry kept'); check(all(re.search(r'^- ', e['description']) for e in ours), 'workouts have steps'); await p.click('#detail [data-a=push]'); await p.wait_for_timeout(700); check(len([e for e in p.icu.cal if e['external_id']]) == len(ours), 'no doubles')
        c0 = len(p.icu.calls); await p.check('#c-push'); await p.wait_for_timeout(2600); check(await p.is_checked('#c-push'), 'keeps the watch up to date'); c1 = len(p.icu.calls); await p.wait_for_timeout(2500); check(len(p.icu.calls) == c1, 'no send loop'); check(all('testkey' not in c[2] for c in p.icu.calls), 'key never in an address'); check(not p.errs, f'sync errors {p.errs[:2]}')
        # A synced run that is deleted stays deleted
        await p.click('nav [data-t=progress]'); await p.click('[data-seg][data-v=runs]'); await p.click('#main [data-run]'); await p.click('[data-edit]'); await p.click('[data-a=delrun]'); await p.wait_for_timeout(100); await p.click('#main [data-a=sync]'); await p.wait_for_timeout(900); check(not any(x.get('rid') == 'i900' for x in (await saved(p))['runs']), 'deleted run stays deleted')
        # 5. Failures stay calm and say what to do
        for m, w in (('badkey', 'did not accept the key'), ('down', 'could not be reached'), ('weird', 'new format')):
            p = await page(b, 'closed', days=20, key=True, icu=m); await p.click('[data-a=setup]'); await p.click('#detail [data-a=sync]'); await p.wait_for_timeout(500); check(w in await p.inner_text('#detail [data-sync]'), f'{m}: {await p.inner_text("#detail [data-sync]")}'); check(not p.errs, f'{m} errors {p.errs[:2]}')
        await p.click('[data-a=report]'); await p.wait_for_timeout(100); rep = await p.evaluate('navigator.clipboard.readText()'); check('Version' in rep and 'testkey' not in rep and 'shape' in rep, 'problem report')
        # 6. Backup, restore, hostile backup, old Claude version, delete all
        p = await page(b, 'closed', days=60, key=True); await p.click('[data-a=setup]'); before = await saved(p)
        async with p.expect_download() as dl: await p.click('#detail [data-a=backup]')
        f = OUT + '/backup.json'; await (await dl.value).save_as(f); txt = open(f).read(); check('testkey' not in txt and json.loads(txt)['app'] == 'run-coach', 'backup leaves the key out'); await p.click('[data-a=wipe]'); await p.click('#yes'); await p.wait_for_timeout(200); check(await p.query_selector('#start') and await p.evaluate("localStorage.getItem('run-coach-key')") is None, 'everything deleted'); await fit(p, 'after wipe')
        await p.click('[data-a=restore]'); await shot(p, 'restore'); await p.set_input_files('#backup', f); await p.click('#yes'); await p.wait_for_timeout(300); after = await saved(p); check(len(after['runs']) == len(before['runs']) and len(after['days']) == len(before['days']) and after['settings']['goalMin'] == before['settings']['goalMin'] and after['settings']['hist'] == before['settings']['hist'], 'restore brings everything back'); check([{k: v for k, v in r.items() if v is not None and k not in ('labelId', 'sportType')} for r in before['runs']][5] == {k: v for k, v in after['runs'][5].items() if v is not None and v != []}, 'runs come back unchanged')
        bad = {'settings': {'units': '<b>', 'runs': 99, 'raceName': '<img src=x onerror=window.__xss=1>', 'done': True, 'goalMin': 'x', 'hist': {'days': {'__proto__': 1, '2027-02-01': ['<x>', 1, 1]}}}, 'runs': [{'id': '"><img src=x onerror=window.__xss=1>', 'date': '2027-02-20', 'km': 5, 'min': 40, 'type': '<img>', 'hr': '<b>', 'name': '<img src=x onerror=window.__xss=1>'}, {'date': 'x'}, None], 'days': [{'date': '2027-02-20', 'hrv': '<img>'}], 'checks': [{'date': '2027-02-20', 'ill': '<img>'}]}
        await p.click('[data-a=setup]'); await p.click('[data-a=restore]'); await p.fill('#paste', json.dumps(bad)); await p.click('[data-a=pasted]'); await p.click('#yes'); await p.wait_for_timeout(200)
        for t in ('plan', 'progress', 'coach', 'today'): await p.click(f'nav [data-t={t}]'); await p.wait_for_timeout(120)
        check(not await p.evaluate('window.__xss') and not p.errs, f'hostile backup is harmless {p.errs[:2]}'); await p.click('[data-a=setup]'); await p.click('[data-a=restore]'); await p.fill('#paste', 'nonsense'); await p.click('[data-a=pasted]'); check('not a Run coach backup' in await p.inner_text('#toast'), 'nonsense refused')
        # 7. Works offline once installed, and a new version takes over
        p = await page(b, 'iphone', days=20, sw=True); await p.evaluate('navigator.serviceWorker.ready.then(()=>1)'); await p.wait_for_timeout(500); await p.context.set_offline(True); await p.reload(); await p.wait_for_selector('#main .hero h1', timeout=5000); check(await p.evaluate('typeof Coach.plan') == 'function', 'opens offline'); await fit(p, 'offline'); await p.click('[data-a=setup]'); check('Setup' in await p.inner_text('#detail'), 'usable offline'); await p.context.set_offline(False)
        # 8. Sharing the state between two open copies, blocked storage, brief for another assistant
        p = await page(b, 'closed', days=30); q = await p.context.new_page(); await q.goto(URL); await q.wait_for_selector('#main .hero h1'); await q.click('[data-a=checkin]'); await q.click('[data-chk=pain][data-v="5"]'); await p.wait_for_timeout(300); check('No running today' in await p.inner_text('#main'), 'a second copy sees the change'); await p.click('nav [data-t=coach]'); await p.click('[data-a=brief]'); await p.wait_for_timeout(100); br = await p.evaluate('navigator.clipboard.readText()'); check('Next 7 days' in br and not re.search('undefined|NaN', br), 'training summary'); open(OUT + '/brief.txt', 'w').write(br)
        cx = await b.new_context(viewport={'width': 393, 'height': 740}); p = await cx.new_page(); p.errs = []; p.on('pageerror', lambda e: p.errs.append(str(e))); await p.add_init_script("Storage.prototype.setItem=function(){throw new DOMException('no','QuotaExceededError')}"); await p.goto(URL); await p.wait_for_selector('#start'); check('will not save' in await p.inner_text('#main'), 'blocked storage is announced'); check(not p.errs, f'blocked storage {p.errs[:2]}')
        cx = await b.new_context(viewport={'width': 393, 'height': 740}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 26_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.4 Mobile/15E148 Safari/604.1'); p = await cx.new_page(); p.errs = []; await p.goto(URL); await p.wait_for_selector('#start'); check('Home Screen first' in await p.inner_text('#main'), 'iPhone install steps'); await shot(p, 'iphone-start'); await fit(p, 'iphone start')
        await b.close()
    print(f'{len(fails)} problems'); sys.exit(1 if fails else 0)
asyncio.run(main())
