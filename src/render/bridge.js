// Where a circuit crosses itself: the banks of the upper road, the deck, its piers, and the shadow it throws on the road below.
import * as THREE from 'three'; import { dayMat, dayColors, shade, S } from './day.js'; import { weatherWall } from './scans.js';
export function makeBridge(T, refl, scene, lampOf) {
  if (!T.over) return { over: () => false }; const { n, ds, H } = T, near = [];
  for (let i = 0; i < n; i++) if (H[i] > .04) near.push(i);
  const low = (x, y) => { let e = 1e9; for (let i = T.under - 60; i <= T.under + 60; i++) { const k = (i + n) % n, d = Math.hypot(T.X[k] - x, T.Y[k] - y) - Math.max(T.wall[0][k], T.wall[1][k]); if (d < e) e = d; } return e; }, open = p => p.z > 3 && low(p.x, p.y) < 1.3;
  const pos = [], uv = [], col = [], dc = [], D = 1.05, quad = (a, b, y0a, y0b, y1a, y1b, nx, nz, k = 1) => { const L = lampOf(a.s) * .34 * k, sd = shade(nx, 0, nz) * .62 * k; for (const [p, y] of [[a, y0a], [b, y0b], [b, y1b], [a, y0a], [b, y1b], [a, y1a]]) { pos.push(p.x, y, -p.y); uv.push(p.s / 4, y / 4); col.push(L, L, L * 1.02); dc.push(sd, sd, sd * .97); } };
  const at = (i, q) => { const s = i * ds, p = T.at(s, q * (T.edge(s, q) + .35)); p.s = s; return p; }, ends = [[], []];
  for (const i of near) { const P = [1, -1].map(q => [at(i, q), at(i + 1, q)]);
    P.forEach(([a, b], w) => { const q = w ? -1 : 1, o = open(a), nx = -Math.sin(a.h) * q, nz = -Math.cos(a.h) * q; quad(a, b, o ? a.z - D : -.2, o ? b.z - D : -.2, a.z + .12, b.z + .12, nx, nz, o ? 1.12 : 1); if (o !== open(b)) ends[w].push(o ? a : b); });
    if (open(P[0][0]) || open(P[1][0])) { const [[a, b], [c, d]] = P; for (const [p, y] of [[a, a.z], [c, c.z], [b, b.z], [b, b.z], [c, c.z], [d, d.z]]) { pos.push(p.x, y - D, -p.y); uv.push(p.x / 4, p.y / 4); col.push(.05, .05, .055); dc.push(.17, .17, .18); } } }
  // the abutments face the road that passes under them, and a row of columns stands beside it
  for (const k of [0, 1]) if (ends[0][k] && ends[1][k]) quad(ends[0][k], ends[1][k], -.2, -.2, ends[0][k].z - D + .1, ends[1][k].z - D + .1, .3, .3, .7);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); dayColors(g, dc);
  refl.add(new THREE.Mesh(g, weatherWall(dayMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0xffffff))));
  // the deck's outline laid on the ground, moved along with the sun and soft at the edge
  { const c = near.map(i => T.at(i * ds)).filter(open), a = c[0], b = c.at(-1), w = Math.max(T.wall[0][T.over], T.wall[1][T.over]) + .5, h = Math.atan2(b.y - a.y, b.x - a.x), L = Math.hypot(b.x - a.x, b.y - a.y) + 6, off = 5.6 / S.y; const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, vertexShader: 'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 q;void main(){float e=min(q.y,1.-q.y)*${(2 * w).toFixed(1)};gl_FragColor=vec4(.01,.012,.018,.62*smoothstep(0.,1.6,e));}` });
    const o = new THREE.Mesh(new THREE.PlaneGeometry(L, 2 * w).rotateX(-Math.PI / 2).rotateY(h).translate((a.x + b.x) / 2 - S.x * off * .8, .035, -(a.y + b.y) / 2 - S.z * off * .8), m); o.renderOrder = 1; scene.add(o); }
  return { over: (p, s) => p.z < 3 && T.H[Math.floor((s % T.length + T.length) % T.length / ds) % n] < 3 && Math.min(...near.filter(i => H[i] > 2).map(i => Math.hypot(T.X[i] - p.x, T.Y[i] - p.y))) < 19 };
}
