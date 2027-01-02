// node tests/vault-test.js   The online backup: nothing is lost when two copies meet, and packing gives back every letter.
const V = require('../vault.js'), { execFileSync } = require('child_process'); let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error('FAIL ' + m); } };
const fx = d => { const { settings, runs, days, checks } = JSON.parse(execFileSync('node', [__dirname + '/fixture.js', String(d)])); return { settings, runs, days, checks }; }, ids = a => a.map(x => x.id).sort().join(), J = JSON.stringify, copy = x => JSON.parse(J(x));
(async () => {
  const big = fx(280), t = J({ ...big, note: 'Zoë 🐦 ' + 'x'.repeat(9000) }), z = await V.pack(t); ok(await V.unpack(z) === t, 'gzip and back'); ok(z.length < t.length, 'smaller');
  const CS = globalThis.CompressionStream; delete globalThis.CompressionStream; const p = await V.pack(t); ok(p[0] === 'j' && await V.unpack(p) === t, 'an old phone without gzip'); globalThis.CompressionStream = CS;
  { const p = fx(20), o = copy(p); p.settings.hist.fc = { '2027-01-02': ['easy', 470, 510, 149] }; o.settings.hist.fc = { '2027-01-05': ['long', 480, 520, 0] }; ok(Object.keys(V.join(p, o).settings.hist.fc).length === 2 && !('fc' in V.join(fx(20), fx(20)).settings.hist), 'forecasts of both phones are kept'); }
  const a = fx(60), same = V.join(a, copy(a)); ok(ids(same.runs) === ids(a.runs) && ids(same.days) === ids(a.days) && ids(same.checks) === ids(a.checks) && J(same.settings.hist) === J(a.settings.hist), 'a copy of itself changes nothing');
  const empty = { settings: { units: 'mi' }, runs: [], days: [], checks: [] }; for (const [x, y] of [[empty, a], [a, empty]]) { const j = V.join(x, y); ok(ids(j.runs) === ids(a.runs) && j.settings.done && j.settings.planStart === a.settings.planStart && j.settings.goalMin === a.settings.goalMin, 'an empty phone never wins'); }
  // Set up again in the Home Screen app with one new run, then the old copy arrives.
  const again = { settings: { done: true, units: 'mi', planStart: '2027-02-27', raceDate: '2027-10-03' }, runs: [{ id: 'm-new', date: '2027-02-27', km: 5, min: 35, type: 'easy' }], days: [], checks: [] };
  for (const [x, y] of [[again, a], [a, again]]) { const j = V.join(x, y); ok(j.runs.length === a.runs.length + 1 && j.runs.some(r => r.id === 'm-new') && j.settings.planStart === a.settings.planStart, 'the old plan and every run of both'); }
  const b = copy(a); b.runs = b.runs.slice(3); a.runs = a.runs.slice(0, -4); const all = new Set([...a.runs, ...b.runs].map(r => r.id)); ok(V.join(a, b).runs.length === all.size && new Set(V.join(b, a).runs.map(r => r.id)).size === all.size, 'runs from both, once each');
  const twin = copy(a); twin.runs[0].id = 'other'; ok(V.join(a, twin).runs.length === a.runs.length, 'the same run under two names is one run');
  const cut = copy(a), g = a.runs[0].id; cut.runs = cut.runs.slice(1); cut.settings.gone = [g]; ok(!V.join(a, cut).runs.some(r => r.id === g) && !V.join(cut, a).runs.some(r => r.id === g), 'a watch run that was deleted stays deleted');
  ok(V.slots('2026-12-31').join() === 'd4,m12' && V.slots('2027-01-03').join() === 'd0,m01', 'one copy a weekday and one a month');
  console.log(`${n - bad} of ${n} online backup checks passed`); process.exit(bad ? 1 : 0);
})();
