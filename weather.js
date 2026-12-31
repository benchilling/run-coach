// The weather: what to ask for, what it means for a run, and the best hour to go. Nothing here changes the plan.
// The forecast is from Open-Meteo.com (CC BY 4.0, free for non-commercial use, no key). It only ever hears a rounded place.
(function (root) {
  const HOME = { lat: 37.3, lon: -121.9, name: 'San Jose' }, HOST = 'https://api.open-meteo.com';
  const VARS = ['temperature_2m', 'apparent_temperature', 'precipitation_probability', 'weather_code', 'wind_speed_10m', 'uv_index', 'is_day'];
  // One decimal is a square of about 7 by 5 miles, so the exact spot never leaves the phone.
  const round = x => Math.round(x * 10) / 10, url = p => `${HOST}/v1/forecast?latitude=${round(p.lat)}&longitude=${round(p.lon)}&hourly=${VARS.join(',')}&timezone=auto&forecast_days=8`;
  const kindOf = c => c >= 95 ? 'storm' : c >= 71 && c <= 77 || c === 85 || c === 86 ? 'snow' : c >= 51 && c <= 82 ? 'rain' : c === 45 || c === 48 ? 'fog' : c === 3 ? 'cloud' : c === 2 ? 'partly' : 'clear';
  const NAME = { clear: 'Clear', partly: 'Partly cloudy', cloud: 'Cloudy', fog: 'Fog', rain: 'Rain', snow: 'Snow', storm: 'Thunderstorms' };
  // An answer is treated as untrusted: only hours with sensible numbers come in. Temperatures in Celsius, wind in km/h.
  function parse(x) {
    const H = x?.hourly, off = x?.utc_offset_seconds; if (!Array.isArray(H?.time) || !Number.isFinite(off) || Math.abs(off) > 54000) return null;
    const n = (k, i, a, b, or) => { const v = H[k]?.[i]; return typeof v === 'number' && v >= a && v <= b ? v : or; }, h = [];
    H.time.slice(0, 240).forEach((t, i) => { const c = n(VARS[0], i, -70, 60), f = n(VARS[1], i, -90, 80, c); if (c == null || !/^\d{4}-\d\d-\d\dT\d\d:00$/.test(t)) return; h.push({ t, c, f, rain: n(VARS[2], i, 0, 100, 0), kind: kindOf(n(VARS[3], i, 0, 99, 0)), wind: n(VARS[4], i, 0, 400, 0), uv: n(VARS[5], i, 0, 20, 0), day: n(VARS[6], i, 0, 1, 1) }); });
    return h.length >= 24 ? { off, h } : null;
  }
  const local = (w, ms) => new Date(ms + w.off * 1000).toISOString(), hourOf = h => +h.t.slice(11, 13);
  const now = (w, ms) => { const k = local(w, ms).slice(0, 13); return w.h.find(h => h.t.slice(0, 13) === k) || null; };
  // How far an hour is from comfortable running. Cool, dry, calm and light is 0. These weights are a judgment, not a finding.
  const cost = h => (h.f < 4 ? 4 - h.f : h.f > 13 ? (h.f - 13) * 1.5 : 0) + h.rain * 0.12 + ({ storm: 60, snow: 20 }[h.kind] || 0) + Math.max(0, h.wind - 25) * 0.5 + Math.max(0, h.uv - 5) * 1.5 + (h.day ? 0 : 6);
  // The best start between 5 AM and 9 PM for a run of so many minutes. On the day itself only hours still ahead count.
  function best(w, date, min, ms) {
    const n = Math.max(1, Math.ceil(min / 60)), at = local(w, ms), first = at.slice(0, 10) === date ? +at.slice(11, 13) + (+at.slice(14, 16) > 30 ? 1 : 0) : at.slice(0, 10) > date ? 99 : 0, D = w.h.filter(h => h.t.startsWith(date)), all = [];
    for (let s = Math.max(5, first); s + n <= 21; s++) { const hs = D.filter(h => hourOf(h) >= s && hourOf(h) < s + n); if (hs.length === n) all.push({ from: s, to: s + n, hs, cost: hs.reduce((a, h) => a + cost(h), 0) / n }); }
    if (!all.length) return null; const b = all.reduce((a, x) => x.cost < a.cost - 0.01 ? x : a), lit = all.filter(x => x.hs.every(h => h.day)); return { ...b, ...sum(b.hs), any: lit.length > 3 && Math.max(...lit.map(x => x.cost)) - b.cost < 4 };
  }
  const RANK = ['storm', 'snow', 'rain', 'fog', 'cloud', 'partly', 'clear'];
  const sum = hs => ({ c: hs.reduce((a, h) => a + h.c, 0) / hs.length, f: hs.reduce((a, h) => a + h.f, 0) / hs.length, hi: Math.max(...hs.map(h => h.f)), lo: Math.min(...hs.map(h => h.f)), rain: Math.max(...hs.map(h => h.rain)), wind: Math.max(...hs.map(h => h.wind)), uv: Math.max(...hs.map(h => h.uv)), dark: hs.some(h => !h.day), kind: RANK.find(k => hs.some(h => h.kind === k)) });
  // What to know before going out, the most important first. x comes from best() or sum().
  function tips(x) {
    const o = [];
    if (x.kind === 'storm') o.push('Thunderstorms are possible. Run indoors or wait. If you hear thunder, get inside.');
    if (x.hi >= 39) o.push('Dangerously hot. Run indoors or rest.');
    else if (x.hi >= 32) o.push('Very hot. Run indoors if you can. Outside, keep it short and easy, and stop if you feel dizzy, sick or chilled.');
    else if (x.hi >= 25) o.push('Hot. The same effort will be slower, so go by effort, not pace. Bring water and walk when you need to.');
    if (x.lo <= 1 && (x.rain >= 40 || x.kind === 'snow')) o.push('The ground may be icy. A treadmill is a good choice.');
    else if (x.lo <= 4) o.push('Cold. Wear layers and gloves, and take the first ten minutes gently.');
    if (x.kind !== 'storm' && x.rain >= 40 && x.kind !== 'snow') o.push('Rain is likely. A cap keeps it out of your eyes.');
    if (x.wind >= 30) o.push('Windy. Start into the wind so it helps you home.');
    if (x.uv >= 6) o.push('Strong sun. Wear sunscreen and a hat.');
    if (x.dark) o.push('Partly dark. Wear a light and something reflective.');
    return o.slice(0, 3);
  }
  // What the quail wears.
  const wear = x => ['rain', 'storm'].includes(x.kind) ? 'hat' : x.f <= 6 || x.kind === 'snow' ? 'scarf' : x.f >= 22 && x.day !== 0 && !x.dark && ['clear', 'partly'].includes(x.kind) ? 'shades' : '';
  const deg = (c, us) => Math.round(us ? c * 9 / 5 + 32 : c) + '°', H12 = h => (h % 12 || 12), AP = h => h % 24 < 12 ? 'AM' : 'PM', hour = h => `${H12(h)} ${AP(h)}`, span = (a, b) => AP(a) === AP(b) ? `${H12(a)} to ${hour(b)}` : `${hour(a)} to ${hour(b)}`;

  const CLOUD = 'M8 20a5.5 5.5 0 0 1 .6-11A7.5 7.5 0 0 1 23 10.5A5 5 0 0 1 22.5 20Z', UP = 'M7 14a4.5 4.5 0 0 1 .5-9A7 7 0 0 1 20.5 5.5A4.5 4.5 0 0 1 21 14Z';
  const icon = (kind, day = 1) => { const p = (d, f = 'currentColor') => `<path d="${d}" fill="${f}"/>`, l = d => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`, sun = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${day ? 'var(--go)' : 'currentColor'}"/>`;
    const IN = { clear: day ? sun(14, 11, 5.6) + l('M14 1.5V2M14 20V20.5M4.5 11H4M24 11H23.5M7.3 4.3L7 4M21 18L20.7 17.7M7.3 17.7L7 18M21 4L20.7 4.3') : p('M20 4A9 9 0 1 0 23 17A7.5 7.5 0 0 1 20 4Z'), partly: sun(19, 7.5, 5.5) + p(CLOUD), cloud: p(CLOUD), fog: l('M5 5H20M8 11H24M4 17H18'), rain: p(UP) + l('M9.5 17.5L8.5 20.5M15 17.5L14 20.5M20.5 17.5L19.5 20.5'), snow: p(UP) + l('M9 18.5V18.6M14.5 20V20.1M20 18.5V18.6'), storm: p(UP) + p('M15 12L10 18H13.5L12 22L18 16H14.5L16.5 12Z', 'var(--go)') };
    return `<svg viewBox="0 0 28 22" aria-hidden="true">${IN[kind] || IN.clear}</svg>`; };
  // The day as a hill of heat, from 5 AM to 10 PM. b: the best window, lit. Read as text by the table beside it.
  function hill(w, date, b, us, at) {
    const hs = w.h.filter(h => h.t.startsWith(date) && hourOf(h) >= 5 && hourOf(h) <= 21); if (hs.length < 3) return ''; const X = h => 16 + (h - 5) / 16 * 308, lo = Math.min(...hs.map(h => h.f)), hi = Math.max(...hs.map(h => h.f)), Y = f => 128 - (f - lo) / Math.max(8, hi - lo) * 62, n = x => x.toFixed(1), y = h => { const a = hs.find(q => hourOf(q) === Math.floor(h)) || hs[hs.length - 1], z = hs.find(q => hourOf(q) === Math.ceil(h)) || a; return Y(a.f + (z.f - a.f) * (h % 1)); };
    const run = (a, z) => { let d = ''; for (let h = a; h <= z + 1e-6; h += 0.25) d += `${d ? 'L' : 'M'}${n(X(h))} ${n(y(h))}`; return d; }, a0 = hourOf(hs[0]), z0 = hourOf(hs[hs.length - 1]), show = [6, 9, 12, 15, 18, 21].filter(h => h >= a0 && h <= z0);
    const band = b && `${run(b.from, Math.min(b.to, z0))}V164H${n(X(b.from))}Z`, me = at != null && at >= a0 && at <= z0 ? `<circle cx="${n(X(at))}" cy="${n(y(at))}" r="6.5" fill="var(--card)" stroke="var(--ink)" stroke-width="3"/>` : '';
    return `<svg class="heat" viewBox="0 0 340 192" role="img" aria-label="Feels like ${deg(lo, us)} to ${deg(hi, us)} between ${hour(a0)} and ${hour(z0)}${b ? `. Best ${span(b.from, b.to)}` : ''}"><path d="${run(a0, z0)}V164H${n(X(a0))}Z" fill="var(--hillc)"/>${b ? `<path d="${band}" fill="var(--go)"/>` : ''}<path d="${run(a0, z0)}" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${me}${show.map(h => { const q = hs.find(o => hourOf(o) === h); return `<svg x="${n(X(h) - 12)}" y="2" width="24" height="19" viewBox="0 0 28 22">${icon(q.kind, q.day).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</svg><text x="${n(X(h))}" y="42" class="v">${deg(q.f, us)}</text><text x="${n(X(h))}" y="184">${H12(h)}${h < 12 ? 'a' : 'p'}</text>`; }).join('')}</svg>`;
  }
  root.Weather = { HOME, HOST, NAME, round, url, parse, kindOf, now, best, sum, tips, wear, deg, hour, span, icon, hill, cost, hourOf };
  if (typeof module !== 'undefined') module.exports = root.Weather;
})(typeof window !== 'undefined' ? window : globalThis);
