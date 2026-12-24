import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { makeRace } from '../src/race.js'; import { DT } from '../src/physics.js'; import { deadzone, curve } from '../src/input.js';
const T = makeTrack();
test('a full race runs from lights to flag with laps, gaps and order', () => {
  const R = makeRace(T, { laps: 2, cars: [{ team: 0, skill: .88 }, { team: 1, skill: .96 }] }); const ev = [];
  for (let i = 0; i < 330 / DT && !R.cars.every(c => c.done); i++) { R.step(DT); ev.push(...R.events.splice(0)); }
  const n = k => ev.filter(e => e.k === k).length; assert.equal(n('light'), 5); assert.equal(n('go'), 1); assert.equal(n('finish'), 2); assert.equal(n('lap'), 4);
  const [a, b] = R.order(); assert(a.total < b.total); assert(R.gap(a, b) > 0); for (const c of R.cars) assert(Math.abs(c.lapT.reduce((x, y) => x + y) - c.total) < .05); console.log(R.cars.map(c => c.lapT.map(x => x.toFixed(2))), 'gap', R.gap(a, b).toFixed(2), 'hits', n('hit'));
});
test('reset puts the car back on track facing the right way', () => { const R = makeRace(T, { laps: 1, free: true, cars: [{ team: 0, skill: null }] }), c = R.cars[0]; c.h += 3; c.d = 12; R.reset(c); assert(Math.abs(c.d) < 6); assert(Math.cos(c.h - T.at(c.s).h) > .99); });
test('stick has no drift at rest, full range, and is monotonic', () => { assert.equal(deadzone(.07), 0); for (let s = 1; s <= 5; s++) { assert.equal(curve(deadzone(1), s), 1); assert.equal(curve(deadzone(-1), s), -1); let p = -2; for (let x = -1; x <= 1; x += .05) { const y = curve(deadzone(x), s); assert(y >= p); p = y; } } });
