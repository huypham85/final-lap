// A slow-reacting "person" (180 ms late, looks at the road, not at physics) must be able to lap.
import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import * as P from '../src/physics.js'; import { curve, deadzone } from '../src/input.js';
const T = makeTrack(), prof = T.speedProfile(.72), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
for (const [name, digital, as] of [['stick, full assist', 0, 1], ['stick, medium assist', 0, .5], ['stick, no steering assist', 0, 0], ['keyboard, full assist', 1, 1]]) test('person can lap: ' + name, () => {
  const c = P.makeCar(); c.assist = { tc: 1, abs: 1, steer: as, auto: true }; P.placeCar(c, T, T.startS, 0); const q = []; let t = 0, dist = 0, ps = c.s, off = 0, ks = 0, laps = [], last = 0, beta = 0, hit = 0;
  for (let i = 0; t < 420 && laps.length < 2; i++, t += P.DT) {
    if (i % 4 === 0) { const v = Math.max(c.speed, 1), L = 9 + v * .5, g = T.at(c.s + L, T.lineAt(c.s + L) * .8), dx = g.x - c.x, dy = g.y - c.y, a = Math.atan2(-dx * Math.sin(c.h) + dy * Math.cos(c.h), dx * Math.cos(c.h) + dy * Math.sin(c.h)), k = 2 * Math.sin(a) / L; const e = prof[Math.floor((((c.s + v * .3) % T.length) / T.ds)) % T.n] - v; q.push([clamp(k * v * v / (P.maxLatAcc(v) * .8) * .75 + (k * v - c.r) * .1, -1, 1), e > 0 ? clamp(e * .3, .15, 1) : 0, e < -1 ? clamp(-e * .15, 0, 1) : 0]); if (q.length > 11) q.shift(); }
    const [s, th, br] = q[0]; if (digital) { const w = s > .18 ? 1 : s < -.18 ? -1 : 0, r = w === 0 || w * ks < 0 ? 7 : 4.2 - 2.2 * clamp(c.speed / 80, 0, 1); ks += clamp(w - ks, -r * P.DT, r * P.DT); }
    c.ctl.steer = digital ? ks : curve(deadzone(Math.sign(s) * Math.abs(s) ** (1 / 1.35) * .97), 3); c.ctl.throttle = digital ? (th > .3 ? 1 : 0) : th; c.ctl.brake = digital ? (br > .25 ? 1 : 0) : br; P.stepCar(c, T);
    let e = c.s - ps; if (e < -T.length / 2) e += T.length; if (e > T.length / 2) e -= T.length; ps = c.s; dist += e; if (Math.abs(c.d) > 8) off += P.DT; hit = Math.max(hit, c.hit); if (c.speed > 12) beta = Math.max(beta, Math.abs(Math.atan2(c.v, c.u)) * 57.3); if (dist > (laps.length + 1) * T.length) { laps.push(+(t - last).toFixed(1)); last = t; } }
  console.log(name, { laps, off: off.toFixed(1), beta: beta.toFixed(0), hit: hit.toFixed(2) }); if (as) { assert.equal(laps.length, 2); assert(off < 4); assert(beta < 25); }
});
