// The week and the month against older versions of the same runner. Only true comparisons, a lighter week is never a failure, and nothing asks for more.
(function (root) {
  const C = root.Coach || require('./engine.js'), sum = a => a.reduce((s, x) => s + x, 0);
  const monthOf = d => d.slice(0, 7), addMonths = (d, n) => { const x = C.at(monthOf(d) + '-01'); x.setMonth(x.getMonth() + n); return C.iso(x); };
  const span = (kind, at, wend) => { if (kind === 'month') { const from = monthOf(at) + '-01'; return { from, to: C.addDays(addMonths(from, 1), -1) }; } const from = C.weekStart(at, wend); return { from, to: C.addDays(from, 6) }; };
  const back = (kind, from, n) => kind === 'month' ? addMonths(from, -n) : C.addDays(from, -7 * n);

  // Speed on easy runs, moved to one heart rate so that days can be compared. Treadmills, estimates and phone distances stay out.
  function easy(runs, from, to, ref, rest) {
    const a = runs.filter(r => r.date >= from && r.date <= to && C.catOf(r) === 'easy' && !r.est && !r.tread && r.src !== 'phone' && r.hr > rest + 25 && r.km > 2).map(r => r.km * 1000 / r.min / 60 * (ref - rest) / (r.hr - rest)); return a.length >= 3 ? C.median(a) : null;
  }
  function cut(runs, kind, s, ref, rest) {
    const g = runs.filter(r => r.date >= s.from && r.date <= s.to), far = g.filter(r => !r.est);
    // One week holds too few easy runs to judge pace, so weeks look at the four weeks that end there.
    return { ...s, n: g.length, km: sum(g.map(r => r.km)), min: sum(g.map(r => r.min)), long: Math.max(0, ...far.map(r => r.km)), days: new Set(g.map(r => r.date)).size, easy: easy(runs, kind === 'month' ? s.from : C.addDays(s.to, -27), s.to, ref, rest) };
  }
  // o: runs, today, kind, at, wend, ref and rest (heart rates), light (a planned lighter week), off (time off in the period)
  function build(o) {
    const runs = o.runs.filter(r => r.date <= o.today && r.km > 0 && r.min > 0).sort((a, b) => a.date < b.date ? -1 : 1), first = runs[0]?.date || o.today, k = o.kind, s = span(k, o.at, o.wend), c = x => cut(runs, k, x, o.ref, o.rest), one = n => span(k, back(k, s.from, n), o.wend), now = c(s), partial = s.to >= o.today;
    const start = span(k, first, o.wend), full = start.from < first && start.from < s.from ? span(k, k === 'month' ? addMonths(first, 1) : C.addDays(start.from, 7), o.wend) : start, has = x => x.to >= first && x.from < s.from;
    const cols = [{ key: 'last', ...one(1) }, { key: 'ago', ...one(k === 'month' ? 3 : 4) }, { key: 'far', ...one(k === 'month' ? 6 : 12) }].filter(has).map(x => ({ ...c(x), key: x.key })), firstOne = has(full) && !cols.some(x => x.from <= full.from) ? { ...c(full), key: 'first' } : null; if (firstOne) cols.push(firstOne);
    const before = runs.filter(r => r.date < s.from), total = sum(runs.filter(r => r.date <= s.to).map(r => r.km)), was = Math.max(0, ...before.filter(r => !r.est).map(r => r.km)), best = {};
    for (const r of before) { const f = span(k, r.date, o.wend).from; best[f] = (best[f] || 0) + r.km; } const top = Math.max(0, ...Object.values(best));
    // What improved, strongest first. Each needs enough data behind it.
    const heads = [], ago = [...cols].reverse().find(x => x.key !== 'last' && x.easy); if (now.easy && ago && now.easy / ago.easy > 1.01) heads.push({ k: 'easy', now: now.easy, then: ago.easy, col: ago });
    if (was && now.long > was + 0.1) heads.push({ k: 'long', now: now.long, then: was }); if (Object.keys(best).length >= 2 && now.km > top + 0.5) heads.push({ k: 'most', now: now.km, then: top });
    const old = [...cols].reverse().find(x => x.key !== 'last' && x.km > 0); if (old && now.km > old.km * 1.1 && !(heads.some(h => h.k === 'most'))) heads.push({ k: 'up', now: now.km, then: old.km, col: old });
    const farOld = [...cols].reverse().find(x => x.key !== 'last' && x.long > 0); if (farOld && now.long > farOld.long * 1.15 && !heads.some(h => h.k === 'long')) heads.push({ k: 'longup', now: now.long, then: farOld.long, col: farOld });
    const mood = !now.n ? o.off ? 'off' : 'none' : o.light ? 'light' : heads.length ? 'up' : 'steady';
    return { kind: k, ...s, partial, now, cols, heads, mood, total, first, older: s.from > first, newer: !partial };
  }
  /* ---------- what each week's quail remembers ---------- */
  // Worked out from the saved runs every time and never stored. One thing for each week, the rarest first. Most weeks leave none, so that one stands out.
  // Returns {week start: {n, fit, km}}: n counts the weeks with a run, fit is what the quail carries or wears.
  const MARKS = [5, 8, 10, 13, 16, 19, 21];
  // off: time off, where an injury or illness gives the same travel bag to the week the runner comes back in.
  function keeps(runs, wend, today, off) {
    const by = {}, out = {}; for (const r of runs) if (r.date <= today) (by[C.weekStart(r.date, wend)] ||= []).push(r);
    let far = 0, last = null, n = 0; const ends = [].concat(off || []).filter(o => o && o.to && ['hurt', 'ill'].includes(o.why)).map(o => o.to), sick = k => ends.some(e => by[k].some(r => r.date > e) && !runs.some(r => r.date > e && r.date < k));
    for (const k of Object.keys(by).sort()) {
      const g = by[k], real = g.filter(r => !r.est), long = Math.max(0, ...real.map(r => r.km)), hurt = x => x.some(r => r.pain >= 4), gap = last && C.diff(k, last) > 7, mark = n && MARKS.some(m => far < m && long >= m), out1 = g.filter(r => !r.tread), o = { n: ++n, fit: '', km: long };
      if (g.some(r => r.type === 'race')) o.fit = 'medal';
      else if (gap || last && hurt(by[last]) && !hurt(g) || sick(k)) o.fit = 'pack', o.why = gap && !sick(k) ? 'away' : 'hurt';
      else if (g.some(r => r.type === 'test' || r.type === 'tuneup')) o.fit = 'band';
      else if (mark) o.fit = 'scarf';
      else if (out1.some(r => r.wet)) o.fit = 'hat';
      else if (out1.some(r => r.temp > 24)) o.fit = 'shades';
      far = Math.max(far, long); last = k; out[k] = o;
    }
    return out;
  }
  root.Recap = { keeps, build, span, back, addMonths };
  if (typeof module !== 'undefined') module.exports = root.Recap;
})(typeof window !== 'undefined' ? window : globalThis);
