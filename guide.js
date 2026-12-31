// Guided runs. Every line the coach can say, when it is said in a session, and one sound file per session.
// It has to be one file: a phone with a locked screen stops the app, but it keeps playing a sound that has already begun.
(function (root) {
  const W = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'], TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'], num = n => n < 20 ? W[n] : n < 100 ? TENS[Math.floor(n / 10)] + (n % 10 ? '-' + W[n % 10] : '') : 'a hundred' + (n > 100 ? ' and ' + num(n - 100) : ''), Cap = t => t[0].toUpperCase() + t.slice(1);
  const SAY = {
    // openings
    in_easy1: 'Easy run today. The only job is to finish feeling like you could do it again. If you can\'t talk in full sentences, slow down, or walk for a bit.', in_easy2: 'An easy one today. Easy runs build most of your fitness, so there is nothing to prove. Keep it light, and let the pace be whatever it is.', in_easy3: 'Easy run. Start slower than you think you need to. You can always settle in later.',
    in_recovery: 'Recovery run today. This should feel almost too slow. Walk breaks are fine.', in_strides: 'Easy running today, with a few strides near the end. A stride is a short, smooth pick-up. Quick, but never a sprint.', in_long1: 'Long run today. Start slower than you want to. If you are out with the club, run your own distance, at your own pace.', in_long2: 'It\'s the long run. Patience is the whole skill today. Nice and easy, and we\'ll break it into pieces.',
    in_longhm: 'Long run today, with a stronger finish. Everything before the finish is easy, so save it. The last part is at half marathon effort.', in_rw: 'Run and walk today. The walk breaks are part of the plan, so take every one of them, even when you feel good.', in_sub: 'Controlled reps today. Comfortably hard, and one step below your limit. If you finish thinking you could do one more, you got it right.',
    in_threshold: 'Threshold reps today. Strong, but steady. You could say a few words, but not tell a story.', in_tempo: 'Tempo run today. One steady block, at a strong effort you can hold all the way.', in_hm: 'Half marathon reps today. This is race rhythm. Smooth, patient, and the same from the first one to the last.', in_vo2: 'Long speed reps today. These are hard, and the recoveries are generous on purpose. Make the last one as good as the first.',
    in_short: 'Speed today. Quick and relaxed. Fast feet, loose shoulders, and a full recovery every time.', in_hills: 'Hills today. Short steps, tall posture, and push the ground away. Walk all the way back down after each one.', in_test: 'Test day. After the warm-up, you\'ll run at the hardest pace you can hold for the whole block. Start a little slower than feels right.', in_tuneup: 'Tune-up day. Settle in for the first third, hold the middle, and then race the end.', in_sharp: 'Race week. This one is short, and easy to recover from. The fitness is already there. Today just wakes up your legs.',
    safe: 'And if something hurts in one spot, stop, and walk home. That is always the right call.', ears: 'Keep the volume low enough to hear traffic.',
    // warm-up, reps, recoveries
    warm: 'Warm up first. Easy running, and let it come to you.', warm_mid: 'Nice and loose. Roll your shoulders back, and let your arms swing.', soon: 'The first one starts in one minute.', next30: 'Thirty seconds to the next one.', last: 'Last one.', c3: 'Three.', c2: 'Two.', c1: 'One.', go: 'Go!', half: 'Halfway.', min1: 'One minute left.', ten: 'Ten seconds.', off: 'And ease off.',
    r_walk: 'Walk, or jog if you feel good.', r_jog: 'Slow jog now.', r_down: 'Walk back down.', r_float: 'Walk it off.', past: 'You\'re past halfway now.', done: 'That was the last one. Really good work.', cool: 'Cool down now. Very easy, and let your breathing settle.',
    f_sub: 'Comfortably hard. You should still be able to speak in short sentences.', f_threshold: 'Strong and steady. A few words at a time is about right.', f_tempo: 'Settle into it. Strong, even, and under control.', f_hm: 'Race rhythm. Smooth and patient.', f_vo2: 'Hard, but not all out. Build into it.', f_short: 'Quick and loose. Stay relaxed.', f_hills: 'Drive up. Eyes on the top.', f_strides: 'Smooth, tall and quick.', f_test: 'Hold back a little. The first five minutes should feel almost too easy.', f_race10: 'Settle in. Find a rhythm you can keep.',
    t_mid: 'Even effort. Same again for the next few minutes.', t_late: 'This is where it gets honest. Hold your form, and hold the pace.', t_end: 'Two minutes left. Whatever is there, use it.',
    form1: 'Check your shoulders. Let them drop.', form2: 'Relax your hands. No fists.', form3: 'Quick, light steps.', form4: 'Run tall. Look ahead, not at your feet.', form5: 'Breathe all the way out. The breath in takes care of itself.', form6: 'Loose jaw. Loose face.', form7: 'If it\'s slipping, ease off a little and hold it there. Steady beats fast.', form8: 'Just this minute. Run this one well.',
    // easy running
    e1: 'Quick check. Say a full sentence out loud. If that was hard, slow down.', e2: 'If this feels too easy, that\'s exactly right.', e3: 'Most of the running that the best marathoners do is easy. You\'re doing the same thing they do.', e4: 'You get fitter between runs, not during them. Easy days are what make the hard days work.', e5: 'Your heart rate drifting up late in a run is normal, especially when it\'s warm. Just ease off a touch.', e6: 'Listen to your feet for a moment. Quiet feet are usually relaxed feet.', e7: 'Walking for a minute doesn\'t undo anything. Take one whenever you need it.', e8: 'Think of one thing about this run that would have been harder a month ago.', e9: 'Shoulders down, hands loose, eyes up. That\'s all the technique you need today.', e10: 'No need to look at your watch. If you can chat, the pace is right.',
    l1: 'If you brought food or a gel, take some now, with water.', l2: 'Practice on long runs what you plan to eat on race day. Little and often works well for most people.', l3: 'This is the part that counts. Tired legs, easy pace. Stay patient.', l4: 'Only think about the next ten minutes. Then the ten after that.', half_run: 'That\'s halfway. A good time to turn around, if you\'re running out and back.', five: 'Five minutes to go.', finish: 'The easy part is done. Now build up to half marathon effort. Smooth, not sudden.', strides_soon: 'Strides are next. Twenty seconds each, with a full walk after every one.',
    run: 'Run.', walk: 'Walk.', rw1: 'That\'s it. Slow is fine. Slow is the plan.', rw2: 'You\'re halfway through. Keep taking those walks.', rw3: 'You\'re doing it. This is how runners are made.', rw4: 'Nearly there. Finish it just as easy as you started.',
    end: 'That\'s the whole session. Walk for a few minutes before you stop. Well done.', end_easy: 'And that\'s it. Another one done. Runs like this are the ones that add up.', end_long: 'That\'s your long run done. Have some food and something to drink within the hour, and take the rest of the day easy.', end_test: 'Done! That was a big effort. The app will turn it into your new paces, once the distance is in.', test: 'This is your coach. If you can hear this, you\'re ready to go.'
  };
  for (const n of [3, 4, 5, 6, 7, 8]) for (let i = 1; i < n; i++) SAY[`n${i}_${n}`] = `Number ${num(i)} of ${num(n)}.`;
  for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 35, 40]) SAY['m' + m * 60] = m === 1 ? 'One minute.' : `${Cap(num(Math.floor(m)))}${m % 1 ? ' and a half' : ''} minutes.`; for (const s of [10, 20, 45]) SAY['m' + s] = `${Cap(num(s))} seconds.`;
  for (let m = 10; m <= 180; m += 10) SAY['d' + m] = m === 60 ? 'One hour done.' : m === 120 ? 'Two hours done.' : m === 180 ? 'Three hours done.' : m === 90 ? 'An hour and a half done.' : `${Cap(num(m))} minutes done.`;
  const paceSay = (sec, u) => { const m = Math.floor(sec / 60), s = sec % 60; return `Aim for about ${num(m)} ${s === 0 ? 'minutes' : s < 10 ? 'oh ' + num(s) : num(s)} ${u === 'mi' ? 'a mile' : 'a kilometer'}.`; }, PACES = { mi: [270, 1020], km: [165, 640] };

  /* ---------- the session as steps ---------- */
  const KIND = l => /^(Rep|Stride)/.test(l) ? 'rep' : /^Warm-up/.test(l) ? 'warm' : /^Cool-down/.test(l) ? 'cool' : /^(Walk|Slow jog)/.test(l) ? 'rec' : /test$|^Tempo|tune-up$|^Half marathon effort/.test(l) ? 'block' : 'easy';
  function steps(w) {
    const out = []; let t = 0; const add = (kind, name, sec, z) => { out.push({ kind, name, sec, z, t }); t += sec; };
    for (const b of w.blocks || []) {
      const rw = /^Run (\d+) min, walk (\d+) min/.exec(b.label); if (rw) { let left = Math.round(b.min * 60); for (let i = 0; left > 20; i++) { const sec = Math.min(left, rw[1 + i % 2] * 60); add(i % 2 ? 'rww' : 'rwr', i % 2 ? 'Walk' : 'Run', sec, b.z); left -= sec; } if (left && out.length) { out[out.length - 1].sec += left; t += left; } continue; }
      const k = KIND(b.label); add(k, k === 'rep' ? `${w.type === 'strides' || b.z === 'strides' ? 'Stride' : 'Rep'} ${out.filter(x => x.kind === 'rep').length + 1}` : k === 'easy' ? 'Easy' : k === 'rec' ? /down/.test(b.label) ? 'Walk down' : 'Walk or jog' : b.label, Math.round(b.min * 60), b.z);
    }
    return out;
  }
  const guided = w => !!w && w.type !== 'rest' && w.type !== 'race' && !!w.blocks?.length;

  /* ---------- what is said when ---------- */
  // o: len(id) seconds, pace {zone: seconds per unit}, seed (a day number, so lines rotate)
  function script(w, o) {
    const S = steps(w), end = S.reduce((s, x) => s + x.sec, 0), hard = [], soft = [], len = ids => ids.reduce((s, x) => s + o.len(x) + 0.35, 0), turn = {}, from = (k, n) => { const i = turn[k] = (turn[k] ?? (o.seed || 0)) + 1; return k + (i % n + 1); };
    const say = (t, ids, pri = 2, slack = 20) => { ids = ids.filter(x => SAY[x] || /^p\d/.test(x)); if (ids.length) soft.push({ t, ids, pri, slack }); }, on = (t, ...ids) => hard.push({ t, ids }), R = S.filter(x => x.kind === 'rep'), N = R.length, rw = S.some(x => x.kind === 'rwr'), key = !['easy', 'recovery', 'long', 'strides'].includes(w.type), long = /^long/.test(w.type);
    const intro = rw ? 'in_rw' : ['easy', 'long'].includes(w.type) ? 'in_' + w.type + ((o.seed || 0) % (w.type === 'easy' ? 3 : 2) + 1) : 'in_' + w.type, first = [intro, ...(key ? ['safe'] : []), 'ears', ...(S[0]?.kind === 'warm' ? ['warm'] : [])]; if (rw) on(0.5, 'run'); say(rw ? 3 : 1.5, first, 0, 4);
    const lead = 2 + len(first);
    S.forEach((x, i) => {
      const T = x.t, E = T + x.sec, prev = S[i - 1], next = S[i + 1], n = R.indexOf(x) + 1;
      if (x.kind === 'rep' || x.kind === 'block' && w.type !== 'longhm') {
        const p = 'p' + Math.round((o.pace?.[x.z] || 0) / 5) * 5, call = (x.kind === 'rep' ? [n === N ? 'last' : `n${n}_${N}`, 'm' + x.sec] : ['m' + x.sec]).filter(id => SAY[id]); if (n < 2 && x.sec >= 60 && o.pace?.[x.z]) call.push(p);
        if (prev) { on(T - 3, 'c3'); on(T - 2, 'c2'); on(T - 1, 'c1'); say(T - 3.6 - len(call), call, 0, 3); if (n < 2 && prev.sec >= 180) say(T - 62, [x.z === 'strides' ? 'strides_soon' : x.kind === 'rep' ? 'soon' : ''], 1, 12); else if (n > 1 && prev.sec >= 90) say(T - 30, ['next30'], 1, 4); } on(T, 'go');
        if (n < 2 || n === 3) say(T + 3, ['f_' + (x.kind === 'block' && w.type === 'test' ? 'test' : x.z)], 1, 8);
        if (x.sec >= 180) { say(T + x.sec / 2, ['half'], 1, 4); say(E - 60, ['min1'], 1, 4); if (x.kind === 'rep') { say(T + x.sec * 0.27, [from('form', 8)], 2, 10); if (x.sec >= 360) say(T + x.sec * 0.7, [from('form', 8)], 2, 12); } }
        if (x.kind === 'block') { for (let q = T + 270; q < E - 200; q += 270) say(q, [q > T + x.sec * 0.62 && !turn.late ? (turn.late = 1, 't_late') : (q - T) % 540 ? from('form', 8) : 't_mid'], 2, 25); if (x.sec >= 900) say(E - 120, [w.type === 'test' ? 't_end' : ''], 1, 5); }
        if (x.sec >= 45) say(E - 10, ['ten'], 1, 1.5);
        const r = next?.kind === 'rec' && n < N ? [/down/.test(next.name) ? 'r_down' : x.z === 'strides' || x.z === 'short' ? 'r_float' : next.z === 'recovery' ? 'r_jog' : 'r_walk', 'm' + next.sec] : []; if (next) on(E, 'off'); if (n === N && N) say(E + 1.6, ['done'], 1, 6); else say(E + 1.6, [...r, ...(N >= 4 && n === Math.floor(N / 2) + 1 ? ['past'] : [])], 1, 6);
      } else if (x.kind === 'block') { say(T - len(['finish']) - 1, ['finish'], 0, 6); on(T, 'go'); say(T + 40, ['f_hm'], 1, 20); say(T + x.sec / 2, ['half'], 1, 6); for (let q = T + 240; q < E - 120; q += 300) say(q, [from('form', 8)], 2, 30); say(E - 60, ['min1'], 1, 4); if (next) on(E, 'off'); }
      else if (x.kind === 'warm') { if (x.sec >= 360) say(Math.max(T + x.sec * 0.5, lead + 20), ['warm_mid'], 2, 40); }
      else if (x.kind === 'cool') say(T + 5, ['cool'], 1, 20);
      else if (x.kind === 'rwr') { if (i) on(T, 'run'); } else if (x.kind === 'rww') on(T, 'walk');
      else if (x.kind === 'easy') {
        const alone = S.length === 1, a = Math.max(T, i ? 0 : lead) + 150; if (alone && end >= 1200) say(end / 2, ['half_run'], 1, 25); if (alone || !next) { if (end >= 1200) say(E - 300, ['five'], 1, 10); }
        for (let m = 10; m * 60 < E - 200 && m <= 180; m += 10) if (m * 60 > T + 60 && Math.abs(m * 60 - end / 2) > 100) say(m * 60, ['d' + m], 1, 15);
        if (long && end >= 4500) { let k = 0; for (let m = 40; m * 60 < end - 900; m += 30) say(m * 60 + 45, [k++ === 1 ? 'l2' : 'l1'], 1, 60); say(T + x.sec * 0.72, ['l3'], 1, 90); say(T + x.sec * 0.84, ['l4'], 2, 90); }
        for (let q = a; q < E - 100; q += long ? 420 : 270) say(q, [from('e', 10)], 2, 50);
      }
    });
    if (rw) { const c = S.filter(x => x.kind === 'rwr' && x.t > lead + 20), near = t => c.length ? c.reduce((b, x) => Math.abs(x.t - t) < Math.abs(b.t - t) ? x : b).t + 4 : t; for (const [t, id] of [[end * 0.25, 'rw1'], [end * 0.5, 'rw2'], [end * 0.72, 'rw3'], [end - 200, 'rw4']]) say(near(t), [id], 1, 12); }
    const last = w.type === 'test' ? 'end_test' : long ? 'end_long' : key ? 'end' : 'end_easy';
    // Timed calls first, each at its exact second. Then the rest by importance, moved a little or left out, never on top of each other.
    const E = hard.map(x => ({ ...x, a: x.t, b: x.t + len(x.ids) - 0.35, hard: 1 })), free = (a, b) => a >= 0 && b <= end - 0.5 && E.every(x => b + 0.25 <= x.a || a >= x.b + 0.25);
    for (const x of soft.sort((p, q) => p.pri - q.pri || p.t - q.t)) { const d = len(x.ids); for (let k = 0; k <= x.slack * 2; k++) { const a = x.t + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.5 + (x.pri === 0 && !k ? 0 : 0); if (free(a, a + d)) { E.push({ t: a, ids: x.ids, a, b: a + d }); break; } } }
    E.push({ t: end, ids: [last], a: end, b: end + len([last]) }); return { end, steps: S, cues: E.sort((p, q) => p.a - q.a).map(x => ({ t: Math.round(x.a * 1000) / 1000, ids: x.ids })), total: end + len([last]) + 1 };
  }

  /* ---------- one sound file ---------- */
  // The voice is stored as MP3 frames of a fixed size that do not lean on each other, so a session is made by laying frames end to end.
  const FRAME = 0.024, BYTES = 96, frames = t => Math.round(t / FRAME);
  // V: { index: {id: [first frame, frames]}, data: Uint8Array, quiet: Uint8Array of one silent frame }
  function render(cues, total, V) {
    const parts = [], block = new Uint8Array(BYTES * 500); for (let i = 0; i < 500; i++) block.set(V.quiet, i * BYTES); let at = 0; const hush = n => { while (n > 0) { const k = Math.min(n, 500); parts.push(block.subarray(0, k * BYTES)); n -= k; at += k; } };
    for (const c of cues) { let f = frames(c.t); if (f > at) hush(f - at); for (const id of c.ids) { const q = V.index[id]; if (!q) continue; parts.push(V.clip ? V.clip(id) : V.data.subarray(q[0] * BYTES, (q[0] + q[1]) * BYTES)); at += q[1]; hush(frames(0.35)); } } if (frames(total) > at) hush(frames(total) - at); return { parts, frames: at };
  }
  root.Guide = { SAY, paceSay, PACES, steps, guided, script, render, FRAME, BYTES };
  if (typeof module !== 'undefined') module.exports = root.Guide;
})(typeof window !== 'undefined' ? window : globalThis);
