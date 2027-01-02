// The online backup, for runners who turn it on: sign in with an email on any phone and the training comes back.
// Everything here is pure or talks to Firebase. app.js decides when, and passes whatever comes back through its own check of backups.
(function (root) {
  const C = root.Coach || (typeof require !== 'undefined' ? require('./engine.js') : null), Crew = root.Crew || (typeof require !== 'undefined' ? require('./crew.js') : null);
  const { project, key } = Crew.CFG, PART = 700000, PARTS = 8, E = c => Object.assign(Error(c), { code: c });

  /* ---------- packing ---------- */
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }, un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const pipe = async (u, T) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(T)).arrayBuffer());
  async function pack(text) { const u = new TextEncoder().encode(text); return typeof CompressionStream === 'undefined' ? 'j' + b64(u) : 'g' + b64(await pipe(u, new CompressionStream('gzip'))); }
  async function unpack(z) { const u = un64(z.slice(1)); return new TextDecoder().decode(z[0] === 'g' ? await pipe(u, new DecompressionStream('gzip')) : u); }

  /* ---------- two copies become one ---------- */
  // Nothing that is only in one of them is dropped, except what the runner deleted. a wins where both have the same thing.
  function merge(a, b) {
    const gone = new Set([...(a.settings.gone || []), ...(b.settings.gone || [])]), runs = a.runs.filter(r => !gone.has(r.id)), by = (x, y) => { const m = new Map(y.map(o => [o.id, o])); for (const o of x) m.set(o.id, { ...m.get(o.id), ...o }); return [...m.values()]; };
    for (const r of b.runs) if (!gone.has(r.id) && !runs.some(x => x.id === r.id || r.rid && x.rid === r.rid || C.sameRun(x, r))) runs.push(r);
    const h = a.settings.hist || {}, k = b.settings.hist || {};
    return { settings: { ...b.settings, ...a.settings, gone: [...gone].slice(-200), hist: { weeks: { ...k.weeks, ...h.weeks }, days: { ...k.days, ...h.days }, ...(h.fc || k.fc ? { fc: { ...k.fc, ...h.fc } } : {}) }, ...(a.settings.str || b.settings.str ? { str: { ...b.settings.str, ...a.settings.str } } : {}) }, runs, days: by(a.days, b.days), checks: by(a.checks, b.checks) };
  }
  // Whose plan and answers to keep: the one that was set up, then the one with more runs, then the older plan.
  const leads = (a, b) => !!a.settings.done !== !!b.settings.done ? !!a.settings.done : a.runs.length !== b.runs.length ? a.runs.length > b.runs.length : (a.settings.planStart || '9') <= (b.settings.planStart || '9');
  const join = (a, b) => leads(a, b) ? merge(a, b) : merge(b, a);

  /* ---------- Firebase ---------- */
  async function ask(url, o = {}) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
    try {
      const r = await fetch(url, { ...o, signal: stop.signal, credentials: 'omit' }), x = await r.json().catch(() => ({})); if (r.ok) return x; const m = String(x?.error?.message || '');
      throw E(/EMAIL_EXISTS/.test(m) ? 'taken' : /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(m) ? 'wrong' : /WEAK_PASSWORD/.test(m) ? 'weak' : /INVALID_EMAIL|MISSING_EMAIL/.test(m) ? 'email' : /OPERATION_NOT_ALLOWED|PASSWORD_LOGIN_DISABLED/.test(m) ? 'shut' : /TOO_MANY/.test(m) || r.status === 429 ? 'busy' : /TOKEN|USER_/.test(m) ? 'id' : r.status === 401 || r.status === 403 ? 'no' : 'odd');
    } catch (e) { throw typeof e.code === 'string' ? e : E('offline'); } finally { clearTimeout(t); }
  }
  const json = (x, id) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...(id ? { Authorization: 'Bearer ' + id } : {}) }, body: JSON.stringify(x) }), auth = (p, x) => ask(`https://identitytoolkit.googleapis.com/v1/accounts:${p}?key=${key}`, json(x));
  let pass = { t: 0 }; const took = x => { if (!x.localId || !x.idToken) throw E('odd'); pass = { uid: x.localId, id: x.idToken, t: Date.now() + (+x.expiresIn || 3600) * 900 }; return { uid: x.localId, refresh: x.refreshToken }; };
  const make = (email, password) => auth('signUp', { email, password, returnSecureToken: true }).then(took), enter = (email, password) => auth('signInWithPassword', { email, password, returnSecureToken: true }).then(took), reset = email => auth('sendOobCode', { requestType: 'PASSWORD_RESET', email });
  async function token(me) {
    if (pass.uid === me.uid && Date.now() < pass.t) return pass.id;
    const x = await ask(`https://securetoken.googleapis.com/v1/token?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'grant_type=refresh_token&refresh_token=' + encodeURIComponent(me.refresh) }); if (!x.id_token) throw E('odd');
    me.refresh = x.refresh_token || me.refresh; pass = { uid: me.uid, id: x.id_token, t: Date.now() + (+x.expires_in || 3600) * 900 }; return pass.id;
  }
  const BASE = `projects/${project}/databases/(default)/documents`, API = 'https://firestore.googleapis.com/v1/', two = n => String(n).padStart(2, '0');
  // One copy for each weekday and one for each month, so a bad day never overwrites every good one.
  const slots = d => ['d' + C.at(d).getDay(), 'm' + two(C.at(d).getMonth() + 1)];
  // All parts of a copy are written together or not at all. The time always moves on, even when two phones disagree about the clock.
  async function send(me, date, text, runs, dev, seen = 0) {
    const z = await pack(text), n = Math.ceil(z.length / PART); if (n > PARTS) throw E('big'); const id = await token(me), t = Math.max(Date.now(), seen + 1), I = v => ({ integerValue: String(v) });
    const one = s => Array.from({ length: n }, (_, i) => ({ update: { name: `${BASE}/vaults/${me.uid}/copies/${s}-${i}`, fields: { t: I(t), runs: I(runs), n: I(n), dev: { stringValue: dev }, z: { stringValue: z.slice(i * PART, (i + 1) * PART) } } } }));
    for (const s of slots(date)) await ask(`${API}${BASE}:commit`, json({ writes: one(s) }, id)); return t;
  }
  // What is there, newest first, without fetching the training itself.
  async function list(me) {
    const id = await token(me), x = await ask(`${API}${BASE}/vaults/${me.uid}/copies?pageSize=300&mask.fieldPaths=t&mask.fieldPaths=runs&mask.fieldPaths=n&mask.fieldPaths=dev`, { headers: { Authorization: 'Bearer ' + id } }), out = {}, all = [];
    for (const d of Array.isArray(x.documents) ? x.documents : []) { const m = /\/([dm]\d\d?)-(\d)$/.exec(d.name || ''), f = d.fields || {}, v = q => +f[q]?.integerValue || 0; if (!m) continue; all.push(m[1] + '-' + m[2]); if (m[2] === '0') out[m[1]] = { slot: m[1], t: v('t'), runs: v('runs'), n: Math.max(1, Math.min(PARTS, v('n'))), dev: String(f.dev?.stringValue || '') }; }
    return Object.assign(Object.values(out).sort((a, b) => b.t - a.t || (a.slot < b.slot ? -1 : 1)), { all });
  }
  async function get(me, c) {
    const id = await token(me), P = await Promise.all(Array.from({ length: c.n }, (_, i) => ask(`${API}${BASE}/vaults/${me.uid}/copies/${c.slot}-${i}`, { headers: { Authorization: 'Bearer ' + id } }))), t = P.map(p => p.fields?.t?.integerValue);
    if (new Set(t).size !== 1) throw E('odd'); try { return JSON.parse(await unpack(P.map(p => p.fields.z.stringValue).join(''))); } catch { throw E('odd'); }
  }
  async function erase(me) { const l = await list(me), id = await token(me); if (l.all.length) await ask(`${API}${BASE}:commit`, json({ writes: l.all.map(s => ({ delete: `${BASE}/vaults/${me.uid}/copies/${s}` })) }, id)); await auth('delete', { idToken: id }); pass = { t: 0 }; }
  const forget = () => { pass = { t: 0 }; };

  root.Vault = { pack, unpack, merge, join, slots, make, enter, reset, send, list, get, erase, forget };
  if (typeof module !== 'undefined') module.exports = root.Vault;
})(typeof window !== 'undefined' ? window : globalThis);
