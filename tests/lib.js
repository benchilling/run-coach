// Shared by the engine tests: a runner, and a season lived day by day.
const C = require('../engine.js'), assert = require('assert'), V = process.argv.includes('-v');
const START = '2026-12-30', RACE = '2027-10-03';
const fresh = o => ({ today: START, runs: [], days: [], checks: [], settings: { runs: 4, longDay: 0, longestKm: 10, longestDate: START, planStart: START, raceDate: RACE, recoverySrc: 'coros', effortKm: 10, effortMin: 62, effortDate: START, hrmax: 190, sex: 'x', ...o } });
let rnd = 7; const R = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
const count = { n: 0 }, ok = (c, m) => { count.n++; assert(c, m); };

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
      ok(w.min <= C.distOf(s).max + 2 || w.type === 'race', name + ': too long ' + w.min);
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

const mk = (over, days = 12) => { const s = fresh({}); s.today = '2027-01-14'; s.settings.planStart = '2026-12-14'; for (const [dt, type, o] of [['2026-12-29', 'easy'], ['2026-12-31', 'sub', { level: 2 }], ['2027-01-03', 'long', { km: 11, min: 88 }], ['2027-01-05', 'easy'], ['2027-01-07', 'sub', { level: 2, ...over }], ['2027-01-10', 'long', { km: 11, min: 88 }], ['2027-01-12', 'easy']]) s.runs.push({ id: dt, date: dt, type, level: 1, km: 6, min: 45, hr: 145, rpe: type === 'sub' ? 6 : 3, done: type === 'sub' ? 100 : null, tread: true, ...o }); return s; };
const G9 = 9 * C.HALF / C.KM_MI;   // 9:00 a mile
module.exports = { C, V, START, RACE, G9, fresh, season, mk, ok, R, count };
