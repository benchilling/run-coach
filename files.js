// Run files and routes: GPX and TCX in, GPX out, and one way to turn positions into a run. No page access except reading XML.
// A route is kept inside the run as map: a list of unbroken pieces, each [lat, lon, seconds, then differences...] in whole
// numbers (1e-5 degrees), thinned to 500 points. t0 is the start in seconds since 1970.
(function (root) {
  const RAD = Math.PI / 180, num = x => { const n = parseFloat(x); return isFinite(n) ? n : null; };
  const meters = (a, b) => { const x = (b.lon - a.lon) * RAD * Math.cos((a.lat + b.lat) / 2 * RAD), y = (b.lat - a.lat) * RAD; return Math.hypot(x, y) * 6371008.8; };
  const GAP = 30, STEP = 15, KEEP = 500;   // seconds without a position, meters moved before distance counts, points kept

  // Average each position over about five seconds, inside one unbroken piece.
  function smooth(P) {
    let a = 0, b = 0, la = 0, lo = 0; const out = [];
    for (let i = 0; i < P.length; i++) { while (b < P.length && P[b].t <= P[i].t + 2.5) { la += P[b].lat; lo += P[b].lon; b++; } while (P[a].t < P[i].t - 2.5) { la -= P[a].lat; lo -= P[a].lon; a++; } out.push({ ...P[i], lat: la / (b - a), lon: lo / (b - a) }); }
    return out;
  }
  // points: [{ t (s), lat, lon, hr?, cut? }] in time order. cut starts a new piece. Returns null when there is no run in them.
  function fromTrack(points, gap = GAP) {
    const P = points.filter(p => isFinite(p.t) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180 && !(p.lat === 0 && p.lon === 0)).sort((a, b) => a.t - b.t); if (P.length < 20) return null;
    const parts = [], gaps = []; let cur = [];
    P.forEach((p, i) => { const q = P[i - 1]; if (q && (p.cut || p.t - q.t > gap)) { parts.push(cur); cur = []; gaps.push({ t: q.t, sec: p.t - q.t, m: meters(q, p) }); } if (!q || p.t > q.t || !cur.length) cur.push(p); }); parts.push(cur);
    let m = 0, sec = 0; const line = [], samples = [];
    for (const part of parts) {
      if (part.length < 2) continue; const S = smooth(part), keep = [S[0]]; let last = S[0]; samples.push({ m, sec, hr: S[0].hr || null, cut: 1 });
      for (const p of S) { const d = meters(last, p), end = p === S[S.length - 1]; if (d >= STEP || end && d > 5) { m += d; last = p; keep.push(p); } samples.push({ m, sec: sec + p.t - S[0].t, hr: p.hr || null }); }
      sec += S[S.length - 1].t - S[0].t; line.push(keep);
    }
    if (m < 100 || sec < 60) return null;
    const hrs = P.map(p => p.hr).filter(h => h > 40 && h < 230), total = line.reduce((n, l) => n + l.length, 0), every = Math.max(1, total / KEEP), t0 = Math.round(P[0].t);
    const map = line.filter(l => l.length > 1).map(l => { const n = Math.max(2, Math.round(l.length / every)), pick = [...Array(n)].map((_, i) => l[Math.round(i * (l.length - 1) / (n - 1))]), out = []; let a = 0, o = 0, t = 0; for (const p of pick) { const A = Math.round(p.lat * 1e5), O = Math.round(p.lon * 1e5), T = Math.round(p.t - t0); out.push(A - a, O - o, T - t); a = A; o = O; t = T; } return out; });
    // 120 evenly spaced samples for the charts: distance so far in km, speed in m/s, heart rate.
    const pts = [], N = 120, at = d => { let lo = 0, hi = samples.length - 1; while (lo < hi) { const k = lo + hi >> 1; samples[k].m < d ? lo = k + 1 : hi = k; } return lo; }; let i0 = 0;
    for (let i = 1; i <= N; i++) { const i1 = at(m * i / N), a = samples[i0], b = samples[i1], h = samples.slice(i0, i1 + 1).map(x => x.hr).filter(Boolean); if (b.sec > a.sec && b.m > a.m) { pts.push([+(b.m / 1000).toFixed(3), +((b.m - a.m) / (b.sec - a.sec)).toFixed(2), h.length ? Math.round(h.reduce((x, y) => x + y, 0) / h.length) : null]); i0 = i1; } }
    return { km: Math.round(m) / 1000, min: sec / 60, t0, hr: hrs.length > P.length / 2 ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : null, maxhr: hrs.length > P.length / 2 ? Math.max(...hrs) : null, pts, map, gaps };
  }
  const unpack = map => (Array.isArray(map) ? map : []).map(l => { let a = 0, o = 0, t = 0; const out = []; for (let i = 0; i + 2 < l.length; i += 3) { a += l[i]; o += l[i + 1]; t += l[i + 2]; out.push({ lat: a / 1e5, lon: o / 1e5, t }); } return out; }).filter(l => l.length > 1);

  /* ---------- reading ---------- */
  const kids = (e, t) => [...e.getElementsByTagNameNS('*', t)], first = (e, t) => kids(e, t)[0]?.textContent.trim(), secsOf = s => { const x = Date.parse(s); return isNaN(x) ? NaN : x / 1000; };
  const RUN = /run|jog|treadmill|track/i, NOT = /rid|cycl|bik|walk|hik|swim|row|ski|drive|car/i, NOTNAME = /\b(rid(e|es|ing)|bik|bicycl|cycl|walk|hik|swim|row(ing)?\b|ski|drive|driving|car\b)/i;
  function readGpx(doc) {
    const out = [], own = doc.documentElement.getAttribute('creator') === 'Run coach';   // our own files are thinned, and their pieces already mark every break
    for (const trk of kids(doc, 'trk')) {
      const type = [...trk.children].find(c => c.localName === 'type')?.textContent.trim() || '', name = [...trk.children].find(c => c.localName === 'name')?.textContent.trim() || '', P = [];
      for (const seg of kids(trk, 'trkseg')) kids(seg, 'trkpt').forEach((p, i) => P.push({ lat: num(p.getAttribute('lat')), lon: num(p.getAttribute('lon')), t: secsOf(first(p, 'time')), hr: num(first(p, 'hr')), cut: i === 0 && P.length > 0 }));
      if (P.length && P.every(p => isNaN(p.t))) { out.push({ bad: 'times' }); continue; }
      const r = fromTrack(P, own ? Infinity : GAP); if (!r) { out.push({ bad: 'short' }); continue; } const v = r.km * 1000 / r.min / 60;
      out.push(NOT.test(type) && !RUN.test(type) || !RUN.test(type) && (NOTNAME.test(name) && !RUN.test(name) || v < 1.3 || v > 6.5) ? { bad: 'sport' } : { ...r, name });
    }
    return out;
  }
  function readTcx(doc) {
    const out = [];
    for (const a of kids(doc, 'Activity')) {
      if (a.getAttribute('Sport') && !/run|other/i.test(a.getAttribute('Sport'))) { out.push({ bad: 'sport' }); continue; }
      const kid = (l, t) => num([...l.children].find(c => c.localName === t)?.textContent) || 0, L = kids(a, 'Lap'), T = kids(a, 'Trackpoint').map(p => ({ t: secsOf(first(p, 'Time')), km: num(first(p, 'DistanceMeters')) == null ? null : num(first(p, 'DistanceMeters')) / 1000, hr: num(kids(p, 'HeartRateBpm')[0]?.textContent), lat: num(first(p, 'LatitudeDegrees')), lon: num(first(p, 'LongitudeDegrees')) })).filter(p => p.t);
      const D = T.filter(p => p.km != null), hrs = T.map(p => p.hr).filter(Boolean), geo = T.filter(p => p.lat != null && p.lon != null), track = geo.length > 20 ? fromTrack(geo) : null, t0 = secsOf(L[0]?.getAttribute('StartTime') || first(a, 'Id')) || T[0]?.t;
      const laps = L.map(l => { const h = num(kids(l, 'AverageHeartRateBpm')[0]?.textContent); return { km: kid(l, 'DistanceMeters') / 1000, min: kid(l, 'TotalTimeSeconds') / 60, hr: h || null }; }).filter(l => l.km > 0.02 && l.min > 0.1), pts = [];
      if (D.length > 20) { const N = Math.min(120, Math.floor(D.length / 2)), step = (D.length - 1) / N; for (let i = 1; i <= N; i++) { const x = Math.round((i - 1) * step), y = Math.round(i * step), dk = D[y].km - D[x].km, dm = D[y].t - D[x].t, h = D.slice(x, y + 1).map(p => p.hr).filter(Boolean); if (dm > 0 && dk >= 0) pts.push([+D[y].km.toFixed(3), +(dk * 1000 / dm).toFixed(2), h.length ? Math.round(h.reduce((p, q) => p + q, 0) / h.length) : null]); } }
      const km = L.reduce((s, l) => s + kid(l, 'DistanceMeters'), 0) / 1000 || track?.km || 0, min = L.reduce((s, l) => s + kid(l, 'TotalTimeSeconds'), 0) / 60 || track?.min || 0;
      if (!(km > 0.1) || !(min > 1) || !t0) { out.push({ bad: 'short' }); continue; }
      out.push({ km, min, t0: Math.round(t0), hr: hrs.length ? hrs.reduce((p, q) => p + q, 0) / hrs.length : null, maxhr: hrs.length ? Math.max(...hrs) : null, pts: pts.length ? pts : track?.pts || [], map: track?.map || [], laps: laps.length > 1 ? laps : [], tread: !geo.length, watch: /coros/i.test(kids(a, 'Creator')[0]?.textContent || '') });
    }
    return out;
  }
  // text of one file in, runs or reasons out. Each item is a run or { bad: 'sport' | 'short' | 'times' | 'format' | 'fit' }.
  function read(text, name = '') {
    if (/\.fit(\.gz)?$/i.test(name)) return [{ bad: 'fit' }]; const doc = new DOMParser().parseFromString(text.trimStart(), 'text/xml'); if (kids(doc, 'parsererror').length || !doc.documentElement) return [{ bad: 'format' }];
    const k = doc.documentElement.localName, r = k === 'gpx' ? readGpx(doc) : k === 'TrainingCenterDatabase' ? readTcx(doc) : [{ bad: 'format' }]; return r.length ? r : [{ bad: 'short' }];
  }

  /* ---------- writing ---------- */
  const x = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]).replace(/[^\t\n\r\x20-\uFFFD]/g, '');
  function gpx(run, title) {
    const parts = unpack(run.map); if (!parts.length || !run.t0) return null; const time = t => new Date((run.t0 + t) * 1000).toISOString().replace('.000', '');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Run coach" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><time>${time(0)}</time></metadata>\n<trk><name>${x(title)}</name><type>running</type>\n${parts.map(l => `<trkseg>\n${l.map(p => `<trkpt lat="${p.lat.toFixed(5)}" lon="${p.lon.toFixed(5)}"><time>${time(p.t)}</time></trkpt>`).join('\n')}\n</trkseg>`).join('\n')}\n</trk>\n</gpx>\n`;
  }

  /* ---------- drawing ---------- */
  // Web Mercator, so the route lines up with standard street images. Returns pixel paths and the images behind them.
  function layout(map, W, H) {
    const L = unpack(map), A = L.flat(); if (!A.length) return null; const X = lon => (lon + 180) / 360, Y = lat => (1 - Math.asinh(Math.tan(lat * RAD)) / Math.PI) / 2, xs = A.map(p => X(p.lon)), ys = A.map(p => Y(p.lat)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const f = Math.min(17.4, Math.log2(Math.min((W - 40) / Math.max(1e-9, x1 - x0), (H - 40) / Math.max(1e-9, y1 - y0)) / 256)), z = Math.min(17, Math.round(f)), size = 256 * 2 ** (f - z), s = 256 * 2 ** f, ox = (x0 + x1) / 2 * s - W / 2, oy = (y0 + y1) / 2 * s - H / 2, tiles = [];
    for (let i = Math.floor(ox / size); i * size < ox + W; i++) for (let j = Math.floor(oy / size); j * size < oy + H; j++) if (j >= 0 && j < 2 ** z) tiles.push({ z, x: ((i % 2 ** z) + 2 ** z) % 2 ** z, y: j, left: i * size - ox, top: j * size - oy });
    let m = 0; const parts = L.map(l => l.map((p, i) => { if (i) m += meters(l[i - 1], p); return { x: X(p.lon) * s - ox, y: Y(p.lat) * s - oy, m, v: i && p.t > l[i - 1].t ? meters(l[i - 1], p) / (p.t - l[i - 1].t) : 0 }; })); return { parts, tiles, m, size };
  }

  root.Files = { fromTrack, unpack, read, gpx, layout, meters, GAP };
  if (typeof module !== 'undefined') module.exports = root.Files;
})(typeof window !== 'undefined' ? window : globalThis);
