// The car's shape. Pure geometry (no DOM) so build/bake-ao.mjs can load it in Node.
// Forward +X, up +Y, left -Z, metres, ground at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const RING = 24;
export function loft(sec, caps = true) { // [x, y, halfW, halfH, power, zOffset]
  const S = [], n = sec.length, cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3);
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const q = [sec[Math.max(0, i - 1)], sec[i], sec[i + 1], sec[Math.min(n - 1, i + 2)]]; S.push([0, 1, 2, 3, 4, 5].map(a => cr(...q.map(r => r[a] ?? (a === 4 ? 2.5 : 0)), k / 4))); }
  S.push([0, 1, 2, 3, 4, 5].map(a => sec[n - 1][a] ?? (a === 4 ? 2.5 : 0)));
  const pos = [], idx = [];
  for (const [x, y, w, h, p, z] of S) for (let j = 0; j < RING; j++) { const a = j / RING * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / p; pos.push(x, y + Math.sign(s) * Math.abs(s) ** e * h, z + Math.sign(c) * Math.abs(c) ** e * w); }
  const m = S.length, fwd = S[m - 1][0] > S[0][0];
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + (j + 1) % RING, c = a + RING, d = b + RING; fwd ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const out = [g.toNonIndexed()];
  if (caps) for (const [r, sg] of [[0, fwd ? -1 : 1], [m - 1, fwd ? 1 : -1]]) { const p = [], [x, y, , , , z] = S[r]; for (let j = 0; j < RING; j++) { const v = [r * RING + j, r * RING + (j + 1) % RING].map(k => [pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]]); p.push(x, y, z, ...(sg > 0 ? [...v[1], ...v[0]] : [...v[0], ...v[1]])); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.computeVertexNormals(); out.push(q); }
  return merge(out);
}
export function wing(span, f, n = 20) { // f(t in -1..1) -> [leading x, y, chord, pitch]
  const prof = [[0, 0], [.03, .035], [.1, .06], [.3, .08], [.6, .055], [.85, .022], [1, .004], [.85, .004], [.6, .004], [.3, -.022], [.1, -.03], [.03, -.024]], P = prof.length, pos = [], idx = [];
  for (let i = 0; i <= n; i++) { const t = i / n * 2 - 1, [x, y, c, a] = f(t); for (const [u, v] of prof) { const cx = -u * c, cy = -v * c; pos.push(x + cx * Math.cos(a) + cy * Math.sin(a), y - cx * Math.sin(a) + cy * Math.cos(a), t * span); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < P; j++) { const a = i * P + j, b = i * P + (j + 1) % P, c = a + P, d = b + P; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed();
}
const box = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return g; };
function rod(a, b, r = .012, flat = 3.2) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), L = d.length(); d.normalize(); const g = new THREE.CylinderGeometry(r, r, L, 10); g.scale(flat, 1, 1); const X = new THREE.Vector3(1, 0, 0).addScaledVector(d, -d.x).normalize(), Z = new THREE.Vector3().crossVectors(X, d); g.applyMatrix4(new THREE.Matrix4().makeBasis(X, d, Z)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; }
function plate(pts, t, axis, bev = .005) { const s = new THREE.Shape(); s.moveTo(...pts[0]); if (pts.curve) s.splineThru(pts.slice(1).map(p => new THREE.Vector2(...p))); else pts.slice(1).forEach(p => s.lineTo(...p)); const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 1, curveSegments: 12 }); if (axis === 'y') g.rotateX(Math.PI / 2); return g; }
export const HALO = [[-.32, .73, .34], [-.12, .84, .335], [.12, .9, .315], [.4, .925, .235], [.58, .925, .09], [.6, .925, 0], [.58, .925, -.09], [.4, .925, -.235], [.12, .9, -.315], [-.12, .84, -.335], [-.32, .73, -.34]]; // centre line of the bar, right to left
const tube = (pts, r, n = 40) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, r, 10);
export function merge(gs) { return mergeGeometries(gs.map(g => { const q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; })); }
const both = f => [1, -1].flatMap(f);

export function buildParts() {
  const s = {}, curved = a => Object.assign(a, { curve: true });
  // everything that carries team paint
  s.paint = merge([
    loft([[2.8, .185, .06, .028, 2.3], [2.74, .195, .088, .042, 2.4], [2.5, .245, .118, .062, 2.6], [2.1, .335, .148, .092, 2.9], [1.7, .42, .178, .125, 3.2], [1.25, .485, .225, .155, 3.6], [.8, .515, .275, .178, 3.8], [.35, .52, .315, .195, 3.6], [-.2, .5, .33, .21, 3.2], [-.8, .45, .27, .2, 2.8], [-1.4, .4, .16, .16, 2.5], [-1.85, .37, .1, .12, 2.3]]),
    // sidepods: letterbox inlet, undercut, long down-washing ramp
    ...both(q => loft([[.62, .56, .2, .075, 4.5, .54 * q], [.56, .555, .235, .1, 4.2, .55 * q], [.3, .54, .265, .128, 3.8, .55 * q], [-.1, .5, .275, .14, 3.2, .53 * q], [-.6, .42, .25, .13, 2.7, .47 * q], [-1.1, .315, .19, .1, 2.4, .38 * q], [-1.55, .22, .12, .06, 2.2, .28 * q]])),
    // roll hoop, airbox and engine cover
    loft([[-.13, .905, .085, .075, 2.3], [-.18, .9, .108, .098, 2.3], [-.42, .86, .13, .14, 2.2], [-.8, .74, .125, .2, 2.1], [-1.25, .6, .092, .21, 2], [-1.7, .485, .055, .15, 2], [-2.02, .42, .03, .085, 2]]),
    plate(curved([[-.7, .93], [-1.0, .925], [-1.5, .87], [-1.86, .8], [-1.92, .7], [-1.86, .52], [-1.5, .55], [-1.0, .7]]), .008, null, .004).translate(0, 0, -.004),
    // front wing flaps, swept and twisted, with curved endplates
    wing(.94, t => [2.69 - .2 * Math.abs(t) ** 1.5, .15 + .075 * Math.abs(t) ** 2, .2, .2]),
    wing(.94, t => [2.53 - .19 * Math.abs(t) ** 1.5, .19 + .085 * Math.abs(t) ** 2, .17, .36]),
    wing(.94, t => [2.39 - .175 * Math.abs(t) ** 1.5, .245 + .085 * Math.abs(t) ** 2, .135 - .02 * (1 - Math.abs(t)), .52]),
    ...both(q => plate(curved([[2.72, .075], [2.3, .06], [2.04, .07], [2.0, .2], [2.08, .33], [2.24, .375], [2.42, .3], [2.6, .16]]), .012).translate(0, 0, .945 * q - .006)),
    // rear wing: main plane, flap, wrapped tips
    wing(.5, t => [-2.03 - .02 * t * t, .865 - .05 * Math.abs(t) ** 6, .3, .2 - .08 * Math.abs(t) ** 4]),
    wing(.5, t => [-2.305 - .01 * t * t, .945 - .035 * Math.abs(t) ** 6, .19, .62 - .1 * Math.abs(t) ** 4]),
    ...both(q => plate(curved([[-1.93, .86], [-2.12, .93], [-2.4, 1.0], [-2.5, .95], [-2.5, .72], [-2.42, .52], [-2.26, .4], [-2.02, .4], [-1.98, .56], [-1.93, .72]]), .013).translate(0, 0, .505 * q - .0065)),
    // mirrors
    ...both(q => loft([[.6, .755, .06, .03, 3.5, .65 * q], [.56, .757, .1, .052, 3.5, .65 * q], [.46, .757, .108, .058, 3.5, .65 * q]])),
    // brake ducts and the small deflectors over the front tyres
    ...both(q => plate(curved([[2.12, .16], [2.14, .36], [2.05, .52], [1.92, .56], [1.78, .52], [1.7, .36], [1.72, .18], [1.9, .1]]), .02).translate(0, 0, .6 * q - .01)),
  ]);
  const fl = [[1.05, .16], [.98, .42], [.8, .66], [.45, .8], [-.2, .82], [-.8, .8], [-1.15, .72], [-1.32, .52], [-1.5, .47], [-2.0, .46]];
  s.carbon = merge([
    plate([...fl, ...fl.slice().reverse().map(([a, b]) => [a, -b])], .03, 'y').translate(0, .085, 0),
    ...both(q => plate(curved([[.75, .09], [.4, .13], [-.2, .15], [-.9, .13], [-1.1, .09], [-.2, .085]]), .008).translate(0, 0, .8 * q)),
    ...both(q => [.3, .42, .54].map((z, i) => plate(curved([[1.08 - i * .1, .07], [1.02 - i * .1, .3 - i * .03], [.8 - i * .1, .34 - i * .04], [.5, .22], [.45, .07]]), .008).translate(0, 0, z * q))).flat(),
    ...both(q => loft([[.4, .28, .2, .15, 3, .42 * q], [-.2, .27, .22, .16, 3, .4 * q], [-1.0, .22, .16, .12, 2.6, .32 * q]])),
    wing(.95, t => [2.87 - .22 * Math.abs(t) ** 1.5, .105 + .06 * Math.abs(t) ** 2, .24, .06]),
    ...both(q => box(.26, .1, .02, 2.62, .16, .1 * q)),
    // diffuser, beam wing, pylon, crash structure
    ...[-.42, -.28, -.14, .14, .28, .42].map(z => plate([[-1.5, .06], [-2.3, .06], [-2.42, .34], [-2.0, .3]], .008).translate(0, 0, z)),
    box(.95, .014, .96, -1.98, .235, 0, 0, 0, -.27),
    wing(.46, t => [-2.0, .47, .17, .3]), wing(.46, t => [-2.12, .53, .12, .55]),
    ...both(q => plate(curved([[-1.9, .42], [-2.02, .42], [-2.12, .62], [-2.24, .86], [-2.12, .87], [-1.98, .64]]), .014).translate(0, 0, .085 * q - .007)),
    loft([[-1.8, .33, .09, .09, 2.6], [-2.2, .33, .07, .07, 2.8], [-2.52, .33, .055, .055, 3]]),
    // suspension
    ...both(q => [
      rod([1.5, .55, .19 * q], [1.9, .5, .64 * q]), rod([2.28, .4, .13 * q], [1.96, .5, .64 * q]), rod([1.45, .33, .2 * q], [1.9, .21, .64 * q]), rod([2.3, .3, .13 * q], [1.96, .21, .64 * q]), rod([1.72, .5, .18 * q], [1.9, .25, .62 * q], .011, 1.4), rod([2.12, .34, .14 * q], [2.08, .4, .64 * q], .01, 2),
      rod([-1.1, .5, .2 * q], [-1.66, .5, .6 * q]), rod([-1.95, .42, .06 * q], [-1.72, .5, .6 * q]), rod([-1.1, .26, .28 * q], [-1.66, .2, .6 * q]), rod([-2.0, .28, .08 * q], [-1.72, .2, .6 * q]), rod([-1.35, .28, .16 * q], [-1.66, .46, .58 * q], .011, 1.4), rod([-1.68, .36, .08 * q], [-1.68, .36, .62 * q], .026, 1.6),
      rod([.5, .68, .3 * q], [.5, .72, .57 * q], .007, 3), rod([.42, .6, .5 * q], [.5, .71, .64 * q], .007, 3)]).flat(),
    ...both(q => new THREE.CylinderGeometry(.215, .2, .16, 32).rotateX(Math.PI / 2).translate(1.92, .345, .66 * q)), ...both(q => new THREE.CylinderGeometry(.225, .2, .18, 32).rotateX(Math.PI / 2).translate(-1.68, .345, .64 * q)),
    // on-board camera, antennas, pitot, headrest surround
    box(.13, .06, .16, -.25, 1.02, 0), box(.05, .04, .04, -.25, .985, 0), rod([1.5, .59, 0], [1.46, .7, 0], .004, 1), rod([1.02, .66, 0], [1.0, .8, 0], .005, 1),
  ]);
  // black openings
  s.void = merge([
    ...both(q => loft([[.628, .56, .182, .06, 4.5, .54 * q], [.6, .56, .182, .06, 4.5, .54 * q]])), loft([[-.122, .907, .066, .058, 2.3], [-.15, .905, .066, .058, 2.3]]),
    loft([[.78, .688, .1, .012, 2.4], [.6, .7, .2, .016, 2.6], [.2, .716, .245, .018, 3], [-.12, .722, .22, .018, 3], [-.2, .722, .14, .012, 2.6]]),
  ]);
  s.pad = merge([tube([[.42, .71, .25], [.15, .74, .262], [-.12, .77, .22], [-.2, .79, 0], [-.12, .77, -.22], [.15, .74, -.262], [.42, .71, -.25]], .042)]);
  s.halo = merge([tube(HALO, .03, 72), rod([.6, .92, 0], [.86, .66, 0], .016, 2.2)]);
  s.steer = merge([box(.03, .15, .27, .5, .72, 0, 0, 0, .35), ...both(q => tube([[.5, .66, .12 * q], [.485, .72, .15 * q], [.48, .78, .13 * q]], .017, 10)), ...both(q => { const g = new THREE.SphereGeometry(.05, 12, 10); g.scale(1, 1.25, .8); g.translate(.47, .73, .152 * q); return g; }), ...both(q => rod([.44, .7, .15 * q], [.12, .62, .22 * q], .042, 1.1))]);
  const hel = new THREE.SphereGeometry(.142, 40, 28); hel.scale(1.14, 1.03, .94); hel.translate(.06, .815, 0); chin(hel); s.helmet = hel;
  const vis = new THREE.SphereGeometry(.1455, 36, 12, Math.PI * .6, Math.PI * .8, Math.PI * .36, Math.PI * .2); vis.scale(1.14, 1.03, .94); vis.translate(.0615, .815, 0); chin(vis); s.visor = vis;
  return s;
}
// from a ball to a helmet: a chin bar, a flat seal around the neck and a small lip at the back
function chin(g) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) - .06, y = p.getY(i) - .815, z = p.getZ(i); const lo = Math.min(1, Math.max(0, -y / .11)), hi = Math.max(0, 1 - Math.abs(y - .05) / .07); if (x > 0) x *= 1 + .2 * lo * lo; else x *= 1 + .07 * hi - .1 * lo; z *= 1 - .06 * lo; y = Math.max(y, -.118); p.setXYZ(i, x + .06, y + .815, z); } g.computeVertexNormals(); }
export const LIT = ['paint', 'carbon', 'void', 'pad', 'halo', 'steer', 'helmet'];
