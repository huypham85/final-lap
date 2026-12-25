import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { footprints, outside } from '../src/render/hanoi.js';
import { CIRCUITS } from '../src/circuits.js';
test('no building stands on the circuit or its walls', () => {
  const T = makeTrack();
  for (const f of footprints) for (let i = 0; i < T.n; i++) { const g = outside(f, T.X[i], T.Y[i]) - Math.max(T.wall[0][i], T.wall[1][i]); assert(g > 4, `building at ${f[0]}, ${f[1]} is ${g.toFixed(1)} m from the wall`); }
});
for (const { id } of CIRCUITS) test(`${id}: no wall of the circuit stands in the pit lane`, () => {
  const T = makeTrack(id), G = T.pit, k = G.side > 0 ? 0 : 1; for (let i = 0; i < T.n; i++) { const r = T.rel(i * T.ds); if (!T.zone[i]) continue; if (T.zone[i] === 2) assert(T.wall[k][i] < 9.7, `wall ${T.wall[k][i]} at ${r}`); assert(T.out[i] - G.path(r) > 3, `lane ${T.out[i] - G.path(r)} at ${r}`); }
  for (let b = 0; b < 11; b++) for (let r = -9; r <= 9; r++) assert(T.outAt(T.startS + G.boxAt(b) + r) > G.box + 2.5, `no room at box ${b}`);
});
