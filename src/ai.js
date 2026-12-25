import { maxLatAcc } from './physics.js';
import { HALF_WIDTH, mod } from './track.js'; import { COMP } from './tyres.js';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const LANES = [-5.4, -4.2, -3, -1.8, -.6, .6, 1.8, 3, 4.2, 5.4];
// Drives with the same tyres, engine and pedals as the player. Ten times a second it
// scores every lane across the road against the cars around it and takes the cheapest.
export function makeDriver(T, skill) {
  const wetP = T.speedProfile(skill), dryP = T.speedProfile(skill * 1.3); let off = 0, want = 0, stuck = 0, back = 0, tries = 0, tick = Math.floor(skill * 1000) % 24, near = false, passing = false;
  const at = s => { const f = mod(s, T.length) / T.ds, i = Math.floor(f) % T.n; return wetP[i] + (dryP[i] - wetP[i]) * (T.grip - 1) / .3; };
  // more downforce: more speed in the bend; better brakes: the braking point moves up. And slower on tyres with less grip, except where the engine is the limit
  const pace = (c, s) => { const U = c.up, late = U && U.brake > 1 ? (U.brake - 1) * 35 : 0; let v = at(s); if (late) { const w = at(s - late); if (w > v && v < 80) v = Math.min(w, v * 1.06); } v *= (U && U.down > 1 ? 1 + (U.down - 1) * .4 * clamp((92 - v) / 14, 0, 1) * clamp(v / 50, .2, 1) : 1) * (c.caution ? .8 : 1); return v * (1 - (1 - Math.sqrt(c.tg) * (c.tyre && COMP[c.tyre.k].slick ? 1 - .1 * T.wet : 1)) * clamp((92 - v) / 14, 0, 1)); };
  // little grip also means a long braking distance: start slowing for what comes next
  const early = (c, v) => { let m = 99; const k = 26 * T.grip * c.tg; for (let d = 25; d < v * 2.6; d += 25) m = Math.min(m, Math.sqrt(pace(c, c.s + d) ** 2 + 2 * k * (.45 + .55 * Math.min(1, (v / 60) ** 2)) * d)); return m; };
  const steerTo = (c, x, y, v) => {
    const dx = x - c.x, dy = y - c.y, ch = Math.cos(c.h), sh = Math.sin(c.h), ly = -dx * sh + dy * ch, L2 = dx * dx + dy * dy;
    const beta = v > 5 ? Math.atan2(c.v, Math.max(c.u, 1)) : 0, k = 2 * (ly * Math.cos(beta) - (dx * ch + dy * sh) * Math.sin(beta)) / L2, a = k * v * v / (maxLatAcc(v) * T.grip * c.tg); c.ctl.steer = clamp(a / .97, -1, 1); return a; };
  // now and then a driver asks too much of the car and runs wide out of a corner; some do it more often than others, and after three warnings they take care
  const loose = .006 + .028 * Math.random() ** 2, curve = s => T.lineK[Math.floor(mod(s, T.length) / T.ds) % T.n]; let slip = null, bent = false;
  function runWide(c, v, beside) {
    const k = curve(c.s), end = Math.abs(k) > .007 && Math.abs(curve(c.s + 26)) < .0045, q = -Math.sign(k);
    if (end && !bent && !slip && c.errs && !c.pit.want && c.dist > T.length * .4 && !c.hold && !c.caution && !beside(q) && T.edge(c.s + 30, q) > 9 && T.edge(c.s + 60, q) > 9 && Math.random() < loose * (1.7 - skill) * (1 + .4 * T.wet) * (near ? 1.4 : 1) * (c.strikes > 2 ? .4 : 1)) slip = { s: c.s, q, L: 45 + v * 1.1 };
    bent = end; if (slip && (mod(c.s - slip.s, T.length) > slip.L || beside(slip.q))) slip = null;
  }
  // Through the pit lane: in off the last corner, down to the limit, into the box, out again.
  const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, G = T.pit;
  function pitDrive(c, others) {
    const r = T.rel(c.s), v = Math.max(c.speed, 1), b = G.boxAt(c.box), stop = c.pit.to && !c.pit.served;
    const path = q => { const p = G.path(q); return stop || q < b ? c.pit.to ? p + (G.box - p) * sm(b - 30, b - 5, q) : p : c.pit.to ? p + (G.box - p) * (1 - sm(b + 3, b + 26, q)) : p; };
    const Ld = 4.5 + v * .4, q = T.at(c.s + Ld, T.pd(path(r + Ld))); steerTo(c, q.x, q.y, v);
    let vt = Math.min(r > G.lim1 ? 60 : Math.sqrt(21.7 ** 2 + 2 * 8 * T.grip * c.tg * Math.max(0, G.lim0 - 4 - r)), r < G.a || r > G.b ? pace(c, c.s + v * .07) : 99);
    if (stop) vt = Math.min(vt, r > b - .15 ? 0 : Math.sqrt(2 * 4.2 * (b - r)));
    for (const o of others) { if (o.gone) continue; const gap = T.rel(o.s) - r, lat = Math.abs(o.d - c.d); const od = T.pd(o.d), cd = T.pd(c.d), joins = od > 12 && od < 17.8 && o.speed > .5 && cd > 11 && cd < 15 && gap > 4;
      if (gap > 0 && gap < 9 && lat < 5 && o.pit?.on && o.speed > 3 && od < 17.5 && cd < 17.5) vt = Math.min(vt, o.speed * .85); // two go in side by side: the one behind drops back, single file from here
      if (gap > 2 && gap < 60 && lat < (joins ? 4.4 : 2.1) && (r > G.a || gap < 25)) vt = Math.min(vt, gap < 7 ? Math.max(0, o.speed - (7 - gap) * 1.5) : Math.sqrt(o.speed * o.speed + 2 * 5 * Math.max(0, gap - 7.5))); } // too close: drop back, never push
    const e = vt - v; c.ctl.throttle = e > -.2 ? clamp(.2 + e * .35, 0, r > G.lim1 ? .9 : .6) : 0; c.ctl.brake = e < -.4 || vt === 0 ? clamp(-e * .22 + (vt === 0 ? .2 : 0), 0, 1) : 0; c.ctl.boost = false;
    c.stuck = 0; slip = null; off = T.pd(clamp(T.pd(c.d), -5, 5.4)) - T.lineAt(c.s); want = off;
  }
  return function drive(c, others, dt) {
    if (c.pit?.on) return pitDrive(c, others);
    const v = Math.max(c.speed || 0, 1), base = T.lineAt(c.s); const slide = c.vy * T.TX[c.i] - c.vx * T.TY[c.i]; let follow = 99, lo = -9, hi = 9, tight = false;
    let bend = 0; for (let j = 0; j < v; j += 8) bend = Math.max(bend, Math.abs(T.lineK[Math.floor(mod(c.s + j, T.length) / T.ds) % T.n])); const straight = bend < .0045; let open = 0; if (straight) for (; open < 400; open += 25) if (Math.abs(T.lineK[Math.floor(mod(c.s + open, T.length) / T.ds) % T.n]) > .006) break;
    const around = []; near = false;
    for (const o of others) {
      if (o.gone) continue; let gap = o.s - c.s; if (gap > T.length / 2) gap -= T.length; else if (gap < -T.length / 2) gap += T.length; if (gap < -16 || gap > 100) continue;
      const clos = v - (o.speed || 0), lat = o.d - c.d, drift = clamp((o.vy * T.TX[o.i] - o.vx * T.TY[o.i]) || 0, -5, 5), next = lat + drift * .45 - slide * .2; if (!c.hold || c.hold.pass || o.speed < 6 || Math.abs(gap) < 6.8) around.push({ gap, clos, d: o.d, lat }); if (gap > 2 ? gap < 95 && Math.abs(lat) < 4 : gap < 0) near = true;
      if (gap > 3 && (Math.abs(lat) < 2.25)) { const room = Math.max(0, gap - (bend > .006 ? 6.6 : 6)); follow = Math.min(follow, Math.sqrt(o.speed * o.speed + 2 * (bend > .006 ? .7 : 1) * (9 + .0024 * v * v) * T.grip * room) + (room > 2 ? .4 : -1.5)); }
      // side by side: leave the other car its width of road, and when there is no room for both, the one behind lifts
      if (Math.abs(gap) < 7.5 && !c.done) { const r = lat > 0, w = clamp(o.d + drift * .45, -5.6, 5.6); tight = true; if (r) hi = Math.min(hi, w - 2.55 - clamp(slide * .3, 0, 1.6)); else lo = Math.max(lo, w + 2.55 + clamp(-slide * .3, 0, 1.6)); // the faster it slides over, the sooner it straightens up
        if (gap > 2 && (Math.abs(next) < 1.9 && Math.abs(lat) < 2.4 || (r ? hi < -5.4 : lo > 5.4))) follow = Math.min(follow, Math.max(6, o.speed - 1.5 - gap * .15)); }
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
    runWide(c, v, q => around.some(a => Math.abs(a.gap) < 14 && a.lat * q > -1));
    const Ld = 7 + v * .42; let to = clamp(T.lineAt(c.s + Ld) + off, -HALF_WIDTH + .9, HALF_WIDTH - .9);
    if (lo > hi) lo = hi = (lo + hi) / 2; to = clamp(clamp(to, lo, hi), -HALF_WIDTH + .9, HALF_WIDTH - .9);
    if (slip) { const f = mod(c.s + Ld - slip.s, T.length) / slip.L, w = sm(.05, .5, f) * (1 - sm(.85, 1.3, f)); to += (slip.q * Math.min(8.3, T.edge(c.s + Ld, slip.q) - 1.35) - to) * w; }
    const q = T.at(c.s + Ld, to);
    const x = steerTo(c, q.x, q.y, v);
    // behind the safety car: keep to the set speed and a steady gap to the car in front
    if (c.hold) { follow = Math.min(follow, c.hold.v); const a = c.hold.ahead; if (a && !c.hold.pass) follow = Math.min(follow, Math.max(0, a.speed + (c.hold.gap - (a.sc ? 13 + v * .3 : 9 + v * .22)) * .35)); }
    const vt = Math.min(c.tg < .86 ? early(c, v) : 99, pace(c, c.s + v * .07) * (passing ? 1.06 : 1) * (1 - Math.min(tight && !straight ? .06 : .05, Math.abs(off) * (tight && !straight ? .01 : .007))), follow), e = vt - v, use = clamp(1.25 - Math.abs(x), .15, 1);
    c.ctl.throttle = e > -.3 ? clamp(.25 + e * .5, 0, 1) * use : 0;
    c.ctl.brake = e < -.6 ? clamp(-e * .22, 0, 1) : 0;
    c.ctl.boost = !c.hold && straight && e > 1 && (near ? c.batt > .02 && open > 240 : c.batt > .75);
    // nose against a wall or another car: back away, a little further each time, turning the nose towards the road
    if (v > 12) tries = 0; if (stuck > 1.1 && !back && !others.some(o => { const g = mod(o.s - c.s + T.length / 2, T.length) - T.length / 2; return !o.gone && g < -5 && g > -11 && Math.abs(o.d - c.d) < 2.4; })) back = 1.4 + .5 * Math.min(4, tries++);
    if (back) { back = Math.max(0, back - dt); const a = c.h - Math.atan2(T.TY[c.i], T.TX[c.i]); c.ctl.throttle = 0; c.ctl.boost = false; c.ctl.brake = c.u < -5 ? 0 : .6; c.ctl.steer = clamp(Math.atan2(Math.sin(a), Math.cos(a)) * 1.5, -1, 1); }
    stuck = v < 2 && (c.ctl.throttle > .2 || back) ? (c.stuck || 0) + dt : 0; c.stuck = stuck;
  };
}
