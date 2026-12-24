import test from 'node:test'; import assert from 'node:assert/strict';
import { makeTrack } from '../src/track.js'; import { footprints, outside } from '../src/render/hanoi.js';
test('no building stands on the circuit or its walls', () => {
  const T = makeTrack();
  for (const f of footprints) for (let i = 0; i < T.n; i++) { const g = outside(f, T.X[i], T.Y[i]) - Math.max(T.wall[0][i], T.wall[1][i]); assert(g > 4, `building at ${f[0]}, ${f[1]} is ${g.toFixed(1)} m from the wall`); }
});
