// Recording a run with the phone. iPhones stop giving location to web apps when the screen locks or another app opens, so
// every gap is noticed, told and left out. Nothing is trusted to memory: positions are saved every few seconds in small pieces.
(function (root) {
  const HEAD = 'run-coach-rec', PIECE = 'run-coach-rec-', FULL = 90, BAD = 35, now = () => Date.now();
  const keep = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch { return false; } } };

  /* ---------- what is on disk ---------- */
  const head = () => { try { const h = JSON.parse(keep.get(HEAD)); return h && h.start > 0 && Array.isArray(h.log) && h.log.length && Array.isArray(h.gaps) && h.piece >= 0 && h.beat >= h.start ? h : null; } catch { return null; } };
  function points(h) {
    const out = []; for (let n = 0; n <= h.piece; n++) { let a; try { a = JSON.parse(keep.get(PIECE + n)); } catch {} for (const q of Array.isArray(a) ? a : []) if (Array.isArray(q) && q.every(x => typeof x === 'number')) out.push({ t: h.start / 1000 + q[0], lat: q[1] / 1e6, lon: q[2] / 1e6, cut: !!q[3] }); } return out;
  }
  const wipe = () => { const h = head(); for (let n = 0; n <= (h?.piece || 0) + 1; n++) keep.set(PIECE + n, null); keep.set(HEAD, null); };
  const room = () => { const ok = keep.set(PIECE + 'room', 'x'.repeat(3e5)); keep.set(PIECE + 'room', null); return ok; };
  // Seconds the runner was moving by the clock: pauses out, time away from the screen out when location was needed.
  function clockOf(h, at = now()) { let s = 0, on = null; for (const [k, t] of h.log) { if (k === 'go') on = on ?? t; else if (on != null) { s += t - on; on = null; } } if (on != null) s += at - on; return Math.max(0, s / 1000); }

  /* ---------- the session as spoken steps ---------- */
  function stepsOf(w) {
    const out = [], word = m => m < 1 ? Math.round(m * 60) + ' seconds' : m === 1 ? 'one minute' : (Number.isInteger(m) ? m : Math.floor(m) + ' and a half') + ' minutes';
    for (const b of w?.blocks || []) { const rw = /^Run (\d+) min, walk (\d+) min/.exec(b.label); if (rw) { let left = b.min; while (left > 0.4) { const r = Math.min(+rw[1], left); out.push({ name: 'Run', sec: r * 60, say: `Run, ${word(+rw[1])}` }); left -= r; if (left > 0.4) { const k = Math.min(+rw[2], left); out.push({ name: 'Walk', sec: k * 60, say: `Walk, ${word(+rw[2])}` }); left -= k; } } continue; }
      const n = /^Rep (\d+)/.exec(b.label), name = n ? `Rep ${n[1]}` : b.label.replace(/, .*/, '').replace('Walk or slow jog', 'Walk or jog'); out.push({ name, sec: b.min * 60, say: `${name}, ${word(Math.round(b.min * 60) / 60)}` }); }
    return out;
  }
  const stepAt = (S, t) => { let a = 0; for (let i = 0; i < S.length; i++) { if (t < a + S[i].sec) return { i, left: a + S[i].sec - t }; a += S[i].sec; } return { i: S.length, left: 0 }; };

  /* ---------- one recording ---------- */
  class Recorder {
    constructor(o) { Object.assign(this, { gps: true, voice: true, unit: 1609.344, steps: [], on: () => {}, say: () => {} }, o); this.buf = []; this.track = []; this.lastFix = 0; this.acc = null; this.lastStep = -1; this.splits = 0; this.fix = null; this.jumps = 0; }
    begin(old) {
      if (old) { this.h = old; this.track = points(old); this.h.piece++; this.buf = []; if (old.log[old.log.length - 1][0] === 'go') { old.log.push(['stop', old.beat]); old.gaps.push({ at: old.beat, sec: Math.round((now() - old.beat) / 1000), why: 'screen' }); } old.log.push(['go', now()]); this.cutNext = true; this.away = null; const g = this.sum(); this.splits = Math.floor((g?.km || 0) * 1000 / this.unit); this.lastStep = stepAt(this.steps, this.time()).i; }
      else { wipe(); this.h = { v: 1, start: now(), beat: now(), gps: this.gps, plan: this.plan || null, steps: this.steps, log: [['go', now()]], gaps: [], piece: 0 }; }
      this.running = true; this.beat(true); this.tick(); this.timer = setInterval(() => this.tick(), 1000);
    }
    time() { return clockOf(this.h); }
    sum() { return this.track.length > 19 ? root.Files.fromTrack(this.track) : null; }
    // One position from the phone. Poor ones and impossible jumps are dropped.
    take(c, t = now()) {
      this.acc = c.accuracy; if (!this.running || this.away || !this.gps || !(c.accuracy <= BAD)) return; const p = { t: t / 1000, lat: c.latitude, lon: c.longitude }, q = this.track[this.track.length - 1];
      if (q && p.t - q.t < 0.8) return; if (q && !this.cutNext && p.t - q.t < 30 && root.Files.meters(q, p) / (p.t - q.t) > 8 && ++this.jumps < 4) return; this.jumps = 0;
      if (q && p.t - q.t > 30 && !this.cutNext) this.missed(q.t * 1000, t, 'signal'); if (this.cutNext) { p.cut = true; this.cutNext = false; } this.lastFix = t; this.track.push(p); this.buf.push([Math.round((t - this.h.start) / 100) / 10, Math.round(p.lat * 1e6), Math.round(p.lon * 1e6), p.cut ? 1 : 0]);
    }
    missed(a, b, why) { const sec = Math.round((b - a) / 1000); if (sec < 3) return; this.h.gaps.push({ at: Math.round(a), sec, why }); this.beat(true); this.on('gap', { sec, why }); }
    // The page was hidden or the screen locked. Time and distance both stop until it is back.
    hide() { if (!this.running || !this.gps || this.away) return; this.away = now(); this.h.log.push(['stop', this.away]); this.beat(true); }
    show() { if (!this.away) return; const a = this.away; this.away = null; this.cutNext = true; this.h.log.push(['go', now()]); this.missed(a, now(), 'screen'); }
    pause() { if (!this.running) return; this.running = false; this.h.log.push(['stop', now()]); this.beat(true); }
    resume() { if (this.running) return; this.running = true; this.cutNext = true; this.h.log.push(['go', now()]); this.beat(true); }
    beat(force) {
      const t = now(); if (!force && t - (this.saved || 0) < 5000) return; this.saved = t; this.h.beat = t; let ok = keep.set(PIECE + this.h.piece, JSON.stringify(this.buf)); if (this.buf.length >= FULL && ok) { this.h.piece++; this.buf = []; } ok = keep.set(HEAD, JSON.stringify(this.h)) && ok; if (!ok && !this.full) { this.full = true; this.on('full'); }
    }
    tick() {
      this.beat(); if (!this.running) return this.on('tick'); const t = this.time(), S = this.steps, k = stepAt(S, t);
      if (S.length && k.i !== this.lastStep) { this.lastStep = k.i; this.say(k.i < S.length ? S[k.i].say : 'That is the whole session. Finish when you are ready.'); }
      const d = this.gps ? (this.live = this.track.length < 1200 || !((this.beats = (this.beats || 0) + 1) % 4) || !this.live ? this.sum() : this.live) : null, n = d ? Math.floor(d.km * 1000 / this.unit) : 0; if (n > this.splits) { this.splits = n; const p = d.min * 60 / (d.km * 1000 / this.unit); this.say(`${n} ${this.unit > 1500 ? n === 1 ? 'mile' : 'miles' : n === 1 ? 'kilometer' : 'kilometers'}. Average ${Math.floor(p / 60)} ${Math.round(p % 60)}.`); }
      if (this.gps && this.lastFix) { const lost = now() - this.lastFix > 20000; if (lost !== !!this.lost) { this.lost = lost; this.say(lost ? 'GPS signal lost.' : 'GPS signal is back.'); } } this.on('tick');
    }
    stop() { clearInterval(this.timer); if (this.running) this.pause(); this.beat(true); }
  }
  // The finished run from what is on disk. add puts back missed stretches as a straight line, and says so.
  function result(h, add) {
    const P = points(h), f = h.gps ? root.Files.fromTrack(P) : null, clock = clockOf(h, h.beat), late = P.length ? Math.max(0, P[0].t - h.start / 1000) : 0, G = f ? f.gaps.filter(g => h.gaps.some(q => Math.abs(q.at / 1000 - g.t) < 40)) : [], extra = { sec: G.reduce((s, g) => s + g.sec, 0), km: G.reduce((s, g) => s + g.m, 0) / 1000 };
    if (!f) return { min: clock / 60, km: 0, clock, gaps: h.gaps, extra: { sec: 0, km: 0 } }; return { ...f, km: f.km + (add ? extra.km : 0), min: f.min + (add ? extra.sec / 60 : 0), clock, late, gaps: h.gaps, extra, est: add && extra.km > 0.02 ? 1 : undefined };
  }
  root.Record = { Recorder, head, points, result, wipe, room, stepsOf, stepAt, clockOf, BAD };
  if (typeof module !== 'undefined') module.exports = root.Record;
})(typeof window !== 'undefined' ? window : globalThis);
