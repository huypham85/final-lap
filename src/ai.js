import { maxLatAcc } from './physics.js';
import { HALF_WIDTH, mod } from './track.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const LANES = [-5.4, -4.2, -3, -1.8, -.6, .6, 1.8, 3, 4.2, 5.4];
// Drives with the same tyres, engine and pedals as the player. Ten times a second it
// scores every lane across the road against the cars around it and takes the cheapest.
export function makeDriver(T, skill) {
  const wetP = T.speedProfile(skill), dryP = T.speedProfile(skill * 1.3); let off = 0, want = 0, stuck = 0, tick = Math.floor(skill * 1000) % 24, near = false, passing = false;
  const at = s => { const f = mod(s, T.length) / T.ds, i = Math.floor(f) % T.n; return wetP[i] + (dryP[i] - wetP[i]) * (T.grip - 1) / .3; };
  return function drive(c, others, dt) {
    const v = Math.max(c.speed || 0, 1), base = T.lineAt(c.s); let follow = 99, side = 0;
    let bend = 0; for (let j = 0; j < v; j += 8) bend = Math.max(bend, Math.abs(T.lineK[Math.floor(mod(c.s + j, T.length) / T.ds) % T.n])); const straight = bend < .0045; let open = 0; if (straight) for (; open < 400; open += 25) if (Math.abs(T.lineK[Math.floor(mod(c.s + open, T.length) / T.ds) % T.n]) > .006) break;
    const around = []; near = false;
    for (const o of others) {
      let gap = o.s - c.s; if (gap > T.length / 2) gap -= T.length; else if (gap < -T.length / 2) gap += T.length; if (gap < -16 || gap > 100) continue;
      const clos = v - (o.speed || 0), lat = o.d - c.d; around.push({ gap, clos, d: o.d, lat }); if (gap > 2 ? gap < 95 && Math.abs(lat) < 4 : gap < 0) near = true;
      if (gap > 3 && Math.abs(lat) < 2.25) { const room = Math.max(0, gap - 5.8); follow = Math.min(follow, Math.sqrt(o.speed * o.speed + 2 * (9 + .0024 * v * v) * T.grip * room) + (room > 2 ? .6 : -1.2)); }
      if (Math.abs(gap) < 6 && Math.abs(lat) < 2.4) side += (lat > 0 ? -1 : 1) * (2.4 - Math.abs(lat));
    }
    if (++tick % 24 === 0) {
      let best = 1e9, pick = base; const here = clamp(base + off, -5.6, 5.6);
      for (const L of [...LANES, base]) {
        let cost = Math.abs(L - base) * (straight ? .2 : .35) + Math.abs(L - here) * .16;
        for (const a of around) {
          const sep = Math.abs(L - a.d), over = clamp(1 - sep / 2.7, 0, 1);
          if (Math.abs(a.gap) < 6.8) { cost += over * 40; if ((a.d - c.d) * (L - c.d) > 0 && Math.abs(L - c.d) > Math.abs(a.d - c.d) - 1.4) cost += 40; }
          else if (a.gap > 0) { const reach = 18 + Math.max(0, a.clos) * 3.5; if (a.gap < reach && (a.clos > -2 || a.gap < 10)) cost += over * 22 * (1 - a.gap / reach); }
          else if (a.clos < -4) cost += over * 2;
        }
        if (cost < best) { best = cost; pick = L; }
      }
      want = pick - base; passing = Math.abs(want) > 1.2;
    }
    off += clamp(want - off, -4.2 * dt, 4.2 * dt);
    const Ld = 7 + v * .42, q = T.at(c.s + Ld, clamp(T.lineAt(c.s + Ld) + off + side * .5, -HALF_WIDTH + .9, HALF_WIDTH - .9));
    const dx = q.x - c.x, dy = q.y - c.y, ch = Math.cos(c.h), sh = Math.sin(c.h), ly = -dx * sh + dy * ch, L2 = dx * dx + dy * dy;
    const beta = v > 5 ? Math.atan2(c.v, Math.max(c.u, 1)) : 0, k = 2 * (ly * Math.cos(beta) - (dx * ch + dy * sh) * Math.sin(beta)) / L2;
    const x = k * v * v / (maxLatAcc(v) * T.grip); c.ctl.steer = clamp(x / .97, -1, 1);
    const vt = Math.min(at(c.s + v * .07) * (passing ? 1.04 : 1) * (1 - Math.min(.05, Math.abs(off) * .007)), follow), e = vt - v, use = clamp(1.25 - Math.abs(x), .15, 1);
    c.ctl.throttle = e > -.3 ? clamp(.25 + e * .5, 0, 1) * use : 0;
    c.ctl.brake = e < -.6 ? clamp(-e * .22, 0, 1) : 0;
    c.ctl.boost = straight && e > 1 && (near ? c.batt > .02 && open > 240 : c.batt > .75);
    stuck = v < 2 && c.ctl.throttle > .2 ? (c.stuck || 0) + dt : 0; c.stuck = stuck;
  };
}
