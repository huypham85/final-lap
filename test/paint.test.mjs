// The paint shop: what is saved is always safe to draw, and every part of the car can be told apart
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { FINISHES, PALETTE, PARTS, PATTERNS, cleanPaint, fromHsv, inkOn, isPlain, lum, plainPaint, randomPaint, toHsv } from '../src/paint.js'; import { unpack } from '../src/render/bin.js'; import { PAINT_GLSL, markParts } from '../src/render/paint.js';
test('damaged or missing settings give a car in team colours', () => {
  for (const bad of [undefined, null, 0, 'red', [], {}, { parts: 3 }, { parts: { nose: null, pods: { p: -1, c: 'x' }, cover: { p: 999, c: ['red', '#12', 7] } }, fin: 99, rim: 'url(x)' }]) assert(isPlain(bad), JSON.stringify(bad));
  const o = plainPaint(); o.parts.nose = { p: 3, c: ['#112233', '', '#ffffff'] }; o.wall = '#f4f4f2'; assert.deepEqual(cleanPaint(JSON.parse(JSON.stringify(o))), o); assert(!isPlain(o));
});
test('colours survive the mixer, and lettering can be read on every one of them', () => {
  for (const [, h] of PALETTE) { const back = fromHsv(...toHsv(h)), d = [1, 3, 5].map(i => Math.abs(parseInt(h.slice(i, i + 2), 16) - parseInt(back.slice(i, i + 2), 16))); assert(Math.max(...d) <= 4, `${h} ${back}`); assert(Math.abs(lum(h) - lum(inkOn(h))) > .35, h); }
  assert.equal(fromHsv(0, 100, 100), '#ff0000'); assert.equal(fromHsv(240, 100, 100), '#0000ff'); assert.deepEqual(toHsv('#00ff00'), [120, 100, 100]);
});
test('a surprise is always a complete, valid design', () => {
  const seen = new Set(); for (let i = 0; i < 300; i++) { const o = randomPaint(); assert.deepEqual(cleanPaint(o), o); assert(o.fin < FINISHES.length); assert(['nose', 'fwing', 'pods', 'cover', 'rwing', 'mirrors'].every(k => o.parts[k].p > 0 && o.parts[k].c.every(Boolean))); seen.add(o.parts.pods.p); } assert(seen.size > 12);
});
test('the shader knows every pattern on the list', () => { for (let k = 2; k < PATTERNS.length; k++) assert(PAINT_GLSL.includes(`k==${k})`), PATTERNS[k].name); });
test('every part of the car is found on the model, near and far, the same on both sides', () => {
  const P = unpack(readFileSync(new URL('../src/car/car.bin', import.meta.url))).geo; markParts(P); const no = id => PARTS.findIndex(p => p.id === id) + 1;
  for (const [mesh, ids] of [['paint', ['fwing', 'rwing', 'mirrors']], ['dark', ['halo']], ['carbon', ['floor', 'arms']]]) for (const far of ['', '_far']) { const g = P[mesh + far], z = g.attributes.zn.array, p = g.attributes.position;
    for (const id of ids) { let l = 0, r = 0; z.forEach((v, i) => { if (v === no(id)) p.getZ(i) < 0 ? l++ : r++; }); assert(l > 20 && r > 20, `${mesh}${far} ${id} ${l} ${r}`); assert(Math.abs(l - r) < .25 * (l + r), `${mesh}${far} ${id} ${l} ${r}`); }
    if (mesh === 'paint') assert(z.every(v => v > 0)); if (mesh === 'paint') assert(z.some(v => v === 20)); }
});
