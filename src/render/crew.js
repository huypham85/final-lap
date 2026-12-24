// People: one skinned figure in a race suit, drawn many times. Every joint is solved here from where
// the hips, hands and feet have to be, so a mechanic can run, kneel and hold on to a moving wheel.
import * as THREE from 'three';
import data from '../people/crew.bin'; import suitUrl from '../people/suit-n.webp';
import { TEAMS } from '../teams.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), q4 = () => new THREE.Quaternion(), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
export const loadFigure = () => {
  const dv = new DataView(data.buffer, data.byteOffset, data.byteLength), hl = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(data.subarray(4, 4 + hl))); let o = 4 + hl;
  const lv = head.lv.map(([n, m]) => { const g = new THREE.BufferGeometry(), raw = data.slice(o, o + n * 24), ib = new THREE.InterleavedBuffer(new Uint8Array(raw), 24); void ib; const p = new Float32Array(n * 3), nr = new Int8Array(n * 4), uv = new Uint16Array(n * 2), bi = new Uint8Array(n * 4), bw = new Uint8Array(n * 4), pa = new Uint8Array(n * 4), d2 = new DataView(raw.buffer);
    for (let i = 0; i < n; i++) { const k = i * 24; for (let a = 0; a < 3; a++) { p[i * 3 + a] = d2.getInt16(k + a * 2, true) / 15000; nr[i * 4 + a] = d2.getInt8(k + 8 + a); } pa[i * 4] = raw[k + 6]; pa[i * 4 + 1] = raw[k + 7]; uv[i * 2] = d2.getUint16(k + 12, true); uv[i * 2 + 1] = d2.getUint16(k + 14, true); for (let a = 0; a < 4; a++) { bi[i * 4 + a] = raw[k + 16 + a]; bw[i * 4 + a] = raw[k + 20 + a]; } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nr, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('bI', new THREE.BufferAttribute(bi, 4)); g.setAttribute('bW', new THREE.BufferAttribute(bw, 4, true)); g.setAttribute('pa', new THREE.BufferAttribute(pa, 4));
    o += n * 24; const ix = new Uint16Array(m); for (let i = 0; i < m; i++) ix[i] = dv.getUint16(o + i * 2, true); o += m * 2 + (m & 1) * 2; g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; });
  return { bones: head.bones, lv };
};
// names on the suits: one row per team, dark or light to suit the cloth
function names() { const c = document.createElement('canvas'); c.width = 1024; c.height = 128 * TEAMS.length; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; TEAMS.forEach((t, i) => { g.font = 'italic 700 104px "Titillium Web"'; g.fillText(t.name.toUpperCase(), 512, i * 128 + 68, 960); }); const t = new THREE.CanvasTexture(c); t.anisotropy = 8; return t; }

export function makeCrew(refl, max) {
  const F = loadFigure(), NB = F.bones.length, id = n => F.bones.findIndex(b => b[0] === n), rest = F.bones.map(b => V(b[2], b[3], b[4])), par = F.bones.map(b => b[1]);
  const tex = new Float32Array(max * NB * 3 * 4), bt = new THREE.DataTexture(tex, NB * 3, max, THREE.RGBAFormat, THREE.FloatType), nm = new THREE.TextureLoader().load(suitUrl), nt = names(); nm.anisotropy = 4;
  const U = { uB: { value: bt }, uN: { value: nm }, uName: { value: nt }, uWet: { value: 0 } };
  const skinV = `uniform sampler2D uB;attribute vec4 bI,bW,pa;attribute float row;mat4 bone(float b){int x=int(b)*3,y=int(row+.5);vec4 a=texelFetch(uB,ivec2(x,y),0),c=texelFetch(uB,ivec2(x+1,y),0),d=texelFetch(uB,ivec2(x+2,y),0);return mat4(a.x,c.x,d.x,0.,a.y,c.y,d.y,0.,a.z,c.z,d.z,0.,a.w,c.w,d.w,1.);}
    mat4 skinM(){return bone(bI.x)*bW.x+bone(bI.y)*bW.y+bone(bI.z)*bW.z+bone(bI.w)*bW.w;}`;
  const mat = new THREE.MeshStandardMaterial({ roughness: .82, metalness: 0 });
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${skinV}attribute vec4 cA,cB;varying vec3 bp;varying vec2 su;varying vec2 pt;varying vec4 vA,vB;varying mat3 vS;`)
      .replace('#include <beginnormal_vertex>', 'mat4 sk=skinM();vec3 objectNormal=mat3(sk)*normal.xyz;vS=normalMatrix*mat3(instanceMatrix)*mat3(sk);bp=position;su=uv;pt=pa.xy;vA=cA;vB=cB;').replace('#include <begin_vertex>', 'vec3 transformed=(sk*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uN,uName;uniform float uWet;varying vec3 bp;varying vec2 su;varying vec2 pt;varying vec4 vA,vB;varying mat3 vS;float part,ao,cloth;
      float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float bnd(float d,float w){float f=max(fwidth(d),1e-4);return 1.-smoothstep(w-f,w+f,abs(d));}`)
      .replace('#include <map_fragment>', `part=floor(pt.x+.5);ao=pt.y/255.;cloth=part<.5?1.:0.;vec3 base=vA.rgb,alt=vB.rgb,c=base;float az=abs(bp.z),y=bp.y;
        if(part<.5){ // the suit: yoke and side panels, belt, zip, seams, knee patches, a name front and back
          float arm=smoothstep(.2,.23,az)*step(1.,y),torso=step(.96,y)*(1.-arm);
          float yoke=smoothstep(-.004,.004,y-1.415+az*.22)*step(.9,y);float side=smoothstep(-.004,.004,az-(.158+.03*sin(y*4.)))*(1.-arm)*step(y,1.4)*step(.95,y);float leg=(1.-step(.95,y))*smoothstep(-.003,.003,az-.205+.03*(1.-y));
          c=mix(c,alt,max(yoke*step(.5,vB.a),max(side,leg)));
          float seam=max(bnd(y-1.415+az*.22,.0022)*step(.9,y),max(bnd(az-(.158+.03*sin(y*4.)),.002)*torso*step(y,1.4),bnd(bp.z,.0035)*step(0.,bp.x)*step(.94,y)));seam=max(seam,bnd(y-.965,.003));
          float belt=bnd(y-1.01,.024)*(1.-arm);c=mix(c,vec3(.018),belt);c=mix(c,vec3(.35),belt*bnd(bp.z,.028)*step(0.,bp.x)*.6);
          float kn=(1.-smoothstep(.095,.105,length(vec2((y-.52)*.8,az-.155))))*step(.02,bp.x);c=mix(c,vec3(.02),kn*.8);
          float cuff=smoothstep(.0,.006,az-.485);c=mix(c,vec3(.02),cuff*step(.9,y));c*=1.-.55*seam;
          vec2 n=vec2(bp.x>0.?-bp.z:bp.z,0.);float back=step(bp.x,0.);vec2 q=vec2(n.x/(back>.5?.27:.17)+.5,(y-(back>.5?1.29:1.335))/(back>.5?.034:.0215)*.5+.5);
          if(torso>.5&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){float row=vB.a>.5?vA.a:vA.a;float t=texture2D(uName,vec2(q.x,1.-(row+1.-q.y)/${TEAMS.length}.)).a;float lum=dot(yoke>.5&&vB.a>.5?alt:c,vec3(.3,.6,.1));c=mix(c,lum>.3?vec3(.012):vec3(.75),t);}
          vec2 wv=vec2(su.x*1500.,su.y*2300.);float near=smoothstep(.9,.25,length(fwidth(wv)));c*=1.+near*.16*(sin(wv.x*3.14)*sin(wv.y*3.14));c*=.9+.2*hh(floor(su*220.));}
        else if(part<1.5)c=vec3(.016,.016,.018)+.03*step(.5,fract(bp.y*90.))*0.;else if(part<2.5)c=vec3(.02)+vec3(.16)*step(bp.y,.022);else if(part<3.5){c=mix(base,alt,step(.5,fract((bp.z+.2)*2.5)));c=mix(base,alt,bnd(bp.z,.03));c=mix(c,vec3(.02),step(bp.y,1.55)*step(.06,bp.x));}else if(part<4.5)c=vec3(.02,.02,.022);else c=vec3(.006,.007,.009);
        c*=mix(vec3(1.),vec3(.62),uWet*cloth);diffuseColor.rgb=c*mix(.35,1.,ao);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=part<.5?mix(.86,.5,uWet):part<2.5?.6:part<3.5?.22:part<4.5?.9:.06;')
      .replace('#include <normal_fragment_maps>', 'if(part<.5){vec3 nb=texture2D(uN,su).xyz*2.-1.;normal=normalize(vS*nb);}')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*ao;reflectedLight.directSpecular*=mix(.4,1.,ao);'); };
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = sh => { sh.uniforms.uB = U.uB; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + skinV).replace('#include <begin_vertex>', 'vec3 transformed=(skinM()*vec4(position,1.)).xyz;'); };
  const mesh = F.lv.map((g0, k) => { const n = k ? max : Math.min(max, 40), g = g0; for (const [a, s] of [['row', 1], ['cA', 4], ['cB', 4]]) g.setAttribute(a, new THREE.InstancedBufferAttribute(new Float32Array(n * s), s).setUsage(THREE.DynamicDrawUsage)); const m = new THREE.InstancedMesh(g, mat, n); m.customDepthMaterial = depth; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.count = 0; m.userData.cap = n; refl.add(m); return m; });

  // --- solver. A pose is given in the figure's own frame: x ahead, y up, z to its right.
  const Q = F.bones.map(q4), P = F.bones.map(() => V()), B = Object.fromEntries(['root', 'spine04', 'spine02', 'neck01', 'head'].map(n => [n, id(n)])), S = s => ({ sh: id('shoulder01.' + s), ua: id('upperarm01.' + s), fa: id('lowerarm01.' + s), ha: id('wrist.' + s), th: id('upperleg01.' + s), sn: id('lowerleg01.' + s), ft: id('foot.' + s) }), L = S('L'), Rr = S('R');
  const a = V(), b = V(), c = V(), d = V(), e = V(), tq = q4(), tq2 = q4(), eu = new THREE.Euler(), one = V(1, 1, 1), m4 = new THREE.Matrix4();
  const fk = i => { const p = par[i]; P[i].copy(rest[i]).sub(rest[p]).applyQuaternion(Q[p]).add(P[p]); };
  function limb(u, l, x, to, pole) { const pr = par[u]; fk(u); const l1 = rest[l].distanceTo(rest[u]), l2 = rest[x].distanceTo(rest[l]); d.copy(to).sub(P[u]); const D = clamp(d.length(), .12, l1 + l2 - .004); d.normalize(); e.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const h1 = (l1 * l1 + D * D - l2 * l2) / (2 * D), h2 = Math.sqrt(Math.max(0, l1 * l1 - h1 * h1)); a.copy(d).multiplyScalar(h1).addScaledVector(e, h2).normalize();
    b.copy(rest[l]).sub(rest[u]).applyQuaternion(Q[pr]).normalize(); Q[u].copy(tq.setFromUnitVectors(b, a)).multiply(Q[pr]); fk(l); c.copy(P[u]).addScaledVector(d, D).sub(P[l]).normalize(); b.copy(rest[x]).sub(rest[l]).applyQuaternion(Q[u]).normalize(); Q[l].copy(tq.setFromUnitVectors(b, c)).multiply(Q[u]); fk(x); }
  // p: hip {x,y,z}, lean/twist/tilt of the trunk, look {pitch,yaw}, hands hl hr, feet fl fr (heel height, pitch), elbow and knee directions
  function solve(row, p) {
    P[0].set(p.hip.x, p.hip.y, p.hip.z); Q[0].setFromEuler(eu.set(p.roll || 0, p.yaw || 0, -(p.lean || 0) * .45, 'YZX')); for (const [i, k] of [[B.spine04, .3], [B.spine02, .25]]) { fk(i); Q[i].setFromEuler(eu.set((p.side || 0) * .5, (p.twist || 0) * .5, -(p.lean || 0) * k, 'YZX')).premultiply(Q[par[i]]); }
    fk(B.neck01); Q[B.neck01].setFromEuler(eu.set(0, (p.lookY || 0) * .5, -(p.look || 0) * .4, 'YZX')).premultiply(Q[B.spine02]); fk(B.head); Q[B.head].setFromEuler(eu.set(0, (p.lookY || 0) * .5, -(p.look || 0) * .6, 'YZX')).premultiply(Q[B.neck01]);
    for (const [A, h, f, s] of [[L, p.hl, p.fl, -1], [Rr, p.hr, p.fr, 1]]) { fk(A.sh); Q[A.sh].copy(Q[B.spine02]).premultiply(tq2.setFromEuler(eu.set((p.shrug || 0) * s * -.25, 0, 0))); limb(A.ua, A.fa, A.ha, c.copy(h).clone(), p.elbow ? V(p.elbow.x, p.elbow.y, p.elbow.z * s) : V(-.55, -.7, s * .5)); Q[A.ha].copy(Q[A.fa]); const kn = f.k || V(1, .1, s * .12); limb(A.th, A.sn, A.ft, V(f.x, f.y, f.z), kn); Q[A.ft].setFromEuler(eu.set(0, f.yaw ?? -s * .12, -(f.p || 0), 'YZX')); }
    for (let i = 0; i < NB; i++) { m4.makeRotationFromQuaternion(Q[i]); a.copy(rest[i]).applyMatrix4(m4); const t = m4.elements, k = (row * NB + i) * 12; tex[k] = t[0]; tex[k + 1] = t[4]; tex[k + 2] = t[8]; tex[k + 3] = P[i].x - a.x; tex[k + 4] = t[1]; tex[k + 5] = t[5]; tex[k + 6] = t[9]; tex[k + 7] = P[i].y - a.y; tex[k + 8] = t[2]; tex[k + 9] = t[6]; tex[k + 10] = t[10]; tex[k + 11] = P[i].z - a.z; }
  }
  const hipY = rest[0].y, ank = rest[L.ft].y, R0 = { hipY, ank, reach: rest[L.fa].distanceTo(rest[L.ua]) + rest[L.ha].distanceTo(rest[L.fa]) };
  // ready-made stances
  const stand = (t, k = 0) => { const s = Math.sin(t * .7 + k * 2.1) * .012, br = Math.sin(t * 1.7 + k) * .004; return { hip: V(-.01, hipY - .012, s), lean: .05 + br, side: -s * 1.5, look: .02 + .05 * Math.sin(t * .31 + k), lookY: .3 * Math.sin(t * .23 + k * 1.7), hl: V(.1 + br, .86, -.27), hr: V(.09 - br, .87, .27), fl: V(-.03, ank, -.13), fr: V(.02, ank, .14), elbow: V(-.8, -.2, .5) }; };
  const run = (ph, w) => { const f = s => { const u = ph + (s < 0 ? 0 : Math.PI), x = Math.sin(u) * .42 * w, y = Math.max(0, Math.cos(u)) * .24 * w; return Object.assign(V(x - .04, ank + y, s * .09), { p: -.5 * w * Math.max(0, -Math.sin(u)) + .15 * w * Math.max(0, Math.sin(u)) }); }, sw = Math.sin(ph) * w; return { hip: V(0, hipY - .05 * w + .035 * w * Math.abs(Math.sin(ph)), 0), lean: .05 + .2 * w, twist: sw * .22, look: -.08, fl: f(-1), fr: f(1), hl: V(.13 - sw * .27, 1.04 + .1 * w, -.24 + .05 * w), hr: V(.13 + sw * .27, 1.04 + .1 * w, .24 - .05 * w), elbow: V(-1, -.35, .35) }; };
  const kneel = (lean = .35, h = 0) => ({ hip: V(-.16, .5 + h, 0), lean, look: .1, hl: V(.4, .5, -.16), hr: V(.4, .5, .16), fl: Object.assign(V(.27, ank, -.15), { k: V(1, .3, -.15) }), fr: Object.assign(V(-.52, ank + .04, .13), { p: 1.05, k: V(.9, -.6, .1) }), elbow: V(-.4, -.55, .75) });
  const mixP = (A, B2, t) => { if (t <= 0) return A; if (t >= 1) return B2; const o = {}; for (const k of ['hip', 'hl', 'hr', 'fl', 'fr']) { o[k] = V().lerpVectors(A[k], B2[k], t); } for (const k of ['fl', 'fr']) { o[k].p = lerp(A[k].p || 0, B2[k].p || 0, t); if (A[k].k || B2[k].k) o[k].k = (A[k].k || V(1, .1, 0)).clone().lerp(B2[k].k || V(1, .1, 0), t); } for (const k of ['lean', 'side', 'twist', 'look', 'lookY', 'yaw', 'roll', 'shrug']) o[k] = lerp(A[k] || 0, B2[k] || 0, t); const dE = V(-.55, -.7, .5); o.elbow = (A.elbow || dE).clone().lerp(B2.elbow || dE, t); return o; };
  const lin = h => new THREE.Color(h), cols = TEAMS.map((t, i) => { const bright = lin(t.base).r + lin(t.base).g + lin(t.base).b; return { A: [...lin(t.base).multiplyScalar(bright > 1.2 ? .8 : 1).toArray(), i], B: [...lin(bright < .06 ? t.hi : t.alt).toArray(), i % 2] }; });
  let n = 0; const count = [0, 0], M = new THREE.Matrix4(), v = V(), rq = q4(), Yx = V(0, 1, 0);
  return { U, R0, stand, run, kneel, mixP, mesh,
    begin() { n = 0; count[0] = count[1] = 0; },
    // x, z on the ground, heading as in three (rotation.y), pose, team, near = fine model
    add(x, z, yaw, pose, team, near, size = 1) { if (n >= max) return; let k = near ? 0 : 1; if (count[k] >= mesh[k].userData.cap) k = 1; const m = mesh[k], i = count[k]++; solve(n, pose); m.setMatrixAt(i, M.compose(v.set(x, 0, z), rq.setFromAxisAngle(Yx, yaw), one).scale(e.setScalar(size))); const g = m.geometry.attributes; g.row.array[i] = n; g.cA.array.set(cols[team].A, i * 4); g.cB.array.set(cols[team].B, i * 4); n++; },
    end() { mesh.forEach((m, k) => { m.count = count[k]; m.visible = count[k] > 0; if (!count[k]) return; m.instanceMatrix.needsUpdate = true; for (const q of ['row', 'cA', 'cB']) m.geometry.attributes[q].needsUpdate = true; }); if (n) bt.needsUpdate = true; } };
}
