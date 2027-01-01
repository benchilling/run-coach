// Run: node tests/runners-test.js [how many] [first] [distance]   Made-up runners of every kind live a whole season each. Their true fitness is known here, so the plan can be marked:
// does its pace follow the body, and do behind, on schedule and ahead tell the truth? This proves the sums, not that real bodies answer this way.
const { C, season, ok, count } = require('./lib.js');
const N = +process.argv[2] || 14, from = +process.argv[3] || 0, raceDist = C.DIST[process.argv[4]] ? process.argv[4] : 'half', K = C.DIST[raceDist], pace = m => m * C.HALF / C.KM_MI, S0 = '2026-12-30', all = []; let wrong = 0, said = 0;
function runner(k) {
  let q = 1000 + k * 7919; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)]; for (let i = 0; i < 5; i++) R();
  const five = 18 + R() * 24, v0 = C.thresholdFromEffort(5, five), gain = pick([0, 0.03, 0.06, 0.1, 0.15]), skip = pick([0, 0, 0.1, 0.25, 0.45]), weeks = pick([14, 20, 28, 40, 48]), runs = pick([3, 4, 5]), isNew = R() < 0.2, hurt = R() < 0.3 ? [40 + Math.floor(R() * weeks * 2), pick([5, 12, 30])] : null, goal = isNew ? null : C.raceTime(C.vdotFromThreshold(v0 * (1 + pick([0, 0.04, 0.08, 0.16]))), K.km) * K.fade;
  const noise = s => (R() + R() + R() - 1.5) / 1.5 * s, log = [], days = weeks * 7, line = []; let true_ = v0, rust = 0;
  const act = (i, st, p, w) => {
    if (p === 'pre') {
      if (hurt) { const off = st.settings.off ||= []; if (i === hurt[0]) off.push({ from: st.today, to: null, why: 'hurt' }); if (i === hurt[0] + hurt[1]) off[0].to = C.addDays(st.today, -1); }
      const h = hurt && hurt[1] >= 12 && i >= hurt[0] ? i < hurt[0] + hurt[1] ? Math.min(0.06, (i - hurt[0]) * 0.002) : Math.max(0, Math.min(0.06, hurt[1] * 0.002) * (1 - (i - hurt[0] - hurt[1]) / 50)) : 0;
      true_ = v0 * (1 + gain * (1 - skip) * (1 - Math.exp(-i / 110))) * (1 - h);
      if (i % 7 === 3) { const P = C.plan(st), x = C.schedule(st, P); log.push({ i, w: P.phase.w, x, err: P.f.lt2v ? P.f.lt2v / true_ - 1 : null, truth: x?.pace ? true_ / x.pace.due - 1 : null, age: P.f.paceAge }); }
      return {};
    }
    if (R() < skip) return { skip: 1 };
    const P = C.plan(st), easy = C.catOf(w) === 'easy', v = w.km * 1000 / (w.min * 60), rel = (P.z[w.main]?.v ? P.f.lt2v : true_) / true_;
    if (w.type === 'test') return { testKm: true_ * w.work * 60 * (w.work > 25 ? 1.045 : 1.065) * (1 + noise(0.015)) / 1000, testMin: w.work, testHr: 172, rpe: 9 };
    if (w.type === 'tuneup') return { km: 10, min: C.raceTime(C.vdotFromThreshold(true_), 10) * (1 + noise(0.015)), rpe: 9 };
    return { hr: Math.round(60 + 112 * v / true_ * 0.985 + noise(5)), tread: false, rpe: easy ? Math.max(2, Math.round(3 + noise(1.2))) : Math.max(4, Math.round((P.z[w.main]?.rpe || 6) + (rel - 1) * 40 + noise(1))), done: easy ? null : rel > 1.05 && R() < 0.5 ? 75 : 100 };
  };
  const set = { raceDist, runs, longDay: 6, raceDate: C.addDays(S0, days + 3), goalMin: goal, longestKm: isNew ? 2 : 6 + R() * 10, weekKm: isNew ? null : 12 + R() * 35, ...(isNew ? { effortKm: null, effortMin: null, effortDate: null } : { effortKm: 5, effortMin: five * (1 + noise(0.02)) }) };
  const s = season('runner ' + k, set, act), name = `runner ${k}: 5K ${five.toFixed(0)}, ${runs} runs, ${weeks} weeks, gain ${gain * 100}%, skips ${skip * 100}%${isNew ? ', new' : ''}${hurt ? `, hurt ${hurt[1]} days` : ''}`;
  const errs = log.filter(l => l.err != null && l.i > 28).map(l => Math.abs(l.err)), due = log.filter(l => l.x?.dist), late = due.filter(l => l.x.dist.late).length / (due.length || 1), e = errs.length ? C.mean(errs) : 0, long = Math.max(...s.rows.filter(r => r.w > 0).map(r => r.L));
  for (const l of log) if (l.truth != null && l.x.pace.checked) { said++; if (l.x.pace.early && l.truth < -0.01 || l.x.pace.late && l.truth > 0.01) wrong++; }
  all.push({ e, late, skip, hurt, isNew, log }); if (process.argv.includes('-v') || process.argv[2] > 20) console.log(name, `| pace off by ${(e * 100).toFixed(1)}% | behind on distance ${(late * 100).toFixed(0)}% | longest ${long.toFixed(1)} km | ends ${log.filter(l => l.w === 1).pop()?.x?.status}`);
  ok(e < 0.06, `${name}: paces stay close to the body, ${(e * 100).toFixed(1)}%`); if (!skip && !hurt && !isNew) ok(late < 0.15, `${name}: who follows the plan is not called behind on distance, ${late.toFixed(2)}`); if (skip > 0.4) ok(late > 0.5, `${name}: nearly half the runs missed is behind, ${late.toFixed(2)}`);
  ok(!hurt || log.filter(l => l.i >= hurt[0] && l.i < hurt[0] + hurt[1]).every(l => l.x?.status === 'hold'), name + ': injured is never called behind');
  if (long > 21.6) ok(long <= (raceDist === 'full' ? 33.5 : 26), name + ': long runs stop at 16 miles, or 20 for a marathon');
}
for (let k = from; k < from + N; k++) runner(k);
ok(wrong <= said * 0.06, `ahead or behind on pace is rarely the wrong way round: ${wrong} of ${said}`);
console.log(`${count.n} checks on ${N} kinds of runners passed. Paces off by ${(C.mean(all.map(a => a.e)) * 100).toFixed(1)}% on average, ${(Math.max(...all.map(a => a.e)) * 100).toFixed(1)}% at worst. Wrong way round on pace: ${wrong} of ${said}.`);
