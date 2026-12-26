import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { collide, hurt, newDamage, needsWork, lapLoss } from '../src/contact.js'; import { makeRace } from '../src/race.js';
const T = makeTrack(), S = P.SPEC, DT = P.DT; T.setWet(0);
const car = (x, y, h, v, frail = 1) => Object.assign(P.makeCar(), { x, y, h, vx: v * Math.cos(h), vy: v * Math.sin(h), speed: v, frail, dmg: newDamage() });
const mom = cs => cs.reduce((a, c) => [a[0] + c.vx, a[1] + c.vy, a[2] + c.x * c.vy - c.y * c.vx + c.r * S.Iz / S.m], [0, 0, 0]), en = cs => cs.reduce((a, c) => a + .5 * S.m * (c.vx ** 2 + c.vy ** 2) + .5 * S.Iz * c.r ** 2, 0);
test('contact keeps momentum and never adds energy, from any angle', () => {
  for (let i = 0; i < 400; i++) { const q = i * .7, a = car(0, 0, 0, 30 + i % 40), b = car(Math.cos(q) * 4.2, Math.sin(q) * 1.7, (i % 13 - 6) * .12, 25); const m0 = mom([a, b]), e0 = en([a, b]), x0 = a.x + b.x; collide(a, b); const m1 = mom([a, b]); assert(Math.abs(m0[0] - m1[0]) < 1e-9 && Math.abs(m0[1] - m1[1]) < 1e-9); assert(Math.abs(a.x + b.x - x0) < 1e-9); assert(en([a, b]) <= e0 + 1, `case ${i}`); }
});
test('wheels hook between wheels: side by side the cars can overlap where nothing is solid', () => {
  assert.equal(collide(car(0, 0, 0, 40), car(1.1, 1.75, 0, 40)), 0); // his front wheel sits in the gap behind mine
  const a = car(0, 0, 0, 40), b = car(0, 1.85, 0, 40); b.vy = -3; assert(collide(a, b) > 1); });
test('a nose into a gearbox costs the wing, a tyre into a tyre throws the car behind up', () => {
  const a = car(0, .5, 0, 60), b = car(5.2, 0, 0, 48); collide(a, b); assert(a.dmg.wing[0] + a.dmg.wing[1] > .5); assert(b.dmg.rear > .3); assert(needsWork(a)); assert(a.bang.length);
  const c = car(0, 1.6, 0, 60), d = car(4.2, 0, 0, 52); d.dmg.wing.fill(1); c.dmg.wing.fill(1); collide(c, d); assert(c.vz > 1, `up ${c.vz}`); assert.equal(d.vz, 0);
});
test('damage off leaves the car whole; reduced never ends a race', () => { const a = car(0, 0, 0, 0, 0), b = car(0, 0, 0, 0, .5); for (const p of ['wing', 'wheel', 'rear', 'body']) for (const c of [a, b]) for (let i = 0; i < 9; i++) hurt(c, p, 0, 40, 0, 0); assert.deepEqual(a.dmg, newDamage()); assert(b.dmg.sus[0] < 1 && !b.dmg.flat[0] && b.dmg.wing[0] === 1); });
test('a lost wing pushes wide, and a flat tyre is slow', () => {
  const run = f => { const c = P.makeCar(); P.placeCar(c, T, T.startS + 500, 0, 55); c.dmg = newDamage(); c.frail = 1; f(c); c.assist = { tc: 2, abs: 2, steer: 0, auto: true }; const h0 = c.h; for (let i = 0; i < 90; i++) { Object.assign(c.ctl, { steer: .7, throttle: .4 }); P.stepCar(c, T); } return { turn: c.h - h0, v: c.speed }; };
  const ok = run(() => {}), wing = run(c => c.dmg.wing.fill(1)), flat = run(c => { c.dmg.flat[2] = 1; }); assert(wing.turn < ok.turn * .9, `${wing.turn} ${ok.turn}`); assert(flat.v < ok.v);
});
test('a wrecked car parks at the side, is cleared away, and the race goes on; a broken nose is changed in the pits', () => {
  const R = makeRace(T, { laps: 3, weather: 'dry', damage: 2, cars: [0, 1, 2, 3].map(i => ({ team: i, skill: .85, box: i })) }), ev = []; let slow = 0, a, b, done = 0;
  for (let i = 0; i < 500 / DT && !R.cars.every(c => c.done || c.out && c.gone); i++) { R.step(DT); if (!done && R.t > 30) { done = 1; [a, b] = R.order(); a.dmg.sus[1] = 1; a.bang.push({ part: 'wheel', i: 1, d: 1, x: a.x, y: a.y }); b.dmg.wing[0] = 1; } if (R.cars.some(c => c.caution)) slow++; ev.push(...R.events.splice(0)); }
  assert(a.out && a.gone && !a.done); assert.equal(R.order().at(-1), a); assert(ev.some(e => e.k === 'out') && ev.some(e => e.k === 'clear')); assert(slow > 0); assert(b.done && b.stops >= 1 && b.dmg.wing[0] < 1); assert(ev.find(e => e.k === 'go4' && e.c === b).t > 4.5 && ev.find(e => e.k === 'go4' && e.c === b).t < 8.5); assert(R.cars.every(c => c === a || c.done));
});
test('the time the car status says damage costs is the time it really costs', () => {
  const lap = f => { const R = makeRace(T, { laps: 9, weather: 'dry', wear: 0, tyre: 'M', safety: 0, luck: 0, damage: 2, cars: [{ team: 0, skill: .9, box: 0 }] }), c = R.cars[0], laps = []; c.errs = false; /* a mistake of the driver would touch a wall and add damage of its own */
    for (let i = 0; i < 300 / DT && laps.length < 2; i++) { f(c.dmg); c.pit.want = c.pit.on = false; R.step(DT); for (const e of R.events.splice(0)) if (e.k === 'lap') laps.push(e.t); } return [laps[1], lapLoss(c.dmg) * R.lapRef]; };
  const [clean, none] = lap(() => {}); assert.equal(none, 0); assert.equal(lapLoss(null), 0);
  for (const [name, f] of [['front wing', d => d.wing.fill(1)], ['floor and suspension', d => { d.floor = 1; d.sus[0] = .5; }], ['puncture', d => { d.flat[1] = 1; }]]) { const [t, say] = lap(f); assert(Math.abs(t - clean - say) < 2, `${name}: ${(t - clean).toFixed(1)} s, shown ${say.toFixed(1)} s`); }
});
test('free practice: a wrecked car is replaced, by the key or by itself; in a race and in qualifying it is not', () => {
  const wreck = o => { const R = makeRace(T, { laps: 5, damage: 2, safety: 0, weather: 'dry', cars: [{ team: 0, skill: null }], ...o }), c = R.cars[0]; R.phase = 'race'; R.t = 9; P.placeCar(c, T, 900, 0, 40); c.ps = c.s; c.dmg.sus[0] = 1; R.retire(c, 'Suspension'); return { R, c }; };
  { const { R, c } = wreck({ free: true }); for (let i = 0; i < 200; i++) R.step(DT); R.reset(c); assert(!c.out && !c.gone && c.dmg.sus[0] === 0); c.ctl.throttle = 1; for (let i = 0; i < 4 / DT; i++) R.step(DT); assert(c.speed > 15 && !c.out, `${c.speed}`); }
  { const { R, c } = wreck({ free: true }); for (let i = 0; i < 40 / DT && c.out; i++) R.step(DT); assert(!c.out && !c.gone); assert.equal(R.hazard.length, 0); }
  for (const o of [{}, { free: true, laps: 99, quali: { name: 'Q', len: 900, cut: 0 } }]) { const { R, c } = wreck(o); R.reset(c); assert(c.out); }
});
