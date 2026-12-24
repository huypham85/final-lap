// Tyre compounds: how each one grips in the wet and dry, wears, warms up, and when to change it.
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ease = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
// life: laps before the grip falls away, [least, share of the race distance, laps at realistic wear]
export const COMP = {
  S: { name: 'Soft', col: '#e3202c', base: 1, life: [3.6, .42, 14], slick: 1 },
  M: { name: 'Medium', col: '#ffd21f', base: .986, life: [5.5, .62, 22], slick: 1 },
  H: { name: 'Hard', col: '#f1f3f4', base: .972, life: [8, .9, 32], slick: 1 },
  I: { name: 'Inter', col: '#2fb457', base: 1, life: [6, .6, 20] },
  W: { name: 'Wet', col: '#2f7fe0', base: 1, life: [7, .75, 24] },
};
export const KEYS = Object.keys(COMP);
// share of the grip the right tyre would have on a road this wet (0 dry .. 1 soaked)
export function gripOf(k, wet) {
  if (COMP[k].slick) return COMP[k].base * (1 - .4 * ease(.08, .8, wet));
  if (k === 'I') return 1 - .11 * (1 - ease(0, .34, wet)) - .1 * ease(.55, 1, wet);
  return 1 - .19 * (1 - ease(0, .85, wet));
}
export const AQUA = { S: 1.4, M: 1.4, H: 1.4, I: 1.15, W: 1 };                       // how much standing water matters
// tread left, 1 new .. 0 down to the canvas. Half worn costs 4% of the grip, a quarter left 12%, none left 27%, and it goes on from there
export const DEAD = 1.25, treadOf = t => clamp(1 - worn(t) / DEAD, 0, 1);
export const wearGrip = w => { const u = w / DEAD; return Math.max(.55, 1 - .06 * u - .21 * (Math.max(0, u - .4) / .6) ** 2); };
export const heatGrip = t => clamp(1 - .11 * Math.max(0, .7 - t) - .1 * Math.max(0, t - 1.5), .85, 1); // 1 = working temperature
// past that point the rubber blisters: sliding on a hot tyre wears it up to 2.4 times as fast
export const wearHeat = t => 1 + .8 * clamp(t - 1.5, 0, 1.75);
export const lifeOf = (k, laps, mode) => !mode ? Infinity : mode === 2 ? COMP[k].life[2] : Math.max(COMP[k].life[0], COMP[k].life[1] * laps);
// the wrong tyre for the road also wears out faster
export const wearRate = (k, wet) => COMP[k].slick ? 1 : 1 + (k === 'W' ? 2.4 : 1.8) * (1 - ease(0, k === 'W' ? .6 : .3, wet));
export const makeTyre = (k, laps, mode, heat = .8) => ({ k, wear: [0, 0, 0, 0], heat: [heat, heat, heat, heat], age: 0, life: lifeOf(k, laps, mode) });
export const worn = t => Math.max(...t.wear);
export const bestFor = wet => KEYS.reduce((a, k) => gripOf(k, wet) > gripOf(a, wet) + 1e-6 ? k : a, 'S');

// Race plan: the cheapest way to the flag from here. wetAt(n) = road wetness n laps from now.
// Returns { cost, stop: laps until the first stop (or null), to: compound }.
export function plan({ tyre, left, laps, mode, wetAt, lapTime = 112, pitCost = 22, mustStop = false, used = [], bias = () => 0 }) {
  const wets = Array.from({ length: Math.ceil(left) + 1 }, (_, n) => wetAt(n + .5));
  const stint = (k, w0, from, to) => { let c = 0, w = w0; const life = lifeOf(k, laps, mode); for (let n = from; n < to; n++) { const r = wearRate(k, wets[n]) / life; c += lapTime * .55 * (1 / (gripOf(k, wets[n]) * wearGrip(w + r / 2)) - 1); w += r; } return c; };
  const L = Math.ceil(left); let best = { cost: mustStop ? 1e6 + stint(tyre.k, worn(tyre), 0, L) : stint(tyre.k, worn(tyre), 0, L), stop: null, to: null };
  // with a stop still owed, the plan has to include a compound not used yet; and a stop at the end of the last lap comes after the flag
  const fresh = k => !mustStop || !used.includes(k); for (let a = 0; a < L - 1; a++) { const c0 = stint(tyre.k, worn(tyre), 0, a) + pitCost + bias(a);
    for (const k of KEYS) { const c1 = c0 + stint(k, 0, a, L); if (fresh(k) && c1 < best.cost) best = { cost: c1, stop: a, to: k };
      if (L > 6 && c0 + pitCost < best.cost) for (let b = a + 2; b < L - 1; b++) { const c2 = c0 + stint(k, 0, a, b) + pitCost; if (c2 >= best.cost) continue; for (const j of KEYS) { if (!fresh(k) && !fresh(j)) continue; const c3 = c2 + stint(j, 0, b, L); if (c3 < best.cost) best = { cost: c3, stop: a, to: k }; } } } }
  return best;
}
