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
for (const id of ['hanoi', 'monaco', 'silverstone']) for (const box of [0, 10]) test(`${id}, box ${box}: after a stop the car comes out before the line and only the lap from there is timed`, () => {
  const T = makeTrack(id), R = makeRace(T, { laps: 99, free: true, weather: 'dry', quali: { name: 'Q', len: 900, cut: 0 }, cars: [{ team: 0, skill: null, box }, ...fieldSkills(.8, 6).map((skill, i) => ({ team: i + 1, skill, box: i + 1 }))] }), c = R.cars[0], seen = []; c.pit.want = false; let out = null, start = null;
  for (let i = 0; i < 420 / DT && c.lapT.length < 1; i++) {
    if (!c.pit.on) c.drive(c, c.rivals, DT); if (c.dist > 1000 && !seen.includes('pitin')) c.pit.want = true; R.step(DT);
    for (const e of R.events.splice(0)) if (e.c === c) { seen.push(e.k); if (e.k === 'rejoin') { out = T.rel(c.s); assert(out < -200, `out at ${out}`); assert(T.zone[c.i] === 0 || Math.abs(c.d) < 9); assert(c.speed > 8); assert(c.rivals.every(o => o.pit.on || Math.hypot(o.x - c.x, o.y - c.y) > 12)); } if (e.k === 'timing') { start = R.t; assert(Math.abs(T.rel(c.s)) < 2, `clock started at ${T.rel(c.s)}`); assert.equal(c.lapStart, R.t); } if (e.k === 'lap') assert(out !== null, 'the lap into the pits was timed'); }
  }
  assert.deepEqual(seen.filter(k => ['pitin', 'box', 'go4', 'rejoin', 'timing', 'lap'].includes(k)), ['pitin', 'box', 'go4', 'rejoin', 'timing', 'lap']); assert.equal(c.lapT.length, 1); assert(Math.abs(c.lapT[0] - (R.t - start)) < .05); assert.equal(c.qbest, c.lapT[0]); assert.equal(c.sec.length, 3); assert(Math.abs(c.sec.reduce((a, s) => a + s.t, 0) - c.lapT[0]) < .1); assert(!c.outLap);
});
test('time runs out while the car is in the pits: it is over, with no lap made up from the stop', () => {
  const T = makeTrack(), R = makeRace(T, { laps: 99, free: true, weather: 'dry', quali: { name: 'Q', len: 60, cut: 0 }, cars: [{ team: 0, skill: null, box: 9 }] }), c = R.cars[0]; c.pit.want = false; let flag = 0;
  for (let i = 0; i < 300 / DT && !R.over; i++) { if (!c.pit.on) c.drive(c, [], DT); if (c.dist > 500 && !c.stops) c.pit.want = true; R.step(DT); flag += R.events.splice(0).filter(e => e.k === 'flag').length; } assert(R.over); assert.equal(flag, 1); assert.equal(c.lapT.length, 0); assert.equal(c.qbest, null);
});
test('driven through the pits without a stop: the next lap is not timed until the line comes round again', () => {
  const T = makeTrack(), R = makeRace(T, { laps: 99, free: true, weather: 'dry', quali: { name: 'Q', len: 900, cut: 0 }, cars: [{ team: 0, skill: null }] }), c = R.cars[0], L = T.length; for (let i = 0; i < 2 / DT; i++) R.step(DT);
  Object.assign(c.pit, { on: true, want: false, served: false }); c.outLap = true; c.pit.auto = false; const G = T.pit; let k = 0;
  const go = (s, d) => { const p = T.at(s, d); Object.assign(c, { x: p.x, y: p.y, h: p.h, s, d, vx: 20 * Math.cos(p.h), vy: 20 * Math.sin(p.h), speed: 20 }); }; c.dist = L - 40; go(T.startS - 40, T.pd(G.lane)); c.ps = c.s; for (; k < 60 / DT && c.lapT.length === 0 && c.outLap; k++) { const r = T.rel(c.s); go(c.s + .4, c.dist < L * 1.5 && r > G.r0 && r < G.r1 ? T.pd(G.path(r)) : 0); R.step(DT); R.events.length = 0; }
  assert(!c.outLap && c.lapT.length === 0 && c.dist >= 2 * L - 1 && c.dist < 2 * L + 5, `${c.dist / L} ${c.outLap}`);
});
