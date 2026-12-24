import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './tex.js'; import { SPEC } from '../physics.js';
import { HALF_WIDTH, KERB, mod } from '../track.js'; import { makeHanoi } from './hanoi.js'; import { SCAN, weatherBoard, weatherWall } from './scans.js';
export const LAMP_GAP = 46;
export const FOG = new THREE.Color(.0195, .0225, .027);
const rnd = TX.rnd;

const NOISE = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n2(p)*.55+n2(p*2.1+7.)*.28+n2(p*4.3+3.)*.17;}`;

// a marshal panel is a grid of LEDs, not a lit sheet
const ledPanel = m => { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=uv;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <map_fragment>', 'vec2 g=vQ*vec2(24.,16.);float d=smoothstep(.46,.2,length(fract(g)-.5)),lw=length(fwidth(g));diffuseColor.rgb*=mix(.06+1.5*d,.5,smoothstep(.4,1.1,lw));'); }; return m; };

export function makeWorld(T, renderer) {
  const scene = new THREE.Scene(), refl = new THREE.Group(); scene.add(refl);
  const lampOf = s => { const e = mod(s - T.startS + LAMP_GAP / 2, LAMP_GAP) - LAMP_GAP / 2; return .24 + .76 * Math.exp(-(e * e) / 170); };

  // --- sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { c: { value: FOG } },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 c;${NOISE}void main(){vec3 d=normalize(p);float y=max(d.y,0.);float cl=fbm(d.xz/(y+.25)*1.6);vec3 s=c*mix(1.2,.07+.26*cl,smoothstep(0.,.3,y));float a=atan(d.x,d.z);
      float hill=.006+.016*h2(vec2(floor(a*46.),1.))+.03*step(.8,h2(vec2(floor(a*29.),5.)))*h2(vec2(floor(a*29.),9.));float m=step(d.y,hill);vec3 hc=c*(.42+.4*smoothstep(hill,0.,d.y));
      vec2 g=vec2(a*190.,d.y*190.);float r=h2(floor(g));float dt=step(.965,r)*smoothstep(.32,.05,length(fract(g)-.5))*step(d.y,hill-.002)*step(0.,d.y);hc+=mix(vec3(1.,.62,.28),vec3(.8,.9,1.),step(.985,r))*dt*.5;
      s=mix(s,hc,m);s+=vec3(.06,.042,.026)*exp(-abs(d.y)*11.)*(.5+n2(vec2(a*2.,5.)));gl_FragColor=vec4(s,1.);}` }));
  sky.renderOrder = -10; refl.add(sky);

  // --- road, kerbs, grass: one ribbon with a wet shader
  const U = { uRefl: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uFog: { value: FOG }, uCar: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e5, 1e5, 1, 0)) }, uTail: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e5, 1e5, 0, 0)) }, uLine: { value: 0 }, uHQ: { value: 1 }, uWet: { value: 1 }, uRain: { value: 1 }, uFogD: { value: .0052 }, tRoad: { value: SCAN.road }, tGrass: { value: SCAN.grass } };
  const lane = [-7.9, -7, -5.5, -4, -2.5, -1, 1, 2.5, 4, 5.5, 7, 7.9], colsAt = k => { const l = T.wall[0][k], q = T.wall[1][k]; return [-q, -(q + 7.9) / 2, ...lane, (l + 7.9) / 2, l]; }, nc = 16, pos = [], aa = [], bb = [], cc = [], idx = [];
  const guide = T.speedProfile(.88), guideD = T.speedProfile(.88 * 1.3);
  for (let i = 0; i <= T.n; i++) { const k = i % T.n, s = i * T.ds, slowOf = g => { let q = 0; for (let j = 0; j < 60; j += 6) q = Math.max(q, g[k] - g[(k + j) % T.n]); return Math.min(1, q / 14); }, sw = slowOf(guide), sd = slowOf(guideD);
    for (const d of colsAt(k)) { cc.push(T.street[k], T.kerb[k], T.wall[d > 0 ? 0 : 1][k]); pos.push(T.X[k] - T.TY[k] * d, 0, -(T.Y[k] + T.TX[k] * d)); aa.push(d, s, T.water(s, d), lampOf(s)); bb.push(T.line[k], sw, sd); } }
  for (let i = 0; i < T.n; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; idx.push(a, c, b, b, c, d); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 4)); rg.setAttribute('aB', new THREE.Float32BufferAttribute(bb, 3)); rg.setAttribute('aC', new THREE.Float32BufferAttribute(cc, 3)); rg.setIndex(idx);
  const roadMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aA;attribute vec3 aB,aC;varying vec4 vA;varying vec3 vB,vC;varying vec3 vP;void main(){vA=aA;vB=aB;vC=aC;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec4 vA;varying vec3 vB,vC;varying vec3 vP;uniform float uWet,uRain,uFogD;uniform sampler2D uRefl,tRoad,tGrass;uniform vec2 uRes;uniform float uTime,uLine,uHQ;uniform vec3 uFog;uniform vec4 uCar[5];uniform vec4 uTail[5];${NOISE}
    float ring(vec2 p,float t){vec2 i=floor(p);vec2 f=fract(p)-.5;float r=h2(i+floor(t+h2(i)));vec2 o=vec2(r-.5,fract(r*17.)-.5)*.5;float a=fract(t+h2(i));float d=length(f-o);return sin((d-a*.45)*60.)*smoothstep(.09,.0,abs(d-a*.45))*(1.-a);}
    void main(){
      float d=vA.x,s=vA.y,ad=abs(d),lamp=vA.w;vec2 w=vP.xz;vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;float det=exp(-dist*.03);
      float big=fbm(w*.16),mid=fbm(w*.9);
      float road=1.-smoothstep(${HALF_WIDTH.toFixed(2)}-.03,${HALF_WIDTH.toFixed(2)}+.03,ad),kerb=(1.-road)*(1.-smoothstep(${(HALF_WIDTH + KERB).toFixed(2)}-.04,${(HALF_WIDTH + KERB).toFixed(2)}+.04,ad)),grass=1.-road-kerb;
      float px=length(fwidth(w));float near=smoothstep(.05,.006,px);
      vec3 r1=texture2D(tRoad,w*.5).rgb,r2=texture2D(tRoad,mat2(.8,.6,-.6,.8)*w*.173).rgb;float agg=clamp(r1.r+(r2.r-.5)*.45,0.,1.);vec2 nn=(r1.gb-.5)*2.+(r2.gb-.5);float ag2=r2.r,fine=r1.r;
      vec3 asphalt=vec3(.05,.0515,.054)*(.8+.34*(mid-.5)+1.5*(agg-.5)+.12*(ag2-.5));asphalt*=1.+dot(nn,normalize(V.xz+1e-4))*mix(1.1,.5,uWet);
      float lane=smoothstep(.035,.008,abs(abs(d)-2.15+.05*n2(vec2(s*.12,2.))));asphalt*=1.-.42*lane;   // paving joints
      float patchy=step(.86,h2(vec2(floor(s/23.),floor((d+6.5)/4.3))));asphalt*=1.-.2*patchy;
      float cr=abs(n2(w*.75+n2(w*3.)*.5)-.5);asphalt*=1.-.4*smoothstep(.012,.002,cr)*step(.62,big)*smoothstep(.12,.02,px);
      float bz=max(vB.y,vB.z);float sk=n2(vec2(d*7.,s*.035+3.))*.6+n2(vec2(d*19.,s*.05))*.4;float skid=smoothstep(.6,.78,sk)*exp(-pow((d-vB.x)/2.6,2.))*(.12+.88*smoothstep(.1,.5,bz));asphalt*=1.-.55*skid;
      float tw=abs(abs(d-vB.x)-.8);float worn=exp(-pow((d-vB.x)/1.7,2.))*.55+.6*exp(-pow(tw/.32,2.));asphalt*=1.-.3*worn;
      float lw=clamp(uWet-.55*worn*uWet*(1.-uWet)*2.,0.,1.);asphalt*=mix(vec3(1.22,1.17,1.1),vec3(1.),lw);
      float edge=smoothstep(.075,.06,abs(ad-6.22));asphalt=mix(asphalt,vec3(.56,.57,.57)*(.75+.35*agg),edge*(.62+.38*smoothstep(.25,.5,n2(w*6.))));
      float ss=s-${T.startS.toFixed(2)};
      if(ss>-.2&&ss<1.8&&ad<6.2){vec2 q=floor(vec2(d*1.25,ss*1.25));asphalt=mix(vec3(.03),vec3(.7),mod(q.x+q.y,2.));}
      for(int i=0;i<11;i++){float gs=-8.-float(i)*8.;float side=mod(float(i),2.)<.5?2.8:-2.8;float x=ss-gs,y=abs(d-side);if((abs(x)<.09&&y<1.3)||(abs(y-1.3)<.06&&x<0.&&x>-1.4))asphalt=vec3(.6);}
      float kb=step(.5,fract(s/3.2));vec3 kc=mix(vec3(.30,.014,.012),vec3(.40,.40,.39),kb);float rid=sin((ad-6.5)*38.);kc*=(.82+.18*rid*smoothstep(.05,.01,px))*(.62+.5*mid)*(.86+.28*agg);kc*=1.-.5*smoothstep(.5,.8,n2(vec2(d*3.,s*.09)))*smoothstep(.9,.2,ad-6.5);kc*=1.-.7*smoothstep(.05,.0,fract(s/3.2)*3.2);
      vec3 g1=pow(texture2D(tGrass,w*.42).rgb,vec3(2.2)),g2=pow(texture2D(tGrass,mat2(.6,.8,-.8,.6)*w*.13).rgb,vec3(2.2));float bl=clamp(dot(g1,vec3(5.)),0.,1.);float mow=.5+.5*smoothstep(-.15,.15,sin(s*.36));
      vec3 gc=(g1*.75+g2*.45)*vec3(.20,.37,.20)*(.72+.5*big)*(.86+.2*mow);gc=mix(gc,vec3(.03,.025,.016)*(.6+.7*bl),smoothstep(.66,.8,n2(w*.45+5.))*smoothstep(3.,.4,ad-7.8)*.8);
      gc=mix(gc,vec3(.043,.043,.044)*(.6+.35*fine+.5*agg),smoothstep(vC.z-1.5,vC.z-1.35,ad));
      float st=vC.x;vec3 pave=asphalt*vec3(1.12,1.1,1.07)*(.85+.3*mid);pave*=1.-.5*smoothstep(.05,.02,abs(ad-7.9));gc=mix(gc,pave,st);kc=mix(gc,kc,smoothstep(.35,.65,vC.y));
      float dash=smoothstep(.09,.06,abs(abs(d)-2.15))*step(fract(s/7.5),.4)*st;asphalt=mix(asphalt,vec3(.3,.3,.29)*(.6+.6*agg),dash*(.35+.4*smoothstep(.3,.6,n2(w*4.))));
      vec3 alb=asphalt*road+kc*kerb+gc*grass;
      // wetness: film everywhere, mirror pools where water stands
      float pool=smoothstep(.42,.62,vA.z*.85*mix(.55,1.,lw)+big*.42-.12-.2*(1.-lw))*road*smoothstep(.12,.6,lw);float wet=mix(mix(.62,.8,mid),1.,pool)*road+.6*kerb+mix(.12,.66,st)*grass;wet*=mix(.012,1.,smoothstep(0.,.75,lw));
      if(uLine>.5&&road>.5){float nd=mix(vB.z,vB.y,uWet);float l=smoothstep(.2,.12,abs(d-vB.x))*step(.35,fract(s/5.));vec3 lc=mix(vec3(.05,.8,.35),vec3(1.,.08,.04),smoothstep(.15,.75,nd));lc=mix(lc,vec3(1.,.6,.05),smoothstep(.1,.35,nd)*(1.-smoothstep(.5,.8,nd)));alb=mix(alb,lc*1.1,l*.75);}
      vec2 rp=vec2(n2(w*1.7+uTime*1.3)-.5,n2(w*1.7+31.-uTime*1.1)-.5)*.35;
      float rg=0.;if(dist<45.)rg=(ring(w*2.6,uTime*1.9)+ring(w*3.7+4.,uTime*2.3))*det*uRain;
      vec2 tex=((r2.gb-.5)*1.2+nn*1.5)*(1.-pool);
      vec2 off=vec2(.5,1.15)*(rp*mix(.35,1.,uRain)+tex+rg*.8)*.011*(.35+4./(dist+3.));
      vec2 uv=gl_FragCoord.xy/uRes;float spread=mix(.085,.034,pool)*mix(1.,2.2,grass*(1.-st))*(.4+7./(dist+6.));
      vec3 rf=vec3(0.);float tws=0.;float j=h2(gl_FragCoord.xy+fract(uTime)*61.)-.5;
      for(int i=0;i<9;i++){float t=(float(i)+j)/4.-1.;float k=exp(-t*t*1.6);vec3 c=texture2D(uRefl,clamp(uv+off+vec2(t*.05*off.x,t*spread),.001,.999)).rgb;rf+=min(c,vec3(5.))*k;tws+=k;}
      rf/=tws;
      float F=.028+.972*pow(1.-max(V.y,0.),5.);F=mix(F*.8+.03,F+.05,pool);
      vec3 light=vec3(.92,.97,1.05)*(.06+1.6*lamp);
      for(int i=0;i<5;i++){vec2 r=w-uCar[i].xy;if(dot(r,r)>900.)continue;vec2 l=vec2(r.x*uCar[i].z-r.y*uCar[i].w,r.x*uCar[i].w+r.y*uCar[i].z);float sh=smoothstep(1.35,.55,length(l/vec2(2.35,.95)));vec2 tp=vec2(l.x-(l.x>0.?${SPEC.a.toFixed(3)}:-${SPEC.b.toFixed(3)}),abs(l.y)-${SPEC.tw.toFixed(3)});float ct=exp(-dot(tp*vec2(3.2,3.6),tp*vec2(3.2,3.6)));sh=max(sh,ct*.95);light*=1.-.9*sh;rf*=1.-.72*sh;
        vec2 q=w-uTail[i].xy;light+=vec3(1.1,.02,.014)*uTail[i].z/(1.+dot(q,q)*.55);}
      vec3 col=alb*light*(1.-.5*wet*road)+rf*F*wet*mix(2.3,1.5,pool);
      // splash glints
      vec2 gc2=w*7.;float gr=h2(floor(gc2)+floor(uTime*15.));float gl=step(.985,gr)*smoothstep(.13,.02,length(fract(gc2)-.5))*smoothstep(26.,5.,dist)*road;col+=gl*.085*lamp*uRain;
      float f=1.-exp(-pow(dist*uFogD,1.35));col=mix(col,uFog*(.75+.5*lamp),f);
      gl_FragColor=vec4(col,1.);}` });
  const road = new THREE.Mesh(rg, roadMat); road.frustumCulled = false; scene.add(road);
  scene.fog = new THREE.FogExp2(FOG, .0048);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000).rotateX(-Math.PI / 2).translate(400, 0, 0), new THREE.MeshStandardMaterial({ color: 0x0b120a, roughness: .95 })); ground.position.y = -.06; scene.add(ground);

  // --- walls, sponsor boards, debris fence
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), v3 = (x, y, z) => new THREE.Vector3(x, y, z), C = new THREE.Color();
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; refl.add(o); return o; };
  const ad = TX.boards(), mesh = TX.fence(), steel = new THREE.MeshStandardMaterial({ color: 0x5a6167, roughness: .42, metalness: .75 }), darkSteel = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: .45, metalness: .6 });
  for (const q of [1, -1]) {
    const strip = (y0, y1, uvs, off, off1 = off, hi = 1) => { const p = [], uv = [], ix = [], col = []; for (let i = 0; i <= T.n; i++) { const k = i % T.n, L = lampOf(i * T.ds) * hi, u = i / T.n * uvs * q; for (const [y, o, v] of [[y0, off, 0], [y1, off1, 1]]) { const d = q * (T.wall[q > 0 ? 0 : 1][k] + o); p.push(T.X[k] - T.TY[k] * d, y, -(T.Y[k] + T.TX[k] * d)); uv.push(u, off ? v * (y1 - y0) * 2.2 : v); col.push(L, L, L); } if (i < T.n) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return g; };
    refl.add(new THREE.Mesh(strip(.12, 1.06, Math.round(T.length / 64), 0), weatherBoard(new THREE.MeshBasicMaterial({ map: ad, vertexColors: true, side: THREE.DoubleSide, color: 0x676b70 }), U.uWet)));
    refl.add(new THREE.Mesh(strip(0, .12, 1, 0), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x0d0e10, side: THREE.DoubleSide })), new THREE.Mesh(strip(1.06, 1.1, 1, 0, .35), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x4a4f54, side: THREE.DoubleSide })));
    const fm = new THREE.MeshBasicMaterial({ map: mesh, vertexColors: true, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }); refl.add(new THREE.Mesh(strip(1.1, 3.5, Math.round(T.length * 2.2), .34), fm), new THREE.Mesh(strip(3.5, 4.15, Math.round(T.length * 2.2), .34, -.35), fm));
    for (const y of [1.9, 2.7, 3.5]) refl.add(new THREE.Mesh(strip(y, y + .025, 1, .33), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x565c62, side: THREE.DoubleSide })));
  }
  const np = Math.floor(T.length / 4), postG = mergeGeometries([new THREE.BoxGeometry(.09, 3.5, .09).translate(0, 1.75, 0), new THREE.BoxGeometry(.08, .08, .95).rotateX(.75).translate(0, 3.8, -.34)]), fp = inst(postG, steel, np * 2);
  for (let i = 0; i < np; i++) for (const q of [0, 1]) { const sd = q ? -1 : 1, p = T.at(i * 4, sd * (T.edge(i * 4, sd) + .4)); fp.setMatrixAt(i * 2 + q, M.compose(v3(p.x, 0, -p.y), Q.setFromEuler(E.set(0, p.h + (q ? 0 : Math.PI), 0)), v3(1, 1, 1))); }

  const HN = makeHanoi(T, refl, lampOf), inPit = s => mod(s - HN.pit[0], T.length) < HN.pit[1] - HN.pit[0];

  // --- floodlights: a head of eight lamps on each mast, with a visible beam in the rain
  const lamps = []; const nl = Math.floor(T.length / LAMP_GAP);
  for (let i = 0; i < nl; i++) { const s = T.startS + i * LAMP_GAP, q = i % 2 && !inPit(s) ? 1 : -1, p = T.at(s, q * (T.edge(s, q) + 2.6)); lamps.push({ x: p.x, z: -p.y, h: p.h, q }); }
  HN.plant(lamps);
  const pole = inst(mergeGeometries([new THREE.CylinderGeometry(.08, .17, 13, 10).translate(0, 6.5, 0), new THREE.BoxGeometry(3, .09, .12).translate(0, 12.72, 0), new THREE.BoxGeometry(3, .09, .12).translate(0, 13.32, 0), new THREE.BoxGeometry(.6, 1, .5).translate(0, .5, .1)]), steel, lamps.length);
  const cells = [], hous = []; for (let i = 0; i < 4; i++) for (const y of [0, .6]) { cells.push(new THREE.CircleGeometry(.21, 20).rotateX(.5).translate(-1.05 + i * .7, y, .24)); hous.push(new THREE.CylinderGeometry(.24, .13, .3, 16).rotateX(Math.PI / 2 + .5).translate(-1.05 + i * .7, y + .06, .1)); }
  // bloom only sees what is on screen, so a lamp dims towards the edge instead of its glare vanishing in one frame
  const lampM = new THREE.MeshBasicMaterial({ color: new THREE.Color(17, 18, 19.5), fog: false, side: THREE.DoubleSide }); lampM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float ed;').replace('#include <project_vertex>', '#include <project_vertex>\nvec2 e2=abs(gl_Position.xy)/max(gl_Position.w,.01);ed=1.-smoothstep(.6,1.,max(e2.x,e2.y));'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float ed;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.04+.96*ed*ed;'); };
  const head = inst(mergeGeometries(cells), lampM, lamps.length), shell = inst(mergeGeometries(hous), darkSteel, lamps.length);
  const beamU = { k: { value: 1 } }, beam = inst(new THREE.ConeGeometry(8.2, 13.2, 28, 1, true).translate(0, -6.6, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: beamU, vertexShader: 'varying float y;varying vec3 n,v;void main(){y=-position.y/13.2;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y;varying vec3 n,v;uniform float k;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.6)*smoothstep(2.,14.,length(v));gl_FragColor=vec4(vec3(.72,.82,.95)*e*pow(max(0.,1.-y),1.7)*.085*k,1.);}' }), lamps.length);
  lamps.forEach((l, i) => { const ry = l.h + (l.q > 0 ? 0 : Math.PI); Q.setFromEuler(E.set(0, ry, 0)); pole.setMatrixAt(i, M.compose(v3(l.x, 0, l.z), Q, v3(1, 1, 1))); for (const o of [head, shell]) o.setMatrixAt(i, M.compose(v3(l.x, 12.8, l.z), Q, v3(1, 1, 1))); beam.setMatrixAt(i, M.compose(v3(l.x, 13, l.z), Q.setFromEuler(E.set(-.55, ry, 0, 'YXZ')), v3(1, 1, 1))); });
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l.x, 13.1, l.z]), 3));
  const glow = new THREE.Points(gp, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 900 }, haze: { value: 1 } }, vertexShader: 'uniform float h;varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=min(h*13./d,900.);f=exp(-d*.0045)*smoothstep(3.,14.,d);}', fragmentShader: 'varying float f;uniform float haze;void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),mix(5.,2.8,haze))*mix(.6,1.,haze);gl_FragColor=vec4(vec3(.8,.9,1.)*a*.36*f,1.);}' })); glow.frustumCulled = false; refl.add(glow);

  // --- grandstands: steps, seats, people, roof on trusses
  const stands = [[-300, 270, -1], [10, 230, -1], [395, 130, 1], [1690, 90, -1], [3290, 170, -1], [3590, 170, -1], [5050, 60, -1]], who = [], conc = [], roofs = [], truss = [], strips = [], seatM = [];
  for (const [s0, len, q] of stands) for (let a = 0; a < len; a += 10) {
    const p = T.at(T.startS + s0 + a, q * (T.edge(T.startS + s0 + a, q) + 6)), rot = p.h, bk = T.at(T.startS + s0 + a, q * (T.edge(T.startS + s0 + a, q) + 16)); if (HN.clear(bk.x, bk.y) < 5) continue; const Wp = (lx, y, out) => { const o = q * out; return [p.x + Math.cos(rot) * lx - Math.sin(rot) * o, y, -(p.y + Math.sin(rot) * lx + Math.cos(rot) * o)]; }, put = (g, lx, y, out, arr, rx = 0) => { g.rotateX(rx); g.rotateY(rot); g.translate(...Wp(lx, y, out)); arr.push(g); };
    for (let r = 0; r < 14; r++) { const h = 1.7 + r * .52; put(new THREE.BoxGeometry(10.5, h, .86), 0, h / 2, r * .85, conc); for (let x = -4.6; x < 4.9; x += .55) { if (Math.abs(x) < .35) continue; seatM.push([...Wp(x, h + .22, r * .85 + .22), rot, r]); if (rnd() < .86) who.push([...Wp(x + rnd() * .1, h + .52, r * .85 + .05), rot + (q > 0 ? 0 : Math.PI), Math.floor(rnd() * 32)]); } }
    put(new THREE.BoxGeometry(10.5, 13, .3), 0, 6.5, 12.6, conc); put(new THREE.BoxGeometry(10.6, .16, 14.5), 0, 13.4, 5.6, roofs, q * -.07); put(new THREE.BoxGeometry(10.6, .7, .12), 0, 13.0, -1.6, roofs);
    for (const x of [-5, 0]) { put(new THREE.BoxGeometry(.16, .16, 14), x, 12.9, 5.6, truss, q * -.07); put(new THREE.BoxGeometry(.2, 13, .2), x, 6.5, 12.2, truss); put(new THREE.BoxGeometry(.12, 7, .12), x, 10.2, 9.6, truss, q * .9); }
    for (const x of [-3.2, 0, 3.2]) put(new THREE.BoxGeometry(1.7, .06, .16), x, 12.75, 1.5, strips);
  }
  refl.add(new THREE.Mesh(mergeGeometries(conc), weatherWall(new THREE.MeshStandardMaterial({ color: 0x4a4e50, roughness: .85 }))), new THREE.Mesh(mergeGeometries(roofs), new THREE.MeshStandardMaterial({ color: 0x3f454b, roughness: .4, metalness: .5 })), new THREE.Mesh(mergeGeometries(truss), steel), new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 3.9, 3.3) })));
  const seats = inst(new THREE.PlaneGeometry(.44, .42), new THREE.MeshStandardMaterial({ roughness: .5, side: THREE.DoubleSide }), seatM.length); seatM.forEach((p, i) => { seats.setMatrixAt(i, M.compose(v3(p[0], p[1], p[2]), Q.setFromEuler(E.set(0, p[3], 0)), v3(1, 1, 1))); seats.setColorAt(i, C.setHex(p[4] % 5 === 0 ? 0x4a4f55 : 0x1a2740)); });
  const cg = new THREE.PlaneGeometry(.86, .86), cell = new Float32Array(who.length); const crowdM = new THREE.MeshBasicMaterial({ map: TX.people(), alphaTest: .5, side: THREE.DoubleSide, color: 0x6d7278 }); crowdM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((mod(cell,8.)+uv.x)/8.,1.-(floor(cell/8.)+1.-uv.y)/4.);'); };
  const crowd = inst(cg, crowdM, who.length); who.forEach((p, i) => { cell[i] = p[4]; crowd.setMatrixAt(i, M.compose(v3(p[0], p[1], p[2]), Q.setFromEuler(E.set(0, p[3], 0)), v3(rnd() < .5 ? -1 : 1, 1, 1))); crowd.setColorAt(i, C.setScalar(.55 + rnd() * .55)); }); cg.setAttribute('cell', new THREE.InstancedBufferAttribute(cell, 1));

  // --- start gantry with five lights, pit building
  const st = T.at(T.startS + 6), gantry = new THREE.Group(); gantry.position.set(st.x, 0, -st.y); gantry.rotation.y = st.h;
  const bx = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); gantry.add(o); return o; };
  const gz = { 1: T.edge(T.startS + 6, -1) + .7, [-1]: -T.edge(T.startS + 6, 1) - .7 }, gc = (gz[1] + gz[-1]) / 2, gw = gz[1] - gz[-1];
  for (const q of [1, -1]) { for (const x of [-.45, .45]) bx(.14, 7.9, .14, x, 3.95, gz[q], darkSteel); for (let y = .6; y < 7.6; y += .9) { const o = bx(1.05, .06, .06, 0, y, gz[q], darkSteel); o.rotation.z = (Math.round(y / .9) % 2 ? 1 : -1) * .75; } }
  bx(.9, 1.7, gw + .3, 0, 7.6, gc, darkSteel);
  const ch = document.createElement('canvas'); ch.width = 2048; ch.height = 136; const c2 = ch.getContext('2d'); c2.fillStyle = '#0c0d0f'; c2.fillRect(0, 0, 2048, 136); for (const x0 of [0, 1504]) for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c2.fillStyle = (i + j) % 2 ? '#0c0d0f' : '#f2f3f4'; c2.fillRect(x0 + i * 34, j * 34, 34, 34); } c2.fillStyle = '#fff'; c2.font = 'italic 700 104px "Titillium Web"'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText('HANOI CIRCUIT', 1024, 74, 880); const cht = new THREE.CanvasTexture(ch); cht.colorSpace = THREE.SRGBColorSpace; cht.anisotropy = 8;
  for (const q of [1, -1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(gw + .1, 1.6), new THREE.MeshBasicMaterial({ map: cht, color: 0xa4a8ac })); o.position.set(.47 * q, 7.6, gc); o.rotation.y = q * Math.PI / 2; gantry.add(o); }
  const lights = [0, 1, 2, 3, 4].map(i => { bx(.24, 1.35, .66, -.6, 6.0, (i - 2) * .9, darkSteel); const m = new THREE.MeshBasicMaterial({ color: 0x140202 }); for (const y of [5.72, 6.28]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, .06, 24).rotateZ(Math.PI / 2), m); o.position.set(-.74, y, (i - 2) * .9); gantry.add(o); } return m; });
  refl.add(gantry);
  // --- marshal light panels
  const pn = 40, pan = inst(new THREE.BoxGeometry(1.1, .8, .12), darkSteel, pn), panL = inst(new THREE.PlaneGeometry(.96, .66), ledPanel(new THREE.MeshBasicMaterial({ color: new THREE.Color(.04, .85, .22), side: THREE.DoubleSide })), pn); for (let i = 0; i < pn; i++) { const p = T.at(T.startS + 60 + i * T.length / pn, (i % 2 ? 1 : -1) * (T.edge(T.startS + 60 + i * T.length / pn, i % 2 ? 1 : -1) + .1)); Q.setFromEuler(E.set(0, p.h - Math.PI / 2, 0)); pan.setMatrixAt(i, M.compose(v3(p.x, 2.3, -p.y), Q, v3(1, 1, 1))); panL.setMatrixAt(i, M.compose(v3(p.x - Math.cos(p.h) * .08, 2.3, -(p.y - Math.sin(p.h) * .08)), Q, v3(1, 1, 1))); }

  // --- braking boards before the slow corners
  const prof = T.speedProfile(.9); let lastS = -999;
  for (let i = 0; i < T.n; i++) { const v = prof[i]; if (v < 40 && prof[mod(i - 45, T.n)] > v + 17 && prof[(i + 6) % T.n] >= v - .2 && i * T.ds - lastS > 180) { lastS = i * T.ds; const q = Math.sign(T.K[i]) || 1;
    for (const m of [150, 100, 50]) { const ms = i * T.ds - m, p = T.at(ms, -q * (T.edge(ms, -q) + .5)), o = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.12), new THREE.MeshBasicMaterial({ map: TX.sign(m), color: 0xa9adb1 })); o.position.set(p.x, 2, -p.y); o.rotation.y = p.h - Math.PI / 2; refl.add(o); const bk = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.14, .05), darkSteel); bk.position.set(p.x + Math.cos(p.h) * .04, 2, -(p.y + Math.sin(p.h) * .04)); bk.rotation.y = o.rotation.y; refl.add(bk); const lg = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.5, .06), steel); lg.position.set(p.x, .75, -p.y); refl.add(lg); } } }

  // --- light on the cars: a key light that casts their shadows, and lamp reflections that
  // are laid out around the car's lateral axis so they can roll over the bodywork
  scene.add(new THREE.HemisphereLight(0xa9b9cc, 0x101215, .2)); const key = new THREE.DirectionalLight(0xeaf2ff, 2.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 }); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 3; const rim = new THREE.DirectionalLight(0xffe2c0, .55); rim.position.set(.6, .5, -.8); scene.add(key, key.target, rim);
  const es = new THREE.Scene(); es.background = new THREE.Color(.018, .021, .026); const bar = (a, z, w, l, k) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 1.05, k * 1.13), side: THREE.DoubleSide })); o.position.set(Math.cos(a) * 11, Math.sin(a) * 11, z); o.lookAt(0, 0, 0); es.add(o); };
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; bar(a, i % 2 ? 7 : -7, 2.6, 1.1, 15); bar(a + .3, 0, 1, 20, .12); } for (const z of [15, -15]) { const o = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0x24282e, side: THREE.DoubleSide })); o.position.z = z; es.add(o); }
  const pm = new THREE.PMREMGenerator(renderer), envTex = pm.fromScene(es, .012).texture; scene.environment = envTex; scene.environmentIntensity = .35;
  return { scene, refl, road, ground, U, lights, lampOf, glow, sky, key, envTex, beamU, HN, noRefl: [seats, shell, pan, fp, HN.poles] };
}
