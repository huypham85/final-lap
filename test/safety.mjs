import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { CIRCUITS } from '../src/circuits.js'; import { makeRace } from '../src/race.js'; import * as P from '../src/physics.js'; const { DT } = P;
// the same dice every time
let seed = 7; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const go = (id, laps, when, o = {}) => { seed = 21;
  const T = makeTrack(id), R = makeRace(T, { laps, weather: o.weather || 'light', damage: 2, wear: 0, ...o, cars: Array.from({ length: 8 }, (_, i) => ({ team: i, skill: .84 - i * .008, box: i })) }), ev = [], seen = { max: 0, passes: 0 }; let done = 0, ord = null;
  for (let i = 0; i < 900 / DT && !R.cars.every(c => c.done || c.out && c.gone); i++) {
    R.step(DT); if (!done && R.t > when) { done = 1; R.retire(R.cars[2], 'test'); } for (const e of R.events.splice(0)) ev.push({ ...e, t: R.t }); const N = R.neutral;
    if (N?.car && N.t > 60 && i % 60 === 0) { const run = R.cars.filter(c => !c.out && !c.pit.on); const g = run.map(c => ({ id: c.id, g: (N.car.s - c.s + T.length) % T.length })).sort((a, b) => a.g - b.g); seen.queue = Math.max(seen.queue || 0, g.filter(x => x.g < 400).length); const k = g.map(x => x.id); if (ord && ord.filter(i => k.includes(i)).join() !== k.filter(i => ord.includes(i)).join()) seen.passes++; ord = k; }
  }
  return { T, R, ev, seen, k: ev.filter(e => /^(sc|vsc|green|clear|out)/.test(e.k)).map(e => e.k + '@' + e.t.toFixed(0)).join(' ') };
};
// safety-1 to safety-4 each take a quarter of the calendar
export const each = (part, of) => { for (const { id } of CIRCUITS.filter((_, i) => i % of === part)) test(`${id}: the safety car gathers the field, goes in, and the race restarts`, () => {
  const { R, ev, seen, k } = go(id, 6, 100); for (const n of ['sc', 'scout', 'clear', 'sclast', 'scin', 'green']) assert(ev.some(e => e.k === n), `${n} missing: ${k}`);
  const out = ev.find(e => e.k === 'scout').t, back = ev.find(e => e.k === 'green').t; assert(back - out < 260, `out for ${back - out} s`); assert.equal(seen.passes, 0); assert(seen.queue >= 4, `${seen.queue} cars in the queue`); assert.equal(R.neutral, null); const from = ev.find(e => e.k === 'sc').t; assert.deepEqual(ev.filter(e => e.k === 'out' && e.t > from && e.t < back).map(e => e.why), []); // nobody breaks down while it is out
  assert(R.cars.every(c => c.done || c.out)); assert(R.cars.filter(c => c.done).length >= 6, 'too many cars broke down after the restart'); assert(R.cars.every(c => !c.hold));
}); };
