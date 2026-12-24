import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { makeRace } from '../src/race.js'; import { wearHeat, heatGrip } from '../src/tyres.js';
const T = makeTrack(), DT = P.DT, FAR = T.startS + 900;
const start = (o = {}) => { const R = makeRace(T, { laps: 3, weather: 'dry', tyre: 'M', cars: [{ team: 0, skill: null, box: 0 }], ...o }); for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT); R.events.length = 0; return R; };
// hold the car at one distance from the middle of the road for a while, and collect what the race says
const hold = (R, d, sec, { v = 40, s = FAR } = {}) => { const c = R.cars[0], out = []; for (let i = 0; i < sec / DT; i++) { P.placeCar(c, T, s, d, v); c.ps = c.s; R.step(DT); out.push(...R.events.splice(0)); } return out.filter(e => e.k === 'limit' || e.k === 'pen'); };
const wide = (R, o) => { const e = hold(R, 8.2, .5, o); return [...e, ...hold(R, 0, 1.5, o)]; };
test('three warnings, then five seconds each time all four wheels leave the track', () => {
  const R = start(), c = R.cars[0]; for (const n of [1, 2, 3]) { const e = wide(R); assert.deepEqual(e.map(x => [x.k, x.n]), [['limit', n]]); assert.equal(c.pen, 0); }
  for (const pen of [5, 10]) { const e = wide(R); assert.deepEqual(e.map(x => [x.k, x.t, x.why]), [['pen', 5, 'Track limits']]); assert.equal(c.pen, pen); }
});
test('one long excursion counts once, and so does bouncing along the line', () => {
  let R = start(); assert.equal(hold(R, 8.2, 6).length, 1);
  R = start(); let n = 0; for (let i = 0; i < 6; i++) n += hold(R, 8.2, .2).length + hold(R, 6, .2).length; assert.equal(n, 1);
});
test('two wheels on the kerb, crawling back, the pit entry and practice are all free', () => {
  assert.equal(hold(start(), 7, 1).length, 0); assert.equal(hold(start(), 8.2, 1, { v: 5 }).length, 0);
  assert.equal(hold(start(), 9, 1, { s: T.startS + T.pit.r0 + 30, v: 20 }).length, 0); assert.equal(wide(start({ free: true })).length, 0);
});
test('a car knocked off by a rival is not to blame', () => {
  const R = start({ cars: [{ team: 0, skill: null, box: 0 }, { team: 1, skill: null, box: 1 }] }), [a, b] = R.cars;
  P.placeCar(a, T, FAR, 0, 40); P.placeCar(b, T, FAR + .2, 1.8, 40); b.vx += T.TY[b.i] * 4; b.vy -= T.TX[b.i] * 4; a.ps = a.s; b.ps = b.s; R.step(DT); assert(R.events.some(e => e.k === 'hit' && e.o)); R.events.length = 0;
  P.placeCar(b, T, FAR + 200, 0, 40); b.ps = b.s; assert.equal(hold(R, 8.2, 1).length, 0); hold(R, 0, 3); assert.equal(hold(R, 8.2, 1).length, 1);
});
test('the rule can be switched off', () => { const R = start({ limits: 0 }); for (let i = 0; i < 5; i++) assert.equal(wide(R).length, 0); assert.equal(R.cars[0].pen, 0); });
test('an overheated tyre wears faster, a working one does not', () => {
  for (const t of [.3, .8, 1.2, 1.5]) assert.equal(wearHeat(t), 1); assert(wearHeat(2) > 1.3 && wearHeat(3) > wearHeat(2)); assert(wearHeat(20) < 3); assert(heatGrip(1.5) === 1 && heatGrip(2) < 1);
  // the same slide on a cool and an overheated set
  const slide = heat => { const R = start(), c = R.cars[0]; c.tyre.heat.fill(heat); P.placeCar(c, T, FAR, 0, 50); c.ps = c.s; c.vx += T.TY[c.i] * 8; c.vy -= T.TX[c.i] * 8; for (let i = 0; i < 20; i++) R.step(DT); return c.tyre.wear.reduce((x, y) => x + y); }; assert(slide(2.5) > slide(1) * 1.3);
});
test('rivals run wide now and then too, get the same penalties, and recover by themselves', () => {
  const real = Math.random, run = dice => { Math.random = () => dice; try { const R = makeRace(T, { laps: 2, weather: 'dry', tyre: 'M', luck: 0, cars: [{ team: 0, skill: .85, box: 0 }] }), c = R.cars[0], ev = []; for (let i = 0; i < 300 / DT && !c.done; i++) { R.step(DT); ev.push(...R.events.splice(0)); } return { c, ev }; } finally { Math.random = real; } };
  const bad = run(.001), good = run(.9); assert(bad.c.done && good.c.done); assert.equal(good.c.strikes, 0); assert(bad.c.strikes > 3, String(bad.c.strikes)); assert(bad.ev.some(e => e.k === 'pen' && e.why === 'Track limits')); assert.equal(bad.c.pen, 5 * (bad.c.strikes - 3)); assert(bad.c.total - bad.c.pen < good.c.total + 25);
});
