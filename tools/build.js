// node tools/build.js          writes sw.js for the current files. Run it after every change.
// node tools/build.js --check  fails if sw.js does not match the files (used before publishing).
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..');
const FILES = ['index.html', 'engine.js', 'sync.js', 'files.js', 'recap.js', 'world.js', 'weather.js', 'forecast.js', 'strength.js', 'crew.js', 'vault.js', 'voice/index.js', 'guide.js', 'record.js', 'live.js', 'charts.js', 'charts.css', 'app.js', 'manifest.webmanifest', 'fonts/fonts.css', ...fs.readdirSync(path.join(root, 'fonts')).filter(f => f.endsWith('.woff2')).sort().map(f => 'fonts/' + f), 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
const sum = f => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex'), LIST = [['./', sum('index.html')], ...FILES.map(f => [f, sum(f)])], h = crypto.createHash('sha256').update(JSON.stringify(LIST));
const sw = `// Written by tools/build.js. Do not edit by hand.
const CACHE = 'run-coach-${h.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify(LIST)};
// The whole version is stored before it is used, so an update is all or nothing and the app works offline.
// Every file must match its fingerprint. A half published update is refused, the old version stays, and the phone tries again later.
const take = async (c, [f, want]) => {
  const r = await fetch(new Request(f, { cache: 'reload' })), b = await r.clone().arrayBuffer(), got = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join('');
  if (!r.ok || got !== want) throw Error('not the published version of ' + f); await c.put(f, r);
};
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => take(c, f)))).then(() => skipWaiting(), async e => { await caches.delete(CACHE); throw e; })));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('run-coach-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
`;
const out = path.join(root, 'sw.js'); if (process.argv.includes('--check')) { if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== sw) { console.error('sw.js is out of date. Run: node tools/build.js'); process.exit(1); } console.log('sw.js matches'); } else { fs.writeFileSync(out, sw); console.log('sw.js written for ' + FILES.length + ' files'); }
