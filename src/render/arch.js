// Advertising bridges over the longest straights, all of them for Doz.
import * as THREE from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { dozLogo } from './tex.js';
const LOOK = [['#1 Medication Tracker', '#0a7868', '#ffffff'], ['getdoz.app', '#eef5f3', '#0b3b36'], ['Doz: Pill Reminder & Tracker', '#0b2f2c', '#ffffff']], FONT = '"Titillium Web", sans-serif', MAX = 3;
// where they stand: the middles of the longest straights, clear of the start, the pits, tunnels and crossings
export function archSpots(T) {
  const { n, ds, length } = T, gap = (a, b) => { const d = Math.abs(a - b) % length; return Math.min(d, length - d); }, ok = i => Math.abs(T.K[i]) < .0025 && !T.zone[i] && !(T.H[i] > 1.2) && gap(i * ds, T.startS) > 230 && (!T.over || gap(i * ds, T.over * ds) > 90 && gap(i * ds, T.under * ds) > 90) && !(T.tunnel && inside(i * ds, T.tunnel, length)), runs = [];
  for (let i = 0; i < n; i++) if (ok(i) && !ok((i - 1 + n) % n)) { let k = 0; while (k < n && ok((i + k) % n)) k++; const L = k * ds; if (L > 130) for (const q of L > 900 ? [.3, .75] : [.5]) runs.push([L > 900 ? L / 2 : L, ((i + k * q) % n) * ds]); }
  const out = []; for (const [, s] of runs.sort((a, b) => b[0] - a[0])) if (out.length < MAX && T.edge(s, 1) + T.edge(s, -1) < 44 && out.every(o => gap(o, s) > 380)) out.push(s); return out;
}
const inside = (s, [a, b], L) => { const q = ((s - a) % L + L) % L; return q < b - a + 60 || q > L - 60; };
function sheet([text, bg, fg], w) {
  const c = document.createElement('canvas'), h = 160; c.width = Math.min(4096, Math.round(h * w / 1.9)); c.height = h; const g = c.getContext('2d'), at = []; g.fillStyle = bg; g.fillRect(0, 0, c.width, h); g.fillStyle = fg; g.font = `700 100px ${FONT}`; g.textBaseline = 'middle';
  // the line is repeated as often as it fits, so it can be read from either side of the road
  const tw = g.measureText(text).width + 138, m = Math.max(1, Math.floor(c.width / (tw + 150))), k = Math.min(1, (c.width - 60) / tw); for (let i = 0; i < m; i++) { const x = c.width * (i + .5) / m - tw * k / 2; g.save(); g.translate(x, h / 2); g.scale(k, k); g.fillText(text, 138, 5); g.restore(); at.push(x); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; dozLogo(t, im => at.forEach(x => g.drawImage(im, x, h / 2 - 58 * k, 116 * k, 116 * k))); return t;
}
export function makeArches(T, refl, steel) {
  const spots = archSpots(T); spots.forEach((s, i) => {
    const p = T.at(s), L = T.edge(s, 1) + .75, R = T.edge(s, -1) + .75, w = L + R, mid = (R - L) / 2, G = new THREE.Group(), bars = [], y0 = 5.9, y1 = 7.8, bar = (a, b, c, x, y, z) => bars.push(new THREE.BoxGeometry(a, b, c).translate(x, y, z)); G.position.set(p.x, p.z || 0, -p.y); G.rotation.y = p.h;
    for (const z of [R, -L]) { for (const x of [-.4, .4]) bar(.13, y1, .13, x, y1 / 2, z); for (let y = .7; y < y1; y += .9) { const o = new THREE.BoxGeometry(.95, .05, .05); o.rotateZ((Math.round(y / .9) % 2 ? 1 : -1) * .72); bars.push(o.translate(0, y, z)); } bar(1.5, .5, 1.1, 0, .25, z); }
    for (const x of [-.4, .4]) for (const y of [y0, y1]) bar(.1, .1, w, x, y, mid); for (let z = -L; z < R; z += 1.6) bar(.8, .05, .05, 0, y1, z);
    G.add(new THREE.Mesh(mergeGeometries(bars), steel)); const map = sheet(LOOK[i % 3], w); for (const q of [1, -1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, y1 - y0), new THREE.MeshBasicMaterial({ map, color: 0xa4a8ac })); o.position.set(.47 * q, (y0 + y1) / 2, mid); o.rotation.y = q * Math.PI / 2; G.add(o); }
    refl.add(G);
  }); return spots;
}
