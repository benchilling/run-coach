// Run: node tests/coach-test.js   Limits set by the coach review: many runners, start dates, run counts, chosen days, time off.
// The main case is a Saturday long run with a Sunday race. Most checks read the forecast of a whole season, and a few seasons are lived day by day.
const { C, RACE, START, G9, fresh, ok, count } = require('./lib.js');
let q = 20261230; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(R() * a.length)];
const day = n => C.addDays(START, n), f1 = x => x.toFixed(1), SAT = 6, none = { effortKm: null, effortMin: null, hrmax: null };
const WHO = { zero: { longestKm: 0, ...none }, k3: { longestKm: 3, effortKm: 3, effortMin: 21, hrmax: null }, k5: { longestKm: 5, effortKm: 5, effortMin: 34 }, k10: { longestKm: 10, effortKm: 10, effortMin: 57, goalMin: G9 } };
const at = (o, off = 0) => { const d = day(off); return { longDay: SAT, planStart: d, longestDate: d, effortDate: d, ...o }; }, make = (o, off = 0) => { const s = fresh(at(o, off)); s.today = day(off); return s; };
const isHard = d => d.type !== 'rest' && d.type !== 'race' && C.isKey(d), midweek = d => isHard(d) && !C.isLong(d), isNew = P => !P.ctx.proven, modest = T => (T.longestKm ?? 3) < 6.8 && !(T.weekKm >= 12), flat = P => P.weeks.flatMap(w => w.days.map(d => ({ ...d, w: w.w, wk: w })));
const bouts = D => D.some(d => /^Run [1-8] min/.test(d.blocks[0]?.label || ''));
const work = d => { const x = C.distribution([d], d.date, 1); return x.thr + x.spd; };

// Every limit that must hold in any plan, whoever it is for. `past` holds runs already done.
function audit(name, s) {
  const P = C.plan(s), c = P.ctx, all = flat(P), D = all.filter(d => d.type !== 'rest'), T = s.settings, runs = s.runs.map(r => ({ ...r })), real = runs.length, tell = d => `${name}: ${d.date} ${d.title || d.type} ${f1(d.km)} km`;
  const race = D.find(d => d.type === 'race'), W = P.weeks.filter(w => w.w >= 0);
  // 1. No run more than 10% past the longest of the last 30 days. A new runner counts as able to cover 2 km.
  const known = [...runs]; for (const d of D) {
    if (d.type !== 'race' && !(P.race.virtual && d.w < 0)) { const l = Math.max(0, ...known.filter(r => C.diff(d.date, r.date) <= 30 && r.date < d.date).map(r => r.km), C.diff(d.date, c.start) <= 30 ? Math.max(T.longestKm ?? 3, 2) : 0) || 4 / 1.1; ok(d.km <= l * 1.1 + 0.2, `${tell(d)} after a longest of ${f1(l)}`); }
    known.push(d);
  }
  // 2. Hard and long days are 48 hours apart, and nothing hard or long sits next to the race.
  const H = D.filter(d => C.isKey(d) || C.isLong(d)); for (let k = 1; k < H.length; k++) ok(C.diff(H[k].date, H[k - 1].date) >= 2, `${tell(H[k])}, less than 48 hours after ${H[k - 1].title}`);
  if (race) {
    ok(!D.some(d => C.diff(race.date, d.date) === 1), name + ': a run the day before the race'); ok(!D.some(d => d !== race && C.isLong(d) && d.km > 8.3 && C.diff(race.date, d.date) >= 0 && C.diff(race.date, d.date) < 6), name + ': a long run in race week'); ok(!H.some(d => d !== race && C.isKey(d) && C.diff(race.date, d.date) >= 0 && C.diff(race.date, d.date) < 4), name + ': hard running in the last four days');
    ok(D.filter(d => d.w === 0 && d !== race).reduce((a, d) => a + work(d), 0) <= 15, name + ': race week holds one short sharpener at most');
  }
  // 3. How many runs and hard sessions fit in a week.
  for (const w of W) {
    const d = w.days.filter(x => x.type !== 'rest'), hard = d.filter(isHard), n = c.n; if (!d.length || w.days.some(x => x.done)) continue;
    ok(d.length <= n, `${name}: ${d.length} runs in week ${w.w}`); ok(hard.length <= (n === 3 || d.length <= 3 && !d.some(x => x.w === 0) ? n === 3 ? 1 : 2 : 2), `${name}: ${hard.length} hard sessions on ${n} runs in week ${w.w}`);
    if (w.w > 0 && d.length >= 3) ok(d.some(x => !C.isKey(x) && !C.isLong(x)), `${name}: no easy run in week ${w.w}`);
    if (isNew(P) || w.test) ok(hard.filter(midweek).length <= 1, `${name}: two midweek hard sessions in week ${w.w}`); if (w.test) ok(hard.length === 1, `${name}: a test is not the only hard session in week ${w.w}`); if (P.race.finish) ok(hard.length <= 1, `${name}: two hard sessions in a run-walk plan`);
  }
  // 4. New runners: walk breaks first, then steady running, then hard work, and a controlled session before a test. One 5K on file: three easy weeks.
  const hard = D.filter(isHard), h1 = hard[0], seen = x => [...runs, ...D.filter(r => r.date < x.date)].filter(r => r.date >= c.start), jog = d => d.type !== 'race' && /^Run \d/.test(d.blocks[0]?.label || '');
  if (!real) ok(isNew(P) === (modest(T) && !(T.effortKm >= 5)), name + ': taken for the wrong kind of runner');
  if (isNew(P) && !real) {
    const free = D.filter(d => !C.isLong(d) && d.type !== 'race' && !jog(d) && C.diff(d.date, c.start) >= 7); if (free.length && bouts(D)) for (const d of free) { const k = C.diff(d.date, free[0].date); if (k < 5) ok(d.min <= 21, `${tell(d)}: ${f1(d.min)} minutes in the first week without walk breaks`); else if (k >= 7 && k < 12) ok(d.min <= 27, `${tell(d)}: ${f1(d.min)} minutes in the second week without walk breaks`); }
    if (h1) { const b = seen(h1), calm = b.filter(r => r.type !== 'rest' && !C.isLong(r) && !jog(r)); ok(C.diff(h1.date, c.start) >= 56 && b.length >= 16, `${name}: first hard session on day ${C.diff(h1.date, c.start)} after ${b.length} runs`); ok(calm.some(r => r.min >= 29.5) && C.diff(h1.date, calm[0].date) >= 18, name + ': hard before 30 minutes without walk breaks'); ok(['sub', 'longhm'].includes(h1.type) || h1.w <= 0, `${name}: the first hard session is ${h1.title}`); }
    const t = hard.find(x => C.isTest(x)); if (t) ok(hard.filter(x => x.date < t.date).length >= 2, name + ': an all-out test before two hard sessions');
    for (const w of W) { const i = Math.round(C.diff(w.start, c.ws0) / 7), n = w.days.filter(x => x.type !== 'rest' && x.type !== 'race').length; ok(n <= (i < 4 ? 3 : i < 12 ? 4 : 5), `${name}: a new runner has ${n} runs in week ${i + 1}`); }
    const bout = D.filter(d => jog(d)).map(d => +d.blocks[0].label.match(/\d+/)[0]), L = D.filter(d => d.type === 'long' && jog(d) && d.wk.lay == null).map(d => { const [r, w] = d.blocks[0].label.match(/\d+/g).map(Number); return d.min * r / (r + w); });
    if (bout.length) ok(bout[0] <= Math.max(2, (T.longestKm ?? 3) * 1.8) && bout.every((x, k) => !k || x <= bout[k - 1] + 3), name + ': walk breaks shrink too fast ' + [...new Set(bout)]); for (let k = 1; k < L.length; k++) ok(L[k] - Math.max(...L.slice(Math.max(0, k - 3), k)) <= Math.max(6, 0.2 * Math.max(...L.slice(Math.max(0, k - 3), k))), `${name}: ${f1(L[k])} minutes of running in a long run after ${f1(L[k - 1])}`);
  } else if (!real && h1 && modest(T)) ok(C.diff(h1.date, c.start) >= 21, `${name}: hard on day ${C.diff(h1.date, c.start)} on the strength of one 5K`);
  // 5. Weekly distance and hard minutes rise in steps. The week a plan starts in is not a whole week.
  const km = W.map(w => w.days.filter(d => d.type !== 'race').reduce((a, d) => a + d.km, 0)), hm = W.map(w => w.days.filter(d => d.type !== 'race').reduce((a, d) => a + work(d), 0)), mn = W.map(w => w.days.reduce((a, d) => a + d.min, 0));
  if (!real) for (let k = 2; k < W.length; k++) {
    if (W[k].w <= 0 || (T.off || []).length || km[1] < 1) continue; const p = km.slice(Math.max(1, k - 3), k), top = Math.max(...p), avg = p.reduce((a, x) => a + x, 0) / p.length;
    if (k > 2) ok(km[k] <= Math.max(top * 1.25, avg * 1.3, top < 15 ? top + 4 : 0) + 0.3, `${name}: week ${W[k].w} jumps to ${f1(km[k])} km from ${p.map(f1)}`);
    const h = hm.slice(Math.max(0, k - 4), k); if (!W[k].test) ok(hm[k] <= Math.max(...h) + 18.5, `${name}: hard minutes jump to ${f1(hm[k])} in week ${W[k].w} from ${h.map(f1)}`);
    if (km[k] > 8) ok(hm[k] <= mn[k] * (W[k].test ? 0.31 : 0.24), `${name}: ${f1(hm[k] / mn[k] * 100)}% hard in week ${W[k].w}`);
  }
  // 6. A 10K all out that takes over 70 minutes is no tune-up, and no run is longer than 165 minutes.
  for (const d of D) if (d.type !== 'race') { ok(d.min <= 167, tell(d) + ' is too long'); if (d.type === 'tuneup') ok(d.work <= 70.5, `${tell(d)}: ${f1(d.work)} minutes all out`); }
  // 7. Hip and core work: two days a week at the start, spread out, never the day before a hard or long run, none near the race.
  for (const w of W) { const x = w.days.filter(d => d.core); ok(x.length <= 2 && !(x.length === 2 && C.diff(x[1].date, x[0].date) < 2), name + ': core days'); for (const d of x) { const n = D.find(r => r.date === C.addDays(d.date, 1)); ok(!n || !C.isKey(n) && !C.isLong(n), `${name}: core work on ${d.date}, the day before ${n?.title}`); ok(C.diff(P.race.date, d.date) > 10, name + ': core work close to the race'); } }
  return { P, D, W, km, hm, mn, race };
}

// A. The four runners the review looked at, at 3, 4 and 5 runs, from four start dates, with Saturday and Sunday long runs.
for (const who in WHO) for (const runs of [3, 4, 5]) for (const off of [0, 56, 140, 207]) for (const longDay of [SAT, 0]) {
  const name = `${who}, ${runs} runs, day ${off}, long day ${longDay}`, { P, W, km, hm, mn, D } = audit(name, make({ ...WHO[who], runs, longDay }, off)), wk = k => W.findIndex(w => w.w === k), long = k => W[wk(k)]?.long || 0, mean = a => a.reduce((x, y) => x + y, 0) / a.length;
  if (who !== 'zero') for (let i = 3; i < W.length; i++) if (mean(hm.slice(i - 3, i + 1)) * 4 > 40 && W[i].w > 0) ok(hm.slice(i - 3, i + 1).reduce((a, x) => a + x, 0) / mn.slice(i - 3, i + 1).reduce((a, x) => a + x, 0) <= 0.22, `${name}: four weeks to week ${W[i].w} break the plan's own limit on hard running`);
  if (off < 60) {   // the last three weeks: less distance, the same effort, and the longest run three to five weeks out
    const base = mean([3, 4, 5, 6].map(k => km[wk(k)])), a = 1 - km[wk(1)] / base, b = 1 - km[wk(0)] / base; ok(km[wk(2)] < km[wk(3)] && a >= 0.15 && a <= 0.45 && b >= 0.5 && b <= 0.85 && (a + b) / 2 >= (who === 'zero' && off ? 0.38 : 0.41) && (a + b) / 2 <= 0.6, `${name}: taper ${f1(a * 100)}% then ${f1(b * 100)}%`);
    const top = D.filter(d => d.type !== 'race').reduce((x, d) => d.km > x.km ? d : x), gap = C.diff(RACE, top.date); ok(gap >= 20 && gap <= 30, `${name}: longest run ${gap} days before the race`); ok(top.km >= { zero: 15, k3: 15, k5: 14, k10: 18.5 }[who], `${name}: longest run only ${f1(top.km)}`); ok(hm[wk(1)] > 0, name + ': the taper keeps some effort');
    for (const w of W) if (w.w >= 5 && w.w % 4 === 1 && wk(w.w) > 3 && w.longest >= 4) ok(w.long <= 0.86 * Math.max(...W.slice(wk(w.w) - 3, wk(w.w)).map(x => x.long)) && w.down, `${name}: week ${w.w} is not lighter`);
  }
  if (runs === 3 && off === 0 && who === 'k10') ok(W.filter(w => w.w > 0 && !w.days.some(isHard) && w.w < 39).length === 0, name + ': every week keeps one hard session');
  const cores = W.filter((w, i) => i > 0 && i < 12 && w.w >= 2).map(w => w.days.filter(d => d.core).length); ok(cores.every(x => x === 2), name + ': hip and core work twice a week, ' + cores);
}
// Saturday long runs, Sunday race: the last three weeks day by day.
for (const who in WHO) for (const runs of [3, 4, 5]) { const { D } = audit(who, make({ ...WHO[who], runs })), ago = D.map(d => [C.diff(RACE, d.date), d]).filter(x => x[0] >= 0 && x[0] <= 21), L = ago.filter(x => C.isLong(x[1]) && x[0] > 0).map(x => x[0]); ok(L.join() === '15,8', `${who} ${runs}: long runs ${L} days before the race`); ok(ago.filter(x => x[0] > 0 && x[0] < 7).length <= (runs === 3 ? 2 : 3), `${who} ${runs}: extra runs in race week`); ok(ago.filter(x => x[0] < 7).length <= runs, `${who} ${runs}: race week has more runs than any other`); }
// The Saturday of a test, tune-up or lighter week is easy the whole way, and shorter in a lighter week.
for (const runs of [3, 4, 5]) { const P = C.plan(make({ ...WHO.k10, runs })); for (const w of P.weeks) if (w.test || w.down) { const s = w.days.find(d => C.at(d.date).getDay() === SAT); ok(s.type === 'long', `Saturday is ${s.title} in week ${w.w}`); ok(!w.test || w.days.filter(isHard).length === 1, 'a test stands alone in week ' + w.w); } }

// B. A pace goal: faster reps replace threshold, they do not come on top.
for (const runs of [3, 4, 5]) { const sum = o => { const D = flat(C.plan(make({ ...WHO.k10, runs, ...o }))).filter(d => d.type !== 'race' && d.w >= 2 && d.w < 20), x = C.distribution(D, RACE, 400); return { ...x, n: D.filter(isHard).length }; }, g = sum({}), o = sum({ goalMin: null }); ok(g.spd / g.total >= 0.03 && g.spd / g.total <= 0.08 && g.thr > 1.5 * g.spd && g.spd > o.spd, `${runs} runs: speed ${f1(g.spd / g.total * 100)}%, threshold ${f1(g.thr / g.total * 100)}%, without a goal ${f1(o.spd / o.total * 100)}%`); ok(g.n === o.n && (g.thr + g.spd) / g.total <= (o.thr + o.spd) / o.total + 0.005, `the same number of hard days and share of hard running: ${g.n} ${o.n}, ${f1((g.thr + g.spd) / g.total * 100)}% ${f1((o.thr + o.spd) / o.total * 100)}%`); ok(g.easy / g.total >= 0.8, 'and four fifths easy'); }

// C. Every choice of days with a Saturday, and every number of runs.
for (let m = 64; m < 128; m++) { const days = [0, 1, 2, 3, 4, 5, 6].filter(i => m >> i & 1); if (days.length < 3 || days.length > 6) continue; for (const runs of [3, 4, 5]) for (const who of ['k10', 'zero']) { const { D, P } = audit(`${who}, days ${days}, ${runs} runs`, make({ ...WHO[who], runs, days })); ok(D.every(d => d.type === 'race' || days.includes(C.at(d.date).getDay())), 'only on the days they can run'); ok(D.filter(C.isLong).every(d => d.type === 'race' || C.at(d.date).getDay() === SAT), `long runs stay on Saturday with days ${days}`); ok(P.ctx.n <= days.length, 'no more runs than days'); } }

// D. Runners nobody thought of.
for (let k = 0; k < 260; k++) {
  const long = pick([0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 14, 16, 18]), pace = 4 + R() * 4.5, km = pick([3, 5, 10]), o = { longestKm: long, runs: pick([3, 4, 5]), longDay: pick([SAT, SAT, SAT, 0, 3]), goalMin: pick([null, G9, 105, 140]), weekKm: pick([null, null, Math.round(long * (1.5 + R() * 2))]), raceDate: pick([RACE, RACE, RACE, '2027-10-02', '2027-09-13']), ...(long >= km && R() < 0.7 ? { effortKm: km, effortMin: km * pace } : none) }, off = Math.floor(R() * 200);
  audit(`random ${k} ${JSON.stringify(o)} from day ${off}`, make(o, off));
}

// E. Time off. The season up to a day is taken as done, then nothing for a while.
const lived = (o, upto, off = 0) => { const s = make(o, off); s.runs = flat(C.plan(s)).filter(d => d.type !== 'rest' && C.diff(d.date, day(off)) < upto).map((d, i) => ({ id: 'r' + i, date: d.date, type: d.type, level: d.level, km: d.km, min: d.min, work: d.work, hr: null, rpe: C.isKey(d) ? 6 : 3, done: C.S[d.type].kind === 'key' ? 100 : null, tread: true })); s.today = day(off + upto); return s; };
for (const who in WHO) for (const runs of [3, 4, 5]) for (const upto of [75, 124, 166]) for (const gap of [10, 14, 21, 35, 45]) {
  const s = lived({ ...WHO[who], runs }, upto), name = `${who}, ${runs} runs, ${gap} days off from day ${upto}`, last = s.runs[s.runs.length - 1].date; s.today = C.addDays(last, gap); const { D, W } = audit(name, s), on = D[0].date, off = C.diff(on, last), old = Math.max(...s.runs.filter(r => C.diff(on, r.date) <= 60).map(r => r.km)), wkOld = Math.max(...[0, 1, 2, 3, 4].map(k => s.runs.filter(r => C.diff(last, r.date) >= 7 * k && C.diff(last, r.date) < 7 * k + 7).reduce((a, r) => a + r.km, 0)));
  const calm = off >= 28 ? 28 : off >= 15 ? 14 : 7, hard = D.filter(isHard); ok(!hard.length || C.diff(hard[0].date, on) >= calm, `${name}: hard again after ${hard.length ? C.diff(hard[0].date, on) : 0} days`);
  const share = off >= 28 ? 0.5 : off >= 15 ? 0.62 : 0.8, wk = D.filter(d => C.diff(d.date, on) < 7), far = Math.max(...wk.map(d => d.km)); ok(far <= Math.max(old * share, 4.2), `${name}: first long run back is ${f1(far)} of ${f1(old)}`); ok(wk.reduce((a, d) => a + d.km, 0) <= Math.max(wkOld * (share + 0.12), 17), `${name}: first week back is ${f1(wk.reduce((a, d) => a + d.km, 0))} of ${f1(wkOld)}`);
  if (off >= 28) ok(wk.every(d => d.type === 'race' || /^Run \d/.test(d.blocks[0].label)), name + ': a month off restarts with walk breaks');
  if (off >= 15) { const t = hard.find(x => C.isTest(x)); ok(!t || hard.filter(x => x.date < t.date && !C.isTest(x)).length >= 2, name + ': an all-out test straight after a long break'); }
  // Long runs climb back in even steps: never more than a quarter, or 1.5 km, past the longest since the return, for five weeks.
  const L = D.filter(d => C.isLong(d) && d.type !== 'race').slice(0, 5); for (let k = 1; k < L.length; k++) { const p = Math.max(...L.slice(0, k).map(d => d.km)); ok(L[k].km <= Math.max(p * 1.25, p + 1.5) + 0.2, `${name}: long run ${f1(L[k].km)} after ${f1(p)} since the break`); }
}
{ const o = { from: day(100), to: day(113), why: 'away' }, { D } = audit('planned time off', make({ ...WHO.k10, off: [o] })), b = D.filter(d => d.date > o.to), h = b.find(isHard); ok(C.diff(h.date, b[0].date) >= 14, 'time off that lies ahead is treated like time off that happened'); }

// F. The clock and the distance agree. Someone slower than the pace table still gets longer runs, and someone faster is not sent too far.
const season = (o, act, off = 0) => { const s = make(o, off); let worst = 0, flag = 0; for (let i = off; day(i) < RACE; i++) { s.today = day(i); const P = C.plan(s), w = P.today; if (P.notes.some(n => /More than a fifth/.test(n))) flag++; if (w.type === 'rest') continue; const a = act(P, w); if (!a) continue; const l = Math.max(...s.runs.filter(r => C.diff(s.today, r.date) <= 30).map(r => r.km), i - off <= 30 ? s.settings.longestKm || 2 : 0); if (i - off > 21) worst = Math.max(worst, a.km / l); s.runs.push({ id: 'r' + i, date: s.today, type: w.type, level: w.level, min: w.min, work: w.work, hr: null, rpe: C.isKey(w) ? 6 : 3, done: C.S[w.type].kind === 'key' ? 100 : null, tread: true, ...(w.type === 'test' ? { testKm: w.work * 60 * (P.f.lt2v || 2.3) * 1.04 / 1000, testMin: w.work } : {}), ...a }); } return { s, worst, flag, long: Math.max(...s.runs.filter(r => C.diff(RACE, r.date) <= 60).map(r => r.km)), week: s.runs.filter(r => C.diff(RACE, r.date) > 13 && C.diff(RACE, r.date) <= 41).reduce((a, r) => a + r.km, 0) / 4 }; };
// Runs by the clock at a fixed share of the table's easy pace.
const own = k => (P, w) => { if (C.catOf(w) !== 'easy') return { km: w.km }; const table = P.f.lt2v ? C.mean(P.z.easy.v) : 2.2; return { km: w.km * table * k / P.ctx.vE }; };
{ const a = season(WHO.k10, own(1)); ok(a.flag === 0, `following the plan exactly never breaks its own limit on hard running: ${a.flag} days`); ok(a.long >= 18.5, 'and reaches ' + f1(a.long)); const b = season(WHO.k10, own(0.88)); ok(b.long >= 14.5, `12% slower than the table: longest run ${f1(b.long)}`); ok(b.week >= 0.75 * a.week, `and ${f1(b.week)} km a week against ${f1(a.week)}`); }
{ const b = season({ ...WHO.zero, runs: 3 }, own(0.85)); ok(b.long >= 13, `a slow complete beginner still gets there: ${f1(b.long)}`); }
{ const b = season(WHO.k10, own(1.12), 140); ok(b.worst <= 1.15, `12% faster than the table: ${f1((b.worst - 1) * 100)}% past the longest run`); }
{ let k = 0; const b = season(WHO.k5, (P, w) => ++k % 10 < 3 ? null : { km: w.km }, 56); ok(b.worst <= 1.115, 'missing three runs in ten never leads to a jump: ' + f1(b.worst)); }

// G. Small things that were wrong
{ const s = make({ longestKm: 2.5, ...none }); s.runs = [3, 8, 13, 18, 23].map(k => ({ id: 'p' + k, date: day(-k), type: 'easy', km: 2.5, min: 22, rpe: 3 })); const P = C.plan(s); ok(isNew(P) && /^Run \d/.test(P.next.blocks[0].label), 'five short jogs on a watch do not make a regular runner'); s.runs.forEach(r => { r.km = 6; r.min = 45; }); ok(!isNew(C.plan(s)), 'five runs of 6 km do'); }
// A Saturday with the club that went on too long. It is not the new normal, and walk breaks do not vanish because of it.
{ const s = lived({ ...WHO.zero, runs: 3 }, 40), last = s.runs.filter(r => r.type === 'long').pop(), was = last.km; last.km = 9; last.min = 85; const P = C.plan(s), D = flat(P); ok(D.filter(d => C.isLong(d)).slice(0, 2).every((d, i) => d.km <= (was + 1) * 1.1 ** (i + 1) + 0.2), `after 9 km instead of ${f1(was)}: ${D.filter(d => C.isLong(d)).slice(0, 2).map(d => f1(d.km))}`); ok(/^Run \d/.test(D.find(d => d.type !== 'rest').blocks[0].label), 'still with walk breaks'); ok(P.notes.some(n => /went far past the plan/.test(n)), 'and the app says so'); }
{ const s = lived(WHO.k10, 100), last = s.runs.filter(r => r.type === 'long').pop(); last.km *= 1.05; ok(C.plan(s).notes.every(n => !/far past/.test(n)), 'a little farther is fine'); }
{ const n = o => C.plan(o).notes.some(x => /less than half the race distance/.test(x)); ok(n(make(WHO.zero, 207)), 'ten weeks from nothing: the app says it is too soon'); ok(!n(make(WHO.zero)) && !n(make(WHO.k5, 140)) && !n(make(WHO.k10, 207)), 'and stays quiet when there is time'); }
{ const P = C.plan(make({ ...WHO.zero, runs: 5 })), t = P.weeks[1].days.find(d => d.type === 'rest' && /You chose 5 runs/.test(d.why.join())); ok(t, 'a new runner who asked for five runs is told why there are three'); }
// Notes: new on the day they appear, quiet after that, and back when a new run is behind them. Pain is never old news.
{ const s = lived(WHO.k10, 60), T = s.today; let said = {}; const look = (notes, d, runs = s.runs) => { const r = C.news(notes, said, { today: d, runs }, C.addDays(d, -3)); said = r.said; return r; };
  const a = 'Your last steady reps session went to plan. It gets a little harder once your weekly running time allows.', hurt = 'You reported pain on 7 of the last 14 days. Book a physio or doctor before adding distance.', gap = n => `It has been ${n} days since your last run. The next one is easy, and nothing needs making up.`;
  ok(look([a, hurt], T).fresh.length === 2, 'new notes are shown'); ok(look([a, hurt], T).fresh.length === 2, 'and stay for that day'); let r = look([a, hurt], C.addDays(T, 1)); ok(r.fresh.length === 1 && r.fresh[0] === hurt && r.old[0] === a, 'the next day only pain is still up');
  const more = [...s.runs, { id: 'n', date: C.addDays(T, 1), type: 'sub', km: 8, min: 55, rpe: 6, done: 100 }]; ok(look([a], C.addDays(T, 2), more).fresh.length === 1, 'the same words about a new session are news'); ok(look([gap(5)], C.addDays(T, 6), more).fresh.length === 1 && look([gap(6)], C.addDays(T, 7), more).fresh.length === 0, 'a growing number alone is not news');
  ok(look([a], C.addDays(T, 40), more).fresh.length === 1, 'after weeks away it is shown again'); ok(Object.keys(said).length === 1, 'and old entries are cleared'); ok(C.news([a], { x: 1, y: null, z: ['junk'] }, { today: T, runs: [] }, T).fresh.length === 1, 'damaged entries do no harm'); }
// Plain names: no session or note leans on words a new runner does not know. The id stays, and the usual word is kept beside it.
for (const [id, x] of Object.entries(C.S)) ok(!/threshold|tempo|aerobic|strides|sub-|VO2|recovery|tune-up|sharpener/i.test(x.name + (x.goal || '')), 'plain words: ' + id);
for (const [n, t] of [['Strong block: 25 min', 'tempo'], ['Comfortably hard: 4 × 6 min', 'threshold']]) ok(C.guessType({ date: START, name: n, km: 8, min: 50 }, C.plan(make(WHO.k10)), null).type === t, n + ' is read back from a watch');
console.log(count.n + ' coach checks passed');
