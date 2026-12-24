import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { makeDriver } from '../src/ai.js';
const T = makeTrack();
// endless straight for isolated car tests
const flat = () => ({ ...T, project: (x, y) => ({ i: 0, s: 0, d: 0 }), water: () => .22, TX: [1], TY: [0], X: [0], Y: [0], line: [9], at: (s, d) => ({ x: 0, y: 0, tx: 1, ty: 0, h: 0 }) });
const run = (c, W, t, f) => { for (let i = 0; i < t / P.DT; i++) { if (f && f(i * P.DT) === false) return i * P.DT; P.stepCar(c, W); } return t; };
const at = v => { const W = flat(), c = P.makeCar(); P.placeCar(c, W, 0, 0, v); P.stepCar(c, W); return [c, W]; };

test('track is drivable and never folds or overlaps itself', () => {
  const k = Math.max(...T.K.map(Math.abs)); let near = 1e9;
  for (let i = 0; i < T.n; i += 4) for (let j = i + 60; j < T.n; j += 4) if (Math.min(j - i, T.n - j + i) > 60) near = Math.min(near, Math.hypot(T.X[i] - T.X[j], T.Y[i] - T.Y[j]));
  console.log('length', T.length.toFixed(0), 'min radius', (1 / k).toFixed(1), 'closest', near.toFixed(1)); assert(Math.abs(T.length - 5607) < 3); assert(1 / k > 11); assert(near > 24); for (const [a, q] of [[0, 1], [1, -1]]) for (let i = 0; i < T.n; i++) { assert(T.wall[a][i] >= 8.4); assert(T.K[i] * q * T.wall[a][i] < .9); }
});
test('acceleration, top speed and braking are in a plausible wet range', () => {
  let [c, W] = at(0); c.ctl.throttle = 1; const t100 = run(c, W, 20, () => c.speed < 100 / 3.6), t200 = t100 + run(c, W, 20, () => c.speed < 200 / 3.6); run(c, W, 40); const top = c.speed * 3.6;
  [c, W] = at(200 / 3.6); c.ctl.brake = 1; const x0 = c.x; run(c, W, 20, () => c.speed > .5); const d = c.x - x0;
  [c, W] = at(200 / 3.6); c.assist.abs = 0; c.ctl.brake = 1; const x1 = c.x; run(c, W, 20, () => c.speed > .5); const d2 = c.x - x1;
  console.log({ t100, t200, top, brakeABS: d, brakeLocked: d2 }); assert(t100 > 2 && t100 < 4.5); assert(top > 290 && top < 345); assert(d > 70 && d < 150); assert(d2 > d);
});
test('steering is stable and symmetric at every speed', () => {
  for (const kmh of [40, 80, 140, 220, 300]) { const out = [];
    for (const st of [.4, 1, -1]) for (const as of [0, .5, 1]) { const [c, W] = at(kmh / 3.6); c.assist.steer = as; c.assist.tc = 2; const v0 = c.speed; run(c, W, 3, () => { c.ctl.steer = st; c.ctl.throttle = v0 > c.speed ? .4 : 0; }); const g = c.ay / 9.81, b = Math.atan2(c.v, c.u) * 57.3; out.push(`${st}/${as}: ${g.toFixed(2)}g b${b.toFixed(1)}`); assert(Number.isFinite(c.x)); if (as) assert(Math.abs(b) < 15, `${kmh} ${st} ${as} ${b}`); }
    console.log(kmh, out.join(' | ')); }
});
test('lifting out of a slide recovers', () => { const [c, W] = at(40); c.r = 1.2; c.vy = 6; run(c, W, 3); console.log('yaw', c.r, 'beta', Math.atan2(c.v, c.u)); assert(Math.abs(c.r) < .1); });
test('power on with no aids spins the car; TC holds it', () => { const r = [0, 2].map(tc => { const [c, W] = at(20); c.assist.tc = tc; c.assist.steer = 0; let m = 0; run(c, W, 2.5, () => { c.ctl.steer = .7; c.ctl.throttle = 1; m = Math.max(m, Math.abs(Math.atan2(c.v, c.u))); }); return m * 57.3; }); console.log('max slide deg noTC/TC', r); assert(r[0] > r[1] + 5); });
test('car at rest stays at rest', () => { const [c, W] = at(0); run(c, W, 5); assert(Math.hypot(c.x, c.y) < .05); });
test('AI laps cleanly at every skill level', () => {
  for (const sk of [.64, .76, .88, .98]) { const c = P.makeCar(); c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; P.placeCar(c, T, T.startS, 0); const dr = makeDriver(T, sk); let dist = 0, ps = c.s, off = 0, hit = 0, laps = [], t = 0, last = 0, top = 0, minv = 99;
    while (t < 520 && laps.length < 3) { dr(c, [], P.DT); P.stepCar(c, T); t += P.DT; let e = c.s - ps; if (e < -T.length / 2) e += T.length; if (e > T.length / 2) e -= T.length; ps = c.s; dist += e; if (Math.abs(c.d) > 7.8) off += P.DT; hit = Math.max(hit, c.hit); top = Math.max(top, c.speed); if (t > 10) minv = Math.min(minv, c.speed); if (dist > (laps.length + 1) * T.length) { laps.push(+(t - last).toFixed(2)); last = t; } }
    console.log('AI', sk, laps, 'off', off.toFixed(2), 'hit', hit, 'top', (top * 3.6).toFixed(0), 'min', (minv * 3.6).toFixed(0)); assert.equal(laps.length, 3); assert(off < .5); assert(laps[1] < 150); assert.equal(hit, 0); }
});
test('two AI cars race three laps without wrecking', () => {
  const cs = [0, 1].map(i => { const c = P.makeCar(); c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; P.placeCar(c, T, T.startS - 10 - i * 10, i ? -3 : 3); return c; }), ds = [makeDriver(T, .9), makeDriver(T, .96)]; let hits = 0, lead = 0, prev = null, off = 0;
  for (let t = 0; t < 330; t += P.DT) { cs.forEach((c, i) => ds[i](c, [cs[1 - i]], P.DT)); cs.forEach((c, i) => P.slipstream(c, [cs[1 - i]])); cs.forEach(c => P.stepCar(c, T)); if (P.collide(...cs) > 1) hits++; if (cs.some(c => Math.abs(c.d) > 8.5)) off += P.DT; const g = ((cs[0].s - cs[1].s + T.length * 1.5) % T.length) - T.length / 2; if (prev !== null && Math.sign(g) !== Math.sign(prev) && Math.abs(g) < 50) lead++; prev = g; }
  console.log({ hits, lead, off, gap: prev }); assert(cs.every(c => c.speed > 10)); assert(lead > 0, 'faster car must be able to pass'); assert(off < 1); assert(hits < 12);
});
test('upshifts keep pulling: no limiter chatter, no hole in the drive', () => {
  for (const wet of [0, .5, 1]) for (const tc of [0, 1, 2]) { const W = flat(); W.grip = 1 + .3 * (1 - wet); W.wet = wet; const c = P.makeCar(); P.placeCar(c, W, 0, 0, 0); c.assist.tc = tc; c.ctl.throttle = 1; let pv = 0, prev = 0, last = 1, gears = [], jumps = 0, worst = 9, ref = 0;
    for (let i = 0; i < 240 * 9; i++) { P.stepCar(c, W); const a = (c.speed - pv) / P.DT / 9.81; pv = c.speed; if (i > 120) { if (Math.abs(a - prev) > .3 && c.sinceShift > .1) jumps++; if (c.sinceShift < .1 && c.gear <= 4) worst = Math.min(worst, a / ref); else ref = a; } prev = a; if (c.gear !== last) { gears.push(c.gear); last = c.gear; } }
    assert(gears.every((g, i) => g === i + 2), `gear hunting ${gears}`); assert.equal(jumps, 0, `wet ${wet} tc ${tc}: ${jumps} jumps`); assert(worst > .5, `wet ${wet} tc ${tc}: drive falls to ${worst.toFixed(2)}`); }
});

test('brake power shortens the stop and stays stable while turning', () => {
  const stop = (brk, steer) => { const [c, W] = at(280 / 3.6); c.assist.brk = brk; c.ctl.brake = 1; c.ctl.steer = steer; const x0 = c.x, y0 = c.y; let slide = 0; run(c, W, 20, () => { if (c.speed > 10) slide = Math.max(slide, Math.abs(Math.atan2(c.v, c.u))); return c.speed > .5; }); return { d: Math.hypot(c.x - x0, c.y - y0), slide }; };
  const r = [1, 1.2, 1.4].map(b => [stop(b, 0), stop(b, .5)]); console.log('brake power', r.map(([a, b]) => `${a.d.toFixed(0)}m, turning ${b.d.toFixed(0)}m slide ${b.slide.toFixed(2)}`).join(' | '));
  assert(r[1][0].d < r[0][0].d * .9); assert(r[2][0].d < r[1][0].d * .92); for (const [, t] of r) assert(t.slide < .3);
});
