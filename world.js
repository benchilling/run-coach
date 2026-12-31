// The pictures: every workout is a landscape, and a quail runs through it. Hills are the hard parts, flat ground is the easy part.
// Nothing here decides anything about training. app.js and live.js say which world, which shape and how far along.
(function (root) {
  // sky, two halos, sun, far, mid, near, ground, cloud, far trees, trees, ink on the sky. First by day, then in the dark theme.
  const PAL = {
    easy: [['#CFC2FF', '#DBD0FF', '#E8E0FF', '#FFF6DA', '#AB93F3', '#8565E4', '#5536BA', '#2A1868', '#F6F2FF', '#6E4DD3', '#3F2696', '#1B1238'], ['#231A5C', '#2D236F', '#392D84', '#FFF1C4', '#5A44B8', '#45339A', '#31237A', '#150E38', '#3D318C', '#3A2A86', '#261A60', '#F3EEFF']],
    thr: [['#FFC859', '#FFD47B', '#FFE09D', '#FF6F3C', '#F6A038', '#E0702D', '#AE402B', '#4F1A28', '#FFEDC4', '#C6552A', '#872A26', '#2C0F1C'], ['#40161F', '#522027', '#682C2C', '#FF8A4A', '#97461F', '#7C3220', '#5B2120', '#260B12', '#6B2F2D', '#662719', '#421617', '#FFEFD9']],
    spd: [['#FF9FBC', '#FFB1C8', '#FFC5D5', '#FFF0CB', '#F3719A', '#CE376F', '#8E1852', '#3E0A33', '#FFE1E8', '#AF2560', '#6A0F45', '#330A2A'], ['#3D0C35', '#4E1343', '#621C50', '#FFE0B0', '#8F2459', '#701748', '#510E39', '#22051D', '#651E53', '#5C103D', '#3B082B', '#FFEAF1']],
    long: [['#A6E2E0', '#B9EAE5', '#CDF2EA', '#FFF1BE', '#6DC3C3', '#3F9670', '#1E6C54', '#0C3835', '#F0FFFB', '#2D7F5F', '#14523F', '#082B2C'], ['#0B3B3D', '#104B4C', '#185D5C', '#FFF1BE', '#1F7A78', '#1A5F49', '#124636', '#061D1C', '#1B6361', '#154F3D', '#0D3529', '#E6FFF9']],
    rest: [['#1D1650', '#251C60', '#2F2572', '#FFF1C4', '#372C84', '#2B216B', '#1D154F', '#0E0A2C', '#463A97', '#241B5C', '#150F40', '#F1EDFF']]
  };
  PAL.rest[1] = PAL.rest[0];
  const TONES = [['#4C62B0', '#FFE3B0', '#33447F'], ['#E8743B', '#FFE9C7', '#B34A22'], ['#D6437A', '#FFD9DF', '#97225A'], ['#2E9088', '#E4F3C9', '#1B625F'], ['#8A66E0', '#EBDDFF', '#5F3DB5'], ['#F0AE2E', '#FFF3CF', '#BF7A12'], ['#6B7A8F', '#F6E3D3', '#465366']], CREAM = '#FFF8E7', INK = '#1B1238';
  const PLUME = ['M87 22C84 9 91 -1 104 0C111 1 111 11 103 12C97 13 93 15 92 21Z', 'M85 22C80 12 82 2 90 -2C96 1 97 11 92 21ZM93 21C95 11 101 6 109 7C112 13 104 19 95 23Z', 'M84 22C82 8 90 -5 107 -4C116 -2 116 9 107 9C99 9 94 13 93 22Z'];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), n1 = x => x.toFixed(1);

  /* ---------- the quail ---------- */
  // What it wears for the weather: a rain hat, sunglasses or a scarf.
  const GEAR = {
    hat: '<g stroke="#FFF8E7" stroke-width="2.6" stroke-linejoin="round"><path d="M69 25C70 6 82 -1 92 0C104 1 111 10 111 24Z" fill="#FFC21F"/><path d="M52 32C58 22 74 20 90 20C104 20 116 21 121 28C112 31 100 27 88 28C74 29 64 36 52 32Z" fill="#F0A000"/></g>',
    shades: '<path d="M66 31L84 29" stroke="#1B1238" stroke-width="4" stroke-linecap="round"/><path d="M82 26H108C109 36 104 42 96 42C87 42 82 36 82 26Z" fill="#1B1238" stroke="#FFF8E7" stroke-width="2.4" stroke-linejoin="round"/><path d="M88 30L93 30L89 36Z" fill="#8FDADB"/>',
    scarf: '<g stroke="#FFF8E7" stroke-width="2.6" stroke-linejoin="round"><path d="M66 66L48 88L60 95L76 72Z" fill="#B3163F"/><path d="M62 57C74 66 92 70 106 62C108 67 107 72 104 75C90 81 72 77 60 68C58 64 59 60 62 57Z" fill="#E0355F"/></g>'
  };
  // pose: stand, run or sleep. at: extra attributes for the svg, such as x, y and width inside another drawing.
  function bird(tone = 0, crest = 0, pose = 'stand', at = '', fit = '') {
    const [body, belly, wing] = TONES[((tone % 7) + 7) % 7], pl = PLUME[((crest % 3) + 3) % 3], zz = pose === 'sleep', B = 'M20 84C18 58 42 46 62 44C64 28 76 18 88 20C102 22 109 34 106 47C104 58 102 62 102 74C102 98 82 112 60 112C38 112 22 102 20 84Z';
    return `<svg class="q ${pose}" viewBox="-6 -8 132 142" aria-hidden="true" ${at}>${zz ? '' : '<g class="legs" fill="none" stroke="#FF8A3D" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path class="la" d="M52 104V127H62"/><path class="lb" d="M68 104V127H78"/></g>'}<g class="bod"><g fill="${CREAM}" stroke="${CREAM}" stroke-width="9" stroke-linejoin="round"><path d="M30 86L2 62L8 86ZM104 37L117 43L104 48Z"/><path d="${B}"/><path class="pl" d="${pl}"/></g><path d="M30 86L2 62L8 86L4 92L34 98Z" fill="${wing}"/><path d="${B}" fill="${body}"/><path d="M102 74C102 98 82 112 60 112C54 112 48 111 43 109C58 102 72 94 82 82C89 73 93 66 103 61C102 65 102 69 102 74Z" fill="${belly}"/><path d="M104 37L117 43L104 48Z" fill="#FF8A3D"/><path d="M107 42C107 56 101 63 92 61C83 59 80 49 85 41C91 45 100 45 107 42Z" fill="${INK}"/><path d="M85 41C80 49 83 59 92 61C98 62 103 59 105 52" fill="none" stroke="${CREAM}" stroke-width="3.2" stroke-linecap="round"/>${zz ? `<path d="M88 34Q93 39 99 34" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>` : `<circle cx="94" cy="34" r="4.4" fill="${INK}"/><circle cx="95.6" cy="32.4" r="1.5" fill="#fff"/>`}<path d="M32 78C40 62 62 60 77 70C73 91 49 98 32 78Z" fill="${wing}"/><path d="M45 79Q56 84 67 76M50 72Q60 76 70 71" fill="none" stroke="${belly}" stroke-width="2.6" stroke-linecap="round"/><path class="pl" d="${pl}" fill="${INK}"/>${zz ? '' : GEAR[fit] || ''}</g></svg>`;
  }
  const EGG = 'M22 2C33 2 42 19 42 32C42 45 33 52 22 52C11 52 2 45 2 32C2 19 11 2 22 2Z';
  // The egg fills from the bottom, one seventh for each day of the week that has gone by.
  const egg = (days, at = '') => { const y = 54 - 52 * clamp(days, 0, 7) / 7; return `<svg class="egg" viewBox="0 0 44 54" aria-hidden="true" ${at}><clipPath id="eggc"><path d="${EGG}"/></clipPath><g clip-path="url(#eggc)"><path d="M0 0H44V54H0Z" fill="${CREAM}"/><path d="M0 ${n1(y)}Q11 ${n1(y - 4)} 22 ${n1(y)}T44 ${n1(y)}V54H0Z" fill="#FF8A3D"/></g><path d="${EGG}" fill="none" stroke="${CREAM}" stroke-width="3"/></svg>`; };

  /* ---------- the ground, from the shape of a workout ---------- */
  const Z = { walk: 'w', recovery: 'r', easy: 'e', hm: 'm', sub: 'm', tempo: 't', threshold: 't', test: 't', race10: 't', vo2: 's', short: 's', strides: 's', hills: 's' };
  // A planned session as text: a letter for how hard and a number for how many minutes, such as "e12 s1 w1.5 s1 e8".
  const shapeOf = steps => steps?.length ? steps.map(x => (x.kind === 'rww' ? 'w' : Z[x.z] || 'e') + +(x.sec / 60).toFixed(2)).join(' ') : 'r30';
  // A finished run as text, from its own speed: "p" and heights from 0 to 1.
  function shapeRun(pts) {
    const v = pts.map(p => p[1]).filter(x => x > 0.5); if (v.length < 12) return ''; const n = 36, a = Array.from({ length: n }, (_, i) => { const b = v.slice(Math.floor(i * v.length / n), Math.max(Math.floor(i * v.length / n) + 1, Math.floor((i + 1) * v.length / n))); return b.reduce((s, x) => s + x, 0) / b.length; }), s = [...a].sort((x, y) => x - y), lo = s[2], hi = s[n - 3], span = Math.max(hi - lo, lo * 0.25);
    return 'p' + a.map(x => clamp(0.12 + (x - lo) / span * 0.75, 0.04, 1).toFixed(2)).join(',');
  }
  const cache = {};
  function ground(shape, world) {
    const key = shape + world; if (cache[key]) return cache[key]; const n = 260, H = { w: 0.05, r: 0.1, e: 0.22, m: 0.5, t: 0.7, s: 1 }, W = { w: 1.3, r: 1, e: 1, m: 1.3, t: 1.5, s: 3.2 }; let raw = [], map = [], u = 0, m = 0;
    if (shape[0] === 'p') { const a = shape.slice(1).split(',').map(Number); for (let i = 0; i <= n; i++) { const q = i / n * (a.length - 1), k = Math.floor(q); raw.push(a[k] + ((a[k + 1] ?? a[k]) - a[k]) * (q - k)); } map = [{ m: 0, u: 0, dm: 1, du: 1 }]; m = 1; }
    else { const B = shape.split(' ').map(x => ({ z: H[x[0]] == null ? 'e' : x[0], m: +x.slice(1) || 0.1 })), tot = B.reduce((a, b) => a + b.m * W[b.z], 0); for (const b of B) { const du = b.m * W[b.z] / tot; map.push({ m, u, dm: b.m, du }); m += b.m; u += du; } for (let i = 0, k = 0; i <= n; i++) { while (k < B.length - 1 && i / n > map[k].u + map[k].du + 1e-6) k++; raw.push(H[B[k].z]); } }
    for (let p = 0; p < 3; p++) raw = raw.map((_, i) => { let s = 0; for (let j = -3; j <= 3; j++) s += raw[clamp(i + j, 0, n)]; return s / 7; });
    const roll = world === 'long' ? 0.15 : world === 'easy' || world === 'rest' ? 0.1 : 0.04, lift = roll > 0.08 ? 0.12 : 0;
    const at = q => { const c = clamp(q, 0, 1) * n, i = Math.floor(c), f = c - i; return lift + raw[i] * (1 - f) + raw[Math.min(n, i + 1)] * f + roll * Math.sin(q * 13 + 0.6) + roll * 0.45 * Math.sin(q * 29 + 2); };
    const uOf = t => { const s = map.find(x => t <= x.m + x.dm) || map[map.length - 1]; return s.u + s.du * clamp((t - s.m) / s.dm, 0, 1); };
    const keys = Object.keys(cache); if (keys.length > 60) delete cache[keys[0]]; return cache[key] = { at, uOf, tot: m };
  }

  /* ---------- the landscape ---------- */
  const tri = (q, w) => Math.abs((q / w % 2 + 2) % 2 - 1);
  // Heights above the baseline.
  const FAR = { easy: x => 112 + 30 * Math.sin(x / 74) + 14 * Math.sin(x / 31 + 1), thr: x => { const s = Math.sin(x / 58 + 0.7) * 1.7; return 106 + 46 * clamp(s * 1.5, -1, 1) + (s > 1.1 ? 16 : 0); }, spd: x => 84 + 96 * tri(x + 30, 71) * (0.7 + 0.3 * Math.sin(x / 97)) + 26 * tri(x, 23), long: x => 95 + Math.max(0, 40 * Math.sin((x + 30) / 60)) * (x < 130 ? 1 : 0.3), rest: x => 84 + 34 * Math.sin(x / 88 + 2) + 12 * Math.sin(x / 33) };
  const MID = { easy: x => 56 + 28 * Math.sin(x / 63 + 2) + 9 * Math.sin(x / 24), thr: x => 48 + 24 * Math.sin(x / 71 + 3) + 8 * Math.sin(x / 20), spd: x => 38 + 30 * Math.abs(Math.sin(x / 52)) + 8 * Math.sin(x / 15), long: x => 30 + 26 * Math.sin(x / 80 + 3.4) + 8 * Math.sin(x / 27), rest: x => 38 + 22 * Math.sin(x / 66 + 1) };
  function tree(world, x, y, s) {
    const q = (a, b) => n1(x + a * s) + ' ' + n1(y + b * s), c = (a, b, r) => `M${q(a - r, b)}a${n1(r * s)} ${n1(r * s)} 0 1 0 ${n1(2 * r * s)} 0a${n1(r * s)} ${n1(r * s)} 0 1 0 ${n1(-2 * r * s)} 0Z`;
    return world === 'spd' || world === 'rest' ? `M${q(-15, 6)}L${q(0, -44)}L${q(15, 6)}Z` : world === 'thr' ? `M${q(-8, 8)}C${q(-13, -20)} ${q(-4, -46)} ${q(0, -54)}C${q(4, -46)} ${q(13, -20)} ${q(8, 8)}Z` : `M${q(-3, 10)}L${q(-2, -18)}L${q(2, -18)}L${q(3, 10)}Z` + c(-9, -20, 11) + c(8, -21, 12) + c(0, -32, 13);
  }
  const line = a => a.map((q, i) => (i ? 'L' : 'M') + n1(q[0]) + ' ' + n1(q[1])).join('');
  // o: world, shape, min (how far along, in minutes), zoom (1 shows the whole session, 5 follows the runner), flock, run, W, H, base (y of the flat road), top (nothing rises above this), size, colors
  function parts(o) {
    const { world, W, H, base } = o, G = ground(o.shape, world), zoom = o.zoom || 1, t = clamp(o.min || 0, 0, G.tot), k = (zoom - 1) / 4, u = G.uOf(t), WW = zoom > 1 ? 390 * zoom : W, cam = zoom > 1 ? (u * WW - Math.min(128, W * 0.33)) * Math.min(1, k) : 0, amp = clamp(base - o.top, 24, 142 - 36 * k), Y = x => base - G.at((x + cam) / WW) * amp, s = clamp((base - o.top) / 210, 0.34, 1), pts = []; for (let x = -12; x <= W + 15; x += 3) pts.push([x, Y(x)]);
    const L = line(pts), here = u * WW - cam, bx = zoom > 1 ? here : clamp(here, 46, W - 46), lit = pts.filter(q => q[0] <= here); let trees = '';
    for (let i = 0, N = Math.round(14 * Math.max(1, W / 460) * (zoom > 1 ? 1.4 : 1)); i < N; i++) { const q = (i + 0.35 + (i * 7 % 5) * 0.11) / N, x = q * WW - cam; if (x > -30 && x < W + 30 && !(world === 'spd' && zoom < 2 && q > 0.24 && q < 0.84)) trees += tree(world, x, Y(x), (0.55 + (i * 7 % 5) * 0.1) * (zoom > 1 ? 1.25 : 1) * Math.max(0.6, s)); }
    const size = o.size || 84, birds = [], sit = world === 'rest', n = o.flock == null ? 1 : +o.flock; for (let i = n - 1; i >= 0; i--) { const x = (sit ? Math.min(128, W * 0.33) : bx + (n > 1 && zoom === 1 && !t ? Math.min(190, W * 0.42) : 0)) - i * size * 0.69, w = i ? size * 0.86 : size; birds.push({ x: x - w / 2, y: Y(x) - w * 1.045 + (sit ? 3 : 0), w, r: sit ? 0 : clamp(Math.atan2(Y(x + 9) - Y(x - 9), 18) * 32, -16, 16), tone: [0, 1, 3, 2][i % 4], crest: i % 3 }); }
    return { G, s, cam, line: L, near: L + `V${H + 4}H-12Z`, done: t > 0 && lit.length > 1 ? line(lit) : 'M-9 -9', trees, birds, sunY: base - (sit ? 218 : 164 + (zoom > 1 ? t / G.tot * 90 : 0)) * s, sunX: W - 94, tent: `translate(${n1(W * 0.61)} ${n1(Y(W * 0.61))}) scale(${n1(Math.max(0.6, s))})` };
  }
  // The weather over a landscape. It falls from the clouds onto the hills and stays clear of the words on the sky.
  function sky(o, p, c) {
    const { wx, W, base, H } = o, s = Math.max(0.55, p.s), y0 = base - 178 * p.s, puff = (x, y, k, f) => `<path transform="translate(${n1(x)} ${n1(y)}) scale(${n1(k * s)})" d="M-52 18a19 19 0 0 1 2-38a30 30 0 0 1 56-9a24 24 0 0 1 38 14a17 17 0 0 1 6 33Z" fill="${f}"/>`; if (!wx || wx === 'clear') return { back: '', front: '' };
    const dark = wx === 'storm' ? c(4) : c(8), n = Math.ceil(W / 96), row = (dy, k, f, sh) => Array.from({ length: n + 1 }, (_, i) => puff(i * 96 + sh, y0 + dy * s + (i * 7 % 3) * 7 * s, k * (0.86 + (i * 5 % 4) * 0.09), f)).join('');
    const back = `<g class="cloud">${wx === 'fog' ? '' : wx === 'partly' ? puff(p.sunX - 34, p.sunY + 34 * s, 1.15, c(8)) : row(-14, 1.05, wx === 'storm' ? c(5) : c(4), 44) + row(8, 1.1, dark, 0)}</g>`; if (wx === 'partly' || wx === 'cloud') return { back, front: '' };
    if (wx === 'fog') return { back, front: `<g class="cloud" stroke="#FFF8E7" stroke-linecap="round" stroke-width="${n1(17 * s)}">${[[0.02, 0.5, 118, 0.34], [0.6, 1.05, 100, 0.3], [0.2, 0.85, 66, 0.4], [-0.05, 0.32, 40, 0.34], [0.55, 0.98, 26, 0.34]].map(([a, b, y, q]) => `<path d="M${n1(a * W)} ${n1(base - y * s)}H${n1(b * W)}" stroke-opacity="${q}"/>`).join('')}</g>` };
    // One tile of drops, drawn twice and moved down by its own height, so the loop has no seam.
    const top = y0 + 20 * s, h = H - top, T = 120, N = Math.round(W / 15), drop = k => Array.from({ length: N }, (_, i) => { const x = (i + 0.5) / N * W + (i * 13 % 9), y = (i * 53 % T) + k * T; return wx === 'snow' ? `M${n1(x)} ${n1(y)}h.1` : `M${n1(x)} ${n1(y)}l-4 14`; }).join(''); let d = ''; for (let k = -1; k * T < h; k++) d += drop(k);
    const bolt = wx === 'storm' ? `<path transform="translate(${n1(W * 0.46)} ${n1(top - 8 * s)}) scale(${n1(s)})" d="M8 0L-16 40H0L-10 76L24 30H6L20 0Z" fill="#FFE08A" stroke="#FFF8E7" stroke-width="3" stroke-linejoin="round"/>` : '';
    return { back, front: `${bolt}<svg y="${n1(top)}" width="${W}" height="${n1(Math.max(1, h))}"><path class="${wx === 'snow' ? 'snow' : 'rain'}" d="${d}" fill="none" stroke="#FFF8E7" stroke-opacity="${wx === 'snow' ? 0.95 : 0.6}" stroke-width="${wx === 'snow' ? 6 : 3}" stroke-linecap="round"/></svg>` };
  }
  function draw(o) {
    const p = parts(o), { world, W, H, base } = o, s = p.s, night = world === 'rest', sea = world === 'long', c = o.colors ? i => o.colors[i] : i => `var(--w${i})`, ext = (o.zoom > 1 ? 900 : 40) + W, hill = f => { const a = []; for (let x = -20; x <= ext; x += 5) a.push([x, -f(x) * s]); return line(a) + `V${n1(H - base + 40)}H-20Z`; }, by = -190 * s; let mt = '';
    for (let i = 0; i < (ext + 20) / 34; i++) { const x = 14 + i * 34 + (i * 37 % 19); mt += tree(world, x, -MID[world](x) * s, (0.34 + (i % 3) * 0.07) * Math.max(0.6, s)); }
    const road = night ? '#3A2F86' : '#FFF3CF', wx = sky(o, p, c);
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M0 0H${W}V${H}H0Z" fill="${c(0)}"/><g class="sun" transform="translate(${n1(p.sunX)} ${n1(p.sunY)}) scale(${n1(Math.max(0.55, s))})"><circle r="250" fill="${c(1)}"/><circle r="165" fill="${c(2)}"/><circle r="${world === 'thr' ? 74 : night ? 44 : 58}" fill="${c(3)}"/>${night ? `<circle cx="18" cy="-12" r="40" fill="${c(2)}"/>` : ''}</g>
    ${night ? `<path class="stars" d="${[[40, 184], [96, 304], [150, 156], [210, 274], [350, 334], [24, 390], [330, 134], [120, 212], [262, 354], [60, 104], [372, 224], [182, 394], [440, 290], [500, 180], [580, 330]].filter(q => q[0] < W).map(q => `M${q[0]} ${n1(base - q[1] * s)}h.1`).join('')}" stroke="#FFF1C4" stroke-width="5" stroke-linecap="round"/>` : `<g transform="translate(0 ${n1(base + by)}) scale(${n1(Math.max(0.6, s))})"><g class="cloud" fill="${c(8)}" ${o.wx && !['clear', 'partly'].includes(o.wx) ? 'display="none"' : ''}><path d="M34 18a16 16 0 0 1 4-31a24 24 0 0 1 45-5a19 19 0 0 1 24 36Z"/><path d="M196 -12a11 11 0 0 1 3-21a17 17 0 0 1 31-3a13 13 0 0 1 17 24Z"/></g></g>`}
    ${wx.back}<g class="far" transform="translate(${n1(-p.cam * 0.1)} ${n1(base)})"><path d="${hill(FAR[world])}" fill="${c(4)}"/>${sea ? `<g transform="scale(${n1(s)})"><path d="M-40 -96H${ext / s + 60}V60H-40Z" fill="#2E97A5"/><path d="M30 -80H76M120 -64H190M250 -82H300M330 -56H372M420 -74H470M560 -59H640M720 -78H770" stroke="#8FDADB" stroke-width="4" stroke-linecap="round"/><path d="M196 -98L214 -134V-98ZM218 -98V-126L232 -98Z" fill="#FFF8E7"/><path d="M190 -96H238L230 -87H198Z" fill="#D9552F"/><path d="M306 -94L311 -152H327L332 -94Z" fill="#FFF8E7"/><path d="M309 -134H329L330.5 -118H307.5Z" fill="#D9552F"/><path d="M308 -152H330V-158H308ZM312 -158V-168H326V-158ZM310 -168L319 -178L328 -168Z" fill="#0C3835"/></g>` : ''}</g>
    <g class="mid" transform="translate(${n1(-p.cam * 0.35)} ${n1(base)})"><path d="${mt}" fill="${c(9)}"/><path d="${hill(MID[world])}" fill="${c(5)}"/></g>
    <path class="trees" d="${p.trees}" fill="${c(10)}"/>${night && !o.bare ? `<g transform="${p.tent}"><path d="M-46 6L0 -64L46 6Z" fill="#FF8A3D"/><path d="M0 -64L46 6H12Z" fill="#C9552B"/><path d="M-14 6L0 -30L12 6Z" fill="#FFE3A8"/></g>` : ''}
    <path class="near" d="${p.near}" fill="${c(6)}"/><path class="road" d="${p.line}" fill="none" stroke="${road}" stroke-opacity="${night ? 1 : 0.38}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"/><path class="lit" d="${p.done}" fill="none" stroke="#FFF3CF" stroke-width="7" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M-12 ${base + 36}C${W * 0.15} ${base + 18} ${W * 0.33} ${base + 30} ${W * 0.51} ${base + 26}S${W * 0.85} ${base + 12} ${W + 12} ${base + 28}V${H + 4}H-12Z" fill="${c(7)}"/>${wx.front}
    ${p.birds.map((b, i) => `<g class="runner" style="transform:translate(${n1(b.x)}px,${n1(b.y)}px) rotate(${n1(b.r)}deg);transform-origin:${n1(b.w / 2)}px ${n1(b.w)}px">${bird(b.tone, b.crest, night ? 'sleep' : o.run ? 'run' : 'stand', `width="${n1(b.w)}" height="${n1(b.w * 142 / 132)}"`, o.fit)}</g>`).join('')}</svg>`;
  }

  /* ---------- filling the page ---------- */
  // <div class="scene" data-world data-shape data-min data-zoom data-flock data-run data-wx data-fit>. In a .hero the hills keep clear of the text above (.sky) and the buttons below (.foot).
  function setup(el) {
    const d = el.dataset, W = Math.round(el.clientWidth), H = Math.round(el.clientHeight); if (!W || !H) return null; const o = { world: PAL[d.world] ? d.world : 'easy', shape: d.shape || 'e30', min: +d.min || 0, zoom: +d.zoom || 1, flock: d.flock == null ? 1 : +d.flock, run: d.run != null, wx: d.wx || '', fit: d.fit || '', W, H };
    if (el.classList.contains('card')) return { ...o, flock: 0, bare: true, base: H * 0.8, top: H * 0.3 };
    const b = el.parentElement, sky = b.querySelector('.sky'), foot = b.querySelector('.foot'), top = sky ? sky.offsetTop + sky.offsetHeight : 0, fh = foot ? foot.offsetHeight + (parseFloat(getComputedStyle(b).paddingBottom) || 0) : 0; o.base = H - fh - (foot ? 32 : 34); o.size = clamp((o.base - top) * 0.62, 46, 84); o.top = Math.min(top + 16, o.base - 24);
    // The quail stands on the first stretch, so that stretch must leave room for it under the text.
    const G = ground(o.shape, o.world), h = Math.max(0.05, G.at(o.zoom > 1 ? 0.12 : clamp(G.uOf(o.min), 46 / W, 1))), room = (o.base - top - o.size * 1.1) / h; o.top = Math.max(o.top, o.base - Math.max(24, room)); return o;
  }
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(es => { const done = new Set(); for (const e of es) { const el = e.target.matches('[data-world],[data-road]') ? e.target : e.target.parentElement?.querySelector('.scene'); if (!e.target.isConnected || !el) { watch.unobserve(e.target); continue; } if (!done.has(el)) { done.add(el); paint(el); } } }) : null;
  function paint(el) {
    if (el._road) return el._road(); const o = setup(el); if (!o) return; const key = [o.world, o.shape, o.W, o.H, Math.round(o.base), Math.round(o.top), o.flock, o.wx, o.fit].join('|'), svg = el.firstElementChild;
    if (el._key !== key || !svg || o.zoom === 1) { if (el._key === key && el._min === o.min && svg) return; el._key = key; el._min = o.min; el.innerHTML = draw(o); return; }
    // The same run a moment later: move the ground and leave the quail's own movement alone.
    const p = parts(o), q = s => svg.querySelector(s); q('.far').setAttribute('transform', `translate(${n1(-p.cam * 0.1)} ${n1(o.base)})`); q('.mid').setAttribute('transform', `translate(${n1(-p.cam * 0.35)} ${n1(o.base)})`); q('.sun').setAttribute('transform', `translate(${n1(p.sunX)} ${n1(p.sunY)}) scale(${n1(Math.max(0.55, p.s))})`);
    for (const [c, d] of [['.trees', p.trees], ['.near', p.near], ['.road', p.line], ['.lit', p.done]]) q(c).setAttribute('d', d); svg.querySelectorAll('.runner').forEach((g, i) => { const b = p.birds[i]; if (o.world !== 'rest') g.firstElementChild.setAttribute('class', 'q ' + (o.run ? 'run' : 'stand')); g.style.transform = `translate(${n1(b.x)}px,${n1(b.y)}px) rotate(${n1(b.r)}deg)`; });
  }
  const fill = box => { for (const el of box.querySelectorAll('.scene[data-world]')) { paint(el); watch?.observe(el); const sky = !el.classList.contains('card') && el.parentElement.querySelector('.sky'); if (sky) watch?.observe(sky); } };
  const scene = (world, shape, o = {}) => `<div class="scene ${o.cls || ''} w-${world}" data-world="${world}" data-shape="${shape}" data-min="${o.min || 0}" ${o.zoom ? `data-zoom="${o.zoom}"` : ''} ${o.flock != null ? `data-flock="${o.flock}"` : ''} ${o.run ? 'data-run' : ''} ${o.wx ? `data-wx="${o.wx}"` : ''} ${o.fit ? `data-fit="${o.fit}"` : ''} ${o.label ? `role="img" aria-label="${o.label}"` : 'aria-hidden="true"'}></div>`;

  /* ---------- the road to race day ---------- */
  const LOOK = { Base: 'easy', Threshold: 'thr', Build: 'spd', Specific: 'long', Taper: 'rest' };
  // o: weeks [{n, phase, kind: bird | egg | now | bare, big, small, label, attr}], purpose {phase: text}, city, sub. Week 1 is at the bottom, race day at the top.
  function road(o, W) {
    const N = o.weeks[o.weeks.length - 1].n, n0 = o.weeks[0].n, now = o.weeks.find(w => w.kind === 'now')?.n ?? (o.weeks.some(w => w.kind === 'egg') ? n0 : N), groups = []; for (const w of o.weeks) { const g = groups[groups.length - 1]; if (g?.name === w.phase) g.b = w.n; else groups.push({ name: w.phase, a: w.n, b: w.n }); }
    const ends = groups.slice(0, -1).map(g => g.b), swing = Math.min(150, W * 0.267), bend = w => Math.sin(w * 0.856 + 0.16), X = w => W / 2 + swing * bend(w), Y = w => 480 + (N - w) * 88 + 130 * ends.reduce((a, b) => a + clamp(b + 1 - w, 0, 1), 0), H = Y(n0) + 130, c = (g, i) => `var(--w${i})`, cls = g => 'w-' + (LOOK[g.name] || 'easy'), k = W / 390;
    const seg = (a, b) => { let r = `M${n1(X(a))} ${n1(Y(a))}`; for (let q = a + 0.1; q <= b + 0.001; q += 0.1) r += `L${n1(X(q))} ${n1(Y(q))}`; return r; }, wav = (y, a, f) => { let r = `M0 ${n1(y + a * Math.sin(f))}`; for (let x = 10; x <= W + 10; x += 10) r += `L${x} ${n1(y + a * Math.sin(x / 52 + f) + a * 0.4 * Math.sin(x / 19))}`; return r; }, top = g => Y(g.b) - 156, R = [...groups].reverse(), edge = x => x < 195 ? x : W - 390 + x;
    const bands = R.map((g, i) => i ? `<g class="${cls(g)}"><path d="${wav(top(g) - 26, 13, i * 2 + 1)}V${H}H0Z" fill="${c(g, 4)}"/><path d="${wav(top(g), 9, i * 2)}V${H}H0Z" fill="${c(g, 0)}"/><path d="${[[14, 1.1], [44, 0.8], [350, 1], [376, 1.3]].map(([x, z]) => { const b = top(g) + 8, e = edge(x); return `M${n1(e - 12 * z)} ${b + 14}L${e} ${n1(b - 32 * z)}L${n1(e + 12 * z)} ${b + 14}Z`; }).join('')}" fill="${c(g, 9)}"/></g>` : `<g class="${cls(g)}"><path d="M0 400H${W}V${H}H0Z" fill="${c(g, 0)}"/></g>`).join('');
    const decor = o.weeks.filter(w => !groups.some(g => g.a === w.n || g.b === w.n)).map(w => { const look = LOOK[w.phase], i = w.n, side = bend(i), y = Y(i) + 30, hx = i % 2 ? 40 : W - 60; let t = ''; if (Math.abs(side) > 0.62) { const x0 = side > 0 ? W - 38 : 10; for (const [dx, dy, z] of [[0, 0, 0.8], [15, 13, 0.6], [29, 3, 0.7]]) t += tree(look, x0 + dx - (side > 0 ? 0 : 2), y + dy - 24, z); } return `<g class="w-${look}"><path d="M${hx - 190} ${n1(y + 52)}C${hx - 90} ${n1(y + 40)} ${hx - 60} ${n1(y - 26)} ${hx} ${n1(y - 26)}S${hx + 90} ${n1(y + 40)} ${hx + 190} ${n1(y + 52)}Z" fill="${c(0, 4)}" opacity=".45"/><path d="${t}" fill="${c(0, 9)}"/></g>`; }).join('');
    const signs = groups.slice(0, -1).map(g => { const right = X(g.b + 0.5) < W / 2; return `<div class="sign w-${LOOK[g.name]}" style="top:${Math.round(top(g) + 24)}px;${right ? 'right' : 'left'}:14px;text-align:${right ? 'right' : 'left'}"><b>${g.name}</b><span>${o.purpose[g.name] || ''}</span></div>`; }).join('');
    const nodes = o.weeks.map(w => { const x = X(w.n), y = Y(w.n), right = x < W / 2, on = w.kind === 'now', look = LOOK[w.phase]; return `<button class="node" ${w.attr} aria-label="${w.label}" ${on ? 'aria-current="step"' : ''} style="left:${n1(x - 28)}px;top:${n1(y - 34)}px">${w.kind === 'bird' ? bird(w.n * 3, w.n) : `<svg class="w-${look}" width="${on ? 52 : 38}" viewBox="0 0 44 54" aria-hidden="true"><path d="${EGG}" fill="${on ? '#FF8A3D' : CREAM}" fill-opacity="${w.kind === 'bare' ? 0.45 : 1}" stroke="${on ? CREAM : c(0, look === 'rest' ? 8 : 9)}" stroke-width="4"/><text x="22" y="38" text-anchor="middle">${w.n}</text></svg>`}</button><div class="tag w-${look}" style="top:${n1(y - 22)}px;${right ? `left:${n1(x + 36)}px` : `right:${n1(W - x + 36)}px;text-align:right`}"><b>${w.big}</b><span>${w.small}</span></div>`; }).join('');
    return { html: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M0 0H${W}V402H0Z" fill="#1D1650"/>${bands}<path d="M60 90h.1M330 130h.1M130 150h.1M250 84h.1M36 190h.1M356 214h.1M196 120h.1M470 110h.1M560 160h.1" stroke="#FFF1C4" stroke-width="5" stroke-linecap="round"/><g transform="scale(${k.toFixed(3)} 1)"><path d="M0 330V262H26V230H58V262H76V206H104V262H128V184H140V170H152V184H164V262H190V222H222V262H238V196H270V262H292V236H318V262H338V214H366V262H390V330Z" fill="#372C84"/><path d="M12 278h.1M40 246h.1M40 274h.1M90 222h.1M90 246h.1M146 200h.1M146 224h.1M146 248h.1M206 240h.1M254 212h.1M254 238h.1M305 250h.1M352 230h.1M352 252h.1" stroke="#FFD47B" stroke-width="7" stroke-linecap="square"/></g>${decor}<path d="${seg(n0, N)}" fill="none" stroke="#1B1238" stroke-opacity=".16" stroke-width="34" stroke-linecap="round"/><path d="${seg(n0, N)}" fill="none" stroke="${CREAM}" stroke-width="22" stroke-linecap="round"/>${now > n0 ? `<path d="${seg(n0, now)}" fill="none" stroke="#FF8A3D" stroke-width="22" stroke-linecap="round"/>` : ''}</svg><div class="city" style="top:344px"><b>${o.city}</b><span>${o.sub}</span></div>${signs}${nodes}`, H, at: Y(now) };
  }
  // Draws the road at the width it has, and again when that changes. Returns the height of this week on it.
  function drawRoad(el, o) { el._road = () => { const W = Math.round(el.clientWidth); if (!W || el._w === W) return; el._w = W; const r = road(o, W); el.style.height = r.H + 'px'; el.innerHTML = r.html; el._at = r.at; }; el._road(); watch?.observe(el); return el._at || 0; }

  /* ---------- the covey ---------- */
  // Newest birds in front. Rows get smaller up the hill. birds: [{n, label, attr}], oldest first.
  function covey(birds) {
    const rows = [[4, 78, 326], [5, 64, 262], [6, 54, 208], [6, 46, 164]], out = []; let k = birds.length;
    rows.forEach(([cap, size, y], r) => { const g = birds.slice(Math.max(0, k - cap), k); k -= g.length; g.forEach((b, i) => { const x = (i + 0.5 + (r % 2 ? 0.12 : -0.04)) / cap * 92 + 3, dy = (b.n * 7 % 5) * 3 - 6; out.push([y, `<button ${b.attr} aria-label="${b.label}" style="left:calc(${n1(x)}% - ${size / 2}px);top:${y + dy}px;width:${size}px;height:${Math.round(size * 1.08)}px">${bird(b.n * 3, b.n, 'stand', b.n % 5 === 2 || b.n % 5 === 0 ? 'style="transform:scaleX(-1)"' : '')}</button>`]); }); });
    return { html: out.sort((a, b) => a[0] - b[0]).map(x => x[1]).join(''), rest: k };
  }

  if (root.document) { const s = document.createElement('style'); s.textContent = Object.entries(PAL).map(([w, [a, b]]) => `.w-${w}{${a.map((x, i) => `--w${i}:light-dark(${x},${b[i]})`).join(';')}}`).join(''); document.head.append(s); }
  root.World = { PAL, bird, egg, shapeOf, shapeRun, ground, draw, fill, paint, scene, road, drawRoad, covey, LOOK };
  if (typeof module !== 'undefined') module.exports = root.World;
})(typeof window !== 'undefined' ? window : globalThis);
