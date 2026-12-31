// node tools/build.js          writes sw.js for the current files. Run it after every change.
// node tools/build.js --check  fails if sw.js does not match the files (used before publishing).
const fs = require('fs'), path = require('path'), crypto = require('crypto'), root = path.join(__dirname, '..');
const FILES = ['index.html', 'engine.js', 'sync.js', 'charts.js', 'charts.css', 'app.js', 'manifest.webmanifest', 'fonts/fonts.css', ...fs.readdirSync(path.join(root, 'fonts')).filter(f => f.endsWith('.woff2')).sort().map(f => 'fonts/' + f), 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png'];
const h = crypto.createHash('sha256'); for (const f of FILES) h.update(f).update(fs.readFileSync(path.join(root, f)));
const sw = `// Written by tools/build.js. Do not edit by hand.
const CACHE = 'run-coach-${h.digest('hex').slice(0, 12)}', FILES = ${JSON.stringify(['./', ...FILES])};
// The whole version is stored before it is used, so an update is all or nothing and the app works offline.
addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('run-coach-') && k !== CACHE).map(k => caches.delete(k)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(registration.scope)) return;
  e.respondWith(caches.open(CACHE).then(c => c.match(e.request.mode === 'navigate' ? './' : e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
`;
const out = path.join(root, 'sw.js'); if (process.argv.includes('--check')) { if (!fs.existsSync(out) || fs.readFileSync(out, 'utf8') !== sw) { console.error('sw.js is out of date. Run: node tools/build.js'); process.exit(1); } console.log('sw.js matches'); } else { fs.writeFileSync(out, sw); console.log('sw.js written for ' + FILES.length + ' files'); }
