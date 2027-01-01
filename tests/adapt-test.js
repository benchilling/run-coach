// Run: node tests/adapt-test.js   Paces and weeks follow the runner's own results, in both directions, inside the limits.
const { C, G9, fresh, season, mk, ok, R, count } = require('./lib.js');
const copy = s => JSON.parse(JSON.stringify(s)), day = n => C.addDays('2026-12-30', n);

// 1. Pace between tests. Ten weeks of runs after a 10K, easy speed per heartbeat changed by `gain` in the last three weeks.
const block = ({ gain = 0, hard = () => ({}), src, est, temp, last = 0 } = {}) => {
  const s = fresh({}); s.today = day(70); let id = 0;
  for (let i = 1; i < 70 - last; i++) { const k = i % 7, late = i > 48; if (k === 1 || k === 4) s.runs.push({ id: 'e' + id++, date: day(i), type: 'easy', level: 1, km: 6 * (late ? 1 + gain : 1), min: 42, hr: 145, rpe: 3, src, est, temp }); if (k === 2) s.runs.push({ id: 'k' + id++, date: day(i), type: 'sub', level: 2, km: 8, min: 45, hr: 160, rpe: 6, done: 100, ...hard(i) }); if (k === 6) s.runs.push({ id: 'l' + id++, date: day(i), type: 'long', level: 1, km: 11 * (late ? 1 + gain : 1), min: 77, hr: 145, rpe: 3, src, est, temp }); }
  return s;
}, F = o => C.fitness(block(o)), base = F().lt2v;
ok(F().track.pct === 0, 'nothing changed, pace stays'); ok(F({ gain: 0.02 }).lt2v === base, 'a 2% change is noise');
{ const up = F({ gain: 0.06 }); ok(up.lt2v > base * 1.02 && up.lt2v <= base * 1.04, 'faster at the same heart rate lifts training pace'); ok(up.fitV === base && up.vdot === F().vdot, 'but not what races and goals are judged on'); ok(C.plan(block({ gain: 0.06 })).z.hm.v[1] === C.plan(block()).z.hm.v[1], 'nor half marathon pace'); }
ok(F({ gain: 0.4 }).lt2v <= base * 1.04 + 1e-9, 'never more than 4%'); ok(F({ gain: -0.08 }).lt2v === base, 'a higher heart rate alone never lowers pace');
for (const o of [{ src: 'phone' }, { est: 1 }, { temp: 30 }]) ok(F({ gain: 0.06, ...o }).lt2v === base, 'no pace from ' + JSON.stringify(o));
{ const bad = n => F({ gain: 0.06, hard: i => i > 70 - 7 * n ? { rpe: 9 } : {} }), v = [1, 2, 3, 4].map(n => bad(n).track.pct); ok(v.join() === '0,-2,-4,-6', 'each hard session that falls short slows pace: ' + v); ok(bad(2).fitV < base, 'and the forecast'); }
{ const s = block({ gain: 0.06 }); s.runs.push({ id: 't', date: day(69), type: 'test', level: 1, km: 6, min: 40, testKm: 4, testMin: 20 }); ok(C.fitness(s).track.pct === 0, 'a new test starts afresh'); }

// 2. The week: lighter, level, as planned, a little more.
const nights = (s, low) => { for (let i = 0; i < 28; i++) s.days.push({ id: 'n' + i, src: 'coros', date: C.addDays(s.today, -i), hrv: i < 7 && low ? 40 : 50 + i % 5, rhr: 55, sleep: 7.5 }); return s; }, tired = s => { for (const k of [1, 3, 5]) s.checks.push({ date: C.addDays(s.today, -k), fatigue: 6, sore: 3, pain: 0 }); return s; };
const plain = () => { const s = season('base', { goalMin: G9 }).st; s.today = day(82); s.runs = s.runs.filter(r => r.date < s.today); s.checks = []; s.days = []; return s; }, P0 = plain(), wk = f => C.plan(f(copy(P0))), said = (P, re) => P.notes.some(n => re.test(n));
{ const calm = wk(s => s), two = wk(s => tired(nights(s, true))), one = wk(s => nights(s, true)); ok(said(two, /steps back by a quarter/) && two.weeks[0].plan < calm.weeks[0].plan, 'two warnings make the week lighter'); ok(!two.weeks[0].days.some(d => d.date > P0.today && C.isKey(d)), 'with no more hard work');
  ok(said(one, /holds its distance/) && one.weeks[0].plan <= calm.weeks[0].plan + 0.01, 'one warning holds the week'); ok(two.weeks[3].plan > two.weeks[0].plan, 'and the build goes on afterwards'); }
{ const s = copy(P0), cut = C.addDays(s.today, -13); s.runs = s.runs.filter((r, i) => r.date < cut || i % 3 === 0); const P = C.plan(s); ok(said(P, /Several runs were missed/) || P.ctx && said(P, /days since/), 'missed runs hold the week'); s.settings.off = [{ from: cut, to: C.addDays(s.today, -3), why: 'away' }]; ok(!said(C.plan(s), /Several runs were missed/), 'planned time off is not a missed run'); }

{ const nap = h => { const s = mk({}); s.days.push({ id: 'z', src: 'coros', date: s.today, sleep: h, rhr: 55 }); return C.readiness(s); }; ok(nap(6).markers.some(m => m.k === 'Sleep' && m.bad) && !nap(6).short && nap(5).short && !nap(6.5).markers.some(m => m.k === 'Sleep' && m.bad), 'six hours is a warning, under 5.5 moves hard work'); }

// 3. Whole seasons with a body that answers: heart rate follows real fitness, tests show it.
const body = (gain, start = 1, tests = true) => (i, st, p, w) => {
  if (p === 'pre') return { check: { fatigue: 2, sore: 2, pain: 0 } }; if (!tests && ['test', 'tuneup'].includes(w.type)) return { skip: 1 };
  const tv = C.thresholdFromEffort(10, 57) * start * (1 + gain * (1 - Math.exp(-i / 120))), f = C.fitness(st).lt2v || tv, v = w.km * 1000 / (w.min * 60), easy = C.catOf(w) === 'easy';
  if (w.type === 'test') return { testKm: tv * w.work * 60 * (w.work > 25 ? 1.045 : 1.065) / 1000, testMin: w.work, testHr: 172, rpe: 9 }; if (w.type === 'tuneup') return { km: 10, min: 10000 / tv / 60, rpe: 9 };
  return { tread: false, hr: Math.round(60 + 110 * v / tv + (R() - 0.5) * 6), rpe: easy ? 3 : Math.max(5, Math.round((C.Z[C.S[w.type].main].rpe || 6) + (f / tv - 1) * 40 + (R() - 0.5) * 1.4)) };
}, off = (q, gain, start = 1) => C.mean(q.hist.map((h, i) => Math.abs(h.P.f.lt2v / (C.thresholdFromEffort(10, 57) * start * (1 + gain * (1 - Math.exp(-i / 120)))) - 1) * 100)), set = { goalMin: G9, effortKm: 10, effortMin: 57 };
{ const flat = season('no change', set, body(0)); ok(off(flat, 0) < 0.6, 'a runner who does not change keeps the same pace'); ok(flat.hist.every(h => h.P.weeks[0].T <= h.P.ctx.peak * 1.1 + 2), 'never far past the peak'); }
{ const q = season('improves, never tests', set, body(0.12, 1, false)); ok(off(q, 0.12) < 4.3, 'pace follows a runner who skips every test: ' + off(q, 0.12).toFixed(1)); ok(q.hist.some(h => h.P.f.track.bySpeed > 0), 'by heart rate'); }
{ const q = season('starts too fast', set, body(0, 0.93, false)); ok(off(q, 0, 0.93) < 5.5, 'pace comes down when the first result was too good: ' + off(q, 0, 0.93).toFixed(1)); ok(q.hist.every(h => h.P.f.track.pct >= -6), 'by no more than 6%'); }
// 4. Long runs past race distance: only for a runner who has earned them, and only while it goes well.
{ const quick = { goalMin: 102, effortKm: 10, effortMin: 46 }, longs = q => q.rows.filter(r => r.w > 0 && r.L > 21.6).map(r => r.w).join(), at = (q, w) => q.rows.find(r => r.w === w).L, Q = season('past 13 miles', quick);
  ok(longs(Q) === '8,6,4', 'three runs past race distance: ' + longs(Q)); ok(at(Q, 4) > 24 && at(Q, 4) <= 25.8 && at(Q, 6) > at(Q, 8), 'building to 16 miles'); ok(at(Q, 7) <= 18.1 && at(Q, 5) <= 18.1 && at(Q, 3) <= 18.1, 'shorter weeks between and after'); ok(Q.st.runs.every(r => r.type === 'race' || r.min <= 166), 'never past 2 h 45');
  for (const [n, o] of [['switched off', { far: 'off' }], ['three runs a week', { runs: 3 }], ['no goal', { goalMin: null }], ['easy pace too slow', { effortMin: 60, goalMin: G9 }], ['ten weeks only', { raceDate: '2027-03-14' }]]) ok(longs(season('not past 13: ' + n, { ...quick, ...o })) === '', 'none with ' + n);
  const upTo = (w, edit) => { const s = copy(Q.st), d = Q.hist.find(h => h.P.weeks[0].w === w).date; s.today = d; s.runs = s.runs.filter(r => r.date < d); edit(s); return C.plan(s).weeks[0].long; }, last = s => s.runs.filter(r => C.isLong(r) && r.km > 20).pop();
  ok(upTo(6, () => 0) > 23, 'the next one is there'); ok(upTo(6, s => { last(s).rpe = 7; last(s).type = 'long'; }) < 21.6, 'not after a long run that felt hard'); ok(upTo(6, s => { last(s).drift = 7; }) < 21.6, 'not after heart rate drift'); ok(upTo(6, s => { s.checks.push({ date: C.addDays(s.today, -10), pain: 2 }); }) < 21.6, 'not with recent pain'); ok(upTo(6, s => { s.runs = s.runs.filter(r => C.diff(s.today, r.date) > 14 || C.isLong(r)); }) < 21.6, 'not after patchy weeks'); }
// Heat: nothing when it is mild, more with every degree, never past 8%, and slower reps in the heat still count as done
ok(C.heat(20.9) === 0 && C.heat(undefined) === 0 && C.heat(21) > 0.02 && C.heat(29) > C.heat(25) && C.heat(45) === 0.08, 'heat advice has edges');
{ const r = t => ({ id: 'h', date: '2027-03-01', type: 'threshold', level: 1, km: 8, min: 50, temp: t, laps: Array.from({ length: C.S.threshold.levels[0][0] }, () => { const on = C.S.threshold.levels[0][1]; return { km: 3 * 0.82 * on * 60 / 1000, min: on }; }) }), f = { lt2v: 3 }; ok(!C.reps(r(10), f) && C.reps(r(32), f)?.done === 100, 'reps slowed by heat still count'); }
console.log(count.n + ' adaptation checks passed');
