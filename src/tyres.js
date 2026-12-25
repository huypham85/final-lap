// Tyre compounds: how each one grips in the wet and dry, wears, warms up, and when to change it.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// life: how long it lasts next to a soft, and laps at realistic wear
export const COMP = {
  S: { name: 'Soft', col: '#e3202c', base: 1, life: [1, 14], slick: 1 },
  M: { name: 'Medium', col: '#ffd21f', base: .982, life: [1.45, 22], slick: 1 },
  H: { name: 'Hard', col: '#f1f3f4', base: .964, life: [2.1, 32], slick: 1 },
  I: { name: 'Inter', col: '#2fb457', base: 1, life: [1.75, 20] },
  W: { name: 'Wet', col: '#2f7fe0', base: 1, life: [2, 24] },
};
export const KEYS = Object.keys(COMP);
// share of the grip the right tyre would have on a road this wet (0 dry .. 1 soaked)
export function gripOf(k, wet) {
  if (COMP[k].slick) return COMP[k].base * (1 - .4 * ease(.08, .8, wet));
  if (k === 'I') return 1 - .11 * (1 - ease(0, .34, wet)) - .1 * ease(.55, 1, wet);
  return 1 - .19 * (1 - ease(0, .85, wet));
}
export const AQUA = { S: 1.4, M: 1.4, H: 1.4, I: 1.15, W: 1 };                       // how much standing water matters
// tread left, 1 new .. 0 down to the canvas. Half worn costs 5% of the grip, 30% left 13%, none left 40%, and it goes on from there
export const DEAD = 1.25, treadOf = t => clamp(1 - worn(t) / DEAD, 0, 1);
export const wearGrip = w => { const u = w / DEAD; return Math.max(.5, 1 - .07 * u - .33 * (Math.max(0, u - .35) / .65) ** 2.2); };
// share of a lap lost when the worst tyre has this much grip; the other three have more, so it is less than for the whole car
export const gripLoss = g => .3 * (1 / g - 1);
export const heatGrip = t => clamp(1 - .11 * Math.max(0, .7 - t) - .1 * Math.max(0, t - 1.5), .85, 1); // 1 = working temperature
// past that point the rubber blisters: sliding on a hot tyre wears it up to 2.4 times as fast
export const wearHeat = t => 1 + .8 * clamp(t - 1.5, 0, 1.75);
// How many laps a soft lasts, so that one stop beats none by about 4 seconds whatever the distance, and by 10 in a long race. at: { lap: seconds a lap, loss: seconds a stop costs here }
const HOME = { lap: 108, loss: 21 }, known = {};
function softLaps(laps, at) {
  const N = Math.round(clamp(laps, 3, 20)), id = `${N} ${at.lap.toFixed(1)} ${at.loss}`; if (known[id]) return known[id] * Math.max(1, laps / 20);
  const K = ['S', 'M', 'H'], gain = f => { const C = K.map(k => { const c = [0]; for (let i = 0; i < N; i++) c.push(c[i] + at.lap * gripLoss(COMP[k].base * wearGrip(DEAD * (i + .5) / (f * COMP[k].life[0])))); return c; }); let one = 1e9; for (const a of C) for (const b of C) if (a !== b) for (let n = 1; n < N; n++) one = Math.min(one, at.loss + a[n] + b[N - n]); return Math.min(...C.map(c => c[N])) - one; };
  const edge = 4 + .8 * Math.max(0, N - 12); let f = N * .3; while (gain(f) > edge && f < N * .8) f += N * .005; return (known[id] = f) * Math.max(1, laps / 20);
}
export const lifeOf = (k, laps, mode, at = HOME) => !mode ? Infinity : mode === 2 ? COMP[k].life[1] : softLaps(laps, at) * COMP[k].life[0] / DEAD;
// the wrong tyre for the road also wears out faster
export const wearRate = (k, wet) => COMP[k].slick ? 1 : 1 + (k === 'W' ? 1.5 : 1.2) * (1 - ease(0, k === 'W' ? .6 : .3, wet));
// rub: how hard this circuit is on its worst corner. burst: every set has its own limit, somewhat past the point where the tread is gone
export const makeTyre = (k, laps, mode, heat = .8, at = HOME) => ({ k, wear: [0, 0, 0, 0], heat: [heat, heat, heat, heat], age: 0, life: lifeOf(k, laps, mode, at), rub: (at.rub || 1) * 1.15 /* racing in a pack slides more than a clean lap */, burst: DEAD + .1 + .4 * Math.random() });
export const worn = t => Math.max(...t.wear);
export const bestFor = wet => KEYS.reduce((a, k) => gripOf(k, wet) > gripOf(a, wet) + 1e-6 ? k : a, 'S');

// Race plan: the cheapest way to the flag from here. wetAt(n) = road wetness n laps from now. hard: how much faster than normal this driver wears tyres.
// The first piece is what is left of this lap, all others are whole laps; a stop comes at the end of a piece. Returns { cost, stop: 0 = at the end of this lap (null = none), to: compound }.
export function plan({ tyre, left, laps, mode, wetAt, at = HOME, pitCost = at.loss, hard = 1, mustStop = false, used = [], bias = () => 0 }) {
  const L = Math.max(1, Math.ceil(left - 1e-9)), wets = Array.from({ length: L }, (_, n) => wetAt(n + .5)), part = n => n ? 1 : left - (L - 1);
  const stint = (k, w0, from, to) => { let c = 0, w = w0; const life = lifeOf(k, laps, mode, at); for (let n = from; n < to; n++) { const p = part(n), r = p * hard * wearRate(k, wets[n]) / life; c += p * at.lap * (gripLoss(gripOf(k, wets[n]) * wearGrip(w + r / 2)) + (w + r > DEAD + .1 ? .12 : 0)); w += r; } return c; }; // past the end of the tread it may burst
  const stay = stint(tyre.k, worn(tyre), 0, L); let best = { cost: mustStop ? 1e6 + stay : stay, stop: null, to: null };
  // with a stop still owed, the plan has to include a compound not used yet; and a stop at the end of the last lap comes after the flag
  const fresh = k => !mustStop || !used.includes(k); for (let a = 0; a < L - 1; a++) { const c0 = stint(tyre.k, worn(tyre), 0, a + 1) + pitCost + bias(a);
    for (const k of KEYS) { const c1 = c0 + stint(k, 0, a + 1, L); if (fresh(k) && c1 < best.cost) best = { cost: c1, stop: a, to: k };
      if (L > 5 && c0 + pitCost < best.cost) for (let b = a + 2; b < L - 1; b++) { const c2 = c0 + stint(k, 0, a + 1, b + 1) + pitCost; if (c2 >= best.cost) continue; for (const j of KEYS) { if (!fresh(k) && !fresh(j)) continue; const c3 = c2 + stint(j, 0, b + 1, L); if (c3 < best.cost) best = { cost: c3, stop: a, to: k }; } } } }
  return best;
}
