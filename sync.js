// Free watch sync through intervals.icu. The key stays on this device and is sent only to intervals.icu.
// Reading: runs, laps, samples, nightly recovery. Writing: planned workouts, always tagged so only our own are changed.
(function (root) {
  const BASE = 'https://intervals.icu/api/v1', TAG = 'runcoach-';
  const num = x => { const n = typeof x === 'number' ? x : parseFloat(x); return isFinite(n) ? n : 0; }, isDay = d => /^\d{4}-\d\d-\d\d$/.test(d || '');

  async function call(key, path, { method = 'GET', query = {}, body } = {}) {
    const u = new URL(BASE + path); for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
    let r; const stop = new AbortController(), t = setTimeout(() => stop.abort(), 30000);
    try {
      r = await fetch(u, { method, signal: stop.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer', headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key), Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
      if (r.status === 401 || r.status === 403) throw { code: 'key' }; if (r.status === 404) throw { code: 'missing' }; if (r.status === 429) throw { code: 'rate' }; if (!r.ok) throw { code: r.status >= 500 ? 'server' : 'refused', status: r.status };
      const text = await r.text(); if (!text) return null; try { return JSON.parse(text); } catch { throw { code: 'shape' }; }
    } catch (e) { throw e?.code && typeof e.code === 'string' ? e : { code: typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'network' }; } finally { clearTimeout(t); }
  }

  /* ---------- reading ---------- */
  const RUN = ['Run', 'TrailRun', 'VirtualRun', 'Treadmill'];
  // One intervals.icu activity as a run, or null when it is another sport or has no usable numbers.
  function toRun(a) {
    if (!a || !RUN.includes(a.type) || a.id == null) return null;
    const date = String(a.start_date_local || '').slice(0, 10), km = num(a.distance) / 1000, min = num(a.moving_time || a.elapsed_time) / 60, blind = !km && !/strava/i.test(a.source || ''); if (!isDay(date) || !(km > 0.3 || blind) || !(min > 3)) return null;   // blind: a run with a time but no distance, as a band without a phone can send
    const name = String(a.name || '').slice(0, 80), id = String(a.id).replace(/[^\w-]/g, ''), noMap = Array.isArray(a.stream_types) && a.stream_types.length > 0 && !a.stream_types.includes('latlng'), tread = a.trainer === true || a.type === 'VirtualRun' || a.type === 'Treadmill' || /treadmill|indoor/i.test(name) || noMap;
    return { id: 'i-' + id, rid: id, name, date, km: Math.round(km * 1000) / 1000, min: Math.round(min * 100) / 100, ...(blind ? { est: 1 } : {}), hr: num(a.average_heartrate) || null, maxhr: num(a.max_heartrate) || null, ...(!tread && num(a.total_elevation_gain) > 0 && num(a.total_elevation_gain) < 6000 ? { up: Math.round(num(a.total_elevation_gain)) } : {}), at: (/T(\d\d:\d\d)/.exec(a.start_date_local) || [])[1], tread, ...(tread ? {} : weather(a)), src: 'watch' };
  }
  // The weather during an outdoor run, when intervals.icu adds it: how warm it felt, and whether it rained. The watch's own sensor is warmed by the arm, so it is not used.
  function weather(a) {
    const t = [a.average_feels_like, a.average_weather_temp].find(x => typeof x === 'number' && x > -50 && x < 60); if (a.has_weather !== true || t == null) return {};
    return { temp: Math.round(t * 10) / 10, ...([a.max_rain, a.max_showers].some(x => num(x) >= 0.2) ? { wet: 1 } : {}) };
  }
  function toNight(w) {
    const o = { date: String(w?.id || '').slice(0, 10) }, rhr = num(w?.restingHR), hrv = num(w?.hrv), sleep = num(w?.sleepSecs) / 3600; if (!isDay(o.date)) return null;
    if (rhr > 28 && rhr < 120) o.rhr = rhr; if (hrv > 4 && hrv < 300) o.hrv = Math.round(hrv * 10) / 10; const sd = num(w?.hrvSDNN); if (sd > 4 && sd < 300) o.sdnn = Math.round(sd * 10) / 10; if (sleep > 0.5 && sleep < 16) o.sleep = Math.round(sleep * 100) / 100;
    return o.rhr || o.hrv || o.sdnn || o.sleep ? o : null;
  }
  const toLaps = x => (Array.isArray(x?.icu_intervals) ? x.icu_intervals : []).map(l => ({ km: num(l.distance) / 1000, min: num(l.moving_time || l.elapsed_time) / 60, hr: num(l.average_heartrate) > 60 && num(l.average_heartrate) < 230 ? Math.round(num(l.average_heartrate)) : null })).filter(l => l.km > 0.02 && l.min > 0.1 && l.km / l.min < 0.5).slice(0, 60);
  // Second by second samples cut to 120 points: distance so far in km, speed in m/s, heart rate.
  function toPoints(list) {
    const s = {}; for (const q of Array.isArray(list) ? list : []) if (Array.isArray(q?.data)) s[q.type] = q.data;
    const T = s.time, D = s.distance, H = s.heartrate || []; if (!T || !D) return []; const n = Math.min(T.length, D.length); if (n < 21) return [];
    const N = Math.min(120, Math.floor(n / 2)), step = (n - 1) / N, out = [];
    for (let i = 1; i <= N; i++) { const a = Math.round((i - 1) * step), b = Math.round(i * step), dk = num(D[b]) - num(D[a]), dt = num(T[b]) - num(T[a]), h = H.slice(a, b + 1).filter(x => x > 0); if (dt > 0 && dk >= 0) out.push([+(num(D[b]) / 1000).toFixed(3), +(dk / dt).toFixed(2), h.length ? Math.round(h.reduce((x, y) => x + y, 0) / h.length) : null]); }
    return out;
  }
  // Positions, when there are any. They come as pairs, or as two lists beside each other.
  function toTrack(list) {
    const s = {}; for (const q of Array.isArray(list) ? list : []) s[q?.type] = q; const T = s.time?.data, g = s.latlng; if (!Array.isArray(T) || !Array.isArray(g?.data)) return []; const pair = Array.isArray(g.data.find(x => x != null));
    return T.map((t, i) => ({ t, lat: pair ? g.data[i]?.[0] : g.data[i], lon: pair ? g.data[i]?.[1] : g.data2?.[i] })).filter(p => typeof p.lat === 'number' && typeof p.lon === 'number');
  }
  async function read(key, from, to) {
    const query = { oldest: from, newest: to }, [acts, well, sport] = await Promise.all([call(key, '/athlete/0/activities', { query }), call(key, '/athlete/0/wellness', { query }).catch(e => { if (e.code === 'key') throw e; return null; }), call(key, '/athlete/0/sport-settings').catch(() => null)]);
    if (!Array.isArray(acts)) throw { code: 'shape' };
    const run = (Array.isArray(sport) ? sport : []).find(x => x?.types?.includes('Run')), lthr = num(run?.lthr);
    return { runs: acts.map(toRun).filter(Boolean).sort((a, b) => a.date < b.date ? -1 : 1), hidden: acts.filter(a => /strava/i.test(a?.source || '') && !a?.distance).length, nights: well && (Array.isArray(well) ? well : []).map(toNight).filter(Boolean), lthr: lthr > 100 && lthr < 220 ? lthr : null };
  }
  async function detail(key, rid) {
    const [iv, st] = await Promise.allSettled([call(key, `/activity/${rid}/intervals`), call(key, `/activity/${rid}/streams.json`, { query: { types: 'time,distance,heartrate,latlng' } })]);
    for (const x of [iv, st]) if (x.status === 'rejected' && ['key', 'rate', 'offline', 'network'].includes(x.reason?.code)) throw x.reason;
    const laps = toLaps(iv.value); return { laps: laps.length > 1 ? laps : [], pts: toPoints(st.value), track: toTrack(st.value) };
  }

  /* ---------- writing planned workouts ---------- */
  const T = min => { const s = Math.round(min * 60), m = Math.floor(s / 60), r = s % 60; return (m ? m + 'm' : '') + (r || !m ? r + 's' : ''); };
  const pace = v => { const s = Math.round(1000 / v); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const SOFT = ['easy', 'recovery'], FEEL = { walk: 'Z1-Z2 HR', recovery: 'Z1-Z2 HR', easy: 'Z1-Z2 HR', hills: 'Z3-Z5 HR', test: 'Z4-Z5 HR' };
  // Easy steps are steered by heart rate, hard ones by pace. Heart rate is written as a share of the threshold saved there.
  function aim(k, z, lthr) {
    const d = z[k] || {}, h = d.hr && lthr ? `${Math.round(d.hr[0] / lthr * 100)}-${Math.round(d.hr[1] / lthr * 100)}% LTHR` : null, v = d.v ? `${pace(d.v[0])}-${pace(d.v[1])}/km Pace` : null;
    return (SOFT.includes(k) ? h || v : v || h) || FEEL[k] || 'Z3-Z4 HR';
  }
  // Cue words carry no digits, because the first number in a line is read as the duration.
  const cue = b => ({ 'Warm-up': 'Warm up', 'Cool-down': 'Cool down', 'Slow jog': 'Jog', 'Walk or slow jog': 'Walk or jog', 'Walk back down': 'Walk down', Stride: 'Stride', Walk: 'Walk', Race: 'Race pace' })[b.label] || (/^Rep/.test(b.label) ? 'Rep' : /(marathon|race) effort/i.test(b.label) ? 'Race effort' : b.z === 'recovery' ? 'Very easy' : b.z === 'easy' ? 'Easy' : 'Work');
  function script(w, z, lthr) {
    const out = [], line = (b, min = b.min) => `- ${cue(b)} ${T(min)} ${aim(b.z, z, lthr)}`, B = w.blocks;
    for (let i = 0; i < B.length; i++) {
      const b = B[i], on = /^(Rep|Stride)/.test(b.label);
      const rw = /^Run (\d+) min, walk (\d+) min/.exec(b.label); if (rw) { out.push('', Math.max(1, Math.round(b.min / (+rw[1] + +rw[2]))) + 'x', `- Run ${rw[1]}m ${aim(b.z, z, lthr)}`, `- Walk ${rw[2]}m ${FEEL.walk}`, ''); continue; }
      if (on && B[i + 2]?.z === b.z) { let n = 0, off = B[i + 1]; while (B[i]?.z === b.z) { n++; i += B[i + 1] && B[i + 1].z === off.z && B[i + 1].label === off.label ? 2 : 1; } i--; out.push('', n + 'x', line(b), line(off), ''); continue; }
      out.push(line(b));
    }
    return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }
  const toEvent = (w, z, lthr) => ({ category: 'WORKOUT', type: 'Run', start_date_local: w.date + 'T00:00:00', name: ('Run coach: ' + w.title).replace(/×/g, 'x').slice(0, 90), description: script(w, z, lthr), moving_time: Math.round(w.min * 60), external_id: TAG + w.date });
  const mine = e => typeof e?.external_id === 'string' && e.external_id.startsWith(TAG);
  // Send the coming days and clear our own old entries. Anything the runner added is never touched.
  async function send(key, days, z, lthr) {
    const go = days.filter(d => !d.done && d.type !== 'rest' && d.type !== 'race' && d.blocks?.length), from = days[0].date, to = days[days.length - 1].date, query = { oldest: from, newest: to, category: 'WORKOUT' }, want = new Set(go.map(d => TAG + d.date)), ran = new Set(days.filter(d => d.done).map(d => TAG + d.date));   // the entry of a finished day stays as history
    if (go.length) await call(key, '/athlete/0/events/bulk', { method: 'POST', query: { upsert: 'true' }, body: go.map(d => toEvent(d, z, lthr)) });
    const list = await call(key, '/athlete/0/events', { query }) || []; if (!Array.isArray(list)) throw { code: 'shape' };
    const there = list.filter(mine).sort((a, b) => num(b.id) - num(a.id)), seen = new Set(), extra = there.filter(e => { if (ran.has(e.external_id)) return false; if (!want.has(e.external_id) || seen.has(e.external_id)) return true; seen.add(e.external_id); return false; });
    for (const e of extra) await call(key, '/athlete/0/events/' + encodeURIComponent(e.id), { method: 'DELETE' }).catch(x => { if (x.code !== 'missing') throw x; });   // already gone is fine
    return { sent: go.length, there: seen.size, cleared: extra.length };
  }

  root.Watch = { toTrack, call, read, detail, send, toRun, toNight, toLaps, toPoints, script, toEvent, aim, TAG };
  if (typeof module !== 'undefined') module.exports = root.Watch;
})(typeof window !== 'undefined' ? window : globalThis);
