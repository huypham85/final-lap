import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js'; import { CopyShader } from 'three/addons/shaders/CopyShader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DAY, FOG } from './day.js';

// Spray: each puff is thrown once by the CPU, then flies on the GPU.
function puffNoise() { // soft cloud detail, painted once and shared by every puff
  const S = 128, d = new Uint8Array(S * S * 4), g = [6, 14, 30].map(f => ({ f, v: Float32Array.from({ length: f * f }, Math.random) })), at = ({ f, v }, x, y) => { x *= f; y *= f; const i = Math.floor(x), j = Math.floor(y), u = (x - i) ** 2 * (3 - 2 * (x - i)), w = (y - j) ** 2 * (3 - 2 * (y - j)), p = (a, b) => v[(b % f) * f + a % f]; return (p(i, j) * (1 - u) + p(i + 1, j) * u) * (1 - w) + (p(i, j + 1) * (1 - u) + p(i + 1, j + 1) * u) * w; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const n = at(g[0], x / S, y / S) * .55 + at(g[1], x / S, y / S) * .3 + at(g[2], x / S, y / S) * .22; d.fill(Math.min(255, n * 238), (y * S + x) * 4, (y * S + x) * 4 + 4); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// Debris and sparks: carbon shards that bounce and lie on the road for a while, and glowing streaks from the floor
export function makeDebris(N = 220, M = 260) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.4, .5, .06, -.3, -.1, 0, .5, .5, .06, -.3, .35, -.05, .45, -.1, 0, .5], 3)); g.computeVertexNormals();
  const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N), sp = new THREE.InstancedMesh(new THREE.BoxGeometry(1, .012, .012), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 4, 1.1) }), M), group = new THREE.Group(); group.add(o, sp); o.frustumCulled = sp.frustumCulled = false; o.setColorAt(0, new THREE.Color());
  const S = [], K = [], X = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color(), U = new THREE.Vector3(1, 0, 0), D = new THREE.Vector3(), R = k => (Math.random() - .5) * k; let on = true;
  return { mesh: group, clear() { S.length = K.length = 0; on = true; },
    burst(x, y, vx, vy, p, col, light) { // map metres, 0..1 strength
      for (let i = 0, n = Math.round(5 + p * 30); i < n; i++) { const f = .35 + Math.random() * .5, k = Math.random() < .5, c = k ? [.012, .013, .015] : C.set(col).toArray(), b = .25 + .75 * light; S.push({ x: x + R(.7), y: .15 + Math.random() * .5, z: -y + R(.7), vx: vx * f + R(9), vy: 1.5 + Math.random() * (3 + p * 5), vz: -vy * f + R(9), a: R(6), b: R(6), wa: R(30), wb: R(30), s: .03 + Math.random() ** 3 * (.12 + .26 * p), c: c.map(v => v * b), t: 0 }); if (S.length > N) S.shift(); } this.sparks(x, y, vx, vy, Math.round(6 + p * 26)); },
    sparks(x, y, vx, vy, n) { for (let i = 0; i < n; i++) { const f = .55 + Math.random() * .4; K.push({ x: x + R(.5), y: .06, z: -y + R(.5), vx: vx * f + R(7), vy: .6 + Math.random() * 3.6, vz: -vy * f + R(7), t: 0, l: .25 + Math.random() * .55 }); if (K.length > M) K.shift(); } },
    update(dt) { if (!on && !S.length && !K.length) return; on = !!(S.length || K.length);
      for (const s of S) { s.t += dt; if (s.rest) continue; s.vy -= 9.81 * dt; const k = Math.exp(-dt * 1.3); s.vx *= k; s.vz *= k; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.a += s.wa * dt; s.b += s.wb * dt; if (s.y < .02) { s.y = .02; s.vy *= -.3; s.vx *= .6; s.vz *= .6; s.wa *= .5; s.wb *= .5; if (Math.hypot(s.vx, s.vz) < .7) { s.rest = 1; s.a = s.b = 0; } } }
      while (S.length && S[0].t > 40) S.shift(); for (const s of K) { s.t += dt; s.vy -= 9.81 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < .02) { s.y = .02; s.vy *= -.45; } } for (let i = K.length; i--;) if (K[i].t > K[i].l) K.splice(i, 1);
      S.forEach((s, i) => { o.setMatrixAt(i, X.compose(P.set(s.x, s.y, s.z), Q.setFromEuler(E.set(s.a, s.wa, s.b)), Z.setScalar(s.s))); o.setColorAt(i, C.setRGB(...s.c)); }); K.forEach((s, i) => { D.set(s.vx, s.vy, s.vz); const v = D.length(); sp.setMatrixAt(i, X.compose(P.set(s.x, s.y, s.z), Q.setFromUnitVectors(U, D.divideScalar(v || 1)), Z.set(Math.min(1.1, .03 + v * .014), 1 - s.t / s.l * .7, 1 - s.t / s.l * .7))); });
      o.count = S.length; sp.count = K.length; o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = sp.instanceMatrix.needsUpdate = true; } };
}

export function makeSpray(max = 7000) {
  const base = new THREE.InstancedBufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); base.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(-99), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), C = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  for (const x of [A, B, C]) x.setUsage(THREE.DynamicDrawUsage); base.setAttribute('a', A); base.setAttribute('b', B); base.setAttribute('c', C);
  const u = { t: { value: 0 }, own: { value: 1 }, me: { value: 1 }, fog: { value: FOG }, uDay: DAY, near: { value: 1 }, nz: { value: puffNoise() } };
  const m = new THREE.Mesh(base, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 a,b,c;uniform float t,own,me,near,uDay;varying vec2 q;varying float al,seed,k,dz;varying vec3 col;
    void main(){float age=t-a.w,life=b.w,x=age/life;if(age<0.||x>=1.){gl_Position=vec4(2.,2.,2.,1.);return;}
      bool drop=c.x<0.;float sz=abs(c.x);seed=fract(a.x*7.13+a.w*3.7);k=drop?1.:0.;
      float dr=drop?1.6:2.6;vec3 p=a.xyz+b.xyz*(1.-exp(-dr*age))/dr;p.y+=drop?-4.9*age*age:.35*age;
      vec3 vel=b.xyz*exp(-dr*age);if(drop)vel.y-=9.8*age;if(!drop)p.x+=age*1.2;p.y=max(p.y,.03);
      vec4 mv=viewMatrix*modelMatrix*vec4(p,1.);dz=-mv.z;float g=drop?sz:sz*(.3+1.7*sqrt(x)+1.7*x);
      vec2 o=position.xy;if(drop){vec4 v2=viewMatrix*modelMatrix*vec4(vel,0.);vec2 dir=normalize(v2.xy+1e-4);float L=1.+min(length(v2.xy)*.22,7.);o=dir*position.y*L+vec2(-dir.y,dir.x)*position.x;}
      else{float an=seed*6.28+age*(seed-.5)*1.6;o=mat2(cos(an),sin(an),-sin(an),cos(an))*o;}
      mv.xy+=o*g;gl_Position=projectionMatrix*mv;q=position.xy;
      float ow=abs(c.w-me)<.5?own:1.;al=(drop?.55:.46)*c.z*(drop?1.-x:smoothstep(0.,.07,x)*pow(1.-x,1.5))*ow*smoothstep(1.2*near,(drop?4.:9.)*near,dz);
      float L=c.y;float red=L>2.?1.:0.;L-=red*4.;col=vec3(.44,.49,.55)*(.12+L)*(1.+.5*uDay);col+=red*vec3(.62,.03,.02)*exp(-age*11.);}`,
    fragmentShader: `varying vec2 q;varying float al,seed,k,dz;varying vec3 col;uniform vec3 fog;uniform sampler2D nz;
    void main(){float r=dot(q,q);if(r>1.)discard;float d=k>.5?1.-r:pow(1.-r,1.15)*smoothstep(.22,.85,texture2D(nz,q*.27+vec2(seed*7.3,seed*3.1)).r*1.071)*1.55;float A=clamp(al*d,0.,1.);vec3 c=col*(k>.5?1.5:.85+.4*q.y*0.);c=mix(c,fog,1.-exp(-dz*.0045));gl_FragColor=vec4(c*A,A);}` }));
  m.material.vertexShader = m.material.vertexShader; m.frustumCulled = false; m.renderOrder = 5; base.instanceCount = max;
  let i = 0, lo = 1e9, hi = -1;
  return { mesh: m, u, clear() { A.array.fill(-99); A.needsUpdate = true; },
    emit(x, y, z, vx, vy, vz, t, life, size, light, alpha, own, drop, red) { const k = i * 4; A.array.set([x, y, z, t], k); B.array.set([vx, vy, vz, life], k); C.array.set([drop ? -size : size, light + (red ? 4 : 0), alpha, own], k); i = (i + 1) % max; lo = 0; },
    flush() { if (lo === 0) { A.needsUpdate = B.needsUpdate = C.needsUpdate = true; lo = 1; } } };
}

export function makeRain(n = 9000) {
  const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const a = [Math.random(), Math.random(), Math.random()]; p.set([...a, ...a], i * 6); e[i * 2 + 1] = 1; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
  const u = { t: { value: 0 }, cv: { value: new THREE.Vector3() }, box: { value: new THREE.Vector3(44, 22, 44) }, I: { value: 1 } };
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: u,
    vertexShader: `attribute float e;uniform float t,I;uniform vec3 cv,box;varying float a;void main(){vec3 v=vec3(1.6,-10.5-position.x*3.,.8);vec3 c=cameraPosition;vec3 p=position*box+v*t;p=mod(p-c+box*.5,box)-box*.5;float d=length(p);p+=(v-cv)*e*.0105;p+=c;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);a=(.025+.19*smoothstep(20.,3.,d))*smoothstep(2.,6.,d)*step(0.,p.y)*I;}`,
    fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.62,.7,.8)*a,1.);}' })); m.frustumCulled = false; m.renderOrder = 6; return { mesh: m, u };
}

const Final = { uniforms: { ex: { value: 1.5 }, vg: { value: .62 }, sa: { value: 1.05 }, ct: { value: 0 }, ca: { value: .0005 }, tDiffuse: { value: null }, t: { value: 0 }, blur: { value: 0 }, drops: { value: .5 }, asp: { value: 1.6 }, hit: { value: 0 }, fade: { value: 0 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float ex,vg,sa,ct,ca,t,blur,drops,asp,hit,fade;
  float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  vec3 lay(vec2 uv,float s,float tt){vec2 g=uv*s;g.y+=tt*.35;vec2 i=floor(g),f=fract(g)-.5;float r=h(i),r2=h(i+9.7);float life=fract(tt*.22+r*7.);vec2 o=(vec2(r,r2)-.5)*.6;vec2 d=f-o;d.y*=.8;float R=.05+.12*r2;float m=smoothstep(R,R*.55,length(d))*step(.62,r)*smoothstep(1.,.55,life)*smoothstep(0.,.04,life);return vec3(d/R*m,m);}
  vec3 aces(vec3 x){x*=.92;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
  void main(){vec2 uv=v;vec2 a=vec2((v.x-.5)*asp,v.y);float dm=0.;if(drops>.01){vec3 d=lay(a,7.,t)+lay(a*1.3+3.,12.,t*1.3);d*=smoothstep(.12,.5,length(v-.5))*.9+.1;uv-=d.xy*.045*drops;dm=d.z*drops;}
    vec2 c=uv-vec2(.5,.53);float w=blur*smoothstep(.18,.75,length(c));vec3 col=vec3(0.);float j=h(gl_FragCoord.xy+fract(t)*17.);
    vec2 e=(v-.5)*dot(v-.5,v-.5)*ca*8.; // colour fringe: all three channels take the same blur
    if(w>.001){for(int i=0;i<8;i++){vec2 q=uv-c*w*(float(i)+j)/8.;col+=vec3(texture2D(tDiffuse,q+e).r,texture2D(tDiffuse,q).g,texture2D(tDiffuse,q-e).b);}col/=8.;}else col=vec3(texture2D(tDiffuse,uv+e).r,texture2D(tDiffuse,uv).g,texture2D(tDiffuse,uv-e).b);
    col*=1.+dm*.25;col=aces(max(vec3(0.),col*ex-.0045));float l=dot(col,vec3(.3,.6,.1));col=mix(vec3(l),col,sa);col=mix(col,col*vec3(.95,1.,1.06),1.-l);
    col=pow(col,vec3(1./2.2));col=mix(col,col*col*(3.-2.*col),ct);vec2 q=v-.5;col*=1.-dot(q,q)*vg;col+=(h(gl_FragCoord.xy+fract(t*7.)*91.)-.5)*.022;col*=1.-fade;gl_FragColor=vec4(col,1.);}` };

// the scene is drawn once into a multisampled buffer; every later pass works on the resolved copy
class ScenePass extends Pass {
  constructor(scene, camera) { super(); this.scene = scene; this.camera = camera; this.needsSwap = false; this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.quad = new FullScreenQuad(new THREE.ShaderMaterial({ uniforms: THREE.UniformsUtils.clone(CopyShader.uniforms), vertexShader: CopyShader.vertexShader, fragmentShader: CopyShader.fragmentShader, depthTest: false, depthWrite: false })); }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(r, write, read) { r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.camera); this.quad.material.uniforms.tDiffuse.value = this.rt.texture; r.setRenderTarget(read); this.quad.render(r); }
}
export function makePost(renderer, scene, camera) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 0 }), comp = new EffectComposer(renderer, rt), main = new ScenePass(scene, camera);
  comp.addPass(main); const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .7, 1.25); const bs = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => bs(w / 2, h / 2); comp.addPass(bloom); const fin = new ShaderPass(Final); comp.addPass(fin);
  return { comp, bloom, main, u: fin.uniforms, setSamples(n) { if (main.rt.samples !== n) { main.rt.samples = n; main.rt.dispose(); } } };
}
