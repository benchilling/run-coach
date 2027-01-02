// The forecast: what the next run will probably look like, and how well earlier forecasts did. It reads runs and never changes the plan.
// Every forecast for a day uses only what was known before that day, so a run that is already over can be forecast again fairly.
(function (root) {
  const C = root.Coach || (typeof require !== 'undefined' ? require('./engine.js') : null), { S, Z, diff, addDays, median, mean, clamp, heat } = C;
  const HARD = ['sub', 'threshold', 'tempo', 'hm', 'vo2', 'short'], ENOUGH = 8, byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  // Runs that can be compared with each other. Hills, tests and races get no forecast: a climb hides the pace, and a test is there to find out.
  const kindOf = (t, half = true) => t === 'easy' || t === 'strides' ? 'easy' : t === 'long' ? 'long' : t === 'recovery' ? 'recovery' : HARD.includes(t) && (t !== 'hm' || half) ? 'hard' : null;
  const runV = r => r.km * 1000 / (r.min * 60), warm = r => r.tread || r.temp == null ? 0 : heat(r.temp);

  // All the sums that lean on fitness at a past date are kept for one reading, because each needs every run before it.
  function reader(state) {
    const half = C.distOf(state.settings).id === 'half', runs = state.runs.filter(r => !r.sim && !r.est && r.src !== 'phone' && r.date <= state.today && r.km > 0 && r.min > 0).sort(byDate), fits = {}, facts = new Map();
    const kind = t => kindOf(t, half), fit = date => fits[date] ||= (() => { const day = addDays(date, -1), t = day < state.today ? day : state.today, f = C.fitness({ ...state, today: t, runs: state.runs.filter(r => r.date < date) }); return { ...f, z: C.zones(f) }; })();
    // What a run really was: its whole pace, or the pace of the reps when it was a hard session with laps.
    function fact(r) {
      if (facts.has(r)) return facts.get(r); const k = kind(r.type); let o = null;
      if (k === 'hard') { const f = fit(r.date), p = C.reps(r, f), L = p?.laps || [], z = f.z[S[r.type].main]?.v, t = L.reduce((a, l) => a + l.min, 0); if (z && L.length && L.length >= Math.min(2, p.n)) { const v = L.reduce((a, l) => a + l.v * l.min, 0) / t, h = L.filter(l => l.hr); o = { k, v, hr: h.length ? mean(h.map(l => l.hr)) : null, ratio: v / (1 - warm(r)) / mean(z) }; } }
      else if (k && r.km >= 1.5) o = { k, v: runV(r), hr: r.hr || null };
      if (o && !(o.v > 0.8 && o.v < 7)) o = null; if (o) Object.assign(o, { run: r, cool: o.v / (1 - warm(r)) }); facts.set(r, o); return o;
    }
    // Runs count for less as they get older: half as much after three weeks.
    const avg = (a, date, get) => { let s = 0, n = 0; for (const x of a) { const w = 0.5 ** (diff(date, x.run.date) / 21); s += get(x) * w; n += w; } return s / n; };

    // The likeliest pace for a day, in steps, so that the screen can say what each one did. c: how warm it should feel, in Celsius, when it is known.
    function guess(date, type, c) {
      const k = kind(type); if (!k) return null; const past = runs.filter(r => r.date < date && diff(date, r.date) <= 84).map(fact).filter(Boolean), f = fit(date), steps = [], add = (id, v, o) => { steps.push({ id, v, ...o }); return v; };
      let like = past.filter(x => x.k === k); if (k !== 'hard') { const last = like.slice(-4), t = last.filter(x => x.run.tread).length * 2 > last.length || !last.length && !!state.settings.tread; like = like.filter(x => !!x.run.tread === t); }
      like = like.slice(-ENOUGH); const n = like.length; let v;
      if (k === 'hard') {
        const z = f.z[S[type].main]?.v; if (!z) return null; v = add('now', mean(z), { src: f.paceSrc, date: f.paceDate }); if (n) v = add('hard', v * avg(like, date, x => clamp(x.ratio, 0.88, 1.12)) ** (n / (n + 3)), { n });
      } else {
        const easy = k === 'long' ? past.filter(x => x.k === 'easy').slice(-ENOUGH) : [], z = f.z[k === 'recovery' ? 'recovery' : 'easy']?.v, prior = easy.length >= 3 ? median(easy.map(x => x.cool)) : z ? mean(z) : null; if (n < 3 && !prior) return null;
        if (n < 3) { v = add(easy.length >= 3 ? 'easy' : 'plan', prior); if (n) v = add('few', v * (avg(like, date, x => x.cool) / prior) ** (n / (n + 2)), { n }); }
        else { const hr = like.filter(x => x.hr).map(x => x.hr), m = median(like.map(x => x.cool)), near = avg(like, date, x => clamp(x.cool, m * 0.85, m * 1.15)); v = add('own', m, { n, hr: hr.length ? Math.round(median(hr)) : null, hot: like.some(x => warm(x.run) > 0) }); v = add('lately', near); if (prior && n < ENOUGH) v = add('blend', v * (prior / v) ** (2 / (n + 2))); }
        // After time off the runs from before it flatter. This is the step the plan takes as well.
        if (f.rusty) { const old = like.filter(x => x.run.date < f.rusty.on).length / (n || 1), on = n ? old : 0; if (on > 0) v = add('away', v * (1 - f.rusty.pct / 100 * on), { gap: f.rusty.gap }); }
      }
      const inside = k !== 'hard' ? like.length ? !!like[n - 1].run.tread : !!state.settings.tread : !!state.settings.tread, h = !inside && c != null ? heat(c) : 0; if (c != null && !inside) v = add('heat', v * (1 - h), { c });
      const same = k === 'hard' ? like.filter(x => S[x.run.type].main === S[type].main) : like, hrs = same.filter(x => x.hr).slice(-6).map(x => x.hr);
      return { date, type, k, v, n, hr: hrs.length ? Math.round(median(hrs)) : null, steps };
    }
    // How wide the range is comes from how far off the same kind of forecast has been. It starts from a guess worth four runs: 4.5% for easy runs, 3% for reps.
    // 1.28 spreads on either side should hold eight runs in ten.
    const soft = k => k !== 'hard', wide = (k, errs) => { const s0 = soft(k) ? 0.045 : 0.03, E = errs.slice(-16).map(e => clamp(e, -0.12, 0.12)); return Math.max(0.015, 1.28 * Math.sqrt((4 * s0 * s0 + E.reduce((a, e) => a + e * e, 0)) / (4 + E.length))); };
    const range = (g, errs) => { const h = wide(g.k, errs); return { ...g, half: h, lo: g.v * (1 - h), hi: g.v * (1 + h), learn: g.n < ENOUGH }; };

    // Every finished run of late against a forecast made from the runs before it. kept: forecasts that were really saved before the run.
    const kept = state.settings.hist?.fc || {}, log = [], errs = { soft: [], hard: [] };
    for (const r of runs.filter(r => diff(state.today, r.date) <= 120 && kind(r.type)).slice(-40)) {
      const a = fact(r); if (!a) continue; const E = errs[soft(a.k) ? 'soft' : 'hard'], g = guess(r.date, r.type, r.tread ? null : r.temp ?? null); if (!g || soft(a.k) && g.n < 2) continue;
      let x = range(g, E); const q = kept[r.date], live = Array.isArray(q) && q[0] === a.k && q[1] > 0 && q[2] >= q[1]; if (live) { const hi = 1000 / q[1], lo = 1000 / q[2]; x = { ...x, lo, hi, v: 2000 / (q[1] + q[2]), hr: q[3] || x.hr }; }
      E.push(a.v / g.v - 1); log.push({ run: r, k: a.k, real: a.v, hrReal: a.hr ? Math.round(a.hr) : null, lo: x.lo, hi: x.hi, v: x.v, hr: x.hr, live, half: (x.hi - x.lo) / 2 / x.v, off: a.v / x.v - 1, hit: Math.round(1000 / a.v) >= Math.round(1000 / x.hi) && Math.round(1000 / a.v) <= Math.round(1000 / x.lo) });
    }
    const next = (date, type, c) => { const g = guess(date, type, c); return g && range(g, errs[soft(g.k) ? 'soft' : 'hard']); };
    return { next, log, kind };
  }
  // A forecast as it is saved: the kind of run, the fast and the slow end in seconds a kilometer, and heart rate.
  const pack = x => [x.k, Math.round(1000 / x.hi), Math.round(1000 / x.lo), x.hr || 0];

  // Why a run may have missed, from its own numbers only. Nothing is claimed when they do not show it.
  function why(x) {
    const r = x.run, slow = x.real < x.lo, d = x.hr && x.hrReal ? x.hrReal - x.hr : 0, up = r.up > 0 && r.km ? r.up / r.km : 0;
    if (slow && !r.tread && r.temp != null && heat(r.temp) >= 0.03) return { id: 'hot', temp: r.temp };
    if (slow && up >= 15) return { id: 'hills', up: r.up }; if (!slow && d >= 5) return { id: 'harder', d }; if (slow && d <= -5) return { id: 'easier', d: -d }; if (slow && d >= 5) return { id: 'costly', d };
    return { id: 'none' };
  }
  root.Forecast = { reader, pack, why, kindOf, ENOUGH };
  if (typeof module !== 'undefined') module.exports = root.Forecast;
})(typeof window !== 'undefined' ? window : globalThis);
