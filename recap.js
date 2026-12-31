// The week and the month against older versions of the same runner. Only true comparisons, a lighter week is never a failure, and nothing asks for more.
(function (root) {
  const C = root.Coach || require('./engine.js'), sum = a => a.reduce((s, x) => s + x, 0);
  // As the crow flies from San Jose, where run club is. Nearest first.
  const HOME = [37.3382, -121.8863], PLACES = [['Santa Clara', 37.3541, -121.9552], ['Sunnyvale', 37.3688, -122.0363], ['Mountain View', 37.3861, -122.0839], ['Palo Alto', 37.4419, -122.143], ['Santa Cruz', 36.9741, -122.0308], ['Oakland', 37.8044, -122.2712], ['San Francisco', 37.7749, -122.4194], ['Monterey', 36.6002, -121.8947], ['Napa', 38.2975, -122.2869], ['Sacramento', 38.5816, -121.4944], ['Fresno', 36.7378, -119.7871], ['Lake Tahoe', 38.9399, -119.9772], ['Reno', 39.5296, -119.8138], ['Santa Barbara', 34.4208, -119.6982], ['Los Angeles', 34.0522, -118.2437], ['Las Vegas', 36.1699, -115.1398], ['San Diego', 32.7157, -117.1611], ['Portland', 45.5152, -122.6784], ['Phoenix', 33.4484, -112.074], ['Seattle', 47.6062, -122.3321], ['Vancouver', 49.2827, -123.1207], ['Denver', 39.7392, -104.9903], ['Mexico City', 19.4326, -99.1332], ['Chicago', 41.8781, -87.6298], ['Honolulu', 21.3069, -157.8583], ['New York', 40.7128, -74.006], ['Tokyo', 35.6762, 139.6503]]
    .map(([name, a, b]) => { const R = Math.PI / 180, h = Math.sin((a - HOME[0]) * R / 2) ** 2 + Math.cos(a * R) * Math.cos(HOME[0] * R) * Math.sin((b - HOME[1]) * R / 2) ** 2; return { name, km: 2 * 6371 * Math.asin(Math.sqrt(h)) }; }).sort((a, b) => a.km - b.km);
  // Lengths people can picture, in km.
  const THINGS = [[1.834, 'the Brooklyn Bridge'], [2.737, 'the Golden Gate Bridge'], [21.6, 'Manhattan, end to end'], [33.3, 'the English Channel at its narrowest'], [36, 'Loch Ness'], [82, 'the Panama Canal'], [116, 'the shore of Lake Tahoe'], [193, 'the Suez Canal'], [446, 'the Grand Canyon']];
  const TIMES = { 2: 'twice', 3: 'three times', 4: 'four times', 5: 'five times', 6: 'six times', 7: 'seven times', 8: 'eight times', 9: 'nine times', 10: 'ten times' };
  function thing(km, turn) {
    const all = THINGS.map(([k, t]) => ({ t, x: km / k })).filter(o => o.x >= 1 && o.x < 10.5 && Math.abs(o.x - Math.round(o.x)) < 0.12 * Math.min(3, o.x) + 0.02).map(o => ({ ...o, n: Math.round(o.x) })); if (!all.length) return null; const o = all[turn % all.length];
    return o.n === 1 ? `About the length of ${o.t}.` : `About ${TIMES[o.n]} the length of ${o.t}.`;
  }
  const journey = km => { const i = PLACES.findIndex(p => p.km > km), at = i < 0 ? PLACES[PLACES.length - 1] : PLACES[i - 1] || null, next = i < 0 ? null : PLACES[i]; return { km, at, next, left: next ? next.km - km : 0, share: next ? (km - (at?.km || 0)) / (next.km - (at?.km || 0)) : 1 }; };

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
    for (const r of before) { const f = span(k, r.date, o.wend).from; best[f] = (best[f] || 0) + r.km; } const top = Math.max(0, ...Object.values(best)), J = journey(total), P0 = journey(total - now.km);
    // What improved, strongest first. Each needs enough data behind it.
    const heads = [], ago = [...cols].reverse().find(x => x.key !== 'last' && x.easy); if (now.easy && ago && now.easy / ago.easy > 1.01) heads.push({ k: 'easy', now: now.easy, then: ago.easy, col: ago });
    if (was && now.long > was + 0.1) heads.push({ k: 'long', now: now.long, then: was }); if (Object.keys(best).length >= 2 && now.km > top + 0.5) heads.push({ k: 'most', now: now.km, then: top });
    const old = [...cols].reverse().find(x => x.key !== 'last' && x.km > 0); if (old && now.km > old.km * 1.1 && !(heads.some(h => h.k === 'most'))) heads.push({ k: 'up', now: now.km, then: old.km, col: old });
    const farOld = [...cols].reverse().find(x => x.key !== 'last' && x.long > 0); if (farOld && now.long > farOld.long * 1.15 && !heads.some(h => h.k === 'long')) heads.push({ k: 'longup', now: now.long, then: farOld.long, col: farOld });
    const mood = !now.n ? o.off ? 'off' : 'none' : o.light ? 'light' : heads.length ? 'up' : 'steady', turn = Math.round(C.diff(s.from, '2026-01-05') / 7), town = PLACES.filter(p => p.km <= now.km && p.km >= now.km * 0.6).pop();
    return { kind: k, ...s, partial, now, cols, heads, mood, total, first, journey: J, passed: now.km > 0 && J.at && J.at !== P0.at ? J.at : null, fact: town ? { town } : { text: thing(now.km, Math.abs(turn)) }, older: s.from > first, newer: !partial };
  }
  root.Recap = { build, span, back, journey, thing, PLACES, addMonths };
  if (typeof module !== 'undefined') module.exports = root.Recap;
})(typeof window !== 'undefined' ? window : globalThis);
