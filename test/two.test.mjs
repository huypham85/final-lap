import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { makeRace } from '../src/race.js';
const T = makeTrack(), DT = P.DT;
test('two cars of one team stop on the same lap: the second waits for the box, both get tyres', () => {
  for (const gap of [14, 45]) {
    const R = makeRace(T, { laps: 3, weather: 'dry', tyre: 'M', cars: [0, 0].map(team => ({ team, skill: null, box: 3 })) }), log = []; for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT); R.events.length = 0; let both = 0, hard = 0;
    R.cars.forEach((c, i) => { const s = T.startS + T.pit.r0 + 5 - i * gap; P.placeCar(c, T, s, T.lineAt(s), 25); c.ps = c.s; c.dist = T.length + T.pit.r0 + 5 - i * gap; c.pit.want = true; c.pit.next = 'H'; });
    for (let i = 0; i < 90 / DT && log.filter(e => e.k === 'pitout').length < 2; i++) { for (const c of R.cars) if (!c.pit.on) c.drive(c, c.rivals, DT); R.step(DT); if (R.cars.every(c => c.svc)) both++; for (const e of R.events.splice(0)) { log.push(e); if (e.k === 'hit' && e.p > .4) hard++; } }
    console.log({ gap, order: log.filter(e => e.k !== 'lap').map(e => e.k + (e.c?.id ?? '')).join(' '), hard }); assert.equal(both, 0); assert.equal(hard, 0);
    for (const c of R.cars) { assert.equal(c.stops, 1); assert.equal(c.tyre.k, 'H'); } assert(log.filter(e => e.k === 'pitout').every(e => e.stop));
  }
});
test('two people race on their own: separate grid slots, warnings and laps', () => {
  for (const free of [false, true]) { const R = makeRace(T, { laps: 2, free, weather: 'dry', cars: [0, 5].map(team => ({ team, skill: null, box: team })) }), [a, b] = R.cars; assert(Math.hypot(a.x - b.x, a.y - b.y) > 7); }
  const R = makeRace(T, { laps: 2, weather: 'dry', cars: [0, 5].map(team => ({ team, skill: null, box: team })) }), [a, b] = R.cars; for (let i = 0; i < 20 / DT && R.phase === 'grid'; i++) R.step(DT);
  a.ctl.throttle = 1; for (let i = 0; i < 3 / DT; i++) R.step(DT); assert(a.speed > 15 && b.speed < 1); assert.equal(R.order()[0], a);
});
test('two players: keyboard and gamepad drive apart, one player: the last one touched', async () => {
  const on = {}; globalThis.addEventListener = (n, f) => (on[n] ||= []).push(f); const { makeInput } = await import('../src/input.js');
  const btn = Array.from({ length: 17 }, () => ({ value: 0, pressed: false })), gp = { connected: true, mapping: 'standard', axes: [0, 0], buttons: btn }; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [gp] }, configurable: true });
  const I = makeInput({ bite: 2, sens: 3, rumble: 0, brakeKey: 'KeyS' }), key = (t, code) => on[t].forEach(f => f({ code, repeat: false, preventDefault() {} })), run = () => { for (let i = 0; i < 60; i++) I.poll(1 / 60, 20); };
  key('keydown', 'ArrowUp'); key('keydown', 'ArrowLeft'); btn[6] = { value: 1, pressed: true }; gp.axes[0] = 1; run();
  assert.equal(I.kb.throttle, 1); assert.equal(I.kb.steer, 1); assert.equal(I.kb.brake, 0); assert.equal(I.gp.throttle, 0); assert(I.gp.brake > .9 && I.gp.steer < -.9);
  assert.equal(I.throttle, 0); assert(I.brake > .9); key('keydown', 'KeyF'); btn[3] = { value: 1, pressed: true }; I.poll(1 / 60, 20); assert(I.kb.ev.has('pit') && !I.kb.ev.has('camera') && I.gp.ev.has('camera') && !I.gp.ev.has('pit')); assert(I.ev.has('pit') && I.ev.has('camera'));
});
