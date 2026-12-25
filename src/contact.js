// Contact: every car is ten solid parts, so wheels can hook, a wing can clip a tyre and a nose can go under a gearbox.
// Impulses use the car's true mass and yaw inertia; what they bend or break stays broken until the pit crew fixes it.
import { SPEC } from './physics.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
// centre x (forward), y (left), half length, half width, name, which one
export const PARTS = [[2.45, .5, .25, .47, 'wing', 0], [2.45, -.5, .25, .47, 'wing', 1], [1.55, 0, .65, .2, 'nose', 0], [-.25, 0, 1.2, .72, 'body', 0], [-1.9, 0, .5, .3, 'gear', 0], [-2.45, 0, .25, .5, 'rear', 0],
  [1.92, .8, .34, .16, 'wheel', 0], [1.92, -.8, .34, .16, 'wheel', 1], [-1.68, .8, .34, .2, 'wheel', 2], [-1.68, -.8, .34, .2, 'wheel', 3]];
export const newDamage = () => ({ wing: [0, 0], rear: 0, floor: 0, sus: [0, 0, 0, 0], flat: [0, 0, 0, 0] });
const has = (c, p) => p[4] !== 'wing' || !c.dmg || c.dmg.wing[p[5]] < .85;
// speed change in m/s that a part takes unharmed, and the one that destroys it
const TOUGH = { wing: [.8, 4], rear: [1.8, 7], wheel: [2.6, 9.5], body: [3, 11], nose: [2.2, 8], gear: [3, 11] };
export function hurt(c, part, i, dv, x, y) {
  if (!c.frail || !c.dmg) return; const [lo, hi] = TOUGH[part], d = clamp((dv - lo) / (hi - lo), 0, 1) * c.frail, D = c.dmg; if (d <= .01) return; const top = c.frail < 1 ? .55 : 1;
  if (part === 'wing') D.wing[i] = Math.min(1, D.wing[i] + d * 1.1);
  else if (part === 'nose') { D.wing[0] = Math.min(1, D.wing[0] + d); D.wing[1] = Math.min(1, D.wing[1] + d); }
  else if (part === 'rear') D.rear = Math.min(1, D.rear + d);
  else if (part === 'wheel') { D.sus[i] = Math.min(top, D.sus[i] + d); if (c.frail === 1 && Math.random() < d * .7) D.flat[i] = 1; }
  else D.floor = Math.min(1, D.floor + d * .7);
  c.bang.push({ part, i, d, x, y });
}
export const needsWork = c => !!c.dmg && (c.dmg.wing[0] + c.dmg.wing[1] > .5 || c.dmg.rear > .5 || c.dmg.flat.some(f => f));
export const broken = c => !!c.dmg && c.dmg.sus.some(s => s >= 1);
// lap time lost, as a share of a clean lap: fitted to laps driven with each part broken, on all four circuits
export const lapLoss = d => !d ? 0 : .056 * (d.wing[0] + d.wing[1]) / 2 + .034 * d.floor + .058 * d.rear + .125 * Math.max(0, d.rear - .6) + d.sus.reduce((a, s, i) => a + s * (i < 2 ? .031 : .046), 0) + (d.flat[2] || d.flat[3] ? .215 : d.flat[0] || d.flat[1] ? .125 : 0);
// soft bumps spring back, hard ones crumple
const bounce = vn => clamp(.32 - .03 * vn, .04, .32);

const EDGE = [[2.7, .96, 'wing', 0], [2.7, -.96, 'wing', 1], [2.26, .97, 'wheel', 0], [2.26, -.97, 'wheel', 1], [1.58, .97, 'wheel', 0], [1.58, -.97, 'wheel', 1], [-1.34, 1, 'wheel', 2], [-1.34, -1, 'wheel', 3], [-2.02, 1, 'wheel', 2], [-2.02, -1, 'wheel', 3], [-2.7, .5, 'rear', 0], [-2.7, -.5, 'rear', 0]];
export function hitWall(c, T, nx, ny) {
  if (Math.abs(c.d) < 5.6) return; const S = SPEC, zone = T.zone[c.i], g = T.pit.side, lane = zone === 2 && c.d * g > 10.1, tx0 = T.TX[c.i], ty0 = T.TY[c.i], r0 = zone === 1 ? T.rel(c.s) : 0, cs = Math.cos(c.h), sn = Math.sin(c.h);
  for (const [ex, ey, part, i] of EDGE) {
    if (part === 'wing' && c.dmg && c.dmg.wing[i] >= .85) continue; const ox = ex * cs - ey * sn, oy = ex * sn + ey * cs;
    const d = (c.x + ox - T.X[c.i]) * nx + (c.y + oy - T.Y[c.i]) * ny, side = d > 0 ? 0 : 1; let sg = -Math.sign(d), Nx = nx * sg, Ny = ny * sg, pen = Math.abs(d) - (d * g > 0 && (zone === 1 || lane) ? T.out[c.i] : T.wall[side][c.i]);
    if (lane && T.pit.wall - d * g > 0) { pen = T.pit.wall - d * g; Nx = nx * g; Ny = ny * g; } // the pit wall, from the lane side
    else if (zone === 1 && r0 < 0 && d * g > 9.6 && d * g < T.pit.wall) { const over = r0 + ox * tx0 + oy * ty0 - T.pit.a; if (over > 0) { pen = over; Nx = -tx0; Ny = -ty0; } } // its nose
    if (pen <= 0) continue; c.x += Nx * pen; c.y += Ny * pen;
    const vx = c.vx - c.r * oy, vy = c.vy + c.r * ox, vn = vx * Nx + vy * Ny; if (vn >= 0) continue;
    const rn = ox * Ny - oy * Nx, j = -(1 + bounce(-vn)) * vn / (1 / S.m + rn * rn / S.Iz), tx = -Ny, ty = Nx, vt = vx * tx + vy * ty, rt = ox * ty - oy * tx, mu = part === 'wheel' ? .3 : .2;
    const jt = clamp(-vt / (1 / S.m + rt * rt / S.Iz), -mu * j, mu * j);
    c.vx += (j * Nx + jt * tx) / S.m; c.vy += (j * Ny + jt * ty) / S.m; c.r += (rn * j + rt * jt) / S.Iz; c.r = clamp(c.r, -5, 5);
    c.hit = Math.min(1, Math.max(c.hit, -vn / 10)); hurt(c, part, i, j / S.m * .8, c.x + ox, c.y + oy);
  }
}

// the shallowest way out of an overlap between two turned rectangles; the normal points from q to p
function overlap(ax, ay, ac, as, A, bx, by, bc, bs, B, out) {
  const dx = ax - bx, dy = ay - by; let best = 1e9;
  for (let k = 0; k < 4; k++) {
    const nx = k === 0 ? ac : k === 1 ? -as : k === 2 ? bc : -bs, ny = k === 0 ? as : k === 1 ? ac : k === 2 ? bs : bc, d = dx * nx + dy * ny;
    const pen = A[2] * Math.abs(ac * nx + as * ny) + A[3] * Math.abs(-as * nx + ac * ny) + B[2] * Math.abs(bc * nx + bs * ny) + B[3] * Math.abs(-bs * nx + bc * ny) - Math.abs(d);
    if (pen <= 0) return false; if (pen < best - 1e-6) { best = pen; const s = d < 0 ? -1 : 1; out.nx = nx * s; out.ny = ny * s; }
  }
  out.pen = best; let X = 0, Y = 0, n = 0;
  for (const [px, py, pc, ps, P, qx, qy, qc, qs, Q] of [[ax, ay, ac, as, A, bx, by, bc, bs, B], [bx, by, bc, bs, B, ax, ay, ac, as, A]]) for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const wx = px + u * P[2] * pc - v * P[3] * ps, wy = py + u * P[2] * ps + v * P[3] * pc, rx = wx - qx, ry = wy - qy; if (Math.abs(rx * qc + ry * qs) <= Q[2] + 1e-4 && Math.abs(-rx * qs + ry * qc) <= Q[3] + 1e-4) { X += wx; Y += wy; n++; } }
  if (n) { out.x = X / n; out.y = Y / n; } else { out.x = (ax + bx) / 2; out.y = (ay + by) / 2; } return true;
}
const hitAt = {};
export function collide(a, b) {
  if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 > 34 || a.gone || b.gone || Math.abs((a.z || 0) - (b.z || 0)) > .7) return 0;
  const S = SPEC, H = hitAt, ac = Math.cos(a.h), as = Math.sin(a.h), bc = Math.cos(b.h), bs = Math.sin(b.h); let max = 0;
  for (const A of PARTS) {
    if (!has(a, A)) continue; const R = Math.hypot(A[2], A[3]);
    for (const B of PARTS) {
      const ax = a.x + A[0] * ac - A[1] * as, ay = a.y + A[0] * as + A[1] * ac, bx = b.x + B[0] * bc - B[1] * bs, by = b.y + B[0] * bs + B[1] * bc, r = R + Math.hypot(B[2], B[3]); if ((ax - bx) ** 2 + (ay - by) ** 2 > r * r || !has(b, B)) continue;
      if (!overlap(ax, ay, ac, as, A, bx, by, bc, bs, B, H)) continue; const { nx, ny } = H, pen = H.pen / 2;
      a.x += nx * pen; a.y += ny * pen; b.x -= nx * pen; b.y -= ny * pen;
      const ox = H.x - a.x, oy = H.y - a.y, qx = H.x - b.x, qy = H.y - b.y, vx = a.vx - a.r * oy - (b.vx - b.r * qy), vy = a.vy + a.r * ox - (b.vy + b.r * qx), vn = vx * nx + vy * ny; if (vn >= 0) continue;
      const r1 = ox * ny - oy * nx, r2 = qx * ny - qy * nx, j = -(1 + bounce(-vn)) * vn / (2 / S.m + (r1 * r1 + r2 * r2) / S.Iz), wheels = A[4] === 'wheel' && B[4] === 'wheel';
      const tx = -ny, ty = nx, vt = vx * tx + vy * ty, t1 = ox * ty - oy * tx, t2 = qx * ty - qy * tx, mu = wheels ? .7 : .35, jt = clamp(-vt / (2 / S.m + (t1 * t1 + t2 * t2) / S.Iz), -mu * j, mu * j), ix = (j * nx + jt * tx), iy = (j * ny + jt * ty);
      a.vx += ix / S.m; a.vy += iy / S.m; a.r = clamp(a.r + (ox * iy - oy * ix) / S.Iz, -6, 6); b.vx -= ix / S.m; b.vy -= iy / S.m; b.r = clamp(b.r - (qx * iy - qy * ix) / S.Iz, -6, 6);
      // a turning tyre that runs into another climbs it: the car behind is thrown up
      const end = Math.abs(nx * ac + ny * as) > .6; if (wheels && end && vn < -1.5) { const back = (b.x - a.x) * ac + (b.y - a.y) * as > 0 ? a : b, w = back === a ? A : B, up = Math.min(3.4, -vn * .22 + back.speed * .012); if (back.z < .05) { back.vz = Math.max(back.vz, up); back.wp += (w[0] > 0 ? 1 : -1) * up * .22; back.wr += (w[1] > 0 ? 1 : -1) * up * .2; } }
      const dv = j / S.m; hurt(a, A[4], A[5], dv, H.x, H.y); hurt(b, B[4], B[5], dv, H.x, H.y);
      // carbon slices rubber
      if (vn < -2) for (const [c, W, O] of [[a, A, B], [b, B, A]]) if (W[4] === 'wheel' && O[4] === 'wing' && c.frail === 1 && Math.random() < .22) c.dmg.flat[W[5]] = 1;
      max = Math.max(max, -vn); a.hit = b.hit = Math.min(1, Math.max(a.hit, -vn / 8));
    }
  }
  return max;
}
