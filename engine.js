// Coaching engine: pure functions, no page access. Spec: research/training.md
// Units inside: speed m/s, distance km, time minutes, heart rate bpm, dates local YYYY-MM-DD.
(function (root) {
  const VERSION = '5.1', DAY = 864e5, KM_MI = 1.609344, HALF = 21.0975;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sum = a => a.reduce((s, x) => s + x, 0), mean = a => sum(a) / a.length;
  const median = a => { const b = [...a].sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; };
  const sd = a => { const m = mean(a); return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / Math.max(1, a.length - 1)); };
  const byDate = (a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0;

  // Dates are compared at noon so daylight saving never shifts a day.
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (s, n) => { const k = dayNo(s) + n; let x = str.get(k); if (!x) { x = new Date(k * DAY).toISOString().slice(0, 10); str.set(k, x); } return x; };
  const num = new Map(), dayNo = s => { let n = num.get(s); if (n === undefined) { const [y, m, d] = s.split('-').map(Number); n = Date.UTC(y, m - 1, d) / DAY; num.set(s, n); } return n; };
  const str = new Map(), diff = (a, b) => dayNo(a) - dayNo(b);

  // Daniels and Gilbert (1979) running equations.
  const vo2 = v => -4.6 + 0.182258 * v + 0.000104 * v ** 2;                 // v in m/min
  const frac = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  const vdot = (km, min) => vo2(km * 1000 / min) / frac(min);
  const speedAt = o2 => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (4.6 + o2))) / (2 * 0.000104) / 60;
  const thresholdFromEffort = (km, min) => speedAt(vdot(km, min) * 0.88);
  const vdotFromThreshold = ms => vo2(ms * 60) / 0.88;
  function raceTime(vd, km) { let lo = km * 2, hi = km * 15; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; vdot(km, m) > vd ? lo = m : hi = m; } return (lo + hi) / 2; }

  // Threshold anchors measured in 165 recreational runners (Nuuttila 2025): share of max heart rate.
  const ANCHOR = { f: [0.836, 0.917], m: [0.789, 0.899], x: [0.807, 0.906] };

  // Intensity bands: share of threshold speed, share of threshold heart rate, effort of 10.
  const Z = {
    recovery: { name: 'Recovery', cat: 'easy', v: [0.62, 0.71], hr: [0.69, 0.80], rpe: 2, feel: 'Barely working' },
    easy: { name: 'Easy', cat: 'easy', v: [0.71, 0.81], hr: [0.78, 0.89], rpe: 3, feel: 'Full sentences, 3 of 10' },
    hm: { name: 'Half marathon effort', cat: 'thr', v: [0.91, 0.95], hr: [0.92, 0.97], rpe: 6, feel: 'Short sentences, 6 of 10' },
    sub: { name: 'Steady reps', term: 'sub-threshold', cat: 'thr', v: [0.93, 0.97], hr: [0.90, 0.96], rpe: 6, feel: 'Controlled, 5 to 6 of 10' },
    tempo: { name: 'Tempo', cat: 'thr', v: [0.94, 0.97], hr: [0.94, 0.99], rpe: 7, feel: 'A few words, 6 to 7 of 10' },
    threshold: { name: 'Threshold', cat: 'thr', v: [0.97, 1.00], hr: [0.95, 1.00], rpe: 7, feel: 'A few words at a time, 7 of 10' },
    race10: { name: '10K effort', cat: 'spd', v: [0.98, 1.01], hr: [0.97, 1.03], rpe: 9, feel: 'Hard and even, 9 of 10' },
    vo2: { name: 'Long speed reps', cat: 'spd', v: [1.04, 1.08], hr: null, rpe: 8, feel: 'Single words, 8 of 10' },
    short: { name: 'Short speed reps', cat: 'spd', v: [1.07, 1.11], hr: null, rpe: 8, feel: 'Single words, 8 of 10' },
    strides: { name: 'Strides', cat: 'spd', v: [1.15, 1.25], hr: null, rpe: 4, feel: 'Fast and relaxed, never a sprint' },
    hills: { name: 'Hill', cat: 'spd', v: null, hr: null, rpe: 7, feel: 'Strong push, 7 of 10, on a 5 to 8% grade' },
    test: { name: 'Test', cat: 'spd', v: null, hr: null, rpe: 9, feel: 'Your best even effort, 9 of 10' },
    walk: { name: 'Walk', cat: 'easy', v: null, hr: null, rpe: 1, feel: 'Walk' }
  };
  const SPD_GUESS = { recovery: 0.75, easy: 1, hm: 1.2, sub: 1.23, tempo: 1.25, threshold: 1.28, race10: 1.3, vo2: 1.38, short: 1.42, strides: 1.55, hills: 1.05, test: 1.3, walk: 0.6 };

  // Session families. levels: [reps, minutes, recovery minutes]. kind: easy, long, key, race.
  const S = {
    recovery: { name: 'Very easy run', term: 'a recovery run', kind: 'easy', main: 'recovery', cat: 'easy', goal: 'Loosens your legs without tiring them.' },
    easy: { name: 'Easy run', kind: 'easy', main: 'easy', cat: 'easy', goal: 'Builds your stamina, and leaves you fresh enough to run again tomorrow.' },
    strides: { name: 'Easy run with quick bursts', term: 'strides', kind: 'easy', main: 'easy', cat: 'easy', levels: [4, 5, 6, 8], goal: 'An easy run, plus a few short, relaxed bursts that teach your legs to move quickly.' },
    long: { name: 'Long run', kind: 'long', main: 'easy', cat: 'easy', goal: 'Time on your feet. This is what makes 13.1 miles possible.' },
    longhm: { name: 'Long run, race pace finish', kind: 'long', key: 1, main: 'hm', cat: 'thr', levels: [10, 15, 20, 25, 30, 35], goal: 'Teaches you to hold race effort on tired legs.' },
    sub: { name: 'Steady reps', term: 'sub-threshold', kind: 'key', main: 'sub', cat: 'thr', levels: [[4, 4, 1], [5, 4, 1], [4, 6, 1], [5, 6, 1], [3, 10, 1.5], [4, 10, 1.5]], goal: 'Strong but never straining, with short rests. Finish feeling you could do one more.' },
    threshold: { name: 'Comfortably hard', term: 'threshold', kind: 'key', main: 'threshold', cat: 'thr', levels: [[3, 6, 2], [4, 6, 2], [3, 8, 2], [4, 8, 2], [3, 10, 2], [3, 12, 2]], goal: 'Raises the pace you can hold for about an hour.' },
    tempo: { name: 'Strong block', term: 'a tempo run', kind: 'key', main: 'tempo', cat: 'thr', levels: [[1, 12, 0], [1, 15, 0], [1, 20, 0], [1, 25, 0], [1, 30, 0]], goal: 'One steady block. Practice holding back early.' },
    hm: { name: 'Race pace reps', term: 'half marathon reps', kind: 'key', main: 'hm', cat: 'thr', levels: [[3, 8, 1.5], [3, 10, 1.5], [3, 12, 2], [3, 15, 2], [3, 20, 2]], goal: 'Makes race pace feel familiar.' },
    hills: { name: 'Hills', kind: 'key', main: 'hills', cat: 'spd', levels: [[6, 1 / 6, 1.5], [8, 1 / 6, 1.5], [6, 0.75, 2], [8, 0.75, 2], [8, 1, 2]], goal: 'Strength and speed with less pounding than fast flat running.' },
    short: { name: 'Fast reps', term: 'speed work', kind: 'key', main: 'short', cat: 'spd', levels: [[6, 1, 1.5], [8, 1, 1.5], [10, 1, 1.5], [6, 2, 2], [7, 2, 2]], goal: 'Makes your usual pace feel slower. The last one should match the first.' },
    vo2: { name: 'Long fast reps', term: 'VO2 max intervals', kind: 'key', main: 'vo2', cat: 'spd', levels: [[3, 3, 2.5], [4, 3, 2.5], [5, 3, 2.5], [6, 3, 2.5], [5, 4, 3]], goal: 'Builds your top end. Hard, but every one should look like the first.' },
    test: { name: 'Pace test', term: 'a threshold test', kind: 'key', main: 'test', cat: 'spd', levels: [20, 30], goal: 'Your best even effort. The result resets every pace in the plan.' },
    tuneup: { name: '10K practice race', term: 'a tune-up race', kind: 'key', main: 'race10', cat: 'spd', goal: 'A race or solo 10K. It sets your half marathon pace.' },
    sharp: { name: 'Race week wake-up', term: 'a sharpener', kind: 'key', main: 'threshold', cat: 'thr', goal: 'Keeps your legs awake without tiring them.' },
    race: { name: 'Half marathon', kind: 'race', main: 'hm', cat: 'thr', goal: 'Start at the slow end. You can use what is left after mile 10.' },
    rest: { name: 'Rest day', kind: 'rest', main: 'rest', cat: 'rest', goal: 'Training sinks in between sessions. A walk or strength work is fine.' }
  };
  const isKey = r => !!S[r.type] && (S[r.type].kind === 'key' || S[r.type].kind === 'race' || !!S[r.type].key);
  const isLong = r => S[r.type]?.kind === 'long' || r.type === 'race' && r.km > 18;
  const isTest = r => ['test', 'tuneup', 'race'].includes(r.type);
  const catOf = r => S[r.type]?.cat || 'easy';

  const PHASE = {
    Base: { name: 'Base', min: 32, purpose: 'Get used to running often. One harder session a week.', menu: ['sub', 'sub', 'hills'] },
    Threshold: { name: 'Stamina', min: 20, purpose: 'Lift the pace you can hold for an hour.', menu: ['threshold', 'sub', 'hills', 'threshold', 'sub', 'short'] },
    Build: { name: 'Build', min: 10, purpose: 'More distance, and some faster running.', menu: ['threshold', 'sub', 'vo2', 'tempo', 'threshold', 'vo2'] },
    Specific: { name: 'Race pace', min: 2, purpose: 'Learn to hold race pace on tired legs.', menu: ['hm', 'threshold', 'hm', 'tempo'] },
    Taper: { name: 'Fresh legs', min: 0, purpose: 'Run less and keep the same effort, so you start the race rested.', menu: ['hm'] }
  };
  // With a pace goal and a long runway, faster reps take the place of some threshold late in the plan. Same number of hard days, fewer hard minutes.
  const GOAL_MENU = { Build: ['threshold', 'vo2', 'sub', 'vo2', 'tempo', 'vo2'], Specific: ['hm', 'threshold', 'hm', 'vo2'] };
  // The race the plan is built for. The half marathon is the plan as it always was, and every number of it stays where it is used.
  // long: where the long runs are heading, and hold: how much of a longer one someone already does is kept. max: longest run in minutes.
  // peak: weekly distance as [times today's, least, most], and peakS with a goal and five months. need: a longest run under this ends in run-walk.
  // fade: how much slower than the equations a realistic time is, and far: [slow end when long runs are there, when they are not, longest run, weekly distance].
  // Riegel's formula fits recreational runners up to the half and is about ten minutes too fast for the marathon (Vickers 2016), so fade grows.
  // Marathon: a longest run under 25 km went with finishing 13 minutes slower than 30 to 35 km, and over 35 km added nothing clear (Fokkema 2020).
  const DIST = {
    '5k': { id: '5k', km: 5, name: '5K', say: '5K', mi: '3.1 miles', long: 12.5, hold: 15, max: 100, peak: [1.9, 20, 36], peakS: [2.1, 22, 40], need: 4.4, near: 4.4, half: 2.5, fade: 1, lo: 1, far: [1.03, 1.06, 8, 18], hr: null, rpe: 9, feel: 'Hard and even, 9 of 10', guess: 1.34, sharp: 1, goal: [12.5, 62], settle: ['half mile', 'kilometer'], late: ['mile 2', 'km 3'] },
    '10k': { id: '10k', km: 10, name: '10K', say: '10K', mi: '6.2 miles', long: 15, hold: 17, max: 120, peak: [2, 26, 40], peakS: [2.2, 28, 44], need: 8, near: 8.8, half: 5, fade: 1.01, lo: 1, far: [1.03, 1.06, 11, 22], hr: [0.97, 1.03], rpe: 9, feel: 'Hard and even, 9 of 10', guess: 1.3, sharp: 1, goal: [26, 124], settle: ['mile', '2 km'], late: ['mile 4', 'km 7'] },
    '10mi': { id: '10mi', km: 16.09344, name: '10 miles', say: '10 miles', mi: '10 miles', long: 18, hold: 20, max: 140, peak: [2.1, 30, 42], peakS: [2.3, 34, 46], need: 12, near: 14.2, half: 8, fade: 1.03, lo: 1, far: [1.035, 1.07, 15, 28], hr: [0.93, 0.98], rpe: 7, feel: 'A few words, 7 of 10', guess: 1.23, fin: 1, goal: [44, 200], settle: ['2 miles', '3 km'], late: ['mile 7', 'km 11'] },
    half: { id: 'half', km: HALF, name: 'Half marathon', say: 'half marathon', mi: '13.1 miles', long: 21, max: 165, need: 14, near: 18, half: 10.5, fade: 1.04, lo: 1, far: [1.04, 1.08, 19, 32], fin: 1, goal: [62, 260], settle: ['3 miles', '5 km'], late: ['mile 10', 'km 16'] },
    full: { id: 'full', km: 42.195, name: 'Marathon', say: 'marathon', mi: '26.2 miles', long: 32, hold: 32, max: 180, peak: [2.3, 42, 64], peakS: [2.5, 46, 70], need: 24, near: 37, half: 21, fade: 1.08, lo: 1.04, far: [1.1, 1.16, 29, 48], hr: [0.87, 0.94], rpe: 6, feel: 'Short sentences, 5 to 6 of 10', guess: 1.12, fin: 1, goal: [125, 520], settle: ['6 miles', '10 km'], late: ['mile 20', 'km 32'] }
  };
  const distOf = s => Object.hasOwn(DIST, String(s?.raceDist)) ? DIST[s.raceDist] : DIST.half;
  // Short races swap race pace reps for faster ones. Not more hard days, and the same share of hard minutes.
  const SHORT_MENU = { '5k': { Build: ['threshold', 'vo2', 'sub', 'short'], Specific: ['vo2', 'threshold', 'short', 'sub'] }, '10k': { Build: ['threshold', 'vo2', 'sub', 'threshold', 'short'], Specific: ['threshold', 'vo2', 'sub', 'vo2'] } };
  const phaseOf = w => w >= 32 ? 'Base' : w >= 20 ? 'Threshold' : w >= 10 ? 'Build' : w >= 2 ? 'Specific' : 'Taper';
  const TESTS = { 33: 'test', 25: 'test', 17: 'test', 11: 'test', 5: 'tuneup' }, testsOf = D => D.sharp ? { ...TESTS, 5: 'test' } : TESTS;   // a 10K race five weeks out is too much like the race itself

  /* ---------- fitness and zones ---------- */
  function restingHr(state) {
    const a = state.days.filter(d => d.src === state.settings.recoverySrc && d.rhr > 0 && diff(state.today, d.date) <= 28 && d.date <= state.today).map(d => d.rhr);
    return a.length ? median(a) : (state.settings.rhr || null);
  }

  // Threshold history: hard efforts, tests, races and watch values in date order.
  // One new value moves the estimate by at most 8% (your own test) or 4% (watch).
  function thresholdLog(state) {
    const s = state.settings, c = [];
    if (s.effortKm > 0 && s.effortMin > 0) c.push({ date: s.effortDate || '2000-01-01', v: thresholdFromEffort(s.effortKm, s.effortMin), src: 'your hard effort', own: 1 });
    for (const r of state.runs) if (isTest(r) && !r.sim && r.testKm > 0 && r.testMin >= 8) c.push({ date: r.date, v: thresholdFromEffort(r.testKm, r.testMin), src: S[r.type].name.toLowerCase(), own: 1 });
      else if ((r.type === 'race' && r.km >= 3 || r.type === 'tuneup' && r.km >= 9.7 && r.km <= 10.5) && !r.sim && !r.est && r.src !== 'phone' && r.min >= 12) c.push({ date: r.date, v: thresholdFromEffort(r.km, r.min / (r.km > 30 ? 1.08 : 1)), src: S[r.type].name.toLowerCase(), own: 1 });   // a marathon says less about the hour pace, see fade
    for (const t of s.thrLog || []) if (t.v > 0) c.push({ date: t.date, v: t.v, src: 'COROS' });
    c.sort(byDate); const out = [];
    for (const x of c) {
      if (!(x.v > 1.2 && x.v < 7) || x.date > state.today) continue;
      const p = out[out.length - 1];
      // For a month after your own test, a watch estimate does not replace it.
      if (p && !x.own && out.some(o => o.own && diff(x.date, o.date) < 28)) continue;
      const lim = x.own ? 0.08 : 0.04; out.push({ ...x, raw: x.v, v: p ? clamp(x.v, p.v * (1 - lim), p.v * (1 + lim)) : x.v });
    }
    return out;
  }

  // Training paces between tests follow the runner's own results.
  // Up: easy speed per heartbeat since the last result. In recreational runners it moves with fitness, but only loosely, so half of the
  // change counts, at most 2% in the first two months and 4% later, and nothing under 3%, the usual error of heart rate at a set pace (Buchheit 2014).
  // Down: 2% for every hard session that falls short after the first, among the last four, so at most 6%.
  // A higher heart rate alone never lowers pace, because heat, stress and dehydration raise it too.
  const PACED = ['sub', 'threshold', 'tempo', 'hm', 'longhm', 'vo2', 'short'];
  function tracked(state, last, nudge) {
    const t = state.today, V = verdicts(state).filter(x => x.date > last.date && x.date <= t && diff(t, x.date) <= 42 && PACED.includes(x.run.type) && !x.blind).slice(-4);
    const short = sum(V.map(x => x.v === 'down' || x.v === 'miss' ? 1 : x.hrHigh ? 0.5 : 0)), slower = short >= 2 ? (short - 1) * 2 : 0;
    const rest = restingHr(state) || 60, e = state.runs.filter(r => !r.sim && !r.est && r.src !== 'phone' && catOf(r) === 'easy' && r.hr > rest + 25 && r.km > 2 && r.date <= t && !((r.temp || 0) > 24)).sort(byDate);
    const cur = e[e.length - 1], same = e.filter(r => !!r.tread === !!cur.tread), now = same.filter(r => diff(t, r.date) <= 21 && diff(r.date, last.date) >= 14).slice(-6), was = same.filter(r => Math.abs(diff(r.date, last.date)) < 14), g = r => runV(r) / (r.hr - rest);
    const eff = now.length >= 4 && was.length >= 3 ? Math.round((median(now.map(g)) / median(was.map(g)) - 1) * 1000) / 10 : null, most = Math.min(4, 2 + Math.max(0, Math.floor((diff(t, last.date) - 28) / 28))), bySpeed = !short && eff >= 3 ? Math.min(most, Math.round(eff * 5) / 10) : 0;
    return { pct: slower ? -slower : Math.min(4, nudge + bySpeed), eff, bySpeed, short: Math.round(short), of: V.length };
  }

  // Time off costs fitness, so an old result flatters. After 15 days away training paces start 3% lower, after 28 days 5% and after 56 days 7%,
  // and come back in a straight line over as many weeks as were missed, at least four. A new test or race settles it at once.
  function rusty(state, since) {
    const D = [...new Set(state.runs.filter(r => !r.sim && r.date <= state.today).map(r => r.date))].sort(); let worst = 0, off = null;
    for (let k = 1; k <= D.length; k++) { const on = D[k] || state.today, gap = diff(on, D[k - 1]); if (gap < 15 || gap >= GAP_MAX || on <= since) continue; const loss = (gap >= 56 ? 7 : gap >= 28 ? 5 : 3) * clamp(1 - diff(state.today, on) / Math.max(28, gap), 0, 1); if (loss > worst) { worst = loss; off = { gap, on }; } }
    return worst ? { pct: Math.round(worst * 10) / 10, ...off } : null;
  }
  function fitness(state) {
    const s = state.settings, out = {}, log = thresholdLog(state), last = log[log.length - 1];
    if (last) {
      // Three clean step-ups since the last test nudge pace by 1%, at most 2%.
      const ups = verdicts(state).filter(x => x.date > last.date && x.v === 'up' && x.run.rpe && x.run.rpe < x.target).length;
      out.nudge = Math.min(2, Math.floor(ups / 3)); out.track = tracked(state, last, out.nudge); out.rusty = rusty(state, last.date); if (out.rusty) out.track.pct = Math.min(out.track.pct, -out.rusty.pct); out.lt2v = last.v * (1 + out.track.pct / 100);
      // What races and goals are judged on: never raised by heart rate alone, only by results.
      out.fitV = Math.min(out.lt2v, last.v * (1 + out.nudge / 100)); out.paceSrc = last.src; out.paceDate = last.date; out.paceAge = diff(state.today, last.date);
    }
    const k = ANCHOR[s.sex] || ANCHOR.x;
    const tHr = state.runs.filter(r => r.type === 'test' && r.testMin >= 25 && r.testHr > 100).sort(byDate).pop();
    if (s.lthr > 0) { out.lt2hr = s.lthr; out.hrmax = s.hrmax || Math.round(s.lthr / k[1]); out.hrSrc = 'your threshold heart rate'; out.hrErr = 4; }
    else if (tHr) { out.lt2hr = tHr.testHr; out.hrmax = s.hrmax || Math.round(tHr.testHr / k[1]); out.hrSrc = 'your 30 minute test'; out.hrErr = 5; }
    else if (s.hrmax > 0) { out.hrmax = s.hrmax; out.lt2hr = s.hrmax * k[1]; out.hrSrc = 'your measured max'; out.hrErr = 7; }
    else if (s.age > 0) { out.hrmax = 208 - 0.7 * s.age; out.lt2hr = out.hrmax * k[1]; out.hrSrc = 'your age'; out.hrErr = 12; }
    if (out.lt2hr) out.lt1hr = out.lt2hr * k[0] / k[1];
    if (out.lt2v) {
      out.vdot = vdotFromThreshold(out.fitV); out.easyTop = Z.easy.v[1];
      // Personal correction: what speed do your own easy runs give at the easy ceiling?
      const rest = restingHr(state) || 60, easy = state.runs.filter(r => !r.sim && !r.est && catOf(r) === 'easy' && r.hr > rest + 25 && r.km > 2 && diff(state.today, r.date) <= 42).sort(byDate).slice(-8);
      if (out.lt1hr && easy.length >= 3 && out.hrErr < 12) {
        const est = median(easy.map(r => (r.km * 1000 / (r.min * 60)) * (out.lt1hr - rest) / (r.hr - rest))) / out.lt2v;
        out.easyTop = clamp((est + Z.easy.v[1]) / 2, 0.71, 0.86); out.personal = easy.length;
      }
    }
    return out;
  }

  function zones(f) {
    const z = {}, lt1 = f.lt2hr ? f.lt1hr / f.lt2hr : 0.89, shift = (f.easyTop || Z.easy.v[1]) / Z.easy.v[1];
    for (const k in Z) {
      const d = Z[k], soft = k === 'easy' || k === 'recovery';
      z[k] = { ...d, v: f.lt2v && d.v ? d.v.map(x => x * (k === 'hm' ? f.fitV ?? f.lt2v : f.lt2v) * (soft ? shift : 1)) : null, hr: f.lt2hr && d.hr ? d.hr.map(x => Math.round(x * f.lt2hr * (soft ? lt1 / 0.89 : 1))) : null };
    }
    return z;
  }

  /* ---------- reading finished runs ---------- */
  const runV = r => r.km * 1000 / (r.min * 60);
  // Drift: speed per heartbeat, second half against first, after 10 minutes of settling.
  function drift(r) {
    const p = (r.pts || []).filter(x => x[2] > 60 && x[1] > 0.8); if (p.length < 12 || r.min < 45) return null;
    const cut = p[p.length - 1][0] * Math.min(0.25, 10 / r.min), q = p.filter(x => x[0] >= cut); if (q.length < 8) return null;
    const h = q.length >> 1, e = a => mean(a.map(x => x[1] / x[2])); return Math.round((1 - e(q.slice(h)) / e(q.slice(0, h))) * 1000) / 10;
  }
  // Rep laps: match recorded laps to the planned rep length.
  // How much slower the same effort is in the heat, from how warm it feels in Celsius: half a percent a degree above 16, and 8% at most. Under 21 it is too small to mention. Advice and judging only, it never changes the plan.
  const heat = c => c >= 21 ? Math.min(0.08, (c - 16) * 0.005) : 0;
  function reps(r, f) {
    const d = S[r.type], lv = d?.levels?.[(r.level || 1) - 1]; if (!Array.isArray(lv) || !r.laps?.length) return null;
    const [n, on] = lv, L = r.laps.map(l => ({ ...l, v: l.v || l.km * 1000 / (l.min * 60) }));
    const hit = L.filter(l => l.min > on * 0.75 && l.min < on * 1.3 && (!f.lt2v || l.v > f.lt2v * 0.86 * (1 - heat(r.temp || 0))));
    if (!hit.length) return null; const w = hit.slice(0, n);
    return { n, got: w.length, done: Math.round(w.length / n * 100), fade: w.length > 1 ? Math.round((1 - w[w.length - 1].v / w[0].v) * 1000) / 10 : 0, laps: w };
  }
  // Result of one key session: up, same, down (rule 5), miss (rule 4).
  function verdict(r, f) {
    const d = S[r.type]; if (!d || d.kind !== 'key' && !d.key || isTest(r) || r.type === 'sharp') return null;
    const z = Z[d.main], p = reps(r, f || {}), done = r.done ?? p?.done ?? null, fade = p && p.laps[0].min >= 0.9 ? p.fade : 0, target = z.rpe;
    const hot = (r.temp || 0) > 24;
    if (done != null && done < 80) return { v: 'miss', target, done, fade };
    if (!hot && (done != null && done < 100 || r.rpe >= target + 2 || fade > 5)) return { v: 'down', target, done, fade };
    if (done == null && r.rpe == null) return { v: 'same', target, done, fade, blind: 1 };
    const long = p?.laps.filter(l => l.min >= 4 && l.hr), hrHigh = f?.lt2hr && long?.length && ['sub', 'threshold', 'tempo', 'hm'].includes(r.type) && long[long.length - 1].hr > f.lt2hr + 1;
    if ((r.rpe == null || r.rpe <= target) && fade <= 3 && !hrHigh && !hot) return { v: 'up', target, done, fade };
    return { v: 'same', target, done, fade, hrHigh };
  }
  // Heart rate targets here must not depend on fitness(), which itself reads verdicts.
  const hrOnly = state => ({ lt2hr: state.settings.lthr || (state.settings.hrmax ? state.settings.hrmax * 0.906 : null) });
  const verdicts = state => { const f = hrOnly(state); return state.runs.filter(r => !r.sim).sort(byDate).map(r => { const x = verdict(r, f); return x && { ...x, date: r.date, run: r }; }).filter(Boolean); };

  // Current level of each session family, stepped through every result.
  function levels(runs, f, today) {
    const L = {}; let prev = null;
    for (const r of [...runs].sort(byDate)) {
      const gap = prev ? diff(r.date, prev) : 0; prev = r.date;
      if (gap >= 15) for (const k in L) L[k] = Math.max(1, L[k] - 2); else if (gap >= 8) for (const k in L) L[k] = Math.max(1, L[k] - 1);
      const d = S[r.type]; if (!d?.levels || isTest(r)) continue; const at = r.level || L[r.type] || 1, max = d.levels.length;
      const x = r.sim ? { v: r.down ? 'same' : 'up' } : r.type === 'strides' ? { v: 'up' } : verdict(r, f); if (!x) continue;
      L[r.type] = clamp(x.v === 'up' ? at + 1 : x.v === 'same' ? at : at - 1, 1, max);
    }
    const gap = prev ? diff(today, prev) : 0;
    if (gap >= 15) for (const k in L) L[k] = Math.max(1, L[k] - 2); else if (gap >= 8) for (const k in L) L[k] = Math.max(1, L[k] - 1);
    return L;
  }

  // Aerobic trend: speed per beat above rest, last 3 easy runs against the 28 days before, same surface.
  function aerobic(state) {
    const rest = restingHr(state) || 60, e = state.runs.filter(r => !r.sim && !r.est && catOf(r) === 'easy' && r.hr > rest + 25 && r.km > 2 && !((r.temp || 0) > 24)).sort(byDate);
    const cur = e[e.length - 1]; if (!cur || diff(state.today, cur.date) > 14) return null;
    const same = e.filter(r => !!r.tread === !!cur.tread), last = same.slice(-3), base = same.slice(0, -3).filter(r => diff(last[0].date, r.date) <= 28);
    if (last.length < 3 || base.length < 3) return null; const g = r => runV(r) / (r.hr - rest);
    return Math.round((median(last.map(g)) / median(base.map(g)) - 1) * 1000) / 10;
  }

  /* ---------- what the runs themselves say ---------- */
  // Recovery (sleep, HRV, soreness, fatigue) stays out of the plan: the runner judges that. What is left comes from finished runs only.
  // trend: speed per heartbeat over a month, in percent. bpm: the last easy run against the two weeks before, at the same pace.
  function signals(state) {
    const t = state.today, ef = r => runV(r) / r.hr, er = state.runs.filter(r => !r.sim && !r.est && r.hr > 0 && r.km > 2 && r.date <= t && catOf(r) === 'easy' && !((r.temp || 0) > 24)).sort((a, c) => a.date < c.date ? 1 : -1);
    const cur = er[0] && diff(t, er[0].date) <= 5 ? er[0] : null, base = cur ? er.filter(r => r !== cur && diff(cur.date, r.date) <= 14 && !!r.tread === !!cur.tread) : [], trend = aerobic(state);
    const bpm = cur && base.length >= 2 ? Math.round(cur.hr * (mean(base.map(ef)) / ef(cur) - 1)) : null; return { trend, bpm, costly: bpm != null && (bpm >= 4 || trend != null && trend <= -3) };
  }
  // Injured or ill, switched on and off by the runner. An open one runs until a week from today and moves along with it, like any open time off.
  const SICK = ['hurt', 'ill'], sickOf = (s, today) => offRange(s, today).filter(o => SICK.includes(o.why) && o.from <= today);

  /* ---------- goal time ---------- */
  // Threshold speed that makes a race time realistic once long runs are in place (for the half marathon, 4% slower than the equations).
  const goalNeed = (min, D = DIST.half) => thresholdFromEffort(D.km, min / D.fade);
  // Improvement per four weeks used to judge a goal. In the last 12 weeks of a 15 week trial of recreational runners (Nuuttila 2022)
  // 10K time fell 2.9% on a fixed plan and 6.2% on a plan that adapted. These rates sit below that because gains slow over a season.
  const PACE_OF_GAIN = { near: 0.008, stretch: 0.015 };
  function goalOf(c, state) {
    const min = c.s.goalMin; if (!(min > 0) || c.finish) return null;
    const D = c.D, v = D.km * 1000 / (min * 60), need = goalNeed(min, D), now = c.f.fitV || null, weeks = Math.max(0, diff(c.race, c.today) / 7), blocks = Math.max(0, weeks - 2) / 4, gap = now ? need / now - 1 : null;
    const real = state.runs.filter(r => !r.sim && r.date <= c.today).sort(byDate), ran = c.virtual ? null : real.find(r => r.type === 'race' && r.km > D.near && Math.abs(diff(r.date, c.race)) <= 1);
    // After 15 days off, the last result no longer describes today's fitness. It counts again after the next test.
    const from = c.f.paceDate > c.start ? c.f.paceDate : c.start, marks = [from, ...real.map(r => r.date).filter(x => x > from), c.today], off = Math.max(...marks.slice(1).map((x, i) => diff(x, marks[i]))), stale = off >= 15;
    // A half marathon pace session that fell short since the last test takes the goal pace away until one goes well.
    const hm = verdicts(state).filter(x => x.date <= c.today && ['hm', 'longhm'].includes(x.run.type)).pop(), strained = !!hm && hm.date > from && ['down', 'miss'].includes(hm.v);
    // The limits never fall below 1% and 3%: a test is no more exact than that, and the last weeks leave no time to gain.
    const near = Math.max(0.01, PACE_OF_GAIN.near * blocks), stretch = Math.max(0.03, PACE_OF_GAIN.stretch * blocks);
    const status = ran || !c.virtual && c.today > c.race ? 'done' : gap == null ? 'unknown' : stale ? 'stale' : gap <= 0.002 ? 'there' : gap <= near ? 'near' : gap <= stretch ? 'stretch' : 'far';
    // Race at the goal only when it sits inside what today's fitness and long runs support.
    const long42 = Math.max(0, ...real.filter(r => diff(c.today, r.date) <= 42).map(r => r.km)), close = gap != null && !stale && !strained && v / now >= 0.905, race = close && gap <= 0.01 && (weeks > 3 || long42 >= D.need);
    return { min, v, need, now, gap, weeks, status, off, ran: ran ? ran.min : null, race, on: weeks <= 2 ? race : close && gap <= 0.03, tenK: raceTime(vdotFromThreshold(need), 10), best: now ? raceTime(c.f.vdot, D.km) * D.fade : null, soon: now ? raceTime(vdotFromThreshold(now * (1 + near)), D.km) * D.fade : null };
  }
  // What each test needs to show to arrive at the goal. Gains come faster early, so the curve is front loaded.
  function checkpoints(c, state, weeks) {
    const g = c.goal, log = thresholdLog(state), base = log.filter(x => x.date <= c.start).pop() || log[0]; if (!g || !base) return [];
    const last = Math.min(5, Math.max(2, c.w0 - 1));
    return Object.entries(testsOf(c.D)).map(([w, type]) => ({ w: +w, type })).filter(x => x.w < c.w0 && x.w >= last).sort((a, b) => b.w - a.w).map(({ w, type }) => {
      const ws = addDays(c.wsR, -7 * w), p = clamp((c.w0 - w) / Math.max(1, c.w0 - last), 0, 1), k = 1 - (1 - p) ** 1.5, v = g.need > base.v ? base.v * (g.need / base.v) ** k : g.need;
      const day = weeks.find(x => x.w === w)?.days.find(d => d.type === 'test' || d.type === 'tuneup')?.date, got = log.filter(x => x.own && x.date > c.start && Math.abs(diff(x.date, addDays(ws, 3))) <= 10).pop();
      return { w, type, date: got?.date || day || addDays(ws, 3), v, tenK: raceTime(vdotFromThreshold(v), 10), got: got ? got.v : null, gotTenK: got ? raceTime(vdotFromThreshold(got.v), 10) : null, past: addDays(ws, 6) < c.today };
    });
  }
  // A fifth run is worth offering only after eight steady weeks without an injury on four, and not in the weeks the second hard session arrives.
  function readyForFive(c, state) {
    if (!c.strong || c.n !== 4 || !(c.goal?.gap > 0) || diff(c.race, c.today) < 63 || diff(c.today, c.start) < 112) return false;
    const real = state.runs.filter(r => !r.sim), wk = [0, 1, 2, 3, 4, 5, 6, 7].map(k => real.filter(r => r.date <= addDays(c.today, -7 * k) && r.date > addDays(c.today, -7 * k - 7)).length);
    return wk.filter(n => n >= 4).length >= 6 && Math.min(...wk) >= 3 && !c.sick.some(o => diff(c.today, o.to) <= 56);
  }

  /* ---------- the plan ---------- */
  const weekStart = (date, longDay) => addDays(date, -((at(date).getDay() - longDay - 1 + 14) % 7));   // week ends on the long run day
  const kmIn = (runs, a, b) => sum(runs.filter(r => r.date >= a && r.date <= b).map(r => r.km));

  const SLOW = 'Long runs stop at three hours, and at your easy pace that is not far enough to race 26.2 miles well. So the plan builds you toward a run-walk finish. If your easy pace gets quicker, it changes by itself.';
  const GAP_MAX = 400;
  // The plan starts when the runner does. No run yet: today or the chosen day, whichever is later. A first run a week or more
  // late, or early, moves the start to that day. Worked out each time, never saved.
  function startOf(state) {
    const s = state.settings, chosen = s.startOn || s.planStart || state.today, from = s.planStart && s.planStart < chosen ? s.planStart : chosen;
    const r1 = state.runs.filter(r => !r.sim && r.date >= from && r.date <= state.today).map(r => r.date).sort()[0];
    const date = !r1 ? (state.today > chosen ? state.today : chosen) : r1 < chosen || diff(r1, chosen) >= 7 ? r1 : chosen;
    return { date, chosen, none: !r1, moved: !r1 && date > chosen, waiting: date > state.today };
  }
  // Days off: free weekdays the runner chose, and dated time off. An open end is taken as a week from today, and moves along.
  const freeDays = s => Array.isArray(s.days) && s.days.length >= 3 && s.days.length < 7 ? s.days : null;
  const offRange = (s, today) => (Array.isArray(s.off) ? s.off : []).filter(o => o && o.from).map(o => ({ from: o.from, to: o.to || addDays(o.from > today ? o.from : today, 6), why: o.why, open: !o.to }));
  const isOff = (c, date) => c.offs.some(o => date >= o.from && date <= o.to);

  // Minutes and distance are tied together by the easy pace this runner really runs, read from the last six easy and long runs of
  // six weeks. With a guess that is too fast, runs by the clock come up short and the 10% rule then shrinks the plan week after week.
  function ownEasy(state, f, z, proven) {
    const guess = z.easy.v ? mean(z.easy.v) : 2.2, log = thresholdLog(state), now = log[log.length - 1], real = state.runs.filter(r => !r.sim && r.date <= state.today).sort(byDate);
    const walked = real.filter((r, k) => k && diff(r.date, real[k - 1].date) >= 28).map(r => r.date);   // two weeks of run-walk after a month off
    const last = real.filter(r => ['easy', 'long'].includes(r.type) && !r.est && r.km >= 1 && r.min >= 10 && diff(state.today, r.date) <= 42).slice(-6).map(r => {
      const then = log.filter(x => x.date <= r.date).pop(); if (!then && now || walked.some(d => r.date >= d && diff(r.date, d) < 14)) return null;   // before the first result there was no pace to compare with
      const far = Math.max(0, ...real.filter(q => q.date < r.date && diff(r.date, q.date) <= 30).map(q => q.km)), rw = !proven && far < RW_KM ? rwPace(rwFor(far)) : 1;
      return runV(r) / rw / (then ? guess * then.v / now.v : guess);
    }).filter(Boolean);
    const k = last.length >= 3 ? clamp(median(last), 0.7, 1.15) : 1; return Math.abs(k - 1) < 0.03 ? guess : guess * k;
  }

  function context(state) {
    const s = state.settings, D = distOf(s), HM = D.id === 'half', f = fitness(state), z = zones(f), sig = signals(state), begin = startOf(state), start = begin.date;
    const virtual = !s.raceDate || diff(s.raceDate, begin.chosen) < 14;   // the day that was chosen, so a start that moves never drops the race
    // Weeks end on the long run day. If the race falls a day or two after that, they end on race day.
    const gapR = virtual ? 0 : (at(s.raceDate).getDay() - s.longDay + 7) % 7, late = gapR === 1 || gapR === 2 ? gapR : 0, wend = (s.longDay + late) % 7;
    const race = virtual ? addDays(weekStart(start, wend), 7 * 40 + 6) : s.raceDate;
    const before = state.runs.filter(r => diff(start, r.date) > 0 && diff(start, r.date) <= 28), first = before.map(r => r.date).sort()[0];
    // Distances typed on the first screen fade when no run follows them, and count for nothing after four weeks.
    const age = diff(start, s.longestDate || s.planStart || start), keep = before.length >= 4 ? 1 : age <= 7 ? 1 : age <= 14 ? 0.85 : age <= 28 ? 0.7 : 0, typed = (s.longestKm || 0) * keep, typedWeek = (s.weekKm || 0) * keep;
    const l0 = Math.max(0, ...before.map(r => r.km), typed) || (s.longestKm === 0 ? 2 : Math.min(3, s.longestKm || 3));   // nothing known counts as new to running
    const base = before.length >= 4 && diff(start, first) >= 10 ? sum(before.map(r => r.km)) / Math.max(1.5, (diff(start, first) + 1) / 7) : typedWeek > 0 ? typedWeek : Math.min(20, l0 * 2);
    // A few short jogs before the start do not make a regular runner: it takes a 5 km run or 12 km a week.
    const regular = before.length >= 4 && (l0 >= 5 || base >= 12) || typed >= 6.8 || typedWeek >= 12, proven = regular || s.effortKm >= 5 && diff(start, s.effortDate || start) <= 28;
    // Days before the first hard session. New runners eight weeks, someone whose only proof is one 5K three weeks.
    const wait = !proven ? 56 : regular ? 0 : 21, picks = freeDays(s);
    const vE = ownEasy(state, f, z, proven), n = Math.min(clamp(s.runs || 4, 3, 5), picks ? picks.length : 7);
    if (z.easy.v) { const k = vE / mean(z.easy.v); for (const q of ['easy', 'recovery']) z[q] = { ...z[q], plan: mean(z[q].v) * k }; }
    if (!HM) {   // race pace, its heart rate and its name for the chosen distance
      const t = f.vdot && f.fitV ? raceTime(vdotFromThreshold(f.fitV), D.km) * D.fade : 0, v = t ? D.km * 1000 / t / 60 : 0;
      z.hm = { ...z.hm, name: D.id === 'full' ? 'Marathon effort' : 'Race effort', v: v ? [v * 0.985, v * 1.015] : null, hr: f.lt2hr && D.hr ? D.hr.map(x => Math.round(x * f.lt2hr)) : null, rpe: D.rpe, feel: D.feel };
    }
    z.hm.fit = z.hm.v;
    const per = (x, a) => clamp(a[0] * x, a[1], a[2]), dayMin = D.id === 'full' ? 95 : 85;
    let peak = (HM ? clamp(2.2 * base, 32, 44) : per(base, D.peak)) * ({ 3: 0.8, 4: 1, 5: 1.15 }[n]);
    peak = Math.max(base, Math.min(peak, n * dayMin * 60 * vE / 1000));
    const ws0 = weekStart(start, wend), wsR = weekStart(race, wend), w0 = Math.max(0, Math.round(diff(wsR, ws0) / 7));
    const buildWeeks = Math.max(0, w0 - 2 - Math.floor((w0 - 2) / 4)), reach = D.id === 'full' ? fullReach(l0, w0, vE) : l0 * 1.1 ** buildWeeks, finish = reach < (HM ? 16 : D.need);
    const c = { D, begin, offs: offRange(s, state.today), typed, proven, wait, s, wend, late, f, z, sig, sick: sickOf(s, state.today), start, race, virtual, l0, base, peak, vE, n, ws0, wsR, w0, lead: gapR < 3 ? gapR + 7 : gapR, finish, reach, today: state.today, hrT: hrOnly(state) };
    c.slow = finish && D.id === 'full' && km(D.max, vE) < D.need;   // three hours of easy running do not reach far enough to race it
    // A goal time with five months or more to train: reach half marathon distance fitness early, then spend the rest on speed.
    c.goal = goalOf(c, state); c.strong = !!c.goal && w0 >= 20;
    if (c.strong) c.peak = Math.max(base, peak, Math.min((HM ? clamp(2.4 * base, 36, 48) : per(base, D.peakS)) * ({ 3: 0.8, 4: 1, 5: 1.1 }[n]), n * dayMin * 60 * vE / 1000));
    // Race pace work uses the goal itself only once fitness is within 3% of it. Until then it follows today's fitness.
    if (c.goal?.on) z.hm = { ...z.hm, v: [c.goal.v * 0.985, c.goal.v * 1.01], goal: 1 };
    return c;
  }
  // How far the long runs of a marathon plan can get. From 22 km or two and a half hours on, only every other week is a big one, and every fourth is light.
  const fullReach = (l0, w0, vE) => { let r = l0; for (let w = w0 - 1; w >= 4; w--) if (w % 4 !== 1 && (r < altAt(vE) || w % 2 === 0)) r *= 1.1; return Math.min(r, Math.max(l0, 32), Math.max(l0, km(DIST.full.max, vE))); };
  const altAt = vE => Math.min(22, km(150, vE));   // or two and a half hours, whichever comes first
  const early = t => t < 0.42 ? 0.55 * t / 0.42 : 0.55 + 0.45 * (t - 0.42) / 0.58;

  const LONG_MAX = 165;   // minutes; 150 until the last seven weeks
  // Run-walk for runners who are not yet used to 6 km: minutes running, minutes walking. Small steps, so no week adds a big block.
  const RW_KM = 6, rwFor = km => km < 2.5 ? [1, 1] : km < 3.5 ? [2, 1] : km < 4.5 ? [3, 1] : km < 5.3 ? [5, 1] : [8, 1], rwSay = ([r, w]) => `Run ${r} min, walk ${w} min, repeat`, rwPace = ([r, w]) => (r + 0.65 * w) / (r + w);
  const mins = (km, v) => km * 1000 / v / 60, km = (min, v) => min * 60 * v / 1000;

  // The race pace end of a long run. In a marathon plan each step is half as long again, still inside a quarter of the run.
  const endOf = (c, lv) => Math.round(S.longhm.levels[lv - 1] * (c.D.id === 'full' ? 1.5 : 1));
  function build(c, sid, o = {}) {
    const d = S[sid], v = k => c.z[k].plan || (c.z[k].v ? mean(c.z[k].v) : c.vE * (k === 'hm' && c.D.guess || SPD_GUESS[k])); let b = [], title = d.name, level = o.level || 1, sub = '';
    if (sid === 'rest') return { sid, type: 'rest', title, goal: d.goal, main: 'rest', cat: 'rest', blocks: [], km: 0, min: 0, level: 0 };
    if (d.kind === 'easy') {
      const m = Math.max(20, Math.round(o.min || 35));
      if (c.rw) { b = [['easy', sid === 'recovery' ? 20 : m, rwSay(c.rw)]]; title = 'Run-walk'; } else
      if (sid === 'strides') { const n = d.levels[level - 1]; b = [['easy', Math.max(18, m - Math.round(n * 1.5)), 'Easy']]; for (let i = 0; i < n; i++) b.push(['strides', 1 / 3, 'Stride'], ['walk', 7 / 6, 'Walk']); }
      else b = [[d.main, sid === 'recovery' ? Math.min(m, 30) : m, sid === 'recovery' ? 'Very easy, walk breaks are fine' : 'Easy']];
    } else if (d.kind === 'long') {
      const m = Math.min(c.D.max, mins(o.km, c.rw ? c.vE * rwPace(c.rw) : c.vE));
      if (sid === 'longhm') { const e = Math.min(endOf(c, level), Math.round(m * 0.25)), g = e * v('hm') / c.vE; b = [['easy', m - g, 'Easy'], ['hm', e, c.D.id === 'half' ? 'Half marathon effort' : c.D.id === 'full' ? 'Marathon effort' : 'Race effort']]; sub = `last ${e} min`; }
      else if (c.rw || o.walk) { b = [['easy', m, rwSay(c.rw || [9, 1])]]; title = 'Long run-walk'; } else b = [['easy', m, 'Easy the whole way']];
    } else if (sid === 'race') {
      const K = c.D.km, t = c.goal?.race ? c.goal.min : c.f.vdot ? raceTime(c.f.vdot, K) * c.D.fade : mins(K, c.vE * (c.D.id === 'half' ? 1.05 : c.D.id === 'full' ? 1 : 1.1)); const fin = c.finish || o.walk, z = fin ? 'easy' : 'hm'; b = [[z, fin ? mins(K, c.vE * 0.95) : t, fin ? rwSay([9, 1]) : 'Race']];
      return { sid, type: sid, title: c.s.raceName || c.D.name, goal: fin ? 'Finish comfortably. Walk breaks from the first mile are part of the plan.' : c.D.id === 'half' ? d.goal : `Start at the slow end. You can use what is left after ${c.D.late[0]}.`, main: z, cat: fin ? 'easy' : 'thr', blocks: b.map(([z, min, label]) => ({ z, min, label })), km: K, min: b[0][1], level: 1 };
    } else {
      let n, on, off; b = [['easy', 12, 'Warm-up']];
      if (sid === 'test') { [n, on, off] = [1, d.levels[level - 1], 0]; title = `${on} minute test`; }
      else if (sid === 'tuneup') { [n, on, off] = [1, Math.round(mins(10, v('race10'))), 0]; }
      else if (sid === 'sharp') [n, on, off] = [3, 5, 2]; else [n, on, off] = d.levels[level - 1];
      const L = on < 1 ? Math.round(on * 60) + ' sec' : on + ' min';
      if (!['test', 'tuneup', 'sharp'].includes(sid)) title = n > 1 ? `${d.name}: ${n} × ${L}` : `${d.name}: ${L}`;
      for (let i = 0; i < n; i++) { b.push([d.main, on, n > 1 ? `Rep ${i + 1}` : d.name]); if (i < n - 1) b.push([d.cat === 'spd' ? 'walk' : 'recovery', off, sid === 'hills' ? 'Walk back down' : d.cat === 'spd' ? 'Walk or slow jog' : 'Slow jog']); }
      b.push(['easy', 8, 'Cool-down']);
    }
    const blocks = b.map(([z, min, label]) => ({ z, min: min > 5 ? Math.round(min) : min, label }));
    const other = c.D.id !== 'half', goal = !other ? d.goal : sid === 'long' ? `Time on your feet. It ${c.D.sharp ? 'builds the stamina behind a fast' : 'is what makes the'} ${c.D.sharp ? c.D.say : c.D.mi}${c.D.sharp ? '' : ' possible'}.` : sid === 'tuneup' ? 'A race or solo 10K. It sets your race pace.' : d.goal;
    return { sid, type: sid, ...(other ? { other: 1 } : {}), title, sub, goal, main: d.main, cat: d.cat, blocks, km: sum(blocks.map(x => km(x.min, v(x.z)))) * (c.rw && (d.kind === 'easy' || sid === 'long') ? rwPace(c.rw) : 1), min: sum(blocks.map(x => x.min)), work: sum(blocks.filter(x => x.z === d.main && d.kind !== 'easy' && sid !== 'long').map(x => x.min)), level };
  }

  // Run-walk weeks all hold the same kind of run, so each one gets its own small idea. Time, distance and effort stay exactly as planned.
  const IDEAS = [['tall and light', 'Run tall, as if a string lifts the top of your head. Let your shoulders drop on every walk.'], ['a new street', 'Turn down one street you have never run before. That is the whole task.'], ['quiet feet', 'Try to hear your feet less. Short, soft steps usually do it.'], ['tell a story', 'Say a few full sentences out loud in each run part. If you cannot, slow down.'],
    ['one good playlist', 'Pick music you love, and let the walk breaks be for the chorus.'], ['look around', 'Find three things you would have missed from a car.'], ['slow start', 'Make the first run part your slowest. Finish feeling you could go again.'], ['loose hands', 'Hold your hands as if they carry a potato chip you must not break.'], ['breathe low', 'Breathe into your belly, and let the walk breaks bring your breath all the way back.'], ['same route, calmer', 'Repeat a route you know, and try to finish it less tired than last time.']],
    LONG_IDEAS = [['bring someone', 'Go with a friend or cousin if you can. Talking is the best pace guide there is.'], ['somewhere pretty', 'Pick a park, the water or a trail. This is the one run of the week worth a drive.'], ['patience', 'The first half should feel too easy. The second half is where the distance is built.'], ['halfway and home', 'Run out for half the time, turn around, and see how even you can keep it.']];
  const ideaFor = (date, long) => { const a = long ? LONG_IDEAS : IDEAS; return a[((long ? Math.floor(diff(date, '2026-01-05') / 7) : diff(date, '2026-01-05')) % a.length + a.length) % a.length]; };
  // What was planned on a day that has passed, kept by the app: [type, level, km].
  const plannedOn = s => Object.entries(s.hist?.days || {}).filter(([, v]) => Array.isArray(v));
  // Tests that were planned and not run since the last one. After two, the plan stops asking until the runner puts it back (testOn), or about two months have passed.
  const skippedTests = (state, real) => { const since = [real.filter(isTest).map(r => r.date).sort().pop() || '', state.settings.testOn || ''].sort().pop(); return plannedOn(state.settings).filter(([d, v]) => ['test', 'tuneup'].includes(v[0]) && d > since && d < state.today && diff(state.today, d) <= 60 && !real.some(r => r.date === d && isTest(r))).length; };

  // Flags read from real results that bend the plan from today on.
  function flags(state, c) {
    const t = c.today, out = [], real = state.runs.filter(r => !r.sim).sort(byDate), V = real.map(r => { const x = verdict(r, c.hrT); return x && { ...x, date: r.date, run: r }; }).filter(Boolean), last = V[V.length - 1], F = { notes: out, V };
    const recent = V.filter(x => diff(t, x.date) <= 14 && (x.v === 'miss' || x.v === 'down'));
    if (recent.length >= 2 && diff(t, recent[recent.length - 1].date) <= 7) { F.down = 1; out.push('Two hard sessions fell short in 14 days, so this week steps back by a quarter with no more hard work.'); }
    if (last?.v === 'miss' && diff(t, last.date) <= 7) { F.miss = last.date; out.push('The last hard session stopped early, so the next hard day turns easy. Then that session returns one step shorter.'); }
    else if (last && !F.down && diff(t, last.date) <= 10 && diff(c.race, t) > 7) {
      const n = last.run.type === 'longhm' ? 'long run with a race pace finish' : S[last.run.type].name.toLowerCase() + ' session';
      if (last.v === 'up') out.push(`Your last ${n} went to plan. It gets a little harder once your weekly running time allows.`);
      if (last.v === 'down') out.push(`Your last ${n} was harder than intended. It drops one step next time.`);
      if (last.v === 'same') out.push(last.blind ? `Rate your last ${n} and I can decide whether to step it up. Until then it repeats.` : last.hrHigh ? `Your heart rate ended too high in your last ${n}, so it repeats before moving up.` : `Your last ${n} was on the edge of its target effort, so it repeats before moving up.`);
    }
    // Injured or ill: nothing until it is switched off. Then seven easy days, on top of the steps back after a longer break.
    const on = c.sick.find(o => o.to >= t), ended = c.sick.filter(o => o.to < t).map(o => o.to).sort().pop(); if (on) { F.hold = on.why; F.holdDays = diff(t, on.from); }
    if (ended && diff(t, ended) <= 7) F.hurt = ended; F.hurt14 = !!on || ended && diff(t, ended) <= 14; F.soft = on ? on.to : F.hurt || null;   // easy running only until 7 days after this date
    if (on) out.push(on.why === 'hurt' ? `You are marked as injured, so the plan waits. Switch it off when you can run without pain.${F.holdDays >= 7 ? ' It has been a week or more, so see a physio or doctor before you run again.' : ''}` : 'You are marked as ill, so the plan waits.');
    else if (F.hurt) out.push('You are back from an injury or illness. The first seven days stay easy.');
    const [lp, lr] = [null, ...real.filter(r => isLong(r))].slice(-2), dOf = r => r && !(r.temp > 24) ? r.drift ?? drift(r) : null, dr = lr && diff(t, lr.date) <= 14 ? dOf(lr) : null;
    // Shorten once at most. Repeated drift means the pace is too fast, not that the runs should keep shrinking.
    if (dr > 8 && !(lp && diff(lr.date, lp.date) <= 21 && dOf(lp) > 5)) { F.longX = 0.85; out.push(`Heart rate drifted ${dr}% on your last long run, so the next one is shorter.`); } else if (dr > 5) { F.longHold = Math.max(lr.km, lp ? lp.km : 0); out.push(`Heart rate drifted ${dr}% on your last long run, so the next one repeats the distance. Start it slower.`); }
    const e = real.filter(r => catOf(r) === 'easy' && r.hr).pop(), top = c.z.easy.hr?.[1];
    if (e && top && diff(t, e.date) <= 7 && (e.hr > top + 2 || e.rpe >= 5)) { F.slow = 1; out.push(`Your last easy run ${e.hr > top + 2 ? `averaged ${Math.round(e.hr)} bpm, ${Math.round(e.hr - top)} above your easy limit` : `felt like ${e.rpe} of 10`}. Start the next one slower, and walk if you need to.`); }
    F.noTest = skippedTests(state, real) >= 2; if (F.noTest) out.push('The test was planned twice and did not happen, so the plan stops asking. Hard days go by effort instead. You can put the test back on the Goal page.');
    // Running well past the plan, again and again. It never earns praise or a bigger week.
    const ran6 = plannedOn(state.settings).filter(([d]) => d < t && diff(t, d) <= 28).sort((a, b) => a[0] < b[0] ? 1 : -1).map(([d, v]) => [v[2], sum(real.filter(r => r.date === d).map(r => r.km))]).filter(x => x[0] > 0 && x[1] > 0).slice(0, 6);
    const far = ran6.filter(([p, k]) => k > p * 1.15 && k - p > 0.6).length; if (far >= 3) { F.over = far; out.push(`${far} of your last ${ran6.length} runs went well past the planned distance. Stop where the plan stops. More distance comes by itself, and your legs need time to catch up with your lungs.`); }
    const e3 = real.filter(r => catOf(r) === 'easy' && !isLong(r) && r.hr && diff(t, r.date) <= 21).slice(-3);
    const lk = real.filter(isKey).pop();   // at most every other hard day, so a wrong max heart rate cannot stop the plan
    if (top && c.f.hrErr < 12 && lk && diff(t, lk.date) <= 9 && e3.length === 3 && e3.filter(r => r.hr > top + 2).length >= 2) { F.grey = 1; out.push('Two of your last three easy runs were above your easy limit, so the next hard day turns easy. If they truly felt easy, check your max heart rate in Setup.'); }
    const over = real.filter(r => r.type !== 'race' && diff(t, r.date) <= 7 && c.credit.get(r) < r.km - 0.3).pop(); if (over) out.push('A run this week went far past the plan. The next long run builds from the distance you were ready for, not from that one.');
    F.gap = real.length ? diff(t, real[real.length - 1].date) : 0;
    if (F.gap >= 4 && F.gap < GAP_MAX && diff(t, c.start) >= 4 && c.race >= t) out.push(F.gap >= 15 ? `It has been ${F.gap} days since your last run. Distance restarts at half or less, and hard running waits ${CALM(F.gap) / 7} weeks.` : F.gap >= 8 ? `It has been ${F.gap} days since your last run. This week is shorter and easy.` : `It has been ${F.gap} days since your last run. The next one is easy, and nothing needs making up.`);
    const left = diff(c.race, t), l42 = Math.max(0, ...real.filter(r => diff(t, r.date) <= 42).map(r => r.km), diff(t, c.start) <= 28 ? c.l0 : 0);
    if (!c.virtual && !c.finish && left > 0 && left <= 21 && l42 < c.D.need) out.push('Your longest run in the last six weeks is well short of ' + c.D.mi + '. Plan on run-walk from the start, or choose a later race.');
    if (c.slow && Math.min(diff(t, c.start), c.s.distOn ? diff(t, c.s.distOn) : 99) < 14) out.push(SLOW);
    if (!c.virtual && c.finish && (diff(t, c.start) < 14 || left > 21 && left <= 42) && c.reach < c.D.half) out.push(c.D.id === 'half' ? 'A safe build gets your longest run to less than half the race distance by race day. Pick a later race, or enter a 5K or 10K this time.' : `A safe build gets your longest run to less than half the race distance by race day. Pick a later race${c.D.sharp ? '' : ', or a shorter one in Setup'}.`);
    const d28 = distribution(real, real.some(r => r.date === t) ? t : addDays(t, -1), 28); if (d28.total > 200 && (d28.thr + d28.spd) / d28.total > 0.22) { F.tooHard = 1; out.push('More than a fifth of your last 28 days was hard running, so the next hard day becomes easy.'); }
    if (c.sig.trend >= 5 && c.f.paceAge >= 42 && diff(c.race, t) > 42) { F.retest = 1; out.push(`You are ${c.sig.trend}% faster at the same heart rate than a month ago, so a test comes early to update your paces.`); }
    const tr = c.f.track, back = c.f.rusty; if (back?.gap >= 28 && back.on <= t && diff(t, back.on) >= 35 && diff(c.race, t) > 42 && !F.retest) { F.retest = 1; out.push('You have been back for five weeks, so a test comes early to show where you are.'); }
    if (c.f.rusty && -tr.pct === c.f.rusty.pct) out.push(`After ${c.f.rusty.gap} days without a run, your training paces are ${c.f.rusty.pct}% slower. They come back week by week, or as soon as a test shows you are there.`);
    else if (tr?.pct < 0) out.push(`${tr.short} of your last ${tr.of} paced sessions were too hard or cut short, so your training paces are ${-tr.pct}% slower until sessions go well again.`);
    else if (tr?.bySpeed) out.push(`Your easy runs are ${tr.eff}% faster at the same heart rate than around your last result, so your training paces are ${tr.pct}% quicker. The next test confirms it.`);
    weekLoad(state, c, F, real); return F;
  }

  // How big this week should be: smaller, the same, as planned or a little more. The steps follow Nuuttila 2022, where load went
  // down by 25%, kept, or up by 5%. That trial also read HRV and daily feel, which this plan leaves to the runner. Two warnings from the runs make the week lighter, one keeps it level, and only good signs all round add to it.
  // Heart rate at pace counts only as a second warning: alone, a rise is too unclear to act on (Buchheit 2014).
  function weekLoad(state, c, F, real) {
    const t = c.today, ws = weekStart(t, c.wend), w = Math.round(diff(c.wsR, ws) / 7), within = (d, n) => d <= t && diff(t, d) < n;
    if (w < 3 || F.down || F.hold || F.gap >= 4 || diff(t, c.start) < 14) return;   // the taper, pain and breaks have their own rules
    const easy = real.filter(r => catOf(r) === 'easy' && within(r.date, 7)), tired = new Set(easy.filter(r => r.rpe >= 5).map(x => x.date)).size;
    const signs = [tired >= 2 && 'several easy runs felt hard', c.sig.costly && 'the same pace costs more heartbeats', F.V.some(x => within(x.date, 7) && ['down', 'miss'].includes(x.v)) && 'a hard session fell short'].filter(Boolean);
    const wk = k => kmIn(real, addDays(ws, -7 * k), addDays(ws, 6 - 7 * k)), before = Math.max(wk(2), wk(3), wk(4)), rested = before > 0 && wk(1) < before * 0.8;
    const say = signs.join(' and '), Say = say.charAt(0).toUpperCase() + say.slice(1);
    // One lighter week at a time: after one, the week holds instead of shrinking again.
    if (signs.length >= 2 && !rested) { F.down = F.strain = 1; F.notes.push(`${Say}. This week steps back by a quarter with no more hard work, so the training can sink in.`); return; }
    const away = [...Array(28)].map((_, k) => isOff(c, addDays(t, -k)) ? k : 99), n = c.proven ? c.n : 3, ran = d => real.filter(r => within(r.date, d + 1) && r.date < t).length;
    const missed = Math.min(...away) >= 14 && ran(14) < Math.ceil(n * 2 * 0.6);
    const alone = signs.length === 1 && c.sig.costly; if (signs.length && !alone || missed || F.hurt14) { F.steady = `${F.hurt14 ? 'You were injured or ill in the last two weeks' : signs.length && !alone ? Say : 'Several runs were missed in the last two weeks'}, so this week holds its distance instead of growing.`; return; }
    const hurt = c.sick.some(o => within(o.to, 28)), rated = easy.filter(r => r.rpe).length >= 2;
    if (c.proven && !c.finish && !F.over && diff(t, c.start) >= 28 && !hurt && rated && c.sig.trend >= 0 && c.sig.trend != null && !signs.length && Math.min(...away) === 99 && ran(28) >= n * 4 * 0.85 && !F.notes.some(x => /drifted|above your easy limit|hard running/.test(x))) F.push = 1;
  }

  // Time off of 8 days or more, real or planned. BACK is the share of the old level to return to, week by week. CALM is the days without hard running.
  const BACK = off => off >= 28 ? [0.4, 0.5, 0.6, 0.7, 0.8, 0.9] : off >= 15 ? [0.5, 0.6, 0.7, 0.8, 0.9] : [0.7, 0.85], CALM = off => off >= 28 ? 28 : off >= 15 ? 14 : 7;
  function layoff(runs, ws, first) {
    const D = [...new Set(runs.map(r => r.date))].filter(d => d < first).sort(); let b = null; if (!D.length) return b;
    for (let k = 1; k < D.length; k++) if (diff(D[k], D[k - 1]) >= 8) b = { off: diff(D[k], D[k - 1]), on: D[k] };
    const g = diff(first, D[D.length - 1]); if (g >= 8 && g < GAP_MAX) b = { off: g, on: first }; if (!b) return b;
    // One more week at the old level before anything goes past it.
    const k = Math.floor((diff(ws, b.on) + 6) / 7), up = BACK(b.off); return k > up.length ? null : { ...b, k, f: up[k] ?? 1 };
  }
  // The first run after the last break of 15 days or more.
  const backOn = runs => { let on = null, p = null; for (const r of runs) { if (p && r.date > p && diff(r.date, p) >= 15) on = r.date; p = r.date; } return on; };
  // Fit a week's sessions onto the days that are free, as close to the usual layout as the rules allow.
  const placed = new Map();
  function place(lay, free) {
    const key = JSON.stringify([lay, free]); if (placed.has(key)) return placed.get(key);
    let S = Object.entries(lay).map(([i, k]) => ({ i: +i, k })); const tight = new Set();
    // The long run keeps its day. If that day is taken it may come up to two days early, never more, and otherwise it is skipped.
    const home = +(Object.keys(lay).find(i => lay[i] === 'L') || 7); if (!free.some(i => i >= home - 2 && i <= home)) S = S.map(x => x.k === 'L' ? { ...x, k: 'E' } : x);
    while (S.length > free.length) { const j = Math.max(...['E', 'R', 'S'].map(k => S.findIndex(x => x.k === k))); S.splice(j >= 0 ? j : S.findIndex(x => x.k === 'K') >= 0 ? S.findIndex(x => x.k === 'K') : 0, 1); }
    const solve = () => {
      let best = null; const at = Array(S.length).fill(0), used = new Set();
      const go = (n, cost) => {
        if (best && cost >= best.cost) return;
        if (n === S.length) {
          const days = [...used].sort((a, b) => a - b); let run = 0, most = 0; for (let d = 1; d <= 14; d++) { run = used.has((d - 1) % 7 + 1) ? run + 1 : 0; most = Math.max(most, Math.min(run, 7)); }
          const c = cost + (most >= 4 && days.length < 7 ? 6 : 0); if (!best || c < best.cost) best = { cost: c, at: [...at] }; return;
        }
        for (const d of free) {
          if (used.has(d)) continue; const k = S[n].k; if (k === 'L' && (free.includes(home) ? d !== home : d < home - 2 || d > home)) continue; let ok = true;
          for (let m = 0; m < n && ok; m++) { const h = 'KL'; if (h.includes(k) && h.includes(S[m].k)) { const g = Math.abs(d - at[m]); if (g < 2 || 7 - g < 2) ok = false; } }
          if (!ok) continue; used.add(d); at[n] = d; go(n + 1, cost + Math.abs(d - S[n].i) * (k === 'L' ? 3 : k === 'K' ? 1.5 : 1)); used.delete(d);
        }
      };
      go(0, 0); return best;
    };
    // Few free days: three sessions or fewer hold one hard one, so there is always an easy run.
    if (S.length <= 3) S.filter(x => x.k === 'K').slice(1).forEach(x => { x.k = 'E'; });
    S.sort((a, b) => 'LK'.includes(b.k) - 'LK'.includes(a.k) || a.i - b.i); let r = solve();
    while (!r) { const j = S.findIndex(x => x.k === 'K'); if (j < 0) { const l = S.findIndex(x => x.k === 'L'); if (l < 0) break; S[l] = { ...S[l], k: 'E' }; } else S[j] = { ...S[j], k: 'E', tight: 1 }; r = solve(); }
    const out = { lay: {}, tight }; if (r) S.forEach((x, n) => { out.lay[r.at[n]] = x.k; if (x.tight) tight.add(r.at[n]); }); if (placed.size > 4000) placed.clear(); placed.set(key, out); return out;
  }

  // Past race distance. For a runner with a goal time and a long runway, three long runs of 14 to 16 miles, eight, six and four weeks out.
  // In 556 half marathoners a longest run over 21 km went with a finish 3.9 minutes faster than 15 to 21 km (Fokkema 2020), an association.
  // Each one has to be earned: 13 miles already run without strain, four regular weeks, no injury for 28 days, and time for it.
  const FAR = { 8: 22.6, 6: 24.2, 4: 25.75 }, FULL = 20.5, farOn = c => c.D.id === 'half' && c.strong && c.proven && !c.finish && c.n >= 4 && c.s.far !== 'off' && km(LONG_MAX, c.vE) >= 22.5;
  function farRun(c, runs, ws, w, lay) {
    if (!FAR[w] || !farOn(c) || lay) return 0; const end = addDays(ws, 6), near = (d, n) => d <= end && diff(end, d) < n;
    const last = runs.filter(r => r.date < ws && isLong(r) && (c.credit.get(r) ?? r.km) >= FULL && diff(ws, r.date) <= 42).sort(byDate).pop(); if (!last) return 0;
    if (!last.sim && (last.rpe >= (last.type === 'longhm' ? 8 : 6) || !(last.temp > 24) && (last.drift ?? drift(last)) > 5)) return 0;
    if (c.sick.some(o => near(o.to, 28 + 7))) return 0;
    if ([1, 2, 3, 4].some(k => runs.filter(r => r.date >= addDays(ws, -7 * k) && r.date <= addDays(ws, 6 - 7 * k)).length < 3)) return 0;
    return Math.min(FAR[w], km(LONG_MAX, c.vE));
  }

  // Where the long run should be in week i, for the distances other than the half. Marathon: 22 km by twelve weeks out, then every other week
  // further, to at most 32 km four weeks out.
  function lineOf(c, i, tl) {
    const D = c.D, w = c.w0 - i, l0 = c.l0; if (D.id !== 'full') return l0 + (Math.max(D.long, Math.min(l0, D.hold)) - l0) * (c.strong ? early(tl) : tl);
    const alt = altAt(c.vE), a = Math.max(alt, Math.min(l0, D.long)); return w >= 12 ? l0 + (a - l0) * clamp(i / Math.max(1, c.w0 - 12), 0, 1) : Math.max(a, l0) + (D.long - Math.max(a, Math.min(l0, D.long))) * clamp((12 - w) / 8, 0, 1);
  }

  // Volume for one week, given what has happened (or is simulated) before it.
  function weekTargets(c, runs, ws, F, cur, first) {
    const w = Math.round(diff(c.wsR, ws) / 7), phase = phaseOf(w), i = Math.round(diff(ws, c.ws0) / 7);
    const t = c.w0 > 4 ? clamp(i / (c.w0 - 4), 0, 1) : 1, tl = c.w0 > 3 ? clamp(i / (c.w0 - 3), 0, 1) : 1;
    const hist = [21, 14, 7].map(d => kmIn(runs, addDays(ws, -d), addDays(ws, 6 - d))), known = i < 3 ? [c.base] : [], prev = Math.max(0, ...hist, ...known);
    let T = c.base + (c.peak - c.base) * (c.strong ? early(t) : t), longLine = c.D.id !== 'half' ? lineOf(c, i, tl) : c.strong ? c.l0 + (21.5 - c.l0) * (farOn(c) && c.w0 >= 24 ? early(clamp(i / (c.w0 - 12), 0, 1)) : early(tl)) : c.l0 + (21 - c.l0) * tl;
    const lay = layoff(runs, ws, first || ws), week = k => [addDays(ws, -7 * k), addDays(ws, 6 - 7 * k)];
    let lim = Math.max(prev * 1.1, prev + 2);
    const l30 = runs.filter(r => diff(addDays(ws, 6), r.date) <= 30 && r.date < ws).map(r => [c.credit.get(r) ?? r.km, r.date]); if (c.typed > 0 && diff(addDays(ws, 6), c.start) <= 30) l30.push([c.typed, '']);
    let longest = l30.length ? Math.max(...l30.map(x => x[0])) : Math.min(c.l0, i < 5 ? 10 : 5), cap = longest * 1.1;
    // A long run from before a break counts for less, however recent it is.
    if (lay) { const far = f => Math.max(0, ...l30.filter(f).map(x => x[0])), old = far(x => x[1] < lay.on) * lay.f, now = far(x => x[1] >= lay.on); longest = l30.length ? Math.max(old, now) : Math.min(longest, 4); cap = l30.length ? Math.max(old, now * 1.1) : longest; }
    if (lay) { const old = runs.filter(r => r.date < lay.on), since = runs.filter(r => r.date >= lay.on), was = Math.max(0, ...known, ...[5, 4, 3, 2, 1].map(k => kmIn(old, ...week(k)))), now = Math.max(0, ...[3, 2, 1].map(k => kmIn(since, ...week(k)))); lim = Math.max(was * lay.f, now * 1.1, now + 2); }
    T = Math.min(T, lim);
    // Above the planned line only while the runner is absorbing the work, 5% at a time, and never past 10% over the planned peak.
    if (cur && !lay && w >= 3) { if (F.steady) T = Math.min(T, prev); else if (F.push) { const up = Math.min(prev * 1.05, c.peak * 1.1, lim); if (up > T) { T = up; F.pushed = 1; } } }
    const top = Math.max(c.base, ...[35, 28, 21, 14, 7].map(d => kmIn(runs, addDays(ws, -d), addDays(ws, 6 - d))), 0);
    const down = w >= 5 && w % 4 === 1 && i >= 2 && longest >= 4 && !(lay && lay.k <= 2) || cur && F.down;   // runs under 4 km and the first weeks back are light already
    if (w === 2) T = Math.min(top * 0.9, Math.max(top * 0.7, hist[2] * 0.95)); if (w === 1) T = top * 0.65; if (w <= 0) T = top * 0.4; if (down) T = Math.min(T, prev) * 0.75; if (lay) T = Math.min(T, lim);
    const full = c.D.id === 'full'; let long = Math.min(longLine, cap, km(c.D.id === 'half' ? w === 4 ? LONG_MAX : 150 : full && (w > 12 || w < 4) ? 150 : c.D.max, c.vE));
    // Race distance is reached by 12 weeks out, then the runs past it. The long runs between them come down, so no two big ones are a week apart.
    const farther = down || full ? 0 : farRun(c, runs, ws, w, lay), hard = !full && w < 8 && w > 2 && runs.some(r => r.km > 21.6 && r.type !== 'race' && r.date < ws && diff(ws, r.date) <= 7); if (farther) long = Math.max(long, Math.min(farther, cap)); else if (hard) long = Math.min(long, 18);
    // Marathon: a big long run only every other week, and three lighter weeks before the race. In 158,117 recreational marathoners a steady
    // three week taper went with finishing 2.6% faster than a minimal one (Smyth and Lawlor 2021), an association.
    if (full) { if (w > 3 && w % 2 && !down && longest >= altAt(c.vE) * 0.98) long = Math.min(long, longest * 0.7); if (w === 3) { long = Math.min(long, Math.max(longest * 0.7, 10)); T = Math.min(T, top * 0.85); } if (w === 2) { long = Math.min(long, Math.max(longest * 0.8, 10)); T = Math.min(T, top * 0.75); } if (w === 1) { long = Math.min(long, 26); T = Math.min(T, top * 0.55); } }
    if (down || w === 2) long *= 0.75; if (w === 1) long = Math.min(c.lead < 6 ? 8 : 13, long * 0.62); if (w === 0) long = 0;
    if (cur) { if (F.longX) long *= F.longX; if (F.longHold) long = Math.min(long, Math.max(F.longHold, 5)); if (F.steady) long = Math.min(long, longest); }
    return { w, phase, i, T: Math.max(T, 8), long: Math.max(long, w === 0 ? 0 : Math.min(down ? 3 : 4, cap)), longest, cap, lay, far: !full && long > 21.6, clip: runs.some(r => r.date < ws && diff(addDays(ws, 6), r.date) <= 30 && c.credit.get(r) < r.km - 0.3), back: !!lay && !l30.length, down: !!down };
  }

  const CORE = { before: 'Before you run, do 15 minutes of hip and core work: bridges, side planks and step-ups. Twice a week is enough.', after: 'Do 15 minutes of hip and core work after this run, not before it: bridges, side planks and step-ups.', rest: 'A good day for 15 minutes of hip and core work: bridges, side planks and step-ups.' };

  // Lay one week out day by day. Real runs fill their slots; what is left is placed around them.
  function buildWeek(c, state, runs, ws, F) {
    const cur = ws <= c.today && diff(c.today, ws) < 7, picks = freeDays(c.s), canRun = d => d >= c.start && !isOff(c, d) && (!picks || picks.includes(at(d).getDay()));
    const first = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(ws, i)).find(d => d >= c.today && canRun(d)), tg = weekTargets(c, runs, ws, F, cur, first), { w, phase, down } = tg, end = addDays(ws, 6);
    // New runners start with three runs a week, four from week 5 and five from week 13.
    const n = c.proven ? c.n : Math.min(c.n, tg.i < 4 ? 3 : tg.i < 12 ? 4 : 5);
    c.rw = !c.proven && tg.longest < RW_KM - 0.05 ? rwFor(tg.longest) : tg.lay?.off >= 28 && tg.lay.k < 2 ? [4, 1] : null;
    // Then the walk breaks go: 20 minutes without one in the first week, 25 in the second with strides, 30 in the third.
    const six = c.proven ? null : runs.find(r => r.date >= c.start && (c.credit.get(r) ?? r.km) >= RW_KM - 0.05)?.date, step = six && !c.rw ? Math.floor((diff(ws, six) + 6) / 7) - 1 : null;
    // Nothing hard for someone new before eight weeks, 16 runs, three weeks without walk breaks and a 30 minute run. One 5K on file still means three easy weeks.
    const fresh = date => c.wait > 0 && (diff(date, c.start) < c.wait || runs.filter(r => r.date >= c.start && r.date < date).length < (c.proven ? 8 : 16) || tg.longest < 5
      || !c.proven && (!!c.rw || !six || diff(date, six) < 21 || !runs.some(r => r.date > six && r.date < date && !isLong(r) && r.min >= 29.5)));
    const days = [...Array(7)].map((_, i) => ({ date: addDays(ws, i), i: i + 1 })), raceI = w === 0 ? diff(c.race, ws) + 1 : 0;
    const out = { start: ws, ...tg, days: [], plan: tg.T, test: false };
    if (w < 0) { for (const d of days) out.days.push({ date: d.date, why: ['Race season is over. Set a new race date to start the next plan.'], ...build(c, diff(d.date, c.race) >= 14 && [2, 4, 7].includes(d.i) && canRun(d.date) ? 'easy' : 'rest', { min: 30 }) }); out.plan = 0; return out; }
    const hist28 = [0, 1, 2, 3].every(k => runs.filter(r => r.date < addDays(ws, -7 * k) && r.date >= addDays(ws, -7 * k - 7)).length >= 3);
    // A runner on low weekly distance with a long runway spends the first 12 weeks on one hard day a week.
    const settled = tg.i >= 12 || c.base >= 25 || c.w0 < 30, gate = n >= 4 && settled && hist28 && tg.longest >= 12 && !tg.lay && !(cur && F.hurt14), fin = c.D.fin && !c.finish && !down && w >= 2 && (c.D.id === 'full' ? w % 4 === 3 && ['Specific', 'Build'].includes(phase) && tg.longest >= 14 : phase === 'Specific' && w % 2 === 1 || phase === 'Build' && w % (n === 3 ? 4 : 2) === (n === 3 ? 2 : 0) && tg.longest >= 14), tests = testsOf(c.D);
    let nk = down || phase === 'Base' || phase === 'Taper' ? 1 : gate && c.w0 >= 12 && !fin ? 2 : 1;
    // One hard session a week on three runs, so a half marathon finish takes the place of the midweek one. New runners never get two midweek.
    // A test is hard enough to stand alone.
    if (c.finish && w >= 2 || !c.proven || tests[w]) nk = 1; if (n === 3) nk = fin ? 0 : 1;
    // One new thing at a time: the week a run is added, the long run stays where it is. The first long run after a month off is close to the other runs.
    const added = !c.proven && (tg.i === 4 && c.n > 3 || tg.i === 12 && c.n > 4); if (added) tg.long = Math.min(tg.long, tg.longest);
    if (tg.back) tg.long = Math.min(tg.long, Math.max(2, km(33, c.vE * rwPace([4, 1]))));
    // Slot layout by runs per week. K key, E easy, S easy with strides, R recovery, L long.
    let lay = n === 3 ? { 3: nk ? 'K' : 'E', 5: 'S', 7: 'L' } : n === 4 ? nk === 2 ? { 2: 'K', 3: 'R', 5: 'K', 7: 'L' } : { 2: 'S', 4: 'K', 6: 'E', 7: 'L' } : nk === 2 ? { 2: 'K', 3: 'R', 5: 'K', 6: 'E', 7: 'L' } : { 2: 'K', 3: 'R', 5: 'S', 6: 'E', 7: 'L' };
    if (c.late) { const sh = {}; for (const k in lay) { const i = Math.max(1, k - c.late); if (!sh[i]) sh[i] = lay[k]; } lay = sh; }
    if (raceI) { lay = { [raceI]: 'X' }; const a = n === 3 ? [[5, 'P'], [2, 'S']] : [[5, 'P'], [3, 'E'], [2, 'S']]; for (const [k, v] of a) if (raceI - k >= 1 && !(v === 'P' && raceI - k < 2)) lay[raceI - k] = v; }
    let tight = new Set(); const free = [1, 2, 3, 4, 5, 6, 7].filter(i => canRun(days[i - 1].date));
    if (raceI) { for (const k in lay) if (lay[k] !== 'X' && !free.includes(+k)) delete lay[k]; }
    else if (picks || c.offs.length && days.some(d => isOff(c, d.date))) {
      // Days before the start or already gone keep their place, so the days ahead do not fill up with what was missed.
      const avail = [1, 2, 3, 4, 5, 6, 7].filter(i => !isOff(c, days[i - 1].date) && (!picks || picks.includes(at(days[i - 1].date).getDay()))); ({ lay, tight } = place(lay, avail)); lay = { ...lay };
    }
    const whole = lay; if (!raceI) { lay = { ...lay }; for (const k in lay) if (days[k - 1].date < c.start) delete lay[k]; }
    if (cur && F.down) for (const k in lay) if (lay[k] === 'K' && days[k - 1].date >= c.today) lay[k] = 'E';
    for (const mv of [].concat(c.s.move || [])) if (mv.from >= ws && mv.to <= end) { const a = diff(mv.from, ws) + 1, b = diff(mv.to, ws) + 1; if (lay[a] && !lay[b] && !isOff(c, mv.to)) { lay[b] = lay[a]; delete lay[a]; } }
    // A missed long run, moved by the runner to one of the next three days. In the week it was missed it takes its own place, and in the next one that of an easy run, so no week gains a day.
    const mk = c.s.makeup, ran = d => runs.some(r => !r.sim && r.date === d), mkOk = cur && mk && mk.to >= ws && mk.to <= end && diff(mk.to, mk.from) > 0 && diff(mk.to, mk.from) <= 3 && w >= 2 && !runs.some(r => r.date > mk.from && r.date < mk.to && isLong(r)) && (mk.to < c.today ? ran(mk.to) : mk.to === c.today && ran(mk.to) || canRun(mk.to) && !F.hurt && !F.hold && !F.down && !F.soft), mkI = mkOk ? diff(mk.to, ws) + 1 : 0;
    if (mkI && !['K', 'L', 'X', 'P'].includes(lay[mkI])) { const soft = i => 'ESR'.includes(lay[i] || '-'), own = diff(mk.from, ws) + 1, e = own > 0 && lay[own] === 'L' ? own : lay[mkI] ? mkI : [1, 2, 3, 4, 5, 6, 7].find(i => i > mkI && soft(i)) || [7, 6, 5, 4, 3, 2, 1].find(i => i < mkI && soft(i) && !ran(days[i - 1].date)); if (e) { delete lay[e]; lay[mkI] = 'M'; } }
    const mkKm = Math.min(mk?.km || 0, tg.cap, Math.max(tg.long, tg.longest));
    const keyN = Math.max(1, Object.values(lay).filter(k => k === 'K').length);
    let slots = Object.entries(lay).map(([i, k]) => ({ i: +i, k, date: days[i - 1].date })).sort((a, b) => a.i - b.i);
    const done = runs.filter(r => r.date >= ws && r.date <= end && !r.sim).sort(byDate), kindOf = r => r.type === 'race' && raceI ? 'X' : isLong(r) || !isKey(r) && r.km >= Math.max(8, tg.long * 0.85) ? 'L' : isKey(r) ? 'K' : 'E';
    const fits = (k, s) => k === 'K' ? s.k === 'K' || s.k === 'P' : k === 'E' ? 'ESR'.includes(s.k) : s.k === k || k === 'L' && s.k === 'M';
    if (cur || end < c.today) {
      for (const r of done) { const k = kindOf(r), same = slots.find(x => !x.got && x.date === r.date && k === 'E' && 'KP'.includes(x.k)), s = same || slots.filter(x => !x.got && fits(k, x)).sort((a, b) => Math.abs(diff(a.date, r.date)) - Math.abs(diff(b.date, r.date)))[0]; if (s) { s.got = r; } }
      const keyLate = slots.filter(s => s.k === 'K' && !s.got && s.date < c.today);
      // A missed hard day may take a later easy slot, but never adds a day.
      if (keyLate.length && slots.filter(s => s.k === 'K' && (s.got || s.date >= c.today)).length < 1) { const e = slots.find(s => s.date >= c.today && 'ESR'.includes(s.k) && !s.got && okKey(s.date)); if (e) e.k = 'K'; }
      slots = slots.filter(s => !s.got && s.date >= c.today && !done.some(r => r.date === s.date));
    }
    function okKey(date) { const L = slots.find(s => s.k === 'L' && !s.got); return !runs.some(r => (isKey(r) || isLong(r)) && r.date < date && diff(date, r.date) < 2) && !(L && diff(L.date, date) < 2 && L.date > date); }
    const got = kmIn(runs.filter(r => !r.sim), ws, end), over = cur && got > tg.T, room = Object.values(lay).reduce((a, k) => a + ({ R: 30, K: 50 }[k] || 60), 0) - 60, weekMin = Math.max(90, Math.min(mins(tg.T, c.vE), mins(tg.long, c.vE) + room)), swap = c.s.swap, L = { ...levels(runs, c.hrT, ws > c.today ? ws : c.today) };
    const longSlot = slots.find(s => s.k === 'L'), keySlots = slots.filter(s => s.k === 'K'), easySlots = slots.filter(s => 'ESR'.includes(s.k));
    const prevKeys = runs.filter(r => isKey(r) && S[r.type].kind === 'key' && !isTest(r) && r.type !== 'sharp' && phaseOf(Math.round(diff(c.wsR, weekStart(r.date, c.wend)) / 7)) === phase).length;
    // Hard minutes stay near a fifth of the week, with the half marathon finish of the long run counted in.
    let endLv = Math.min(L.longhm || (n === 3 ? 2 : 1), 6); while (endLv > 1 && keySlots.length && endOf(c, endLv) > weekMin * 0.13) endLv--;
    const endMin = fin && longSlot && !tg.lay ? Math.min(endOf(c, endLv), Math.round(Math.min(c.D.max, mins(tg.long, c.vE)) * 0.25)) : 0;
    // And they rise by no more than about 15 minutes over the hardest of the last four weeks, tests aside.
    const recent = Math.max(...[1, 2, 3, 4].map(k => { const d = distribution(runs, addDays(ws, 6 - 7 * k), 7); return d.thr + d.spd; }));
    let kDone = 0, tested = false, easyLeft = null; const made = [];
    const limit = sid => Math.min(weekMin * (S[sid].cat === 'spd' ? 0.1 : fin ? Math.min(0.1125, 0.2 - endMin / weekMin) : keyN > 1 ? (sid === 'hm' ? 0.11 : 0.1) : 0.18), (recent + 15 - endMin) / keyN);
    const budget = sid => { let lv = L[sid] || 1; const lim = limit(sid); while (lv > 1) { const x = S[sid].levels[lv - 1]; if (x[0] * x[1] <= lim) break; lv--; } return lv; };
    // The 10% single-run limit covers hard sessions too: step down, and if even step 1 is too long, run easy.
    const keyFor = s => { let [sid, lv, y] = pickKey(s); while (build(c, sid, { level: lv }).km > tg.cap + 0.05 && lv > 1) lv--; return build(c, sid, { level: lv }).km > tg.cap + 0.05 ? ['easy', 1, 'Your recent runs are short, so this stays easy until your distance is back.'] : [sid, lv, y]; };
    const pickKey = (s) => {
      const lastTest = runs.filter(isTest).map(r => r.date).sort().pop(), age = Math.min(c.f.paceDate ? diff(s.date, c.f.paceDate) : 999, lastTest ? diff(s.date, lastTest) : 999), t = tests[w];
      // For a new runner, or after two weeks off or more, two controlled sessions come before any test.
      const from = backOn(runs) || (c.wait ? c.start : null), used = !from || runs.filter(r => r.date >= from && isKey(r) && !isTest(r)).length + kDone >= 2;
      const first = !runs.some(r => r.type === 'test');
      if (phase !== 'Taper' && used && !F.noTest) {
        if (!tested && !c.f.lt2v && !runs.some(r => r.type === 'test' && r.sim) && runs.filter(r => r.date < s.date).length >= 3) return ['test', 1, 'There is no pace to work from yet. This test sets every target.'];
        if (!tested && !kDone && (t && age >= 21 || cur && F.retest)) return t === 'tuneup' && !c.finish && mins(10, c.z.race10.v ? mean(c.z.race10.v) : c.vE * SPD_GUESS.race10) <= 70 ? ['tuneup', 1, 'Five to six weeks out is the right time to find your real race pace.'] : ['test', first ? 1 : 2, 'It has been long enough since your last test to check whether your paces still fit.'];
      }
      const quick = c.D.sharp, goalMenu = quick ? c.proven && SHORT_MENU[c.D.id][phase] : c.strong && c.proven && GOAL_MENU[phase]; let menu = goalMenu || PHASE[phase].menu; if (c.finish || c.w0 < (quick ? 8 : 12)) menu = menu.map(x => x === 'vo2' ? 'sub' : x); if (c.finish || quick) menu = menu.map(x => x === 'hm' ? 'sub' : x);
      let sid = menu[(prevKeys + kDone) % menu.length]; if (!c.f.lt2v && S[sid].cat === 'spd' && sid !== 'hills') sid = 'hills'; const least = S[sid].levels[0]; if (!used || least[0] * least[1] > Math.max(16, limit(sid)) + 3) sid = 'sub'; if (phase === 'Taper') return sid === 'sub' ? ['sub', 1, 'Short and controlled. Fitness is already there.'] : quick ? ['threshold', 1, 'Short and strong, not fast. Fitness is already there.'] : ['hm', 1, 'Short and at race pace. Fitness is already there.'];
      let lv = budget(sid);
      const why = S[sid].cat === 'spd' && !quick && menu === GOAL_MENU[phase] ? 'Faster reps take the place of a steadier hard session here, so the week has no extra hard day.' : S[sid].cat === 'spd' ? 'You get one speed or hill session for every two steadier hard ones.' : 'Most of your hard running is comfortably hard, not all out. You can do more of it and still recover.';
      return [sid, down ? Math.max(1, lv - 1) : lv, why];
    };
    // Long run first, so the easy days can share what is left.
    if (over) tg.long = Math.min(tg.long, tg.longest * 0.75);
    let longPlan = null; if (longSlot) { const hm = fin && !(cur && (F.hurt || F.miss || F.down)) && !tg.lay && !fresh(longSlot.date); longPlan = build(c, hm ? 'longhm' : 'long', { km: tg.long, level: endLv, walk: c.finish || !c.proven && tg.longest < 10 }); }
    const plannedKeys = new Map(); for (const s of keySlots) { const k = keyFor(s); plannedKeys.set(s, k); if (isTestSid(k[0])) tested = true; else if (k[0] !== 'easy') kDone++; }
    function isTestSid(x) { return x === 'test' || x === 'tuneup'; }
    // A test stands alone, so the long run of that week is easy the whole way.
    if (tested && longPlan?.sid === 'longhm') longPlan = build(c, 'long', { km: tg.long, walk: c.finish || !c.proven && tg.longest < 10 });
    const mkPlan = slots.some(s => s.k === 'M') ? build(c, 'long', { km: mkKm, walk: c.finish || !c.proven && tg.longest < 10 }) : null;
    const keyKm = (mkPlan?.km || 0) + sum([...plannedKeys.values()].map(([sid, lv]) => build(c, sid, { level: lv }).km));
    const share = easySlots.length ? (tg.T - got - (longPlan?.km || 0) - keyKm) / (easySlots.length - 0.3 * easySlots.filter(s => s.k === 'R').length) : 0;
    // No easy run is longer than the longest recent run, which matters while runs are short. With walk breaks they grow along with the long run.
    const most = Math.max(20, Math.min(clamp(mins(tg.longest * 0.7, c.vE), 30, 60), mins(tg.longest, c.vE * (c.rw ? rwPace(c.rw) : 1)))), ramp = c.rw ? c.proven || tg.back ? 30 : down || tg.lay ? 20 : clamp(0.6 * mins(tg.longest, c.vE * rwPace(c.rw)), 20, n === 5 ? 25 : 30) : [20, 25][step] || added && 25;
    easyLeft = ramp ? Math.min(ramp, most) : clamp(mins(share, c.vE), Math.min(most, step === 2 && !down ? 30 : w === 1 ? 20 : 25), most);
    // Two hard sessions need an easy run in the same week.
    const soft = r => !isKey(r) && !isLong(r), crowded = s => keySlots.length > 1 && s === keySlots[keySlots.length - 1] && !easySlots.some(x => x.i > s.i) && !made.some(soft) && !done.some(soft);
    let missUsed = false; const tough = r => isKey(r) || isLong(r) || !r.sim && (r.rpe >= 7 || r.rpe >= 6 && c.f.lt2hr && r.hr > c.f.lt2hr * 0.95 || r.km >= Math.max(8, tg.longest * 0.85));
    for (const d of days) {
      const mine = done.filter(r => r.date === d.date); const isToday = d.date === c.today;
      if (mine.length) { out.days.push({ date: d.date, done: mine, why: [], ...build(c, 'rest') }); continue; }
      const s = slots.find(x => x.i === d.i); let x = null, why = [];
      const hardAgo = Math.min(...[...runs, ...made].filter(r => tough(r) && r.date < d.date).map(r => diff(d.date, r.date)), 99);
      const streak = [1, 2, 3, 4].findIndex(k => ![...runs, ...made].some(r => r.date === addDays(d.date, -k)));
      if (d.date < c.today) { out.days.push({ date: d.date, past: 1, why: [], ...build(c, 'rest') }); continue; }
      if (isToday && F.hold) { x = { ...build(c, 'rest'), off: 1 }; why.push(F.hold === 'hurt' ? 'You are marked as injured, so nothing is planned. None of it counts against you.' : 'You are marked as ill, so nothing is planned. None of it counts against you.'); }
      else if (isToday && swap?.date === d.date && (swap.type === 'rest' || s)) { why.push('You chose something lighter today. The rest of the week adjusts around it.'); x = build(c, swap.type, { min: swap.min || (swap.type === 'recovery' ? 25 : easyLeft) }); }
      else if (!s) { x = build(c, 'rest'); if (isOff(c, d.date)) x.off = 1; why.push(d.date < c.start ? 'Your plan has not started yet.' : x.off ? 'Time off. Nothing to make up afterwards.' : raceI && d.i === raceI - 1 ? 'Race is tomorrow. Stay off your legs.' : hardAgo <= 1 ? 'Your legs are still recovering from yesterday.' : n < c.n && !c.proven ? `You chose ${c.n} runs a week. It is ${n} for now, so new legs get more rest. The next one joins in week ${n === 3 ? 5 : 13}.` : n === 3 ? 'With three runs a week, every run gets a day off after it.' : 'Rest is part of the plan. Fitness builds between runs.'); }
      else if (s.k === 'X') { const far = Math.max(0, ...runs.filter(r => diff(d.date, r.date) <= 42 && r.date < d.date).map(r => r.km)); x = build(c, 'race', { walk: far < c.D.need });
        if (c.finish || far < c.D.need) why.push('Your longest recent run is well short of ' + c.D.mi + '. Run easy, take walk breaks from the start, and finish, or move to a later race.'); else why.push(c.D.id === 'half' ? 'Race day. The first three miles should feel too slow.' : `Race day. The first ${c.D.settle[0]} should feel too slow.`); }
      else if ((streak < 0 ? 4 : streak) >= (n === 5 ? 4 : 3) && s.k !== 'L') { x = build(c, 'rest'); why.push(`You have run ${n === 5 ? 'four' : 'three'} days in a row, so today is off.`); }
      else {
        const simGap = cur || !runs.length ? 0 : diff(d.date, runs.filter(r => r.date < d.date).map(r => r.date).sort().pop() || d.date);
        const comeback = simGap >= 8 && !made.length || cur && F.gap >= 4 && diff(c.today, c.start) >= 4 && !made.length && !done.length;
        if (s.k === 'M') { const no = hardAgo < 2 || comeback || F.soft && diff(d.date, F.soft) <= 7; x = no ? build(c, 'easy', { min: Math.min(30, most) }) : mkPlan; x = { ...x, makeup: no ? undefined : 1 }; why.push(no ? 'Too close to a hard day or a break for a long run, so this one is easy.' : 'Your missed long run, moved here. The week holds no more runs than planned.'); }
        else if (s.k === 'L') {
          const easyL = F.soft && diff(d.date, F.soft) <= 7 ? 'These are your first seven days back, so this long run becomes a short easy run.' : hardAgo < 2 ? 'Yesterday was hard or long, so the long run is skipped this week.' : comeback ? 'The first run after a break is easy.' : '';
          if (easyL) { x = build(c, 'easy', { min: Math.min(30, most) }); why.push(easyL); x.converted = 1; }
          else {
            x = longPlan;
            why.push(w === 1 ? 'Shorter on purpose. The work is done and the race is a week away.' : c.D.id === 'full' && w === 3 ? 'Shorter on purpose. The longest runs are behind you, and three lighter weeks get you to the start rested.' : c.D.id === 'full' && w % 2 && !down && tg.longest >= altAt(c.vE) * 0.98 ? 'A shorter one on purpose. The big long runs come every other week, so your legs can absorb them.' : down ? cur && F.down ? F.strain ? 'Shorter this week because your last runs cost more than they should.' : 'Shorter this week because two hard sessions fell short.' : 'Every fourth week steps back by a quarter so the training can sink in.' : tg.lay ? 'Shorter than before your break on purpose. It builds back over the next weeks.' : tg.clip ? 'One run went far past the plan, so this builds from the distance you were ready for.' : tg.far && tg.long > 21.6 ? 'Past race distance on purpose. You have handled 13 miles well, and runners who go beyond it tend to finish faster. Keep it easy, and stop early if anything hurts.' : tg.long >= tg.cap - 0.05 ? 'This is 10% past your longest run in the last 30 days, which is the limit.' : tg.long > tg.longest ? 'A small step past your longest recent run, inside the 10% limit.' : `Steady distance that keeps you on the road to ${c.D.id === 'half' ? '13.1' : c.D.mi}.`);
            if (x.sid === 'longhm') why.push('Only the finish is at race effort. It counts as one of your hard days.'); if (x.min >= 90) why.push('Over 90 minutes, so practice taking in 30 to 60 g of carbohydrate an hour.');
            if (over) why.push('You have already run more than this week planned, so the long run is shorter.');
            if (cur && F.longX) why.push('Shortened because your heart rate drifted on the last one.'); else if (cur && F.longHold) why.push('Same distance as last time because your heart rate drifted.');
          }
        } else if (s.k === 'K' || s.k === 'P') {
          const block = fresh(d.date) ? 'The first weeks stay easy, so your legs get used to running before anything hard.' : F.soft && diff(d.date, F.soft) <= 7 ? 'These are your first seven days back, so hard running waits.' : tg.lay && diff(d.date, tg.lay.on) < CALM(tg.lay.off) ? `The first ${tg.lay.off >= 28 ? 'four weeks' : tg.lay.off >= 15 ? 'two weeks' : 'week'} back after a break stay${tg.lay.off >= 15 ? '' : 's'} easy.` : cur && F.miss && !missUsed && diff(d.date, F.miss) <= 9 ? 'The last hard session stopped early, so this one turns easy.' : cur && F.grey && !made.some(r => r.converted) ? 'Your easy runs have been too hard, so this one turns easy.' : cur && F.tooHard && !made.some(r => r.converted) ? 'You have done plenty of hard running lately, so this one turns easy.' : comeback ? 'The first run after a break is easy.' : hardAgo < 2 ? 'Yesterday was hard, so this turns easy.' : crowded(s) ? 'The easy day before this became a rest day, so this one turns easy.' : '';
          if (block) { x = build(c, 'easy', { min: Math.min(easyLeft, 45) }); why.push(block); if (F.miss) missUsed = true; x.converted = 1; }
          else if (s.k === 'P' && build(c, 'sharp').km > tg.cap) { x = build(c, 'strides', { min: 25, level: 1 }); why.push('Your recent runs are short, so race week stays easy.'); }
          else if (s.k === 'P') { x = build(c, 'sharp'); why.push('Five days out, a short reminder of effort keeps your legs awake.'); }
          else { const [sid, lv, y] = plannedKeys.get(s) || keyFor(s); x = build(c, sid, { level: lv, min: Math.min(easyLeft, 40) }); why.push(y); if (lv > 1 && lv === (L[sid] || 1) && S[sid].levels && !down) why.push(`Step ${lv} of ${S[sid].levels.length} for this session.`); }
        } else {
          const lv = Math.min(L.strides || 1, 4), slowly = cur && F.slow && !made.length;
          if (comeback) { x = build(c, 'easy', { min: Math.min(30, most) }); why.push('The first run after a break is easy and short.'); }
          else if (s.k === 'R' || hardAgo <= 1 && n > 3) { x = build(c, 'recovery', { min: Math.min(easyLeft, 30) }); why.push(hardAgo <= 1 ? 'Short and very easy after yesterday\'s work.' : 'Short and very easy between harder days.'); }
          else if (s.k === 'S' && (c.proven ? !c.rw : step >= 1) && !(cur && (F.hurt || F.down))) { x = build(c, 'strides', { min: raceI ? Math.min(25, most) : easyLeft, level: raceI ? 1 : lv }); why.push(raceI ? 'Two days out. Just loosen up.' : 'Easy running, with a little leg speed at the end that costs almost nothing.'); }
          else { x = build(c, 'easy', { min: raceI ? Math.min(25, most) : easyLeft }); why.push(tight.has(d.i) ? 'Your days are too close together for a hard session, so this one is easy.' : longSlot && longSlot.i === d.i + 1 ? 'Tomorrow is your long run, so today stays easy.' : 'Easy volume is the bulk of the plan because you can repeat it.'); }
          if (slowly) why.push('Your last easy run was too hard. Start this one slower than feels natural.');
        }
      }
      if (c.rw && ['easy', 'long'].includes(x.sid) && /^(Long run|Run)-walk$/i.test(x.title)) { const q = ideaFor(d.date, x.sid === 'long'); x = { ...x, title: `${x.title}: ${q[0]}`, goal: q[1] }; }
      out.days.push({ date: d.date, why, ...x }); if (x.type !== 'rest') made.push({ date: d.date, type: x.type, km: x.km, min: x.min, level: x.level, sim: 1, down: down || undefined, converted: x.converted });
      if (['test', 'tuneup'].includes(x.type)) out.test = x.type;
    }
    // Hip and core work, twice a week for the first twelve weeks, and all the way for new runners. Easy days first, never the day before a hard or long run.
    if (!raceI && w >= 2 && (tg.i < 12 || !c.proven)) {
      const next = i => i === 7 ? whole[1] && 'K' : whole[i + 1], rank = i => 'KL'.includes(next(i) || '-') || lay[i] === 'L' ? 9 : 'ESR'.includes(lay[i] || '-') ? 0 : lay[i] ? 2 : 1, by = f => [1, 2, 3, 4, 5, 6, 7].filter(i => rank(i) < 9 && f(i)).sort((a, b) => rank(a) - rank(b) || a - b)[0], a = by(() => 1), b = by(i => { const g = Math.abs(i - a); return Math.min(g, 7 - g) >= 2; });
      for (const i of [a, b]) { const x = i && out.days[i - 1]; if (!x || x.past || x.done || x.off || x.date < c.start || cur && (F.hold || F.hurt)) continue; x.core = 1; x.why.push(CORE[lay[i] === 'K' ? 'after' : x.type === 'rest' ? 'rest' : 'before']); }
    }
    out.made = made; out.done = got; out.long = Math.max(tg.w === 0 ? c.D.km : 0, ...out.days.filter(x => S[x.sid]?.kind === 'long').map(x => x.km), ...done.filter(isLong).map(r => r.km), 0) || tg.long;
    out.plan = (cur ? got : 0) + sum(made.map(r => r.km)); return out;
  }

  // A run far past the plan, say a club run that went on and on, does not become the new base. It counts as a fifth, or 1 km, more than the longest before it.
  function credits(c, runs) {
    const m = new Map(), seen = []; for (const r of runs) {
      const near = seen.filter(x => x[0] < r.date && diff(r.date, x[0]) <= 30).map(x => x[1]), was = Math.max(0, ...near, diff(r.date, c.start) <= 30 ? c.l0 : near.length ? 0 : 4), v = r.date < c.start ? r.km : Math.min(r.km, Math.max(was * 1.2, was + 1));
      m.set(r, v); seen.push([r.date, v]);
    }
    return m;
  }
  function plan(state) {
    const c = context(state); c.credit = credits(c, state.runs.filter(r => !r.sim && r.date <= c.today).sort(byDate)); const F = flags(state, c), ws = weekStart(c.today, c.wend); let runs = state.runs.filter(r => r.date <= c.today).sort(byDate); const weeks = [];
    const last = Math.max(0, Math.round(diff(c.wsR, ws) / 7));
    for (let i = 0; i <= last || i < 2; i++) { const W = buildWeek(c, state, runs, addDays(ws, 7 * i), F); weeks.push(W); if (!i && F.steady && !W.down && !W.lay) F.notes.push(F.steady); if (!i && F.pushed && !W.down) F.notes.push('The training is going well, so this week goes up to 5% past your recent best, inside every safety limit.'); runs = runs.concat(W.made || []); if (i > 60) break; }
    const all = weeks.flatMap(w => w.days.map(d => ({ ...d, w: w.w, phase: w.phase }))), next7 = all.filter(d => d.date >= c.today).slice(0, 7), today = next7[0];
    const w = weeks[0].w, name = w < 0 ? 'After the race' : phaseOf(w), f = c.f, longs = Math.max(0, ...state.runs.filter(r => diff(c.today, r.date) <= 30 && r.date <= c.today).map(r => r.km));
    const days = diff(c.race, c.today), total = c.w0 + 1; let avg4 = kmIn(state.runs, addDays(c.today, -27), c.today) / 4;
    // The taper is meant to cut distance, so it must not make the forecast slower. Judge volume on the four weeks before it.
    if (days >= 0 && days < 21 && avg4 >= 22) avg4 = Math.max(avg4, kmIn(state.runs, addDays(c.race, -48), addDays(c.race, -21)) / 4);
    // When the plan itself ends in a run-walk finish, distance is the limit, whatever the pace on file says.
    const short = c.goal && c.goal.status !== 'done' && all.some(d => d.type === 'race' && d.main === 'easy') ? { status: 'short', race: false } : {};
    const road = roadTo(c, state, weeks, F); if (road?.say) F.notes.push(road.say);
    const wk0 = weeks[0], bend = F.hold ? 'hold' : wk0.lay ? 'break' : F.hurt14 ? 'back' : F.strain ? 'strain' : F.down ? 'short' : F.steady ? 'missed' : F.pushed ? 'push' : '';
    return { bend, road, noTest: F.noTest, f, z: c.z, sig: c.sig, hold: F.hold || null, soft: F.hurt || null, week: next7, weeks, today, next: next7.find(d => d.type !== 'rest') || all.find(d => d.date > c.today && d.type !== 'rest') || today, notes: F.notes,
      phase: { name, purpose: PHASE[name]?.purpose || 'Recover, then pick the next goal.', number: Math.min(total, c.w0 - w + 1), total, w }, start: { ...c.begin, weeks: Math.max(0, Math.round(diff(c.race, c.start) / 7)), picks: freeDays(c.s), off: c.offs.find(o => c.today >= o.from && c.today <= o.to) || null },
      race: { date: c.race, days, virtual: c.virtual, name: c.s.raceName || c.D.name, finish: c.finish, slow: c.slow, km: c.D.km, dist: c.D },
      goal: c.goal ? { ...c.goal, ...short, marks: checkpoints(c, state, weeks), five: readyForFive(c, state) } : null, longest: longs, predict: f.vdot ? predict(f.vdot, longs, avg4, c.D) : null, levels: levels(state.runs, c.hrT, c.today), ctx: c };
  }
  const predict = (vd, longest, avg4, D) => { const t = raceTime(vd, D.km), there = longest >= D.far[2] && avg4 >= D.far[3], k = D.far[there ? 0 : 1] - 1; return { lo: t * D.lo, hi: t * (1 + k), k, there }; };

  // Will the long runs get there? Looked at all the time, said once a month. The plan assumes every run happens, so its own longest run is the best case.
  // This one counts only the share of long runs that did happen over the last eight weeks.
  function roadTo(c, state, weeks, F) {
    const t = c.today, w = weeks[0].w; if (w < 3 || diff(t, c.start) < 42) return null; const real = state.runs.filter(r => r.date >= c.start && r.date <= t), ahead = weeks.slice(1).filter(x => x.w >= 2), now = Math.max(0, ...real.filter(r => diff(t, r.date) <= 30).map(r => c.credit.get(r) ?? r.km)), best = Math.max(now, ...ahead.map(x => x.long));
    const n = Math.min(8, Math.floor(diff(t, c.start) / 7)), weeksIn = [...Array(n)].map((_, k) => k).filter(k => [...Array(7)].filter((_, j) => isOff(c, addDays(t, -7 * k - j))).length < 4), did = weeksIn.filter(k => { const g = real.filter(r => diff(t, r.date) > k * 7 && diff(t, r.date) <= k * 7 + 7); return g.some(r => isLong(r)); }).length, due = weeksIn.length, share = due ? did / due : 1;
    // Each missed long run costs more than its own step, because the next one may only be 10% past the longest of the last 30 days.
    const reach = Math.min(best, Math.max(now, now + (best - now) * clamp((share - 0.4) / 0.6, 0, 1))), least = c.D.need, behind = reach < least;   // under this the plan ends in a run-walk finish
    return { best, now, share, reach, did, n: due, behind, weeks: w, month: t.slice(0, 7), say: !behind || F.hold || F.hurt ? '' : `Your long runs are falling behind the race: ${did} of the last ${due} happened. A comfortable finish needs one of about {km:${least}} or more before race day. ${w >= 8 ? 'There is time. Put the long run first, even in weeks when others slip.' : 'Keep every long run you can, plan on run-walk from the start, or choose a later race.'}` };
  }
  /* ---------- behind, on schedule or ahead ---------- */
  // Two questions. Distance: did the running that the first plan laid out happen? The first plan is worked out again from the day the runner started,
  // as if every run had gone to plan, with holidays left in and injuries left out. Pace: is the last result where it has to be by now for the goal?
  // Extra distance never counts as ahead, only pace does. The limits are judgment: a fifth short on the longest run, a quarter short over four weeks,
  // and 2% on pace, which is about as exact as a test is.
  const LATE = 0.02;
  function schedule(state, P) {
    const c = P.ctx, t = c.today, s = state.settings, w = P.weeks[0].w; if (w < 0 || P.start.waiting || P.start.none) return null; if (P.hold) return { status: 'hold', days: diff(t, c.sick.find(o => o.to >= t).from) };
    const age = diff(t, c.start), log = thresholdLog(state), at0 = log.filter(x => x.date <= c.start).pop();
    const first = plan({ ...state, today: c.start, checks: [], runs: state.runs.filter(r => r.date < c.start), settings: { ...s, startOn: c.start, planStart: c.start, longestDate: s.longestDate || s.planStart, effortDate: s.effortDate > c.start ? c.start : s.effortDate, off: (Array.isArray(s.off) ? s.off : []).filter(o => o && !SICK.includes(o.why) && o.to), move: [], makeup: null, swap: null, testOn: null, hist: null } });
    const real = state.runs.filter(r => !r.sim && r.date >= c.start && r.date <= t), ws = P.weeks[0].start, was = first.weeks.find(x => x.start === ws), out = { was: was ? { km: was.plan, long: was.long } : null, now: { km: P.weeks[0].plan, long: P.weeks[0].long }, bend: P.bend };
    // Distance, judged on weeks that are over.
    const over = first.weeks.filter(x => x.start < ws), last4 = over.slice(-4);
    if (over.length >= 2) {
      const from = last4[0].start, km = kmIn(real, from, addDays(ws, -1)), due = sum(last4.map(x => x.plan)), long = Math.max(0, ...real.filter(r => r.date >= from).map(r => r.km)), dueLong = Math.max(0, ...last4.map(x => x.long));
      const lateLong = long < dueLong * 0.8 && dueLong - long > 1.5, lateKm = km < due * 0.75; out.dist = { km, due, long, dueLong, weeks: last4.length, lateLong, lateKm, late: lateLong || lateKm };
    }
    // Pace, judged on the last result on the day it was run, then moved by what training has shown since.
    const g = P.goal, res = log[log.length - 1];
    if (g && at0 && res && !['done', 'short', 'unknown'].includes(g.status)) {
      const W0 = Math.max(4, diff(c.race, c.start) / 7 - 4), aim = g.status === 'far' ? Math.min(g.need, at0.v * (1 + Math.max(0.01, PACE_OF_GAIN.near * W0 / 4))) : g.need, line = d => aim > at0.v ? at0.v * (aim / at0.v) ** (1 - (1 - clamp(diff(d, c.start) / 7 / W0, 0, 1)) ** 1.5) : aim;
      const then = res.v / line(res.date) - 1, tr = c.f.track?.pct || 0, off = tr < 0 ? then + tr / 100 : Math.max(then, c.f.lt2v / line(t) - 1);
      out.pace = { off, now: c.f.lt2v, due: line(t), start: at0.v, aim, next: g.status === 'far', checked: res.date > c.start, date: res.date, by: tr < 0 ? c.f.rusty ? 'break' : 'sessions' : c.f.track?.bySpeed && c.f.lt2v / line(t) - 1 > then ? 'heart' : 'result', late: off < -LATE, early: off > LATE };
    }
    if (age < 14 || s.distOn && diff(t, s.distOn) < 28 && s.distOn > c.start || !out.dist && !out.pace) return { ...out, status: 'new' };
    out.status = out.dist?.late || P.road?.behind || out.pace?.late && (out.pace.checked || out.pace.by !== 'result') ? 'behind' : out.pace?.early ? 'ahead' : 'on'; return out;
  }

  // A long run missed in the last three days, and the days it could still move to. Each day is checked by building the plan with it.
  function makeupFor(state, P) {
    const t = state.today, s = state.settings, real = state.runs.filter(r => r.date <= t); if (P.hold || P.soft || P.phase.w < 2 || P.start.off) return null;
    const m = [1, 2, 3].map(k => addDays(t, -k)).find(d => d >= P.ctx.start && ['long', 'longhm'].includes(s.hist?.days?.[d]?.[0]) && !isOff(P.ctx, d) && !real.some(r => r.date >= d && (isLong(r) || r.date === d))); if (!m || s.makeup?.from === m && (!s.makeup.to || s.makeup.to >= t)) return null;
    const km = s.hist.days[m][2], keys = Q => Q.weeks[0].days.filter(d => d.date >= t && isKey(d) && d.type !== 'rest').length, had = keys(P), opts = [0, 1, 2].map(k => addDays(t, k)).filter(d => diff(d, m) <= 3 && !real.some(r => r.date === d)).map(d => { const Q = plan({ ...state, settings: { ...s, makeup: { from: m, to: d, km } } }), x = Q.weeks[0].days.find(y => y.date === d); return x?.makeup ? { date: d, km: x.km, min: x.min, loses: had - keys(Q) } : null; }).filter(Boolean);
    return opts.length ? { from: m, km, days: opts.sort((a, b) => a.loses - b.loses || (a.date < b.date ? -1 : 1)) } : null;
  }

  // Free days this week a session could move to without breaking the spacing rules.
  function moveOptions(P, date) {
    const wk = P.weeks.find(w => w.days.some(d => d.date === date)); if (!wk || wk !== P.weeks[0]) return []; const me = wk.days.find(d => d.date === date); if (!me || me.type === 'rest' || me.type === 'race') return [];
    const hard = d => d.type !== 'rest' && (isKey(d) || isLong(d)) || d.done?.some(r => isKey(r) || isLong(r));
    return wk.days.filter(d => d.date >= P.ctx.today && d.date !== date && d.type === 'rest' && !d.off && !d.done && !(hard(me) && wk.days.some(o => o !== me && hard(o) && Math.abs(diff(o.date, d.date)) < 2))).map(d => d.date);
  }

  /* ---------- after a run ---------- */
  function target(P, run) { const d = S[run.type] || S.easy, z = P.z[d.main]; return { v: z?.v || null, hr: z?.hr || null, cat: d.cat, rpe: z?.rpe }; }
  function review(run, P) {
    const out = [], z = P.z, f = P.f, d = S[run.type] || S.easy, x = verdict(run, P.ctx.hrT), t = z[d.main];
    if (d.cat === 'easy' && run.hr && z.easy.hr) { const o = Math.round(run.hr - z.easy.hr[1]); out.push(o > 2 ? `Heart rate averaged ${Math.round(run.hr)}, ${o} above your easy limit.` : run.hr < z.easy.hr[0] ? `Heart rate averaged ${Math.round(run.hr)}, below your easy range. That is fine.` : `Heart rate averaged ${Math.round(run.hr)}, inside your easy range.`); }
    if (x && !x.blind) {
      if (x.done != null) out.push(x.done >= 100 ? 'All reps done.' : `${x.done >= 80 ? 'Most' : 'Under 80%'} of the reps done.`);
      if (run.rpe) out.push(run.rpe > x.target ? `Effort ${run.rpe} of 10, above the ${x.target} it should be.` : `Effort ${run.rpe} of 10, on target.`);
      if (x.fade > 3) out.push(`The last rep was ${x.fade}% slower than the first.`);
    } else if (run.rpe && d.cat === 'easy' && run.rpe >= 5) out.push(`Effort ${run.rpe} of 10 is high for an easy run. Aim for 3.`);
    const dr = run.drift ?? drift(run); if (dr != null && isLong(run)) out.push(dr > 5 ? `Pace per heartbeat dropped ${dr}% in the second half.` : `Pace per heartbeat held steady, within ${Math.max(0, dr)}%.`);
    if (isTest(run)) { const v = run.testKm && run.testMin ? thresholdFromEffort(run.testKm, run.testMin) : run.est || run.src === 'phone' ? null : run.type === 'race' || run.type === 'tuneup' && run.km >= 9.7 && run.km <= 10.5 ? thresholdFromEffort(run.km, run.min) : null; if (v) out.push('This result now sets your paces.'); else out.push('Add the distance and time of the hard part so it can set your paces.'); }
    if (f.hrmax && run.maxhr > f.hrmax + 3) out.push(`Heart rate reached ${run.maxhr}, above the max on file. If the reading looks right, update your max.`);
    return { v: runV(run), notes: out, verdict: x?.v || null, needs: x?.blind || run.rpe == null, target: t };
  }

  function distribution(runs, today, n = 28) {
    const o = { easy: 0, thr: 0, spd: 0 };
    for (const r of runs) { const d = diff(today, r.date); if (d < 0 || d >= n) continue; const c = catOf(r); if (c === 'easy') { o.easy += r.min; continue; } const k = S[r.type], lv = k.levels?.[(r.level || 1) - 1], w = Math.min(r.work || (Array.isArray(lv) ? lv[0] * lv[1] : typeof lv === 'number' ? lv : r.type === 'race' || r.type === 'tuneup' ? r.min : r.min * 0.4), r.min); o[c] += w; o.easy += r.min - w; }
    o.total = o.easy + o.thr + o.spd; return o;
  }

  /* ---------- chart data ---------- */
  function series(state, P) {
    const c = P.ctx, real = state.runs.filter(r => r.date <= c.today).sort(byDate), H = c.s.hist?.weeks || {}, h = new Proxy(H, { get: (o, k) => o[k] || [1, -1, 2, -2, 3, -3].map(n => o[addDays(k, n)]).find(Boolean) }), out = {}, first = real[0]?.date && real[0].date < c.ws0 ? weekStart(real[0].date, c.wend) : c.ws0, W = [];
    for (let ws = first; ws < P.weeks[0].start; ws = addDays(ws, 7)) { const e = addDays(ws, 6), d = distribution(real, e, 7), w = Math.round(diff(c.wsR, ws) / 7), g = real.filter(r => r.date >= ws && r.date <= e); W.push({ start: ws, w, phase: phaseOf(Math.max(0, w)), plan: h[ws]?.[0] ?? null, planLong: h[ws]?.[1] ?? null, done: sum(g.map(r => r.km)), doneLong: Math.max(0, ...g.map(r => r.km)), easy: d.easy, thr: d.thr, spd: d.spd, cur: false, past: true, down: false, test: g.some(isTest) }); }
    for (const w of P.weeks) { if (w.w < 0) continue; const e = addDays(w.start, 6), g = real.filter(r => r.date >= w.start && r.date <= e), d = distribution(real, e, 7), cur = w === P.weeks[0]; W.push({ start: w.start, w: w.w, phase: w.phase, plan: (cur && h[w.start]?.[0]) || w.plan, planLong: (cur && h[w.start]?.[1]) || w.long, done: sum(g.map(r => r.km)), doneLong: Math.max(0, ...g.map(r => r.km)), easy: d.easy, thr: d.thr, spd: d.spd, cur, past: false, down: w.down, test: !!w.test }); }
    out.weeks = W; out.weekNo = [P.phase.number, P.phase.total]; out.runs = real.map(r => ({ id: r.id, date: r.date, cat: catOf(r), long: isLong(r), km: r.km, min: r.min, hr: r.hr || null, tread: !!r.tread }));
    const nl = P.weeks.find((w, i) => i > 0 || !real.some(r => r.date >= w.start && isLong(r))) || P.weeks[0]; out.longest = nl.longest; out.longNext = nl.cap; out.raceKm = c.D.km; out.raceSay = c.D.name;
    const rest = restingHr(state) || 60, e = real.filter(r => !r.est && catOf(r) === 'easy' && r.hr > rest + 25 && r.km > 2); out.easyRef = e.length ? Math.round(median(e.map(r => r.hr)) / 5) * 5 : 145;
    out.easy = e.map(r => ({ date: r.date, raw: runV(r), v: runV(r) * (out.easyRef - rest) / (r.hr - rest), hr: r.hr, tread: !!r.tread }));
    const log = thresholdLog(state).filter(x => x.date > '2000-01-01'); out.thr = log.map(x => ({ date: x.date, v: x.v, src: x.src }));
    out.pred = log.map(x => { const l = Math.max(0, ...real.filter(r => r.date <= x.date && diff(x.date, r.date) <= 30).map(r => r.km)), p = predict(vdotFromThreshold(x.v), l, kmIn(real, addDays(x.date, -27), x.date) / 4, c.D); return { date: x.date, lo: p.lo, hi: p.hi, why: x.src }; });
    if (P.predict && log.length) { const p = out.pred[out.pred.length - 1]; if (p.date !== c.today) out.pred.push({ date: c.today, lo: P.predict.lo, hi: P.predict.hi, why: P.predict.there ? c.D.id === 'half' ? 'long runs near race distance' : 'long runs where they should be' : c.f.nudge ? 'clean step-ups in training' : 'unchanged' }); else Object.assign(p, { lo: P.predict.lo, hi: P.predict.hi }); }
    out.race = P.race; out.goal = P.goal ? { min: P.goal.min, need: P.goal.need } : null; return out;
  }

  // The same run from two sources. Two recordings with a start time are one run when they cover the same minutes, whatever each device says the distance was.
  // Without both start times it takes the same date, a similar duration and a similar distance.
  const clock0 = r => (r.rid || r.t0) && /^\d\d:\d\d$/.test(r.at || '') ? r.at.slice(0, 2) * 60 + +r.at.slice(3) : null;
  const sameRun = (a, b) => { const x = clock0(a), y = clock0(b); return a.date === b.date && x != null && y != null ? Math.min(x + a.min, y + b.min) - Math.max(x, y) >= Math.min(a.min, b.min) / 2 : alike(a, b); };
  const alike = (a, b) => a.date === b.date && Math.abs(a.min - b.min) <= Math.max(4, a.min * 0.12) && (!!(a.est || b.est) || Math.abs(a.km - b.km) <= Math.max(0.6, a.km * (a.tread || b.tread ? 0.35 : 0.18)));
  // What kind of run was this? The session planned that day wins if the length fits.
  function guessType(run, P, planned) {
    const v = runV(run), n = (run.name || '').toLowerCase(), f = P.f;
    if (planned && S[planned[0]] && planned[0] !== 'rest' && Math.abs(run.km - planned[2]) <= planned[2] * 0.3) return { type: planned[0], level: planned[1] };
    if (/\brace\b|parkrun|10k tune|half marathon$/.test(n)) return { type: run.km > 18 ? 'race' : 'tuneup' }; if (/\btest\b|time trial/.test(n)) return { type: 'test' }; if (/tempo|strong block/.test(n)) return { type: 'tempo' }; if (/threshold|cruise|comfortably hard/.test(n)) return { type: 'threshold' }; if (/\bhills?\b/.test(n)) return { type: 'hills' }; if (/interval|speed|vo2|repeat|track/.test(n)) return { type: 'short' };
    if (f.lt2hr && run.hr > (f.lt1hr + f.lt2hr) / 2 + 2 || f.lt2v && v > f.lt2v * 0.92) return { type: 'tempo' };
    if (run.km >= Math.max(7, (P.longest || 0) * 0.85)) return { type: 'long' }; return { type: 'easy' };
  }

  // Which of today's notes are news. A note stays for the day it first appears, and comes back when a new run or a new week is behind it, or after
  // two weeks away. Anything about an injury, illness or a race that is too close is never old. said: {note: [first day, last day]}, kept by the app.
  const ALWAYS = /pain|physio|injur|marked as ill|later race|^Rate your/i;
  function news(notes, said, state, week) {
    const t = state.today, real = state.runs.filter(r => !r.sim && r.date <= t).sort(byDate), last = f => real.filter(f).pop()?.date || '', out = { fresh: [], old: [], said: {} };
    for (const k in said || {}) if (Array.isArray(said[k]) && /^\d{4}-\d\d-\d\d$/.test(said[k][1]) && diff(t, said[k][1]) <= 14 && diff(t, said[k][1]) >= 0) out.said[k] = said[k];
    for (const n of notes) {
      const pc = /training paces are ([\d.]+)%/.exec(n), ref = pc ? Math.round(pc[1]) : /days since your last run/.test(n) ? last(() => 1) : /\blast\b.*(session|race pace finish)/.test(n) ? last(isKey) : /last long run/.test(n) ? last(isLong) : /last easy run/.test(n) ? last(r => catOf(r) === 'easy') : /long runs are falling behind|well past the planned distance/.test(n) ? t.slice(0, 7) : /this week/i.test(n) ? week : '';
      const k = n.replace(/[\d.]+/g, '#') + '|' + ref, was = out.said[k], first = was ? was[0] : t; out.said[k] = [first, t]; (ALWAYS.test(n) || first === t ? out.fresh : out.old).push(n);
    }
    return out;
  }

  root.Coach = { heat, schedule, VERSION, news, makeupFor, ideaFor, KM_MI, HALF, DIST, distOf, SLOW, Z, S, PHASE, iso, at, addDays, diff, vdot, raceTime, thresholdFromEffort, vdotFromThreshold, goalNeed, thresholdLog, fitness, zones, signals, SICK, plan, review, verdict, target, drift, reps, moveOptions, distribution, series, sameRun, guessType, restingHr, isKey, isLong, isTest, catOf, weekStart, mean, median, sd, clamp };
  if (typeof module !== 'undefined') module.exports = root.Coach;
})(typeof window !== 'undefined' ? window : globalThis);
