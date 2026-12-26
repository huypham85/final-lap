// A season: the calendar, points, money and upgrades. Plain data in, plain data out; nothing here knows about the screen.
import { CIRCUITS } from './circuits.js'; import { STOCK } from './physics.js';
export const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
// money is in millions, for a season of ten rounds; shorter seasons pay more a round and longer ones less, so every season buys about as much
export const START = 4, SHOW = 3, PRIZE = [6, 5, 4.3, 3.7, 3.2, 2.7, 2.3, 1.9, 1.5, 1.2, 1, 1], BONUS = 1.5, BILL = { nose: .3, rear: .5, floor: .4, sus: .3, out: 1.5 };
export const PARTS = [
  { id: 'engine', name: 'Engine', does: 'More pull out of every corner', cost: [4, 7, 11], fit: n => ({ power: 1 + .017 * n }) },
  { id: 'aero', name: 'Wings and floor', does: 'More speed through the corners', cost: [4, 7, 11], fit: n => ({ down: 1 + .018 * n }) },
  { id: 'drag', name: 'Low drag', does: 'More speed on the straights', cost: [4, 7, 11], fit: n => ({ drag: 1 - .03 * n }) },
  { id: 'brakes', name: 'Brakes', does: 'Brake later', cost: [4, 7, 11], fit: n => ({ brake: 1 + .025 * n }) },
  { id: 'sus', name: 'Suspension', does: 'Tyres last longer', cost: [4, 7, 11], fit: n => ({ wear: 1 - .06 * n }) },
  { id: 'battery', name: 'Battery', does: 'Longer boost, faster charging', cost: [4, 7, 11], fit: n => ({ drain: 1 - .1 * n, charge: 1 + .1 * n }) },
  { id: 'crew', name: 'Pit crew', does: 'Faster stops and repairs', cost: [2, 3, 5], fit: n => ({ box: n, fix: 1 - .15 * n }) },
];
export const LENGTHS = [['Short, 6 rounds', 6], ['Medium, 10 rounds', 10], [`Full, ${CIRCUITS.length} rounds`, CIRCUITS.length], ['Your own', 0]];
// a shorter season keeps the order of the calendar and a bit of everything in it
const SHORT = { 6: ['hanoi', 'suzuka', 'monaco', 'silverstone', 'monza', 'yas'], 10: ['hanoi', 'melbourne', 'suzuka', 'monaco', 'montreal', 'silverstone', 'spa', 'monza', 'singapore', 'yas'] };
export const calendar = (n, own = []) => { const pick = n === CIRCUITS.length ? null : n ? SHORT[n] : own; return CIRCUITS.map(c => c.id).filter(id => !pick || pick.includes(id)); };
// where the real races are run under lights
const LIT = ['hanoi', 'bahrain', 'jeddah', 'singapore', 'vegas', 'lusail', 'yas'];
const r1 = x => Math.round(x * 10) / 10;
// Weather. Of every six sessions three are dry, one is wet all through, one has light rain and one changes on the way,
// in any order. Qualifying has its own draw, so it does not tell you what the race will be like
const BAG = ['dry', 'dry', 'dry', 'light', 'heavy', 'change'];
function skies(n, dice) { const out = []; while (out.length < n) { const b = [...BAG]; while (b.length) out.push(...b.splice(Math.floor(dice() * b.length), 1)); } return out; }
export function forecast(S, from, dice = Math.random) { const mix = S.weather === 'mix', n = S.rounds.length - from, race = skies(n, dice), quali = skies(n, dice); for (let i = 0; i < n; i++) Object.assign(S.sky[from + i], { weather: mix ? race[i] : S.weather, quali: mix ? quali[i] : S.weather }); }
// a season begun when "Changeable" meant that every single race changed, or before qualifying had its own weather
export function renew(S, dice) { if (S.weather !== 'change' && S.sky.every(k => k.quali)) return false; if (S.weather === 'change') S.weather = 'mix'; forecast(S, S.at, dice); for (const k of S.sky) k.quali ||= k.weather; return true; }
export const scale = S => 10 / Math.max(4, S.rounds.length);

// o: { rounds, laps, level, quali, weather, time, players: [team index of each], teams: how many there are }
export function newSeason(o, dice = Math.random) {
  const mine = o.players, ids = [...Array(o.teams).keys()].filter(i => !mine.includes(i));
  // each rival likes some parts better than others, so their cars grow apart
  const car = (team, who) => ({ team, who, pts: 0, money: START, up: {}, res: [], taste: who ? null : Object.fromEntries(PARTS.map(p => [p.id, r1(.4 + dice() * 1.6)])) });
  const S = { v: 1, rounds: [...o.rounds], at: 0, laps: o.laps, level: o.level, quali: o.quali, weather: o.weather, time: o.time, cars: [...mine.map((t, k) => car(t, k + 1)), ...ids.map(t => car(t, 0))], sky: [], last: null };
  // the forecast and everybody's form are fixed with the calendar: racing a round again does not change them
  for (const id of S.rounds) { S.sky.push({ time: o.time !== 'real' ? o.time : LIT.includes(id) ? 'night' : 'day', form: S.cars.map(c => c.who ? 0 : Math.round((dice() - .5) * 700) / 10000) }); }
  forecast(S, 0, dice); shop(S, dice); return S;
}
export const over = S => S.at >= S.rounds.length;
// most points first; equal on points, the better results decide, as in the real one
export function table(S) {
  const count = c => { const n = Array(24).fill(0); for (const r of c.res) if (r.pos) n[r.pos - 1]++; return n; };
  return [...S.cars].sort((a, b) => { if (a.pts !== b.pts) return b.pts - a.pts; const p = count(a), q = count(b); for (let i = 0; i < 24; i++) if (p[i] !== q[i]) return q[i] - p[i]; return S.cars.indexOf(a) - S.cars.indexOf(b); });
}
export const placeOf = (S, c) => table(S).indexOf(c) + 1;
// the leader pays 15% more and the last team 15% less; nobody has a place before the first race
export const rate = (S, c) => { const n = S.cars.length; return S.at && n > 1 ? 1.15 - .3 * (placeOf(S, c) - 1) / (n - 1) : 1; };
export function price(S, c, id) { const p = PARTS.find(q => q.id === id), n = c.up[id] || 0; return n >= p.cost.length ? null : r1(p.cost[n] * rate(S, c)); }
export function buy(S, c, id) { const p = price(S, c, id); if (p == null || p > c.money + 1e-6) return false; c.money = r1(c.money - p); c.up[id] = (c.up[id] || 0) + 1; return true; }
// what the car of this team drives with
export const carOf = c => Object.assign({ ...STOCK }, ...PARTS.map(p => c.up[p.id] ? p.fit(c.up[p.id]) : {}));
// the sponsor asks for a little less than the place you hold
export const target = (S, c) => S.at ? Math.max(2, Math.min(9, placeOf(S, c) + 1)) : 6;
// rivals save for the part they like best for its price, and buy it as soon as they can
export function shop(S, dice = Math.random) {
  if (over(S)) return; for (const c of S.cars) if (c.taste) for (let k = 0; k < 6; k++) { const open = PARTS.filter(p => price(S, c, p.id) != null); if (!open.length) break; const want = open.map(p => [c.taste[p.id] / Math.sqrt(price(S, c, p.id)) * (.85 + .3 * dice()), p.id]).sort((a, b) => b[0] - a[0])[0][1]; if (!buy(S, c, want)) break; }
}
// what a car needs done after the race: { nose, rear, floor, sus, out }, each a number of parts
export function bill(car) { const b = {}, d = car.dmg, add = (k, n = 1) => { if (n) b[k] = (b[k] || 0) + n; }; if (car.out) return { out: 1 }; for (const f of car.fixes || []) add(f); if (d) { if (d.wing[0] + d.wing[1] > .12) add('nose'); if (d.rear > .3) add('rear'); if (d.floor > .3) add('floor'); add('sus', d.sus.filter(s => s > .3).length); } return b; }
// a round is over. rows, best first: { i: index in S.cars, out, bill, drop: places to lose on the next grid }. Pays everybody and returns what each earned
export function settle(S, rows, dice = Math.random) {
  if (over(S)) return null; const k = scale(S), aims = S.cars.map(c => target(S, c)), was = S.cars.map(c => S.at ? placeOf(S, c) : 0), pay = [];
  rows.forEach((r, n) => {
    const c = S.cars[r.i], pos = r.out ? 0 : n + 1, pts = pos ? POINTS[pos - 1] || 0 : 0, items = [['Taking part', SHOW * k], [pos ? `Finished ${pos}` : 'Did not finish', pos ? PRIZE[pos - 1] * k : 0]]; if (pos && pos <= aims[r.i]) items.push(['Sponsor target', BONUS * k]);
    let fix = 0; for (const [b, m] of Object.entries(r.bill || {})) fix += BILL[b] * m * k; if (fix) items.push(['Repairs', -fix]); for (const q of items) q[1] = r1(q[1]);
    const sum = r1(items.reduce((a, q) => a + q[1], 0)); c.pts += pts; c.money = Math.max(0, r1(c.money + sum)); c.res[S.at] = { pos, pts }; c.drop = Math.min(10, r.drop || 0); pay[r.i] = { pos, pts, aim: aims[r.i], hit: !!pos && pos <= aims[r.i], items, sum, was: was[r.i] };
  });
  const id = S.rounds[S.at]; S.at++; pay.forEach((p, i) => { p.now = placeOf(S, S.cars[i]); }); S.last = { id, pay, order: rows.map(r => r.i) }; shop(S, dice); return S.last;
}
// a saved season from an older version, or one that has been tampered with, is dropped rather than allowed to break the menu
export function valid(S, teams) {
  try { return S.v === 1 && Array.isArray(S.rounds) && S.rounds.length > 0 && S.rounds.every(id => CIRCUITS.some(c => c.id === id)) && S.at >= 0 && S.at <= S.rounds.length && S.sky.length === S.rounds.length && S.cars.length > 1 && S.cars.some(c => c.who === 1) && S.cars.every((c, i) => c.team >= 0 && c.team < teams && c.pts >= 0 && c.money >= 0 && c.up && Array.isArray(c.res) && (c.drop == null || c.drop >= 0 && c.drop <= 10) && S.sky.every(k => isFinite(k.form[i]))); } catch { return false; }
}
