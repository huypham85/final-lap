// Track geometry. Pure maths, shared by physics, AI and rendering.
// Ground plane is (x, y); left of travel is +d.
import { circuit } from './circuits.js';
// Hanoi Circuit, 23 turns, run anticlockwise. Metres east and north of 21.018 N 105.762 E.
// The purpose-built part and the streets follow OpenStreetMap (c) OpenStreetMap contributors, ODbL;
// the far end of Le Quang Dao (T6 to T9) follows the published 23-turn map and the 5.607 km lap.
const LENGTH = 5607;
const PIT = [[-101,-535],[-81,-524],[134,-362],[250,-274],[343,-203]];                                                   // T23, start straight
const T1_5 = [[381,-175],[391,-165],[391,-157],[387,-150],[373,-145],[345,-137],[329,-126],[314,-99],[313,-74],[318,-50],[333,-32],[349,-19],[369,-8],[391,-2],[409,0],[425,-3],[438,-7],[450,-18],[458,-40],[463,-68],[469,-96],[483,-119],[506,-142],[530,-168]];
const OUT = [[572,-214],[612,-265],[650,-306],[697,-350],[726,-382],[782,-453],[822,-507],[873,-573],[920,-631],[960,-683]]; // Le Quang Dao, away
const LOOP = [[-10,0],[8,-6],[22,-17],[42,-16],[58,0],[60,20],[48,36],[28,40],[8,33],[-14,30]];                           // T6 to T9: [along, left] of the avenue
const BACK = [[961,-637],[919,-585],[821,-453],[794,-419],[751,-362],[719,-308],[695,-270],[676,-238],[629,-174],[596,-134],[572,-104],[551,-70],[537,-30],[525,25],[514,90],[508,149],[504,193],[500,260],[500,318],[503,394],[506,457],[518,544],[525,598]]; // T10, Le Duc Tho
const T11_13 = [[529,620],[529,636],[522,648],[508,653],[490,649],[474,635],[463,608],[440,466],[433,421],[426,366],[424,316],[426,276],[428,233],[434,180],[433,163],[427,150],[414,143],[395,140]];
const T14_22 = [[369,137],[342,128],[316,118],[288,114],[259,112],[235,110],[220,106],[208,97],[193,72],[163,41],[132,19],[115,-7],[110,-29],[104,-122],[90,-149],[67,-168],[29,-175],[-34,-179],[-64,-193],[-81,-216],[-88,-250],[-87,-332],[-94,-358],[-110,-376],[-141,-391],[-178,-400],[-215,-404],[-238,-409],[-252,-420],[-250,-440],[-206,-478],[-150,-528],[-126,-538]];
const layout = L => { const o = [960 + .608 * L, -683 - .794 * L]; const mid = (a, b) => [.2, .4, .6, .8].map(t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); const lp = LOOP.map(([a, b]) => [o[0] + .608 * a + .794 * b, o[1] - .794 * a + .608 * b]);
  return [...PIT, ...T1_5, ...OUT, ...mid(OUT.at(-1), lp[0]), ...lp, ...mid(lp.at(-1), BACK[0]), ...BACK, ...T11_13, ...T14_22]; };
export const HALF_WIDTH = 6.5, KERB = 1.3, STEP = 2;
const mod = (a, n) => ((a % n) + n) % n;

function resample(pts, step) {
  const L = [0];
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = L[pts.length], n = Math.round(total / step), out = []; let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * total / n; while (L[j + 1] < s) j++;
    const t = (s - L[j]) / (L[j + 1] - L[j]), a = pts[j], b = pts[(j + 1) % pts.length];
    out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
  }
  return { pts: out, total };
}

function shape(CONTROL) {
  const raw = [], m = CONTROL.length;
  for (let i = 0; i < m; i++) { // cardinal spline with chord-scaled tangents: survey points are unevenly spaced
    const [p0, p1, p2, p3] = [-1, 0, 1, 2].map(k => CONTROL[mod(i + k, m)]), D = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), d0 = D(p0, p1), d1 = D(p1, p2), d2 = D(p2, p3);
    const t1 = [0, 1].map(a => ((p1[a] - p0[a]) / d0 * d1 + (p2[a] - p1[a]) / d1 * d0) / (d0 + d1) * d1), t2 = [0, 1].map(a => ((p2[a] - p1[a]) / d1 * d2 + (p3[a] - p2[a]) / d2 * d1) / (d1 + d2) * d1);
    for (let k = 0; k < 40; k++) { const t = k / 40, u = t * t, w = u * t; raw.push([0, 1].map(a => p1[a] * (2 * w - 3 * u + 1) + t1[a] * (w - 2 * u + t) + p2[a] * (3 * u - 2 * w) + t2[a] * (w - u))); }
  }
  let r = resample(raw, STEP);
  for (let q = 0; q < 30; q++) r.pts = r.pts.map((p, i) => { const a = r.pts[mod(i - 1, r.pts.length)], b = r.pts[(i + 1) % r.pts.length]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  r = resample(r.pts, STEP); return resample(r.pts, STEP);
}

// just the outline, for the circuit picker: points, and where the start line crosses
const drawn = {};
export function outline(id) { const V = circuit(id); return drawn[V.id] ??= (() => { const h = V.id === 'hanoi', p = shape(h ? layout(60) : V.pts).pts, [x, y] = h ? [158, -344] : V.line; let k = 0, e = 1e9; p.forEach((q, i) => { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < e) { e = d; k = i; } }); return { pts: p, start: k }; })(); }

export function makeTrack(id = 'hanoi') {
  const V = circuit(id), hanoi = V.id === 'hanoi'; let far = 60, r;
  if (hanoi) for (let q = 0; q < 6; q++) { r = shape(layout(far)); far += (LENGTH - r.total) / 2; }
  else { // the survey is a few metres off the published lap: scale it to match, about the point it is drawn around
    let k = 1; for (let q = 0; q < 4; q++) { r = shape(V.pts.map(([x, y]) => [400 + (x - 400) * k, y * k])); k *= V.length / r.total; } far = k; }
  const n = r.pts.length, length = r.total, ds = length / n;
  const X = new Float64Array(n), Y = new Float64Array(n), TX = new Float64Array(n), TY = new Float64Array(n), K = new Float64Array(n);
  r.pts.forEach((p, i) => { X[i] = p[0]; Y[i] = p[1]; });
  for (let i = 0; i < n; i++) { const a = mod(i - 1, n), b = (i + 1) % n, dx = X[b] - X[a], dy = Y[b] - Y[a], l = Math.hypot(dx, dy); TX[i] = dx / l; TY[i] = dy / l; }
  for (let i = 0; i < n; i++) { const a = mod(i - 2, n), b = (i + 2) % n; K[i] = (TX[a] * TY[b] - TY[a] * TX[b]) / (4 * ds); }
  const T = { venue: V, n, length, ds, X, Y, TX, TY, K, wet: 1, grip: 1, far };
  // 0 = dry, 1 = soaked. Dry asphalt holds about 30% better.
  T.setWet = w => { T.wet = w; T.grip = 1 + .3 * (1 - w); };
  // start line on the main straight
  const near = (x, y) => { let k = 0, e = 1e9; for (let i = 0; i < n; i++) { const d = (X[i] - x) ** 2 + (Y[i] - y) ** 2; if (d < e) { e = d; k = i; } } return k; };
  const si = hanoi ? near(158, -344) : near(...V.line);
  T.startS = si * ds;
  // a circuit that crosses itself: the later pass goes over the earlier one on a bridge. H is the height of the road
  const H = T.H = new Float64Array(n); T.over = 0; if (V.over) { let e = 1e9, a = 0; for (let i = 0; i < n; i++) for (let j = i + 200; j < n - 200 + i; j += 1) { if (j >= n) break; const d = (X[i] - X[j]) ** 2 + (Y[i] - Y[j]) ** 2; if (d < e) { e = d; a = j; T.under = i; } } const { h, up, flat } = V.over; T.over = a; for (let i = 0; i < n; i++) { const d = Math.max(0, Math.abs(mod(i - a + n / 2, n) - n / 2) * ds - flat), k = Math.max(0, 1 - d / up); H[i] = h * k * k * (3 - 2 * k); } }
  T.hAt = s => { if (!T.over) return 0; const f = mod(s, length) / ds, i = Math.floor(f) % n; return H[i] + (H[(i + 1) % n] - H[i]) * (f - Math.floor(f)); };
  // two cars on different levels never touch
  T.apart = (a, b) => T.over > 0 && Math.abs(H[a] - H[b]) > 3;
  // walls: close on the avenues, further back in the purpose-built part. wall[0] is the left side.
  T.street = new Uint8Array(n).fill(V.street ? 1 : 0); if (hanoi) { const s0 = near(452, -20), s1 = near(428, 151); for (let i = s0; i !== s1; i = (i + 1) % n) T.street[i] = 1; }
  const pit = T.pit = { side: 1, ...V.pit }, g = pit.side, [tight, open] = V.gap || [9.4, 14]; T.rel = s => mod(s - T.startS + length / 2, length) - length / 2;
  const pit0 = hanoi ? near(-60, -506) : si + Math.round((pit.r0 + 45) / ds), pit1 = hanoi ? near(300, -236) : si + Math.round((pit.r1 - 50) / ds); T.wall = [1, -1].map(q => {
    const w = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let v = T.street[i] ? tight : 14; const bend = Math.abs(K[i]); if ((T.street[i] || V.gap && !hanoi) && bend > .008 && K[i] * q < 0) v = open; if (mod(i - pit0 - 1, n) < mod(pit1 - pit0, n) - 1) v = q === g ? 9.6 : 11; /* the straight may run over the end of the lap's list of points */
      for (let j = -8; j <= 8; j++) { const k = K[mod(i + j, n)] * q; if (k > 0) v = Math.min(v, .74 / k); }
      for (let j = 0; j < n; j += 3) { const a = Math.abs(mod(j - i + n / 2, n) - n / 2); if (a < 45 || T.over && Math.abs(H[i] - H[j]) > 4.4) continue; const dx = X[j] - X[i], dy = Y[j] - Y[i], l = -dx * TY[i] + dy * TX[i]; if (l * q > 0) v = Math.min(v, Math.hypot(dx, dy) / 2 - 1.4); }
      w[i] = Math.max(8.7, v);
    }
    let u = w.map((_, i) => { let m = 99; for (let j = -7; j <= 7; j++) m = Math.min(m, w[mod(i + j, n)]); return m; });
    for (let p = 0; p < 30; p++) u = u.map((v, i) => (u[mod(i - 1, n)] + 2 * v + u[(i + 1) % n]) / 4); return u;
  });
  // Pit lane, on side g of the start straight (1 left, -1 right). Metres after the start line; distances from the centre line are towards that side.
  T.pd = d => d * g;
  // r0..a: way in, a..b: behind the pit wall, b..r1: way out. Speed limit from lim0 to lim1.
  pit.boxAt = k => pit.mid + (2 * k - 10) * pit.bay;
  const sm = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
  pit.path = r => r < 0 ? 5.2 + (pit.lane - 5.2) * sm(pit.r0 + 2, pit.a - 3, r) : pit.lane - (pit.lane - 5.6) * sm(pit.b - 7, pit.r1 - 2, r);
  T.zone = new Uint8Array(n); T.out = Float64Array.from(T.wall[g > 0 ? 0 : 1]); // zone 1: open to the pit lane, 2: beside the pit wall
  // it opens out before the first box and closes after the last; where the pit straight is short, already beside the way in or out
  const wide0 = pit.open = Math.min(pit.a + 10, pit.boxAt(0) - 39), wide1 = Math.max(pit.b - 28, pit.boxAt(10) + 11);
  for (let i = 0; i < n; i++) { const r = T.rel(i * ds); if (r < pit.r0 || r > pit.r1) continue; T.zone[i] = r >= pit.a && r <= pit.b ? 2 : 1; T.out[i] = r < 0 ? 13.9 + 3.1 * sm(pit.r0, pit.a - 15, r) + 6.7 * sm(wide0, wide0 + 28, r) : 14 + 3 * (1 - sm(pit.b, pit.r1 - 2, r)) + 6.7 * (1 - sm(wide1, wide1 + 24, r)); }
  T.outAt = s => T.out[Math.floor(mod(s, length) / ds) % n];
  T.side = (i, q) => q === g && T.zone[i] === 1 ? T.out : T.wall[q > 0 ? 0 : 1]; // the wall you see: beside the way in and out it is the pit lane's outer one
  T.edge = (s, q) => { const f = mod(s, length) / ds, i = Math.floor(f) % n, w = T.side(i, q); return w[i] + (w[(i + 1) % n] - w[i]) * (f - Math.floor(f)); };
  // kerbs only where the road bends
  T.kerb = Float64Array.from({ length: n }, (_, i) => { let k = 0; for (let j = -10; j <= 10; j++) k = Math.max(k, Math.abs(K[mod(i + j, n)])); return Math.max(0, Math.min(1, (k - .004) / .003)); });
  T.at = (s, d = 0) => {
    const f = mod(s, length) / ds, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f);
    const tx = TX[i] + (TX[j] - TX[i]) * t, ty = TY[i] + (TY[j] - TY[i]) * t;
    return { z: H[i] + (H[j] - H[i]) * t, x: X[i] + (X[j] - X[i]) * t - ty * d, y: Y[i] + (Y[j] - Y[i]) * t + tx * d, tx, ty, h: Math.atan2(ty, tx) };
  };
  T.project = (x, y, hint = -1) => {
    let bi = 0, bd = 1e18;
    const test = i => { const e = (x - X[i]) ** 2 + (y - Y[i]) ** 2; if (e < bd) { bd = e; bi = i; } };
    if (hint < 0) for (let i = 0; i < n; i++) test(i); else for (let k = -12; k <= 12; k++) test(mod(hint + k, n));
    const dx = x - X[bi], dy = y - Y[bi];
    return { i: bi, s: mod(bi * ds + dx * TX[bi] + dy * TY[bi], length), d: -dx * TY[bi] + dy * TX[bi] };
  };
  // grandstands; side 0 means the outside of the bend they look at
  T.stands = (V.stands || []).map(([a, len, q]) => { let k = 0; for (let j = 0; j < len; j += 4) k += K[Math.floor(mod(T.startS + a + j, length) / ds) % n]; return [a, len, q || (k > 0 ? -1 : 1)]; });
  // standing water: [distance after start line, length, lateral centre, width]
  T.puddles = (V.puddles || Array.from({ length: 10 }, (_, i) => [140 + (i + (i * 7 % 5) * .09) * length / 10.6, 50 + i * 13 % 25, i % 2 ? 3.9 : -3.9, 3.1])).map(([s, l, d, w]) => ({ s: mod(s + T.startS, length), l, d, w }));
  T.water = (s, d) => {
    let w = .22;
    for (const p of T.puddles) { let e = mod(s - p.s + length / 2, length) - length / 2; e /= p.l / 2; const f = (d - p.d) / (p.w / 2); w += .78 * Math.exp(-(e * e) * 1.2 - f * f * .9); }
    return Math.min(1, w);
  };
  // minimum-curvature racing line, coarse to fine
  const o = new Float64Array(n), lim = HALF_WIDTH - 1.35;
  for (const k of [40, 24, 14, 8, 4, 2, 1]) for (let q = 0; q < 260; q++) for (let i = 0; i < n; i++) {
    const a = mod(i - k, n), b = (i + k) % n;
    const mx = (X[a] - TY[a] * o[a] + X[b] - TY[b] * o[b]) / 2, my = (Y[a] + TX[a] * o[a] + Y[b] + TX[b] * o[b]) / 2;
    const want = -(mx - X[i]) * TY[i] + (my - Y[i]) * TX[i];
    o[i] = Math.max(-lim, Math.min(lim, o[i] + (want - o[i]) * .6));
  }
  T.line = o; const LK = new Float64Array(n);
  const px = i => X[i] - TY[i] * o[i], py = i => Y[i] + TX[i] * o[i];
  for (let i = 0; i < n; i++) {
    const a = mod(i - 4, n), b = (i + 4) % n, ax = px(i) - px(a), ay = py(i) - py(a), bx = px(b) - px(i), by = py(b) - py(i);
    LK[i] = 2 * (ax * by - ay * bx) / (Math.hypot(ax, ay) * Math.hypot(bx, by) * Math.hypot(ax + bx, ay + by));
  }
  T.lineK = LK;
  T.lineAt = s => { const f = mod(s, length) / ds, i = Math.floor(f) % n, t = f - Math.floor(f); return o[i] + (o[(i + 1) % n] - o[i]) * t; };
  T.speedProfile = (grip) => {
    const v = new Float64Array(n), mu = 1.32 * grip, kd = .5 * 1.2 * 4.0 / 800, cd = .5 * 1.2 * 1.3 / 800;
    for (let i = 0; i < n; i++) { const den = Math.abs(LK[i]) - mu * kd; v[i] = den > 0 ? Math.min(95, Math.sqrt(mu * 9.81 / den)) : 95; }
    const left = (i, u) => { const g = mu * (9.81 + kd * u * u), l = u * u * Math.abs(LK[i]); return Math.sqrt(Math.max(.05 * g * g, g * g - l * l)); };
    for (let q = 0; q < 2; q++) for (let i = n - 1; i >= 0; i--) { const u = v[(i + 1) % n]; v[i] = Math.min(v[i], Math.sqrt(u * u + 2 * ds * (left(i, u) * .86 + cd * u * u))); }
    return v;
  };
  return T;
}
export { mod };
