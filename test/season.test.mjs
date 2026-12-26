import test from 'node:test'; import assert from 'node:assert/strict';
import { CIRCUITS } from '../src/circuits.js'; import { BONUS, PARTS, POINTS, PRIZE, SHOW, START, bill, buy, calendar, carOf, newSeason, over, placeOf, price, rate, renew, settle, table, target, valid } from '../src/season.js';
import { archSpots } from '../src/render/arch.js'; import { boardPicks } from '../src/render/tex.js'; import { STOCK } from '../src/physics.js'; import { makeRace } from '../src/race.js'; import { makeTrack } from '../src/track.js';
const dice = (s = 1) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const make = (o = {}) => newSeason({ rounds: calendar(10), laps: 5, level: 1, quali: 1, weather: 'mix', time: 'real', players: [3], teams: 11, ...o }, dice(o.seed || 1));
const rows = (S, first = []) => [...first, ...S.cars.map((_, i) => i).filter(i => !first.includes(i))].map(i => ({ i, out: false, bill: {} }));
test('calendars: the lengths on offer, in the order of the calendar, Hanoi first', () => {
  for (const n of [6, 10, CIRCUITS.length]) { const c = calendar(n); assert.equal(c.length, n); assert.equal(new Set(c).size, n); assert.equal(c[0], 'hanoi'); }
  assert.deepEqual(calendar(0, ['monza', 'hanoi', 'spa']), ['hanoi', 'spa', 'monza']);
});
test('points as in Formula 1: 25 to 1 for the first ten, nothing for a retirement', () => {
  const S = make(), r = rows(S); r[2].out = true; r.push(r.splice(2, 1)[0]); settle(S, r, dice()); assert.deepEqual(r.map(q => S.cars[q.i].pts), [...POINTS, 0]); assert.equal(S.cars[2].res[0].pos, 0); assert.equal(S.at, 1);
  assert.equal(table(S)[0], S.cars[0]); assert.equal(placeOf(S, S.cars[0]), 1);
});
test('equal on points: more wins go first', () => { const S = make({ rounds: ['hanoi', 'spa', 'monza'] }); S.cars.forEach(c => { c.pts = 0; }); Object.assign(S.cars[4], { pts: 25, res: [{ pos: 1 }] }); Object.assign(S.cars[1], { pts: 25, res: [{ pos: 3 }, { pos: 5 }] }); assert.equal(table(S)[0], S.cars[4]); });
test('money: the round in the design, third place with the target met and a lost nose', () => {
  const S = make(), last = settle(S, rows(S, [5, 6, 0]).map(q => q.i ? q : { ...q, bill: { nose: 1 } }), dice()); assert.equal(last.pay[0].sum, 8.5); assert.equal(S.cars[0].money, START + 8.5); assert.equal(last.pay[0].hit, true); assert.equal(SHOW + PRIZE[2] + BONUS, 8.8);
});
test('prices: the leader pays 15% more, the last team 15% less, and nobody can spend what is not there', () => {
  const S = make(); assert.equal(rate(S, S.cars[0]), 1); settle(S, rows(S), dice()); const T = table(S); assert(Math.abs(rate(S, T[0]) - 1.15) < 1e-9 && Math.abs(rate(S, T.at(-1)) - .85) < 1e-9);
  const c = S.cars[0]; c.money = 20; assert.equal(price(S, c, 'engine'), 4.6); assert(buy(S, c, 'engine')); assert.equal(c.money, 15.4); assert(buy(S, c, 'engine')); assert(!buy(S, c, 'engine')); c.money = 99; assert(buy(S, c, 'engine')); assert.equal(price(S, c, 'engine'), null); assert(!buy(S, c, 'engine'));
});
test('nobody can buy everything, a champion gets more than a tail-ender, and that holds for short and long seasons', () => {
  const all = PARTS.reduce((a, p) => a + p.cost.reduce((x, y) => x + y), 0); for (const n of [6, 10, CIRCUITS.length]) { const S = make({ rounds: calendar(n) }); let win = 0, tail = 0; const lose = S.cars.length - 1; while (S.at < n - 1) { const { pay } = settle(S, rows(S, [0]), dice()); win += pay[0].sum; tail += pay[lose].sum; } console.log(n, 'rounds: winner', win.toFixed(0), 'last', tail.toFixed(0), 'of', all); assert(win < all && win > all * .45, `${win}`); assert(tail > all * .15 && tail < win * .6, `${tail}`); }
});
test('rivals spend what they earn, and not all on the same parts', () => { const S = make(); while (S.at < 9) settle(S, rows(S), dice(S.at)); const foes = S.cars.filter(c => !c.who); assert(foes.every(c => Object.keys(c.up).length)); assert(foes.every(c => c.money < 16)); assert(new Set(foes.map(c => JSON.stringify(c.up))).size > 5); assert.deepEqual(S.cars[0].up, {}); });
test('the season ends after the last round and can be read back from storage', () => { let S = make({ rounds: ['hanoi', 'spa'], players: [2, 2] }); assert.equal(S.cars.length, 12); assert(valid(S, 11)); settle(S, rows(S), dice()); S = JSON.parse(JSON.stringify(S)); assert(valid(S, 11)); assert(!over(S)); settle(S, rows(S), dice()); assert(over(S)); assert.equal(settle(S, rows(S)), null); for (const bad of [null, {}, { ...S, rounds: ['nowhere'] }, { ...S, cars: [] }, { ...S, sky: [] }]) assert(!valid(bad, 11)); });
test('the target follows your place', () => { const S = make(); assert.equal(target(S, S.cars[0]), 6); settle(S, rows(S), dice()); assert.equal(target(S, S.cars[0]), 2); assert.equal(target(S, S.cars[5]), 7); assert.equal(target(S, S.cars[10]), 9); });
test('repairs: parts changed in the race and parts broken at the flag; a wreck has one price', () => {
  const d = { wing: [.4, 0], rear: 0, floor: .5, sus: [0, .5, 0, .6], flat: [0, 0, 0, 0] }; assert.deepEqual(bill({ out: false, fixes: ['nose', 'rear'], dmg: d }), { nose: 2, rear: 1, floor: 1, sus: 2 }); assert.deepEqual(bill({ out: true, fixes: ['nose'], dmg: d }), { out: 1 }); assert.deepEqual(bill({ out: false, fixes: [], dmg: null }), {});
});
test('upgrades reach the car, and a car without any drives as before', () => {
  const S = make(), c = S.cars[0]; assert.deepEqual(carOf(c), STOCK); c.up = { engine: 3, sus: 1 }; const up = carOf(c); assert(up.power > 1.04 && up.wear < 1 && up.down === 1); const R = makeRace(makeTrack(), { laps: 3, cars: [{ team: 0, skill: .8, up }, { team: 1, skill: .8 }] }); assert.equal(R.cars[0].up.power, up.power); assert.deepEqual(R.cars[1].up, STOCK);
});
test('Doz: over half of the boards, and one to three bridges at every circuit, clear of the pits and the start', () => {
  const p = boardPicks(4000, dice(5)), share = p.filter(k => k >= 8).length / p.length; assert(share > .5 && share < .7, `${share}`);
  for (const { id } of CIRCUITS) { const T = makeTrack(id), S = archSpots(T); assert(S.length >= 1 && S.length <= 3, id); for (const s of S) { const i = Math.floor(s / T.ds) % T.n, q = Math.abs(s - T.startS); assert(!T.zone[i] && Math.min(q, T.length - q) > 200, id); if (T.tunnel) { const [a, b] = T.tunnel; assert(((s - a) % T.length + T.length) % T.length > b - a, id); } } }
});
test('the weather differs from round to round, and qualifying does not give the race away', () => {
  const kinds = ['dry', 'light', 'heavy', 'change'], count = (S, k) => kinds.map(w => S.sky.filter(q => q[k] === w).length); let same = 0, all = 0, orders = new Set();
  for (let seed = 1; seed <= 60; seed++) { const S = make({ seed, rounds: calendar(6) }); for (const k of ['weather', 'quali']) assert.deepEqual(count(S, k), [3, 1, 1, 1]); orders.add(S.sky.map(q => q.weather).join()); for (const q of S.sky) { all++; same += q.weather === q.quali; } }
  assert(orders.size > 35); assert(same / all > .2 && same / all < .5, String(same / all));
  assert(make({ weather: 'light' }).sky.every(q => q.weather === 'light' && q.quali === 'light')); assert.deepEqual(count(make({ rounds: calendar(CIRCUITS.length) }), 'weather').map(Math.sign), [1, 1, 1, 1]);
});
test('a season saved when every race changed gets new weather for the rounds still to come', () => {
  const S = make({ rounds: calendar(10), weather: 'change' }); S.sky.forEach(q => { delete q.quali; }); settle(S, rows(S), dice()); const form = JSON.stringify(S.sky.map(q => q.form)); assert(renew(S, dice(4))); assert(valid(S, 11)); assert.equal(S.sky[0].weather, 'change'); assert(S.sky.slice(1).filter(q => q.weather === 'change').length <= 2); assert(S.sky.every(q => q.quali)); assert.equal(JSON.stringify(S.sky.map(q => q.form)), form); assert(!renew(S));
});
test('grid places lost in one round count at the next one only, and are saved', () => { let S = make(); const r = rows(S); r[1].drop = 3; r[2].drop = 40; settle(S, r, dice()); S = JSON.parse(JSON.stringify(S)); assert(valid(S, 11)); assert.equal(S.cars[1].drop, 3); assert.equal(S.cars[2].drop, 10); settle(S, rows(S), dice()); assert(S.cars.every(c => !c.drop)); });
