// The stages of the plan, and the board that cousins share. Every workout is one stage.
// Only a name, a photo and two counts ever leave the phone, and only after someone joins a crew.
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
    return { weeks: out, done, total: n };
  }

  /* ---------- the board ---------- */
  // Most stages first. The same number shares a place.
  function rank(rows) { const a = [...rows].sort((x, y) => y.done - x.done || (x.name < y.name ? -1 : x.name > y.name ? 1 : 0)); a.forEach((r, i) => { r.place = i && a[i - 1].done === r.done ? a[i - 1].place : i + 1; }); return a; }
  const name = x => String(x ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24).trim();
  const photo = x => typeof x === 'string' && x.length <= MAX && PHOTO.test(x) ? x : '';
  const code = x => { const t = String(x ?? '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return t.length === 12 && [...t].every(c => AZ.includes(c)) ? t : ''; };
  const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => AZ[b % 32]).join(''), show = c => c.match(/.{4}/g).join('-');
  const whole = (v, max = 500) => Math.max(0, Math.min(max, Math.round(+v) || 0));

  /* ---------- the shared place ---------- */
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
  async function send(me, c, p) { const id = await token(me), f = { name: { stringValue: name(p.name) }, done: { integerValue: String(whole(p.done)) }, total: { integerValue: String(whole(p.total)) } }; if (photo(p.photo)) f.photo = { stringValue: p.photo }; const o = json('PATCH', { fields: f }); o.headers.Authorization = 'Bearer ' + id; await ask(at(c, me.uid), o); }
  // What others wrote is not trusted: only known fields with sensible values come in, and lines untouched for 60 days are left out.
  async function list(me, c) {
    const id = await token(me), x = await ask(at(c) + '?pageSize=60', { headers: { Authorization: 'Bearer ' + id } });
    return (Array.isArray(x.documents) ? x.documents : []).map(d => { const f = d.fields || {}; return { id: String(d.name || '').split('/').pop().replace(/[^\w-]/g, '').slice(0, 60), name: name(f.name?.stringValue), photo: photo(f.photo?.stringValue), done: whole(f.done?.integerValue), total: whole(f.total?.integerValue), t: Date.parse(d.updateTime) || 0 }; }).filter(r => r.id && r.name && Date.now() - r.t < 60 * 864e5);
  }
  async function drop(me, c) { const id = await token(me); await ask(at(c, me.uid), { method: 'DELETE', headers: { Authorization: 'Bearer ' + id } }); }

  root.Crew = { CFG, get on() { return !!(CFG.project && CFG.key); }, stages, rank, name, photo, code, newCode, show, send, list, drop, MAX };
  if (typeof module !== 'undefined') module.exports = root.Crew;
})(typeof window !== 'undefined' ? window : globalThis);
