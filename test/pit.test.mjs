import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { makeDriver } from '../src/ai.js'; import { makeRace, fieldSkills } from '../src/race.js'; import { KEYS, gripOf, bestFor, makeTyre, wearGrip, plan } from '../src/tyres.js';
const T = makeTrack(), DT = P.DT;
const run = (R, sec, each) => { for (let i = 0; i < sec / DT && !R.cars.every(c => c.done); i++) { R.step(DT); each?.(R.events.splice(0), R); } };
test('each road has its own best tyre, and wear costs grip', () => {
  assert.deepEqual([0, .4, 1].map(bestFor), ['S', 'I', 'W']); assert(gripOf('S', 0) > gripOf('M', 0) && gripOf('M', 0) > gripOf('H', 0));
  const life = KEYS.map(k => makeTyre(k, 10, 1).life); assert(life[0] < life[1] && life[1] < life[2]);
  for (let w = 0; w < 1.6; w += .1) assert(wearGrip(w + .1) <= wearGrip(w));
});
test('the plan stops for the right tyre when the road changes, and stays out for a last lap', () => {
  const soak = plan({ tyre: makeTyre('S', 5, 1), left: 4, laps: 5, mode: 1, wetAt: () => 1 }); assert.equal(soak.stop, 0); assert.equal(soak.to, 'W');
  assert.equal(plan({ tyre: makeTyre('M', 5, 1), left: 1, laps: 5, mode: 1, wetAt: () => 0 }).stop, null);
});
test('five dry laps: everyone stops, keeps the limit, changes compound and finishes', () => {
  const R = makeRace(T, { laps: 5, weather: 'dry', cars: [...fieldSkills(.84, 7), .84].map((skill, i) => ({ team: i, skill, box: i })) }); let vmax = 0, hard = 0; const stops = [];
  run(R, 760, ev => { for (const e of ev) { if (e.k === 'go4') stops.push(e.t); if (e.k === 'hit' && e.p > .5 && e.c.pit.on) hard++; assert(e.k !== 'pen' || e.why === 'Track limits', e.why); } for (const c of R.cars) if (c.limit && T.rel(c.s) > T.pit.lim0 + 12) vmax = Math.max(vmax, c.speed); });
  console.log({ stops: stops.map(t => +t.toFixed(1)), vmax: +(vmax * 3.6).toFixed(1), hard }); assert(R.cars.every(c => c.done && c.stops >= 1 && c.used.length >= 2)); assert(vmax * 3.6 < 84); assert(stops.every(t => t >= 2 && t < 14)); assert(hard < 3);
});
test('a player who asks for a stop is driven in, gets the chosen tyre and the wheel back', () => {
  const R = makeRace(T, { laps: 3, weather: 'dry', wear: 1, tyre: 'M', cars: [{ team: 0, skill: null, box: 0 }] }), c = R.cars[0], mine = c.assist = { tc: 0, abs: 1, steer: .5, auto: true, brk: 1.2 }; assert.equal(c.tyre.k, 'M');
  for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT); P.placeCar(c, T, T.startS - 420, T.lineAt(T.startS - 420), 25); c.ps = c.s; c.dist = T.length - 420; c.pit.want = true; c.pit.next = 'H'; const ks = [];
  for (let i = 0; i < 70 / DT && !ks.includes('pitout'); i++) { if (!c.pit.on) { const q = T.at(c.s + 12, T.lineAt(c.s + 12)); const a = Math.atan2(q.y - c.y, q.x - c.x) - c.h; c.ctl.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 3)); c.ctl.throttle = c.speed < 22 ? .4 : 0; } R.step(DT); ks.push(...R.events.splice(0).map(e => e.k)); }
  assert.deepEqual(['pitin', 'box', 'go4', 'pitout'].filter(k => ks.includes(k)).length, 4); assert.equal(c.tyre.k, 'H'); assert.equal(c.stops, 1); R.step(DT); assert.equal(c.assist, mine); assert(Math.abs(c.d) < 9);
});
test('the pit wall holds from both sides', () => {
  for (const [d, v] of [[7, 4], [13, -4]]) { const c = P.makeCar(); P.placeCar(c, T, T.startS, d, 20); const h = c.h; for (let i = 0; i < 600; i++) { c.vx = 20 * Math.cos(h) - v * Math.sin(h); c.vy = 20 * Math.sin(h) + v * Math.cos(h); c.h = h; P.stepCar(c, T); if (T.zone[c.i] !== 2) break; } assert(d < 10 ? c.d < 9.7 : c.d > 10.5, `d ${c.d}`); }
});
test('a player may also drive in alone: limiter on, stop in the box, new tyres, drive out', () => {
  const R = makeRace(T, { laps: 3, weather: 'dry', tyre: 'S', cars: [{ team: 0, skill: null, box: 4 }] }), c = R.cars[0], G = T.pit, b = G.boxAt(4), sm = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }; for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT);
  P.placeCar(c, T, T.startS + G.a + 15, G.lane, 20); c.ps = c.s; c.dist = T.length + G.a + 15; c.pit.next = 'M'; const ks = []; let vmax = 0;
  for (let i = 0; i < 60 / DT && !ks.includes('pitout'); i++) { const r = T.rel(c.s), L = 5 + c.speed * .4, y = q => c.stops ? G.path(q) + (G.box - G.lane) * (1 - sm((q - b - 3) / 23)) : G.lane + (G.box - G.lane) * sm((q - b + 30) / 25), q = T.at(c.s + L, y(r + L)), a = Math.atan2(q.y - c.y, q.x - c.x) - c.h; c.ctl.steer = Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2.5)); const vt = c.stops ? 60 : Math.sqrt(8 * Math.max(0, b - r)); c.ctl.throttle = c.speed < vt ? 1 : 0; c.ctl.brake = c.speed > vt ? .5 : 0; if (r > G.lim0 + 12 && r < G.lim1 && c.d > 9) vmax = Math.max(vmax, c.speed); R.step(DT); ks.push(...R.events.splice(0).map(e => e.k)); }
  assert.equal(c.pit.auto, false); assert(ks.includes('go4') && ks.includes('pitout'), ks.join()); assert.equal(c.tyre.k, 'M'); assert(vmax * 3.6 < 84, String(vmax * 3.6)); assert.equal(c.pen, 0);
});
test('old tyres hurt at every distance: one stop beats none, and the lives keep their order', () => {
  for (const at of [{ lap: 108, loss: 19.2 }, { lap: 74, loss: 20.7 }, { lap: 89, loss: 24.1 }]) for (const laps of [3, 5, 10, 20]) {
    const o = { left: laps, laps, mode: 1, at, wetAt: () => 0 }, best = Math.min(...['S', 'M', 'H'].map(k => plan({ ...o, tyre: makeTyre(k, laps, 1, .8, at) }).cost)), none = Math.min(...['S', 'M', 'H'].map(k => plan({ ...o, tyre: makeTyre(k, laps, 1, .8, at), pitCost: 1e5 }).cost));
    assert(none - best > 1 && none - best < 25, `${laps} laps: ${none - best}`); const l = ['S', 'M', 'H'].map(k => makeTyre(k, laps, 1, .8, at).life); assert(l[0] * 1.25 < laps && l[0] < l[1] && l[1] < l[2]); }
});
test('no tread left: the tyre bursts if the driver carries on, and the car still gets round', () => {
  const R = makeRace(T, { laps: 3, weather: 'dry', damage: 2, safety: 0, cars: [{ team: 0, skill: .88, tyre: 'M', box: 0 }] }), c = R.cars[0], ks = []; c.errs = false; let set = false;
  run(R, 420, ev => { ks.push(...ev.map(e => e.k)); c.pit.want = false; if (!set && c.dist > 900) { set = true; c.tyre.wear[2] = c.tyre.burst + .01; } }); assert.equal(ks.filter(k => k === 'burst').length, 1); assert(c.done, `only ${c.lapT.length} laps`);
});
test('worn tyres are felt: grip falls faster and faster as the tread goes', () => {
  const g = [1, .5, .25, 0].map(left => wearGrip(1.25 * (1 - left))); assert.equal(g[0], 1); assert(g[1] > .95 && g[1] < .98); assert(g[2] < .9); assert(g[3] < .75); assert(wearGrip(3) >= .5);
});
// F pressed far too late, flat out on the Las Vegas straight: once this left the car against the pit wall for good
test('a call made too late never strands the car: the stop comes a lap later and the wheel is given back', () => {
  const V = makeTrack('vegas'), G = V.pit;
  for (const [r0, v, d, wear] of [[G.r0 + 15, 76, 0, 'dry'], [G.r0 - 20, 76, -4, 'wet'], [G.r0 + 15, 61, 4, 'wet'], [G.r0 - 120, 88, 0, 'dry']]) {
    const R = makeRace(V, { laps: 4, weather: wear, wear: 0, tyre: wear === 'wet' ? 'W' : 'M', safety: 0, cars: [{ team: 0, skill: null, box: 3 }] }), c = R.cars[0], go = makeDriver(V, .9); for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT);
    P.placeCar(c, V, V.startS + r0, d, v); c.ps = c.s; c.dist = V.length + r0; c.assist = { tc: 2, abs: 2, steer: 1, auto: true, brk: 1 }; c.pit.want = true; let wall = 0, still = 0;
    for (let i = 0; i < 150 / DT && !c.stops; i++) { if (!(c.pit.on && c.pit.auto)) go(c, [], DT); R.step(DT); if (c.pit.on && c.d < 9.9 && V.zone[c.i] === 2) wall += DT; still = c.speed < 1 && !c.svc ? still + DT : 0; assert(still < 6, `stuck at ${V.rel(c.s).toFixed(0)}`); }
    assert.equal(c.stops, 1, `asked at ${r0}`); assert(wall < .1);
  }
});
test('a car spun in the pit entry is put straight and still makes its stop', () => {
  const R = makeRace(T, { laps: 4, weather: 'wet', wear: 0, tyre: 'W', safety: 0, cars: [{ team: 0, skill: null, box: 3 }] }), c = R.cars[0]; for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT);
  P.placeCar(c, T, T.startS + T.pit.a + 8, T.pit.lane + 1, 0); c.h += Math.PI / 2; c.ps = c.s; c.dist = T.length + T.pit.a + 8; c.pit.want = true; c.pit.on = c.pit.auto = true; c.pit.to = 'I'; for (let i = 0; i < 40 / DT && !c.stops; i++) R.step(DT); assert.equal(c.stops, 1);
});
test('a stop that is still owed is for another compound, and never at the end of the last lap', () => {
  const o = { laps: 5, mode: 1, wetAt: () => 0, mustStop: true, used: ['M'] }; for (const left of [4.16, 3.16, 2.16]) { const p = plan({ ...o, tyre: makeTyre('M', 5, 1), left }); assert.notEqual(p.to, 'M'); assert(p.stop != null && p.stop < Math.floor(left), `${left}: ${p.stop}`); }
  assert.equal(plan({ ...o, tyre: makeTyre('M', 5, 1), left: 1.16 }).stop, 0); assert.equal(plan({ ...o, tyre: makeTyre('M', 5, 1), left: .16 }).stop, null);
});
test('nobody is sent to the pits on the last lap, not even with a broken wing or a stop carried over', () => {
  const R = makeRace(T, { laps: 3, weather: 'dry', wear: 0, safety: 0, luck: 0, damage: 2, stewards: 0, cars: [0, 1, 2].map(i => ({ team: i, skill: .85, box: i })) }); let on = 0, asked = 0, hurt = 0;
  run(R, 500, ev => { for (const c of R.cars) { if (c.lapT.length < 2) { c.dmg.wing.fill(0); c.dmg.flat.fill(0); c.dmg.rear = 0; c.pit.want = false; } /* a knock in the first two laps would be a good reason to stop */ if (c.lapT.length === 1 && T.rel(c.s) > -500 && T.rel(c.s) < 0 && c.id === 1) { c.pit.want = false; asked = 1; } if (c.lapT.length === 2 && !c.done) { if (c.id < 2 && c.dmg.wing[0] < .9) { c.dmg.wing[0] = .95; hurt++; } if (c.pit.on || c.pit.want) on++; } } });
  assert(asked && hurt === 2); assert.equal(on, 0); assert(R.cars.every(c => c.done && c.stops === 0));
  const Q = makeRace(T, { laps: 2, weather: 'dry', wear: 0, safety: 0, luck: 0, cars: [{ team: 0, skill: .85, box: 0 }] }), c = Q.cars[0]; let was = 0; run(Q, 400, () => { if (c.lapT.length === 0 && T.rel(c.s) > -120 && T.rel(c.s) < 0 && c.dist > 1000) { c.pit.want = true; was = 1; } }); assert(was && c.done && c.stops === 0);
});
test('repairs: a new nose is quick, and a scratched one stays on when it is not worth the stop', () => {
  const stop = (wing, laps, dist) => { const R = makeRace(T, { laps, damage: 2, safety: 0, weather: 'dry', cars: [{ team: 0, skill: .85 }] }), c = R.cars[0]; R.phase = 'race'; R.t = 9; P.placeCar(c, T, T.length + T.pit.a - 500, 0, 50); c.ps = c.s; c.dist = dist * T.length + c.s - T.startS; c.lapT = Array(Math.floor(dist)).fill(90); c.dmg.wing = [...wing]; c.pit.want = true; c.pit.to = 'M'; for (let i = 0; i < 90 / DT && !c.stops; i++) R.step(DT); assert.equal(c.stops, 1); return c; };
  const a = stop([.6, .6], 9, 1); assert.deepEqual(a.dmg.wing, [0, 0]); assert(a.svc && a.svc.work >= 3 && a.svc.work <= 4, `${a.svc?.work}`); const b = stop([.1, .1], 3, 1); assert.deepEqual(b.dmg.wing, [.1, .1]); assert.equal(b.svc.work, 0);
});
