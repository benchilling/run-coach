// Stages, the leaderboard, and what may be shared. Run: node tests/crew-test.js
const C = require('../engine.js'), Crew = require('../crew.js'), { execFileSync } = require('child_process'); let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.error('FAIL ' + m); } };
const load = d => JSON.parse(execFileSync('node', [__dirname + '/fixture.js', String(d)], { maxBuffer: 1e8 })), weeksOf = (s, P) => C.series(s, P).weeks.map(w => ({ ...w, n: P.phase.total - w.w })).filter(w => w.w >= 0 && w.n >= 1), go = s => { const P = C.plan(s); return Crew.stages(s, P, weeksOf(s, P)); };
for (const d of [0, 1, 20, 41, 96, 200, 270, 276]) {
  const s = load(d), G = go(s), all = G.weeks.flatMap(w => w.stages), days = new Set(s.runs.filter(r => r.date >= s.settings.planStart).map(r => r.date)).size;
  ok(all.every((x, i) => x.n === i + 1), `day ${d}: numbered without gaps`); ok(all.every((x, i) => !i || x.date > all[i - 1].date), `day ${d}: in order`); ok(all.findIndex(x => !x.done) === -1 || all.slice(all.findIndex(x => !x.done)).every(x => !x.done), `day ${d}: done stages come first`);
  ok(G.done === days && G.total === all.length, `day ${d}: one stage for each day with a run, ${G.done} of ${days}`); ok(all[all.length - 1].day?.type === 'race', `day ${d}: the race is the last stage`);
}
{ // Missed runs cost nothing, extra runs earn nothing
  const s = load(41), a = go(s), P = C.plan(s), w = P.weeks[0]; s.settings.hist.weeks[w.start] = [20, 8, 4]; const b = go(s); ok(b.done === a.done, 'a stored week changes nothing done');
  const last = weeksOf(s, P).filter(x => x.past).pop(), end = C.addDays(last.start, 6), had = new Set(s.runs.filter(r => r.date >= last.start && r.date <= end).map(r => r.date)); s.settings.hist.weeks[last.start] = [20, 8, had.size]; const base = go(s).done;
  for (let i = 0; i < 7; i++) s.runs.push({ id: 'x' + i, date: C.addDays(last.start, i), type: 'easy', level: 1, km: 3, min: 20 }); ok(go(s).done === base, 'a run on every day of a week earns no more than its plan');
  const t = load(41), k = t.runs.length, gone = t.runs.pop(); ok(go(t).done === a.done - 1 && t.runs.length === k - 1 && gone, 'a missed run takes away only itself');
  const twice = load(41); twice.runs.push({ ...twice.runs[twice.runs.length - 1], id: 'tw' }); ok(go(twice).done === a.done, 'two runs on one day are one stage');
}
const R = Crew.rank([{ name: 'B', done: 3 }, { name: 'A', done: 3 }, { name: 'C', done: 9 }, { name: 'D', done: 0 }]); ok(R.map(r => r.name + r.place).join() === 'C1,A2,B2,D4', 'equal stages share a place');
ok(Crew.code('abcd-efgh jklm') === 'ABCDEFGHJKLM' && !Crew.code('ABCD') && !Crew.code('ABCDEFGHIJKL') && !Crew.code(null), 'codes'); const cs = new Set(Array.from({ length: 200 }, Crew.newCode)); ok(cs.size === 200 && [...cs].every(c => Crew.code(c) === c && /^[A-HJ-NP-Z2-9]{12}$/.test(c)), 'new codes fit the rules');
ok(Crew.photo('data:image/jpeg;base64,AAAA') && !Crew.photo('data:image/svg+xml;base64,AAAA') && !Crew.photo('https://x.y/z.jpg') && !Crew.photo('data:image/jpeg;base64,A" onerror="x') && !Crew.photo('data:image/jpeg;base64,' + 'A'.repeat(41000)), 'photos'); ok(Crew.name('  A\u202eb \n c  ') === 'Ab c' && Crew.name('x'.repeat(40)).length === 24, 'names');
(async () => { // Only four things are sent, and what comes back is cleaned
  const seen = []; Crew.CFG.project = 'p'; Crew.CFG.key = 'k'; globalThis.fetch = async (u, o) => { seen.push([u, o]); return { ok: true, status: 200, json: async () => u.includes('signUp') ? { localId: 'u1', idToken: 't', refreshToken: 'r', expiresIn: '3600' } : { documents: [{ name: 'a/b/u2', updateTime: new Date().toISOString(), fields: { name: { stringValue: 'Al' }, done: { integerValue: '99999' }, total: { stringValue: 'x' }, photo: { stringValue: 'javascript:1' } } }, { name: 'a/u3', updateTime: '2020-01-01T00:00:00Z', fields: { name: { stringValue: 'Old' } } }, { name: 'a/u4' }] } }; };
  const me = {}; await Crew.send(me, 'ABCDEFGHJKLM', { name: 'Me', done: 3, total: 9, photo: 'bad', hr: 150, pain: 4 }); ok(Object.keys(JSON.parse(seen[1][1].body).fields).sort().join() === 'done,name,total' && me.uid === 'u1', 'nothing else is sent'); const l = await Crew.list(me, 'ABCDEFGHJKLM'); ok(l.length === 1 && l[0].done === 500 && l[0].total === 0 && !l[0].photo && l[0].id === 'u2', 'what others wrote is cleaned');
  console.log(`${n - bad} of ${n} checks passed`); process.exit(bad ? 1 : 0);
})();
