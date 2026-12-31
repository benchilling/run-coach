// Run: node qa/engine-test.js   Checks the coaching rules by living through whole seasons day by day.
const C = require('../engine.js'), assert = require('assert'), V = process.argv.includes('-v');
const START = '2026-12-30', RACE = '2027-10-03';
const fresh = o => ({ today: START, runs: [], days: [], checks: [], settings: { runs: 4, longDay: 0, longestKm: 10, longestDate: START, planStart: START, raceDate: RACE, recoverySrc: 'coros', effortKm: 10, effortMin: 62, effortDate: START, hrmax: 190, sex: 'x', ...o } });
let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
let checks = 0; const ok = (c, m) => { checks++; assert(c, m); };

function season(name, set, act = () => ({}), extra = 0) {
  const st = fresh(set), s = st.settings, race = s.raceDate, hist = [], out = []; rnd = 7;
  const N = (race ? C.diff(race, s.planStart) : 120) + 1 + extra; let last = null;
  for (let i = 0; i < N; i++) {
    st.today = C.addDays(s.planStart, i); const a0 = act(i, st, 'pre') || {}; if (a0.check) st.checks.push({ date: st.today, ...a0.check });
    const P = C.plan(st), w = P.today;
    ok(w && w.date === st.today, name + ': today missing ' + st.today); ok(P.week.length === 7 || i > N - 8 || !race, name + ': 7 days ahead');
    for (const x of P.weeks.flatMap(q => q.days)) { ok(isFinite(x.km) && isFinite(x.min), name + ': number ' + x.date); ok(x.why.length || x.past || x.done, name + ': no reason ' + x.date + x.title); }
    // Spacing in the forecast: hard sessions two days apart, none the day before a long run.
    const f = P.weeks.slice(0, 6).flatMap(q => q.days).filter(d => d.date >= st.today && d.type !== 'rest');
    for (let k = 1; k < f.length; k++) { const p = f[k - 1], q = f[k], h = z => C.isKey(z) || C.isLong(z); if (h(p) && h(q)) ok(C.diff(q.date, p.date) >= 2, `${name}: back to back hard ${p.date} ${p.title} / ${q.title}`); }
    if (w.type !== 'rest') {
      const r30 = st.runs.filter(r => C.diff(st.today, r.date) <= 30).map(r => r.km), l = Math.max(0, ...r30, C.diff(st.today, START) <= 30 ? s.longestKm || 0 : 0);
      if (w.type !== 'race' && l > 4) ok(w.km <= l * 1.1 + 0.4, `${name}: ${w.date} ${w.title} ${w.km.toFixed(1)} km after longest ${l.toFixed(1)}`);
      ok(w.min <= 167 || w.type === 'race', name + ': too long ' + w.min);
      const hard = st.runs.filter(C.isKey).pop(); if (C.isKey(w) && hard) ok(C.diff(w.date, hard.date) >= 2, `${name}: hard after hard ${w.date}`);
      const a = act(i, st, 'run', w) || {};
      if (!a.skip) { const v = w.km * 1000 / (w.min * 60); st.runs.push({ id: 'r' + i, date: st.today, type: w.type, level: w.level, km: w.km, min: w.min, work: w.work, hr: C.catOf(w) === 'easy' ? 146 + Math.round(R() * 5) : 160, rpe: P.z[w.main]?.rpe ?? 3, done: C.S[w.type].kind === 'key' ? 100 : null, tread: true, ...(w.type === 'test' ? { testKm: w.work * 60 * P.f.lt2v * (w.work > 25 ? 1.045 : 1.065) / 1000 || w.work / 6.2, testMin: w.work, testHr: 172 } : {}), ...a }); }
    }
    hist.push({ date: st.today, w, P }); last = P;
  }
  const W = {}; for (const h of hist) { const k = C.weekStart(h.date, h.P.ctx.wend), q = W[k] ||= { w: h.P.phase.w, ph: h.P.phase.name, km: 0, n: 0, L: 0, keys: [] }; const r = st.runs.find(x => x.date === h.date); if (r) { q.km += r.km; q.n++; q.L = Math.max(q.L, r.km); if (C.isKey(r)) q.keys.push(r.type + (r.level || '')); } }
  const rows = Object.values(W); if (V || name.startsWith('plan')) { console.log('\n' + name); for (const q of rows) console.log(String(q.w).padStart(3), q.ph.padEnd(10), q.n + 'r', q.km.toFixed(0).padStart(3) + ' km', 'long ' + q.L.toFixed(1).padStart(4), q.keys.join(', ')); }
  return { st, rows, hist, P: last };
}

// 1. Reference numbers
ok(Math.abs(C.vdot(5, 20) - 49.8) < 0.2); ok(Math.abs(C.raceTime(C.vdot(5, 20), C.HALF) - 91.8) < 0.7);

// 2. The main plan: 10K today, half marathon on October 3, 2027
const A = season('plan 4 runs', {}), pk = Math.max(...A.rows.map(r => r.km)), L = Math.max(...A.rows.filter(r => r.w > 0).map(r => r.L));
ok(pk >= 30 && pk <= 46, 'peak week ' + pk); ok(L >= 16.5, 'peak long run ' + L); ok(A.rows.find(r => r.w === 3).L >= L * 0.88, 'long run still near its peak three weeks out');
ok(A.st.runs[A.st.runs.length - 1].type === 'race' && A.st.runs[A.st.runs.length - 1].date === RACE, 'race day'); const d = C.distribution(A.st.runs, RACE, 280); console.log('easy share', (d.easy / d.total * 100).toFixed(0) + '%', 'threshold', (d.thr / d.total * 100).toFixed(0) + '%', 'speed', (d.spd / d.total * 100).toFixed(0) + '%', 'peak', pk.toFixed(0), 'long', L.toFixed(1)); ok(d.easy / d.total > 0.78 && d.thr > d.spd, 'pyramid');
for (const q of A.rows.filter(r => r.w === 1 || r.w === 0)) ok(q.km - (q.w === 0 ? C.HALF : 0) < pk * 0.75, 'taper ' + q.w);

// 3. Other runners and dates
season('3 runs', { runs: 3 }); season('5 runs', { runs: 5 }); season('Saturday race', { raceDate: '2027-10-02' }); season('Saturday long runs', { longDay: 6 }); season('10 weeks out', { raceDate: '2027-03-14' }); season('8 weeks out, new', { raceDate: '2027-02-28', longestKm: 5 }); season('3 weeks out', { raceDate: '2027-01-24' });
season('no numbers', { effortKm: null, effortMin: null, hrmax: null, longestKm: null }); season('no race date', { raceDate: null }); season('fast runner', { effortKm: 10, effortMin: 38, longestKm: 18, weekKm: 45, runs: 5 }); season('slow runner', { effortKm: 5, effortMin: 45, longestKm: 5 }); season('after the race', {}, () => ({}), 25);

{ const h = season('easy runs always over the limit', {}, (i, st, p, w) => p === 'run' && C.catOf(w) === 'easy' ? { hr: 168, rpe: 4 } : {}), l = Math.max(...h.rows.filter(r => r.w > 0).map(r => r.L)); ok(l > 14, 'a high heart rate alone does not remove long runs: ' + l); ok(h.rows.reduce((a, r) => a + r.keys.length, 0) > 20, 'and hard sessions keep coming'); }

// 4. Real life: missed days, bad sessions, pain, a two week break
season('misses a third', {}, (i, st, p) => p === 'run' && R() < 0.33 ? { skip: 1 } : {});
season('always too hard', {}, (i, st, p, w) => p === 'run' ? { rpe: 9, hr: 165 } : {});
season('two weeks off', {}, (i, st, p) => p === 'run' && i > 60 && i < 75 ? { skip: 1 } : {});
season('six weeks off', {}, (i, st, p) => p === 'run' && i > 90 && i < 132 ? { skip: 1 } : {});
season('random checks', {}, (i, st, p) => p === 'pre' ? { check: { fatigue: 1 + Math.floor(R() * 7), sore: 1 + Math.floor(R() * 7), pain: R() < 0.04 ? 5 : 0 } } : {});

// 5. Each result changes the next session the right way
const mk = (over, days = 12) => { const s = fresh({}); s.today = '2027-01-14'; s.settings.planStart = '2026-12-14'; for (const [dt, type, o] of [['2026-12-29', 'easy'], ['2026-12-31', 'sub', { level: 2 }], ['2027-01-03', 'long', { km: 11, min: 88 }], ['2027-01-05', 'easy'], ['2027-01-07', 'sub', { level: 2, ...over }], ['2027-01-10', 'long', { km: 11, min: 88 }], ['2027-01-12', 'easy']]) s.runs.push({ id: dt, date: dt, type, level: 1, km: 6, min: 45, hr: 145, rpe: type === 'sub' ? 6 : 3, done: type === 'sub' ? 100 : null, tread: true, ...o }); return s; };
const lv = o => C.plan(mk(o)).levels.sub; ok(lv({ rpe: 6 }) === 3, 'good result steps up'); ok(lv({ rpe: 8 }) === 1, 'too hard steps down'); ok(lv({ rpe: 7 }) === 2, 'edge repeats'); ok(lv({ done: 60 }) === 1, 'missed reps step down');
{ const P = C.plan(mk({ done: 60 })), t = P.week.find(x => x.converted); ok(t && t.type === 'easy', 'next hard day turns easy after a failed one'); }
{ const s = mk({}); s.checks = [{ date: s.today, fatigue: 2, sore: 2, pain: 5 }]; ok(C.plan(s).today.type === 'rest', 'pain means rest'); s.today = '2027-01-16'; ok(!C.plan(s).week.slice(0, 4).some(C.isKey), 'no hard running in the week after pain'); }
{ const s = mk({}); for (let i = 0; i < 20; i++) s.days.push({ src: 'coros', date: C.addDays(s.today, -i), hrv: i < 7 ? 36 : 50 + i % 3, rhr: i ? 55 : 63, sleep: 7 }); const P = C.plan(s); ok(P.ready.level === 'reduce', 'two markers off'); ok(!C.isKey(P.today), 'no hard session when under-recovered'); }
{ const s = mk({}); s.runs.push({ id: 't', date: '2027-01-13', type: 'test', level: 1, km: 6, min: 40, testKm: 4, testMin: 20 }); const a = C.fitness(mk({})).lt2v, b = C.fitness(s).lt2v; ok(b > a && b <= a * 1.081, 'a test updates pace, within limits'); }
{ const s = mk({}); s.settings.thrLog = [{ date: '2027-01-13', v: 3.4 }]; ok(C.fitness(s).paceSrc !== 'COROS', 'a watch guess does not replace a recent own test'); }
{ const P = C.plan(mk({})), S = C.series(mk({}), P); ok(S.weeks.length > 35 && S.runs.length === 7 && S.pred.length, 'chart data'); const from = P.week.find(x => x.type !== 'rest'); ok(Array.isArray(C.moveOptions(P, from.date))); }
// 6. Findings from the independent coach review, kept as tests
const S6 = (o = {}) => { const s = mk({}); Object.assign(s, o); return s; };
{ const s = S6(); s.checks = [{ date: '2027-01-14', pain: 8 }]; s.today = '2027-01-15'; const P = C.plan(s); ok(P.today.type === 'rest' && P.ready.level === 'stop', 'pain is remembered overnight'); s.checks.push({ date: '2027-01-15', pain: 1 }); ok(C.plan(s).week.every(d => !C.isKey(d) && !C.isLong(d) || C.diff(d.date, '2027-01-14') > 7), 'only easy running for seven days after pain'); }
{ const s = S6(); s.checks = [{ date: '2027-01-14', ill: 'fever' }]; s.today = '2027-01-15'; ok(C.plan(s).today.type === 'rest', 'fever is remembered'); s.checks.push({ date: '2027-01-15', ill: 'none' }); ok(C.plan(s).ready.level !== 'stop', 'a well check-in clears it'); }
{ const s = S6(); s.today = '2027-01-17'; s.checks = [{ date: s.today, pain: 2 }]; const w = C.plan(s).today; ok(w.type !== 'long' && w.min <= 35, 'pain on long run day means short and easy'); }
{ const s = S6(); s.today = '2027-02-05'; const P = C.plan(s), l = P.weeks.slice(0, 2).flatMap(w => w.days).filter(C.isLong).map(d => d.km); ok(l.every(k => k < 9.5), 'long runs ramp back after three weeks off: ' + l.map(k => k.toFixed(1))); ok(!P.weeks[0].days.some(d => d.date >= s.today && C.isKey(d)), 'first week back is easy'); }
{ const s = S6(); s.runs.push({ id: 'x', date: '2027-01-16', type: 'easy', level: 1, km: 12, min: 95, hr: 150, rpe: 4, tread: true }); s.today = '2027-01-17'; ok(!C.isLong(C.plan(s).today), 'no long run the day after a mislabeled long run'); }
{ const s = S6(); for (const r of s.runs) if (r.type === 'easy') r.hr = 172; s.runs.push({ id: 'y', date: '2027-01-13', type: 'easy', level: 1, km: 5, min: 40, hr: 172, rpe: 4, tread: true }); ok(C.plan(s).weeks[0].days.filter(d => d.date >= s.today && C.isKey(d)).length === 0, 'easy runs run too hard cost the next hard day'); }
// 7. A goal time: 9:00 a mile
const G9 = 9 * C.HALF / C.KM_MI, gmin = t => t, tenK = m => ({ effortKm: 10, effortMin: m });
{ const need = C.goalNeed(G9); ok(Math.abs(C.raceTime(C.vdotFromThreshold(need), 10) - 51.2) < 0.3, '9:00 a mile needs about a 51 minute 10K'); }
const st9 = (m, o = {}) => fresh({ goalMin: G9, ...tenK(m), ...o }), plan9 = (m, o) => C.plan(st9(m, o)).goal;
ok(plan9(50).status === 'there' && plan9(54).status === 'near' && plan9(57).status === 'stretch' && plan9(66).status === 'far', 'goal is judged honestly: ' + [50, 54, 57, 66].map(m => plan9(m).status)); ok(plan9(62, { effortKm: null }).status === 'unknown', 'no pace, no claim');
{ const g = plan9(57), t = g.marks.map(x => x.tenK); ok(g.marks.length === 5 && t.every((x, i) => !i || x < t[i - 1]) && Math.abs(t[4] - g.tenK) < 0.05, 'checkpoints step down to the goal: ' + t.map(x => x.toFixed(1))); ok(t[0] > 53 && t[0] < 57, 'first checkpoint is within reach'); }
// Race pace work stays at today's fitness until the goal is close, and never asks for more than 3% beyond it.
for (const m of [48, 50, 51, 52, 53, 54, 56, 60, 66]) { const P = C.plan(st9(m)), top = P.z.hm.v[1] / P.f.lt2v; ok(top <= 0.97, `goal pace is never harder than tempo: 10K ${m}, ${top.toFixed(3)}`); ok(!!P.z.hm.goal === (P.goal.gap <= 0.03 && P.goal.v / P.f.lt2v >= 0.905), 'goal pace switch'); }
{ const P = C.plan(st9(66)); ok(!P.z.hm.goal && P.weeks.flatMap(w => w.days).find(d => d.type === 'race').min > G9 + 8, 'race day is not planned at a goal that is out of reach'); }
const B = season('plan goal, 4 runs', { goalMin: G9, ...tenK(57) }), pk9 = Math.max(...B.rows.map(r => r.km)), L9 = Math.max(...B.rows.filter(r => r.w > 0).map(r => r.L)), half = B.rows.find(r => r.w === 22), over20 = B.rows.filter(r => r.km > 32).length, over0 = A.rows.filter(r => r.km > 32).length;
console.log('goal plan: peak', pk9.toFixed(0), 'long', L9.toFixed(1), 'weeks over 32 km', over20, 'against', over0); ok(pk9 > pk && pk9 <= 50, 'more volume, still bounded: ' + pk9); ok(L9 >= 20 && L9 <= 22.5, 'long run reaches race distance: ' + L9); ok(over20 >= over0 + 5, 'the extra months are used for volume');
ok(Math.max(...B.rows.filter(r => r.w >= 22 && r.w <= 24).map(r => r.L)) >= 14.5, 'able to finish a half by spring');
const B5 = season('goal, 5 runs', { goalMin: G9, runs: 5, ...tenK(57) }); ok(Math.max(...B5.rows.map(r => r.km)) <= 56, 'five runs stay under 35 miles'); season('goal, 3 runs', { goalMin: G9, runs: 3 }); season('goal, late start', { goalMin: G9, raceDate: '2027-03-28' }); season('goal, no race date', { goalMin: G9, raceDate: null }); season('goal, no pace', { goalMin: G9, effortKm: null, effortMin: null }); season('goal, 5K runner', { goalMin: G9, longestKm: 5, effortKm: 5, effortMin: 34 });
season('goal, always too hard', { goalMin: G9 }, (i, st, p, w) => p === 'run' ? { rpe: 9, hr: 165 } : {}); season('goal, misses a third', { goalMin: G9 }, (i, st, p) => p === 'run' && R() < 0.33 ? { skip: 1 } : {}); season('goal, three weeks off', { goalMin: G9 }, (i, st, p) => p === 'run' && i > 90 && i < 112 ? { skip: 1 } : {}); season('fast goal', { goalMin: 85, effortMin: 40, longestKm: 16, weekKm: 40, runs: 5 });
{ const k = C.diff('2027-05-20', START), h = B.hist[k].P; ok(h.goal.five === true, 'five runs offered after eight steady weeks'); ok(!B.hist[20].P.goal.five, 'not offered early'); ok(!B.hist[C.diff('2027-08-20', START)].P.goal.five, 'not offered close to the race'); }
{ const s = st9(57); s.settings.swap = { date: s.today, type: 'easy', min: 30 }; const w = C.plan(s).today; ok(w.type === 'rest' || Math.round(w.min) === 30, 'a 30 minute day is 30 minutes'); }
{ const P = C.plan(st9(57)); ok(C.series(st9(57), P).goal.min === G9, 'charts know the goal'); ok(C.series(fresh({}), C.plan(fresh({}))).goal === null, 'and work without one'); }
// 8. Findings from the review of the goal feature, kept as tests
// B's season, read on a chosen day by a runner whose last result is worth a 10K in m minutes.
const on9 = (m, today, edit = x => x) => { const s = JSON.parse(JSON.stringify(B.st)); s.today = today; s.settings.effortMin = m; for (const r of s.runs) { delete r.testKm; delete r.testMin; } s.runs = s.runs.filter(r => r.date < today); edit(s); return C.plan(s); }, raceOf = P => P.weeks.flatMap(w => w.days).find(d => d.type === 'race');
for (const d of ['2027-08-10', '2027-09-05', '2027-09-20', RACE]) { ok(on9(51.17, d).goal.status === 'there', 'on the goal is never out of reach: ' + d); ok(on9(52, d).goal.status !== 'far', '1.5% short is not out of reach: ' + d); ok(on9(56, d).goal.status === 'far', 'but 9% short that late is: ' + d); }
{ const P = on9(51.17, RACE); ok(P.goal.race && Math.abs(raceOf(P).min - G9) < 0.6, 'race at the goal when fitness is there'); }
for (const m of [51.9, 52.3, 52.6]) for (const d of ['2027-09-20', RACE]) { const P = on9(m, d); ok(!P.goal.on && P.z.hm.v[1] / P.f.lt2v <= 0.9501 && raceOf(P).min > G9 + 0.8, `race day follows fitness, not the goal: 10K ${m} on ${d}`); }
{ const P = on9(52, '2027-08-10'); ok(P.goal.on && !P.goal.race, 'goal pace in training can come before goal pace on race day'); const Q = on9(52, '2027-08-10', s => { const r = s.runs.filter(r => r.type === 'hm' || r.type === 'longhm').pop(); r.rpe = 9; }); ok(!Q.goal.on, 'a goal pace session that was too hard takes goal pace away'); }
{ const cut = n => s => { s.runs = s.runs.filter(r => C.diff(s.today, r.date) >= n); }; ok(on9(51, '2027-05-20', cut(21)).goal.status === 'stale' && !on9(51, '2027-05-20', cut(21)).goal.on, 'three weeks off: the old result no longer counts'); ok(on9(51, '2027-05-20', cut(10)).goal.status === 'there', 'ten days off does not'); }
{ const P = on9(51, RACE, s => { for (const r of s.runs) if (r.km > 11) { r.min *= 11 / r.km; r.km = 11; } }), r = raceOf(P); ok(r.main === 'easy' && P.goal.status === 'short' && !P.goal.race, 'no long runs, no race pace'); }
{ const P = on9(51.17, '2027-10-05', s => { s.runs = s.runs.filter(r => r.date < RACE); s.runs.push({ id: 'race', date: RACE, type: 'race', level: 1, km: 21.1, min: G9, rpe: 9 }); }); ok(P.goal.status === 'done' && P.goal.ran === G9, 'the goal is not out of reach the day after it was met'); }
{ const f = B.hist.find(h => h.P.goal.five); ok(C.diff(f.date, START) >= 84, 'a fifth run does not arrive together with the second hard session: ' + f.date); const P = d => on9(55, '2027-05-20', s => { s.checks = d.map(k => ({ date: C.addDays(s.today, -k), pain: 3 })); }).goal.five; ok(P([]) && !P([50]) && !P([3, 6, 9]), 'pain in the last eight weeks means no fifth run'); }
for (const m of [59, 62, 70, 80]) { const g = plan9(m); ok(g.status === 'far' && plan9(m, { goalMin: g.soon + 0.05 }).status === 'near', 'the easier goal on offer is one the label calls realistic: ' + m); }
{ const a = on9(51.17, '2027-09-12').predict, b = on9(51.17, RACE).predict; ok(Math.abs(a.hi - b.hi) < 0.1, 'the taper does not make the forecast slower'); }
// The same runner with and without a goal. The goal adds a little volume and earlier long runs, within the same limits.
{ const N = season('same runner, no goal', tenK(57)), t = x => x.rows.filter(r => r.w > 0).reduce((s, r) => s + r.km, 0), at = (x, w) => x.rows.find(r => r.w === w).L, up = t(B) / t(N) - 1; console.log('same runner, goal against none: distance +' + (up * 100).toFixed(1) + '%, long run 22 weeks out', at(B, 22).toFixed(1), 'against', at(N, 22).toFixed(1)); ok(up > 0.01 && up < 0.1 && at(B, 22) > at(N, 22) + 1, 'goal volume'); }
// 8. Someone who has never run, or did not say
for (const [name, o] of [['never run', { longestKm: 0 }], ['did not say', { longestKm: null }], ['2 miles', { longestKm: 3.2 }]]) for (const runs of [3, 4, 5]) for (const goalMin of [null, G9]) {
  const base = { effortKm: null, effortMin: null, hrmax: null, runs, goalMin, ...o }, P = C.plan(fresh(base)), first = P.weeks.slice(0, 3).flatMap(w => w.days).filter(d => d.type !== 'rest'); ok(first.every(d => !C.isKey(d) && d.type !== 'strides'), name + ': nothing hard in the first three weeks'); ok(first[0].min <= 30 && first[0].km <= 3.6 && /^Run \d min, walk \d min/.test(first[0].blocks[0].label), `${name}: starts with run-walk, ${first[0].title} ${first[0].km.toFixed(1)} km`);
  const Q = season(`${name}, ${runs} runs, ${goalMin ? 'goal' : 'no goal'}`, base), hard = Q.st.runs.find(C.isKey); ok(!hard || C.diff(hard.date, START) >= 21 && Math.max(...Q.st.runs.filter(r => r.date < hard.date).map(r => r.km)) >= 4.9, name + ': hard work waits for three weeks and a 5 km run'); ok(Math.max(...Q.rows.filter(r => r.w > 0).map(r => r.L)) >= 14, name + ': still reaches long runs by the race');
}
{ const a = C.plan(fresh({})), first = a.weeks[0].days.concat(a.weeks[1].days).find(C.isKey); ok(first && !a.ctx.rw, 'a runner who already covers 10 km is not held back'); }
console.log(checks + ' checks passed');
