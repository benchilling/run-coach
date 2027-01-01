// The stages of the plan, and the board that cousins share. Every workout is one stage.
// Only a name, a photo, two counts and a percentage ever leave the phone, and only after someone joins a crew.
(function (root) {
  const C = root.Coach || (typeof require !== 'undefined' ? require('./engine.js') : null);
  // The owner's Firebase project. These two are public by design: tools/crew/firestore.rules decides who may read or write what.
  const CFG = { project: 'larpmax-e4632', key: 'AIzaSyBhC3bNZG2oZ4CYjlPAJeoStoydyV0aVIM' };
  const AZ = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/, MAX = 40000;

  /* ---------- stages ---------- */
  // How many stages a week holds is fixed when the week begins (the third number in hist.weeks), so running more than planned earns none.
  // A missed workout takes nothing away: the next one simply becomes the next stage.
  function room(state, start) { const h = state.settings.hist?.weeks || {}, k = [0, 1, -1, 2, -2, 3, -3].map(n => C.addDays(start, n)).find(d => h[d]); return h[k]?.[2] || 5; }
  // weeks: [{start, n, past, cur}], oldest first. Returns the same weeks with their stages, how many are done, and how many the plan holds.
  function stages(state, P, weeks) {
    const from = P.ctx.start, now = P.ctx.today, best = {}; for (const r of state.runs) if (r.date >= from && r.date <= now && !(best[r.date]?.km >= r.km)) best[r.date] = r;
    let n = 0, done = 0; const out = weeks.map(w => {
      const end = C.addDays(w.start, 6), cap = room(state, w.start), ran = Object.values(best).filter(r => r.date >= w.start && r.date <= end).sort((a, b) => b.km - a.km).slice(0, cap).sort((a, b) => a.date < b.date ? -1 : 1), list = ran.map(r => ({ n: ++n, done: 1, date: r.date, run: r })); done += ran.length;
      if (!w.past) { const days = (P.weeks.find(x => x.start === w.start)?.days || []).filter(d => d.date >= now && !d.done && !d.past && d.type !== 'rest'), left = w.cur ? Math.max(0, cap - ran.length) : 9; days.forEach((d, i) => { if (i < left || d.type === 'race') list.push({ n: ++n, date: d.date, day: d }); }); }
      return { ...w, stages: list };
    });
    return { weeks: out, done, total: n, share: share(state, P, out) };
  }

  /* ---------- the share of the plan ---------- */
  // The board ranks by this, so three days a week can beat five: runs done out of runs planned, over this week and the three before.
  // It reaches further back (12 weeks at most) until it has six planned runs, and with fewer than that there is no share yet.
  const LEAST = 6, NEAR = 4, FAR = 12;
  // Days that excuse a missed run: time off, pain, illness, or a day the plan eased because recovery was down.
  function eased(state, d) {
    if ([].concat(state.settings.off || []).some(o => o.from <= d && (!o.to || o.to >= d))) return true;
    const checks = state.checks.filter(c => c.date <= d && C.diff(d, c.date) <= 28), runs = state.runs.filter(r => r.date <= d), last = a => a.map(x => x.date).sort().pop() || '';
    const hurt = last([...checks, ...runs.filter(r => C.diff(d, r.date) <= 28)].filter(x => x.pain >= 4)), fever = last(checks.filter(c => c.ill === 'fever'));
    if (hurt && !checks.some(c => c.date > hurt && c.pain != null && c.pain <= 3) || fever && !checks.some(c => c.date > fever && c.ill && c.ill !== 'fever')) return true;
    return ['reduce', 'stop'].includes(C.readiness({ ...state, runs, today: d }).level);
  }
  function held(state, P, w) {
    const h = state.settings.hist || {}, own = Math.max(1, state.settings.runs || 4), from = w.start > P.ctx.start ? w.start : P.ctx.start, end = C.addDays(w.start, 6), kept = [0, 1, -1, 2, -2, 3, -3].map(n => h.weeks?.[C.addDays(w.start, n)]?.[2]).find(Boolean); if (kept) return kept;
    const days = new Set([...Object.keys(h.days || {}), ...state.runs.map(r => r.date)].filter(d => d >= from && d <= end)); return Object.keys(h.days || {}).some(d => d >= from && d <= end) ? Math.min(own, days.size) : Math.max(0, Math.min(own, Math.ceil(own * (C.diff(end, from) + 1) / 7)));
  }
  function share(state, P, weeks) {
    const now = P.ctx.today, past = weeks.filter(w => w.start <= now).reverse(); let hit = 0, due = 0;
    past.slice(0, FAR).every((w, i) => {
      if (i >= NEAR && due >= LEAST) return false; const cap = held(state, P, w), ran = w.stages.filter(s => s.done), done = Math.min(cap, ran.length), left = w.stages.length - ran.length, had = new Set(ran.map(s => s.date)); let missed = Math.max(0, cap - done - left);
      for (let k = 0; k < 7 && missed; k++) { const d = C.addDays(w.start, k); if (d >= P.ctx.start && d <= now && !had.has(d) && eased(state, d)) missed--; }
      hit += done; due += done + missed; return true;
    });
    return due >= LEAST ? Math.floor(hit / due * 100) : null;
  }

  /* ---------- the board ---------- */
  // The highest share of their own plan first. The same share is the same place, and stages only set the order within it. No share yet: no place, at the end.
  function rank(rows) { const a = [...rows].sort((x, y) => (y.share ?? -1) - (x.share ?? -1) || y.done - x.done || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0)); a.forEach((r, i) => { r.place = r.share == null ? null : i && a[i - 1].share === r.share ? a[i - 1].place : i + 1; }); return a; }
  const name = x => String(x ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim();
  const photo = x => typeof x === 'string' && x.length <= MAX && PHOTO.test(x) ? x : '';
  const code = x => { const t = String(x ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return t.length === 12 && [...t].every(c => AZ.includes(c)) ? t : ''; };
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => AZ[b % 32]).join(''), show = c => c.match(/.{4}/g).join('-');
  const whole = (v, max = 500) => Math.max(0, Math.min(max, Math.round(+v) || 0));

  /* ---------- the shared place ---------- */
  // sat: the last Saturday this runner ran. yay: who they cheered for the Saturday in yon. Nothing else about the run.
  const SAT = d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && C.at(d).getDay() === 6 ? d : '', idOf = x => String(x ?? '').replace(/[^\w-]/g, '').slice(0, 60);
  const saturday = p => p && p.sat !== undefined ? { sat: SAT(p.sat), yon: SAT(p.yon), yay: [...new Set((Array.isArray(p.yay) ? p.yay : []).map(idOf).filter(Boolean))].slice(0, 30) } : null;
  const lastSat = d => C.addDays(d, -((C.at(d).getDay() + 1) % 7));
  // Who ran on that Saturday, this phone's runner first, and who cheered them. rows: the board, each with sat, yon and yay. Someone who did not run is never mentioned.
  function together(rows, day) { const ran = rows.filter(r => r.sat === day), by = r => rows.filter(x => x.id && x.id !== r.id && x.yon === day && (x.yay || []).includes(r.id)).map(x => x.name); return ran.map(r => ({ ...r, by: by(r) })).sort((a, b) => (b.me ? 1 : 0) - (a.me ? 1 : 0) || (a.name < b.name ? -1 : 1)); }
  const E = c => Object.assign(Error(c), { code: c });
  async function ask(url, o = {}) {
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000); try { r = await fetch(url, { ...o, signal: stop.signal, credentials: 'omit' }); const x = await r.json().catch(() => ({})); if (r.ok) return x; throw E(r.status === 429 ? 'busy' : r.status === 401 || r.status === 403 ? 'no' : r.status === 404 ? 'gone' : /TOKEN|USER_/.test(x?.error?.message || '') ? 'id' : 'odd'); } catch (e) { throw e.code && typeof e.code === 'string' ? e : E('offline'); } finally { clearTimeout(t); }
  }
  const json = (method, x) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) });
  // Each phone gets an identity with no name, email or password. me: {uid, refresh}. The short pass that comes with it is only in memory.
  let pass = { t: 0 };
  async function token(me) {
    if (me.uid && pass.uid === me.uid && Date.now() < pass.t) return pass.id;
    if (!me.refresh) { const x = await ask(`https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${CFG.key}`, json('POST', { returnSecureToken: true })); if (!x.localId || !x.idToken) throw E('odd'); me.uid = x.localId; me.refresh = x.refreshToken; pass = { uid: me.uid, id: x.idToken, t: Date.now() + (+x.expiresIn || 3600) * 900 }; return pass.id; }
    const x = await ask(`https://securetoken.googleapis.com/v1/token?key=${CFG.key}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(me.refresh)}` }); if (!x.id_token) throw E('odd');
    me.refresh = x.refresh_token || me.refresh; pass = { uid: me.uid, id: x.id_token, t: Date.now() + (+x.expires_in || 3600) * 900 }; return pass.id;
  }
  const at = (c, uid) => `https://firestore.googleapis.com/v1/projects/${CFG.project}/databases/(default)/documents/crews/${c}/runners${uid ? '/' + encodeURIComponent(uid) : ''}`;
  async function send(me, c, p) { const id = await token(me), f = { name: { stringValue: name(p.name) }, done: { integerValue: String(whole(p.done)) }, total: { integerValue: String(whole(p.total)) } }; if (p.share != null) f.share = { integerValue: String(whole(p.share, 100)) }; if (photo(p.photo)) f.photo = { stringValue: p.photo }; 
    const put = f => { const o = json('PATCH', { fields: f }); o.headers.Authorization = 'Bearer ' + id; return ask(at(c, me.uid), o); };
    // Saturdays and cheers, unless this runner turned them off. Where the database does not know them yet, the plain line goes out instead.
    const s = saturday(p); if (!s) { await put(f); return true; }
    try { await put({ ...f, sat: { stringValue: s.sat }, yon: { stringValue: s.yon }, yay: { arrayValue: { values: s.yay.map(x => ({ stringValue: x })) } } }); return true; } catch (e) { if (e.code !== 'no') throw e; await put(f); return false; } }
  // What others wrote is not trusted: only known fields with sensible values come in, and lines untouched for 60 days are left out.
  async function list(me, c) {
    const id = await token(me), x = await ask(at(c) + '?pageSize=60', { headers: { Authorization: 'Bearer ' + id } });
    return (Array.isArray(x.documents) ? x.documents : []).map(d => { const f = d.fields || {}; return { id: String(d.name || '').split('/').pop().replace(/[^\w-]/g, '').slice(0, 60), name: name(f.name?.stringValue), photo: photo(f.photo?.stringValue), done: whole(f.done?.integerValue), total: whole(f.total?.integerValue), share: f.share?.integerValue == null ? null : whole(f.share.integerValue, 100), ...saturday({ sat: f.sat?.stringValue ?? '', yon: f.yon?.stringValue, yay: f.yay?.arrayValue?.values?.map?.(v => v?.stringValue) }), t: Date.parse(d.updateTime) || 0 }; }).filter(r => r.id && r.name && Date.now() - r.t < 60 * 864e5);
  }
  async function drop(me, c) { const id = await token(me); await ask(at(c, me.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + id } }); }

  root.Crew = { CFG, LEAST, get on() { return !!(CFG.project && CFG.key); }, stages, rank, name, photo, code, newCode, show, lastSat, together, send, list, drop, MAX };
  if (typeof module !== 'undefined') module.exports = root.Crew;
})(typeof window !== 'undefined' ? window : globalThis);
