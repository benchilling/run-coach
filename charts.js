/* Run coach charts: hand-written SVG, no libraries. Defines window.Charts.
   Every kind turns the data S into one plain model (finding, axes, marks, points, table);
   one renderer draws all models. Data text is always escaped or set as textContent. */
(function (root) {
  'use strict';
  const DAY = 864e5, MI = 1.609344, round = Math.round;
  const ok = x => typeof x === 'number' && isFinite(x), pos = x => ok(x) && x > 0, p0 = x => pos(x) ? x : 0;
  const txt = x => typeof x === 'string' ? x : '', whole = x => pos(x) ? round(x) : '';
  const arr = x => Array.isArray(x) ? x.filter(o => o && typeof o === 'object') : [], last = a => a[a.length - 1];
  const join = (list, sep = ', ') => list.filter(Boolean).join(sep);
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const mean = a => a.reduce((s, x) => s + x, 0) / a.length, sum = (a, k) => a.reduce((s, o) => s + p0(o[k]), 0);
  const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };

  /* ---- dates are whole day numbers, so time zones and clock changes never matter ---- */
  const dn = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / DAY : null; };
  const show = (n, o) => new Date(n * DAY).toLocaleDateString('en-US', { ...o, timeZone: 'UTC' });
  const md = n => show(n, { month: 'short', day: 'numeric' }), wmd = n => show(n, { weekday: 'short', month: 'short', day: 'numeric' });
  function ago(n, today) {
    const d = today - n;
    if (d >= 45) return 'in ' + show(n, { month: 'long', ...(d > 300 ? { year: 'numeric' } : {}) });
    return d >= 11 ? `${round(d / 7)} weeks ago` : `on ${md(n)}`;
  }
  const cap1 = s => s.replace(/^./, c => c.toUpperCase());
  const dated = (list, E) => arr(list).map(o => ({ ...o, n: dn(o.date) })).filter(o => o.n != null && o.n <= E.today).sort((a, b) => a.n - b.n);

  /* ---- numbers as text ---- */
  const one = x => x.toFixed(1).replace(/\.0$/, ''), two = x => String(x).padStart(2, '0');
  const hm = min => { const m = round(min); return `${Math.floor(m / 60)}:${two(m % 60)}`; };
  const clock = s => { s = round(s); return s < 3600 ? hm(s) : `${Math.floor(s / 3600)}:${two(Math.floor(s % 3600 / 60))}:${two(s % 60)}`; };
  const hours = h => { const m = round(h * 60); return `${Math.floor(m / 60)}h ${two(m % 60)}m`; };
  const word = n => ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][n] || String(n);

  function env(opts) {
    const o = opts || {}, km = o.units === 'km', k = km ? 1 : MI, t = new Date(), unit = km ? 'kilometer' : 'mile', dist = x => one(x / k);
    return {
      k, unit, dist, U: km ? 'km' : 'mi', a: km ? 'a km' : 'a mile', tile: o.size === 'tile', raw: o.range,
      range: o.range === 0 || o.range === 28 ? o.range : 84,
      today: dn(o.today) ?? Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / DAY,
      D: x => x / k, sec: v => 1000 * k / v, pace: v => clock(1000 * k / v), long: x => `${dist(x)} ${unit}${dist(x) === '1' ? '' : 's'}`
  }; }
  const start = (E, first) => Math.max(E.range ? E.today - E.range + 1 : -1e9, Math.min(first, E.today - 27));

  /* Smallest step that leaves three ticks or fewer. */
  const STEP = {
    dist: [1, 2, 5, 10, 15, 20, 25, 50, 100], num: [1, 2, 4, 5, 10, 20, 25, 50, 100],
    pace: [5, 10, 15, 30, 60, 120, 300, 600, 1800], min: [5, 10, 15, 30, 60, 90, 120, 180, 240, 300, 600]
  };
  function ticks(lo, hi, steps) {
    for (const s of steps) {
      const out = [];
      for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + 1e-9 && out.length < 4; v += s) out.push(v);
      if (out.length < 4) return out;
    }
    return [lo, hi];
  }
  /* Pad a value range, and keep it wide enough that noise does not look like news. */
  function pad(v, least, by = 0.12) {
    const lo = Math.min(...v), hi = Math.max(...v), add = Math.max((least - (hi - lo)) / 2, (hi - lo) * by, 0);
    return [lo - add, hi + add];
  }

  /* ---- marks ---- */
  const f1 = x => x.toFixed(1);
  const path = (pts, gap) => pts.map((p, i) => (i && !(gap && p[2] - pts[i - 1][2] > gap) ? 'L' : 'M') + f1(p[0]) + ' ' + f1(p[1])).join('');
  const line = (d, c, w = 2) => `<path d="${d}" class="ch-line" style="stroke:var(--${c});stroke-width:${w}"/>`;
  const dot = ([x, y], c, cls = '', r = 4) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${r}" class="ch-dot ${cls}" style="--c:var(--${c})"/>`;
  const box = (x, y, w, h, c, cls = '') => h > 0 && w > 0 ?
    `<rect x="${f1(x)}" y="${f1(y)}" width="${f1(w)}" height="${f1(h)}" class="${cls}" style="fill:var(--${c})"/>` : '';
  function bar(x, y, w, bot, c) {
    const h = bot - y, r = Math.min(4, w / 2, h), R = f1(r), up = f1(-r);
    return h <= 0.3 ? '' : `<path d="M${f1(x)} ${f1(bot)}V${f1(y + r)}q0 ${up} ${R} ${up}h${f1(w - 2 * r)}q${R} 0 ${R} ${R}V${f1(bot)}z" style="fill:var(--${c})"/>`;
  }
  const colW = bw => Math.min(24, Math.max(1.5, bw - Math.max(bw < 6 ? 1 : 2, bw * 0.25)));
  const tip = (g, pts) => g.tile && pts.length ? dot(last(pts), 'ink', '', 3.5) : '';

  let pen;
  function wide(t, font = '500 13px ') {
    pen = pen || document.createElement('canvas').getContext('2d');
    pen.font = font + (getComputedStyle(document.body).fontFamily || 'sans-serif');
    return pen.measureText(t).width;
  }
  /* Place direct labels where they fit: skip a side that leaves the plot, hits another label or covers more dots. */
  function labels(list, g, avoid = []) {
    const used = [], h = 15;
    return list.filter(Boolean).map(({ at: [x, y], t, sides, shy }) => {
      const w = wide(t); let best = null;
      for (const s of sides.split(' ')) {
        const l = Math.max(g.l, Math.min(g.r - w, s === 'left' ? x - w - 9 : s === 'right' ? x + 9 : x - w / 2));
        const c = s === 'up' ? y - 9 - h : s === 'down' ? y + 9 : y - h / 2, beside = s === 'left' || s === 'right';
        if (c < g.top - 1 - g.head || c + h > g.bot + 1 || beside && l < x + 6 && l + w > x - 6) continue;
        if (used.some(u => l < u[1] + 5 && l + w > u[0] - 5 && c < u[3] && c + h > u[2])) continue;
        const hit = avoid.filter(p => p[0] > l - 4 && p[0] < l + w + 4 && p[1] > c - 4 && p[1] < c + h + 4).length;
        if (!best || hit < best.hit) best = { l, c, hit };
      }
      if (!best || shy && best.hit) return '';
      used.push([best.l, best.l + w, best.c, best.c + h]);
      return `<text x="${f1(best.l)}" y="${f1(best.c + 12)}" class="ch-lab">${esc(t)}</text>`;
    }).join('');
  }
  const dateLabels = (x0, E, x1 = E.today) => { const mid = round((x0 + E.today) / 2); return [[x0, md(x0)], [x1, 'Today'], [mid, md(mid)]]; };
  const none = (finding, plots, note) => ({ empty: true, finding, note, plots: plots || [{ cap: '' }], x: [0, 1], pts: [], key: [], xl: [] });

  /* ==== the kinds ==== */
  const K = {};

  K.arc = {
    title: 'Plan arc', question: 'Am I on course for race day?',
    build(S, E) {
      const cap = `${E.U === 'mi' ? 'Miles' : 'Kilometers'} per week`, many = E.unit + 's', P = E.dist, race = S.race || {}, rd = dn(race.date);
      const all = arr(S.weeks).map(w => ({ ...w, n: dn(w.start), plan: ok(w.plan) ? p0(w.plan) : null, done: p0(w.done), phase: txt(root.Coach?.PHASE[w.phase]?.name || w.phase) }))
        .filter(w => w.n != null && !(w.w < 0)).sort((a, b) => a.n - b.n), first = all.findIndex(w => ok(w.plan)), plan = first < 0 ? [] : all.slice(first);
      if (!plan.length && !sum(all, 'done')) return none('Add a race date to see the road there.', [{ cap }]);
      /* 12 weeks shows 4 back and 8 ahead; with no range given the whole plan is the point. */
      const cur = all.findIndex(w => w.cur), ci = cur >= 0 ? cur : all[0].n > E.today ? 0 : all.length - 1, range = E.raw == null ? 0 : E.range;
      const from = range ? Math.max(0, Math.min(all.length - range / 7, ci - (range === 28 ? 1 : 4))) : 0;
      const W = range ? all.slice(from, from + range / 7) : all, c = all[cur], i = plan.indexOf(c), wi = W.indexOf(c), z = last(W);
      let finding = 'Add a race date to see the road there.';
      if (i >= 0) {
        finding = `Week ${(S.weekNo || [i + 1])[0]} of ${(S.weekNo || [0, plan.length])[1]}. ` +
          (!ok(c.plan) ? `${P(c.done)} ${many} so far.` : c.done <= c.plan ? `${P(c.done)} of ${P(c.plan)} planned ${many} so far.` : `${P(c.done)} ${many} so far, ${P(c.plan)} planned.`);
      } else if (plan.length && plan[0].n > E.today) finding = `The plan starts ${md(plan[0].n)}: ${plan.length} weeks, first one ${P(plan[0].plan)} ${many}.`;
      else if (plan.length) {
        finding = `The plan is complete. ${round(E.D(sum(plan, 'done')))} of ${round(E.D(sum(plan, 'plan')))} planned ${many} over ${plan.length} weeks.`;
      }
      const top = Math.max(...W.map(w => E.D(Math.max(p0(w.plan), w.done))), 5) * 1.06, phases = [];
      W.forEach((w, j) => {
        const p = last(phases); if (!w.phase) return;
        if (p && p.name === w.phase && p.b === j) p.b++; else phases.push({ name: w.phase, a: j, b: j + 1 });
      });
      return {
        finding, brief: i >= 0 && ok(c.plan) ? `${P(c.done)} of ${P(c.plan)} ${many} this week` : finding, cols: true,
        x: [0, W.length], def: wi >= 0 ? wi : W[0].n > E.today ? 0 : W.length - 1,
        xl: [[0.5, md(W[0].n)], [W.length - 0.5, z.w === 0 ? `Race ${md(rd ?? z.n + 6)}` : md(z.n)], wi > 0 && wi < W.length - 1 && [wi + 0.5, 'Now']],
        plots: [{
          cap, extra: 26, lo: 0, hi: top, ticks: ticks(0, top, STEP.dist), fmt: String,
          draw(g) {
            const w = colW(g.bw), col = (j, km, color) => bar(g.X(j + 0.5) - w / 2, g.Y(E.D(km)), w, g.bot, color);
            const rule = p => {
              const a = g.X(p.a) + 1, b = g.X(p.b) - 1;
              return box(a, g.top - 9, b - a, 3, 'edge') + (wide(p.name) < b - a ? `<text x="${f1(a)}" y="${g.top - 14}">${esc(p.name)}</text>` : '');
            };
            return W.map((o, j) => col(j, p0(o.plan), 'field') + col(j, o.done, 'ink')).join('') + (g.tile ? '' : phases.map(rule).join(''));
        } }],
        pts: W.map((o, j) => ({
          x: j + 0.5, a: !ok(o.plan) ? `${P(o.done)} ${E.U}, before the plan` :
            o.past || o.cur ? `${P(o.done)} of ${P(o.plan)} ${E.U}${o.cur ? ' so far' : ''}` : `${P(o.plan)} ${E.U} planned`,
          b: join([`Week of ${md(o.n)}`, o.phase, o.down && 'lighter week', o.test && 'test week', o.w === 0 && 'race week'])
        })),
        key: [['box', 'ink', 'Done'], ['box', 'field', 'Planned']],
        note: race.virtual && rd != null ? `No race date set, so this assumes ${show(rd, { month: 'long', day: 'numeric', year: 'numeric' })}.` : '',
        head: ['Week of', 'Phase', `Planned, ${E.U}`, `Done, ${E.U}`],
        rows: W.map(o => [md(o.n), o.phase, ok(o.plan) ? P(o.plan) : '', o.past || o.cur ? P(o.done) : ''])
    }; }
  };

  K.ladder = {
    title: 'Long run ladder', question: 'How far from race distance?',
    build(S, E) {
      const race = pos(S.raceKm) ? S.raceKm : 21.0975, rd = dn((S.race || {}).date), next = pos(S.longNext) ? S.longNext : null;
      const cap = `Long runs, ${E.unit}s`, ref = { v: E.D(race), t: `Race distance ${E.dist(race)}` };
      const ran = dated(S.runs, E).filter(r => pos(r.km)), runs = ran.filter(r => r.long), best = Math.max(0, ...runs.map(r => r.km));
      const recent = Math.max(p0(S.longest), ...ran.filter(r => r.n >= E.today - 30).map(r => r.km));
      if (!runs.length && !pos(S.longest)) return none('Your first long run starts this.', [{ cap, ref }]);
      const x0 = start(E, runs.length ? runs[0].n : E.today), R = runs.filter(r => r.n >= x0), nx = E.today + 4;
      const ahead = E.range ? [] : arr(S.weeks).map(w => ({ race: w.w === 0, n: w.w === 0 && rd != null ? rd : dn(w.start) + 5, km: w.planLong }))
        .filter(w => pos(w.km) && w.n > E.today + 5), end = last(ahead), x1 = end ? end.n : next ? nx : E.today;
      const top = Math.max(E.D(race) * 1.12, E.D(best) * 1.1, ...ahead.map(w => E.D(w.km) * 1.08));
      const max = R.filter(r => r.n >= E.today - 30).reduce((a, r) => !a || r.km >= a.km ? r : a, null);
      return {
        finding: (recent ? `Longest in the last 30 days is ${E.long(recent)}.` : `No long run in the last 30 days. Your best is ${E.long(best)}.`) +
          (next ? ` Next can reach ${E.dist(next)}.` : best >= race - 0.1 ? ' Race distance is done.' : ''),
        brief: `Longest ${E.long(recent || best)}${next ? `, next up to ${E.dist(next)}` : ''}`, x: [x0, x1], def: Math.max(0, R.length - 1), rest: { a: 'No long runs logged in this range', b: '' },
        xl: [[x0, md(x0)], [x1, end ? (end.race ? 'Race ' : '') + md(x1) : next ? 'Next' : 'Today'], end && [E.today, 'Now']],
        plots: [{
          cap, ref, lo: 0, hi: top, ticks: ticks(0, top, STEP.dist), fmt: String,
          draw(g) {
            const at = o => [g.X(o.n), g.Y(E.D(o.km))], big = g.bw * 7 > 13, nxt = { n: nx, km: next };
            const stick = (o, c) => line(`M${f1(g.X(o.n))} ${f1(g.bot)}V${f1(g.Y(E.D(o.km)))}`, c);
            return ahead.map(o => stick(o, 'field') + dot(at(o), 'edge', 'hollow', big ? 4 : 2.5)).join('') +
              R.map(o => stick(o, 'ink') + dot(at(o), 'ink', '', big ? 4.5 : 3)).join('') + (next ? stick(nxt, 'edge') + dot(at(nxt), 'ink', 'hollow', 4.5) : '') +
              (g.tile ? '' : labels([next && { at: at(nxt), t: `${E.dist(next)} next`, sides: 'up right' },
                max && { at: at(max), t: E.dist(max.km), sides: 'up left', shy: true }], g, [...R, ...ahead].map(at)));
        } }],
        pts: [
          ...R.map(r => ({ x: r.n, y: [E.D(r.km)], a: `${E.dist(r.km)} ${E.U}`,
            b: join([wmd(r.n), pos(r.min) && `${E.pace(r.km * 1000 / r.min / 60)} /${E.U}`, pos(r.hr) && `${round(r.hr)} bpm average`]) })),
          next && { x: nx, y: [E.D(next)], a: `Up to ${E.dist(next)} ${E.U}`, b: 'The limit for your next long run' },
          ...ahead.map(w => ({ x: w.n, y: [E.D(w.km)], a: `${E.dist(w.km)} ${E.U} planned`, b: w.race ? 'Race day' : `Week of ${md(w.n - 5)}` }))
        ].filter(Boolean),
        key: [['dot', 'ink', 'Done'], next && ['ring', 'ink', 'Next limit'], end && ['ring', 'edge', 'Planned']], head: ['Date', `Distance, ${E.U}`, 'Time', 'bpm'],
        rows: [...R.map(r => [md(r.n), E.dist(r.km), pos(r.min) ? clock(r.min * 60) : '', whole(r.hr)]),
          ...ahead.map(w => [w.race ? `Race ${md(w.n)}` : `Week of ${md(w.n - 5)}`, `${E.dist(w.km)} planned`, '', ''])]
    }; }
  };

  K.easyPace = {
    title: 'Easy pace at the same heart rate', question: 'Is my base growing?',
    build(S, E) {
      const ref = pos(S.easyRef) ? `${round(S.easyRef)} bpm` : '', cap = `Pace per ${E.unit}${ref ? ` at ${ref}` : ''}, faster is up`;
      const all = dated(S.easy, E).filter(r => pos(r.v)), x0 = all.length ? start(E, all[0].n) : 0;
      if (all.length < 3) return none(`Needs three easy runs with heart rate. You have ${all.length ? word(all.length).toLowerCase() : 'none yet'}.`, [{ cap }]);
      const R = all.filter(r => r.n >= x0).map(r => ({ ...r, s: E.sec(r.v), tread: !!r.tread }));
      if (!R.length) return none(`No easy runs with heart rate in this range. The latest was ${md(last(all).n)}.`, [{ cap }]);
      /* Belt and road paces do not compare, so each surface gets its own median and the busier one gets the line. */
      const sets = [true, false].map(tread => {
        const L = R.filter(r => r.tread === tread), med = L.map((r, i) => ({ n: r.n, s: median(L.slice(Math.max(0, i - 3), i + 1).map(o => o.s)) })).slice(2);
        return { tread, L, med };
      });
      const main = sets[0].L.length >= sets[1].L.length ? sets[0] : sets[1], both = sets.every(s => s.L.length), old = main.L.slice(0, 4);
      const now = median(main.L.slice(-4).map(r => r.s)), d = round(median(old.map(r => r.s))) - round(now), when = round(mean(old.map(r => r.n)));
      const early = main.L.length < 8 || E.today - when < 14, change = `${Math.abs(d)} seconds ${E.a} ${d > 0 ? 'faster' : 'slower'} than ${ago(when, E.today)}`;
      const lead = `${both ? main.tread ? 'On the treadmill at' : 'Outdoors at' : 'At'} ${ref || 'the same heart rate'} you run`, pace = `${clock(now)} ${E.a}`;
      const [lo, hi] = pad(R.map(r => r.s), 40);
      return {
        finding: early ? `${lead} about ${pace}. Too early to call a trend.` :
          Math.abs(d) < 5 ? `${lead} ${pace}, level with ${ago(when, E.today).replace(/^in |^on /, '')}.` : `${lead} ${change}.`,
        brief: early ? `About ${pace}` : Math.abs(d) < 5 ? `Steady at ${pace}` : change, x: [x0, E.today], def: R.length - 1, xl: dateLabels(x0, E),
        plots: [{
          cap, lo, hi, flip: true, ticks: ticks(lo, hi, STEP.pace), fmt: clock,
          draw(g) {
            const med = main.med.map(o => [g.X(o.n), g.Y(o.s), o.n]), r = g.bw * (E.today - x0) / R.length < 9 ? 3 : 4;
            return (g.tile ? '' : R.map(o => dot([g.X(o.n), g.Y(o.s)], 'easy', o.tread ? 'hollow faint' : 'faint', r)).join('')) + line(path(med, 10), 'easy', 2.5) + tip(g, med);
        } }],
        pts: R.map(r => ({
          x: r.n, y: [r.s], a: `${clock(r.s)} /${E.U}${ref ? ` at ${ref}` : ''}`,
          b: `${wmd(r.n)}, ${r.tread ? 'treadmill' : 'outdoor'}.` + (pos(r.raw) ? ` Ran ${E.pace(r.raw)}${pos(r.hr) ? ` at ${round(r.hr)} bpm` : ''}.` : '')
        })),
        key: [...sets.map(s => s.L.length && [s.tread ? 'ring' : 'dot', 'easy', (s.tread ? 'Treadmill' : 'Outdoor') + (s.med.length ? `, now ${clock(last(s.med).s)}` : '')]),
          main.med.length > 1 && ['line', 'easy', `Middle of the last 4${both ? main.tread ? ' on the treadmill' : ' outdoors' : ' runs'}`]],
        head: ['Date', ref ? `At ${ref}` : 'Adjusted', 'Actual', 'bpm', 'Where'],
        rows: R.map(r => [md(r.n), clock(r.s), pos(r.raw) ? E.pace(r.raw) : '', whole(r.hr), r.tread ? 'Treadmill' : 'Outdoor'])
    }; }
  };

  /* Values that hold until the next one arrives: keep changes only, and carry the value in force into the range. */
  function held(list, E, same) {
    const all = list.filter((o, i) => !i || !same(o, list[i - 1])).map(o => ({ ...o, set: o.n })), x0 = start(E, all[0].n);
    const before = last(all.filter(o => o.n < x0)), R = all.filter(o => o.n >= x0);
    /* A change made today still gets a visible step, so the axis ends a little past it. */
    return { x0, R: before ? [{ ...before, n: x0 }, ...R] : R, x1: Math.max(E.today, last(all).n + (E.today - x0) * 0.08) };
  }
  const steps = (R, g, k, end) => R.map((o, i) => (i ? 'H' : 'M') + f1(g.X(o.n)) + (i ? 'V' : ' ') + f1(g.Y(o[k]))).join('') + 'H' + f1(g.X(end));

  K.threshold = {
    title: 'Your one hour pace', question: 'Is the pace I can hold for an hour improving?',
    build(S, E) {
      const list = dated(S.thr, E).filter(o => pos(o.v)).map(o => ({ ...o, s: E.sec(o.v) })), need = pos((S.goal || {}).need) ? E.sec(S.goal.need) : null, cap = `Pace per ${E.unit}, faster is up`, ref = need && { v: need, t: `Goal needs ${clock(need)}` };
      if (!list.length) return none('Log a 20 minute test to set this.', [{ cap }]);
      const same = (a, b) => round(a.s) === round(b.s), { x0, x1, R } = held(list, E, same), a = R[0], z = last(R), now = `${clock(z.s)} ${E.a}`, slower = z.s > a.s;
      const [lo, hi] = pad([...R.map(o => o.s), ...(need && !E.tile ? [need] : [])], 40, 0.25);
      return {
        finding: R.length < 2 ? `${now}, set ${ago(z.set, E.today)}. ${list.length > 1 ? 'No change since.' : 'One measurement so far.'}` :
          same(a, z) ? `${now}, the same as ${ago(a.set, E.today).replace(/^in |^on /, '')}.` : `${now}. ${cap1(ago(a.set, E.today))} it was ${clock(a.s)}.`,
        brief: R.length < 2 ? now : `${now}, from ${clock(a.s)}`,
        x: [x0, x1], def: R.length - 1, xl: dateLabels(x0, E, x1),
        plots: [{
          cap, ref, lo, hi, flip: true, ticks: ticks(lo, hi, STEP.pace), fmt: clock,
          draw(g) {
            const at = o => [g.X(o.n), g.Y(o.s)], end = [g.X(x1), g.Y(z.s)], path_ = line(steps(R, g, 's', x1), 'ink');
            return g.tile ? path_ + tip(g, [end]) : path_ + R.filter(o => o.set === o.n).map(o => dot(at(o), 'thr', 'rim', 4.5)).join('') + labels([
              { at: end, t: clock(z.s), sides: slower ? 'down up' : 'up down' }, R.length > 1 && { at: at(a), t: clock(a.s), sides: slower ? 'up' : 'down' }], g, R.map(at));
        } }],
        pts: R.map(o => ({ x: o.n, y: [o.s], a: `${clock(o.s)} /${E.U}`, b: join([cap1(txt(o.src)), wmd(o.set)]) })),
        key: [R.some(o => o.set === o.n) && ['rim', 'thr', 'Pace test or sync'], ['line', 'ink', 'Pace in use']],
        head: ['Date', `Pace /${E.U}`, 'Source'], rows: R.map(o => [md(o.set), clock(o.s), cap1(txt(o.src))])
    }; }
  };

  K.predict = {
    title: 'Half marathon range', question: 'What could I run today?',
    build(S, E) {
      const goal = pos((S.goal || {}).min) ? S.goal.min : null, cap = 'Finish time, faster is up', ref = goal && { v: goal, t: `Goal ${hm(goal)}` }, span = o => hm(o.lo) === hm(o.hi) ? hm(o.lo) : `${hm(o.lo)} to ${hm(o.hi)}`;
      const list = dated(S.pred, E).filter(o => pos(o.lo) && pos(o.hi)).map(o => ({ ...o, lo: Math.min(o.lo, o.hi), hi: Math.max(o.lo, o.hi) }));
      if (!list.length) return none('Needs a threshold pace first.', [{ cap }]);
      const same = (a, b) => span(a) === span(b), { x0, x1, R } = held(list, E, same), a = R[0], z = last(R);
      const why = o => cap1(txt(o.why)), [lo, hi] = pad([...R.flatMap(o => [o.lo, o.hi]), ...(goal && !E.tile ? [goal] : [])], 12, 0.28);
      return {
        finding: `Today points to ${span(z)}.${goal ? ` The goal is ${hm(goal)}.` : ''}` + (same(a, z) ? '' : ` ${cap1(ago(a.set, E.today))} it was ${span(a)}.`), brief: span(z), multi: true,
        x: [x0, x1], def: R.length - 1, xl: dateLabels(x0, E, x1),
        plots: [{
          cap, ref, lo, hi, flip: true, ticks: ticks(lo, hi, STEP.min), fmt: hm,
          draw(g) {
            const x = g.X(x1), w = g.tile ? 1.5 : 2, edge = k => line(steps(R, g, k, x1), 'ink', w);
            const fill = (o, i) => box(g.X(o.n), g.Y(o.lo), (R[i + 1] ? g.X(R[i + 1].n) : x) - g.X(o.n) + 0.3, g.Y(o.hi) - g.Y(o.lo), 'band');
            return R.map(fill).join('') + edge('lo') + edge('hi') + (g.tile ? '' :
              labels([{ at: [x, g.Y(z.lo) + 4], t: hm(z.lo), sides: 'up' }, { at: [x, g.Y(z.hi) - 4], t: hm(z.hi), sides: 'down' }], g));
        } }],
        pts: R.map(o => ({ x: o.n, y: [o.lo, o.hi], a: span(o), b: join([wmd(o.set), why(o)], '. ') })),
        key: [['band', 'band', 'Likely range']], note: 'The fast end assumes your long runs get close to race distance.',
        head: ['Date', 'Range', 'Why it moved'], rows: R.map(o => [md(o.set), span(o), why(o)])
    }; }
  };

  const MIX = [['easy', 'Easy'], ['thr', 'Comfortably hard'], ['spd', 'Speed']];
  K.mix = {
    title: 'Minutes by intensity', question: 'Is easy staying easy?',
    build(S, E) {
      const cap = 'Minutes per week', all = arr(S.weeks).map(w => ({ easy: p0(w.easy), thr: p0(w.thr), spd: p0(w.spd), n: dn(w.start) }))
        .filter(w => w.n != null && w.n <= E.today).map(w => ({ ...w, t: w.easy + w.thr + w.spd })).sort((a, b) => a.n - b.n), first = all.findIndex(w => w.t > 0);
      if (first < 0) return none('Fills in after your first run.', [{ cap }]);
      const W = all.slice(Math.max(0, Math.min(first, all.length - 4))).slice(E.range ? -E.range / 7 : 0), n = W.length, total = sum(W, 't'), mid = Math.floor(n / 2);
      if (!total) return none('No runs in this range.', [{ cap }]);
      const easy = round(sum(W, 'easy') / total * 100), spd = Math.min(100 - easy, round(sum(W, 'spd') / total * 100)), share = { easy, spd, thr: 100 - easy - spd };
      const aim = pos(S.easyAim) ? S.easyAim : 80, top = Math.max(...W.map(w => w.t), 60) * 1.04, brief = `${easy}% easy ${n > 1 ? `over ${n} weeks` : 'this week'}`;
      return {
        finding: `${brief}. The plan aims for at least ${aim}.`, brief, x: [0, n], cols: true, def: n - 1,
        xl: [[0.5, md(W[0].n)], n > 1 && [n - 0.5, E.today - last(W).n < 7 ? 'This week' : md(last(W).n)], n > 4 && [mid + 0.5, md(W[mid].n)]],
        plots: [{
          cap, lo: 0, hi: top, ticks: ticks(0, top, STEP.min), fmt: String,
          draw(g) {
            const w = colW(g.bw), space = g.tile ? 1 : 2;
            return W.map((o, i) => {
              const parts = MIX.filter(([k]) => o[k]), x = g.X(i + 0.5) - w / 2; let y = g.bot;
              return parts.map(([k], j) => {
                const gap = j ? space : 0, b = y - gap, h = Math.max(1.5, g.bot - g.Y(o[k]) - gap); y = b - h;
                return j === parts.length - 1 ? bar(x, y, w, b, k) : box(x, y, w, h, k);
              }).join('');
            }).join('');
        } }],
        pts: W.map((o, i) => ({
          x: i + 0.5, tag: o.t ? `${round(o.t)} min` : '', tagY: o.t, a: o.t ? `${round(o.t)} min, ${round(o.easy / o.t * 100)}% easy` : 'No running',
          b: `Week of ${md(o.n)}` + (o.t ? `: easy ${round(o.easy)}, threshold ${round(o.thr)}, speed ${round(o.spd)}` : '')
        })),
        key: MIX.map(([k, t]) => ['box', k, `${t} ${share[k]}%`]), head: ['Week of', 'Easy', 'Comfortably hard', 'Speed', 'Total'],
        rows: W.map(o => [md(o.n), round(o.easy), round(o.thr), round(o.spd), round(o.t)])
    }; }
  };

  /* Nights in range; spans past 12 weeks become weekly averages counted back from today. */
  function nights(S, E, keys) {
    const all = dated(S.nights, E).filter(o => keys.some(k => pos(o[k]))); if (!all.length) return null;
    const x0 = start(E, all[0].n), days = all.filter(o => o.n >= x0), N = { x0, all, R: days, unit: 1, weekly: E.today - x0 > 84, last: last(all) };
    if (!N.weekly) return N;
    const bins = new Map(), avg = (l, k) => { const v = l.map(o => o[k]).filter(pos); return v.length ? mean(v) : null; };
    for (const o of days) { const k = Math.floor((E.today - o.n) / 7); bins.set(k, [...(bins.get(k) || []), o]); }
    const R = [...bins].sort((a, b) => b[0] - a[0]).map(([k, l]) => {
      const from = E.today - k * 7 - 6; return { n: from + 3, from, count: l.length, ...Object.fromEntries(keys.map(q => [q, avg(l, q)])) };
    });
    return { ...N, R, unit: 7 };
  }
  const nightName = (o, weekly) => weekly ? `Week of ${md(o.from)}, average of ${o.count} night${o.count === 1 ? '' : 's'}` : `Night to ${wmd(o.n)}`;

  K.hrv = {
    title: 'Overnight HRV', question: 'Am I absorbing the training?',
    build(S, E) {
      const N = nights(S, E, ['hrv']), B = S.band || {}, need = pos(B.need) ? B.need : 11, set = pos(B.lo) && pos(B.hi), cap = 'Overnight HRV, ms';
      if (!N) return none(`No HRV yet. It takes ${need} nights to learn your normal range.`, [{ cap }]);
      if (!N.R.length) return none(`No HRV in this range. The last night was ${md(N.last.n)}.`, [{ cap }]);
      const normal = set ? `${round(B.lo)} to ${round(B.hi)}` : '', now = pos(B.avg7) ? round(B.avg7) : null, W = N.weekly;
      const side = now < round(B.lo) ? 'below' : now > round(B.hi) ? 'above' : 'inside', fresh = !W && E.today - N.last.n <= 1 && now;
      const R = N.R.map((o, i) => {
        const l = N.all.filter(p => p.n <= o.n && p.n > o.n - 7);
        return { ...o, avg: W ? o.hrv : fresh && i === N.R.length - 1 ? B.avg7 : l.length > 2 ? mean(l.map(p => p.hrv)) : null };
      }), A = R.filter(o => o.avg), z = last(A), [lo, hi] = pad([...R.map(o => o.hrv), ...(set ? [B.lo, B.hi] : [])], 16);
      return {
        finding: !set ? `Night ${Math.min(ok(B.n) ? B.n : N.all.length, need)} of ${need} toward your normal range.` :
          now ? `7-day average ${now}, ${side} your normal ${normal}.` : `No nights in the last week. Your normal is ${normal}.`,
        brief: set && now ? `${now}, ${side} your normal` : '', x: [N.x0, E.today], def: R.length - 1, xl: dateLabels(N.x0, E),
        plots: [{
          cap, lo, hi, ticks: set ? [B.lo, B.hi] : ticks(lo, hi, STEP.num), grid: !set, fmt: v => String(round(v)),
          draw(g) {
            const xy = R.map(o => [g.X(o.n), g.Y(o.hrv)]), av = A.map(o => [g.X(o.n), g.Y(o.avg), o.n]);
            const base = (set ? box(g.l, g.Y(B.hi), g.r - g.l, g.Y(B.lo) - g.Y(B.hi), 'band') : '') +
              (g.tile || W ? '' : xy.map(p => dot(p, 'ink', 'faint', g.bw < 5 ? 2.5 : 3.5)).join('')) + line(path(av, 10), 'ink', 2.5) + tip(g, av);
            if (g.tile || !z) return base;
            return base + (W ? av.map(p => dot(p, 'ink', '', 3.5)).join('') : dot(last(av), 'ink')) + labels([{ at: last(av), t: String(round(z.avg)), sides: 'up down' }], g, xy);
        } }],
        pts: R.map(o => ({ x: o.n, y: [o.hrv], a: `${round(o.hrv)} ms`, b: nightName(o, W) + (o.avg && !W ? `. 7-day average ${round(o.avg)}` : '') })),
        key: [!W && ['dot faint', 'ink', 'One night'], ['line', 'ink', W ? 'Weekly average' : '7-day average'], set && ['band', 'band', `Your normal today, ${normal}`]],
        head: [W ? 'Week of' : 'Night to', 'HRV, ms', W ? 'Nights' : '7-day average'], rows: R.map(o => [md(W ? o.from : o.n), round(o.hrv), W ? o.count : whole(o.avg)])
    }; }
  };

  K.recovery = {
    title: 'Resting heart rate and sleep', question: 'Why was a day flagged?',
    build(S, E) {
      const N = nights(S, E, ['rhr', 'sleep']), flag = pos(S.rhrFlag) ? S.rhrFlag : null, short = pos(S.sleepFlag) ? S.sleepFlag : 5.5;
      const caps = [{ cap: 'Resting heart rate, bpm', ref: flag && { v: flag, t: `Flag at ${round(flag)}` } }, { cap: 'Sleep, hours', ref: { v: short, t: `Flag under ${hours(short)}` } }];
      if (!N) return none('Add last night\u2019s numbers.', caps);
      if (!N.R.length) return none(`Nothing in this range. The last night was ${md(N.last.n)}.`, caps);
      const W = N.weekly, H = N.R.filter(o => pos(o.rhr)), Z = N.R.filter(o => pos(o.sleep)), raw = N.all.filter(o => o.n >= N.x0 && pos(o.sleep));
      const hot = o => flag && o.rhr >= flag, low = o => pos(o.sleep) && o.sleep < short, when = o => E.today - o.n > 1 ? ` on ${md(o.n)}` : '';
      const beat = last(N.all.filter(o => pos(o.rhr))), nap = last(N.all.filter(o => pos(o.sleep))), poor = nap && low(nap) && !when(nap), avg = raw.length ? hours(mean(raw.map(o => o.sleep))) : '';
      const [lo, hi] = pad([...H.map(o => o.rhr), ...(flag ? [flag] : [])], 10), top = Math.max(8.5, ...Z.map(o => o.sleep)) * 1.03;
      const miss = (g, t) => `<text x="${f1(g.l + 8)}" y="${f1((g.top + g.bot) / 2 + 4)}">${t}</text>`;
      return {
        finding: join([
          beat && `Resting heart rate ${round(beat.rhr)}${when(beat)}, ` + (hot(beat) ? `flagged from ${round(flag)}.` : pos(S.rhrNormal) ? `normal ${round(S.rhrNormal)}.` : 'normal range still forming.'),
          poor ? `Last night was ${hours(nap.sleep)}, flagged under ${hours(short)}.` : avg && `Sleep averaged ${avg}.`], ' '),
        brief: join([beat && `Resting ${round(beat.rhr)}`, poor ? `slept ${hours(nap.sleep)}` : avg && `sleep ${avg}`]),
        x: [N.x0 - N.unit / 2, E.today + 0.5], def: N.R.length - 1, xl: dateLabels(N.x0, E),
        plots: [{
          ...caps[0], lo, hi, ticks: H.length || flag ? ticks(lo, hi, STEP.num) : [], fmt: String,
          draw(g) {
            if (!H.length) return miss(g, 'No resting heart rate yet');
            const xy = H.map(o => [g.X(o.n), g.Y(o.rhr), o.n]), z = last(H), mark = o => !W && hot(o) || H.length < 3 || o === z;
            return line(path(xy, 10), 'ink') + (g.tile ? tip(g, xy) : xy.filter((p, i) => mark(H[i])).map(p => dot(p, 'ink', '', g.bw < 5 ? 3 : 4)).join('') +
              labels([{ at: last(xy), t: String(round(z.rhr)), sides: 'up down' }], g, xy));
          }
        }, {
          ...caps[1], over: true, lo: 0, hi: top, ticks: [0, 4, 8], fmt: String,
          draw(g) {
            const w = colW(g.bw * N.unit);
            return Z.length ? Z.map(o => bar(g.X(o.n) - w / 2, g.Y(o.sleep), w, g.bot, low(o) ? 'ink' : 'edge')).join('') : miss(g, 'No sleep yet');
        } }],
        pts: N.R.map(o => ({
          x: o.n, y: [pos(o.rhr) ? o.rhr : null, null], a: join([pos(o.rhr) && `${round(o.rhr)} bpm`, pos(o.sleep) && hours(o.sleep)]),
          b: join([nightName(o, W), !W && hot(o) && 'At or over today\u2019s heart rate limit', !W && low(o) && 'Short night'], '. ')
        })),
        key: [Z.some(low) && ['box', 'ink', W ? 'Short week' : 'Short night'], Z.length && ['box', 'edge', W ? 'Average sleep' : 'Enough sleep']],
        head: [W ? 'Week of' : 'Night to', 'Resting bpm', 'Sleep'], rows: N.R.map(o => [md(W ? o.from : o.n), whole(o.rhr), pos(o.sleep) ? hours(o.sleep) : ''])
    }; }
  };

  /* Splits per mile or km from samples, when the file has no laps. */
  function splits(pts, k) {
    const out = [];
    for (let i = 1; i < pts.length; i++) {
      const b = pts[i][0], v = Math.max(0.3, pos(pts[i][1]) ? pts[i][1] : p0(pts[i - 1][1])), hr = pts[i][2]; let x = pts[i - 1][0];
      while (x < b - 1e-9) {
        const n = Math.floor(x / k + 1e-6), e = Math.min(b, (n + 1) * k), s = (e - x) * 1000 / v, o = out[n] = out[n] || { km: 0, min: 0, hs: 0, ht: 0 };
        o.km += e - x; o.min += s / 60; if (pos(hr)) { o.hs += hr * s; o.ht += s; } x = e;
    } }
    return out.filter(o => o && o.km > 0.03).map(o => ({ km: o.km, min: o.min, v: o.km * 1000 / o.min / 60, hr: o.ht ? o.hs / o.ht : null }));
  }
  const quantile = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
  const pair = x => Array.isArray(x) && x.length === 2 && x.every(pos) ? x : null;

  K.run = {
    title: 'Run detail', question: 'Did I hit the target?',
    build(S, E) {
      const run = S.run || {}, T = S.target || {}, cat = ['thr', 'spd'].includes(T.cat) ? T.cat : 'easy', caps = [`Pace per ${E.unit}, faster is up`, 'Heart rate, bpm'];
      /* Pace targets round to 5 seconds, because that is the range the runner was shown: [fast, slow]. */
      const tv = pair(T.v) && T.v.map(v => round(E.sec(v) / 5) * 5).sort((a, b) => a - b), th = pair(T.hr) && T.hr.map(round);
      const P = (Array.isArray(S.pts) ? S.pts : []).filter(p => Array.isArray(p) && ok(p[0])).sort((a, b) => a[0] - b[0]), speed = o => o.km * 1000 / o.min / 60;
      const laps = arr(S.laps).filter(l => pos(l.km)).map(l => ({ ...l, v: pos(l.v) ? l.v : pos(l.min) ? speed(l) : null })), reps = laps.filter(l => l.rep && pos(l.v));
      const avg = pos(run.km) && pos(run.min) ? speed(run) : null, name = l => laps.indexOf(l) + 1 + (l.rep ? `, rep ${l.i}` : ''), say = [];
      let c = 0, k = 0; for (const l of laps) { l.a = c; l.b = c += l.km; if (l.rep) l.i = ++k; }
      if (reps.length && tv) {
        const s = reps.map(l => round(E.sec(l.v))), fast = s.filter(x => x < tv[0]).length, slow = s.filter(x => x > tv[1]).length, n = s.length - fast - slow;
        const band = `${clock(tv[0])} to ${clock(tv[1])}`, off = join([fast && `${word(fast)} faster`, slow && `${word(slow)} slower`]).toLowerCase();
        say.push(`${word(s.length)} rep${s.length > 1 ? 's' : ''}, ` + (n === s.length ? `${n > 1 ? 'all ' : ''}inside ${band}.` :
          `${word(n).toLowerCase()} inside ${band}. ${off[0].toUpperCase() + off.slice(1)}.`));
      } else {
        if (pos(run.hr) && th && cat === 'easy') {
          const h = round(run.hr), [a, b] = th;
          say.push(`Heart rate averaged ${h}, ` + (h > b ? `${h - b} above your limit of ${b}.` : h < a ? `under your ${a} to ${b} range.` : `inside ${a} to ${b}.`));
        }
        if (avg) say.push(`${E.long(run.km)} at ${E.pace(avg)} ${E.a}${cat !== 'easy' ? ', warm-up included' : ''}.`);
        if (cat !== 'easy' && (P.length > 1 || laps.length)) say.push('No reps were marked, so there is nothing to check them against.');
      }
      /* Samples draw a line; laps alone draw steps. */
      const live = P.length > 1, D = live ? P.map(p => ({ a: p[0], b: p[0], v: pos(p[1]) ? E.sec(p[1]) : null, h: pos(p[2]) ? p[2] : null })) :
        laps.map(l => ({ l, a: l.a, b: l.b, v: l.v ? E.sec(l.v) : null, h: pos(l.hr) ? l.hr : null })).filter(o => o.v || o.h);
      const end = Math.max(c, live ? last(P)[0] : 0), spans = reps.length ? reps : [{ a: 0, b: end }];
      function trace(g, key) {
        let d = '', on = false;
        for (const o of D) {
          if (o[key] == null) { on = false; continue; }
          const x = f1(g.X(o.a)), y = f1(g.Y(o[key]));
          d += live ? `${on ? 'L' : 'M'}${x} ${y}` : `${on ? 'V' + y : `M${x} ${y}`}H${f1(g.X(o.b))}`; on = true;
        }
        return line(d, 'ink', live ? 1.75 : 2);
      }
      function plot(key, cap, target, fmt, st, flip, least) {
        const v = D.map(o => o[key]).filter(ok), rep = l => key === 'v' ? E.sec(l.v) : l.hr, W = reps.filter(l => pos(rep(l))); if (!v.length) return null;
        const [lo, hi] = pad([quantile(v, 0.02), quantile(v, flip ? 0.93 : 0.99), ...(target || []), ...(key === 'v' ? W.map(rep) : [])], least);
        return {
          key, cap, lo, hi, flip, fmt, clamp: true, extra: reps.length ? 14 : 0, ticks: ticks(lo, hi, st),
          draw(g) {
            const mid = l => (g.X(l.a) + g.X(l.b)) / 2, room = !g.tile && W.every((l, i) => !i || mid(l) - mid(W[i - 1]) > wide('10:00') + 7);
            const [y0, y1] = (target || [0, 0]).map(g.Y).sort((a, b) => a - b), goal = o => box(g.X(o.a), y0, g.X(o.b) - g.X(o.a), y1 - y0, cat, 'ch-target');
            return (target ? spans.map(goal).join('') : '') + trace(g, key) + W.map(l => line(`M${f1(g.X(l.a))} ${f1(g.Y(rep(l)))}H${f1(g.X(l.b))}`, cat, 3)).join('') +
              (room ? labels(W.map(l => ({ at: [mid(l), g.Y(rep(l)) + 2], t: fmt(rep(l)), sides: 'up down' })), g) : '');
        } };
      }
      const plots = [plot('v', caps[0], tv, clock, STEP.pace, true, 60), plot('h', caps[1], th, x => String(round(x)), STEP.num, false, 24)].filter(Boolean);
      if (!plots.length) return say.length ? none(say.join(' '), [{ cap: caps[0] }], 'Only averages came through. A sync or a TCX file adds the detail.') : none('No numbers came through for this run.');
      const rows = laps.length ? laps : splits(P, E.k), half = round(end / E.k / 2), inRep = o => laps.find(l => l.rep && o.a >= l.a && o.a <= l.b);
      const where = o => o.l ? `Lap ${name(o.l)}, ${E.D(o.l.km).toFixed(2)} ${E.U}` : join([`At ${E.D(o.a).toFixed(2)} ${E.U}`, inRep(o) && `rep ${inRep(o).i}`]);
      return {
        finding: say.join(' ') || 'Samples only, with no totals.', x: [0, end], plots, open: rows.length <= 16, xl: [[0, '0'], [end, `${E.dist(end)} ${E.U}`], [E.k * half, String(half)]],
        rest: {
          a: join([txt(run.type), pos(run.km) && `${E.dist(run.km)} ${E.U}`, pos(run.min) && clock(run.min * 60)]),
          b: join([dn(run.date) != null && wmd(dn(run.date)), avg && `${E.pace(avg)} /${E.U}`, pos(run.hr) && `${round(run.hr)} bpm`, run.tread && 'treadmill'])
        },
        pts: D.map(o => ({ x: (o.a + o.b) / 2, y: plots.map(p => o[p.key]), a: join([o.v && `${clock(o.v)} /${E.U}`, o.h && `${round(o.h)} bpm`]) || 'No reading', b: where(o) })),
        key: [tv && ['target', cat, `Target ${clock(tv[0])} to ${clock(tv[1])}`], th && ['target', cat, `Target ${th[0]} to ${th[1]} bpm`], reps.length && ['line', cat, 'Rep average']],
        note: laps.length ? '' : 'Splits are worked out from the recorded samples.', head: [laps.length ? 'Lap' : E.U === 'mi' ? 'Mile' : 'Km', `Length, ${E.U}`, 'Time', `Pace /${E.U}`, 'bpm'],
        rows: rows.map((l, i) => [laps.length ? name(l) : i + 1, E.D(l.km).toFixed(2), pos(l.min) ? clock(l.min * 60) : '', pos(l.v) ? E.pace(l.v) : '', whole(l.hr)])
    }; }
  };

  /* ==== the renderer ==== */
  function svg(m, E, W) {
    const tile = E.tile, plots = tile ? m.plots.slice(0, 1) : m.plots, pairUp = plots.length > 1, size = (a, b) => pairUp ? a : b;
    const H = tile ? 48 : m.empty ? size(48, 80) : innerWidth >= 700 ? size(130, 210) : innerHeight < 480 ? size(84, 112) : size(110, 160);
    const l = tile ? 1 : m.empty ? 0 : Math.ceil(Math.max(22, ...plots.flatMap(p => p.ticks.map(t => wide(p.fmt(t)) * 1.06)))) + 8, r = W - (tile ? 1 : m.empty ? 0 : 2);
    const inset = m.cols ? 0 : tile ? 5 : 7, bw = (r - l - 2 * inset) / Math.max(1e-9, m.x[1] - m.x[0]), X = v => l + inset + (v - m.x[0]) * bw;
    const text = (x, y, t, more = '') => `<text x="${typeof x === 'number' ? f1(x) : x}" y="${f1(y)}"${more}>${esc(t)}</text>`, rule = (a, y, c) => `<path d="M${a} ${f1(y)}H${r}" class="${c}"/>`;
    const geo = []; let y = tile ? 4 : 0, out = '';
    plots.forEach((p, i) => {
      const top = y + (tile ? 0 : 24 + (p.extra || 0)), bot = top + H, g = { l, r, top, bot, tile, X, bw, head: p.clamp ? 20 : 0 };
      g.Y = v => { const q = top + (p.flip ? v - p.lo : p.hi - v) / (p.hi - p.lo) * H; return p.clamp ? Math.max(top, Math.min(bot, q)) : q; };
      if (!tile) {
        const ref = p.ref, tw = ref ? wide(ref.t) : 0; out += text(0, y + 12, p.cap);
        if (ref && wide(p.cap) + tw + 34 < W) out += `<path d="M${f1(W - tw - 24)} ${y + 8}h18" class="ch-ref"/>` + text(W, y + 12, ref.t, ' text-anchor="end"');
      }
      if (m.empty) out += (tile ? [1] : [0, 0.5, 1]).map(f => rule(0, top + H * f, 'ch-grid')).join('');
      else {
        if (!tile) {
          if (p.grid !== false) out += p.ticks.map(t => rule(l, g.Y(t), 'ch-grid')).join('');
          let prev = Infinity;
          for (const t of [...p.ticks].sort((a, b) => g.Y(b) - g.Y(a))) { prev = Math.min(g.Y(t) + 4.5, prev - 15); out += text(l - 8, prev, p.fmt(t), ' text-anchor="end" class="ch-num"'); }
        }
        const ref = p.ref && !tile ? rule(l, g.Y(p.ref.v), 'ch-ref') : ''; out += p.over ? p.draw(g) + ref : ref + p.draw(g);
      }
      geo.push(g); y = bot + (i < plots.length - 1 ? 12 : 0);
    });
    const used = [];
    for (const [v, t] of tile || m.empty ? [] : m.xl.filter(Boolean).slice(0, W < 320 ? 2 : 3)) {
      const w = wide(t), a = Math.max(l, Math.min(r - w, X(v) - w / 2)); if (used.some(u => a < u[1] + 10 && a + w > u[0] - 10)) continue;
      used.push([a, a + w]); out += text(a, y + 17, t);
    }
    const h = Math.ceil(y + (tile || m.empty ? 4 : 22));
    return { html: `<svg width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" aria-hidden="true" focusable="false">${out}<g class="ch-sel"></g></svg>`, geo, X };
  }

  function model(kind, S, E) {
    if (!K[kind]) throw new Error('Unknown chart: ' + kind);
    const m = K[kind].build(S && typeof S === 'object' ? S : {}, E); if (E.tile && m.brief) m.finding = m.brief; /* tiles are narrow */
    return m;
  }
  const swatch = ([s, c, t]) => `<li><i class="k-${s.replace(' ', ' k-')}" style="--c:var(--${c})"></i>${esc(t)}</li>`;
  function table(m, title) {
    const scroll = m.rows.length > 16 ? ` ch-long" tabindex="0" role="region" aria-label="${title} table` : '', row = (r, a, b) => `<tr>${r.map(c => a + esc(c) + b).join('')}</tr>`;
    return `<details${m.open ? ' open' : ''}><summary>Show as table</summary><div class="ch-scroll${scroll}"><table><thead>${row(m.head, '<th scope="col">', '</th>')}</thead>` +
      `<tbody>${m.rows.map(r => row(r, '<td>', '</td>')).join('')}</tbody></table></div></details>`;
  }
  function frame(m, title, tile) {
    const find = esc(m.finding), note = m.note ? `<p class="ch-note">${esc(m.note)}</p>` : '', key = m.key.filter(Boolean);
    if (tile) return `<span class="ch-title">${title}</span><span class="ch-find">${find}</span><span class="ch-plot"></span>`;
    if (m.empty) return `<p class="ch-find">${find}</p>${note}<div class="ch-plot"></div>`;
    return `<p class="ch-find">${find}</p><p class="ch-read"><b></b><span></span></p>` +
      `<div class="ch-plot ch-live" tabindex="0" role="slider" aria-valuemin="1" aria-valuemax="${Math.max(1, m.pts.length)}" aria-label="${title}. Use arrow keys to read each point."></div>` +
      (key.length ? `<ul class="ch-key">${key.map(swatch).join('')}</ul>` : '') + note + (m.rows.length ? table(m, title) : '');
  }

  const running = new WeakMap();
  function draw(el, kind, S, opts) {
    running.get(el)?.();
    const E = env(opts), m = model(kind, S, E), root_ = document.createElement(E.tile ? 'span' : 'div'), $ = q => root_.querySelector(q), rest = m.def ?? -1;
    let G = null, width = 0, i = rest, picked = false;
    root_.className = `ch ${E.tile ? 'ch-tile' : 'ch-full'}`; root_.innerHTML = frame(m, esc(K[kind].title), E.tile);
    const plot = $('.ch-plot'), read = $('.ch-read');

    /* The marker for one point: a tinted column, or a crosshair with a ring on every line. */
    function marker(p) {
      const x = G.X(p.x), g = G.geo[0], w = Math.max(g.bw, 6), t = p.tag ? wide(p.tag) : 0;
      if (m.cols) {
        return `<rect x="${f1(x - w / 2)}" y="${g.top}" width="${f1(w)}" height="${g.bot - g.top}" class="ch-pick"/>` + (p.tag ?
          `<text x="${f1(Math.max(g.l, Math.min(g.r - t, x - t / 2)))}" y="${f1(Math.max(g.top + 11, g.Y(p.tagY) - 6))}" class="ch-lab">${esc(p.tag)}</text>` : '');
      }
      return G.geo.map((h, j) => `<path d="M${f1(x)} ${h.top}V${h.bot}" class="ch-cross"/>` +
        (m.multi ? p.y : [p.y[j]]).filter(ok).map(v => `<circle cx="${f1(x)}" cy="${f1(h.Y(v))}" r="5" class="ch-ring"/>`).join('')).join('');
    }
    /* Move the marker and the readout without redrawing the chart. */
    function select(n) {
      if (!read) return;
      const p = m.pts[n], t = p || m.rest || { a: 'Nothing to read yet', b: '' }, sel = $('.ch-sel'); i = n;
      read.firstChild.textContent = t.a; read.lastChild.textContent = t.b;
      plot.setAttribute('aria-valuenow', Math.max(1, n + 1)); plot.setAttribute('aria-valuetext', `${t.a}. ${t.b}`);
      if (sel) sel.innerHTML = p && picked ? marker(p) : '';
    }
    function near(e) {
      if (!G) return;
      const x = e.clientX - plot.getBoundingClientRect().left, off = m.pts.map(p => Math.abs(G.X(p.x) - x)), n = off.indexOf(Math.min(...off));
      if (n !== i || !picked) { picked = true; select(n); }
    }
    const reset = () => { picked = false; select(rest); };
    function key(e) {
      const end = m.pts.length - 1, back = /Left|Down/.test(e.key), from = i < 0 ? back ? end + 1 : -1 : i;
      const n = { ArrowRight: from + 1, ArrowUp: from + 1, ArrowLeft: from - 1, ArrowDown: from - 1, Home: 0, End: end }[e.key];
      if (e.key === 'Escape') return reset(); if (n == null) return;
      e.preventDefault(); picked = true; select(Math.max(0, Math.min(end, n)));
    }
    if (read) {
      plot.addEventListener('pointerdown', near); plot.addEventListener('pointermove', near); plot.addEventListener('keydown', key);
      plot.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') reset(); });
    }
    function render() {
      const w = Math.floor(plot.clientWidth); if (w < 40 || w === width) return;
      width = w; G = svg(m, E, w); plot.innerHTML = G.html;
      /* Reserve the tallest readout up front, so the plot never moves under a finger. */
      if (read) read.style.minHeight = (Math.max(...[...m.pts, m.rest].filter(Boolean).map(p => wide(p.b, '400 14px '))) > w ? 4.35 : 2.9) + 'em';
      select(i);
    }
    el.replaceChildren(root_); render(); select(i);
    const ro = new ResizeObserver(render), stop = () => { ro.disconnect(); if (running.get(el) === stop) running.delete(el); };
    ro.observe(plot); running.set(el, stop); return stop;
  }

  root.Charts = {
    draw, empty: (kind, S, opts) => !!model(kind, S, env(opts)).empty, finding: (kind, S, opts) => model(kind, S, env(opts)).finding,
    KINDS: Object.keys(K).filter(k => k !== 'run').map(kind => ({ kind, title: K[kind].title, question: K[kind].question }))
  };
})(window);
