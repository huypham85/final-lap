// The safety car: a silver coupe with a light bar on the roof. Forward +X, up +Y, metres.
// The body is the Khronos "Car Concept" (CC BY 4.0, Darmstadt Graphics Group), packed by build/safety/pack.mjs; paint, lettering and lights are ours.
import * as THREE from 'three'; import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import data from '../safety/car.bin'; import treadUrl from '../safety/tread-n.webp'; import { merge } from './car-geo.js';
const R = .361, X0 = -1.88, LEN = 4.2, FONT = '"Titillium Web", sans-serif';
function load() {
  const b = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), n = new DataView(b).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, out = {};
  for (const [k, q] of Object.entries(H.parts)) {
    const g = new THREE.BufferGeometry(), p = new Uint16Array(b, o + q.p, q.n * 3), f = new Float32Array(q.n * 3); for (let i = 0; i < f.length; i++) f[i] = q.lo[i % 3] + p[i] / 65535 * q.sz[i % 3];
    g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(b, o + q.d, q.n * 3), 3, true)); g.setAttribute('ao', new THREE.BufferAttribute(new Uint8Array(b, o + q.a, q.n), 1, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(b, o + q.i, q.t), 1));
    if (q.c != null) { const c = new Uint8Array(b, o + q.c, q.n * 3), l = new Float32Array(q.n * 3); for (let i = 0; i < l.length; i++) l[i] = (c[i] / 255) ** 2; g.setAttribute('color', new THREE.BufferAttribute(l, 3)); } if (q.u != null) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(b, o + q.u, q.n * 2), 2)); out[k] = g;
  }
  return { geo: out, hubs: H.hubs };
}
// one sheet of decals: right side, left side, bonnet, tail. The shader lays each onto the body from its own direction
function decals() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 2048; const x = c.getContext('2d'), K = 2048 / LEN, INK = '#0b0d0f', LIME = '#c9e800'; x.textBaseline = 'middle';
  const word = (t, px, py, h, col, al = 'center', w = 1e4) => { x.font = `italic 900 ${h}px ${FONT}`; x.fillStyle = col; x.textAlign = al; x.fillText(t, px, py, w); };
  for (const left of [0, 1]) {
    x.save(); x.beginPath(); x.rect(0, left * 512, 2048, 512); x.clip(); x.translate(0, left * 512); const at = m => (left ? X0 + LEN - m : m - X0) * K, up = y => 512 - (y - .08) * K;
    // a lime flash that widens towards the tail, with a thin echo above it
    x.fillStyle = LIME; x.beginPath(); x.moveTo(at(1.05), up(.475)); x.lineTo(at(-1.9), up(.62)); x.lineTo(at(-1.9), up(.5)); x.lineTo(at(1.05), up(.462)); x.fill(); x.strokeStyle = INK; x.lineWidth = 4; x.beginPath(); x.moveTo(at(.98), up(.49)); x.lineTo(at(-1.9), up(.645)); x.stroke();
    word('SAFETY CAR', at(.1), up(.665), 92, INK); word('FINAL LAP', at(1.62), up(.56), 34, INK); x.restore();
  }
  word('SAFETY CAR', 1024, 1024 + 262, 300, LIME, 'center', 1500);
  // across the tail: a black band with the name, lime ends, and chevrons for whoever comes up behind
  x.save(); x.translate(0, 1536); x.fillStyle = INK; x.beginPath(); x.roundRect(250, 60, 1548, 250, 40); x.fill(); word('SAFETY CAR', 1024, 194, 210, '#f4f6f7'); x.beginPath(); x.rect(330, 352, 1388, 70); x.clip(); for (let i = -2; i < 16; i++) { x.fillStyle = i % 2 ? LIME : '#e0231a'; x.beginPath(); x.moveTo(330 + i * 100, 422); x.lineTo(430 + i * 100, 422); x.lineTo(500 + i * 100, 352); x.lineTo(400 + i * 100, 352); x.fill(); } x.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const vary = 'attribute float ao;varying float vAO;varying vec3 vO;varying vec3 vON;', HASH = 'float hh(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}';
function dress(m, U, kind, k) {
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vary).replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO=ao;vO=position;vON=normal;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAO;varying vec3 vO;varying vec3 vON;uniform sampler2D uDec;uniform float uLit;' + HASH)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{float o=mix(1.,vAO,${k.toFixed(2)});reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=o*uLit;reflectedLight.directSpecular*=mix(.4,1.,o);\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect*=o*uLit;\n#endif\n}`)
      .replace('#include <opaque_fragment>', `outgoingLight=min(outgoingLight,vec3(${kind === 'glass' ? '1.2' : '2.4'}));\n#include <opaque_fragment>`);
    if (kind === 'paint') f = f.replace('#include <map_fragment>', `{vec3 n=normalize(vON);vec2 q=vec2((vO.x-(${X0.toFixed(2)}))/${LEN.toFixed(2)},1.-(vO.y-.08)/${(LEN / 4).toFixed(3)});vec4 d=vec4(0.);
        vec2 dx=dFdx(vO.xy)/${LEN.toFixed(2)},dy=dFdy(vO.xy)/${LEN.toFixed(2)};
        if(abs(n.z)>.4&&q.y>0.&&q.y<1.)d=textureGrad(uDec,vec2(vO.z>0.?q.x:1.-q.x,1.-(q.y+(vO.z>0.?0.:1.))*.25),dx,dy);
        if(n.y>.6&&vO.x>1.5&&vO.x<1.86&&abs(vO.z)<.45){d=textureGrad(uDec,vec2(.5-vO.z/1.1,1.-(2.+(vO.x-1.5)/.36)*.25),vec2(dFdx(vO.z)/1.1,dFdx(vO.x)*.69),vec2(dFdy(vO.z)/1.1,dFdy(vO.x)*.69));}
        if(n.x<-.35&&vO.x<-1.45&&vO.y>.36&&vO.y<.8&&abs(vO.z)<.8)d=textureGrad(uDec,vec2(.5+vO.z/1.8,1.-(3.+(.8-vO.y)/.45)*.25),vec2(dFdx(vO.z)/1.8,dFdx(vO.y)*.55),vec2(dFdy(vO.z)/1.8,dFdy(vO.y)*.55));
        diffuseColor.rgb=mix(diffuseColor.rgb,d.rgb,d.a);decal=d.a;}`)
      .replace('void main() {', 'float decal=0.;\nvoid main() {')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.45,decal);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-decal;')
      // metal flakes under the lacquer, fading out before they get smaller than a pixel
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{vec3 a=abs(normalize(vON));vec2 p=(a.y>.6?vO.xz:a.z>.5?vO.xy:vO.zy)*620.;float fd=smoothstep(1.6,.35,length(fwidth(p)))*(1.-decal);if(fd>.01){vec2 c=floor(p);normal=normalize(normal+(vec3(hh(c),hh(c+17.3),hh(c+31.7))-.5)*.26*fd);}}`);
    // glass keeps its full reflections however clear it is
    if (kind === 'glass') f = f.replace('#include <opaque_fragment>', '{float s=clamp(max(totalSpecular.r,max(totalSpecular.g,totalSpecular.b)),0.,1.),a=clamp(diffuseColor.a+s,0.,1.);outgoingLight=(totalDiffuse*diffuseColor.a+totalSpecular)/max(a,.01);diffuseColor.a=a;}\n#include <opaque_fragment>');
    sh.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'pace-' + kind + k; return m;
}
const whole = g => { if (!g.attributes.ao) g.setAttribute('ao', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(1), 1)); return g; };
export function makePace() {
  const { geo, hubs } = load(), g = new THREE.Group(), body = new THREE.Group(), U = { uDec: { value: decals() }, uLit: { value: 1 } }; g.add(body);
  const mat = (color, roughness, metalness, o = {}, kind = 'plain', k = .85) => dress(new THREE.MeshPhysicalMaterial({ color, roughness, metalness, side: THREE.DoubleSide, ...o }), U, kind, k), add = (q, m, to = body, cast = true) => { const k = new THREE.Mesh(q, m); k.castShadow = cast; k.receiveShadow = true; to.add(k); return k; };
  const paint = mat(0x868c92, .27, .85, { clearcoat: 1, clearcoatRoughness: .03 }, 'paint', .45), black = mat(0x0b0c0d, .22, .1, { clearcoat: 1, clearcoatRoughness: .04 }, 'paint', .45), glass = mat(0x05080a, .02, 0, { transparent: true, opacity: .46, depthWrite: false, ior: 1.52 }, 'glass', 0), matt = mat(0xffffff, .62, 0, { vertexColors: true }), metal = mat(0xffffff, .24, .85, { vertexColors: true });
  const nm = new THREE.TextureLoader().load(treadUrl); nm.wrapS = nm.wrapT = THREE.RepeatWrapping; nm.repeat.set(1, 4); nm.anisotropy = 4; const tread = mat(0x141414, .82, 0, { normalMap: nm, normalScale: new THREE.Vector2(1.2, 1.2) }), rubber = mat(0x121213, .7, 0);
  add(geo.paint, paint); add(geo.black, black); add(geo.matt, matt); add(geo.metal, metal);
  // driver and seat belts, seen through the glass
  const suit = mat(0x1b1d20, .8, 0), shell = mat(0xe8eaec, .25, 0, { clearcoat: 1 }); { const t = new THREE.SphereGeometry(1, 20, 14); t.scale(.13, .24, .21); t.translate(.02, .52, 0); const a = [1, -1].map(q => { const v = new THREE.CapsuleGeometry(.042, .3, 4, 10); v.rotateZ(1.15); v.rotateY(.35 * q); v.translate(.22, .56, .17 * q); return v; }); add(whole(merge([t, ...a])), suit); const h = new THREE.SphereGeometry(.125, 24, 18); h.scale(1.12, 1, .94); h.translate(.0, .86, 0); add(whole(h), shell); const v = new THREE.SphereGeometry(.128, 20, 8, Math.PI * .62, Math.PI * .76, Math.PI * .38, Math.PI * .2); v.scale(1.12, 1, .94); v.translate(.004, .86, 0); add(whole(v), black); }
  const gl = add(geo.glass, glass, body); gl.renderOrder = 2;
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 7.6, 8.4) }), tailM = new THREE.MeshBasicMaterial(), turnM = new THREE.MeshBasicMaterial(); for (const [k, m] of [['head', lampM], ['tail', tailM], ['turn', turnM]]) body.add(new THREE.Mesh(geo[k], m));
  // light bar: a lacquered foot, two feet of LED modules behind a smoked lens, end caps, aerials
  const bar = new THREE.Group(); bar.position.set(-.1, 1.083, 0); body.add(bar); const rb = (w, h, d, r, x, y, z) => { const q = new RoundedBoxGeometry(w, h, d, 3, r).toNonIndexed(); q.translate(x, y, z); return q; };
  add(whole(merge([rb(.25, .022, 1.02, .01, 0, .034, 0), ...[1, -1].flatMap(q => [rb(.12, .05, .05, .012, 0, .01, .36 * q), rb(.205, .066, .035, .016, 0, .078, .497 * q)]), rb(.2, .066, .05, .012, 0, .078, 0)])), black, bar);
  const L = { uA: { value: 0 }, uB: { value: 0 }, uK: { value: 5 } }, lens = new THREE.MeshPhysicalMaterial({ color: 0x2a1503, roughness: .12, clearcoat: 1, clearcoatRoughness: .03 }); lens.onBeforeCompile = sh => { Object.assign(sh.uniforms, L); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;uniform float uA,uB,uK;').replace('#include <emissivemap_fragment>', `{float z=vO.z/.079,s=abs(fract(z)-.5),m=smoothstep(.47,.4,s),on=mod(floor(z),2.)<.5?uA:uB;vec2 c=vec2(vO.z/.0132,(vO.y-.078)/.0132);float w=length(fwidth(c)),d=mix(smoothstep(.46,.12,length(fract(c)-.5))*2.2,.75,smoothstep(.35,1.,w));totalEmissiveRadiance+=vec3(1.,.27,.012)*uK*on*m*d+vec3(.05,.014,.001)*m*d;diffuseColor.rgb*=.4+.6*m;}`); }; lens.customProgramCacheKey = () => 'pace-lens';
  add(merge([1, -1].map(q => rb(.18, .058, .45, .018, 0, .078, .252 * q))), lens, bar); for (const [x, z, h] of [[-.62, .3, .2], [-.62, -.3, .2]]) { const a = new THREE.CylinderGeometry(.0022, .004, h, 6); a.rotateZ(.5); a.translate(x - h * .24, 1.04 + h * .44, z); add(whole(a), matt); }
  // spokes turn into a haze when the wheels spin fast
  const hz = document.createElement('canvas'); hz.width = hz.height = 128; { const x = hz.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [a, c] of [[0, 'rgba(70,72,76,.95)'], [.16, 'rgba(40,41,44,.9)'], [.2, 'rgba(24,25,27,.8)'], [.62, 'rgba(26,27,29,.72)'], [.86, 'rgba(34,35,38,.8)'], [.9, 'rgba(120,122,126,.9)'], [.95, 'rgba(30,31,33,.95)'], [1, 'rgba(10,10,11,0)']]) q.addColorStop(a, c); x.fillStyle = q; x.fillRect(0, 0, 128, 128); } const hazeT = new THREE.CanvasTexture(hz); hazeT.colorSpace = THREE.SRGBColorSpace; const haze = new THREE.MeshStandardMaterial({ map: hazeT, transparent: true, color: 0x8a8a8a, opacity: 0, roughness: .75, metalness: 0, depthWrite: false }), disc = new THREE.CircleGeometry(.288, 40).rotateY(Math.PI).translate(0, 0, -.118);
  const wheels = ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'].map(k => { const hub = new THREE.Group(), s = new THREE.Group(), p = hubs[k], q = p[2] > 0 ? -1 : 1, side = new THREE.Group(); hub.position.set(p[0], R, p[2]); side.rotation.y = q < 0 ? Math.PI : 0; add(geo.w_metal, metal, s); add(geo.w_matt, rubber, s); add(geo.w_tread, tread, s); add(geo.k_metal, metal, side); const h = add(disc, haze, side, false); h.renderOrder = 1; side.add(s); hub.add(side); g.add(hub); return { hub, s, q }; });
  g.userData = { body, wheels, tailM, turnM, haze, L, U, spin: 0, env: [paint, black, glass, matt, metal, tread, rubber, suit, shell, lens, haze] }; g.visible = false; return g;
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Zv = new THREE.Vector3(0, 0, 1);
// the lights flash while it leads the field and go out on the lap it comes in
export function posePace(g, p, time, dt, lamp, phase, day) {
  const u = g.userData, dv = (p.v - (u.v ?? p.v)) / Math.max(dt, .001), dh = Math.atan2(Math.sin(p.h - (u.h ?? p.h)), Math.cos(p.h - (u.h ?? p.h))) / Math.max(dt, .001); u.v = p.v; u.h = p.h; const e = 1 - Math.exp(-dt * 5), cl = (x, a) => Math.max(-a, Math.min(a, x));
  u.p = (u.p || 0) + (cl(dv * .0026, .028) - (u.p || 0)) * e; u.r = (u.r || 0) + (cl(dh * p.v * .0036, .042) - (u.r || 0)) * e; u.st = (u.st || 0) + (cl(2.63 * dh / Math.max(6, p.v), .5) - (u.st || 0)) * e;
  g.position.set(p.x, 0, -p.y); g.rotation.set(0, p.h, 0); u.body.rotation.set(u.r, 0, u.p); u.spin = (u.spin + p.v * dt / R) % (Math.PI * 2); u.wheels.forEach((w, i) => { w.hub.rotation.y = i < 2 ? u.st : 0; w.s.rotation.z = -u.spin * w.q; }); u.haze.opacity = cl(Math.max(0, p.v - 9) / 22, .82);
  const f = time * 2.4 % 1, a = !p.in && (f < .1 || f > .16 && f < .26 || f > .32 && f < .42), b = !p.in && (f > .5 && f < .6 || f > .66 && f < .76 || f > .82 && f < .92); u.L.uA.value = a ? 1 : 0; u.L.uB.value = b ? 1 : 0; u.L.uK.value = day ? 9 : 6.5; const br = dv < -2.5; u.tailM.color.setRGB(br ? 7 : 1.7, .03, .03); u.turnM.color.setRGB(a ? 5 : .12, a ? 1.4 : .035, 0);
  u.U.uLit.value = day ? 1 : .55 + .6 * lamp; if (day) qa.identity(); else qa.setFromAxisAngle(Y, p.h).multiply(qb.setFromAxisAngle(Zv, phase)); for (const m of u.env) m.envMapRotation.setFromQuaternion(qa);
}
