import test from 'node:test'; import assert from 'node:assert/strict'; import { makeVisits } from '../src/visits.js';
const site = (o = {}, box = {}) => { const tags = []; return { tags, box, location: { protocol: 'https:' }, navigator: {}, document: { createElement: () => ({ dataset: {} }), head: { append: s => tags.push(s) } }, localStorage: { getItem: k => box[k] ?? null, setItem: (k, v) => { box[k] = v; } }, ...o }; };
const paths = w => w.vaq.map(a => a[1].path), drive = (V, sec) => { for (let i = 0; i < sec * 20; i++) V.play(.05); };
test('time played adds up over visits, under one code for each browser', () => {
  const w = site(); drive(makeVisits(w), 200); assert.deepEqual(paths(w), ['/']); assert.equal(w.tags.length, 2);
  const w2 = site({}, w.box); drive(makeVisits(w2), 420); const [, a, b] = paths(w2); assert.match(a, /^\/play\/[a-z2-9]{6}\/5$/); assert.equal(b, a.replace(/5$/, '10')); assert.equal(w2.vaq[1][1].route, a.slice(0, -2));
  const w3 = site(); drive(makeVisits(w3), 301); assert.notEqual(paths(w3)[1], a);
});
test('nothing is sent from a copy on disk, and no code is made for people who ask not to be tracked', () => {
  const d = site({ location: { protocol: 'file:' } }); drive(makeVisits(d), 301); assert.equal(d.tags.length, 0); assert.equal(d.vaq, undefined);
  const n = site({ navigator: { globalPrivacyControl: true } }); drive(makeVisits(n), 700); assert.deepEqual(paths(n), ['/']); assert.deepEqual(n.box, {});
  const b = site({ localStorage: { getItem() { throw Error(); }, setItem() { throw Error(); } } }); drive(makeVisits(b), 301); assert.equal(paths(b).length, 2);
});
