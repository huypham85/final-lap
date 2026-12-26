// The stewards: they watch every contact between two cars, work out who caused it from the last second before it,
// wait to see what it cost, and then decide. They only read the cars; the crash itself is contact.js.
import { mod } from './track.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const HIT = 'Causing a collision with #'; // # is the other car
const LOOK = 3.5, HZ = 24; // seconds a crash is watched before it is judged; notes taken per second
export function makeStewards(T, R, { quali = false, next = false } = {}) {
  const L = T.length, log = new Map(), open = []; let tick = 0, prof = null; const S = { open, cases: [] };
  const gap = (a, b) => mod(a.s - b.s + L / 2, L) - L / 2, head = c => wrap(c.h - Math.atan2(T.TY[c.i], T.TX[c.i]));
  const judged = c => !c.out && !c.gone && !c.done && !c.pit.on && !c.svc && !(T.zone[c.i] && T.pd(c.d) > 9.5);
  const hurtOf = c => !c.dmg ? 0 : c.dmg.wing[0] + c.dmg.wing[1] + c.dmg.rear + c.dmg.floor + c.dmg.sus.reduce((a, v) => a + v, 0) + 2 * c.dmg.flat.reduce((a, v) => a + v, 0);
  const speedAt = s => { prof ||= T.speedProfile(.8 * T.grip); let v = 99; for (let d = 0; d < 110; d += 10) v = Math.min(v, prof[Math.floor(mod(s + d, L) / T.ds) % T.n] + d * .16); return v; };
  // notes: place across the road, from its middle (d) and from the racing line (x). Only what is a move by both counts,
  // so neither following a bend nor holding a straight line does
  S.note = () => { if (tick++ % Math.round(240 / HZ)) return; for (const c of R.cars) { if (c.gone) continue; let q = log.get(c); if (!q) log.set(c, q = []); q.push({ t: R.t, s: c.s, d: c.d, x: c.d - T.lineAt(c.s), v: c.speed, brk: c.brake, a: head(c), wide: !!c.wide, h: hurtOf(c) }); if (q.length > HZ * 3) q.shift(); } if (tick % 7200 < 10) prof = null; };
  const ago = (c, sec) => { const q = log.get(c) || []; let i = q.length - 1; while (i > 0 && q[i].t > R.t - sec) i--; return q[i]; }, since = (c, sec) => (log.get(c) || []).filter(n => n.t >= R.t - sec);
  // who caused it: { by, why }, or null when neither did much wrong or it is not clear. What counts is where the cars went
  // on the road: following the racing line is no excuse for driving into a car that is already alongside
  const hits = new Map(), shoved = (c, o) => (hits.get(c) || []).some(h => h.o !== o && h.v > 1 && R.t - h.t < 1.2 && gap(h.o, c) < 0); // pushed into it by a third car
  function blame(a, b) {
    const [f, r] = gap(a, b) >= 0 ? [a, b] : [b, a], g = Math.abs(gap(a, b)), F = ago(f, 0), B = ago(r, 0), F5 = ago(f, .5), B5 = ago(r, .5); if (!F || !B) return null;
    const to = Math.sign((B5.d - F5.d) || (B.d - F.d)) || 1, go = (n, o, q) => (n.d - o.d) * q, both = (n, o, q) => Math.max(0, Math.min((n.x - o.x) * q, go(n, o, q))), mf = go(F, F5, to), mr = go(B, B5, -to), close = B.v - F.v, spun = n => Math.abs(n.a) > .55, lat = Math.abs(B.d - F.d), lat5 = Math.abs(B5.d - F5.d);
    const fair = (c, why) => shoved(c, c === f ? r : f) ? null : { by: c, why };
    if (since(f, 2.5).some(n => n.wide) && !F.wide && close > 4 && Math.abs(F.d - F5.d) > .5) return fair(f, 'Rejoining into the path of #');
    if (spun(F) && spun(B)) return null; if (spun(B)) return fair(r, HIT); if (spun(F)) return g > 3.4 && close > 18 ? fair(r, HIT) : null; // a car that has already spun is hard to miss
    const off = c => Math.abs(c.d) > T.edge(c.s, Math.sign(c.d) || 1) - 1.6 || c.wide, wall = c => off(c) ? 'Forcing # off the track' : HIT;
    const gapAt = n => Math.abs(mod(ago(f, n).s - ago(r, n).s + L / 2, L) - L / 2), beside = gapAt(.5) < 5 && lat5 > 1.5; // some of the two cars already overlapped half a second before
    if (beside) { // each owes the other a car's width: whoever came across did it
      if (mf > Math.max(0, mr) + .45 && mf > .5) return fair(f, wall(r)); if (mr > Math.max(0, mf) + .45 && mr > .5) return fair(r, wall(f)); return null;
    }
    if (g > 3.4 && lat < 1.7 || g > 4.6) { // nose to tail
      if (both(F, F5, to) > .9 && lat5 > 1.4 && mr < .5) return fair(f, 'Moving across on #');
      if (!f.hold && !f.caution && !r.caution && F.brk > .4 && B.brk < .3 && F.v < speedAt(f.s) * .7 && F.h < .3 && ago(f, 1).v - F.v > 6) return fair(f, 'Braking erratically in front of #');
      return mf > .9 && lat5 > 1.7 && mr < .5 && close < 8 || close < 1 ? null : fair(r, HIT); // the front car turned in across a nose that was only just there: nobody's fault, unless it came in far too fast
    }
    if (both(F, F5, to) > Math.max(0, mr) + .45 && mf > .5) return fair(f, wall(r)); if (mr > Math.max(0, mf) + .45 && mr > .5) return fair(r, wall(f));
    if (close > 5 && g > 1 && gap(f, r) + (ago(f, 1).s - f.s) - (ago(r, 1).s - r.s) > 5.5) return fair(r, HIT); // dived in from a long way back
    return null;
  }
  S.contact = (a, b, v) => { for (const [c, o] of [[a, b], [b, a]]) { const h = (hits.get(c) || []).filter(x => R.t - x.t < 2); h.push({ o, v, t: R.t }); hits.set(c, h); } if (v < 1 || !judged(a) || !judged(b)) return; const o = open.find(q => (q.a === a && q.b === b) || (q.a === b && q.b === a)); if (o) { if (!o.at) o.v = Math.max(o.v, v); return; }
    const q = { a, b, v, t: R.t, lap: Math.max(1, Math.floor(Math.max(a.dist, b.dist, 0) / L) + 1), first: !quali && Math.max(a.dist, b.dist) < L * .3, ...(blame(a, b) || { by: null, why: '' }) }; q.of = q.by === a ? b : a; q.lead = q.by ? q.of.dist > q.by.dist : false; q.h0 = new Map([a, b].map(c => [c, ago(c, 0)?.h ?? 0])); open.push(q); };
  // what it cost the other car: 0 nothing, 1 a touch, 2 a place or some damage, 3 a spin or a wrecked race, 4 out after a big hit
  function harm(q) { const c = q.of, d = hurtOf(c) - q.h0.get(c); return c.out ? q.v > 9 ? 4 : 3 : q.spun || d > .9 ? 3 : (!quali && q.lead && q.by.dist > c.dist + 3) || d > .35 ? 2 : q.v > 3.2 || d > .12 ? 1 : 0; }
  const say = (q, stage, o = {}) => R.events.push({ k: 'fia', stage, q, ...o });
  function decide(q) {
    open.splice(open.indexOf(q), 1); q.over = true; const c = q.by; let { sev } = q; q.pen = 0; q.drop = 0; q.next = 0;
    // a place that was handed back costs nothing more
    if (sev === 2 && !quali && !q.dam && !q.wreck && q.of.dist > c?.dist) { q.verdict = 'none'; q.note = 'The place was given back'; }
    else if (!c) { q.verdict = 'none'; q.note = 'Racing incident'; } else if (c.out && !(q.wreck && next)) { q.verdict = 'none'; q.note = 'The car at fault has retired'; }
    else if (sev === 1 && (c.warned || 0) < 2) { c.warned = (c.warned || 0) + 1; q.last = c.warned > 1; q.verdict = 'warn'; }
    else { q.verdict = 'pen'; if (quali) { q.drop = sev > 2 ? 5 : 3; c.drop = (c.drop || 0) + q.drop; } else { // ending another car's race: time now and places on the grid of the next round, or more time when there is no next round.
      // A driver who is out too cannot serve the time, but the grid places wait for them, as in the real rules
      if (q.wreck) { q.next = !next ? 0 : sev > 3 ? 5 : 3; q.pen = c.out ? 0 : (sev > 3 ? 20 : 10) + (next ? 0 : 10); } else q.pen = [0, 5, 5, 10, 20][sev];
      c.gridNext += q.next; R.fine(c, q.pen, q.why); Object.assign(c.fines[c.fines.length - 1], { q, lap: q.lap }); if (c.done) c.total += q.pen; } }
    q.back = false; S.cases.push(q); say(q, 'done');
  }
  function judge(q) { const h = q.by ? harm(q) : 0; q.wreck = !quali && !!q.by && q.of.out && q.of.why === 'Suspension'; q.sev = Math.max(q.wreck ? 3 : 0, h - (q.first ? 1 : 0)); q.dam = q.by && hurtOf(q.of) - q.h0.get(q.of) > .35;
    if (q.by ? !q.sev : q.v < 3.5 || q.first) { open.splice(open.indexOf(q), 1); return; } q.at = R.t + 5 + q.v * 7.3 % 5; /* no dice here: the race must run the same with or without stewards */ q.back = !quali && q.sev === 2 && !q.dam && !q.wreck; say(q, 'noted'); } // back: handing the place back settles it
  S.step = () => { for (const q of [...open]) { if (!q.at) { if (q.by && R.t - q.t < LOOK && Math.abs(head(q.of)) > 1.1) q.spun = true; if (R.t - q.t >= LOOK) judge(q); } else if (R.t >= q.at) decide(q); } };
  // a car takes the flag: whatever is still open about it is settled first. Without a car: everything, the race is over
  S.settle = c => { for (const q of [...open]) if (!c || q.a === c || q.b === c) { if (!q.at) judge(q); if (open.includes(q)) decide(q); } };
  return S;
}
// after qualifying: each car goes back by the places it was given, and nobody else loses out for it
export function dropBack(grid, drops) { const o = [...grid]; for (const e of [...grid].reverse()) { const n = drops.get(e) || 0; if (!n) continue; const i = o.indexOf(e); o.splice(i, 1); o.splice(Math.min(o.length, i + n), 0, e); } return o; }
