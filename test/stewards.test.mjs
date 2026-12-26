import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { makeRace } from '../src/race.js'; import { dropBack } from '../src/stewards.js'; import * as P from '../src/physics.js'; const { DT } = P, T = makeTrack();
// a straight with no bend for 250 m
let FAR = 0; for (let s = 300; s < T.length - 900; s += 10) { let k = 0; for (let j = -80; j < 250; j += 5) k = Math.max(k, Math.abs(T.K[Math.floor((s + j) / T.ds) % T.n])); if (k < .002 && !T.zone[Math.floor(s / T.ds)]) { FAR = s; break; } }
// two cars driven on rails until they touch, then left alone: paths give [metres past FAR, place across the road] at time t
function crash(pa, pb, { o = {}, after = () => {}, sec = 16, lap = 1.5 } = {}) {
  const R = makeRace(T, { laps: 9, damage: 2, safety: 0, wear: 0, weather: 'dry', cars: [{ team: 0, skill: null }, { team: 1, skill: null }], ...o }), [a, b] = R.cars, ev = []; R.phase = 'race'; R.t = 20; let hit = 0, t = 0;
  for (const c of R.cars) c.dist = lap * T.length; const put = (c, f) => { const [s, d] = f(t), [s2, d2] = f(t + .01), v = (s2 - s) / .01; P.placeCar(c, T, FAR + s, d, v); const nx = -T.TY[c.i], ny = T.TX[c.i], w = (d2 - d) / .01; c.vx += nx * w; c.vy += ny * w; c.ps = c.s; };
  for (; t < sec; t += DT) { if (!hit) { put(a, pa); put(b, pb); } else after(a, b, t - hit, R); R.step(DT); for (const e of R.events.splice(0)) { ev.push(e); if (e.k === 'hit' && e.o && !hit) hit = t; } if (!hit) { a.dist = lap * T.length + pa(t)[0]; b.dist = lap * T.length + pb(t)[0]; } }
  return { R, a, b, hit, fia: ev.filter(e => e.k === 'fia'), q: R.stewards?.cases[0] };
}
const stop = (a, b) => { for (const c of [a, b]) { c.ctl.brake = 1; c.ctl.throttle = 0; } };
test('running into the car ahead is the fault of the one behind', () => { const { a, b, q, fia } = crash(t => [t * 45, 0], t => [26 + t * 30, 0], { after: stop }); assert.equal(q.by, a); assert.equal(q.of, b); assert.equal(q.verdict, 'pen'); assert.match(q.why, /collision/); assert(q.pen >= 5); assert.equal(a.pen, q.pen); assert.equal(b.pen, 0); assert.deepEqual(fia.map(e => e.stage), ['noted', 'done']); });
test('swerving into a car alongside is the fault of the one who moved', () => { const { b, q } = crash(t => [t * 50, 2.4], t => [.5 + t * 50, t < 1 ? -2 : -2 + (t - 1) * 5], { after: stop }); assert.equal(q.by, b); });
test('cutting across the nose of a faster car is the fault of the one in front', () => { const { b, q } = crash(t => [t * 56, 2.5], t => [17 + t * 46, t < .9 ? -1.5 : Math.min(2.5, -1.5 + (t - .9) * 7)], { after: stop }); assert.equal(q.by, b); assert.match(q.why, /Moving across/); });
// a place where the racing line crosses the road from one side to the other
const cross = (() => { for (let s = 300; s < T.length - 900; s += 10) if (Math.abs(T.lineAt(s + 60) - T.lineAt(s)) > 7 && !T.zone[Math.floor(s / T.ds)]) return s; })();
test('a rival who follows the racing line into a car that keeps its lane is to blame, level or half alongside', () => {
  const l0 = T.lineAt(cross), q0 = Math.sign(T.lineAt(cross + 60) - l0), old = FAR; FAR = cross; try { for (const back of [.4, 3.7]) { const { a, b, q } = crash(t => [t * 36 - back, l0 + q0 * 5], t => [t * 36, T.lineAt(cross + t * 36)], { after: stop }); assert(q, `no case at ${back}`); assert.equal(q.by, b); assert.equal(a.pen, 0); assert(b.pen > 0 || b.warned > 0); } } finally { FAR = old; }
});
test('two cars that drift together evenly: racing incident', () => { const { a, b, q } = crash(t => [t * 50, 4 - t * 4], t => [.3 + t * 50, -4 + t * 4], { after: stop }); assert.equal(a.pen + b.pen, 0); if (q) assert.equal(q.note, 'Racing incident'); });
test('a light touch is nobody\'s business', () => { const { fia } = crash(t => [t * 41.6, 0], t => [16 + t * 40, 0], { sec: 26 }); assert.equal(fia.length, 0); });
test('taking a place by contact costs 5 s, and handing it back settles it', () => {
  for (const back of [false, true]) { const { a, b, q, fia } = crash(t => [t * 45, .3], t => [22 + t * 38, 0], { o: { damage: 0 }, after: (a, b, t) => { const s = FAR + 250 + t * 30, lead = t < 5 || !back ? 9 : -9; for (const [c, k, d] of [[a, lead, 3], [b, 0, -3]]) { c.dist = 1.5 * T.length + 250 + t * 30 + k; P.placeCar(c, T, s + k, d, 30); c.ps = c.s; } } });
    assert.equal(q.by, a); assert.equal(fia[0].q.sev, 2); assert.equal(a.pen, back ? 0 : 5); assert.equal(q.verdict, back ? 'none' : 'pen'); assert.equal(b.pen, 0); }
});
test('a case still open at the flag is settled before the result', () => { const o = { laps: 2 }, { R, a, q } = crash(t => [t * 45, 0], t => [26 + t * 30, 0], { o, lap: 1.5, sec: 7, after: (a, b, t, R) => { if (t > 1 && !a.done) a.dist = 2 * T.length + 1; } }); assert(a.done && q); assert(Math.abs(a.total - (a.lapT.reduce((x, y) => x + y, 0) + a.pen)) < 25); assert.equal(R.stewards.open.length, 0); assert(a.pen > 0); });
test('in qualifying it costs grid places, in free practice and when switched off nothing', () => {
  const { a } = crash(t => [t * 45, 0], t => [26 + t * 30, 0], { o: { laps: 99, free: true, quali: { name: 'Q', len: 900, cut: 0 } }, after: stop }); assert(a.drop >= 3); assert.equal(a.pen, 0);
  for (const o of [{ free: true }, { stewards: 0 }]) { const { R, fia } = crash(t => [t * 45, 0], t => [26 + t * 30, 0], { o, after: stop }); assert.equal(fia.length, 0); assert.equal(R.stewards, null); }
  const g = ['a', 'b', 'c', 'd', 'e', 'f']; assert.equal(dropBack(g, new Map([['a', 3]])).join(''), 'bcdaef'); assert.equal(dropBack(g, new Map([['e', 3]])).join(''), 'abcdfe'); assert.equal(dropBack(g, new Map()).join(''), 'abcdef');
});
test('a rival nose first in a wall backs out by itself', () => { for (const side of [-1, 1]) { const R = makeRace(T, { laps: 9, damage: 0, weather: 'dry', cars: [{ team: 0, skill: .8 }] }), c = R.cars[0]; R.phase = 'race'; R.t = 9; P.placeCar(c, T, FAR, side * (T.edge(FAR, side) - 2.4), 0); c.h += side * 1.57; c.ps = c.s; let moved = 0, top = 0; R.reset = () => { moved++; }; for (let i = 0; i < 16 / DT; i++) { R.step(DT); top = Math.max(top, c.speed); } assert.equal(moved, 0); assert(!c.out && top > 40, `${top}`); } });
// the car behind hits hard, and the one ahead is out of the race with a broken suspension
const wreck = (o, lap = 1.5, both = false) => crash(t => [t * 45, 0], t => [26 + t * 30, 0], { o, lap, after: (a, b, t, R) => { stop(a, b); if (!b.out) R.retire(b, 'Suspension'); if (both && !a.out) R.retire(a, 'Suspension'); } });
test('ending another car\'s race: time and grid places at the next round, more time when there is none', () => {
  { const { a, b, q } = wreck({ next: true }); assert(q.wreck); assert.equal(q.verdict, 'pen'); assert(q.pen >= 10 && a.pen === q.pen); assert(q.next >= 3 && a.gridNext === q.next); assert.equal(b.gridNext, 0); assert.equal(a.fines.length, 1); assert.match(a.fines[0].why, /collision/); }
  { const { a, q } = wreck({}); assert(q.pen >= 20); assert.equal(a.gridNext, 0); }
  { const { a } = crash(t => [t * 45, 0], t => [26 + t * 30, 0], { o: { next: true, damage: 0 }, after: stop }); assert.equal(a.gridNext, 0); }
});
test('the first lap is no excuse for it', () => { const { q } = wreck({ next: true }, .1); assert(q.pen >= 10 && q.next >= 3, JSON.stringify([q.pen, q.next])); });
test('a driver who is out too starts the next round further back', () => { const { a, q } = wreck({ next: true }, 1.5, true); assert.equal(q.verdict, 'pen'); assert.equal(a.pen, 0); assert(a.gridNext >= 3); const n = wreck({}, 1.5, true); assert.equal(n.q.verdict, 'none'); });
