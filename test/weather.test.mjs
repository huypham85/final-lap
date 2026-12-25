import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { makeDriver } from '../src/ai.js'; import { fieldSkills, front, makeRace, weatherAt, LEVELS } from '../src/race.js';
const T = makeTrack();
test('AI laps cleanly in every weather, faster the drier it is', () => {
  for (const [name, sk] of LEVELS) { let prev = 0; const row = [];
    for (const w of [0, .25, .5, .75, 1]) { T.setWet(w); const c = P.makeCar(); c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; P.placeCar(c, T, T.startS, 0); const dr = makeDriver(T, sk); let dist = 0, ps = c.s, off = 0, hit = 0, laps = [], t = 0, last = 0;
      while (t < 420 && laps.length < 2) { dr(c, [], P.DT); P.stepCar(c, T); t += P.DT; let e = c.s - ps; if (e < -T.length / 2) e += T.length; if (e > T.length / 2) e -= T.length; ps = c.s; dist += e; if (Math.abs(c.d) > 7.8) off += P.DT; hit = Math.max(hit, c.hit); if (dist > (laps.length + 1) * T.length) { laps.push(t - last); last = t; } }
      row.push(laps[1]?.toFixed(1) + (off ? ' off' + off.toFixed(1) : '')); assert.equal(laps.length, 2); assert(off < .5, `${name} ${w} off ${off}`); assert.equal(hit, 0); assert(laps[1] > prev, `${name} ${w}`); prev = laps[1]; }
    console.log(name, 'dry -> soaked', row.join(' | ')); }
});
test('dry braking and cornering are clearly better; slides still possible', () => {
  const out = [0, 1].map(w => { T.setWet(w); const W = { ...T, project: () => ({ i: 0, s: 0, d: 0 }), water: () => .22, TX: [1], TY: [0], X: [0], Y: [0], line: [9], at: () => ({ x: 0, y: 0, tx: 1, ty: 0, h: 0 }) }; let c = P.makeCar(); P.placeCar(c, W, 0, 0, 200 / 3.6); c.ctl.brake = 1; while (c.speed > .5) P.stepCar(c, W); const d = c.x; c = P.makeCar(); P.placeCar(c, W, 0, 0, 40); let g = 0, b = 0; for (let i = 0; i < 480; i++) { c.ctl.steer = 1; c.ctl.throttle = .3; P.stepCar(c, W); g = c.ay / 9.81; b = Math.max(b, Math.abs(Math.atan2(c.v, c.u)) * 57.3); } c = P.makeCar(); c.assist.tc = 0; c.assist.steer = 0; P.placeCar(c, W, 0, 0, 20); let sl = 0; for (let i = 0; i < 700; i++) { c.ctl.steer = .8; c.ctl.throttle = 1; P.stepCar(c, W); sl = Math.max(sl, Math.abs(Math.atan2(c.v, c.u)) * 57.3); } return { brake: d, g, b, noAidSlide: sl }; });
  console.log('dry', out[0], 'wet', out[1]); assert(out[0].brake < out[1].brake * .85); assert(out[0].g > out[1].g * 1.2); assert(out[0].b < 15); assert(out[0].noAidSlide > 20);
});
test('changing weather runs both ways and the race finishes', () => {
  for (const dir of [1, -1]) { const R = makeRace(T, { laps: 3, weather: 'change', dir, cars: [{ team: 0, skill: .76 }, { team: 1, skill: .82 }] }); R.cars.forEach(c => { c.errs = false; }); const w0 = T.wet; let off = 0, sky = 0; for (let i = 0; i < 560 / P.DT && !R.cars.every(c => c.done); i++) { R.step(P.DT); if (R.cars.some(c => !c.pit.on && Math.abs(c.d) > 8.5)) off += P.DT; sky += R.events.splice(0).filter(e => e.k === 'sky').length; } assert(R.cars.every(c => c.done)); assert.equal(sky, 1); assert(Math.abs(T.wet - w0) > .95); assert(off < 1); console.log('dir', dir, R.cars.map(c => c.lapT.map(x => x.toFixed(1)).join(' ')), 'off', off.toFixed(2)); }
  assert.deepEqual(weatherAt('dry', 1, .5), { rain: 0, wet: 0 });
});
test('a shower and a dry spell: two turns in the weather, both announced, and the field ends on the right tyres', () => {
  assert.deepEqual([0, .27, 1].map(p => Math.round(weatherAt('change', 2, p).rain)), [0, 1, 0]); assert.deepEqual([0, .4, 1].map(p => Math.round(weatherAt('change', -2, p).rain)), [1, 0, 1]);
  const got = Array.from({ length: 200 }, () => front(5)); assert(Array.from({ length: 80 }, () => front(3)).every(f => Math.abs(f.dir) === 1)); assert.deepEqual([...new Set(got.map(f => f.dir))].sort((a, b) => a - b), [-2, -1, 1, 2]); assert(got.every(f => f.late >= 0 && f.late < (Math.abs(f.dir) > 1 ? .07 : .2)));
  for (const [dir, late] of [[2, 0], [2, .07], [-2, 0], [-2, .07]]) { const T = makeTrack(), R = makeRace(T, { laps: 5, weather: 'change', dir, late, cars: fieldSkills(.84, 6).map((skill, i) => ({ team: i, skill, box: i })) }), sky = []; for (let i = 0; i < 900 / P.DT && !R.cars.every(c => c.done || c.out); i++) { R.step(P.DT); for (const e of R.events.splice(0)) if (e.k === 'sky') sky.push(e.up); }
    console.log(dir, late, R.cars.map(c => c.stints.join('')).join(' ')); assert.deepEqual(sky, dir > 0 ? [true, false] : [false, true]); assert(R.cars.every(c => c.done)); assert(R.cars.every(c => c.stops <= 3)); }
});
