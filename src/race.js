import * as P from './physics.js'; import { broken, lapLoss, needsWork, newDamage } from './contact.js'; import { makeNeutral } from './neutral.js'; import { makeStewards } from './stewards.js'; import { makeDriver } from './ai.js'; import { mod } from './track.js'; import { KEYS, makeTyre, worn, wearRate, bestFor, plan, gripOf } from './tyres.js';
export const LEVELS = [['Easy', .64], ['Medium', .76], ['Hard', .88], ['Expert', .98]];
export const WEATHER = [['Dry', 'dry'], ['Light rain', 'light'], ['Heavy rain', 'heavy'], ['Changeable', 'change']];
const ease = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
// rain in the air and water on the road, for race progress p (0..1); the road lags the sky
// dir: 1 rain comes, -1 rain goes, 2 a shower on a dry day, -2 a dry spell on a wet one
export function weatherAt(kind, dir, p) {
  if (kind === 'dry') return { rain: 0, wet: 0 }; if (kind === 'light') return { rain: .35, wet: .5 }; if (kind === 'heavy') return { rain: 1, wet: 1 };
  if (dir === 2) return { rain: ease(.06, .2, p) * (1 - ease(.34, .48, p)), wet: ease(.1, .28, p) * (1 - ease(.4, .64, p)) };
  if (dir === -2) return { rain: 1 - ease(.06, .24, p) * (1 - ease(.56, .74, p)), wet: 1 - ease(.12, .42, p) * (1 - ease(.62, .86, p)) };
  return dir > 0 ? { rain: ease(.15, .5, p), wet: ease(.24, .8, p) } : { rain: 1 - ease(.12, .45, p), wet: 1 - ease(.2, .85, p) };
}
// how a changeable session goes: which way, and how much later than usual. A shower must leave time to change back to
// slicks: when it ended in the last third, rivals stayed out on wets until these were gone and slid off the dry road
// In fewer than five laps there is only room for one turn
export const front = (laps, dice = Math.random) => { const dir = [1, -1, 2, -2][Math.floor(dice() * (laps < 5 ? 2 : 4))]; return { dir, late: dice() * (Math.abs(dir) > 1 ? .07 : .2) }; };
// a field with a spread of pace, quickest at the front; the player starts last
export const fieldSkills = (level, n) => Array.from({ length: n }, (_, i) => level + (n > 1 ? .035 - .11 * i / (n - 1) : 0));
// how long a qualifying session lasts: time for two flying laps, a little more with a full field
export const qualiTime = (lap, n) => lap * (1.72 + .035 * n);
export function makeRace(T, { cars, laps, free, quali = null, damage = 0, safety = 1, luck = 0, wear = 1, limits: strict = 1, stewards = 1, next = false, tyre = 'auto', weather = 'heavy', dir = Math.random() < .5 ? 1 : -1, late = 0 }) { // cars: [{team, skill|null}] in grid order
  const R = { L: T.length, t: -1, phase: 'grid', lights: 0, wait: 0, laps, free, cars: [], best: null, events: [], impact: 0, q: quali, over: false, lapRef: T.speedProfile(.85).reduce((t, v) => t + T.ds / v, 0) }; // lapRef: a clean dry lap, in seconds
  // a timed session starts with the cars spread along the road and already rolling
  const room = quali ? Math.min(300, T.length * .5 / cars.length) : 16, prof = quali && T.speedProfile(.6), roll = s => quali ? Math.min(55, prof[Math.floor(mod(s, T.length) / T.ds) % T.n] * .92) : 45;
  R.cars = cars.map((d, i) => { const c = P.makeCar(); P.placeCar(c, T, free ? T.startS - 260 - i * room : T.startS - 10.9 - i * 8, free ? T.lineAt(T.startS - 260 - i * room) : i % 2 ? -2.8 : 2.8, free ? roll(T.startS - 260 - i * room) : 0); Object.assign(c, { start: d.tyre, team: d.team, id: i, up: { ...P.STOCK, ...d.up }, fixes: [], human: d.skill == null, who: d.who || 0, look: d.look, entry: d, qbest: null, bad: false, frail: [0, .5, 1][damage], dmg: damage ? newDamage() : null, bang: [], out: false, gone: false, stopT: 0, errs: !free && !quali, box: d.box ?? i % 11, stops: 0, pen: 0, fines: [], gridNext: 0, strikes: 0, off: false, back: 0, bump: -9, taste: Array.from({ length: 24 }, () => (Math.random() - .5) * 5), used: [], stints: [], svc: null, pit: { on: false, want: false, to: null, next: 'auto', auto: true, served: false, seen: false, side: 0 }, drive: makeDriver(T, d.skill ?? .85), dist: free ? -260 - i * room : -10.9 - i * 8, ps: c.s, lapT: [], lapStart: 0, sec: [], secN: 0, secStart: 0, secBest: [], marks: [], done: false, total: 0, wrong: 0, prev: null, body: { p: 0, r: 0, h: 0, vp: 0, vr: 0 } }); if (!c.human) c.assist = { tc: 2, abs: 2, steer: 1, auto: true }; return c; });
  R.cars.forEach(c => { c.rivals = R.cars.filter(o => o !== c); });
  if (free) { R.phase = 'race'; R.t = 0; } let react = R.cars.map(() => .16 + Math.random() * .16), hold = .8 + Math.random() * 1.6;
  R.secBest = [];
  // a dry race of three laps or more needs one change to another dry compound
  R.rule = !free && !!wear && weather === 'dry' && laps >= 3; R.wear = wear;
  let far = 0, turn = 0; R.weather = weather; R.dir = dir;
  const sky = () => { if (free) { const k = (Math.max(R.t, 0) / 300) % 2; far = k < 1 ? k : 2 - k; } else far = Math.max(far, ...R.cars.map(c => c.dist / (laps * T.length))); const r0 = R.sky?.rain; R.sky = weatherAt(weather, dir, far - late); T.setWet(R.sky.wet); const { rain: r } = R.sky, t = r > r0 && r > .03 ? 1 : r < r0 && r < .97 ? -1 : 0; if (t && t !== turn) { turn = t; R.events.push({ k: 'sky', up: t > 0 }); } }; sky(); let tick = 0;
  // --- tyres and strategy
  const span = free ? 12 : laps, at = R.at = { lap: R.lapRef, loss: T.venue.loss, rub: T.venue.rub }, setTyre = (c, k, heat) => { c.tyre = makeTyre(k, span, wear, heat, at); c.tyre.from = Math.max(0, c.dist); if (!c.used.includes(k)) c.used.push(k); c.stints.push(k); };
  // how hard this set has been used so far, next to a clean lap
  const hardOf = c => { const n = (c.dist - c.tyre.from) / T.length; return n > .6 && wear ? Math.max(.9, Math.min(1.5, worn(c.tyre) * c.tyre.life / n / wearRate(c.tyre.k, R.sky.wet))) : 1; };
  // forecast: carry on the way the road has been going over the last half lap
  let past = []; const wetIn = n => { if (weather !== 'change' || past.length < 2) return R.sky.wet; const a = past[0], b = past[past.length - 1]; return Math.max(0, Math.min(1, b.w + (b.w - a.w) / Math.max(.2, b.p - a.p) * Math.min(n, 2.5))); };
  const needStop = c => R.rule && new Set(c.used).size < 2;
  R.advise = c => { const left = Math.max(1, laps - Math.max(0, c.dist) / T.length); return free ? { stop: null, to: bestFor(R.sky.wet) } : plan({ tyre: c.tyre, left, at, hard: hardOf(c), laps: span, mode: wear, wetAt: wetIn, mustStop: needStop(c), used: c.used, bias: c.human ? undefined : n => c.taste[(c.lapT.length + n) % 24] }); };
  R.mustStop = needStop;
  // every penalty is noted with its reason, so the result can explain it
  R.fine = (c, t, why) => { c.pen += t; c.fines.push({ t, why, lap: Math.min(laps, Math.max(1, c.lapT.length + (c.done ? 0 : 1))) }); };
  R.nextFor = c => { if (c.pit.next !== 'auto') return c.pit.next; const left = Math.max(1, laps - c.dist / T.length); let best = 1e9, pick = 'S'; for (const k of KEYS) { if (needStop(c) && c.used.includes(k)) continue; const p = free ? 1 - gripOf(k, R.sky.wet) : plan({ tyre: makeTyre(k, span, wear, .8, at), at, left, laps: span, mode: wear, wetAt: wetIn }).cost; if (p < best - .01) { best = p; pick = k; } } return pick; };
  R.cars.forEach(c => { let k = c.start || tyre; if (!c.start && (!c.human || k === 'auto')) { const w = R.sky.wet; k = bestFor(w); if (!free && laps > 2 && w < .15) { let best = 1e9; for (const j of ['S', 'M', 'H']) { const p = plan({ tyre: makeTyre(j, span, wear, .8, at), at, left: laps, laps: span, mustStop: R.rule, used: [j], mode: wear, wetAt: () => w }).cost + (c.human ? 0 : (Math.random() - .5) * 7); if (p < best) { best = p; k = j; } } } } setTyre(c, k, quali ? 1 : .85); });
  // a team has one box: while the other car stands in it, wait behind
  R.queue = c => c.rivals.some(o => o.box === c.box && !o.out && (o.svc || (o.pit.on && !o.pit.served && o.dist > c.dist)));
  // too fast and too close to slow down for the way in: that chance has gone, the next one is a lap away
  const tooLate = (c, r) => r > T.pit.r0 + 25 || c.speed ** 2 - 21.7 ** 2 > 2 * 22 * T.grip * c.tg * Math.max(1, T.pit.lim0 - 4 - r);
  R.pitLate = c => { const r = T.rel(c.s); return r > -1200 && r < 0 && tooLate(c, r); };
  function pitStep(c, dt) {
    const p = c.pit, r = T.rel(c.s), z = T.zone[c.i], b = T.pit.boxAt(c.box), auto = !c.human || p.auto || c.done;
    // the crew chief decides once a lap, well before the way in
    if (!c.human && !c.done && !free && !p.on) { if (r > -900 && r < -700 && c.dist > 0 && !p.seen) { p.seen = true; const a = R.advise(c); p.want = a.stop === 0 || needsWork(c) && c.lapT.length < laps - 1 || (R.neutral?.kind === 'sc' && a.stop != null && Math.random() < .75); if (p.want) p.to = a.to; } else if (needsWork(c) && !p.want && c.dist > 0 && c.lapT.length < laps - 1) { p.want = true; p.to = null; } if (r > 0) p.seen = false; }
    if (!p.on && !c.done) {
      // a fast approach has to brake for the lane before the way in even begins
      const v0 = 21.7 ** 2 + 16 * T.grip * c.tg * (T.pit.lim0 - 4 - T.pit.r0), into = p.want && r > T.pit.r0 - Math.max(0, c.speed ** 2 - v0) / (16 * T.grip * c.tg) - 10 && !tooLate(c, r) && c.u > 3, there = z === 2 && T.pd(c.d) > 10.1;
      if (into || there) { Object.assign(p, { on: true, served: false, t0: R.t, fined: false }); if (c.human) { p.auto = p.want; p.to = R.nextFor(c); } else p.to ??= R.nextFor(c); if (quali) { p.was = c.outLap; c.outLap = true; } R.events.push({ k: 'pitin', c }); }
    }
    // slid past the way in and now beside the pit wall on the track: give the wheel back and keep the call for the next lap
    if (p.on && !p.served && z === 2 && T.pd(c.d) < 9.9) { Object.assign(p, { on: false, want: true, slow: 0 }); if (quali) c.outLap = p.was; R.events.push({ k: 'pitmiss', c }); }
    c.limit = p.on && r > T.pit.lim0 && r < T.pit.lim1 && T.pd(c.d) > 9 ? T.pit.speed : 0;
    if (!p.on) return;
    if (c.limit && c.human && !p.auto && !p.fined && c.speed > T.pit.speed + 1.6 && r < T.pit.lim0 + 12) { p.fined = true; R.fine(c, 5, 'Speeding in the pit lane'); R.events.push({ k: 'pen', c, t: 5, why: 'Speeding in the pit lane' }); }
    const queue = !p.served && R.queue(c); if (!p.served && !queue && c.speed < 1 && Math.abs(r - b) < (auto ? 7 : 2.6) && Math.abs(T.pd(c.d) - T.pit.box) < (auto ? 3.5 : 1.9)) { p.served = true; c.svc = { from: c.tyre.k, t: 0, a: 0, ...repair(c), dur: 2.1 - c.up.box * .1 + Math.random() * (.9 - c.up.box * .15) + (Math.random() < .07 - .023 * c.up.box ? 1.6 : 0), k: 0 }; R.events.push({ k: 'box', c }); }
    // spun on the way in or out and facing a wall: put it back in the lane, once there is room
    if (auto && !c.svc && !queue) { p.jam = c.speed < 1 && Math.abs(r - b) > 7 ? (p.jam || 0) + dt : 0; const at = p.jam > 2.5 ? [0, 3, 6, 9, 12, 15, 18].find(q => (p.jam > 6 || !q) && c.rivals.every(o => o.gone || Math.abs(T.rel(o.s) - r - q) > (p.jam > 6 ? 6 : 9) || T.pd(o.d) > 17.8)) : undefined; if (at !== undefined) { P.placeCar(c, T, c.s + at, T.pd(T.pit.path(r + at)), 0); c.ps = c.s; c.wrong = 0; p.jam = 0; } }
    // knocked past the box: drive on and try again next lap
    if (auto && !p.served && z === 2) { p.slow = c.speed < 1 && !queue ? (p.slow || 0) + dt : 0; if (p.slow > 3) p.served = p.missed = true; }
    if (r > T.pit.r1 - 4 || (r > T.pit.b && T.pd(c.d) < 7) || (!z && (r > 0 || r < T.pit.r0 - 450))) { R.events.push({ k: 'pitout', c, stop: p.served && !p.missed }); Object.assign(p, { on: false, want: !!p.missed && (free || c.lapT.length < laps - 1), to: p.missed ? p.to : null, missed: false, slow: 0, jam: 0 }); }
  }
  // a new nose takes three to four seconds, a rear wing five to six; the wheels wait for them. A nose that is only
  // scratched stays on when changing it would cost more time than it wins back before the flag
  function repair(c) {
    const d = c.dmg, w = d ? d.wing[0] + d.wing[1] : 0, left = laps - Math.max(0, c.dist) / T.length, nose = w > .5 || (w > .12 && (free || lapLoss({ ...newDamage(), wing: d.wing }) * R.lapRef * left > 3.5 * c.up.fix)), rear = !!d && d.rear > .3;
    return { nose, rear, work: c.up.fix * ((nose ? 3 + Math.random() : 0) + (rear ? 5 + Math.random() * 1.5 : 0)) };
  }
  // track limits: three warnings, then 5 s each time all four wheels go over the white line.
  // One trip counts once, until the car has been back for a second; being knocked off is forgiven.
  function limits(c, dt) {
    if (c.outLap || (free && !quali) || !strict || c.done || c.out || c.pit.on) return;
    if (!c.wide) { c.back += dt; if (c.back > 1) c.off = false; return; }
    c.back = 0; if (c.off || c.speed < 12) return; c.off = true; if (R.t - c.bump < 2.5) return;
    if (quali) { if (!c.bad && c.dist >= 0) { c.bad = true; R.events.push({ k: 'bad', c }); } return; }
    if (++c.strikes <= 3) R.events.push({ k: 'limit', c, n: c.strikes }); else { R.fine(c, 5, 'Track limits'); R.events.push({ k: 'pen', c, t: 5, why: 'Track limits' }); }
  }
  // the car is on its jacks: nothing moves until the last wheel is on and the lane is clear
  function service(c, dt) {
    const s = c.svc, half = s.dur * .5; s.t += dt; s.a = s.t < half ? s.t : Math.max(half, s.t - s.work); Object.assign(c, { vx: 0, vy: 0, r: 0, speed: 0, u: 0, v: 0, ax: 0, ay: 0, gear: 1, throttle: 0, brake: 1, rpm: c.rpm + (5200 - c.rpm) * Math.min(1, dt * 4), w: [0, 0, 0, 0] });
    if (!s.k && s.a > half) { s.k = 1; setTyre(c, c.pit.to, .72); c.stops++; if (c.dmg) { c.dmg.flat.fill(0); if (s.nose) { c.fixes.push('nose'); c.dmg.wing.fill(0); } if (s.rear) { c.fixes.push('rear'); c.dmg.rear = 0; } c.dmg.sus = c.dmg.sus.map(v => v * .5); } }
    if (s.a < s.dur) return; const r = T.rel(c.s); if (s.t < s.dur + s.work + 6 && c.rivals.some(o => { const g = T.rel(o.s) - r; const theirs = T.pit.boxAt(o.box) - r; return T.pd(o.d) > 11 && T.pd(o.d) < 17.8 && o.speed > 2 && g > -48 && g < 8 && !(o.pit.on && !o.pit.served && theirs < -2 && g < theirs); })) return;
    c.svc = null; c.fresh = quali ? .001 : 0; R.events.push({ k: 'go4', c, t: s.t });
  }
  // Qualifying: a lap spent coming in and going out again would cost most of the session. So once it has pulled away
  // from its box the car is put back on the road, rolling, ahead of the line: where the session itself starts.
  function rejoin(c, dt) {
    c.fresh += dt; const r = T.rel(c.s); if (c.fresh < 1.6 && r < T.pit.b - 20) return;
    const need = (q, wide) => c.rivals.every(o => { if (o.gone || T.zone[o.i] && T.pd(o.d) > 10.1) return true; const g = mod(o.s - T.startS + q + T.length / 2, T.length) - T.length / 2; return g > 45 * wide || g < -160 * wide; }), at = [1, .6, .3].flatMap(w => Array.from({ length: 14 }, (_, i) => 260 + i * 30).filter(q => need(q, w)).slice(0, 1))[0] ?? 260;
    const line = Math.round((c.dist - r) / T.length); P.placeCar(c, T, T.startS - at, T.lineAt(T.startS - at), roll(T.startS - at)); c.ps = c.s; c.wrong = c.fresh = 0; c.dist = line * T.length - at; c.goal = line * T.length; c.secN = Math.max(0, line * 3 - 1); c.outLap = true;
    Object.assign(c.pit, { on: false, want: false, to: null, served: false, slow: 0, jam: 0 }); c.limit = 0; R.events.push({ k: 'rejoin', c });
  }
  // carried on without any tread: the carcass gives way
  function burst(c) { const { wear: w, burst: b } = c.tyre; if (c.dmg.flat.some(f => f)) return; for (let k = 0; k < 4; k++) if (w[k] > b) { c.dmg.flat[k] = 1; R.events.push({ k: 'burst', c, i: k }); return; } }
  // a broken car coasts to the edge of the road and waits for the marshals
  function limp(c, dt) {
    const q = c.d < 0 ? -1 : 1, to = q * (T.edge(c.s, q) - 2.4), a = Math.atan2(Math.sin(c.h - Math.atan2(T.TY[c.i], T.TX[c.i])), Math.cos(c.h - Math.atan2(T.TY[c.i], T.TX[c.i])));
    c.ctl.throttle = 0; c.ctl.boost = false; c.ctl.brake = c.speed < 2 ? .25 : c.speed > 25 ? .5 : Math.abs(to - c.d) < 1.5 || c.speed < 6 ? .4 : .08; c.ctl.steer = Math.max(-1, Math.min(1, (to - c.d) * .16 - a * 2.4));
    if (c.gear < 0) { c.ctl.brake = 0; c.ctl.throttle = c.speed > .3 ? .3 : 0; } // it was reversing when it broke: in that gear the brake drives it backwards
    c.stopT = c.speed < .4 ? c.stopT + dt : 0; if (free && !quali) { if (c.stopT > 5) R.reset(c); return; } if (c.stopT > (R.neutral ? 15 : 9)) { c.gone = true; c.d = 99; c.speed = 0; R.hazard = R.cars.filter(o => o.out && !o.gone); R.events.push({ k: 'clear', c }); }
  }
  R.hazard = [];
  R.retire = (c, why) => { if (c.out || c.done) return; c.out = true; c.why = why; c.svc = null; c.limit = 0; Object.assign(c.pit, { on: false, want: false }); if (c.kept) { c.assist = c.kept; c.kept = null; } R.hazard = R.cars.filter(o => o.out && !o.gone); R.events.push({ k: 'out', c, why }); if (safety && !free) N.call(c); };
  const N = makeNeutral(T, R, laps), J = stewards && (!free || quali) && cars.length > 1 ? makeStewards(T, R, { quali: !!quali, next }) : null; R.stewards = J;
  // now and then a rival's engine gives up
  const weak = cars.length > 3 && !free && laps > 1 && Math.random() < luck ? R.cars.filter(c => !c.human) : []; let fail = weak.length ? { c: weak[Math.floor(Math.random() * weak.length)], at: T.length * (.25 + Math.random() * (laps - 1.2)) } : null;
  // qualifying: a lap begun before the flag may be finished; after it the car is done and heads for the garage
  const flag = c => { c.done = true; R.events.push({ k: 'flag', c }); };
  function timed(c, dt) {
    if (c.done) { c.away = (c.away || 0) + dt; if (c.away > 9 && !c.human) { c.gone = true; c.d = 99; c.speed = 0; } return; }
    if (c.out) return; c.goal ??= T.length; if (c.outLap) { if (c.dist >= c.goal) { c.goal += T.length; c.lapStart = R.t; c.bad = false; if (!c.pit.on) { c.outLap = false; R.events.push({ k: 'timing', c }); } } else if (R.t >= quali.len) flag(c); return; }
    if (c.dist >= c.goal) {
      c.goal += T.length;
      const t = R.t - c.lapStart, bad = c.bad; c.lapT.push(t); c.tyre.age++; c.lapStart = R.t; c.bad = false; const f = !bad && (!R.best || t < R.best.t), own = !bad && (!c.qbest || t < c.qbest); if (f) R.best = { t, c }; if (own) c.qbest = t; R.events.push({ k: 'lap', c, t, fastest: f, own, bad }); if (R.t >= quali.len) c.done = true;
    } else if (c.dist < 0 && R.t >= quali.len) flag(c);
  }
  R.step = dt => { if (weather === 'change' && ++tick % 24 === 0) { sky(); if (!free) { const p = far * laps; if (!past.length || p > past[past.length - 1].p + .02) past.push({ p, w: R.sky.wet }); while (past.length && past[0].p < p - .5) past.shift(); } }
    const go = R.phase !== 'grid';
    if (!go) { R.wait += dt; const n = Math.min(5, Math.floor((R.wait - 1.2) / .85) + 1); if (n > R.lights) { R.lights = n; R.events.push({ k: 'light', n }); } if (R.wait > 1.2 + 4 * .85 + hold) { R.phase = 'race'; R.t = 0; R.lights = 0; R.events.push({ k: 'go' }); } }
    else R.t += dt;
    for (const c of R.cars) {
      if (c.gone) continue; if (R.hazard.length) c.caution = R.hazard.some(o => o !== c && mod(o.s - c.s, T.length) < 220); else c.caution = false;
      if (c.out) limp(c, dt); else if (!c.human || c.done || (c.pit.on && c.pit.auto)) { if (go && R.t > react[c.id]) c.drive(c, c.rivals, dt); else { c.ctl.throttle = c.ctl.brake = c.ctl.steer = 0; } if (c.done) { c.ctl.throttle = Math.min(c.ctl.throttle, c.speed > 45 ? 0 : .5); c.ctl.boost = false; } if (c.stuck > 1) c.jam = (c.jam || 0) + dt; else if (c.speed > 8) c.jam = 0; if (c.jam > 15) { c.jam = c.stuck = 0; if (c.done || free) R.reset(c); else R.retire(c, 'Stuck'); } }
      P.slipstream(c, c.rivals);
      if (!go) { c.rpm = 4000 + 5000 * c.ctl.throttle; c.throttle = c.ctl.throttle; continue; }
      if (c.svc) { service(c, dt); c.hit = 0; continue; }
      if (c.human) { const hold = c.pit.on && c.pit.auto; if (hold && !c.kept) { c.kept = c.assist; c.assist = { tc: 2, abs: 2, steer: 1, auto: true, brk: 1 }; } else if (!hold && c.kept) { c.assist = c.kept; c.kept = null; } }
      if (c.gone) continue; const h0 = c.hit; P.stepCar(c, T, dt); if (wear && c.dmg && !c.done && !c.out) burst(c); if (!c.out) { pitStep(c, dt); if (c.fresh) { if (c.done) c.fresh = 0; else rejoin(c, dt); } } if (c.hold && c.human && !c.limit && !c.done) c.limit = c.hold.v; limits(c, dt); if (c.bang.length) { for (const b of c.bang) R.events.push({ k: 'crash', c, ...b }); c.bang.length = 0; if (broken(c)) R.retire(c, 'Suspension'); } if (c.hit > h0 + .08) R.events.push({ k: 'hit', c, p: c.hit });
      let e = c.s - c.ps; if (e > T.length / 2) e -= T.length; if (e < -T.length / 2) e += T.length; c.ps = c.s; c.dist += e;
      const along = c.vx * T.TX[c.i] + c.vy * T.TY[c.i]; c.wrong = along < -4 ? c.wrong + dt : 0;
      const mk = Math.floor(c.dist / 10); if (mk >= 0 && c.marks[mk] === undefined) c.marks[mk] = R.t;
      const L = c.lapT.length; if (c.lapStart0 === undefined && c.dist >= 0) { c.lapStart0 = 1; c.lapStart = free ? R.t : 0; }
      while (!c.done && !c.out && c.dist >= 0 && c.dist >= (c.secN + 1) * T.length / 3) {
        const k = c.secN % 3, none = c.outLap, t = R.t - (c.secN ? c.secStart : c.lapStart), rank = !R.secBest[k] || t <= R.secBest[k] ? 'best' : !c.secBest[k] || t <= c.secBest[k] ? 'own' : 'slow';
        if (none) { c.sec = []; c.secN++; c.secStart = R.t; continue; }
        if (k === 0) c.sec = []; c.sec[k] = { t, rank }; R.secBest[k] = Math.min(t, R.secBest[k] ?? 1e9); c.secBest[k] = Math.min(t, c.secBest[k] ?? 1e9); c.secN++; c.secStart = R.t;
      }
      if (quali) timed(c, dt); else if (!c.done && !c.out && c.dist >= (L + 1) * T.length) { const lt = R.t - c.lapStart; c.lapT.push(lt); c.tyre.age++; c.lapStart = R.t; const f = !R.best || lt < R.best.t; if (f) R.best = { t: lt, c }; R.events.push({ k: 'lap', c, t: lt, fastest: f }); if (!free && c.lapT.length >= laps) { c.done = true; if (needStop(c)) { R.fine(c, 30, 'No tyre change'); R.events.push({ k: 'pen', c, t: 30, why: 'No tyre change' }); } J?.settle(c); c.total = R.t + c.pen; R.events.push({ k: 'finish', c }); }
        else if (!free && c.lapT.length === laps - 1 && !c.pit.on) c.pit.want = false; /* a stop still waiting has no lap left to happen on */ }
    }
    if (fail && fail.c.dist > fail.at) { const { c } = fail; if (c.out || c.done) fail = null; else if (!c.pit.on) { fail = null; R.retire(c, 'Engine'); } }
    if (R.neutral) N.step(dt); if (J && go) { J.note(); J.step(); }
    if (quali && !R.over && R.cars.every(c => c.done || c.out)) { R.over = true; R.events.push({ k: 'over' }); }
    for (let i = 0; i < R.cars.length; i++) for (let j = i + 1; j < R.cars.length; j++) { if (T.apart(R.cars[i].i, R.cars[j].i)) continue; const v = P.collide(R.cars[i], R.cars[j]); if (v > .6) { R.cars[i].bump = R.cars[j].bump = R.t; R.events.push({ k: 'hit', c: R.cars[i], o: R.cars[j], p: Math.min(1, v / 8) }); J?.contact(R.cars[i], R.cars[j], v); } }
  };
  R.order = () => [...R.cars].sort((a, b) => quali ? (a.qbest || 1e6 + a.id) - (b.qbest || 1e6 + b.id) : a.out !== b.out ? a.out - b.out : a.done && b.done ? a.total - b.total : a.done ? -1 : b.done ? 1 : b.dist - a.dist);
  R.gap = (lead, c) => { if (lead.done && c.done) return c.total - lead.total; const k = Math.floor(c.dist / 10); if (k < 1 || lead.marks[k] === undefined) return 0; const f = c.marks[k] ?? R.t; return Math.max(0, f - lead.marks[k]); };
  R.lapOf = c => Math.max(1, Math.min(laps, Math.floor(c.dist / T.length) + 1));
  // in free practice it also brings a new car to a driver whose own is wrecked
  R.reset = c => { if (c.out) { if (!free || quali) return; Object.assign(c, { out: false, gone: false, why: null, stopT: 0, stuck: 0, jam: 0 }); R.hazard = R.cars.filter(o => o.out && !o.gone); } if (free && !quali && c.dmg) c.dmg = newDamage(); if (T.zone[c.i] === 2 && T.pd(c.d) > 10.1) { P.placeCar(c, T, c.s, T.pd(T.pit.lane), 0); c.ps = c.s; c.wrong = 0; return; } const l = T.lineAt(c.s), close = c.rivals.filter(o => Math.abs(mod(o.s - c.s + T.length / 2, T.length) - T.length / 2) < 13); let d = l, room = -1; for (const z of [l, -4.5, 0, 4.5]) { const r = Math.min(9, ...close.map(o => Math.abs(o.d - z))); if (r > room + .5) { room = r; d = z; } } P.placeCar(c, T, c.s, d, 0); c.ps = c.s; c.wrong = 0; };
  return R;
}
