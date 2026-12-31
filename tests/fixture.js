// node qa/fixture.js <days>  prints a believable runner after that many days on the plan, as JSON.
const C = require('../engine.js'); let q = 11; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, g = s => (R() + R() + R() - 1.5) * s;
const N = +process.argv[2] || 90, S0 = '2026-12-30', st = { today: S0, runs: [], days: [], checks: [], settings: { done: true, units: 'mi', sex: 'x', tread: true, runs: 4, longDay: 0, longestKm: 10, longestDate: S0, planStart: S0, raceDate: '2027-10-03', raceName: "Rock 'n' Roll San Jose", recoverySrc: 'coros', effortKm: 10, effortMin: 62.5, effortDate: S0, hrmax: 191, hist: { weeks: {}, days: {} }, lastSync: null } };
let fit = 1; for (let i = -16; i < 0; i++) { const d = C.addDays(S0, i); if (i % 3 === 0) st.runs.push({ id: 'p' + (20 + i), date: d, type: i % 9 === 0 ? 'long' : 'easy', level: 1, km: i % 9 === 0 ? 8 : 5, min: i % 9 === 0 ? 66 : 41, hr: 151, rpe: 4, tread: true, src: 'coros' }); st.days.push({ id: 'coros-' + d, src: 'coros', date: d, hrv: 44 + g(8), rhr: 58 + g(3), sleep: 7 + g(1.6) }); }
for (let i = 0; i <= N; i++) {
  st.today = C.addDays(S0, i); fit = 1 + i / 280 * 0.11; st.days.push({ id: 'coros-' + st.today, src: 'coros', date: st.today, hrv: 44 + i * 0.03 + g(8), rhr: 58 - i * 0.02 + g(3), sleep: Math.max(4.6, 7 + g(1.8)) });
  const P = C.plan(st), w = P.today, W = P.weeks[0]; st.settings.hist.weeks[W.start] ||= [+W.plan.toFixed(1), +W.long.toFixed(1)]; if (i === N) break; if (w.type === 'rest' || R() < 0.07) continue; st.settings.hist.days[st.today] = [w.type, w.level, +w.km.toFixed(1)];
  const key = C.isKey(w), hr = key ? 160 + g(5) : 147 + g(6), v = w.km * 1000 / w.min / 60 * (key ? 1 : 1 + (hr - 148) / 250) * (1 + (fit - 1) * 0.6), min = w.min + g(1), km = v * min * 60 / 1000, r = { id: 'c-' + i, labelId: '' + i, sportType: 100, date: st.today, type: w.type, level: w.level, km: +km.toFixed(2), min: +min.toFixed(1), hr: Math.round(hr), maxhr: Math.round(hr + 14), rpe: key ? (R() < 0.75 ? 6 : 8) : 3, pain: 0, done: C.S[w.type].kind === 'key' ? 100 : null, work: w.work, tread: true, src: 'coros' };
  if (w.type === 'test') { r.testMin = w.work; const vt = P.f.lt2v / fit * fit * 1.02 * 1.06; r.testKm = +(vt * w.work * 60 / 1000).toFixed(2); r.testHr = 173; }
  if (key && C.S[w.type].kind === 'key') r.laps = w.blocks.map(b => { const z = P.z[b.z], s = z.v ? C.mean(z.v) : 2.3; return { km: +(s * b.min * 60 / 1000 * (1 + g(0.02))).toFixed(3), min: +b.min.toFixed(2), hr: Math.round(z.hr ? C.mean(z.hr) : 158) }; });
  if (C.isLong(w)) r.pts = [...Array(100)].map((_, k) => [+(km * (k + 1) / 100).toFixed(2), +(v * (1 + g(0.05)) * (1 - k / 9000)).toFixed(2), Math.round(hr - 4 + k * 0.06 + g(2))]);
  st.runs.push(r);
}
process.stdout.write(JSON.stringify(st));
