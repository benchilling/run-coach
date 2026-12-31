# python3 tests/keep-test.py [outdir]   Progress is never lost: updates over real saved data, a new phone, a deleted app, two phones, a bad connection.
# tests/saved/ holds training exactly as published versions stored it. Add a file whenever a version stores something new, and never edit an old one.
import asyncio, base64, datetime, functools, glob, http.server, json, os, re, shutil, subprocess, sys, tempfile, threading, urllib.parse, urllib.request
from playwright.async_api import async_playwright
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/coach-shots'; os.makedirs(OUT, exist_ok=True)
CHROME = os.environ.get('CHROME') or shutil.which('google-chrome') or shutil.which('chromium') or '/usr/bin/google-chrome'
SEALED = ['--proxy-server=direct://', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']   # nothing a test does can reach the real Firebase, also when a service worker or a proxy is in the way
EMU = os.environ.get('FIRESTORE')   # host:port of a Firestore emulator that runs tools/crew/firestore.rules, to test the real rules too
fails = []
def check(c, m):
    if not c: fails.append(m); print('FAIL', m)
class Site(http.server.SimpleHTTPRequestHandler):
    root = HERE
    def __init__(s, *a, **k): super().__init__(*a, directory=Site.root, **k)
    def log_message(s, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Site); threading.Thread(target=srv.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{srv.server_port}/'
DAY = datetime.datetime(2027, 1, 29, 23, tzinfo=datetime.timezone.utc)
class Cloud:
    """A pretend Firebase: sign-in, and documents in memory or in the emulator."""
    def __init__(s): s.users = {}; s.docs = {}; s.mode = 'ok'; s.mails = []; s.writes = 0; s.dead = set()
    def ident(s, uid): e = lambda x: base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('='); return e({'alg': 'none', 'typ': 'JWT'}) + '.' + e({'sub': uid, 'user_id': uid, 'aud': 'larpmax-e4632', 'iss': 'https://securetoken.google.com/larpmax-e4632', 'iat': 1, 'exp': 4102444800, 'firebase': {'sign_in_provider': 'password', 'identities': {}}}) + '.'
    async def __call__(s, route):
        q = route.request; u = urllib.parse.urlparse(q.url); H = {'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,content-type', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,DELETE,OPTIONS'}
        async def J(x, st=200): await route.fulfill(status=st, headers=H, content_type='application/json', body=json.dumps(x))
        bad = lambda m, st=400: J({'error': {'message': m}}, st)
        if q.method == 'OPTIONS': return await route.fulfill(status=204, headers=H)
        if s.mode == 'down': return await route.abort()
        if 'securetoken' in u.hostname: r = urllib.parse.parse_qs(q.post_data)['refresh_token'][0]; return await (bad('TOKEN_EXPIRED') if r in s.dead else J({'id_token': s.ident(r[2:]), 'refresh_token': r, 'expires_in': '3600'}))
        if 'identitytoolkit' in u.hostname:
            b = json.loads(q.post_data); k = u.path.split(':')[1]; e = b.get('email', '').lower()
            if s.mode == 'shut': return await bad('OPERATION_NOT_ALLOWED')
            ok = lambda uid: J({'localId': uid, 'idToken': s.ident(uid), 'refreshToken': 'r-' + uid, 'expiresIn': '3600'})
            if k == 'signUp':
                if e in s.users: return await bad('EMAIL_EXISTS')
                s.users[e] = [b['password'], f'user{len(s.users)}']; return await ok(s.users[e][1])
            if k == 'signInWithPassword': return await (ok(s.users[e][1]) if s.users.get(e, [0])[0] == b['password'] else bad('INVALID_LOGIN_CREDENTIALS'))
            if k == 'sendOobCode': s.mails.append(e); return await J({})
            if k == 'delete': s.users.clear(); return await J({})
        if s.mode == 'no': return await bad('denied', 403)
        if q.method == 'POST': s.writes += 1
        if EMU:
            def go():
                r = urllib.request.Request(f'http://{EMU}{u.path}?{u.query}', q.post_data.encode() if q.post_data else None, {'Authorization': q.headers.get('authorization', ''), 'Content-Type': 'application/json'}, method=q.method)
                try: return urllib.request.urlopen(r).read(), 200
                except urllib.error.HTTPError as e: return e.read(), e.code
            body, st = await asyncio.to_thread(go)
            if st != 200: print('emulator', st, body[:300])
            return await route.fulfill(status=st, headers=H, content_type='application/json', body=body)
        P = u.path.split('/v1/')[1]
        if P.endswith(':commit'):
            for w in json.loads(q.post_data)['writes']:
                if 'delete' in w: s.docs.pop(w['delete'], None)
                else: s.docs[w['update']['name']] = w['update']['fields']
            return await J({})
        if P in s.docs: return await J({'name': P, 'fields': s.docs[P]})
        mask = urllib.parse.parse_qs(u.query).get('mask.fieldPaths'); return await J({'documents': [{'name': k, 'fields': {a: b for a, b in f.items() if a in mask}} for k, f in s.docs.items() if k.startswith(P + '/')]} if any(k.startswith(P + '/') for k in s.docs) else {})
async def phone(b, cloud=None, data=None, extra=None, sw=False, ua=None, day=DAY, size=(393, 740)):
    cx = await b.new_context(viewport={'width': size[0], 'height': size[1]}, timezone_id='America/Los_Angeles', service_workers='allow' if sw else 'block', user_agent=ua, permissions=['clipboard-read', 'clipboard-write'])
    if not sw: await cx.route(re.compile('^https://'), cloud or (lambda r: r.abort())); await cx.route(re.compile('intervals.icu|open-meteo'), lambda r: r.abort())
    p = await opened(cx, day)
    if data: await p.evaluate("([d,e])=>{localStorage.setItem('run-coach-v1',d);for(const k in e)localStorage.setItem(k,e[k])}", [data if isinstance(data, str) else json.dumps(data), extra or {}]); await again(p)
    return p
async def opened(cx, day=DAY, hash=''):
    p = await cx.new_page(); p.set_default_timeout(6000); p.errs = []; p.on('pageerror', lambda e: p.errs.append(str(e))); await p.clock.install(time=day); await p.clock.resume(); await p.goto(URL + hash); await p.wait_for_selector('#main .hero h1, #start'); return p
async def again(p): await p.reload(); await p.wait_for_selector('#main .hero h1, #start')
saved = lambda p, k='run-coach-v1': p.evaluate(f"JSON.parse(localStorage.getItem('{k}'))")
def kept(a, b, what, strict=True):
    a, b = ({**x, 'runs': [{k: v for k, v in r.items() if v not in (None, []) and k not in ('labelId', 'sportType')} for r in x['runs']]} for x in (a, b))
    for k in ('runs', 'days', 'checks'): check(a[k] == b[k] if strict else {x['id'] for x in a[k]} <= {x['id'] for x in b[k]}, f'{what}: {k} {len(a[k])} -> {len(b[k])} {[(x, y) for x, y in zip(a[k], b[k]) if x != y][:1]}')
    # The plan's own notes about this week may grow. Every answer must stay.
    for k, v in a['settings'].items():
        w = b['settings'].get(k)
        if k == 'hist': check(set(v['weeks']) <= set(w['weeks']), f'{what}: past weeks')
        elif k not in ('seen', 'lastSync', 'autoPush'): check(v == w or v is None, f'{what}: setting {k} {v} -> {w}')
async def sign(p, email, pw, new=False):
    await p.fill('#sf-email', email); await p.fill('#sf-pw', pw); await p.click(f'#safef [value={"new" if new else "in"}]')
async def wide(p, name): check(await p.evaluate("document.documentElement.scrollWidth<=innerWidth+1&&[...document.querySelectorAll('#detail button,#detail input,#main button')].every(e=>{const r=e.getBoundingClientRect();return !r.width||r.right<=innerWidth+1&&r.left>=-1})"), name + ': fits')
async def updates(b):
    ME = {'run-coach-key': 'testkey1234567890', 'run-coach-me': '{"name":"Maya","photo":""}', 'run-coach-crew': '{"code":"ABCDEFGHJKLM","uid":"u1","refresh":"r1"}', 'run-coach-version': '0'}
    for f in sorted(glob.glob(HERE + '/tests/saved/*.json')):
        n = os.path.basename(f)[:-5]; raw = open(f).read(); a = json.loads(raw); p = await phone(b, data=raw, extra=ME); await p.wait_for_timeout(1900); kept(a, await saved(p), n + ' opens'); check(not await p.query_selector('#start') and not p.errs, f'{n}: the plan opens {p.errs[:2]}'); check((await saved(p, 'run-coach-v1-prev'))['raw'] == raw, n + ': a copy from before the update')
        check(all([await p.evaluate(f"localStorage.getItem('{k}')") for k in ('run-coach-key', 'run-coach-me')]), n + ': watch and profile stay')
        # The copy from before the update can be put back
        await p.evaluate("(()=>{const x=JSON.parse(localStorage['run-coach-v1']);x.runs=x.runs.slice(0,2);localStorage['run-coach-v1']=JSON.stringify(x)})()"); await again(p); await p.click('[data-a=setup]'); await p.click('[data-a=restore]'); await p.click('[data-a=prev]'); await p.click('#yes'); await p.wait_for_timeout(200); kept(a, await saved(p), n + ' put back', strict=False); await p.context.close()
    # A real update: the service worker swaps this version for a newer one on a phone with training
    d = tempfile.mkdtemp(); shutil.copytree(HERE, d + '/v', ignore=shutil.ignore_patterns('.git', 'tests')); e = d + '/v/engine.js'; t = open(e).read(); open(e, 'w').write(re.sub(r"VERSION = '[^']+'", "VERSION = '99.0'", t, count=1)); subprocess.check_call(['node', d + '/v/tools/build.js'], stdout=subprocess.DEVNULL)
    raw = open(HERE + '/tests/saved/4.0.json').read(); p = await phone(b, data=raw, extra=ME, sw=True); await p.evaluate('navigator.serviceWorker.ready.then(()=>1)'); await p.wait_for_timeout(1800); cx = p.context; await p.close(); Site.root = d + '/v'
    for _ in range(6):
        p = await opened(cx); await p.wait_for_timeout(1500)
        if await p.evaluate('Coach.VERSION') == '99.0': break
        await p.close()
    check(await p.evaluate('Coach.VERSION') == '99.0', 'the newer version is installed'); kept(json.loads(raw), await saved(p), 'after a real update'); check((await saved(p, 'run-coach-crew'))['uid'] == 'u1' and (await saved(p, 'run-coach-me'))['name'] == 'Maya', 'the crew profile survives an update'); await cx.close(); Site.root = HERE; shutil.rmtree(d)
async def backup(b):
    c = Cloud(); raw = json.loads(open(HERE + '/tests/saved/4.0.json').read()); face = 'data:image/jpeg;base64,AAAA'; extra = {'run-coach-key': 'testkey1234567890', 'run-coach-me': json.dumps({'name': 'Maya', 'photo': face}), 'run-coach-crew': json.dumps({'code': 'ABCDEFGHJKLM', 'uid': 'u1', 'refresh': 'x1', 'sig': 'x', 'sent': 0})}
    p = await phone(b, c, raw, extra); await p.wait_for_timeout(1800); check(not c.writes and not c.users, 'nothing goes online before a yes'); await p.click('[data-a=setup]'); await p.click('#detail [data-a=safe]'); await wide(p, 'backup page'); await p.screenshot(path=OUT + '/safe-off.png', full_page=True); t = await p.inner_text('#detail'); check('heart rate' in t and 'pain' in t and 'could open them' in t, 'says what goes online and who could see it')
    await sign(p, 'maya@example.com', 'short', True); await p.wait_for_timeout(100); check('8 characters' in await p.inner_text('#toast') and not c.users, 'a short password')
    c.mode = 'shut'; await sign(p, 'maya@example.com', 'long enough', True); await p.wait_for_timeout(300); check('not switched on' in await p.inner_text('#toast'), 'before the owner switches it on'); c.mode = 'ok'
    await sign(p, 'maya@example.com', 'long enough', True); await p.wait_for_selector('[data-a=saferun]'); await p.wait_for_timeout(300); check('Last saved' in await p.inner_text('#detail'), 'backed up: ' + await p.inner_text('#detail')); await wide(p, 'backup on'); await p.screenshot(path=OUT + '/safe-on.png', full_page=True); s = await p.evaluate('JSON.stringify(localStorage)'); check('long enough' not in s, 'the password is not kept')
    if not EMU: check(len(c.docs) == 2 and 'testkey' not in json.dumps([base64.b64encode(__import__('gzip').decompress(base64.b64decode(f['z']['stringValue'][1:]))).decode() for f in c.docs.values()]), 'two copies'); z = json.loads(__import__('gzip').decompress(base64.b64decode(list(c.docs.values())[0]['z']['stringValue'][1:]))); check('testkey' not in json.dumps(z), 'the watch key is never sent')
    first = await saved(p); w0 = c.writes; await again(p); await p.wait_for_timeout(2600); check(c.writes == w0, 'nothing new, nothing sent')
    # A new phone, or the app deleted and installed again
    q = await phone(b, c); await q.click('[data-a=safe]'); await wide(q, 'sign in on a new phone'); await sign(q, 'maya@example.com', 'wrong pass'); await q.wait_for_timeout(300); check('do not match' in await q.inner_text('#toast'), 'a wrong password'); await q.click('[data-a=forgotpw]'); await q.wait_for_timeout(200); check(c.mails == ['maya@example.com'], 'a reset email')
    await sign(q, 'maya@example.com', 'long enough'); await q.wait_for_selector('[data-a=saferun]'); await q.wait_for_timeout(300); got = await saved(q); kept(first, got, 'new phone'); m = await saved(q, 'run-coach-me'); k = await saved(q, 'run-coach-crew'); check(m['name'] == 'Maya' and m['photo'] == face and k['code'] == 'ABCDEFGHJKLM' and k['uid'] == 'u1', f'name, photo and crew come back {m} {k}'); await q.click('#detail .x'); check(await q.query_selector('#main .hero h1') and not await q.query_selector('#start') and not q.errs, f'the plan is back {q.errs}')
    # Set up again by mistake, one run logged, then signed in: both are kept
    fresh = {'settings': {'done': True, 'units': 'mi', 'runs': 3, 'longDay': 6, 'planStart': '2027-01-29', 'raceDate': '2027-10-03'}, 'runs': [{'id': 'm-1', 'date': '2027-01-29', 'type': 'easy', 'level': 1, 'km': 21, 'min': 160, 'src': 'manual'}], 'days': [], 'checks': []}
    r = await phone(b, c, fresh); await r.click('[data-a=setup]'); await r.click('#detail [data-a=safe]'); await sign(r, 'maya@example.com', 'any password', True); await r.wait_for_timeout(300); check('already has a backup' in await r.inner_text('#toast'), 'that email is taken'); await sign(r, 'maya@example.com', 'long enough'); await r.wait_for_selector('[data-a=saferun]'); await r.wait_for_timeout(300); x = await saved(r); check(len(x['runs']) == len(first['runs']) + 1 and x['settings']['planStart'] == first['settings']['planStart'], f'both sets of runs and the old plan {len(x["runs"])}')
    # The first phone was offline meanwhile, logs a run, and must not overwrite the other one
    c.mode = 'down'; await p.evaluate("(()=>{const k='run-coach-v1',x=JSON.parse(localStorage[k]);x.runs.push({id:'m-2',date:'2027-01-28',type:'easy',level:1,km:33,min:250,src:'manual'});localStorage[k]=JSON.stringify(x)})()"); await again(p); await p.wait_for_timeout(2600); check(len((await saved(p))['runs']) == len(first['runs']) + 1, 'offline keeps everything'); c.mode = 'ok'
    await again(p); await p.wait_for_timeout(3000); y = {z['id'] for z in (await saved(p))['runs']}; check({'m-1', 'm-2'} <= y, 'two phones: both runs'); await again(r); await r.wait_for_timeout(3000); await r.click('[data-a=setup]'); await r.click('#detail [data-a=safe]'); await r.click('[data-a=saferun]'); await r.wait_for_timeout(600); check({'m-1', 'm-2'} <= {z['id'] for z in (await saved(r))['runs']}, 'and on the other phone')
    # A sign-in that ran out, and a refusal, are told and lose nothing
    c.dead.add('r-user0'); await p.evaluate("(()=>{const k='run-coach-v1',x=JSON.parse(localStorage[k]);x.settings.hrmax=188;localStorage[k]=JSON.stringify(x)})()"); await again(p); await p.wait_for_timeout(2600); check('Sign in to your backup again' in await p.inner_text('#main'), 'told to sign in again'); c.dead.clear(); await p.click('#main [data-a=safe]'); await sign(p, 'maya@example.com', 'long enough'); await p.wait_for_timeout(700); check((await saved(p))['settings']['hrmax'] == 188 and 'Last saved' in await p.inner_text('#detail'), 'and goes on from there')
    c.mode = 'no'; await p.click('[data-a=saferun]'); await p.wait_for_timeout(500); check('did not accept' in await p.inner_text('#detail'), 'a refusal is told'); c.mode = 'ok'
    # Delete all on the phone leaves the backup, and deleting the backup leaves the phone
    await r.click('#detail .x'); await r.click('[data-a=setup]'); await r.click('[data-a=wipe]'); check('online backup stays' in await r.inner_text('#sheet'), 'wipe says so'); await r.click('#yes'); await r.wait_for_timeout(300); check(await r.query_selector('#start') and not await r.evaluate("localStorage.getItem('run-coach-safe')"), 'signed out'); await r.click('[data-a=safe]'); await sign(r, 'maya@example.com', 'long enough'); await r.wait_for_selector('[data-a=saferun]'); await r.wait_for_timeout(300); check({'m-1', 'm-2'} <= {z['id'] for z in (await saved(r))['runs']}, 'back after delete all')
    n = len((await saved(p))['runs']); await p.click('[data-a=safedel]'); await p.click('#yes'); await p.wait_for_selector('#safef'); await p.wait_for_timeout(200); check(not c.docs and not c.users and len((await saved(p))['runs']) == n, 'the online copies are gone, the phone keeps its training'); check(not p.errs and not r.errs, f'errors {p.errs[:2]} {r.errs[:2]}')
async def iphone(b):
    ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'; p = await phone(b, ua=ua); check('Already set up?' in await p.inner_text('#start'), 'Safari says where the progress is'); q = await opened(p.context, hash='#crew=ABCD-EFGH-JKLM'); await q.wait_for_selector('#sheet[open]'); t = await q.inner_text('#sheet'); check('Do not set it up again here' in t and 'Set up your plan first' not in t, 'an invite never asks an iPhone runner to start over'); await q.screenshot(path=OUT + '/invite-iphone.png')
async def main():
    async with async_playwright() as pw:
        b = await pw.chromium.launch(executable_path=CHROME, args=SEALED); await asyncio.gather(backup(b), iphone(b)); await updates(b); await b.close()
    print(f'{len(fails)} problems'); sys.exit(1 if fails else 0)
asyncio.run(main())
