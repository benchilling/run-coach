// Run: node tests/finish-test.js   Getting everyone to the finish: missed long runs, the road check, skipped tests, doing too much, strength.
const C = require('../engine.js'), S = require('../strength.js'), assert = require('assert'); let n = 0; const ok = (c, m) => { n++; assert(c, m); };
const S0 = '2026-12-30', RACE = '2027-10-03', NV = C.thresholdFromEffort(5, 38), day = k => C.addDays(S0, k), longT = t => ['long', 'longhm'].includes(t);
const start = set => ({ today: S0, runs: [], days: [], checks: [], settings: { done: true, units: 'mi', runs: 4, longDay: 6, longestKm: 10, longestDate: S0, planStart: S0, raceDate: RACE, recoverySrc: 'coros', sex: 'x', hist: { weeks: {}, days: {} }, ...set } });
// Lives a season the way the app does: it keeps what was planned, and takes the first day offered for a missed long run if `take` is set.
function live(set, days, o = {}) {
  const st = start(set), log = { offers: 0, moved: 0, tests: 0, first: null, notes: {} }; let q = o.seed || 7; const R = () => (q = q * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 5; i++) R();
  for (let i = 0; i < days; i++) {
    st.today = day(i); let P = C.plan(st); const H = st.settings.hist.days, m = o.take && C.makeupFor(st, P);
    if (m) { log.offers++; for (const d of m.days) ok(d.date >= st.today && C.diff(d.date, m.from) <= 3, 'a missed long run moves three days at most'); st.settings.makeup = { from: m.from, to: m.days[0].date, km: m.km }; P = C.plan(st); ok(P.week.find(d => d.date === m.days[0].date)?.makeup, 'the day that was taken holds it'); }
    for (const t of P.week) if (!t.done && t.type !== 'rest') H[t.date] = [t.type, t.level || 1, +t.km.toFixed(1)]; else if (!t.done) delete H[t.date]; for (const k in H) if (C.diff(st.today, k) > 60) delete H[k];
    for (const x of P.notes) { const k = /falling behind/.test(x) ? 'behind' : /well past the planned/.test(x) ? 'over' : /training is going well/.test(x) ? 'praise' : /test was planned twice/.test(x) ? 'notest' : 'other'; log.notes[k] = (log.notes[k] || 0) + 1; if (k === 'behind') log.first ||= C.diff(RACE, st.today); }
    const w = P.today; if (w.type === 'rest') continue; if (['test', 'tuneup'].includes(w.type)) log.tests++; if (o.skip?.(w, R, i)) continue;
    if (w.makeup) {
      log.moved++; const near = st.runs.filter(r => C.diff(st.today, r.date) <= 30).map(r => r.km); ok(w.km <= Math.max(set.longestKm || 2, ...near) * 1.1 + 0.12, 'moved, and still inside the 10% limit');
      ok(!st.runs.some(r => (C.isKey(r) || C.isLong(r)) && C.diff(st.today, r.date) < 2), 'two days after anything hard'); ok(!P.week.some(d => d.date > st.today && C.diff(d.date, st.today) < 2 && C.isKey(d)), 'nothing hard the day after');
    }
    const easy = C.catOf(w) === 'easy', km = w.km * (o.x || 1), r = { id: 'r' + i, date: st.today, type: w.type, level: w.level, km, min: w.min * (o.x || 1), work: w.work, rpe: easy ? 3 : 6, done: C.S[w.type].kind === 'key' ? 100 : null }; if (w.type === 'test') Object.assign(r, { testMin: w.work, testKm: NV * w.work * 60 * 1.06 / 1000 }); st.runs.push(r);
  }
  const wk = {}; for (const r of st.runs) { const k = C.weekStart(r.date, 0); wk[k] = (wk[k] || 0) + 1; } ok(Math.max(...Object.values(wk)) <= (set.runs || 4), 'no week gains a run'); log.long = Math.max(...st.runs.map(r => r.km)); log.st = st; return log;
}
const N = C.diff(RACE, S0), fresh = { longestKm: 0, runs: 3 };
// 1. A busy beginner gets there more often when missed long runs can move
{ let a = 0, b = 0; for (const seed of [7919, 15838, 31676]) { const skip = (w, R) => R() < 0.25, off = live(fresh, N, { seed, skip }), on = live(fresh, N, { seed, skip, take: 1 }); a += off.long; b += on.long; ok(on.moved > 0, 'long runs were moved'); } ok(b > a * 1.2, `longer long runs: ${b.toFixed(1)} against ${a.toFixed(1)}`); }
// 2. The road check speaks months ahead, and stays quiet for someone who keeps to the plan
{ const half = live(fresh, 150, { skip: (w, R, i) => longT(w.type) && Math.floor(i / 7) % 2 === 0 }); ok(half.first > 120, 'told early: ' + half.first + ' days before the race'); ok(!live(fresh, N).notes.behind, 'no false alarm for a new runner who keeps going'); }
// 3. Two skipped tests are enough, until the runner asks for one
{ const noTest = w => ['test', 'tuneup'].includes(w.type), x = live({ goalMin: 9 * C.HALF / C.KM_MI, age: 30 }, 90, { skip: noTest }); ok(x.tests <= 4 && x.notes.notest, 'the plan stops asking: ' + x.tests); const P = C.plan(x.st); ok(P.noTest && P.weeks[0].days.every(d => d.type !== 'test'), 'none this week'); const Q = C.plan({ ...x.st, settings: { ...x.st.settings, testOn: x.st.today } }); ok(!Q.noTest && Q.weeks.slice(0, 3).some(w => w.days.some(d => d.type === 'test')), 'and it comes back when asked for'); }
// 4. Always doing more is told, not praised
{ const x = live({ effortKm: 10, effortMin: 62, effortDate: S0, hrmax: 190 }, 120, { x: 1.25 }); ok(x.notes.over > 60 && !x.notes.praise, JSON.stringify(x.notes)); const y = live({ effortKm: 10, effortMin: 62, effortDate: S0, hrmax: 190 }, 60); ok(!y.notes.over, 'keeping to the plan is never called too much'); }
// 5. A move is refused when it would not be safe
{ const x = live(fresh, 67, { skip: (w, R, i) => longT(w.type) && i > 62 }), at = k => ({ ...x.st, today: day(k), settings: { ...x.st.settings } }); const sun = [64, 65, 66, 67].map(at).find(s => C.makeupFor(s, C.plan(s))); ok(sun, 'offered after a missed Saturday'); const m = C.makeupFor(sun, C.plan(sun));
  const sick = (why, to) => ({ ...sun, settings: { ...sun.settings, off: [{ from: C.addDays(sun.today, -1), to, why }] } }), hurt = sick('hurt', null), back = sick('ill', C.addDays(sun.today, -1)); ok(!C.makeupFor(hurt, C.plan(hurt)), 'not while injured'); ok(!C.makeupFor(back, C.plan(back)), 'nor right after');
  const s = { ...sun, settings: { ...sun.settings, makeup: { from: m.from, to: null, km: m.km } } }; ok(!C.makeupFor(s, C.plan(s)), 'let go means let go'); const sat = { ...sun, settings: { ...sun.settings, days: [2, 4, 6] } }; ok((C.makeupFor(sat, C.plan(sat))?.days || []).every(d => [2, 4, 6].includes(C.at(d.date).getDay())), 'only on days the runner chose');
  for (const bad of [{}, { from: 'x', to: 'y', km: 'z' }, { from: day(60), to: day(90), km: 400 }]) { const P = C.plan({ ...sun, settings: { ...sun.settings, makeup: bad } }); ok(P.week.every(d => isFinite(d.km)), 'a damaged entry changes nothing'); } }
// 6. Run-walk days have their own small idea, and the same time and effort
{ const P = C.plan(start({ longestKm: 0 })), d = P.weeks.slice(0, 4).flatMap(w => w.days).filter(x => /walk/.test(x.title)); ok(d.length > 8 && new Set(d.map(x => x.title)).size > 8, 'variety'); ok(d.every((x, i) => !i || x.title !== d[i - 1].title), 'never the same twice running'); ok(d.every(x => x.cat === 'easy' && /^Run \d/.test(x.blocks[0].label)), 'the run itself is the same'); }
// 7. Strength
{ for (const X of Object.values(S.SETS)) { ok(X.moves.length === 4 && X.moves.every(m => S.MOVES[m].how && S.MOVES[m].dose), X.name); for (const m of X.moves) ok(!/NaN|undefined/.test(S.picture(m)) && S.picture(m).includes('<circle'), 'drawn: ' + m); }
  const t = S.tidy({ '2027-01-04': ['bridge', 'plank', 'step', 'step', 'nope'], '2027-01-05': ['bridge'], '2020-01-01': ['bridge'], junk: 3, '2027-01-06': 'x' }, '2027-01-08', C.diff); ok(JSON.stringify(t) === '{"2027-01-04":["bridge","plank","step"],"2027-01-05":["bridge"]}', JSON.stringify(t)); ok(S.count(t, '2027-01-04', '2027-01-10') === 1, 'one session'); ok(S.count(null, 'a', 'b') === 0 && S.count({}, 'a', 'b') === 0, 'nothing yet'); }
console.log(n + ' checks on reaching the finish passed');
