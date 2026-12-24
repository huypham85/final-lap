// Four-wheel vehicle model, 240 Hz. Each tyre has its own load, spin and
// combined longitudinal/lateral slip, so lock-ups, wheelspin, understeer and
// slides come out of the tyre forces and are never scripted.
import { HALF_WIDTH, KERB } from './track.js'; import { gripOf, wearGrip, heatGrip, wearRate, wearHeat, AQUA } from './tyres.js';
export const DT = 1 / 240, G = 9.81;
export const SPEC = { m: 800, Iz: 1150, a: 1.92, b: 1.68, tw: .8, h: .29, R: .34, ClA: 4.0, CdA: 1.3, aeroFront: .425, L: 3.6, len: 2.7, wid: .98, brakeT: 9600, bias: .56, maxLock: .42 };
const S = SPEC, C = 1.45, B = Math.tan(Math.PI / (2 * C)), KP = .1, AP = [.125, .112], RHO = 1.2;
const TOP = [88, 128, 167, 206, 244, 280, 314, 348].map(k => k / 3.6), RMAX = 12000;
const RATIO = TOP.map(v => RMAX * Math.PI / 30 * S.R / v);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
const shape = r => Math.sin(C * Math.atan(B * r));
export const invShape = x => Math.tan(Math.asin(clamp(x, 0, .995)) / C) / B;
const torque = rpm => { const x = (rpm - 9300) / 9300; return 590 * Math.max(0, 1 - .75 * x * x) * clamp((RMAX + 350 - rpm) / 450, 0, 1); }; // soft limiter: fades, never chatters

const RUB = [3000, 9000]; // watts of rubbing on a front and a rear tyre over a clean lap, on average
export function makeCar() {
  return { speed: 0, u: 0, v: 0, x: 0, y: 0, h: 0, vx: 0, vy: 0, r: 0, w: [0, 0, 0, 0], ax: 0, ay: 0, steer: 0, gear: 1, rpm: 4000, shiftT: 0, sinceShift: 9, revT: 0, slip: [0, 0, 0, 0], kap: [0, 0, 0, 0], load: [0, 0, 0, 0], surf: [0, 0, 0, 0], waterAt: [0, 0, 0, 0],
    i: -1, s: 0, d: 0, tow: 0, tcOn: 0, absOn: 0, hit: 0, throttle: 0, brake: 0, grip: 1, tyre: null, tf: [1, 1, 1, 1], tg: 1, limit: 0, wide: false, spinA: [0, 0, 0, 0],
    valve: 1, batt: 1, boosting: 0, ctl: { boost: false, steer: 0, throttle: 0, brake: 0, up: false, down: false }, assist: { tc: 1, abs: 1, steer: 1, auto: true, brk: 1 } };
}
export function placeCar(c, T, s, d, v = 0) {
  const p = T.at(s, d); Object.assign(c, { speed: v, u: v, v: 0, tow: 0, x: p.x, y: p.y, h: p.h, vx: v * p.tx, vy: v * p.ty, r: 0, ax: 0, ay: 0, steer: 0, gear: 1, rpm: 4000, shiftT: 0, revT: 0, sinceShift: 9, hit: 0 });
  c.w = [0, 0, 0, 0].map(() => v / S.R); while (c.gear < 8 && v > TOP[c.gear - 1] * .9) c.gear++;
  const q = T.project(c.x, c.y); c.i = q.i; c.s = q.s; c.d = q.d;
}
export const maxLatAcc = v => 1.3 * (G + .5 * RHO * S.ClA * v * v / S.m);

export function stepCar(c, T, dt = DT) {
  const cs = Math.cos(c.h), sn = Math.sin(c.h); let gr = T.grip;
  const u = c.vx * cs + c.vy * sn, v = -c.vx * sn + c.vy * cs, sp = Math.hypot(u, v);
  const q = T.project(c.x, c.y, c.i); c.i = q.i; c.s = q.s; c.d = q.d;
  // tyres: compound, wear and heat scale the grip of each corner; without a tyre set it is always 1
  const Yt = c.tyre, tf = c.tf; if (Yt) { const g = gripOf(Yt.k, T.wet); for (let k = 0; k < 4; k++) tf[k] = g * wearGrip(Yt.wear[k]) * heatGrip(Yt.heat[k]); c.tg = (tf[0] + tf[1] + tf[2] + tf[3]) / 4; gr *= c.tg; }
  const tnx = -T.TY[c.i], tny = T.TX[c.i];

  // gearbox and direction
  let thr = clamp(c.ctl.throttle, 0, 1) * (c.limit ? clamp((c.limit - u) / .8, 0, 1) : 1), brk = clamp(c.ctl.brake, 0, 1); const A = c.assist;
  if (A.auto || c.gear < 0) {
    if (c.gear > 0) { c.revT = (u < .8 && brk > .3 && thr < .1) ? c.revT + dt : 0; if (c.revT > .35) { c.gear = -1; c.revT = 0; } }
    else { if (thr > .1 && u > -1) c.gear = 1; else { const t = thr; thr = brk; brk = t; } }
  }
  if (c.shiftT > 0) c.shiftT -= dt; c.sinceShift += dt;
  const wr = (c.w[2] + c.w[3]) / 2, rat = c.gear > 0 ? RATIO[c.gear - 1] : -RATIO[0];
  const wheelRpm = wr * rat * 30 / Math.PI, launch = 4500 + 4000 * thr;
  c.rpm = Math.max(c.gear === 1 || c.gear < 0 ? launch * clamp(1 - Math.abs(u) / 22, 0, 1) : 0, wheelRpm, 3500);
  if (c.gear > 0) {
    let up = c.ctl.up, down = c.ctl.down;
    if (A.auto && c.sinceShift > .18) {
      const ground = u / S.R * rat * 30 / Math.PI;
      // spinning wheels reach the limiter before the car does, so listen to both
      up = c.gear < 8 && (ground > 11350 || (wheelRpm > 11450 && ground > 9800));
      down = c.gear > 1 && u / S.R * RATIO[c.gear - 2] * 30 / Math.PI < (thr > .3 ? 9100 : 10100);
    }
    if (up && c.gear < 8) { c.gear++; c.shiftT = .04; c.sinceShift = 0; }
    else if (down && c.gear > 1 && u / S.R * RATIO[c.gear - 2] * 30 / Math.PI < RMAX * 1.02) { c.gear--; c.shiftT = .06; c.sinceShift = 0; }
    c.ctl.up = c.ctl.down = false;
  }

  // steering: stick asks for a front slip angle; assist adds the caster effect
  const V = Math.max(Math.abs(u), 4), flow = Math.atan2(v + S.a * c.r, V);
  const geo = Math.atan(S.L * Math.min(maxLatAcc(V) * gr / (V * V), 1 / 9)), sa = u > 1 ? A.steer : 0;
  // assisted: the stick asks for a cornering load and the wheel holds the matching
  // yaw rate, catching slides on its own. Unassisted: the stick is the wheel.
  const x = c.ctl.steer, lim = AP[0] * (1.08 - .3 * clamp((V - 45) / 40, 0, 1));
  const ayT = x * .97 * maxLatAcc(V) * gr, rT = clamp(ayT / V, -1.6, 1.6), ff = Math.sign(x) * invShape(Math.abs(x) * .97);
  const held = clamp(flow, -.4, .4) + clamp(AP[0] * (ff + 1.5 * (rT - c.r)), -lim, lim), raw = u > 1 ? x * geo + AP[0] * clamp(ff, -1.08, 1.08) * .9 : x * (geo + .2);
  const target = clamp(held * sa + raw * (1 - sa), -S.maxLock, S.maxLock);
  c.steer += clamp(target - c.steer, -5.5 * dt, 5.5 * dt);

  // loads
  const qd = .5 * RHO * sp * sp, down = qd * S.ClA * (1 - .07 * c.tow), drag = qd * S.CdA * (1 - .36 * c.tow);
  const lt = S.m * c.ax * S.h / S.L, wf = S.m * G * S.b / S.L + down * S.aeroFront - lt, wrr = S.m * G * S.a / S.L + down * (1 - S.aeroFront) + lt;
  const lat = S.m * c.ay * S.h / (2 * S.tw);
  // wheel order: FL FR RL RR; left turn (ay>0) loads the right side
  c.load[0] = Math.max(0, wf / 2 - lat * .53); c.load[1] = Math.max(0, wf / 2 + lat * .53);
  c.load[2] = Math.max(0, wrr / 2 - lat * .47); c.load[3] = Math.max(0, wrr / 2 + lat * .47);

  // driver aids
  const ks = Math.min(c.kap[2], c.kap[3]) < -.0 ? 0 : Math.max(c.kap[2], c.kap[3]);
  let tcut = 1; if (A.tc > 0 && c.gear > 0) { const lim = A.tc > 1 ? .07 : .1; tcut = clamp(1 - (ks - lim) / .07, .05, 1); const sl = Math.max(c.slip[2], c.slip[3]); tcut *= clamp((A.tc > 1 ? 1.35 : 1.6) - .55 * sl, .08, 1); }
  // the throttle valve needs a moment to move; without this TC buzzes on and off
  c.valve += (tcut - c.valve) * Math.min(1, dt / (tcut < c.valve ? .02 : .05)); if (A.tc > 0) tcut = c.valve; else c.valve = 1;
  c.tcOn += ((tcut < .92 && thr > .1 ? 1 : 0) - c.tcOn) * Math.min(1, dt * 20);
  c.throttle = thr; c.brake = brk;
  const coast = 75 * clamp((c.rpm - 4000) / 6000, 0, 1) * clamp(wr / 10, 0, 1);
  // seamless box: the next gear is already engaged, so an upshift only dips the drive
  let Te = torque(c.rpm) * thr * tcut * (c.shiftT > 0 ? .72 : 1) - coast * (1 - thr);
  // battery boost: +130 kW while it lasts, recharged under braking
  const bo = c.ctl.boost && c.batt > 0 && thr > .5 && c.gear > 0 && u > 12; c.boosting = bo ? 1 : 0;
  c.batt = clamp(c.batt + dt * (bo ? -.13 : brk * clamp(sp / 40, 0, 1) * .11 + .006), 0, 1);
  if (bo) Te += 130000 / Math.max(c.rpm * Math.PI / 30, 600) * tcut;
  const Tw = c.gear > 0 ? Te * RATIO[c.gear - 1] / 2 : -Te * RATIO[0] / 2;
  const lock = clamp(45 * (c.w[2] - c.w[3]), -700, 700);

  let FX = 0, FY = 0, MZ = 0, absNow = 0, inside = 0;
  const cd = Math.cos(c.steer), sd = Math.sin(c.steer);
  for (let k = 0; k < 4; k++) {
    const f = k < 2, lx = f ? S.a : -S.b, ly = k % 2 ? -S.tw : S.tw;
    const wx = u - c.r * ly, wy = v + c.r * lx;
    const px = f ? wx * cd + wy * sd : wx, py = f ? -wx * sd + wy * cd : wy;
    const wd = c.d + (lx * cs - ly * sn) * tnx + (lx * sn + ly * cs) * tny, ad = Math.abs(wd);
    let mu, roll = 0; const wat = T.water(c.s + lx, wd) * T.wet; c.waterAt[k] = wat; if (ad < HALF_WIDTH + .15 || (wd > 0 && T.zone[c.i])) inside++; // touching the white line is still on the track
    if (ad < HALF_WIDTH) { c.surf[k] = 0; mu = 1.36 * (1 - .42 * (Yt ? AQUA[Yt.k] : 1) * Math.max(0, wat - .22) * clamp((sp - 28) / 38, 0, 1)); if (Math.abs(wd - T.line[c.i]) < 1.8) mu *= 1.025 + .28 * T.wet * (1 - T.wet); }
    else if (wd > 0 && T.zone[c.i] && (T.zone[c.i] === 1 || wd > 10)) { c.surf[k] = 0; mu = 1.3; } // pit lane
    else if (ad < HALF_WIDTH + KERB && T.kerb[c.i] > .5) { c.surf[k] = 1; mu = 1.12; }
    else if (T.street[c.i]) { c.surf[k] = 0; mu = 1.18; } // dusty asphalt beside the avenue
    else { c.surf[k] = 2; mu = .62; roll = .055; }
    mu *= T.grip * tf[k] * (f ? 1 : 1.045);
    const Fz = c.load[k]; mu *= clamp(1.05 - .05 * Fz / 2000, .8, 1.06);
    const V0 = Math.max(Math.abs(px), 3), sx = (c.w[k] * S.R - px) / V0 / KP, sy = py / V0 / AP[f ? 0 : 1], rho = Math.max(Math.hypot(sx, sy), 1e-4);
    const F0 = mu * Fz * shape(rho) / rho, Cx = F0 / KP, I = f ? 1.1 : 1.6 + (c.gear > 0 ? .012 * RATIO[c.gear - 1] ** 2 / 2 : 1);
    const D = I + dt * S.R * S.R * Cx / V0;
    const Td = f ? 0 : Tw + (k === 2 ? -lock : lock);
    let w = (I * c.w[k] + dt * (Td + S.R * Cx * px / V0)) / D;
    let Tb = brk * S.brakeT * gr * (f ? S.bias : 1 - S.bias) / 2;
    if (A.abs && sp > 5) { const lim = A.abs > 1 ? .085 : .12, over = clamp((-c.kap[k] - lim) / .06, 0, 1); if (over > .3 && brk > .1) absNow = 1; Tb *= 1 - .92 * over; }
    const dw = dt * Tb / D; w = Math.abs(w) <= dw ? 0 : w - Math.sign(w) * dw; c.w[k] = w; c.spinA[k] = (c.spinA[k] + w * dt) % 6283.18530718;
    let Fx = clamp(Cx * (w * S.R - px) / V0, -mu * Fz, mu * Fz), Fy = -F0 * sy;
    c.kap[k] = (w * S.R - px) / V0; c.slip[k] = rho;
    if (Yt) { // rubbing power, against what a clean lap averages on that axle
      const pw = (Math.abs(Fx * (w * S.R - px)) + Math.abs(Fy * py)) / (f ? RUB[0] : RUB[1]), P = Math.min(pw, 9);
      Yt.wear[k] += dt * P * wearRate(Yt.k, T.wet) * wearHeat(Yt.heat[k]) / (Yt.life * 88); Yt.heat[k] += dt / 26 * (.52 * sp / 52 + .6 * P - Yt.heat[k]);
    }
    // brake power aid: more stopping force for the same slip, so locking and turn-in feel unchanged
    if (Fx < 0 && px > 1) Fx *= 1 + ((A.brk || 1) - 1) * Math.min(1, brk * 4);
    Fx -= roll * Fz * clamp(px / 2, -1, 1);
    const bx = f ? Fx * cd - Fy * sd : Fx, by = f ? Fx * sd + Fy * cd : Fy;
    FX += bx; FY += by; MZ += lx * by - ly * bx;
  }
  c.wide = !inside; c.absOn += (absNow - c.absOn) * Math.min(1, dt * 20);
  if (sp > .01) { FX -= drag * u / sp; FY -= drag * v / sp; }
  FX -= 90 * clamp(u, -1, 1);
  const ax = FX / S.m, ay = FY / S.m, fl = Math.min(1, dt / .05);
  c.ax += (ax - c.ax) * fl; c.ay += (ay - c.ay) * fl;
  c.vx += (ax * cs - ay * sn) * dt; c.vy += (ax * sn + ay * cs) * dt;
  c.r += (MZ - 260 * c.r) / S.Iz * dt;
  c.x += c.vx * dt; c.y += c.vy * dt; c.h += c.r * dt;
  c.hit = Math.max(0, c.hit - dt * 3);
  hitWall(c, T, tnx, tny);
  if (sp < .15 && thr < .02) { c.vx *= .9; c.vy *= .9; c.r *= .9; }
  c.speed = sp; c.u = u; c.v = v;
}

const corners = c => { const cs = Math.cos(c.h), sn = Math.sin(c.h); return [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => [a * S.len * cs - b * S.wid * sn, a * S.len * sn + b * S.wid * cs]); };
function hitWall(c, T, nx, ny) {
  if (Math.abs(c.d) < 5.6) return; const zone = T.zone[c.i], lane = zone === 2 && c.d > 10.1, tx0 = T.TX[c.i], ty0 = T.TY[c.i], r0 = zone === 1 ? T.rel(c.s) : 0;
  for (const [ox, oy] of corners(c)) {
    const d = (c.x + ox - T.X[c.i]) * nx + (c.y + oy - T.Y[c.i]) * ny, side = d > 0 ? 0 : 1; let sg = -Math.sign(d), Nx = nx * sg, Ny = ny * sg, pen = Math.abs(d) - (side === 0 && (zone === 1 || lane) ? T.out[c.i] : T.wall[side][c.i]);
    if (lane && T.pit.wall - d > 0) { pen = T.pit.wall - d; Nx = nx; Ny = ny; } // the pit wall, from the lane side
    else if (zone === 1 && r0 < 0 && d > 9.6 && d < T.pit.wall) { const over = r0 + ox * tx0 + oy * ty0 - T.pit.a; if (over > 0) { pen = over; Nx = -tx0; Ny = -ty0; } } // its nose
    if (pen <= 0) continue; c.x += Nx * pen; c.y += Ny * pen;
    const vx = c.vx - c.r * oy, vy = c.vy + c.r * ox, vn = vx * Nx + vy * Ny; if (vn >= 0) continue;
    const rn = ox * Ny - oy * Nx, j = -(1.2) * vn / (1 / S.m + rn * rn / S.Iz), tx = -Ny, ty = Nx, vt = vx * tx + vy * ty, rt = ox * ty - oy * tx;
    const jt = clamp(-vt / (1 / S.m + rt * rt / S.Iz), -.18 * j, .18 * j);
    c.vx += (j * Nx + jt * tx) / S.m; c.vy += (j * Ny + jt * ty) / S.m; c.r += (rn * j + rt * jt) / S.Iz; c.r = clamp(c.r, -4, 4);
    c.hit = Math.min(1, Math.max(c.hit, -vn / 10));
  }
}
export function collide(a, b) {
  if (Math.hypot(a.x - b.x, a.y - b.y) > 6) return 0; let max = 0;
  for (const [p, o] of [[a, b], [b, a]]) {
    const cs = Math.cos(o.h), sn = Math.sin(o.h);
    for (const [ox, oy] of corners(p)) {
      const px = p.x + ox, py = p.y + oy, rx = px - o.x, ry = py - o.y, lx = rx * cs + ry * sn, ly = -rx * sn + ry * cs, ex = S.len - Math.abs(lx), ey = S.wid - Math.abs(ly);
      if (ex <= 0 || ey <= 0) continue;
      const side = ey < ex * .8, sx = Math.sign(lx) || 1, sy = Math.sign(ly) || 1, nx = side ? -sn * sy : cs * sx, ny = side ? cs * sy : sn * sx, pen = side ? ey : ex;
      p.x += nx * pen / 2; p.y += ny * pen / 2; o.x -= nx * pen / 2; o.y -= ny * pen / 2;
      const vx = p.vx - p.r * oy - (o.vx - o.r * ry), vy = p.vy + p.r * ox - (o.vy + o.r * rx), vn = vx * nx + vy * ny; if (vn >= 0) continue;
      const r1 = ox * ny - oy * nx, r2 = rx * ny - ry * nx, j = -1.15 * vn / (2 / S.m + (r1 * r1 + r2 * r2) / (S.Iz * 1.6));
      p.vx += j * nx / S.m; p.vy += j * ny / S.m; p.r += r1 * j / (S.Iz * 1.6); o.vx -= j * nx / S.m; o.vy -= j * ny / S.m; o.r -= r2 * j / (S.Iz * 1.6);
      max = Math.max(max, -vn); p.hit = o.hit = Math.min(1, Math.max(p.hit, -vn / 8));
    }
  }
  return max;
}

// Hole in the air behind another car: less drag, and a little less downforce.
export function slipstream(c, others) {
  let t = 0; const cs = Math.cos(c.h), sn = Math.sin(c.h);
  for (const o of others) { const dx = o.x - c.x, dy = o.y - c.y, f = dx * cs + dy * sn, l = Math.abs(-dx * sn + dy * cs); if (f > 4 && f < 150) t = Math.max(t, (1 - (f - 4) / 146) ** .8 * clamp(1.6 - l / (1.5 + f * .03), 0, 1) * clamp((o.speed - 25) / 25, 0, 1)); }
  c.tow = t;
}
