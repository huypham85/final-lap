import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { makeRace } from '../src/race.js'; import * as P from '../src/physics.js'; const { DT } = P;
// the same dice every time
let seed = 7; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const go = (id, laps, when, o = {}) => {
  const T = makeTrack(id), R = makeRace(T, { laps, weather: o.weather || 'light', damage: 2, wear: 0, ...o, cars: Array.from({ length: 8 }, (_, i) => ({ team: i, skill: .84 - i * .008, box: i })) }), ev = [], seen = { max: 0, passes: 0, span: 1e9 }; let done = 0, ord = null;
  for (let i = 0; i < 900 / DT && !R.cars.every(c => c.done || c.out && c.gone); i++) {
    R.step(DT); if (!done && R.t > when) { done = 1; R.retire(R.cars[2], 'test'); } for (const e of R.events.splice(0)) ev.push({ ...e, t: R.t }); const N = R.neutral;
    if (N?.car && N.phase === 'on' && N.t > 60 && i % 60 === 0) { const run = R.cars.filter(c => !c.out && !c.pit.on); const g = run.map(c => ({ id: c.id, g: (N.car.s - c.s + T.length) % T.length })).sort((a, b) => a.g - b.g); seen.span = Math.min(seen.span, g.at(-1).g); const k = g.map(x => x.id); if (ord && ord.filter(i => k.includes(i)).join() !== k.filter(i => ord.includes(i)).join()) seen.passes++; ord = k; }
  }
  return { T, R, ev, seen, k: ev.filter(e => /^(sc|vsc|green|clear|out)/.test(e.k)).map(e => e.k + '@' + e.t.toFixed(0)).join(' ') };
};
test('with little of the race left the virtual safety car slows everyone, then lets them go', () => { const { ev, R, k } = go('hanoi', 2, 60); assert(ev.some(e => e.k === 'vsc') && ev.some(e => e.k === 'green') && !ev.some(e => e.k === 'scout')); assert.equal(R.cars.filter(c => c.done).length, 7); });
test('it can be switched off, and practice has none', () => { for (const o of [{ safety: 0 }, { free: true }]) { const T = makeTrack(), R = makeRace(T, { laps: 5, damage: 2, weather: 'dry', cars: [{ team: 0, skill: .8 }, { team: 1, skill: .8 }], ...o }); for (let i = 0; i < 10 / DT; i++) R.step(DT); R.retire(R.cars[0], ''); assert.equal(R.neutral, null); } });
for (const kind of ['keeps the place', 'gives it back']) test(`a player who passes under the safety car and ${kind}`, () => {
  const T = makeTrack(), R = makeRace(T, { laps: 9, damage: 0, wear: 0, limits: 0, weather: 'light', cars: [0, 1, 2, 3, 4].map(i => ({ team: i, skill: i === 4 ? null : .8 - i * .01, box: i })) }), me = R.cars[4], ev = []; let at = 0, f = null;
  for (let i = 0; i < 300 / DT && !(at && R.t > at + 14); i++) {
    if (at && kind === 'keeps the place' && i % 30 === 0 && !me.pen) { P.placeCar(me, T, f.s + 12, f.d > 0 ? -3 : 3, f.speed); me.ps = me.s; }
    if (R.phase === 'race') { me.drive(me, me.rivals, DT); if (at && me.foul > 0 && kind === 'gives it back') { me.ctl.throttle = me.speed < 14 ? .4 : 0; me.ctl.brake = me.speed > 18 ? .6 : 0; } }
    R.step(DT); ev.push(...R.events.splice(0)); if (R.t > 40 && !R.cars[0].out) R.retire(R.cars[0], 'test'); const N = R.neutral, o = me.frontCar;
    if (!at && N?.car && N.t > 12 && o && !o.sc && o.speed > 15 && me.hold?.gap < 200 && T.zone[me.i] !== 2) { at = R.t; f = o; P.placeCar(me, T, f.s + 12, f.d > 0 ? -3 : 3, f.speed); me.ps = me.s; }
  }
  assert(at, 'never got into place'); assert(ev.some(e => e.k === 'giveback')); if (kind === 'keeps the place') assert.equal(me.pen, 10); else { assert.equal(me.pen, 0); assert(f.dist > me.dist); }
});
test('a tired engine brings one car to a stop', () => { const T = makeTrack(), R = makeRace(T, { laps: 2, luck: 1, damage: 0, weather: 'dry', cars: [0, 1, 2, 3, 4].map(i => ({ team: i, skill: .8 })) }); for (let i = 0; i < 260 / DT; i++) R.step(DT); assert.equal(R.cars.filter(c => c.out).length, 1); assert.equal(R.cars.find(c => c.out).why, 'Engine'); });
