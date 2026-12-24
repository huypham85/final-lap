// My Dinh around the circuit. Building footprints and floors follow OpenStreetMap (c) OpenStreetMap contributors, ODbL.
// Map metres (x east, y north) become three.js (x, 0, -y).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import * as TX from './tex.js'; import { dayMat } from './day.js'; import { mod } from '../track.js'; import { weatherWall } from './scans.js';
const rnd = TX.rnd;
// x0, x1, y0, y1, floors: the box a building fills on the map, sides north-south and east-west
export const TOWERS = [[1658,1720,1009,1048,39],[262,308,1260,1316,15],[276,310,1329,1362,15],[439,496,1189,1225,12],[343,401,1221,1257,12],[486,590,1005,1104,14],[9,158,1117,1225,8],[54,63,1335,1381,18],[63,99,1321,1367,18],[1043,1074,757,789,21],[950,1019,765,787,17],[1097,1125,813,841,22],[1313,1387,598,639,9],[1367,1434,-492,-463,8],[984,1034,32,77,23],[981,1103,-629,-508,6],[733,824,1853,1951,42],[460,511,1882,1937,30],[481,531,1942,1997,30],[334,410,1868,1927,30],[222,257,1411,1459,15],[236,275,1472,1519,18],[263,295,1532,1583,15],[391,441,1642,1752,21],[364,399,1575,1630,21],[636,689,1677,1719,15],[565,621,1710,1741,15],[688,750,1096,1193,6],[761,807,1078,1110,24],[823,866,1061,1101,24],[736,769,-205,-173,6],[871,930,171,239,5],[876,927,312,359,6],[879,912,503,531,5],[753,787,1297,1369,16],[678,728,1371,1438,14],[719,749,1513,1563,14],[664,730,1469,1499,14],[1400,1464,1393,1457,25],[1559,1618,1252,1322,28],[1640,1675,1297,1352,30],[1536,1574,1348,1389,25],[1575,1623,1337,1366,29],[1596,1676,-102,-38,18],[1212,1349,-358,-274,15],[1312,1353,-138,-112,9],[1554,1706,-381,-248,8],[978,1035,-517,-469,9],[1278,1410,-762,-633,4],[-248,-196,1514,1543,25],[-184,-133,1510,1540,25],[-106,-49,1371,1458,25],[-219,-97,1854,1914,39],[-240,-158,1951,2018,37],[-118,-37,1906,1973,37],[-695,-644,1393,1443,20],[-737,-691,1423,1471,20],[-703,-659,1482,1526,20],[-87,-21,513,621,6],[-951,-684,-887,-731,7],[1442,1480,-610,-570,7],[113,137,-656,-633,3],[915,948,-881,-858,4],[713,777,-924,-863,5],[1572,1602,-816,-784,4]];

// Buildings that stand at an angle: centre x, y, length, depth, bearing of the long side (radians), floors
export const ANGLED = [[784, -556, 87, 34, Math.atan2(-.794, .608), 4]];
// metres from a point to a building's outline, 0 inside it
export const outside = ([cx, cy, w, d, a], x, y) => { const c = Math.cos(a), s = Math.sin(a), X = x - cx, Y = y - cy; return Math.hypot(Math.max(0, Math.abs(X * c + Y * s) - w / 2), Math.max(0, Math.abs(Y * c - X * s) - d / 2)); };
export const footprints = [...TOWERS.map(([a, b, c, d]) => [(a + b) / 2, (c + d) / 2, b - a, d - c, 0]), ...ANGLED];

export function hanoi(K) {
  const { T, refl, basic, std, add, v3, clear, pushBox, PAL, HOUSE, ROOF, ps, facadeDay, boxes } = K;
  for (const [x0, x1, y0, y1, f] of TOWERS) { pushBox(x0, x1, y0, y1, f * 3.3 + 3, PAL[Math.floor(rnd() * 4)]); if (f > 11) pushBox(x0 + (x1 - x0) * .3, x0 + (x1 - x0) * .7, y0 + (y1 - y0) * .3, y0 + (y1 - y0) * .7, f * 3.3 + 8, [.5, .5, .5]); }
  for (const [x, y, w, d, a, f] of ANGLED) { pushBox(-w / 2, w / 2, -d / 2, d / 2, f * 3.3 + 3, PAL[0]); boxes.at(-1).rotateY(a).translate(x, 0, -y); }
  // tube houses of Phu Do and Me Tri: narrow fronts, three to six floors
  const inBox = (x, y, m) => footprints.some(f => outside(f, x, y) < m), used = new Set(); let made = 0;
  for (let i = 0; i < 5000 && made < 620; i++) { const zone = rnd(), a = rnd(), b = rnd(), [x, y] = zone < .45 ? [-380 + a * 1050, -720 - b * 330] : zone < .8 ? [820 + a * 520, -420 + b * 1050] : [1130 + a * 330, -1150 + b * 640], key = Math.round(x / 9) + ',' + Math.round(y / 16); if (used.has(key) || inBox(x, y, 10)) continue; const c = clear(x, y); if (c < 22 || c > 420) continue; used.add(key); made++; const gx = Math.round(x / 9) * 9, gy = Math.round(y / 16) * 16, f = 3 + Math.floor(rnd() * 4), t = .55 + rnd() * .35; pushBox(gx - 3.4 - rnd(), gx + 3.4 + rnd(), gy - 6, gy + 6, f * 3.3 + 1, [t * 1.08, t, t * .86], .5, HOUSE[made * 5 % 7], ROOF[made * 3 % 4]); }

  // --- My Dinh National Stadium: a bowl with two roofs hung from arches
  const cx = 200, cy = 277, sweep = (prof, a0, a1, n, A = 98, B = 114) => { const p = [], uv = [], ix = [], m = prof.length; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a); prof.forEach(([o, y, z = 0], j) => { p.push(cx + (A + o) * c, y + z * Math.cos((a - (a0 + a1) / 2) / (a1 - a0) * Math.PI), -(cy + (B + o) * s)); uv.push(i / n, j / (m - 1)); }); } for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j; ix.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const conc = weatherWall(std({ color: 0x8d9296, roughness: .7, side: THREE.DoubleSide, emissive: 0x14171b })), roofM = std({ color: 0xd5dade, roughness: .35, side: THREE.DoubleSide, emissive: 0x2a3036 }), rib = TX.bowl(); rib.repeat.set(64, 1);
  add(sweep([[6, 0], [6, 5.2], [8, 5.4]], 0, Math.PI * 2, 96), conc); add(sweep([[0, 5.2], [4, 17]], 0, Math.PI * 2, 128), basic({ map: rib, side: THREE.DoubleSide })); add(sweep([[4, 17], [6, 20.5], [4.5, 21], [-34, 5]], 0, Math.PI * 2, 96), conc);
  const arch = [], cable = []; for (const q of [0, Math.PI]) { add(sweep([[9, 24, 3], [-10, 29, 7], [-36, 31, 9]], q - 1.08, q + 1.08, 48), roofM); add(sweep([[-36, 30.4, 9], [-36.6, 30.9, 9]], q - 1.0, q + 1.0, 48), basic({ color: new THREE.Color(3.4, 3.5, 3.7), side: THREE.DoubleSide })); const sx = q ? -1 : 1, P = []; for (let i = 0; i <= 24; i++) { const t = i / 12 - 1; P.push(v3(cx + sx * 66, 14 + 42 * (1 - t * t), -(cy + t * 88))); } arch.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), 60, 1.5, 8)); for (let i = 3; i < 22; i += 2) { const a = P[i], b = v3(cx + sx * 72, 38, a.z), d = a.y - 38; if (d > 1) cable.push(new THREE.CylinderGeometry(.09, .09, d, 4).translate(a.x, a.y - d / 2, a.z)); } }
  add(mergeGeometries(arch), basic({ color: 0xaeb7bf })); add(mergeGeometries(cable), basic({ color: 0x6b7278 }));

  // --- park trees
  const busy = (x, y) => ((x - cx) / 125) ** 2 + ((y - cy) / 140) ** 2 < 1 || inBox(x, y, 6) || (q => q.d > 8 && q.d < 58 && Math.abs(mod(q.s - ps + T.length / 2, T.length) - T.length / 2) < 290)(T.project(x, y));
  const tr = [];
  for (let i = 0; i < 9000 && tr.length < 1150 - K.street.length; i++) { const x = -430 + rnd() * 1650, y = -1080 + rnd() * 1860, c = clear(x, y); if (c > 19 && c < 170 && !busy(x, y) && !(x > 820 && y > -420) && !(y < -700 && x < 700)) tr.push([x, y, rnd() < .22 ? Math.floor(rnd() * 2) : 2 + Math.floor(rnd() * 2), 4.2 + rnd() * 2.6]); }

  // --- Landmark 72, 2 km to the east: kept on its true bearing at the horizon
  const far = new THREE.Group(), tex = TX.facade(), tower = (w, h, x, z) => { const g = new THREE.BoxGeometry(w, h, w * .8), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 24, uv.getY(i) * h / 48); const o = new THREE.Mesh(g, dayMat(basic({ map: tex, color: 0xb4bcc6, fog: false }), 0x8fa3b5, { map: facadeDay, fog: true })); o.position.set(x, h / 2, z); far.add(o); }; tower(25, 146, 780, 0); tower(17, 88, 770, -52); tower(17, 88, 775, 46); const tip = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), basic({ color: new THREE.Color(5, .2, .15), fog: false })); tip.position.set(780, 148, 0); far.add(tip); 
  return { trees: tr, far };
}
