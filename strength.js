/* Strength sessions: what to do, and a drawing of each move. Defines window.Strength.
   Each figure is a few joints joined by lines. The faint one is where the move starts, the solid one where it ends. */
(function (root) {
  'use strict';
  // Joints on a 140 by 120 card, ground at y 108. h head, then lines: body, near leg, near arm, and far limbs (drawn lighter).
  const F = (h, lines, far = []) => ({ h, lines, far });
  const STAND = x => F([x, 38], [[[x, 49], [x, 74], [x + 2, 91], [x, 107], [x + 7, 107]], [[x, 52], [x + 3, 64], [x + 1, 75]]]);
  const MOVES = {
    bridge: { name: 'Bridge', dose: '2 sets of 12', how: 'Lie on your back with your knees bent. Push through your heels and lift your hips until your body is one line. Lower slowly.', from: F([18, 101], [[[28, 104], [66, 104], [88, 80], [94, 107], [102, 107]], [[30, 105], [56, 107]]]), to: F([18, 101], [[[28, 103], [66, 80], [90, 78], [94, 107], [102, 107]], [[30, 105], [56, 107]]]) },
    plank: { name: 'Side plank', dose: '2 holds of 20 to 30 seconds, each side', how: 'Lie on your side and prop yourself on one elbow. Lift your hips until your body is straight, and hold. Bend your knees to make it easier.', from: F([26, 72], [[[34, 81], [74, 104], [124, 107]], [[34, 81], [36, 106], [52, 107]]]), to: F([24, 70], [[[34, 79], [74, 91], [124, 106]], [[34, 79], [36, 106], [52, 107]], [[34, 79], [37, 52]]]) },
    step: { name: 'Step-up', dose: '2 sets of 10, each leg', how: 'Put one whole foot on a stair or a low bench. Push through that heel to stand up tall, then lower with control.', box: [78, 84, 50, 24], from: F([50, 38], [[[52, 49], [54, 74], [52, 91], [48, 107], [55, 107]], [[52, 52], [48, 64], [52, 74]]], [[[54, 74], [78, 68], [84, 83], [92, 83]]]), to: F([98, 14], [[[98, 25], [98, 50], [100, 67], [97, 83], [104, 83]], [[98, 28], [94, 40], [98, 50]]], [[[98, 50], [92, 66], [84, 78]]]) },
    bird: { name: 'Bird dog', dose: '2 sets of 8, each side', how: 'Start on hands and knees. Reach one arm forward and the other leg back until both are level. Keep your back still.', from: F([32, 72], [[[43, 77], [86, 77], [86, 107], [104, 107]], [[43, 77], [43, 107]]]), to: F([32, 72], [[[43, 77], [86, 77], [128, 72]], [[43, 77], [10, 68]]], [[[86, 77], [86, 107], [104, 107]], [[43, 77], [43, 107]]]) },
    squat: { name: 'Squat', dose: '3 sets of 5 to 8', how: 'Feet as wide as your shoulders. Sit back as if onto a chair until your thighs are close to level, then stand. Add weight only once it feels easy.', from: STAND(66), to: F([72, 58], [[[68, 68], [48, 88], [76, 88], [68, 107], [76, 107]], [[68, 70], [82, 74], [96, 72]]]) },
    hinge: { name: 'Single-leg deadlift', dose: '3 sets of 6 to 8, each leg', how: 'Stand on one leg with a soft knee. Tip forward from the hip while the other leg goes back, then stand tall. Touch a wall if you wobble.', from: STAND(62), to: F([108, 66], [[[98, 71], [62, 74], [66, 91], [62, 107], [70, 107]], [[96, 71], [96, 96]]], [[[62, 74], [22, 70]]]) },
    calf: { name: 'Calf raise', dose: '3 sets of 10, straight knee and bent knee', how: 'Stand on the edge of a step, or on the floor. Rise onto your toes, pause, and lower slowly. Use one leg when two feel easy.', from: STAND(66), to: F([66, 28], [[[66, 39], [66, 64], [68, 82], [66, 97], [74, 107]], [[66, 42], [69, 54], [67, 65]]]) },
    hop: { name: 'Low hops', dose: '3 sets of 10', how: 'Small, quick hops on both feet, landing softly. Add these only once the other moves feel easy and nothing hurts.', from: STAND(66), to: F([66, 22], [[[66, 33], [66, 58], [68, 75], [65, 90], [73, 95]], [[66, 36], [76, 46], [84, 42]]]) }
  };
  const SETS = {
    core: { name: 'Hip and core', min: 15, moves: ['bridge', 'plank', 'step', 'bird'], why: 'In a trial of 325 new runners, hip and core work led by physiotherapists came with about a third fewer injuries. The moves and numbers here are common practice, not copied from that trial.' },
    heavy: { name: 'Legs and hops', min: 20, moves: ['squat', 'hinge', 'calf', 'hop'], why: 'Heavier strength work plus jumps has good evidence for making running cost less energy. Learn each move with no weight first. Later, add weight and stop with two good ones left.' }
  };
  const line = a => 'M' + a.map(q => q.join(' ')).join('L'), body = (f, o) => `<g opacity="${o}" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="9">${f.far.map(l => `<path d="${line(l)}" stroke="var(--fig2)"/>`).join('')}${f.lines.map(l => `<path d="${line(l)}" stroke="var(--fig)"/>`).join('')}<circle cx="${f.h[0]}" cy="${f.h[1]}" r="8" fill="var(--fig)" stroke="none"/></g>`;
  const picture = id => { const m = MOVES[id]; return `<svg viewBox="0 0 140 120" aria-hidden="true"><path d="M4 113H136" stroke="var(--line)" stroke-width="3" stroke-linecap="round"/>${m.box ? `<rect x="${m.box[0]}" y="${m.box[1] + 4}" width="${m.box[2]}" height="${m.box[3]}" rx="4" fill="var(--line)"/>` : ''}${body(m.from, 0.24)}${body(m.to, 1)}</svg>`; };
  // ticks: {date: [ids]}. A session counts once three of its four moves are ticked.
  const count = (ticks, from, to) => Object.entries(ticks || {}).filter(([d, v]) => d >= from && d <= to && Array.isArray(v) && v.length >= 3).length;
  const tidy = (ticks, today, diff) => Object.fromEntries(Object.entries(ticks || {}).filter(([d, v]) => /^\d{4}-\d\d-\d\d$/.test(d) && Array.isArray(v) && diff(today, d) < 120).map(([d, v]) => [d, [...new Set(v)].filter(x => Object.hasOwn(MOVES, String(x)))]).filter(([, v]) => v.length));
  root.Strength = { MOVES, SETS, picture, count, tidy };
  if (typeof module !== 'undefined') module.exports = root.Strength;
})(typeof window !== 'undefined' ? window : globalThis);
