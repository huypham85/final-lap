// What stands around every circuit: blocks, paving, the pit building, trees, flags and turn numbers.
// Each city adds its own landmarks (hanoi.js, singapore.js, vegas.js, yas.js) with the kit made here.
// Map metres (x east, y north) become three.js (x, 0, -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './tex.js'; import { FOG, SKY, bakeDay, dayColors, dayInst, dayMat, skyU } from './day.js'; import { mod } from '../track.js';
import { makeGarages } from './garage.js'; import { makeTrees, weatherWall } from './scans.js';
import { hanoi } from './hanoi.js'; import { singapore } from './singapore.js'; import { vegas } from './vegas.js'; import { yas } from './yas.js';
const rnd = TX.rnd;

// open water, cut back from the circuit in steps of a few metres
function waterGeo(polys, inside, clear) {
  const p = [], S = 9; for (const P of polys) { const xs = P.map(a => a[0]), ys = P.map(a => a[1]); for (let y = Math.min(...ys); y < Math.max(...ys); y += S) { let run = null; for (let x = Math.min(...xs); x <= Math.max(...xs) + S; x += S) { const on = inside(P, x + S / 2, y + S / 2) && clear(x + S / 2, y + S / 2) > 11; if (on && run === null) run = x; if (!on && run !== null) { p.push(run, 0, -y, x, 0, -y, x, 0, -y - S, run, 0, -y, x, 0, -y - S, run, 0, -y - S); run = null; } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.translate(0, -.03, 0); return g;
}
const waterMat = t => new THREE.ShaderMaterial({ side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -6, uniforms: { t, fogC: { value: FOG }, ...skyU },
  vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `varying vec3 w;uniform float t;uniform vec3 fogC;${SKY}
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    float W(vec2 p){return n(p*.35+t*vec2(.25,.1))*.55+n(p*.9-t*vec2(.3,.45))*.3+n(p*2.3+t*vec2(.7,-.4))*.15;}
    void main(){vec3 V=cameraPosition-w;float d=length(V);V/=d;float e=.35,a=W(w.xz);vec2 g=vec2(W(w.xz+vec2(e,0.))-a,W(w.xz+vec2(0.,e))-a)/e*exp(-d*.004);vec3 N=normalize(vec3(-g.x*.55,1.,-g.y*.55));float F=.03+.97*pow(1.-max(dot(V,N),0.),5.);vec3 R=reflect(-V,N),c;
      if(uDay>.5){c=mix(vec3(.02,.075,.085),mix(vec3(.42,.52,.63),vec3(.13,.27,.5),smoothstep(0.,.5,R.y)),F)+vec3(1.6,1.45,1.2)*pow(max(dot(R,uS),0.),220.)*uSun*3.;}
      else{float az=atan(R.x,R.z)*26.;float L=step(.45,h(vec2(floor(az),3.)))*smoothstep(.5,.1,abs(fract(az)-.5));vec3 k=mix(vec3(1.,.62,.3),vec3(.45,.65,1.),h(vec2(floor(az),7.)));c=vec3(.004,.007,.011)+fogC*F*1.6+k*L*F*.55*smoothstep(.42,.02,R.y)*(.5+a);}
      float f=1.-exp(-pow(d*mix(.0019,.0009,uDay),1.5));gl_FragColor=vec4(mix(c,fogC,f),1.);}` });

export function makePlace(T, refl, lampOf) {
  const V = T.venue;
  const basic = (o) => new THREE.MeshBasicMaterial(o), std = o => new THREE.MeshStandardMaterial(o), add = (g, m) => { const o = new THREE.Mesh(g, m); refl.add(o); return o; };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), v3 = (x, y, z) => new THREE.Vector3(x, y, z), one = v3(1, 1, 1), C = new THREE.Color();
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; refl.add(o); return o; };
  // how far a point is from the nearest wall of the circuit
  const clear = (x, y) => { let m = 1e9; for (let i = 0; i < T.n; i += 4) { const dx = x - T.X[i], dy = y - T.Y[i], q = -dx * T.TY[i] + dy * T.TX[i] > 0 ? 0 : 1; m = Math.min(m, Math.hypot(dx, dy) - T.wall[q][i]); } return m; };
  const rel = s => mod(s + T.startS, T.length);

  // --- blocks: every face carries lit windows at a true 3.3 m floor height
  const DPAL = [[.86, .85, .82], [.9, .84, .72], [.74, .8, .85], [.88, .8, .74], [.8, .8, .8]], HOUSE = [[.93, .87, .7], [.95, .76, .38], [.66, .8, .86], [.92, .66, .56], [.88, .88, .85], [.68, .82, .66], [.95, .93, .88]], ROOF = [[.5, .2, .12], [.3, .37, .46], [.55, .54, .52], [.45, .17, .11]];
  const boxes = [], pushBox = (x0, x1, y0, y1, h, tint, v = 0, paint = DPAL[boxes.length % 5], roof = [.5, .49, .47]) => { const w = x1 - x0, d = y1 - y0, g = new THREE.BoxGeometry(w, h, d).translate((x0 + x1) / 2, h / 2 - .1, -(y0 + y1) / 2), uv = g.attributes.uv, n = g.attributes.normal, col = new Float32Array(uv.count * 3), dc = new Float32Array(uv.count * 3), U = Math.floor(rnd() * 16) / 16, gt = new Float32Array(uv.count).fill(h > 40 && (x0 * 7.3 + y0 * 3.1 & 7) > 2 ? 1 : 0); for (let i = 0; i < uv.count; i++) { const side = Math.abs(n.getX(i)) > .5 ? d : w, top = Math.abs(n.getY(i)) > .5; uv.setXY(i, top ? .001 : U + uv.getX(i) * Math.max(1, Math.round(side / 3.6)) / 16, top ? .001 : v + uv.getY(i) * Math.round(h / 3.3) / 16); const k = top ? .1 : 1; col.set([tint[0] * k, tint[1] * k, tint[2] * k], i * 3); dc.set(top ? roof : paint, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('dc', new THREE.BufferAttribute(dc, 3)); g.setAttribute('gt', new THREE.BufferAttribute(gt, 1)); boxes.push(g); };
  const PAL = [[1, 1, 1], [1.05, .96, .84], [.9, .97, 1.08], [1.02, 1, .92]];
  const facadeDay = TX.facadeDay(), waveU = { t: { value: 0 } }, ps = mod(T.startS + T.pit.mid, T.length);
  // --- the kit every city is built with: turned blocks, plain and glowing solids, water, palms
  const kx = 111320 * Math.cos(V.origin ? V.origin[1] * Math.PI / 180 : 0), ky = V.origin?.[1] < 20 ? 110574 : 110950, ll = (lon, lat) => [400 + (lon - V.origin[0]) * kx * T.far, (lat - V.origin[1]) * ky * T.far];
  // is a turned rectangle clear of the walls, and of the pit building?
  const free = (cx, cy, w, d, a, m = 6) => { const c = Math.cos(a), s = Math.sin(a), nx = Math.ceil(w / 14), ny = Math.ceil(d / 14); for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) { if (i && j && i < nx && j < ny) continue; const X = (i / nx - .5) * w, Y = (j / ny - .5) * d, x = cx + X * c - Y * s, y = cy + X * s + Y * c; if (clear(x, y) < m) return false; const q = T.project(x, y), r = mod(q.s - ps + T.length / 2, T.length) - T.length / 2; if (q.d > 0 && q.d < 52 && Math.abs(r) < 165) return false; } return true; };
  const taken = [], block = (cx, cy, w, d, a, h, o = {}) => { if (!o.force && !free(cx, cy, w, d, a, o.gap)) return false; pushBox(-w / 2, w / 2, -d / 2, d / 2, h, o.tint || PAL[Math.floor(rnd() * 4)], o.v || 0, o.paint, o.roof); boxes.at(-1).rotateY(a).translate(cx, o.y || 0, -cy); taken.push([cx, cy, Math.hypot(w, d) / 2]); return true; };
  const solids = [], glows = [], colour = (g, n, d) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.computeVertexNormals(); const N = g.attributes.normal, k = N.count, a = new Float32Array(k * 3), b = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const s = d ? .62 + .3 * N.getY(i) + .22 * N.getX(i) : 1; a.set(n.map(v => v * s), i * 3); b.set(d || n, i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('dc', new THREE.BufferAttribute(b, 3)); return g; };
  // solid: lit at night by its surroundings (first colour) and by the sun (second). glow: signs and lamps, night and day strength
  const solid = (g, n, d = n) => solids.push(colour(g, n, d)), glow = (g, n, day = .5) => { const q = colour(g, n); q.attributes.dc.array.forEach((v, i, A) => { A[i] = Math.min(1, v * day); }); glows.push(q); };
  // far landmarks stand out of the haze a little longer than the trackside
  const thin = (m, k = .42) => { const f = m.onBeforeCompile, key = m.customProgramCacheKey?.() ?? ''; m.onBeforeCompile = (sh, r) => { f?.call(m, sh, r); sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', `vFogDepth=-mvPosition.z*${k.toFixed(2)};`); }; m.customProgramCacheKey = () => key + 'thin' + k; return m; };
  const rodTo = (a, b, r, n = 6) => { const d = b.clone().sub(a), l = d.length(); return new THREE.CylinderGeometry(r, r, l, n, 1).translate(0, l / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z); };
  // an observation wheel: rim, spokes, cabins and legs. a is the bearing of its plane
  const wheel = (x, y, a, R, hub, n, rim, day) => { const c = Math.cos(a), s = Math.sin(a), P = (u, h, w = 0) => v3(x + c * u - s * w, h, -(y + s * u + c * w)); const N = 84; for (const w of [-3.4, 3.4]) for (let i = 0; i < N; i++) { const p = i / N * 6.2832, q = (i + 1) / N * 6.2832; glow(rodTo(P(R * Math.cos(p), hub + R * Math.sin(p), w), P(R * Math.cos(q), hub + R * Math.sin(q), w), .8), rim(i / N), .45); } for (let i = 0; i < n; i++) { const p = i / n * 6.2832, e = P(R * Math.cos(p), hub + R * Math.sin(p)); solid(rodTo(P(0, hub), e, .16, 4), [.05, .055, .065], day); const k = P((R + 5) * Math.cos(p), hub + (R + 5) * Math.sin(p)); solid(new THREE.CapsuleGeometry(2.1, 3.4, 4, 10).rotateX(Math.PI / 2).rotateY(a).translate(k.x, k.y, k.z), [.32, .34, .36], [.7, .74, .78]); } for (const w of [-14, 14]) for (const u of [-R * .34, R * .34]) solid(rodTo(P(u, 0, w), P(0, hub, w * .3), 1.5, 10), [.12, .125, .13], day); solid(rodTo(P(0, hub, -8), P(0, hub, 8), 3.2, 16), [.2, .2, .21], day); taken.push([x, y, R * .5]); };
  const waters = [], water = poly => waters.push(poly), inPoly = (P, x, y) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < (P[j][0] - P[i][0]) * (y - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; }, wet = (x, y) => waters.some(P => inPoly(P, x, y));
  const palms = [], palm = (x, y, h = 9 + rnd() * 3) => palms.push([x, y, h]);
  const street0 = []; for (let i = 0; i < T.n; i += 6) for (const q of [1, -1]) { if (!T.street[i]) continue; const p = T.at(i * T.ds, q * (T.edge(i * T.ds, q) + 4.6)); if (clear(p.x, p.y) > 3.4) street0.push([p.x, p.y, 2 + Math.floor(rnd() * 2), 3.9 + rnd() * 1.5]); }
  const K = { T, V, refl, lampOf, basic, std, add, inst, v3, clear, pushBox, PAL, DPAL, HOUSE, ROOF, ps, facadeDay, ll, free, block, solid, glow, thin, boxes, rodTo, wheel, water, inPoly, wet, palm, taken, waveU, rel, street: street0, busy: (x, y, m) => taken.some(([a, b, r]) => Math.hypot(x - a, y - b) < r + m) };
  const city = { hanoi, singapore, vegas, yas }[V.id](K), far = city.far || new THREE.Group(); refl.add(far); const near0 = V.id === 'hanoi' ? m => m : thin;
  if (solids.length) add(bakeDay(mergeGeometries(solids)), near0(dayMat(basic({ vertexColors: true, side: THREE.DoubleSide }), 0xffffff)));
  if (glows.length) { const g = mergeGeometries(glows), d = g.attributes.dc.array; g.deleteAttribute('dc'); add(dayColors(g, d), near0(dayMat(basic({ vertexColors: true, side: THREE.DoubleSide }), 0xffffff))); }
  if (waters.length) add(waterGeo(waters, inPoly, clear), waterMat(waveU.t));
  if (boxes.length) add(bakeDay(mergeGeometries(boxes)), weatherWall(dayMat(basic({ map: TX.facade(), vertexColors: true }), 0xffffff, { map: facadeDay }), 1.3, true)).material = near0(refl.children.at(-1).material);

  // --- paving: footpaths behind the street walls and the pit lane
  const ribbon = (i0, i1, q, a, b, y, col) => { const p = [], c = [], dc = [], ix = []; let k = 0; for (let i = i0; i <= i1; i++, k++) { const j = mod(i, T.n), w = T.wall[q > 0 ? 0 : 1][j], L = lampOf(j * T.ds); for (const o of [a, b]) { const d = q * (o < 0 ? -o : w + o); p.push(T.X[j] - T.TY[j] * d, y, -(T.Y[j] + T.TX[j] * d)); c.push(...col.map(v => v * (.25 + 1.1 * L))); dc.push(...col.map(v => v * 5.4)); } if (i < i1) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return dayColors(g, dc); };
  const paveM = dayMat(basic({ vertexColors: true, side: THREE.DoubleSide }), 0xffffff), street = []; let run = null; for (let i = 0; i < T.n; i++) { if (T.street[i] && run === null) run = i; if ((!T.street[i] || i === T.n - 1) && run !== null) { street.push([run, i - 1]); run = null; } }
  if (V.street) street.splice(0, 9, [0, T.n]);
  for (const [a, b] of street) for (const q of [1, -1]) add(ribbon(a, b, q, .2, 3.9, -.02, [.05, .049, .047]), paveM);
  const F = T.pit.face; add(ribbon(Math.round((ps - 175) / T.ds), Math.round((ps + 175) / T.ds), 1, .2, -F - .5, -.02, [.075, .076, .078]), paveM);

  // --- pit building: 300 m of garages and lounges under flared timber roofs
  const N = 22, bay = 13.2, hull = [], wood = [], glass = [], trim = [];
  const at = (s, d) => { const p = T.at(ps + s, d); return p; }, place = (g, s, d, y) => { const p = at(s, d); g.rotateY(p.h); g.translate(p.x, y, -p.y); return g; };
  for (let i = 0; i < N; i++) { const s = (i - (N - 1) / 2) * bay, t = Math.floor(i / 2); hull.push(place(new THREE.BoxGeometry(bay + .2, 9.3, 10.8), s, F + 14.7, 4.65), place(new THREE.BoxGeometry(bay + .2, 4.9, 9.4), s, F + 4.8, 6.85)); if (!i || i === N - 1) hull.push(place(new THREE.BoxGeometry(.3, 9.3, 20), s + (i ? 1 : -1) * (bay / 2 + .05), F + 10.05, 4.65)); wood.push(place(new THREE.BoxGeometry(bay + .3, .45, 29), s, F + 7.5, 9.9)); trim.push(place(new THREE.BoxGeometry(bay + .3, .12, 2.2), s, F - 1.1, 5.44)); for (let k = 0; k < 4; k++) wood.push(place(new THREE.BoxGeometry(.18, .35, 28), s - 4.9 + k * 3.3, F + 7.4, 9.55)); }
  const flare = (w0, d0, w1, d1, h) => { const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).rotateY(Math.PI / 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setX(i, p.getX(i) * (up ? w1 : w0)); p.setZ(i, p.getZ(i) * (up ? d1 : d0)); } const o = g.toNonIndexed(); o.computeVertexNormals(); return o; };
  for (const [s, w, two] of [[0, 62, 1], [-112, 34, 0], [112, 34, 0]]) { glass.push(place(new THREE.BoxGeometry(w * .72, 4, 13), s, F + 9, 12.1)); wood.push(place(flare(w * .74, 14, w, 25, 1.8), s, F + 9, 15)); if (two) { glass.push(place(new THREE.BoxGeometry(w * .4, 3.4, 9), s, F + 9, 17.6)); wood.push(place(flare(w * .42, 10, w * .66, 19, 1.7), s, F + 9, 20.1)); } }
  const flat = gs => gs.map(g => g.index ? g.toNonIndexed() : g);
  add(mergeGeometries(hull), weatherWall(dayMat(std({ color: 0x34383c, roughness: .6 }), 0x8b8f92))); add(mergeGeometries(trim), std({ color: 0xd9dcde, roughness: .4 })); add(mergeGeometries(flat(wood)), dayMat(std({ color: 0x8f6740, roughness: .6, emissive: 0x3d2712, emissiveIntensity: .5 }), 0x7a5233)); add(mergeGeometries(glass), dayMat(basic({ color: 0x8a6d44 }), 0x4d606e)); makeGarages(T, refl, place);

  // --- street trees, park trees and flags
  const tr = [...(V.land === 'sand' ? [] : street0), ...(city.trees || [])];
  const wood2 = tr.map(([x, y, k, z]) => { const near = k > 1 && z < 5.5, kind = rnd() < (near ? .72 : .5) ? 0 : 1, t = .8 + rnd() * .4; return { x, y, kind, size: (kind ? 1.95 : 1.8) * z * (.85 + rnd() * .3) + 1.5, yaw: rnd() * 6.283, tint: [t * (.9 + rnd() * .2), t, t * (.85 + rnd() * .2)] }; }); let trees = null;
  const fl = []; for (let i = 0; i < T.n; i += 21) for (const q of [1, -1]) { const s = i * T.ds, main = Math.abs(mod(s - T.startS - 100 + T.length / 2, T.length) - T.length / 2) < 130; if (!T.street[i] && !(main && q < 0)) continue; fl.push(T.at(s, q * (T.edge(s, q) + 1.1))); }
  const fm = basic({ map: TX.flag(V.id), side: THREE.DoubleSide, color: 0x8f8a8a }); fm.onBeforeCompile = sh => { sh.uniforms.ft = waveU.t; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float ft;varying float fsh;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph=instanceMatrix[3][0]*.7+ft*5.;transformed.z+=sin(position.x*3.4-ph)*.2*position.x;transformed.y-=position.x*position.x*.11;fsh=.62+.38*cos(position.x*3.4-ph+.6)*min(1.,position.x*1.4);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float fsh;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb*=fsh;'); };
  const flags = inst(new THREE.PlaneGeometry(1.8, 1.2, 10, 1).translate(.9, 0, 0), fm, fl.length), poles = inst(new THREE.CylinderGeometry(.035, .05, 7, 6).translate(0, 3.5, 0), basic({ color: 0x6d7378 }), fl.length); fl.forEach((p, i) => { flags.setMatrixAt(i, M.compose(v3(p.x, 6.2, -p.y), Q.setFromEuler(E.set(0, .5 + (rnd() - .5) * .3, 0)), one)); poles.setMatrixAt(i, M.compose(v3(p.x, 0, -p.y), Q.identity(), one)); });

  // --- turn numbers on the outside of each corner
  V.turn.forEach((s, i) => { const r = rel(s), k = Math.floor(r / T.ds) % T.n, q = T.K[k] > 0 ? -1 : 1, b = r - 26, p = T.at(b, q * (T.edge(b, q) + .5)), o = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.12), basic({ map: TX.sign(i + 1, '#c9141f', '#ffffff'), color: 0xb0b0b0 })), back = new THREE.Mesh(o.geometry, basic({ color: 0x1b1e21, side: THREE.BackSide })); o.add(back); o.position.set(p.x, 2, -p.y); o.rotation.y = p.h - Math.PI / 2; refl.add(o); });

  return { clear, tick: city.tick || (() => {}), plant: lamps => { trees = makeTrees(wood2.length ? wood2 : [{ x: 9e3, y: 9e3, kind: 0, size: 1, yaw: 0, tint: [1, 1, 1] }], lamps); refl.add(trees);
    if (palms.length) { const o = makeTrees(palms.map(([x, y, h], i) => { const v = .86 + rnd() * .26; return { x, y, size: h * 1.12, yaw: rnd() * 6.28, kind: i % 3 ? 0 : 1, tint: [v * (.7 + rnd() * .1), v * .72, v * .6] }; }), lamps, true); for (const k of ['t', 'wet']) o.userData.u[k] = o.material.uniforms[k] = trees.userData.u[k]; refl.add(o); trees.userData.shade.add(o.userData.shade); o.userData.shade.visible = true; } }, get shade() { return trees.userData.shade; }, get treeU() { return trees.userData.u; }, far, waveU, flags, poles, pit: [T.startS + T.pit.r0, T.startS + T.pit.r1] };
}
