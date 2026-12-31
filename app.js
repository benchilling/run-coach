{
const C = Coach, $ = s => document.querySelector(s), app = $('#app');
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => C.iso(new Date()), sum = a => a.reduce((s, x) => s + x, 0);
const DEF = { units: 'mi', runs: 4, longDay: 0, sex: 'x', recoverySrc: 'coros', tread: false };
const st = { tab: 'today', view: null, open: false, seg: 'trends', range: 84, wk: 0, settings: { ...DEF }, runs: [], days: [], checks: [], ask: null, sync: null, key: '', loaded: false };
let P, SR, busy = {}, cleanup = { main: [], detail: [] };
// Newest first. The top entry shows once on the Today screen after an update.
const NEWS = [{ v: '3.0.1', d: '2026-12-30', t: 'New to running? The plan now starts with run-walk, and nothing hard comes until your legs are used to it.' },
  { v: '3.0', d: '2026-12-30', t: 'The plan now trains toward a goal pace, with checkpoints on the way. Watch data syncs for free through intervals.icu.' }];

/* ---------- formatting ---------- */
const mi = () => st.settings.units !== 'km', U = () => mi() ? 'mi' : 'km', D = km => mi() ? km / C.KM_MI : km, toKm = x => mi() ? x * C.KM_MI : x;
const dn = km => D(km).toFixed(1).replace(/\.0$/, ''), dist = km => dn(km) + ' ' + (mi() ? D(km).toFixed(1) === '1.0' ? 'mile' : 'miles' : 'km');
const clock = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? h + ':' + String(m).padStart(2, '0') + ':' + x : m + ':' + x; };
const hm = m => { m = Math.round(m); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
const secs = v => (mi() ? 1609.344 : 1000) / v, paceN = v => clock(Math.round(secs(v) / 5) * 5), pace1 = v => clock(secs(v)), belt = v => (v * (mi() ? 2.236936 : 3.6)).toFixed(1);
const paceR = z => z?.v ? paceN(z.v[1]) + '–' + paceN(z.v[0]) : null, hrR = z => z?.hr ? z.hr[0] + '–' + z.hr[1] : null, beltR = z => z?.v ? belt(z.v[0]) + '–' + belt(z.v[1]) : null, mph = () => mi() ? 'mph' : 'km/h';
const mins = m => m < 1 ? Math.round(m * 60) + ' sec' : String(+m.toFixed(1)) + ' min', dur = m => m >= 60 ? Math.floor(Math.round(m) / 60) + 'h ' + String(Math.round(m) % 60).padStart(2, '0') + 'm' : Math.round(m) + ' min';
const day = (d, o = { weekday: 'short', month: 'short', day: 'numeric' }) => C.at(d).toLocaleDateString('en-US', o), md = d => day(d, { month: 'short', day: 'numeric' }), wd = d => day(d, { weekday: 'long' });
const days = n => n + (n === 1 ? ' day' : ' days'), rel = d => { const n = C.diff(d, today()); return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : n > 0 && n < 7 ? wd(d) : day(d); }, relL = d => rel(d).replace(/^(To|Ye)/, x => x.toLowerCase());   // mid sentence, day names keep their capital
const parseT = s => { const p = String(s || '').trim().replace(',', '.').split(':').map(Number); if (!p.length || p.some(isNaN) || p.some((x, i) => x < 0 || i && x >= 60)) return 0; return p.length === 1 ? p[0] : p.length === 2 ? p[0] + p[1] / 60 : p[0] * 60 + p[1] + p[2] / 60; };
const num = x => { const n = parseFloat(typeof x === 'string' ? x.replace(',', '.') : x); return isFinite(n) ? n : 0; };
const KMT = [[/13\.1 miles/g, '21.1 km'], [/to 13\.1\b/g, 'to 21.1'], [/first three miles/g, 'first 5 km'], [/first mile/g, 'first kilometer'], [/mile 10/g, 'km 16'], [/7\.5 mile/g, '12 km']], say1 = t => esc(mi() ? t : KMT.reduce((x, [a, b]) => x.replace(a, b), String(t ?? '')));
const T1 = t => esc(t).replace(/Sub-/g, 'Sub-\u2060');   // keep the hyphenated word on one line
const typeName = t => ({ test: 'Test', tuneup: '10K race or effort', race: 'Half marathon race', sharp: 'Sharpener', sub: 'Sub-threshold', short: 'Short speed reps', vo2: 'Long speed reps', longhm: 'Long run, race effort finish' })[t] || C.S[t]?.name || 'Run';

/* ---------- toast, sheet ---------- */
let tt; const toast = (m, undo, label = 'Undo') => { const t = $('#toast'), b = t.children[1]; t.children[0].textContent = m; b.hidden = !undo; b.textContent = label; b.onclick = () => { undo(); t.hidden = true; }; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, undo ? 8000 : 5000); };
function sheet(html, yes) { const s = $('#sheet'); s.innerHTML = `<div class="stack">${html}</div>`; s.showModal(); const b = $('#yes'); if (b) b.onclick = () => { for (const x of s.querySelectorAll('button')) x.disabled = true; b.textContent = 'Working'; Promise.resolve(yes()).finally(() => s.close()); }; s.oncancel = e => { if (b?.disabled) e.preventDefault(); }; }

/* ---------- storage: this device only, nothing is sent anywhere ---------- */
const LS = 'run-coach-v1', KEY = 'run-coach-key', ERRS = 'run-coach-errors', clean = o => JSON.parse(JSON.stringify(o)), LISTS = ['runs', 'days', 'checks'];
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };
const canStore = store.set('run-coach-test', '1') && store.set('run-coach-test', null);
let held = 0, dirty = false, last = null, era = 0;   // last: the text this copy last read or wrote. era: moves on when the data is replaced, so a sync under way stops
function save() {
  if (held) { dirty = true; return; } dirty = false; if (!canStore) return;
  const text = JSON.stringify({ settings: st.settings, runs: st.runs, days: st.days, checks: st.checks }); if (store.set(LS, text)) { last = text; st.full = false; return; }
  if (store.get(LS + '-damaged')) { store.set(LS + '-damaged', null); return save(); }
  // Out of room: drop second by second detail from the oldest runs, never the runs themselves.
  const old = st.runs.filter(r => r.pts?.length).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 20); if (old.length) { for (const r of old) r.pts = []; return save(); }
  st.full = true; setTimeout(() => toast('This device is out of storage, so that was not saved. Save a backup in Setup.'), 0);   // after any "Saved" from the same tap
}
const batch = f => { held++; try { return f(); } finally { if (!--held && dirty) save(); } };
function load() {
  const raw = store.get(LS); if (!raw) return; last = raw; try { use(JSON.parse(raw)); calc(); S(); } catch (e) { rescue(e); }
}
const use = x => { for (const l of LISTS) st[l] = Array.isArray(x[l]) ? x[l] : []; st.settings = { ...DEF, ...x.settings }; P = null; };
// Saved data that cannot be used: set a copy aside, then keep every part that still makes sense.
function rescue(e) {
  note(e); const raw = store.get(LS); store.set(LS + '-damaged', raw); let x = null; try { x = JSON.parse(raw); x = cleanBackup({ ...x, settings: x.settings || {}, runs: Array.isArray(x.runs) ? x.runs : [] }); } catch {} use(x || {}); st.hurt = x ? 'part' : 'all';
}
const put = (l, o) => { const a = st[l], i = a.findIndex(x => x.id === o.id); o = clean(o); i < 0 ? a.push(o) : a[i] = o; P = null; save(); };
const del = (l, id) => { st[l] = st[l].filter(x => x.id !== id); P = null; save(); };
const set = o => { st.settings = clean({ ...st.settings, ...o }); P = null; save(); };

let day0 = today();
const calc = () => { if (P && P.ctx.today === today()) return P; P = C.plan({ ...st, today: today() }); SR = null; return P; }, S = () => SR ||= C.series({ ...st, today: today() }, calc());
// Keep what was planned, so past weeks and finished runs can be compared with it.
let rt; function remember() {
  clearTimeout(rt); rt = setTimeout(() => {
    const raw = store.get(LS); if (raw && raw !== last) { load(); return draw({ soft: 1 }); }   // never save an old copy over a newer one
    if (!st.settings.done || !st.loaded || busy.sync) return; calc(); const h = clean(st.settings.hist || { weeks: {}, days: {} }), w = P.weeks[0], r1 = x => Math.round(x * 10) / 10; let ch = 0;
    if (w.w >= 0 && !h.weeks[w.start]) { h.weeks[w.start] = [r1(w.plan), r1(w.long)]; ch = 1; }
    for (const t of P.week) if (!t.done && t.type !== 'rest') { const v = [t.type, t.level || 1, r1(t.km)]; if (JSON.stringify(h.days[t.date]) !== JSON.stringify(v)) { h.days[t.date] = v; ch = 1; } } else if (!t.done && h.days[t.date]) { delete h.days[t.date]; ch = 1; }
    for (const k of Object.keys(h.days)) if (C.diff(today(), k) > 60) { delete h.days[k]; ch = 1; }
    if (ch) set({ hist: h }); if (st.settings.autoPush) push(true);
  }, 1500);
}

/* ---------- drawing ---------- */
const formIds = '#start input,#start select,#logf input,#logf select,#dayf input,#keyf input';
const formState = () => Object.fromEntries([...document.querySelectorAll(formIds)].map(i => [i.id, i.type === 'checkbox' ? i.checked : i.value]));
const refill = o => { for (const [i, v] of Object.entries(o)) { const e = document.getElementById(i); if (e && e.matches(formIds)) e.type === 'checkbox' ? e.checked = v : e.value = v; } const b = $('#testbox'); if (b) b.hidden = !['test', 'tuneup'].includes($('#l-type').value); };
const mode = () => { const w = innerWidth, h = innerHeight; return w >= 700 && w > h ? 'wide' : h < 480 || w >= 430 && w < 600 && w / h >= 13 / 20 ? 'rail' : 'bar'; };
const setMode = () => { app.dataset.mode = mode(); app.toggleAttribute('data-short', innerHeight < 480); };
const wide = () => app.dataset.mode === 'wide';
const focusKey = e => e && e !== document.body && e.closest('#app') ? e.id ? '#' + e.id : e.tagName === 'BUTTON' ? JSON.stringify(e.dataset) : null : null;
const HOME = { today: { k: 'side' }, plan: { k: 'session' }, progress: { k: 'chart', kind: 'ladder' }, coach: { k: 'session' } };
function pane(id, html, keep) {
  const e = $('#' + id), y = keep ? e.scrollTop : 0; cleanup[id].forEach(f => f()); cleanup[id] = []; e.innerHTML = html; e.scrollTop = y;
  for (const c of e.querySelectorAll('[data-chart]')) { const k = c.dataset.chart, tile = c.dataset.size === 'tile', s = k === 'run' ? runSeries(c.dataset.id) : S(); if (s) cleanup[id].push(Charts.draw(c, k, s, { units: st.settings.units, range: k === 'run' || c.dataset.all ? undefined : st.range, today: today(), size: tile ? 'tile' : 'full' })); }
}
function draw(o = {}) {
  if (!st.loaded) return; const keep = o.reset ? {} : formState(), fk = focusKey(document.activeElement), a = document.activeElement, typing = a && /INPUT|SELECT|TEXTAREA/.test(a.tagName) && a.closest('#app');
  calc(); if (o.soft && typing) { st.stale = 1; return; } st.stale = 0; if (!st.settings.done) st.tab = 'today';
  document.querySelectorAll('nav button').forEach(b => { b.dataset.t === st.tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); b.disabled = !st.settings.done && b.dataset.t !== 'today'; });
  const main = !st.settings.done ? vStart() : ({ today: vToday, plan: vPlan, progress: vProgress, coach: vCoach })[st.tab](), same = st.lastTab === st.tab; st.lastTab = st.tab;
  if (o.only !== 'detail') pane('main', main, same && !o.top);
  const v = st.view || (st.settings.done ? HOME[st.tab] : { k: 'setup' }), vk = JSON.stringify(v), show = wide() || st.open && st.view;
  app.toggleAttribute('data-open', !!show && !wide()); for (const e of [$('#main'), $('nav')]) e.inert = !!show && !wide(); if (show) pane('detail', detail(v), st.lastView === vk && !o.top); else pane('detail', '', false); st.lastView = vk;
  refill(keep); watchHero(); remember();
  if (fk) { const e = fk[0] === '#' ? $(fk) : [...document.querySelectorAll('#app button')].find(b => JSON.stringify(b.dataset) === fk); e?.focus({ preventScroll: true }); }
}
const open = v => { st.back = document.activeElement?.dataset ? focusKey(document.activeElement) : null; st.view = v; st.open = true; draw({ top: 0 }); if (!wide()) $('#detail .x')?.focus({ preventScroll: true }); };
const close = () => { st.view = null; st.open = false; st.draft = null; draw(); if (st.back) [...document.querySelectorAll('#app button')].find(b => JSON.stringify(b.dataset) === st.back)?.focus({ preventScroll: true }); };
let io; function watchHero() { io?.disconnect(); const h = $('#main .hero'), m = $('#main .mini'); if (!h || !m) return; io = new IntersectionObserver(([e]) => m.classList.toggle('on', !e.isIntersecting && e.boundingClientRect.top < 60), { root: $('#main') }); io.observe(h); }
const head = (t, x = '') => `<div class="head"><h2>${t}</h2><div class="row">${x}<button class="x" data-a="close">Close</button></div></div>`;

/* ---------- shared pieces ---------- */
const LANES = '<svg viewBox="0 0 400 400" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><g fill="none" stroke="#fff" stroke-width="2.5">' + [90, 135, 180, 225, 270, 315, 360].map(r => `<path d="M420 -20H380A${r} ${r} 0 0 0 ${380 - r} ${r - 20}V420"/>`).join('') + '</g></svg>';
const GEAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/></svg>';
const HT = { walk: 10, recovery: 18, easy: 34, hm: 56, sub: 60, tempo: 64, threshold: 70, race10: 80, test: 84, vo2: 88, short: 94, strides: 90, hills: 86 };
const prof = (w, run) => w.blocks.length ? `<div class="prof ${run ? 'run' : ''}" role="img" aria-label="Workout profile: ${esc(w.title)}">${w.blocks.map((b, i) => `<i class="${b.z === w.main || w.blocks.length === 1 ? 'm' : ''}" style="flex-grow:${b.min};height:${HT[b.z]}%;--i:${i}"></i>`).join('')}</div>` : '';
function targets(w) {
  if (w.type === 'rest') return ''; const z = P.z[w.main], p = paceR(z), h = hrR(z), key = C.isKey(w), T = st.settings.tread, cell = (v, l, c = '') => `<div class="${c}"><b class="n">${v}</b><span>${l}</span></div>`;
  if (w.type === 'hills') return `<div class="tg">${cell('7 of 10', 'effort, on a 5 to 8% grade. Pace and heart rate do not matter here.', 'lead')}</div>`;
  if (w.type === 'test') return `<div class="tg">${cell('9 of 10', 'effort, as even as you can hold it', 'lead')}${P.z.threshold.v ? cell(paceN(P.z.threshold.v[1]), `per ${U()} to start, then adjust`) + (T ? cell(belt(P.z.threshold.v[1]), mph() + ' to start') : '') : ''}</div>`;
  if (!p && !h) return `<div class="tg">${cell(z.rpe + ' of 10', z.feel, 'lead')}</div><p class="s" style="margin-top:8px;color:inherit">A test or a recent hard effort turns this into pace and heart rate.</p>`;
  const where = !key || w.type === 'race' ? '' : w.type === 'longhm' ? ', for the finish' : w.blocks.some(b => b.label === 'Rep 1') ? ', in the reps' : ', in the hard part'; const pc = p && cell(p, `per ${U()}${T || !key ? '' : where}`, !h || key && !T ? 'lead' : ''), bc = T && p ? cell(beltR(z), mph() + ', treadmill') : '', hc = h && cell(h, 'bpm' + (key ? where : ', heart rate leads'), key ? '' : 'lead');
  return `<div class="tg">${key ? (pc || '') + bc + (hc || '') : (hc || '') + (pc || '') + bc}</div>`;
}
function steps(w) {
  const b = w.blocks, out = [];
  for (let i = 0; i < b.length; i++) {
    const x = b[i], z = P.z[x.z], cat = C.Z[x.z].cat, t = [paceR(z) && `${paceR(z)} /${U()}`, st.settings.tread && beltR(z) && beltR(z) + ' ' + mph(), hrR(z) && hrR(z) + ' bpm', z.feel].filter(Boolean).join(' · ');
    if (b[i + 2]?.z === x.z && /Rep|Stride/.test(x.label)) { let n = 0, off; while (b[i]?.z === x.z) { n++; if (['recovery', 'walk'].includes(b[i + 1]?.z) && b[i + 1].label !== 'Cool-down') { off = b[i + 1]; i += 2; } else i++; } i--; out.push(`<li><i class="dot ${cat}"></i><b>${n} × ${mins(x.min)}</b><span>${off ? mins(off.min) + ' ' + (/[Ww]alk/.test(off.label) ? 'walk' : 'jog') : ''}</span><em>${t}</em></li>`); }
    else out.push(`<li><i class="dot ${cat}"></i><b>${esc(x.label)}</b><span>${mins(Math.round(x.min))}</span><em>${t}</em></li>`);
  }
  return `<ul class="steps">${out.join('')}</ul>${w.type === 'hills' ? '<p class="s" style="margin-top:8px">On a treadmill, set 5 to 8% and step to the side rails or walk flat between reps.</p>' : ''}`;
}
const GL = { fatigue: 'Fatigue', sore: 'Muscle soreness', pain: 'Pain', ill: 'Illness', rpe: 'Effort', done: 'Reps finished', range: 'Time range', seg: 'View' };
const segs = (attr, opts, cur, cls = '') => `<div class="seg ${cls}" role="group" aria-label="${GL[(attr.match(/="(\w+)"/) || attr.match(/data-(\w+)/))[1]] || 'Choose one'}">${opts.map(([v, l]) => `<button type="button" ${attr} data-v="${v}" aria-pressed="${String(cur ?? '') === String(v)}">${l}</button>`).join('')}</div>`;
const whyList = w => `<ul class="why">${w.why.map(x => `<li>${say1(x)}</li>`).join('')}</ul>`;
// No strength work in the last ten days, and none on a day off for pain or fever.
const nearRace = d => { const n = C.diff(P.race.date, d); return n >= 0 && n <= 10; }, stopped = d => d === today() && P.ready.level === 'stop';
const restSay = d => stopped(d) ? 'Rest until this settles. No strength work either.' : nearRace(d) ? 'Training sinks in between sessions. A walk is fine.' : C.S.rest.goal;
const nextCard = (w, label) => w ? `<div class="next" data-c="${w.cat}"><span>${label || rel(w.date)}</span><b class="n">${T1(w.title)}</b><span>${dur(w.min)}, about ${dist(w.km)}${w.type !== 'hills' && w.type !== 'test' && (paceR(P.z[w.main]) || hrR(P.z[w.main])) ? ` · ${C.isKey(w) ? (paceR(P.z[w.main]) ? paceR(P.z[w.main]) + ' /' + U() : '') : hrR(P.z[w.main]) ? hrR(P.z[w.main]) + ' bpm' : paceR(P.z[w.main]) + ' /' + U()}` : ''}</span></div>` : '';
const STRENGTH = `<details><summary>Optional strength, 20 minutes</summary><div class="stack"><p class="s">Heavy strength work plus jumps, twice a week, has good evidence for running economy. Learn the form light first, then build to sets of 5 to 8 with two reps left. Once a week in the last ten weeks, none in the final ten days.</p><ul class="why"><li>Squat or leg press, 3 sets</li><li>Single-leg deadlift, 3 sets each side</li><li>Calf raises, straight knee and bent knee, 3 sets each</li><li>Low hops, 3 × 10, once the lifts feel easy</li></ul></div></details>`;
const CAL = { coros: 'your COROS', fitbit: 'your Fitbit Air' };
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1, installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const WB = 'Send week to watch';

/* ---------- goal ---------- */
const goalPace = m => clock(m * 60 / D(C.HALF)), goalClock = m => clock(Math.round(m * 60)), pct = x => Math.max(1, Math.round(x * 100)) + '%';
const goalName = () => P.goal ? `${goalPace(P.goal.min)} a ${mi() ? 'mile' : 'km'}` : '';
const STATUS = { unknown: 'No pace on file yet', there: 'Your pace is there', near: 'Realistic', stretch: 'Ambitious', far: 'Out of reach for now', stale: 'Needs a new test', short: 'Distance comes first', done: 'Race finished' };
const label = g => g.status === 'far' && g.weeks <= 2 ? 'Short of the goal today' : STATUS[g.status];   // too late for “for now”
const easier = g => { const k = mi() ? 5 : 3; return Math.ceil(g.soon * 60 / D(C.HALF) / k) * k / 60 * D(C.HALF); };   // a goal the label would call realistic
function goalSay() {
  const g = P.goal, wk = Math.round(g.weeks), t = P.weeks.flatMap(w => w.days).find(d => d.type === 'test' || g.status === 'stale' && d.type === 'tuneup');
  if (g.status === 'done') return g.ran ? `You ran ${goalClock(g.ran)}${Math.round(g.ran * 60) <= Math.round(g.min * 60) ? '. Goal met.' : `, against a goal of ${goalClock(g.min)}.`} Set the next race in Setup.` : 'That race has passed. Set the next one in Setup.';
  if (g.status === 'short') return `The plan cannot safely get your long runs close enough to ${dist(C.HALF)} by race day, so it prepares you for a run-walk finish. Save ${goalName()} for a later race.`;
  if (g.status === 'stale') return `You had ${g.off} days off since your last test, so that result may flatter you. ${t ? `The test planned for ${md(t.date)} shows where you are.` : 'No test fits yet, so build back first.'} Do not rush to catch up.`;
  if (g.status === 'unknown') return `Your first test${t ? `, planned for ${md(t.date)},` : ''} shows how far away this is.`;
  if (g.weeks <= 2) return `${g.status === 'there' ? `Your last result supports ${goalName()}.` : `Your last result is about ${pct(g.gap)} short of ${goalName()}.`} Extra training now would only tire you. ${g.race ? 'It is close enough to race for the goal.' : g.status === 'far' ? 'Race at the pace today\'s fitness supports.' : `Start at the pace today's fitness supports, and reach for the goal only if you feel good after ${mi() ? 'mile 10' : 'km 16'}.`}`;
  if (g.status === 'there') return `Your threshold pace already supports ${goalName()}. What is left is distance: steady weeks and long runs up to about ${dist(C.HALF)}.`;
  if (g.status === 'near') return `You need to get about ${pct(g.gap)} faster. That is a realistic gain for ${wk} weeks of steady training.`;
  if (g.status === 'stretch') return `You need to get about ${pct(g.gap)} faster in ${wk} weeks. That is possible, but it takes steady weeks without a long break. Training through pain or illness makes it less likely, not more.`;
  return `This needs you about ${pct(g.gap)} faster in ${wk} weeks, which is more than I would expect. About ${goalPace(easier(g))} is a realistic target from here. Training follows your fitness today, and every test can change this.`;
}
function vGoal() {
  const g = P.goal; if (!g) return head('Goal') + `<div class="pad"><p>${P.race.days < 0 ? 'This plan is finished. Set a new race date to train toward a goal again.' : P.race.finish ? 'There is not enough time before this race to train for a pace safely, so the plan aims for a comfortable finish.' : 'No goal pace set. The plan builds you to race distance and lets your tests set the pace.'}</p><div class="row"><button class="go" data-a="setup">${P.race.finish || P.race.days < 0 ? 'Change the race' : 'Set a goal'}</button></div></div>`;
  const four = sum(st.runs.filter(r => C.diff(today(), r.date) < 28 && r.date <= today()).map(r => r.km)) / 4, peak = Math.max(...P.weeks.filter(w => w.w > 0).map(w => w.plan), 0), top = Math.max(...P.weeks.filter(w => w.w > 0).map(w => w.long), 0), k5 = mi() ? 5 : 3, faster = g.best ? Math.ceil(g.best * 60 / D(C.HALF) / k5) * k5 / 60 * D(C.HALF) : 0;
  return head('Goal', '<button data-a="setup">Change</button>') + `<div class="pad"><div class="stack" style="gap:4px"><h1>${goalName()}</h1><p class="s">${goalClock(g.min)} for ${dist(C.HALF)}${P.race.virtual ? '' : ', ' + md(P.race.date)}</p></div>
  <div class="note"><b>${label(g)}</b><span>${goalSay()}</span>${g.status === 'there' && faster < g.min * 0.985 ? `<div class="row"><button data-goal="${faster}">Aim for ${goalPace(faster)} instead</button></div>` : g.status === 'far' && g.weeks > 2 ? `<div class="row"><button data-goal="${easier(g)}">Aim for ${goalPace(easier(g))} instead</button></div>` : ''}</div>
  <div data-chart="predict" data-all="1"></div>
  ${g.marks.length ? `<div class="stack" style="gap:6px"><h2>Checkpoints</h2><p class="s">What each test should be worth as a 10K time to arrive at the goal. They are tests, not extra races. Pace each one by effort, not by this table. If you fall behind, keep to the plan. Extra running is not the way back.</p><table><thead><tr><th>Date</th><th>10K shape needed</th><th>Yours</th></tr></thead><tbody>${g.marks.map(m => `<tr><td>${md(m.date)}</td><td>${clock(m.tenK * 60)}</td><td>${m.gotTenK ? `<b>${clock(m.gotTenK * 60)}</b>${m.gotTenK <= m.tenK + 0.1 ? ', on track' : ''}` : m.past ? 'No test' : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="stack" style="gap:6px"><h2>What moves it most</h2><ul class="why"><li><b>Weeks that repeat.</b> You average ${dist(four)} a week now.${peak ? ` The plan builds to about ${dist(peak)}.` : ''}</li><li><b>Long runs near race distance.</b>${top ? ` Yours peak at about ${dist(top)}.` : ''} In 556 half marathoners, more than 20 miles a week and a longest run past 13 miles each went with finishing about 4 minutes faster.</li><li><b>Threshold work.</b> It lifts the pace you can hold for an hour, which sets your half marathon pace.</li></ul></div>
  ${g.five ? `<div class="note"><b>You are ready for a fifth run</b><span>Eight steady weeks without a pain flag. One more easy run adds distance without making any run longer. It also costs you a rest day, so go back to four if you feel run down.</span><div class="row"><button class="go" data-five="1">Run five days a week</button></div></div>` : ''}
  <p class="s">How the label is set: runners in a <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC9473708">15 week trial</a> cut their 10K time by 2.9% on a fixed plan and 6.2% on one that adapted, over its last 12 weeks. This uses slower rates than that, because gains shrink over a season, and stretches them to your race date. That part is judgment, not evidence. Newer runners may have more room. Nobody can promise a time.</p></div>`;
}

/* ---------- today ---------- */
const STATE = { go: 'Recovery looks normal', watch: 'One recovery marker is off', reduce: 'Recovery is down, so today is lighter', stop: 'No running today', unknown: 'Check in so today can adjust' };
const lastRun = () => [...st.runs].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : (b.id > a.id ? 1 : -1))[0];
const needsRating = r => r && C.diff(today(), r.date) <= 3 && r.rpe == null && !r.skipRate;
function notes() {
  const n = [], s = st.settings, since = s.backedUp || s.planStart;
  if (!canStore) n.push('<div class="note"><b>This browser will not save anything</b><span class="s">Private browsing blocks storage. Open the app in a normal window before you log a run.</span></div>');
  if (st.full) n.push('<div class="note"><b>This device is out of storage</b><span class="s">New runs and changes are not being saved. Save a backup in Setup, then free up some space.</span></div>');
  if (st.hurt) n.push(`<div class="note"><b>${st.hurt === 'all' ? 'Your saved training could not be read' : 'Part of your saved training was damaged'}</b><span class="s">${st.hurt === 'all' ? 'Restore your last backup.' : 'Everything that could be read is here. Check your latest runs, and restore a backup if something is missing.'}</span></div>`);
  if (s.done && s.seen !== NEWS[0].v) n.push(`<div class="note"><b>What is new</b><span class="s">${esc(NEWS[0].t)}</span><div class="row"><button data-a="seen">OK</button></div></div>`);
  if (s.done && st.runs.length >= 8 && since && C.diff(today(), since) >= 30 && !(s.later && C.diff(today(), s.later) < 14)) n.push(`<div class="note"><b>Save a backup</b><span class="s">Your training lives only on this phone. ${s.backedUp ? `The last backup was ${md(s.backedUp)}.` : 'There is no backup yet.'}</span><div class="row"><button class="go" data-a="backup">Save backup</button><button data-a="later">Later</button></div></div>`);
  return n.join('');
}
let prompt_ = null; addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt_ = e; if (st.loaded && !st.settings.done) draw({ soft: 1 }); });
const installNote = () => installed() ? '' : isIOS ? '<div class="note"><b>Add this to your Home Screen first</b><span class="s">In Safari, tap Share (it may sit under the … button), then Add to Home Screen, and open it from the new icon. Safari can clear a website\'s data after a week without a visit. The Home Screen app keeps its own data, separate from this page.</span></div>' : prompt_ ? '<div class="note"><b>Install the app first</b><span class="s">It opens like any other app and works offline.</span><div class="row"><button data-a="install">Install</button></div></div>' : '';
function vToday() {
  const w = P.today, R = P.ready, done = w.done, r = lastRun(), nx = [...P.week.slice(1)].find(x => x.type !== 'rest') || P.next, kn = R.markers.filter(x => !x.none).length, ok = R.markers.filter(x => !x.none && !x.bad).length;
  const z = P.z[w.main], first = st.heroDone !== w.date + w.type; st.heroDone = w.date + w.type;
  const mini = w.type !== 'rest' && z ? `<div class="mini" data-c="${w.cat}" aria-hidden="true"><div><b class="n">${C.isKey(w) ? paceR(z) || z.feel.split(',')[0] : hrR(z) ? hrR(z) + ' bpm' : z.feel.split(',')[0]}</b><b class="n">${C.isKey(w) ? hrR(z) ? hrR(z) + ' bpm' : '' : paceR(z) ? paceR(z) : ''}</b></div></div>` : '';
  return `${mini}<div class="hero" data-c="${done ? 'rest' : w.cat}">${LANES}<div class="top"><span>${day(w.date, { weekday: 'long', month: 'short', day: 'numeric' })}</span><button class="gear" data-a="setup" aria-label="Setup and devices">${GEAR}</button></div>
  <div class="body"><div><h1>${done ? 'Run logged' : T1(w.title)}</h1><p style="margin-top:4px">${done ? done.map(x => `${dist(x.km)} in ${clock(x.min * 60)}`).join(', ') : w.type === 'rest' ? restSay(w.date) : `${dur(w.min)}, about ${dist(w.km)}${w.sub ? ', ' + esc(w.sub) : ''}`}</p>${done ? '' : targets(w)}</div>${done || w.type === 'rest' ? '<div style="height:26px"></div>' : prof(w, first)}</div></div>
  <div class="pad">${notes()}
  ${needsRating(r) ? `<div class="note"><b>How was ${C.diff(today(), r.date) === 0 ? 'your run' : C.diff(today(), r.date) === 1 ? 'yesterday\'s run' : wd(r.date) + '\'s run'}?</b><span class="s">Three taps, and the next session adjusts.</span><div class="row"><button class="go" data-rate="${esc(r.id)}">Rate it</button><button data-norate="${esc(r.id)}">Not now</button></div></div>` : ''}
  <div><button class="line" data-a="checkin"><b>${R.checked || kn || R.hold ? STATE[R.level] : STATE.unknown}</b><span class="s">${R.hold ? R.hold === 'pain' ? 'Check in when pain is 3 or lower.' : 'Check in when you are well.' : kn ? `${ok} of ${kn} markers normal` : 'Fatigue, soreness, pain. Ten seconds.'}${R.checked || R.hold ? '' : kn ? '. Add how you feel.' : ''}</span></button>
  ${P.goal ? `<button class="line" data-a="goal"><b>Goal ${goalName()}, ${hm(P.goal.min)}</b><span class="s">${label(P.goal)}${P.predict ? `. Today points to ${hm(P.predict.lo)} to ${hm(P.predict.hi)}` : ''}</span></button>` : ''}
  <button class="line" data-a="planTab"><b>${P.race.days > 0 ? `${days(P.race.days)} to ${esc(P.race.name)}` : P.race.days === 0 ? 'Race day' : P.race.virtual ? 'Plan finished' : 'Race finished'}</b><span class="s">${P.phase.w >= 0 ? `Week ${P.phase.number} of ${P.phase.total}, ${P.phase.name} phase${P.race.virtual ? '. No race date set yet.' : ''}` : 'Set the next goal in Setup.'}</span></button></div>
  ${P.notes.length ? `<div class="stack" style="gap:6px"><h3>What changed</h3>${P.notes.map(n => `<p>${say1(n)}</p>`).join('')}</div>` : ''}
  ${done || w.type === 'rest' ? `${nx ? nextCard(nx, 'Next, ' + relL(nx.date)) : ''}${done ? '' : `<div class="stack" style="gap:6px"><h3>Why today is off</h3>${whyList(w)}</div>${stopped(w.date) || nearRace(w.date) ? '' : STRENGTH}`}` : `<div class="stack" style="gap:4px"><p>${say1(w.goal)}</p>${steps(w)}</div><div class="stack" style="gap:6px"><h3>Why this session</h3>${whyList(w)}</div>${lighter(w)}`}
  </div>
  <div class="bar2">${w.type === 'rest' && !done ? '<button data-a="log">Log a run anyway</button>' : done ? '<button data-a="log">Log another run</button>' : `<button class="go" data-a="log">Log this run</button>${st.key ? `<button data-a="sync">${busy.sync ? 'Syncing' : 'Sync watch'}</button>` : '<button data-a="setup">Connect watch</button>'}`}</div>`;
}
const lighter = w => { const mv = C.moveOptions(P, w.date), sw = st.settings.swap?.date === today(); return `<div class="stack" style="gap:8px"><h3>Not today?</h3><div class="row">${sw ? '<button data-swap="">Back to the plan</button>' : (w.type === 'easy' ? '' : '<button data-swap="easy">Easy run</button>') + '<button data-swap="easy" data-min="30">Easy 30 min</button>' + '<button data-swap="recovery">25 min very easy</button><button data-swap="rest">Rest</button>'}${mv.map(d => `<button data-move="${w.date}" data-to="${d}">Move to ${wd(d)}</button>`).join('')}</div></div>`; };
function vCheckin() {
  const c = st.checks.find(x => x.date === today()) || {}, R = P.ready;
  return `<div class="stack"><div class="q"><span>Fatigue <span class="s">1 fresh, 7 exhausted</span></span>${segs('data-chk="fatigue"', [1, 2, 3, 4, 5, 6, 7].map(x => [x, x]), c.fatigue)}</div>
  <div class="q"><span>Muscle soreness <span class="s">1 none, 7 severe</span></span>${segs('data-chk="sore"', [1, 2, 3, 4, 5, 6, 7].map(x => [x, x]), c.sore)}</div>
  <div class="q"><span>Pain in one spot <span class="s">0 to 10</span></span>${segs('data-chk="pain"', [[0, 'None'], [2, '1–3'], [5, '4–6'], [8, '7+']], c.pain)}</div>
  <div class="q"><span>Illness</span>${segs('data-chk="ill"', [['none', 'None'], ['cold', 'Head cold'], ['fever', 'Fever, chest']], c.ill)}</div>
  ${c.pain >= 4 ? '<p class="note">Pain that is sharp, on a bone, worse at night or changes your stride needs a clinician before you run again. This app cannot diagnose it.</p>' : ''}
  <p class="s">Chest pain, fainting or unusual breathlessness: stop and get medical help right away.</p>
  <div><h3>Recovery markers</h3>${R.markers.map(x => `<div class="mk"><span>${x.k}</span><span class="${x.bad ? 'bad' : ''}">${esc(x.v)}${x.bad ? ', off' : ''}</span><span class="s">${esc(x.note)}</span></div>`).join('')}<p class="s" style="margin-top:8px">Two or more off means easy and 25% shorter. One off means go, and stop early if it feels wrong.</p></div></div>`;
}

/* ---------- plan ---------- */
const catVar = c => ({ easy: '--easy', thr: '--thr', spd: '--spd' })[c] || '--line';
function lanes(W) {
  const max = Math.max(75, ...W.days.map(d => d.done ? sum(d.done.map(r => r.min)) : d.min)), sel = st.view?.k === 'session' ? st.view.date : null;
  return `<div class="lanes">${W.days.map(d => { const r = d.done?.[0], m = d.done ? sum(d.done.map(x => x.min)) : d.min, cat = r ? C.catOf(r) : d.cat, label = r ? typeName(r.type) : d.past ? 'No run' : d.type === 'rest' ? 'Rest' : d.title, km = d.done ? sum(d.done.map(x => x.km)) : d.km;
    return `<button data-day="${d.date}" ${r ? `data-run="${esc(r.id)}"` : ''} aria-pressed="${sel === d.date}" style="--c:var(${catVar(cat)})">${m ? `<i style="width:calc((100% - 124px)*${(m / max).toFixed(3)} + 8px)"></i>` : ''}<span class="${d.date === today() ? 'now' : 's'}">${day(d.date, { weekday: 'short' })}</span><span class="${m ? '' : 'off'}">${esc(label)}${r ? ' <span class="s">done</span>' : ''}</span><span class="${m ? '' : 'off'}">${km ? dn(km) : ''}</span></button>`; }).join('')}</div>`;
}
function vPlan() {
  const W = P.weeks[st.wk] || P.weeks[0], doneKm = W.done || 0, total = sum(W.days.map(d => d.done ? sum(d.done.map(r => r.km)) : d.km)), race = P.race;
  const phases = []; for (const w of P.weeks) { if (w.w < 0) continue; const l = phases[phases.length - 1]; if (l?.name === w.phase) { l.end = w.start; l.n++; l.long = Math.max(l.long, w.w ? w.long : 0); } else phases.push({ name: w.phase, start: w.start, end: w.start, n: 1, long: w.w ? w.long : 0 }); }
  return `<div class="pad"><div class="stack" style="gap:4px"><h1>${race.days > 0 ? `${days(race.days)} to ${esc(race.name)}` : race.days === 0 ? 'Race day' : 'The road so far'}</h1><p class="s">${race.virtual ? 'No race date yet, so this assumes 40 weeks. ' : day(race.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) + '. '}<button class="t" data-a="setup" style="min-height:32px;font-size:14px">Change</button></p>${race.finish ? '<p class="note">There is not enough time to build full distance safely, so this plan aims for a comfortable finish with run-walk long runs.</p>' : ''}</div>
  ${P.goal ? `<button class="line" data-a="goal"><b>Goal ${goalName()}, ${hm(P.goal.min)}</b><span class="s">${label(P.goal)}. Checkpoints and what moves it</span></button>` : ''}
  <div data-chart="arc" data-all="1"></div>
  <div class="stack"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><button data-wk="-1" aria-label="Previous week" ${st.wk ? '' : 'disabled'}>‹</button><div style="text-align:center"><h3>${st.wk === 0 ? 'This week' : st.wk === 1 ? 'Next week' : `${md(W.start)} to ${md(C.addDays(W.start, 6))}`}</h3><p class="s">${W.w >= 0 ? `${W.phase}${W.down ? ', lighter week' : ''}${W.test ? W.test === 'tuneup' ? ', 10K tune-up' : ', test week' : ''}` : 'After the race'}. ${st.wk ? dist(total) : `${dn(doneKm)} of ${dist(S().weeks.find(x => x.cur)?.plan || total)} planned`}</p></div><button data-wk="1" aria-label="Next week" ${st.wk < P.weeks.length - 1 ? '' : 'disabled'}>›</button></div>${lanes(W)}${st.wk > 1 ? '<p class="s">A forecast. Every run, test and check-in reshapes it.</p>' : ''}${st.key && !st.wk && P.phase.w >= 0 ? `<div class="row"><button data-a="push">${busy.push ? 'Sending' : WB}</button></div>` : ''}</div>
  ${phases.length ? `<div class="stack"><h2>Phases</h2><div>${phases.map((p, i) => `<div class="ph ${i === 0 ? 'on' : ''}"><i></i><div><h3>${p.name}${i === 0 ? ', now' : ''}</h3><p>${C.PHASE[p.name].purpose}</p><p class="s">${md(p.start)} to ${md(C.addDays(p.end, 6))}, ${p.n} week${p.n > 1 ? 's' : ''}${p.long ? `. Longest run about ${dist(p.long)}` : ''}</p></div></div>`).join('')}</div></div>` : ''}</div>`;
}
function vSession(v) {
  const date = v.date || (st.tab === 'plan' && st.wk ? P.weeks[st.wk].days.find(d => d.type !== 'rest')?.date : P.today.type === 'rest' && !P.today.done ? P.next.date : null) || P.today.date, w = P.weeks.flatMap(x => x.days).find(d => d.date === date) || P.today, isT = date === today(), mv = C.moveOptions(P, date);
  if (w.past) return head(day(date)) + '<div class="pad"><p>No run this day. Nothing to make up.</p></div>';
  if (w.done) return vRun({ id: w.done[0].id });
  return head(isT ? 'Today' : day(date, { weekday: 'long', month: 'short', day: 'numeric' })) + `<div class="hero" data-c="${w.cat}">${LANES}<h1>${T1(w.title)}</h1><p style="margin-top:4px">${w.type === 'rest' ? restSay(w.date) : `${dur(w.min)}, about ${dist(w.km)}`}</p>${targets(w)}${prof(w) || '<div style="height:22px"></div>'}</div><div class="pad">${w.type === 'rest' ? '' : `<div><p>${say1(w.goal)}</p>${steps(w)}</div>`}<div class="stack" style="gap:6px"><h3>Why</h3>${whyList(w)}</div>${w.type !== 'rest' && w.type !== 'race' ? `<div class="row">${st.key && C.diff(date, today()) < 7 ? `<button data-a="push">${busy.push ? 'Sending' : WB}</button>` : ''}${mv.map(d => `<button data-move="${date}" data-to="${d}">Move to ${wd(d)}</button>`).join('')}</div>` : ''}${C.diff(date, today()) > 7 ? '<p class="s">Paces shown are from today\'s fitness. They will move as you do.</p>' : ''}</div>`;
}

/* ---------- progress ---------- */
const rangeSeg = () => segs('data-range', [[28, '4 weeks'], [84, '12 weeks'], [0, 'All']], st.range);
function vProgress() {
  const list = [...st.runs].sort((a, b) => a.date < b.date ? 1 : a.date > b.date ? -1 : 0), sel = st.view?.k === 'chart' ? st.view.kind : wide() && !st.view ? 'ladder' : '';
  return `<div class="pad"><div class="stack"><h1>Progress</h1>${segs('data-seg', [['trends', 'Trends'], ['runs', 'Runs']], st.seg)}</div>
  ${st.seg === 'trends' ? `${rangeSeg()}<div class="tiles">${Charts.KINDS.map(k => `<button data-kind="${k.kind}" aria-pressed="${sel === k.kind}"><span data-chart="${k.kind}" data-size="tile" style="display:block"></span></button>`).join('')}</div><div><button class="line" data-a="zones"><b>Your zones</b><span class="s">Pace, ${st.settings.tread ? 'treadmill speed' : 'speed'} and heart rate for every session</span></button><button class="line" data-a="evidence"><b>Why the plan works this way</b><span class="s">The studies, the Olympic methods, and what is only judgment</span></button></div>`
    : `<div class="row"><button class="go" data-a="log">Log a run</button><button data-a="sync">${busy.sync ? 'Syncing' : 'Sync watch'}</button><button data-a="tcx">Import TCX</button></div><p class="s" data-sync>${syncLine()}</p><div>${list.length ? list.slice(0, 150).map(r => `<button class="line" data-run="${esc(r.id)}"><b><i class="dot ${C.catOf(r)}"></i> ${typeName(r.type)}, ${rel(r.date)}</b><span class="s">${dist(r.km)} in ${clock(r.min * 60)}, ${pace1(r.km * 1000 / r.min / 60)} /${U()}${r.hr ? `, ${Math.round(r.hr)} bpm` : ''}</span></button>`).join('') : '<p>No runs yet. Sync your watch or log your last few by hand, and the plan starts adapting.</p>'}</div>`}</div>`;
}
const vChart = v => { const k = Charts.KINDS.find(x => x.kind === v.kind); return head(esc(k.title)) + `<div class="pad"><p class="s">${esc(k.question)}</p>${rangeSeg()}<div data-chart="${v.kind}"></div></div>`; };
function runSeries(id) { const r = st.runs.find(x => x.id === id); if (!r) return null; const p = C.reps(r, P.f), hit = new Set((p?.laps || []).map(l => l.km + '|' + l.min)); return { run: { type: typeName(r.type), km: r.km, min: r.min, hr: r.hr, tread: r.tread, date: r.date }, target: C.target(P, r), pts: r.pts || [], laps: (r.laps || []).map(l => ({ km: l.km, min: l.min, v: l.km * 1000 / (l.min * 60), hr: l.hr || null, rep: hit.has(l.km + '|' + l.min) })) }; }
function vRun(v) {
  const r = st.runs.find(x => x.id === v.id); if (!r) return head('Run') + '<div class="pad"><p>This run was deleted.</p></div>'; const q = C.review(r, P);
  return head(rel(r.date), `<button data-edit="${esc(r.id)}">Edit</button>`) + `<div class="pad"><div><h1>${typeName(r.type)}</h1><p>${dist(r.km)} in ${clock(r.min * 60)}, ${pace1(q.v)} per ${U()}${r.hr ? `, ${Math.round(r.hr)} bpm` : ''}${r.tread ? ', treadmill' : ''}</p></div>${q.notes.length ? `<div class="stack" style="gap:6px"><h3>Against the target</h3>${q.notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : ''}${rating(r)}<div data-chart="run" data-id="${esc(r.id)}"></div></div>`;
}
// Quick rating. The next session reacts as soon as a value is tapped.
function rating(r) {
  const key = C.S[r.type]?.levels && C.S[r.type].kind === 'key' && r.type !== 'test';
  return `<div class="stack"><div class="q"><span>Effort <span class="s">1 to 10. Easy runs should be about 3.</span></span>${segs(`data-rr="rpe" data-id="${esc(r.id)}"`, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(x => [x, x]), r.rpe, 'w5')}</div>${key ? `<div class="q"><span>Reps finished</span>${segs(`data-rr="done" data-id="${esc(r.id)}"`, [[100, 'All'], [90, 'Most'], [60, 'Under 80%']], r.done)}</div>` : ''}<div class="q"><span>Pain during or after <span class="s">0 to 10</span></span>${segs(`data-rr="pain" data-id="${esc(r.id)}"`, [[0, 'None'], [2, '1–3'], [5, '4–6'], [8, '7+']], r.pain)}</div></div>`;
}
function vDebrief(v) {
  const r = st.runs.find(x => x.id === v.id); if (!r) return vSession({}); const q = C.review(r, P), nx = P.week.find(x => x.type !== 'rest' && !x.done) || P.next, latest = lastRun()?.id === r.id;
  return head('How it went') + `<div class="pad"><div><h1>${typeName(r.type)}, ${relL(r.date)}</h1><p>${dist(r.km)} in ${clock(r.min * 60)}, ${pace1(q.v)} per ${U()}${r.hr ? `, ${Math.round(r.hr)} bpm` : ''}</p></div>
  ${rating(r)}${q.notes.length ? `<div class="stack" style="gap:6px"><h3>Against the target</h3>${q.notes.map(n => `<p>${esc(n)}</p>`).join('')}</div>` : ''}
  ${latest && P.notes.length ? `<div class="stack" style="gap:6px"><h3>What changes</h3>${P.notes.map(n => `<p>${say1(n)}</p>`).join('')}</div>` : ''}<div class="stack" style="gap:8px"><h3>Next session</h3>${nextCard(nx)}<p class="s">${say1(nx?.why[0] || '')}</p></div><div class="row"><button data-run="${esc(r.id)}">Charts and splits</button><button data-edit="${esc(r.id)}">Edit run</button></div></div>`;
}
const GROUPS = [['Easy', ['easy', 'strides', 'recovery', 'long', 'longhm']], ['Hard', ['sub', 'threshold', 'tempo', 'hm', 'hills', 'short', 'vo2', 'sharp']], ['Test or race', ['test', 'tuneup', 'race']]];
function vLog() {
  const f = st.draft || {}, w = P.today, t = f.type || (w.type === 'rest' ? 'easy' : w.type), T = f.id ? f.tread : st.settings.tread;
  return head(f.id ? 'Edit run' : 'Log a run') + `<div class="pad">${f.id ? '' : `<div class="row"><button data-a="sync">${busy.sync ? 'Syncing' : 'Sync watch'}</button><button data-a="tcx">Import TCX</button></div><p class="s" data-sync>${syncLine()}</p>`}
  <form class="stack" id="logf"><div class="two"><label>Type<select id="l-type">${GROUPS.map(([g, a]) => `<optgroup label="${g}">${a.map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${typeName(x)}</option>`).join('')}</optgroup>`).join('')}</select></label><label>Date<input type="date" id="l-date" max="${today()}" value="${esc(f.date || today())}"></label></div>
  <div class="two"><label>Whole run (${U()})<input id="l-dist" inputmode="decimal" required value="${f.km ? D(f.km).toFixed(2) : ''}"></label><label>Whole time<input id="l-time" placeholder="45:30" required value="${f.min ? clock(f.min * 60) : ''}"></label></div>
  <div class="stack" id="testbox" ${['test', 'tuneup'].includes(t) ? '' : 'hidden'}><p class="s">Only the hard part, without warm-up and cool-down. This sets your paces. On a treadmill, use the distance on its display, because the watch only estimates it.</p><div class="two"><label>Hard part (${U()})<input id="l-tkm" inputmode="decimal" value="${f.testKm ? D(f.testKm).toFixed(2) : ''}"></label><label>Its time<input id="l-tmin" placeholder="20:00" value="${f.testMin ? clock(f.testMin * 60) : ''}"></label></div><label>Average heart rate, last 20 minutes<input id="l-thr" inputmode="numeric" value="${esc(f.testHr || '')}"></label></div>
  <div class="two"><label>Average heart rate<input id="l-hr" inputmode="numeric" value="${esc(f.hr || '')}"></label><label>Highest heart rate<input id="l-max" inputmode="numeric" value="${esc(f.maxhr || '')}"></label></div>
  <label class="chk"><input type="checkbox" id="l-tread" ${T ? 'checked' : ''}><span>On a treadmill</span></label><label class="chk"><input type="checkbox" id="l-hot" ${f.temp > 24 ? 'checked' : ''}><span>Hot, above 75°F (24°C)</span></label>
  <div class="row"><button class="go">${f.id ? 'Save changes' : 'Save run'}</button>${f.id ? `<button type="button" data-a="delrun">Delete run</button>` : ''}</div></form></div>`;
}
function vZones() {
  const { f, z } = P, rows = ['recovery', 'easy', 'hm', 'sub', 'tempo', 'threshold', 'vo2', 'short'];
  return head('Your zones') + `<div class="pad">${f.lt2v ? `<div><p class="s">Threshold pace, from ${esc(f.paceSrc)}${f.paceDate > '2001' ? ', ' + md(f.paceDate) : ''}</p><p class="n" style="font-size:44px">${pace1(f.lt2v)} <span style="font-size:22px">per ${U()}</span></p>${P.predict ? `<p>Half marathon range today: <b>${hm(P.predict.lo)} to ${hm(P.predict.hi)}</b></p>` : ''}</div>` : '<p>There is no pace anchor yet. The plan includes a 20 minute test, or add a recent hard effort in Setup.</p>'}
  <table><thead><tr><th>Zone</th><th>Pace /${U()}</th><th>${mph()}</th><th>bpm</th></tr></thead><tbody>${rows.map(k => `<tr><td><i class="dot ${z[k].cat}"></i> ${({ easy: 'Easy, zone 2', hm: 'Half marathon', vo2: 'Long reps', short: 'Short reps', sub: 'Sub-threshold' })[k] || z[k].name}</td><td>${paceR(z[k]) || 'By feel'}</td><td>${beltR(z[k]) || ''}</td><td>${hrR(z[k]) || (z[k].hr === null && f.lt2hr ? 'Ignore' : 'By feel')}</td></tr>`).join('')}</tbody></table>
  <p class="s">${f.hrSrc ? `Heart rate comes from ${f.hrSrc} and could be off by about ${f.hrErr} bpm.${f.hrErr > 6 ? ' The 30 minute test narrows that.' : ''}` : 'Add your age or max heart rate in Setup for heart rate targets.'}${f.personal ? ` Easy pace is fitted to your last ${f.personal} easy runs.` : ''} If you cannot speak in full sentences, you are above zone 2, whatever the watch says. On short reps heart rate lags, so pace leads.</p></div>`;
}
const EV = [
  ['Long runs grow by 10% at most', 'In 5,205 runners, one run 10 to 30% longer than the longest of the past 30 days came with a 64% higher injury rate.', 'Frandsen 2025', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12421110'],
  ['Weekly distance and long runs matter for the half', 'Among 556 half marathoners, those running over 20 miles a week finished about 4 minutes faster than those at 12 to 20. A longest run over 13 miles went with a similar gap. These are associations, not promises.', 'Fokkema 2020', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7496388'],
  ['Two threshold sessions for each speed session', 'Across 13 studies and 348 athletes, polarized and pyramidal training tied overall. Recreational athletes may gain more VO2max from pyramidal.', 'Rosenblat 2025', 'https://www.stir.ac.uk/research/hub/publication/2095779'],
  ['Zone 2 is the base, not the magic', 'It is not uniquely good for mitochondria. It earns its place because you can repeat it often.', 'Storoschuk 2025', 'https://pubmed.ncbi.nlm.nih.gov/40560504/'],
  ['Results and recovery can overrule the plan', 'Over the last 12 weeks of a 15 week trial, runners whose load followed HRV, feel, and heart rate at pace cut 10K time by 6.2%, against 2.9% on a fixed plan. Only 30 runners. The goal label is judged against slower rates than these.', 'Nuuttila 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9473708'],
  ['Zones sit on two thresholds', 'In 165 recreational runners they averaged 81% and 91% of max heart rate, with misses of 3 to 7 bpm.', 'Nuuttila 2025', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12354492/'],
  ['The taper cuts distance, not effort', 'Cutting volume 41 to 60% while holding intensity improved time trials.', 'Wang 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10171681/'],
  ['Strength helps late in a run', 'Ten weeks of strength work, twice a week, protected running economy after 90 minutes in 28 trained men.', 'Zanini 2025, abstract', 'https://doi.org/10.1249/MSS.0000000000003685']];
const OLY = [['Mostly easy running', 'World-class distance runners keep at least 80% of their volume easy.', 'Same share for you.'], ['Threshold under control', 'Norwegian-style training stacks 3 to 4 threshold sessions a week, checked by blood lactate, sometimes two in a day.', 'One or two single sessions with short rests, held by pace, heart rate and feel. No controlled trial has tested the method.'], ['Hard days hard, easy days easy', 'Olympic coaches group hard work into 2 or 3 key days.', 'One key day a week, then two once your body has shown it can absorb them.'], ['Huge volume', '80 to 135 miles a week over 11 to 14 runs, after years of build-up.', 'Not copied. It is the likeliest way to get you hurt.'], ['Long runs', 'Often 19 to 25 miles for marathoners.', 'Scaled by time: up to 2h 45m near race day.']];
const vEvidence = () => head('Why it works this way') + `<div class="pad"><div><h2>From Olympic training</h2>${OLY.map(([h, a, b]) => `<div class="ev"><h3>${h}</h3><p>${a}</p><p><b>Here:</b> ${b}</p></div>`).join('')}<p class="s" style="margin-top:10px">Sources: <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC8975965">Haugen 2022</a>, <a href="https://pmc.ncbi.nlm.nih.gov/articles/PMC10000870/">Casado 2023</a>, <a href="https://link.springer.com/10.1007/s40279-024-02067-4">Tønnessen 2024</a>.</p></div><div><h2>From research on runners like you</h2>${EV.map(([h, t, s, u]) => `<div class="ev"><h3>${h}</h3><p>${t}</p><a class="s" href="${u}">${s}</a></div>`).join('')}</div><div class="ev"><h3>Coaching judgment, not proof</h3><p>Phase lengths, how reps step up, a lighter week every fourth, the 48 hours between hard days, the 3 of 10 pain limit, heat, fuelling and sleep cut-offs. These are common practice. No trial shows these exact numbers are best.</p></div></div>`;

/* ---------- coach: answers worked out from the runner's own plan and results ---------- */
function answers() {
  const w = P.today, z = P.z, g = P.goal, rest = w.type === 'rest', p = t => `<p>${t}</p>`, top = z.easy.hr?.[1], e = [...st.runs].filter(r => C.catOf(r) === 'easy').sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 5), eh = e.filter(r => r.hr), over = top ? eh.filter(r => r.hr > top + 2).length : 0;
  const nx = P.week.find(x => x.type !== 'rest' && !x.done) || P.next, rp = z.hm.goal && !g.race ? C.Z.hm.v.map(x => x * P.f.lt2v) : z.hm.v, wk = P.weeks[0];
  return [
    ['today', w.done ? 'What happens next?' : rest ? 'What should I do today?' : 'How do I run today\'s session?', () => w.done ? p('Today is logged.') + nextCard(nx) + p(say1(nx?.why[0] || '')) : rest ? whyList(w) + (stopped(w.date) ? '' : p(`A walk${nearRace(w.date) ? ' or some mobility' : ', some mobility or the optional strength work'} is fine. Extra running is not a bonus today.`)) : p(say1(w.goal)) + steps(w) + p(w.type === 'race' ? `Hold back for the first ${mi() ? '3 miles' : '5 km'}, even if it feels too easy.` : C.isKey(w) ? w.blocks.some(b => b.label === 'Rep 1') ? 'Start the first rep at the slow end. If the last rep is slower than the first, you went out too hard.' : 'Start the hard part a little slower than feels right. If you fade before the end, you went out too hard.' : 'If you cannot speak in full sentences, slow down or walk. Pace does not matter today.')],
    g && ['track', `Am I on track for ${goalName()}?`, () => p(`<b>${label(g)}.</b> ${goalSay()}`) + (P.predict ? p(`Today your training points to ${hm(P.predict.lo)} to ${hm(P.predict.hi)}. The goal is ${hm(g.min)}.`) : '') + (g.marks.find(m => !m.past && !m.got) ? (m => p(`Next checkpoint: ${md(m.date)}, a test worth about ${clock(m.tenK * 60)} for 10K. Pace it by effort, not by that number.`))(g.marks.find(m => !m.past && !m.got)) : '') + '<div class="row"><button data-a="goal">See the goal page</button></div>'],
    ['short', 'I only have 30 minutes', () => w.done || rest ? p('Nothing needs squeezing in today.') : w.type === 'race' ? p('Today is race day, so there is no short version.') : p(C.isKey(w) ? 'Do not rush a hard session. Run 30 minutes easy, or move it to a free day below.' : w.min > 34 ? 'Thirty easy minutes still counts. The rest of the week adjusts, and nothing gets added later to make up for it.' : 'Today already fits.') + lighter(w)],
    ['easy', 'Are my easy runs too hard?', () => !top || eh.length < 2 ? p('There is not enough heart rate data to say yet. Use the talk test: full sentences mean easy, short phrases mean too hard.') : p(over === 0 ? `No. Your last ${eh.length} averaged ${Math.round(C.mean(eh.map(r => r.hr)))} bpm, and your limit is ${top}.` : `${over} of your last ${eh.length} went over your limit of ${top} bpm. Slow down until you are under it, even if that means walking.`) + (over > 1 ? p('If you could talk in full sentences the whole way, the max heart rate on file is probably too low. Check it in Setup.') : '')],
    ['missed', 'I missed a run', () => p('Let it go. Running extra to catch up is how people get hurt, so missed days are never added back.') + (P.notes.length ? P.notes.map(n => p(say1(n))).join('') : p('The rest of this week stands as shown.')) + p(`Next up: ${esc(nx?.title || 'rest')}, ${relL(nx?.date || today())}.`)],
    ['hurt', 'Something hurts', () => p('Up to 3 of 10 that settles within a day: run easy, and stop if it climbs. At 4 or more, or if it changes your stride, rest.') + p('Pain on a bone, at night, or that sharpens as you run needs a clinician before you run again. This app cannot diagnose it.') + '<div class="row"><button class="go" data-a="checkin">Log it in the check-in</button></div>'],
    ['race', 'What pace do I race at?', () => P.weeks.some(q => q.days.some(d => d.type === 'race' && d.main === 'easy')) ? p('Easy pace. Your recent long runs are too short to race this distance safely, so run 9 minutes and walk 1 from the start.') : rp ? p(`${g?.race ? 'Your goal pace, which today\'s fitness supports:' : 'On today\'s fitness,'} ${paceN(rp[1])} to ${paceN(rp[0])} per ${U()}.${!g || g.race || ['there', 'stale', 'done'].includes(g.status) ? '' : rp[1] >= g.v ? ` ${goalName()} is the fast end of that, so reach for it only after ${mi() ? 'mile 10' : 'km 16'}.` : ` That is short of ${goalName()} for now.`}`) + (g?.status === 'stale' ? p(`That pace comes from before your ${g.off} days off, so treat it as too fast until you test again.`) : '') + p(`Hold the slow end for the first ${mi() ? '3 miles' : '5 km'}, settle in, and use what is left after ${mi() ? 'mile 10' : 'km 16'}.${P.race.days > 28 ? ' The 10K tune-up about five weeks out sets the final number.' : ''}`) : p('There is no pace on file yet. Your first test sets it.')],
    ['fuel', 'What do I eat on long runs?', () => p('Under 90 minutes: water and a normal meal beforehand are enough.') + p('Over 90 minutes: 30 to 60 g of carbohydrate an hour, which is one or two gels. Practice it on long runs so race day holds no surprises.') + p('This is common practice. Your stomach has the final say.')]
  ].filter(Boolean);
}
function vCoach() {
  const A = answers();
  return `<div class="pad"><div class="stack" style="gap:4px"><h1>Ask the coach</h1><p class="s">Answers come from your own plan, runs and check-ins, worked out on this phone.</p></div>
  <div>${A.map(([k, q, a]) => `<div class="qa"><button class="line" data-ask="${k}" aria-expanded="${st.ask === k}"><b>${esc(q)}</b></button>${st.ask === k ? `<div class="stack ans">${a()}</div>` : ''}</div>`).join('')}</div>
  <div class="note"><b>Something else?</b><span class="s">Copy your plan and recent runs, then paste them into Claude or another assistant with your question. The free versions work for this. It includes your recent runs and check-in, so only paste it somewhere you trust.</span><div class="row"><button data-a="brief">Copy my training</button></div></div>
  <p class="s">Not a doctor. Chest pain, fainting or unusual breathlessness: stop and get medical help right away.</p></div>`;
}
function brief() {
  const w = x => `${x.date} ${wd(x.date)}: ${x.type === 'rest' ? 'Rest' : `${x.title}, ${Math.round(x.min)} min, ${dist(x.km)}${paceR(P.z[x.main]) ? `, ${paceR(P.z[x.main])} per ${U()}` : ''}${hrR(P.z[x.main]) ? `, ${hrR(P.z[x.main])} bpm` : ''}`}`;
  return `You are an experienced running coach. Here is my half marathon training. Explain and advise in plain words, and never suggest something harder, faster or longer than the plan shows. For pain above 3 of 10 tell me to rest and see a clinician.

Race: ${P.race.name}, ${P.race.date}, ${P.race.days < 0 ? 'finished' : days(P.race.days) + ' away'}.${P.goal ? ` Goal ${goalName()} (${goalClock(P.goal.min)}). ${label(P.goal)}.` : ''}
Now: week ${P.phase.number} of ${P.phase.total}, ${P.phase.name} phase. Threshold pace ${P.f.lt2v ? pace1(P.f.lt2v) + ' per ' + U() : 'not known yet'}. ${P.predict ? `Half marathon range today ${hm(P.predict.lo)} to ${hm(P.predict.hi)}.` : ''}
Longest run in 30 days: ${dist(P.longest || 0)}. Readiness: ${STATE[P.ready.level]}.${P.notes.length ? '\nRecent changes: ' + P.notes.join(' ') : ''}

Next 7 days:
${P.week.map(w).join('\n')}

Recent runs:
${[...st.runs].sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 14).map(r => `${r.date}: ${typeName(r.type)}, ${dist(r.km)} in ${clock(r.min * 60)}${r.hr ? `, ${Math.round(r.hr)} bpm` : ''}${r.rpe ? `, effort ${r.rpe} of 10` : ''}${r.pain ? `, pain ${r.pain}` : ''}`).join('\n') || 'None yet'}

My question: `;
}
const copyText = (t, done) => navigator.clipboard?.writeText ? navigator.clipboard.writeText(t).then(() => toast(done), () => toast('Copying was blocked here.')) : toast('Copying is not available here.');

/* ---------- first run and setup ---------- */
const syncLine = () => esc(st.sync || (st.settings.lastSync ? `Last synced ${new Date(st.settings.lastSync).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}.` : ''));
const RACE = { date: '2027-10-03', name: "Rock 'n' Roll San Jose" };   // offered to new runners, and they can change it
function vStart() {
  const s = { raceDate: C.diff(RACE.date, today()) >= 14 ? RACE.date : null, raceName: C.diff(RACE.date, today()) >= 14 ? RACE.name : null, goalMin: 9 * C.HALF / C.KM_MI, ...st.settings }, n = v => v ? esc(v) : '', L = st.runs.filter(r => C.diff(today(), r.date) <= 30).map(r => r.km), far = s.longestKm || Math.max(0, ...L);
  return `<div class="hero" data-c="easy">${LANES}<h1 style="padding-top:8px;max-width:14ch">From today to a strong half marathon</h1><p style="padding:8px 0 24px;max-width:42ch">These answers set your first paces and the road to race day. Leave any blank and that part starts by feel.</p></div>
  <form class="pad" id="start">${notes()}${installNote()}<div class="stack"><h3>The race</h3><div class="two"><label>Date<input id="s-race" type="date" min="${C.addDays(today(), 14)}" value="${n(s.raceDate)}"></label><label>Name<input id="s-name" maxlength="40" placeholder="Optional" value="${n(s.raceName)}"></label></div><label>Goal pace per ${mi() ? 'mile' : 'km'}<input id="s-goal" placeholder="${mi() ? '9:00' : '5:35'}" value="${s.goalMin ? goalPace(s.goalMin) : ''}"></label><p class="s">${mi() ? '9:00 a mile is 1:58' : '5:35 a km is 1:58'} for the half. The plan tells you how realistic it is. Leave it blank to just finish well.</p></div>
  <div class="stack"><h3>Your running now</h3><div class="two"><label>Longest run, last 30 days (${U()})<input id="s-long" inputmode="decimal" value="${far ? D(far).toFixed(1) : ''}"></label><label>Usual week (${U()})<input id="s-week" inputmode="decimal" placeholder="Total" value="${s.weekKm ? D(s.weekKm).toFixed(0) : ''}"></label></div><div class="two"><label>Runs a week from now on<select id="s-runs">${[3, 4, 5].map(x => `<option ${x === s.runs ? 'selected' : ''}>${x}</option>`).join('')}</select></label><label>Mostly on<select id="s-tread"><option value="">Roads or trails</option><option value="1" ${s.tread ? 'selected' : ''}>A treadmill</option></select></label></div><p class="s">New to running? Put 0 for your longest run, or leave it blank. The plan then starts with run-walk.</p></div>
  <div class="stack"><h3>A recent hard effort</h3><div class="two"><label>Distance (${U()})<input id="s-dist" inputmode="decimal" placeholder="${mi() ? '6.2' : '10'}"></label><label>Time<input id="s-time" placeholder="1:02:30"></label></div><p class="s">A race, or a run where you gave nearly everything. An easy 10K would set your paces too slow. Skip it and the plan schedules a test.</p></div>
  <div class="stack"><h3>Your heart</h3><div class="two"><label>Age<input id="s-age" inputmode="numeric"></label><label>Highest heart rate seen<input id="s-max" inputmode="numeric" placeholder="Optional"></label></div></div>
  <div class="row"><button class="go">Build my plan</button><button type="button" data-a="setup">${st.key && !st.keyBad && st.settings.lastSync ? 'Watch connected' : 'Connect my watch'}</button><button type="button" data-a="restore">Restore a backup</button><button type="button" class="t" data-a="units">Use ${mi() ? 'kilometers' : 'miles'}</button></div><p class="s" data-sync>${syncLine()}</p><p class="s">No account and no cost. Everything you enter stays on this phone.</p></form>`;
}
function vSetup() {
  const s = st.settings, sel = (id, k, o) => `<select id="${id}" data-set="${k}">${o.map(([v, l]) => `<option value="${v}" ${String(s[k] ?? '') === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`, last = [...st.days].filter(d => d.src === 'fitbit').sort((a, b) => a.date < b.date ? 1 : -1)[0];
  return head('Setup') + `<div class="pad"><div class="dev"><h3>COROS watch</h3><p>Your watch reaches this app through <a href="https://intervals.icu" target="_blank" rel="noopener">intervals.icu</a>, a free training site that links to COROS. It brings in runs, laps, heart rate, sleep and HRV, and sends workouts back.</p>${st.key && !st.keyBad ? `<div class="row"><button class="go" data-a="sync" ${busy.sync ? 'disabled' : ''}>${busy.sync ? 'Syncing' : 'Sync now'}</button><button data-a="push" ${busy.push || !s.done ? 'disabled' : ''}>${busy.push ? 'Sending' : WB}</button></div><p class="s" data-sync role="status">${syncLine()}</p><label class="chk"><input type="checkbox" id="c-auto" data-set="auto" ${s.auto ? 'checked' : ''}><span>Sync when I open the app</span></label><label class="chk"><input type="checkbox" id="c-push" data-set="autoPush" ${s.autoPush ? 'checked' : ''}><span>Keep the next 7 days on my watch up to date</span></label><p class="s">Only workouts named “Run coach” are ever changed or removed.</p><div><button data-a="forget">Disconnect</button></div>`
    : `<ol class="why"><li>Make a free account at <a href="https://intervals.icu" target="_blank" rel="noopener">intervals.icu</a>.</li><li>In its Settings, find COROS and connect it. Turn on the wellness data (sleep, resting heart rate, HRV) and planned workout upload.</li><li>Near the bottom of Settings, under Developer Settings, create an API key. Paste it here.</li></ol><form class="stack" id="keyf"><label>API key<input id="k-key" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"></label><div><button class="go">Connect</button></div></form><p class="s" data-sync role="status">${syncLine()}</p><p class="s">The key stays on this phone, goes only to intervals.icu, and is left out of backups. Anyone who has it can read and change your intervals.icu account, so do not text it to anyone.</p>`}</div>
  <div class="dev"><h3>Fitbit Air</h3><p>Google has no free link that a web app like this can use, so type last night's numbers. The Health Sync app can send them to intervals.icu instead, but it charges after a short trial.</p>
  <details><summary>Type last night's numbers</summary><form class="stack" id="dayf"><div class="two"><label>HRV (ms)<input id="d-hrv" inputmode="decimal"></label><label>Resting heart rate<input id="d-rhr" inputmode="numeric"></label></div><div class="two"><label>Sleep (h:mm)<input id="d-sleep" placeholder="7:20"></label><label>Night ending<input id="d-date" type="date" max="${today()}" value="${today()}"></label></div><div><button>Save numbers</button></div></form></details>${last ? `<p class="s">Last night on file: ${day(last.date)}${last.hrv ? `, HRV ${Math.round(last.hrv)}` : ''}${last.rhr ? `, resting ${Math.round(last.rhr)}` : ''}.</p>` : ''}</div>
  <label>Recovery numbers come from${sel('c-src', 'recoverySrc', [['coros', 'COROS, worn overnight, syncs by itself'], ['fitbit', 'Fitbit Air, typed or by Health Sync']])}</label><p class="s" style="margin-top:-14px">The two measure HRV differently, so pick one. With Fitbit chosen, turn off wellness data from COROS at intervals.icu, or its numbers fill the nights you do not type.</p>
  ${!s.done ? '' : `<h2>Goal and week</h2><label>Goal pace per ${mi() ? 'mile' : 'km'}<input id="c-goal" data-set="goalMin" placeholder="Blank to just finish well" value="${s.goalMin ? goalPace(s.goalMin) : ''}"></label>${s.goalMin ? `<p class="s" style="margin-top:-14px">${goalClock(s.goalMin)} for the half marathon.</p>` : ''}<div class="two"><label>Race date<input type="date" id="c-race" data-set="raceDate" value="${esc(s.raceDate || '')}"></label><label>Race name<input id="c-name" data-set="raceName" maxlength="40" value="${esc(s.raceName || '')}"></label></div><div class="two"><label>Runs a week${sel('c-runs', 'runs', [[3, 3], [4, 4], [5, 5]])}</label><label>Long run day${sel('c-long', 'longDay', ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((x, i) => [i, x]))}</label></div><div class="two"><label>Units${sel('c-units', 'units', [['mi', 'Miles'], ['km', 'Kilometers']])}</label><label>Mostly on${sel('c-tread', 'tread', [['', 'Roads or trails'], ['true', 'A treadmill']])}</label></div>
  <h2>Your numbers</h2><div class="two"><label>Hard effort (${U()})<input id="c-ed" data-set="effortKm" inputmode="decimal" value="${s.effortKm ? D(s.effortKm).toFixed(2) : ''}"></label><label>Its time<input id="c-et" data-set="effortMin" value="${s.effortMin ? clock(s.effortMin * 60) : ''}"></label></div><div class="two"><label>Max heart rate<input id="c-max" data-set="hrmax" inputmode="numeric" value="${esc(s.hrmax || '')}"></label><label>Threshold heart rate<input id="c-lt" data-set="lthr" inputmode="numeric" value="${esc(s.lthr || '')}"></label></div><div class="two"><label>Age<input id="c-age" data-set="age" inputmode="numeric" value="${esc(s.age || '')}"></label><label>Threshold averages for${sel('c-sex', 'sex', [['x', 'Everyone'], ['m', 'Men'], ['f', 'Women']])}</label></div>`}
  <h2>Your data</h2><p class="s">Everything is stored on this phone only. Nobody else can see it, and nobody can recover it for you, so save a backup now and then.${s.backedUp ? ` Last backup ${md(s.backedUp)}.` : ''}</p><div class="row"><button data-a="backup">Save backup</button><button data-a="restore">Restore</button><button data-a="wipe">Delete all data</button></div>
  <h2>Help</h2><p class="s">If something looks wrong, copy a report and send it to whoever shared this app with you. It has the version, your device and recent error messages, and none of your training.</p><div class="row"><button data-a="report">Copy problem report</button></div><details><summary>Version ${C.VERSION}, ${day(NEWS[0].d, { month: 'long', day: 'numeric', year: 'numeric' })}</summary><ul class="why">${NEWS.map(x => `<li>${x.v}, ${md(x.d)}: ${esc(x.t)}</li>`).join('')}</ul></details></div>`;
}
const detail = v => ({ side: () => head('This week') + `<div class="pad">${lanes(P.weeks[0])}<div class="stack"><h2>Morning check-in</h2>${vCheckin()}</div></div>`, checkin: () => head('Morning check-in') + `<div class="pad">${vCheckin()}</div>`, session: () => vSession(v), chart: () => vChart(v), run: () => vRun(v), debrief: () => vDebrief(v), log: vLog, zones: vZones, evidence: vEvidence, setup: vSetup, goal: vGoal })[v.k]();

/* ---------- saving runs and nights ---------- */
const saveDay = o => { const id = o.src + '-' + o.date, old = st.days.find(d => d.id === id) || {}, n = old.own && !o.own ? { ...clean(o), ...old } : { ...old, ...clean(o), id }; if (JSON.stringify(n) !== JSON.stringify(old)) put('days', n); };
const okRun = r => /^\d{4}-\d\d-\d\d$/.test(r.date) && r.date <= today() && r.km > .3 && r.km < 100 && r.min > 3 && r.min < 900 && r.km / r.min < .45;
function fresh(r) {   // attach the planned session and its level
  const T = calc().today, pl = st.settings.hist?.days?.[r.date] || (r.date === T.date && !T.done && T.type !== 'rest' ? [T.type, T.level, T.km] : null), g = r.type ? { type: r.type } : C.guessType(r, P, pl); r.type = g.type; r.level ??= g.level || (pl && pl[0] === r.type ? pl[1] : calc().levels[r.type]) || 1; const lv = C.S[r.type].levels?.[r.level - 1]; if (r.work == null && Array.isArray(lv)) r.work = lv[0] * lv[1]; return r;
}
function importRun(r) {
  r = { ...r, km: num(r.km), min: num(r.min), hr: r.hr > 60 && r.hr < 225 ? Math.round(r.hr) : null, maxhr: r.maxhr > 60 && r.maxhr < 230 ? Math.round(r.maxhr) : null }; if (!okRun(r) || st.settings.gone?.includes(r.id)) return null; calc();
  const mm = t => t.slice(0, 2) * 60 + +t.slice(3), other = x => x.rid && r.rid && x.at && r.at && Math.abs(mm(x.at) - mm(r.at)) > 30;   // two watch runs that started apart are two runs
  const old = st.runs.find(x => x.id === r.id) || r.rid && st.runs.find(x => x.rid === r.rid) || st.runs.find(x => !other(x) && C.sameRun(x, r));
  if (old) { const W = x => x === 'watch' || x === 'coros', better = W(r.src) || !W(old.src), n = { ...old, hr: better ? r.hr || old.hr : old.hr || r.hr, maxhr: better ? r.maxhr || old.maxhr : old.maxhr || r.maxhr, pts: old.pts?.length ? old.pts : r.pts, laps: old.laps?.length ? old.laps : r.laps }; const keep = old.fixed || old.src === 'manual' && old.tread; if (better) Object.assign(n, { ...(keep ? { fixed: true } : { km: r.km, min: r.min }), src: r.src, rid: r.rid || old.rid, at: r.at || old.at }); if (JSON.stringify(clean(n)) !== JSON.stringify(old)) put('runs', n); return null; }
  r.tread = !!r.tread; fresh(r); put('runs', r); return r;
}

/* ---------- watch, through intervals.icu ---------- */
const ERR = { key: 'intervals.icu did not accept that key. Copy it again, or create a new one there, and paste it in Setup.', offline: 'You are offline. The plan still works, and it syncs when you are back.', network: 'intervals.icu could not be reached. Try again in a few minutes.', rate: 'Too many requests. Wait fifteen minutes and try again.', server: 'intervals.icu is having trouble. Try again later.', refused: 'intervals.icu did not accept that. If it keeps happening, copy a problem report in Setup.', missing: 'intervals.icu no longer has what the app asked for. Copy a problem report in Setup.', shape: 'intervals.icu answered in a new format. Copy a problem report in Setup.' };
const say = m => { st.sync = m; document.querySelectorAll('[data-sync]').forEach(e => e.textContent = m); }, errOf = e => { if (e?.code === 'key') st.keyBad = true; if (!ERR[e?.code]) note(e); else if (!['offline', 'key'].includes(e.code)) note('sync ' + e.code + ' ' + (e.status || '')); return ERR[e?.code] || 'The sync did not finish. Try again.'; };
async function sync(auto) {
  if (busy.sync) return; if (!st.key) { if (!auto) open({ k: 'setup' }); return; }
  busy.sync = 1; draw({ soft: 1 }); say('Reading your watch data'); let newest = null, okd = false; const e0 = era, gone = () => { if (era !== e0) throw { code: 'gone' }; };
  try {
    const t = today(), s = st.settings, first = !s.lastSync, from = C.addDays(t, -(first ? 60 : C.clamp(C.diff(t, C.iso(new Date(s.lastSync))) + 3, 14, 90))), x = await Watch.read(st.key, from, t); gone(); let n = 0, nd = 0;
    batch(() => { for (const r of x.runs) { const a = importRun(r); if (a) { n++; newest = a; } } for (const d of x.nights || []) if (d.date <= t) { saveDay({ src: s.recoverySrc, ...d }); nd++; } });
    // Laps and samples come run by run. Newest first, and older gaps fill in over later syncs.
    const need = st.runs.filter(r => r.rid && !r.det && C.diff(t, r.date) <= 60).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, first ? 10 : 6); let i = 0;
    for (const r of need) { say(`Reading run ${++i} of ${need.length}`); try { const d = await Watch.detail(st.key, r.rid); gone(); const cur = st.runs.find(q => q.id === r.id); if (cur) put('runs', { ...cur, laps: cur.laps?.length ? cur.laps : d.laps, pts: cur.pts?.length ? cur.pts : d.pts, det: 1 }); } catch (e) { if (['key', 'gone'].includes(e.code)) throw e; note('detail ' + (e.code || e)); break; } }
    gone(); set({ lastSync: Date.now(), ...(st.settings.auto == null ? { auto: true } : {}), ...(x.lthr ? { watchLthr: x.lthr } : {}) }); okd = true;
    st.sync = `${n || 'No'} new run${n === 1 ? '' : 's'}, ${nd} night${nd === 1 ? '' : 's'} of recovery data.${x.nights ? '' : ' Recovery data did not come back.'}${x.hidden ? ` ${x.hidden} came through Strava, which hides them from other apps. Connect COROS to intervals.icu directly.` : ''}`;
  } catch (e) { if (era !== e0) { busy.sync = 0; st.sync = null; return draw({ soft: 1 }); } st.sync = errOf(e); }
  busy.sync = 0; draw({ soft: 1 }); say(st.sync); if (!auto || okd && newest) toast(st.sync); if (newest) newest = st.runs.find(r => r.id === newest.id);
  if (okd && newest && st.settings.done && needsRating(newest) && !auto && !['l-dist', 'l-time', 'd-hrv', 'd-rhr', 'd-sleep'].some(i => $('#' + i)?.value)) open({ k: 'debrief', id: newest.id });
}
const sig = () => JSON.stringify([st.settings.watchLthr || 0, P.week.map(d => d.done ? 0 : [d.date, d.type, d.level, Math.round(d.min)]), Object.values(P.z).map(z => [z.v?.map(v => Math.round(1000 / v)), z.hr])]);
async function push(auto) {
  if (busy.push || !st.settings.done) { if (busy.push && !auto) toast('Already sending. Give it a moment.'); return; } if (!st.key) { if (!auto) open({ k: 'setup' }); return; } calc(); const now = sig(), e0 = era;
  if (auto && (busy.sync || st.keyBad || st.settings.pushSig === now || !navigator.onLine || st.pushTried && Date.now() - st.pushTried < 6e5)) return;
  st.pushTried = Date.now(); busy.push = 1; if (!auto) { draw({ soft: 1 }); toast('Sending the next 7 days'); }
  try { const r = await Watch.send(st.key, P.week, P.z, st.settings.watchLthr); st.pushTried = 0; if (era === e0) set({ pushSig: now }); if (!auto) toast(r.there >= r.sent ? `${r.sent} workout${r.sent === 1 ? '' : 's'} on your intervals.icu calendar. Open the COROS app to pass them to the watch.` : `Only ${r.there} of ${r.sent} workouts arrived. Try again.`); } catch (e) { const m = errOf(e); if (!auto) toast(m); }
  busy.push = 0; if (!auto) draw({ soft: 1 }); else remember();   // the plan may have changed while this was sending
}

/* ---------- files ---------- */
async function tcx(files) {
  let n = 0, bad = 0, last;
  for (const f of files) try {
    const x = new DOMParser().parseFromString(await f.text(), 'text/xml'), g = (e, t) => [...e.getElementsByTagNameNS('*', t)], one = (e, t) => g(e, t)[0]?.textContent.trim();
    for (const a of g(x, 'Activity')) {
      if (a.getAttribute('Sport') && !/run|other/i.test(a.getAttribute('Sport'))) { bad++; continue; }
      const kid = (l, t) => num([...l.children].find(c => c.localName === t)?.textContent), L = g(a, 'Lap'), T = g(a, 'Trackpoint').map(p => ({ t: Date.parse(one(p, 'Time')) / 6e4, km: one(p, 'DistanceMeters') == null ? null : num(one(p, 'DistanceMeters')) / 1000, hr: num(g(p, 'HeartRateBpm')[0]?.textContent) })).filter(p => p.t && p.km != null), hrs = T.map(p => p.hr).filter(Boolean), dt = new Date(L[0]?.getAttribute('StartTime') || one(a, 'Id'));
      const laps = L.map(l => { const h = num(g(l, 'AverageHeartRateBpm')[0]?.textContent); return { km: kid(l, 'DistanceMeters') / 1000, min: kid(l, 'TotalTimeSeconds') / 60, hr: h || null }; }).filter(l => l.km > 0.02 && l.min > 0.1);
      const pts = []; if (T.length > 20) { const N = Math.min(120, Math.floor(T.length / 2)), step = (T.length - 1) / N; for (let i = 1; i <= N; i++) { const q = T[Math.round((i - 1) * step)], w = T[Math.round(i * step)], dk = w.km - q.km, dm = w.t - q.t; if (dm > 0 && dk >= 0) { const hh = T.slice(Math.round((i - 1) * step), Math.round(i * step) + 1).map(p => p.hr).filter(Boolean); pts.push([+w.km.toFixed(3), +(dk * 1000 / dm / 60).toFixed(2), hh.length ? Math.round(C.mean(hh)) : null]); } } }
      const r = { id: 'f-' + dt.getTime(), date: C.iso(dt), km: sum(L.map(l => kid(l, 'DistanceMeters'))) / 1000, min: sum(L.map(l => kid(l, 'TotalTimeSeconds'))) / 60, hr: hrs.length ? C.mean(hrs) : null, maxhr: hrs.length ? Math.max(...hrs) : null, src: /coros/i.test(g(x, 'Creator')[0]?.textContent || '') ? 'watch' : 'file', tread: !g(a, 'Position').length, pts, laps: laps.length > 1 ? laps : [] };
      if (!okRun(r)) { bad++; continue; } const k = importRun(r); if (k) { n++; last = k; } else last = st.runs.find(q => C.sameRun(q, r));
    }
  } catch { bad++; }
  toast(n ? `${n} run${n > 1 ? 's' : ''} imported` : last ? 'That run was already here. Its detail is updated.' : 'No running workout found in that file.'); if (last) open({ k: n ? 'debrief' : 'run', id: last.id }); else draw();
}

/* ---------- backup ---------- */
const snapshot = () => JSON.stringify({ app: 'run-coach', version: C.VERSION, saved: today(), settings: st.settings, runs: st.runs, days: st.days, checks: st.checks });
async function backup() {
  const name = `run-coach-backup-${today()}.json`, file = new File([snapshot()], name, { type: 'application/json' }), done = () => { set({ backedUp: today() }); draw({ soft: 1 }); };
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Run coach backup' }); done(); toast('Backup saved'); } catch (e) { if (e?.name !== 'AbortError') toast('Sharing was blocked. Try again.'); } return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); done(); toast('Backup downloaded');
}
// A backup is treated as untrusted: only known fields with sensible values come in.
function cleanBackup(x) {
  if (!x || typeof x !== 'object' || !x.settings || typeof x.settings !== 'object' || !Array.isArray(x.runs)) return null;
  const n = (v, a, b) => typeof v === 'number' && isFinite(v) && v >= a && v <= b ? v : undefined, dt = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !isNaN(C.at(v)) ? v : undefined, id = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 60), arr = v => Array.isArray(v) ? v : [], tx = (v, k) => typeof v === 'string' ? v.slice(0, k) : undefined, bool = v => typeof v === 'boolean' ? v : undefined, S0 = x.settings, kind = t => C.S[t] && t !== 'rest' ? t : null, days = {}, weeks = {};
  for (const [k, v] of Object.entries(S0.hist?.days || {})) if (dt(k) && kind(v?.[0])) days[k] = [v[0], n(v[1], 1, 9) || 1, n(v[2], 0, 100) || 0]; for (const [k, v] of Object.entries(S0.hist?.weeks || {})) if (dt(k)) weeks[k] = [n(v?.[0], 0, 300) || 0, n(v?.[1], 0, 100) || 0];
  const settings = clean({ ...DEF, units: S0.units === 'km' ? 'km' : 'mi', runs: [3, 4, 5].includes(S0.runs) ? S0.runs : 4, longDay: n(S0.longDay, 0, 6) ?? 0, sex: ['x', 'm', 'f'].includes(S0.sex) ? S0.sex : 'x', recoverySrc: S0.recoverySrc === 'fitbit' ? 'fitbit' : 'coros', tread: !!S0.tread, done: !!S0.done, auto: bool(S0.auto), autoPush: false, raceDate: dt(S0.raceDate), raceName: tx(S0.raceName, 40), planStart: dt(S0.planStart), longestKm: n(S0.longestKm, 0, 60), longestDate: dt(S0.longestDate), weekKm: n(S0.weekKm, 1, 200), effortKm: n(S0.effortKm, 0.5, 60), effortMin: n(S0.effortMin, 8, 600), effortDate: dt(S0.effortDate), hrmax: n(S0.hrmax, 140, 225), lthr: n(S0.lthr, 110, 210), rhr: n(S0.rhr, 28, 120), age: n(S0.age, 10, 95), goalMin: n(S0.goalMin, 60, 300), thrLog: arr(S0.thrLog).map(q => ({ date: dt(q?.date), v: n(q?.v, 1.2, 7) })).filter(q => q.date && q.v).slice(-80), gone: arr(S0.gone).map(id).slice(-200), move: arr(S0.move).map(m => ({ from: dt(m?.from), to: dt(m?.to) })).filter(m => m.from && m.to), hist: { days, weeks }, seen: tx(S0.seen, 8), backedUp: dt(x.saved) }); if (settings.done && !settings.planStart) settings.planStart = today();
  const runs = arr(x.runs).filter(r => r && dt(r.date) && okRun(r)).map((r, i) => clean({ id: id(r.id) || 'b-' + i, rid: r.rid ? id(r.rid) : undefined, at: /^\d\d:\d\d$/.test(r.at) ? r.at : undefined, name: tx(r.name, 80), date: r.date, type: kind(r.type) || 'easy', level: Math.round(n(r.level, 1, 9) || 1), km: r.km, min: r.min, work: n(r.work, 0, 600), hr: n(r.hr, 60, 230), maxhr: n(r.maxhr, 60, 230), rpe: n(r.rpe, 1, 10), done: n(r.done, 0, 100), pain: n(r.pain, 0, 10), temp: n(r.temp, -40, 60), drift: n(r.drift, -50, 50), testKm: n(r.testKm, 0.3, 60), testMin: n(r.testMin, 1, 600), testHr: n(r.testHr, 60, 230), tread: !!r.tread, fixed: bool(r.fixed), skipRate: bool(r.skipRate), det: r.det ? 1 : undefined, src: ['watch', 'coros', 'file', 'fitbit'].includes(r.src) ? r.src : 'manual', laps: arr(r.laps).filter(l => n(l?.km, 0.01, 60) && n(l?.min, 0.05, 600)).map(l => ({ km: l.km, min: l.min, hr: n(l.hr, 40, 230) ?? null })).slice(0, 60), pts: arr(r.pts).filter(q => Array.isArray(q) && q.length >= 2).map(q => [n(q[0], 0, 100) ?? 0, n(q[1], 0, 12) ?? 0, n(q[2], 30, 240) ?? null]).slice(0, 130) }));
  const nights = arr(x.days).filter(d => dt(d?.date)).map(d => { const src = d.src === 'fitbit' ? 'fitbit' : 'coros'; return clean({ id: src + '-' + d.date, src, own: src === 'fitbit' ? 1 : undefined, date: d.date, hrv: n(d.hrv, 4, 300), rhr: n(d.rhr, 28, 120), sleep: n(d.sleep, 0.5, 16) }); }), checks = arr(x.checks).filter(d => dt(d?.date)).map(d => clean({ id: 'chk-' + d.date, date: d.date, fatigue: n(d.fatigue, 1, 7), sore: n(d.sore, 1, 7), pain: n(d.pain, 0, 10), ill: ['none', 'cold', 'fever'].includes(d.ill) ? d.ill : undefined })), one = a => [...new Map(a.map(o => [o.id, o])).values()];
  return { settings, runs: one(runs), days: one(nights), checks: one(checks) };
}
function restore(text) {
  let x = null; try { x = cleanBackup(JSON.parse(text)); } catch {} if (!x) return toast('That is not a Run coach backup.');
  sheet(`<h2>Use this backup?</h2><p>${x.runs.length} run${x.runs.length === 1 ? '' : 's'}${x.runs.length ? `, the latest on ${day(x.runs.map(r => r.date).sort().pop())}` : ''}. It replaces everything in the app now${st.runs.length ? `, including ${st.runs.length} run${st.runs.length === 1 ? '' : 's'}` : ''}.</p><div class="row"><button class="go" id="yes">Replace with backup</button><button data-a="closesheet">Cancel</button></div>`, () => { era++; st.hurt = null; Object.assign(st, x); P = null; save(); st.view = null; st.open = false; draw({ reset: 1, top: 1 }); toast('Backup restored'); });
}
const askRestore = () => { sheet('<h2>Restore a backup</h2><p class="s">Choose the file you saved, or paste the text from “Copy all data” in the Claude version of this app.</p><div class="row"><button class="go" data-a="pickfile">Choose file</button></div><label>Or paste it here<textarea id="paste" rows="4" spellcheck="false"></textarea></label><div class="row"><button data-a="pasted">Use pasted text</button><button data-a="closesheet">Cancel</button></div>'); };

/* ---------- problem report ---------- */
function note(e) { const l = (() => { try { return JSON.parse(store.get(ERRS)) || []; } catch { return []; } })(); l.push([new Date().toISOString().slice(0, 16), String(e?.stack || e?.message || e?.code || e).slice(0, 300)]); store.set(ERRS, JSON.stringify(l.slice(-8))); }
addEventListener('error', e => note(e.error || e.message)); addEventListener('unhandledrejection', e => note(e.reason));
const report = () => { let l = []; try { l = JSON.parse(store.get(ERRS)) || []; } catch {} return `Run coach problem report\nVersion ${C.VERSION}, ${today()}\nDevice ${navigator.userAgent}\nScreen ${innerWidth}x${innerHeight}, ${app.dataset.mode}, ${installed() ? 'Home Screen app' : 'browser'}\nSet up ${!!st.settings.done}, watch connected ${!!st.key}, storage ${canStore}, runs ${st.runs.length}\nLast sync message: ${st.sync || 'none'}\nErrors:\n${l.map(x => x.join(' ')).join('\n') || 'none'}\n\nWhat I was doing: `; };

const check = o => { const id = 'chk-' + today(); put('checks', { ...(st.checks.find(c => c.id === id) || {}), ...o, id, date: today() }); };
const go = t => { st.tab = t; st.view = null; st.open = false; st.draft = null; if (t !== 'plan') st.wk = 0; draw({ top: 1 }); };

/* ---------- events ---------- */
addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.t) return go(d.t);
  if (d.wk) { st.wk = C.clamp(st.wk + +d.wk, 0, P.weeks.length - 1); st.view = null; return draw(); }
  if (d.run) return open({ k: 'run', id: d.run });
  if (d.day) return open({ k: 'session', date: d.day });
  if (d.kind) return open({ k: 'chart', kind: d.kind });
  if (d.range != null) { st.range = +d.v; return draw(); }
  if (d.seg != null) { st.seg = d.v; if (!wide()) st.view = null; return draw(); }
  if (d.rate) return open({ k: 'debrief', id: d.rate });
  if (d.norate) { put('runs', { ...st.runs.find(r => r.id === d.norate), skipRate: true }); return draw(); }
  if (d.rr) { const r = st.runs.find(x => x.id === d.id), v = +d.v; put('runs', { ...r, [d.rr]: r[d.rr] === v ? null : v }); const c = st.checks.find(x => x.date === today()); if (d.rr === 'pain' && r.date === today() && (v >= 4 || c?.pain != null && c.pain === r.pain)) check({ pain: r.pain === v ? null : v }); return draw(); }
  if (d.chk) { const v = d.chk === 'ill' ? d.v : +d.v, cur = st.checks.find(c => c.date === today())?.[d.chk]; check({ [d.chk]: cur === v ? null : v }); return draw(); }
  if (d.swap != null) { set({ swap: d.swap ? { date: today(), type: d.swap, ...(d.min ? { min: +d.min } : {}) } : null }); return draw(); }
  if (d.move) { const old = st.settings.move; set({ move: [...[].concat(old || []).filter(m => m.to >= calc().weeks[0].start), { from: d.move, to: d.to }] }); st.view = null; st.open = false; draw(); return toast(`Moved to ${wd(d.to)}`, () => { set({ move: old || null }); draw(); }); }
  if (d.ask) { st.ask = st.ask === d.ask ? null : d.ask; return draw(); }
  if (d.goal) { const old = st.settings.goalMin; set({ goalMin: +d.goal }); draw(); return toast('Goal changed', () => { set({ goalMin: old }); draw(); }); }
  if (d.five) { set({ runs: 5 }); draw(); return toast('Five runs a week from now on', () => { set({ runs: 4 }); draw(); }); }
  if (d.edit) { st.draft = { ...st.runs.find(r => r.id === d.edit) }; st.view = { k: 'log' }; st.open = true; return draw({ reset: 1, top: 1 }); }
  const A = {
    sync: () => sync(), close, closesheet: () => $('#sheet').close(), tcx: () => $('#tcx').click(), push: () => push(), goal: () => open({ k: 'goal' }), brief: () => copyText(brief(), 'Copied. Paste it and add your question at the end.'), report: () => copyText(report(), 'Report copied'), backup, restore: askRestore, pickfile: () => $('#backup').click(), pasted: () => { const v = $('#paste').value; $('#sheet').close(); restore(v); },
    seen: () => { set({ seen: NEWS[0].v }); draw(); }, later: () => { set({ later: today() }); draw(); }, install: async () => { const p = prompt_; prompt_ = null; await p?.prompt(); draw(); }, forget: () => sheet('<h2>Disconnect the watch?</h2><p>The key is removed from this phone. Your runs stay. To cancel the key itself, delete it at intervals.icu.</p><div class="row"><button class="go" id="yes">Disconnect</button><button data-a="closesheet">Cancel</button></div>', () => { era++; st.key = ''; store.set(KEY, null); set({ autoPush: false, pushSig: null }); st.sync = null; draw(); }), setup: () => open({ k: 'setup' }), checkin: () => { if (wide()) { st.view = null; draw(); $('#detail').querySelector('[data-chk]')?.scrollIntoView({ block: 'center' }); } else open({ k: 'checkin' }); }, planTab: () => go('plan'), zones: () => open({ k: 'zones' }), evidence: () => open({ k: 'evidence' }),
    log: () => { st.draft = null; st.view = { k: 'log' }; st.open = true; draw({ reset: 1, top: 1 }); }, units: () => {   // what was typed is converted, and an untouched goal just follows its new default
      const f = formState(), x = mi() ? C.KM_MI : 1 / C.KM_MI, g = parseT(f['s-goal']), same = f['s-goal'] === $('#s-goal').defaultValue; set({ units: mi() ? 'km' : 'mi' }); draw({ reset: 1 });
      for (const k of ['s-long', 's-week', 's-dist']) { const n = num(f[k]); if (n) f[k] = (n * x).toFixed(1).replace(/\.0$/, ''); } if (same) delete f['s-goal']; else if (g) f['s-goal'] = clock(g * 60 / x); refill(f);
    },
    delrun: () => { const r = st.runs.find(x => x.id === st.draft.id); st.draft = null; st.view = null; st.open = false; const g = st.settings.gone || []; if (r.rid) set({ gone: [...g, 'i-' + r.rid].slice(-200) }); del('runs', r.id); draw(); toast('Run deleted', () => { set({ gone: g }); put('runs', r); draw(); }); },
    wipe: () => sheet('<h2>Delete everything?</h2><p>All runs, recovery numbers, check-ins, settings and the watch connection on this phone. This cannot be undone.</p><div class="row"><button class="go" id="yes">Delete all</button><button data-a="closesheet">Keep my data</button></div>', () => { era++; st.hurt = null; for (const l of LISTS) st[l] = []; st.settings = { ...DEF }; st.key = ''; st.sync = null; store.set(KEY, null); store.set(ERRS, null); store.set(LS + '-damaged', null); set({}); st.view = null; st.open = false; go('today'); })
  }; A[d.a]?.();
});
const goalMins = x => { const p = parseT(x); return p ? Math.round(p * D(C.HALF) * 1000) / 1000 : null; }, goalOk = m => m >= 62 && m <= 260;   // about 4:45 to 19:50 a mile
addEventListener('submit', e => {
  e.preventDefault(); const v = i => $('#' + i)?.value ?? '', id = e.target.id;
  if (id === 'keyf') { const k = v('k-key').trim(); if (!/^[\w-]{12,80}$/.test(k)) return toast('That does not look like an API key. Copy it again from intervals.icu.'); st.key = k; st.keyBad = false; store.set(KEY, k); draw(); return sync(); }
  if (id === 'start') {
    const o = { done: true, runs: +v('s-runs'), planStart: today(), tread: !!v('s-tread'), raceDate: v('s-race') || null, raceName: v('s-name').trim() || null, goalMin: goalMins(v('s-goal')), seen: NEWS[0].v }, km = toKm(num(v('s-dist'))), m = parseT(v('s-time'));
    if (km && m) { const s = km * 1000 / m / 60; if (s < 1.3 || s > 6.6) return toast('Check that distance and time. The pace looks wrong.'); if (m < 8) return toast('Use an effort of at least 8 minutes.'); Object.assign(o, { effortKm: km, effortMin: m, effortDate: today() }); } else if (km || m) return toast('Add both distance and time, or leave both blank.');
    const a = num(v('s-age')), h = num(v('s-max')), l = toKm(num(v('s-long'))), w = toKm(num(v('s-week'))); if (a) o.age = C.clamp(a, 10, 95); if (h) { if (h < 140 || h > 225) return toast('Max heart rate should be between 140 and 225.'); o.hrmax = h; }
    if (l) Object.assign(o, { longestKm: C.clamp(l, 1, 60), longestDate: today() }); else if (/^0/.test(v('s-long').trim())) o.longestKm = 0; if (w) o.weekKm = C.clamp(w, 1, 200);
    if (v('s-goal').trim() && !goalOk(o.goalMin)) return toast('Check the goal pace. Use minutes and seconds, like 9:00, or leave it blank.'); set(o); navigator.storage?.persist?.().catch(() => {}); st.view = null; st.open = false; return draw({ reset: 1, top: 1 });
  }
  if (id === 'logf') {
    const f = st.draft || {}, type = v('l-type'), r = { ...f, id: f.id || 'm-' + Date.now(), type, date: v('l-date'), km: toKm(num(v('l-dist'))), min: parseT(v('l-time')), hr: num(v('l-hr')) || null, maxhr: num(v('l-max')) || null, tread: $('#l-tread').checked, temp: $('#l-hot').checked ? 27 : null, src: f.src || 'manual' };
    if (f.id && f.type !== type) { delete r.level; delete r.work; } if (f.id && (Math.abs(r.km - f.km) > 0.02 || Math.abs(r.min - f.min) > 0.02)) r.fixed = true; if (['test', 'tuneup'].includes(type)) { r.testKm = toKm(num(v('l-tkm'))) || null; r.testMin = parseT(v('l-tmin')) || null; r.testHr = num(v('l-thr')) || null; if (r.testKm && r.testMin && (r.testKm > r.km + 0.05 || r.testMin > r.min + 0.1)) return toast('The hard part cannot be longer than the whole run.'); }
    if (!okRun(r)) return toast('Check the date, distance and time. Use 45:30 or 1:05:00.'); if ([r.hr, r.maxhr, r.testHr].some(h => h && (h < 60 || h > 230))) return toast('Check the heart rate. It should be between 60 and 230.'); const top = calc().f.lt2v; if (top && r.km * 1000 / r.min / 60 > top * 1.35) return toast('That is much faster than your fastest pace. Check the distance and time.'); if (!f.id && st.runs.some(x => C.sameRun(x, r))) return toast('That run is already in your history.');
    calc(); fresh(r); put('runs', r); st.draft = null; st.view = { k: 'debrief', id: r.id }; st.open = true; return draw({ reset: 1, top: 1 });
  }
  if (id === 'dayf') {
    const o = { src: 'fitbit', date: v('d-date') || today(), own: 1 }, h = num(v('d-hrv')), r = num(v('d-rhr')), s = v('d-sleep').includes(':') ? parseT(v('d-sleep')) : num(v('d-sleep')); if (h > 4 && h < 300) o.hrv = h; if (r > 28 && r < 120) o.rhr = r; if (s > .5 && s < 16) o.sleep = s; if (Object.keys(o).length < 4) return toast('Enter at least one number.');
    saveDay(o); e.target.reset(); draw(); toast(st.settings.recoverySrc === 'fitbit' ? 'Recovery numbers saved' : 'Saved, but recovery is set to COROS. Change the source below to use these.');
  }
});
addEventListener('change', e => {
  const t = e.target, k = t.dataset?.set; if (t.id === 'backup') { const f = t.files[0]; t.value = ''; $('#sheet').close(); return f?.text().then(restore); } if (t.id === 'tcx') { const f = [...t.files]; t.value = ''; return tcx(f); } if (t.id === 'l-type') { $('#testbox').hidden = !['test', 'tuneup'].includes(t.value); return; }
  if (!k) return; let v = t.type === 'checkbox' ? t.checked : t.value; if (['effortKm', 'hrmax', 'lthr', 'age'].includes(k) && v.trim() && !num(v)) return toast('That does not look like a number.'); if (k === 'effortMin' && v.trim() && !st.settings.effortKm) return toast('Add the distance of that effort first.');
  if (k === 'effortMin') { const had = !!v.trim(); v = parseT(v); if (had && !v) return toast('Check that time. Use 62:30 or 1:02:30.'); } else if (k === 'goalMin') { const had = !!v.trim(); v = goalMins(v); if (had && !goalOk(v)) return toast('Check the goal pace. Use minutes and seconds, like 9:00.'); } else if (k === 'effortKm') v = toKm(num(v)); else if (['runs', 'longDay', 'hrmax', 'lthr', 'age'].includes(k)) v = num(v); else if (k === 'tread') v = !!v;
  if (k === 'hrmax' && v && (v < 140 || v > 225) || k === 'lthr' && v && (v < 110 || v > 210)) return toast('That heart rate looks out of range.'); if (k === 'raceDate' && v && C.diff(v, st.settings.done && P?.race.days >= 0 && st.settings.planStart || today()) < 14 || k === 'raceDate' && v && v < today()) return toast('Choose a race at least two weeks after your plan starts.'); if (k === 'age' && v && (v < 10 || v > 95)) return toast('Check your age.'); if (k === 'effortMin' && v) { const s = st.settings.effortKm * 1000 / v / 60; if (v < 8 || !(s > 1.3 && s < 6.6)) return toast('Check that time. Use 62:30 or 1:02:30.'); }
  const old = st.settings; set({ [k]: v || (k === 'longDay' ? 0 : ['auto', 'autoPush', 'tread'].includes(k) ? false : null), ...(k.startsWith('effort') ? { effortDate: today() } : {}), ...(k === 'effortKm' ? { effortMin: null } : {}), ...(k === 'raceDate' && P?.race.days < 0 ? { planStart: today(), hist: null } : {}) }); if (t.matches('input:not([type=checkbox]):not([type=date])')) { if (k === 'effortKm') $('#c-et').value = ''; setTimeout(() => draw({ soft: document.activeElement !== t }), 400); } else draw({ reset: k === 'units' }); if (k === 'autoPush' && v) return push(); toast('Saved', () => { st.settings = old; set({}); draw(); });
});
addEventListener('keydown', e => { if (e.key === 'Escape' && st.open && !wide() && !$('#sheet').open) close(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if (store.get(LS) !== last) { load(); draw({ soft: 1 }); }   // another copy of the app may have saved while this one slept
  if (day0 !== today()) {
    P = null; const w = calc().today;   // a form left open overnight with nothing typed in it moves to today
    for (const i of ['l-date', 'd-date']) { const d = $('#' + i); if (!d) continue; d.max = today(); if (d.value === day0 && ![...d.form.elements].some(x => x !== d && x.matches('input:not([type=checkbox])') && x.value)) { d.value = today(); if (i === 'l-date') $('#l-type').value = w.type === 'rest' ? 'easy' : w.type; } }
    day0 = today(); draw({ soft: 1 });
  } maybeSync(); reg?.update().catch(() => {}); });
let rz; addEventListener('resize', () => { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; const m = app.dataset.mode; setMode(); if (m !== app.dataset.mode) { clearTimeout(rz); rz = setTimeout(() => draw(), 30); } });
addEventListener('focusout', () => setTimeout(() => { const a = document.activeElement; if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return; const m = app.dataset.mode; setMode(); if (m !== app.dataset.mode || st.stale) draw(); }, 250));
const maybeSync = () => { if (st.loaded && st.settings.done && st.settings.auto && st.key && !st.keyBad && navigator.onLine && Date.now() - (st.settings.lastSync || 0) > 2 * 36e5 && !(st.tried && Date.now() - st.tried < 36e5)) { st.tried = Date.now(); sync(true); } };

// Two open copies of the app share one store, so take over what the other one saved.
addEventListener('storage', e => { if (e.key === LS && e.newValue) { load(); draw({ soft: 1 }); } if (e.key === KEY) st.key = e.newValue || ''; });

/* ---------- start ---------- */
let reg = null;
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let had = !!navigator.serviceWorker.controller; const t0 = Date.now();
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => { reg = r; }, note);
  // A new version installs in the background. Reload at once if the app was only just opened, otherwise ask.
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } if (st.reloading) return; const go = () => { st.reloading = true; location.reload(); }; if (Date.now() - t0 < 8000 && !st.open && st.settings.done) go(); else toast('A new version is ready', go, 'Reload'); });
}
load(); st.key = store.get(KEY) || ''; setMode(); st.loaded = true; try { draw(); } catch (e) { rescue(e); draw(); } maybeSync();
}
