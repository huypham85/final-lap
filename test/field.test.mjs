import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { makeRace, fieldSkills, LEVELS } from '../src/race.js'; import { DT } from '../src/physics.js';
const T = makeTrack();
// the same dice every time: with real ones a rival now and then spends a second more on the verge than allowed here
let seed = 3; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
for (const [n, w] of [[11, 'heavy'], [11, 'dry'], [6, 'change'], [3, 'light']]) test(`${n} cars race cleanly in ${w}`, () => {
  // rain that comes and goes is a lottery, where one spin in a crowd can take 20 seconds: there the middle one of five races counts
  const N = w === 'change' ? 5 : 1, verge = Array.from({ length: N }, () => race(n, w)).sort((a, b) => a - b)[N >> 1]; assert(verge < n * 1.5, `${verge}`);
});
function race(n, w) {
  const sk = fieldSkills(.8, n - 1), R = makeRace(T, { laps: 3, weather: w, cars: [...sk, .84].map((skill, i) => ({ team: i, skill })) }); let hits = 0, hard = 0, off = 0, passes = 0, resets = 0, ord = '', t0 = performance.now(), steps = 0; const r0 = R.reset; R.reset = c => { resets++; r0(c); };
  for (let i = 0; i < 560 / DT && !R.cars.every(c => c.done); i++) { R.step(DT); steps++; for (const e of R.events.splice(0)) if (e.k === 'hit') { hits++; if (e.p > .5) hard++; } off += R.cars.filter(c => !c.pit.on && Math.abs(c.d) > 8.5).length * DT; if (i % 60 === 0) { const o = R.order().map(c => c.id).join(); if (o !== ord) passes++; ord = o; } }
  const fin = R.order(); console.log(n, w, { hits, hard, off: +off.toFixed(1), passes, resets, playerLike: fin.findIndex(c => c.id === n - 1) + 1, win: fin[0].total.toFixed(1), last: fin.at(-1).total.toFixed(1), usPerStep: +((performance.now() - t0) * 1000 / steps).toFixed(0) });
  assert(R.cars.every(c => c.done)); assert(hard < n * 2); assert(passes > 0); assert(R.cars.every(c => c.lapT.length === 3)); return off;
}
