// node tests/weather-test.js   The best hour, the tips, and a weather service that answers badly.
const W = require('../weather.js'); let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const D = '2027-07-10', make = (f, o = {}) => { const time = []; const H = { time, temperature_2m: [], apparent_temperature: [], precipitation_probability: [], weather_code: [], wind_speed_10m: [], uv_index: [], is_day: [] };
  for (const d of [D, '2027-07-11']) for (let h = 0; h < 24; h++) { time.push(`${d}T${String(h).padStart(2, '0')}:00`); const x = { c: f(h), rain: 0, code: 0, wind: 5, uv: 0, day: h > 5 && h < 20 ? 1 : 0, ...(o.at?.(h) || {}) }; H.temperature_2m.push(x.c); H.apparent_temperature.push(x.c); H.precipitation_probability.push(x.rain); H.weather_code.push(x.code); H.wind_speed_10m.push(x.wind); H.uv_index.push(x.uv); H.is_day.push(x.day); }
  return { utc_offset_seconds: -25200, hourly: H }; };
const ms = (h, m = 0) => Date.UTC(2027, 6, 10, h + 7, m), summer = W.parse(make(h => 16 + 18 * Math.max(0, 1 - Math.abs(h - 15) / 9)));
let b = W.best(summer, D, 45, ms(0)); ok(b.from === 6 && b.to === 7 && !b.any, 'summer: first light, before the heat ' + b.from); b = W.best(summer, D, 95, ms(0)); ok(b.to - b.from === 2, 'a long run gets two hours');
b = W.best(summer, D, 45, ms(14, 40)); ok(b.from >= 15, 'only hours still ahead ' + b.from); ok(W.best(summer, D, 45, ms(20, 45)) === null, 'nothing left today'); ok(W.best(summer, '2027-07-11', 45, ms(20, 45)).from === 6, 'tomorrow is still whole');
ok(W.now(summer, ms(14, 40)).t === D + 'T14:00', 'the hour it is there'); ok(W.now(summer, ms(24 * 5)) === null, 'an old forecast has no now');
ok(W.best(W.parse(make(() => 10)), D, 45, ms(0)).any, 'a mild day is good at any time');
b = W.best(W.parse(make(() => 10, { at: h => h < 12 ? { rain: 90, code: 63 } : {} })), D, 45, ms(0)); ok(b.from === 12 && b.kind === 'clear', 'waits for the rain to pass ' + b.from);
b = W.best(W.parse(make(() => 12, { at: h => h > 8 ? { code: 95, rain: 60 } : {} })), D, 45, ms(0)); ok(b.to <= 9, 'before the storm');
const tip = o => W.tips({ kind: 'clear', hi: 12, lo: 10, rain: 0, wind: 5, uv: 1, dark: false, ...o }).join(' ');
ok(tip({}) === '', 'nothing to say on a good day'); ok(/^Thunder/.test(tip({ kind: 'storm', rain: 90, hi: 33 })) && /Very hot/.test(tip({ kind: 'storm', hi: 33 })), 'thunder first'); ok(/Dangerously/.test(tip({ hi: 40 })), 'dangerous heat'); ok(/by effort, not pace/.test(tip({ hi: 27 })), 'heat'); ok(/icy/.test(tip({ lo: 0, hi: 1, rain: 60, kind: 'rain' })), 'ice'); ok(/reflective/.test(tip({ dark: true })), 'dark');
ok(W.wear({ kind: 'rain', f: 25 }) === 'hat' && W.wear({ kind: 'clear', f: 25, day: 1 }) === 'shades' && W.wear({ kind: 'clear', f: 25, day: 0 }) === '' && W.wear({ kind: 'cloud', f: 2 }) === 'scarf', 'the quail is dressed for it');
for (const [c, k] of [[0, 'clear'], [1, 'clear'], [2, 'partly'], [3, 'cloud'], [48, 'fog'], [55, 'rain'], [67, 'rain'], [75, 'snow'], [82, 'rain'], [86, 'snow'], [96, 'storm']]) ok(W.kindOf(c) === k, 'code ' + c);
ok(W.url({ lat: 37.33874, lon: -121.88525 }).includes('latitude=37.3&longitude=-121.9&'), 'only a rounded place is sent');
for (const x of [null, {}, [], { hourly: {} }, { utc_offset_seconds: 0, hourly: { time: ['x'] } }, { ...make(() => 10), utc_offset_seconds: '0' }]) ok(W.parse(x) === null, 'refuses ' + JSON.stringify(x)?.slice(0, 40));
const evil = make(() => 10); evil.hourly.time[3] = '<img src=x>'; evil.hourly.weather_code[5] = '<b>'; evil.hourly.temperature_2m[6] = 'hot'; const e = W.parse(evil); ok(e.h.length === 46 && !JSON.stringify(e).includes('<'), 'text never gets through');
ok(W.span(7, 9) === '7 to 9 AM' && W.span(11, 13) === '11 AM to 1 PM' && W.hour(12) === '12 PM' && W.deg(10, true) === '50°' && W.deg(10, false) === '10°', 'hours and degrees read well');
const h = W.hill(summer, D, W.best(summer, D, 45, ms(0)), true, 9.5); ok(/<svg/.test(h) && !/NaN|undefined/.test(h), 'the hill draws');
console.log(bad ? bad + ' weather checks failed' : 'weather: all good'); process.exit(bad ? 1 : 0);
