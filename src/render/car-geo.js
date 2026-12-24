// Small shapes made in code: the helmet, the visor and the line of the halo. The car itself is in src/car (see build/car).
// Forward +X, up +Y, left -Z, metres, ground at y = 0.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
export const HALO = [[-.32, .73, .34], [-.12, .84, .335], [.12, .9, .315], [.4, .925, .235], [.58, .925, .09], [.6, .925, 0], [.58, .925, -.09], [.4, .925, -.235], [.12, .9, -.315], [-.12, .84, -.335], [-.32, .73, -.34]]; // centre line of the bar, right to left
export function merge(gs) { return mergeGeometries(gs.map(g => { const q = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; })); }
export function helmetParts() {
  const s = {};
  const hel = new THREE.SphereGeometry(.142, 40, 28); hel.scale(1.14, 1.03, .94); hel.translate(.06, .815, 0); chin(hel); s.helmet = hel;
  const vis = new THREE.SphereGeometry(.1455, 36, 12, Math.PI * .6, Math.PI * .8, Math.PI * .36, Math.PI * .2); vis.scale(1.14, 1.03, .94); vis.translate(.0615, .815, 0); chin(vis); s.visor = vis;
  return s;
}
// from a ball to a helmet: a chin bar, a flat seal around the neck and a small lip at the back
function chin(g) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i) - .06, y = p.getY(i) - .815, z = p.getZ(i); const lo = Math.min(1, Math.max(0, -y / .11)), hi = Math.max(0, 1 - Math.abs(y - .05) / .07); if (x > 0) x *= 1 + .2 * lo * lo; else x *= 1 + .07 * hi - .1 * lo; z *= 1 - .06 * lo; y = Math.max(y, -.118); p.setXYZ(i, x + .06, y + .815, z); } g.computeVertexNormals(); }
