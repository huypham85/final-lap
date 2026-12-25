import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack, outline } from '../src/track.js'; import { CIRCUITS } from '../src/circuits.js'; import { makeCar, placeCar, stepCar } from '../src/physics.js'; import { makeDriver } from '../src/ai.js'; import { makeRace } from '../src/race.js';
const ONLY = process.env.ONLY?.split(","), L = CIRCUITS.filter(V => !ONLY || ONLY.includes(V.id));
for (const V of L) {
  test(`${V.id}: right length, corners in order, walls clear of the road`, () => {
    const T = makeTrack(V.id); assert.ok(Math.abs(T.length - V.length) < 12, String(T.length)); assert.equal(V.turn.length, V.turns);
    V.turn.forEach((s, i) => assert.ok(s > (V.turn[i - 1] ?? 0) && s < V.length));
    for (let i = 0; i < T.n; i++) assert.ok(T.wall[0][i] > 6.5 && T.wall[1][i] > 6.5);
  });
  test(`${V.id}: a rival laps it alone without touching a wall`, () => {
    const T = makeTrack(V.id); T.setWet(0); const c = makeCar(), drive = makeDriver(T, .95); placeCar(c, T, T.startS - 200, T.lineAt(T.startS - 200), 45); c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; let far = 0, ps = c.s, hits = 0, t = 0;
    while (far < T.length + 200 && t < 160) { drive(c, [], 1 / 240); stepCar(c, T); let e = c.s - ps; if (e > T.length / 2) e -= T.length; if (e < -T.length / 2) e += T.length; far += e; ps = c.s; if (c.hit) hits++; t += 1 / 240; }
    assert.ok(far >= T.length, `only ${far} m`); assert.equal(hits, 0); assert.ok(t < 140, String(t));
  });
  test(`${V.id}: cars get into the pits and out again`, () => {
    const T = makeTrack(V.id), R = makeRace(T, { cars: [{ team: {}, skill: .9 }, { team: {}, skill: .86 }], laps: 5, wear: 1, weather: 'dry' }); let n = 0;
    while (n++ < 240 * 900 && !R.cars.every(c => c.done)) R.step(1 / 240); assert.ok(R.cars.every(c => c.done && c.stops >= 1), R.cars.map(c => c.stops).join());
  });
}
test('Hanoi leads the calendar, and every circuit has a country and an outline to show', () => {
  assert.equal(CIRCUITS[0].id, 'hanoi'); assert.equal(CIRCUITS[0].country, 'Vietnam');
  for (const c of CIRCUITS) { assert(c.country && /^[a-z]{2}$/.test(c.flag), c.id); const o = outline(c.id); assert(o.pts.length > 1500 && o.start >= 0 && o.pts.every(p => p.every(Number.isFinite)), c.id); }
});
