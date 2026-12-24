import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { CIRCUITS } from '../src/circuits.js'; import { makeRace, fieldSkills, qualiTime } from '../src/race.js'; import { DT } from '../src/physics.js';
for (const { id } of CIRCUITS) test(`${id}: eleven cars get two clean laps each and are ranked by the best`, () => {
  const T = makeTrack(id); let lap = 0; for (const v of T.speedProfile(.8)) lap += T.ds / (v * 1.13); const R = makeRace(T, { laps: 99, free: true, weather: 'dry', damage: 2, quali: { name: 'Q1', len: qualiTime(lap, 11), cut: 3 }, cars: fieldSkills(.8, 11).map((skill, i) => ({ team: i, skill, box: i })) });
  let i = 0; for (; i < 420 / DT && !R.over; i++) R.step(DT); assert(R.over, 'session never ended'); assert(R.cars.every(c => c.lapT.length >= 2 && c.qbest), R.cars.map(c => c.lapT.length).join()); const o = R.order(); o.forEach((c, k) => assert(!k || c.qbest >= o[k - 1].qbest)); assert(o.at(-1).qbest - o[0].qbest < lap * .09); assert.equal(R.best.c, o[0]);
});
test('a lap over the line on track limits is deleted, the next one counts', () => {
  const T = makeTrack(), R = makeRace(T, { laps: 99, free: true, weather: 'dry', quali: { name: 'Q', len: 400, cut: 0 }, cars: [{ team: 0, skill: null }] }), c = R.cars[0], ev = [], L = [];
  for (let i = 0; i < 420 / DT && c.lapT.length < 2; i++) { c.drive(c, [], DT); if (c.dist > 1000 && !L.length) { c.d = 0; const p = T.at(c.s, 8.5); c.x = p.x; c.y = p.y; L.push(1); } R.step(DT); ev.push(...R.events.splice(0)); if (c.lapT.length === 1 && L.length < 2) { L.push(1); assert.equal(c.qbest, null); } }
  assert(ev.some(e => e.k === 'bad')); assert.deepEqual(ev.filter(e => e.k === 'lap').map(e => !!e.bad), [true, false]); assert.equal(c.qbest, c.lapT[1]); assert.equal(c.pen, 0);
});
