// The people in the grandstands. Each one was drawn from five sides and in three moments (build/people/crowd.py),
// so the picture always matches the side you see. They follow the nearest car with their heads, and those on
// their feet clap, wave and cheer as it comes past. Shirts and caps are coloured one by one here.
import * as THREE from 'three';
import fansUrl from '../people/fans.webp'; import { TEAMS } from '../teams.js'; import { rnd } from './tex.js'; import { dayInst, dayMat } from './day.js';
export const CALM = 24, LIVE = 8, MAXCARS = 6;
// what fans wear: their team's colours, or anything else in the wardrobe
const lin = h => new THREE.Color(h), team = TEAMS.map(t => [lin(t.base), lin(t.hi), lin(t.alt)]), plain = ['#e9e9e6', '#e9e9e6', '#d8dadd', '#16181b', '#1d2024', '#3a3f46', '#7b828a', '#23344f', '#5d7391', '#6d1f27', '#2f4a39', '#a98f63', '#c98a92', '#d9b44a', '#8aa7bd', '#4a3a30'].map(lin), viet = lin('#c4121f');
function shirt(fan) { const r = rnd(); if (fan >= 0 && r < .58) { const t = team[fan], q = rnd(); return q < .7 ? t[0] : q < .9 ? t[1] : t[2]; } if (r < .70) return viet; if (r < .80) return team[Math.floor(rnd() * team.length)][0]; return plain[Math.floor(rnd() * plain.length)]; }

// who: [x, y, z, heading, light, team they support or -1, may stand, light by day]
export function makeCrowd(who, time) {
  const map = typeof document === 'undefined' ? new THREE.Texture() : new THREE.TextureLoader().load(fansUrl); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  const U = { ct: time, cars: { value: Array.from({ length: MAXCARS }, () => new THREE.Vector3(1e6, 1e6, 0)) } };
  const g = new THREE.PlaneGeometry(1, 1).translate(.5, .5, 0), n = who.length, a = new Float32Array(n * 2), tint = new Float32Array(n * 3), dc = new Float32Array(n * 3);
  const mat = new THREE.MeshBasicMaterial({ map, alphaTest: .45, side: THREE.DoubleSide, alphaToCoverage: true });
  mat.userData.held = U; // textures freeWorld cannot see from outside
  mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 cl;attribute vec3 tn;uniform float ct;uniform vec3 cars[${MAXCARS}];varying vec2 uA,uB;varying float mixF;varying vec3 vTn;
      float h1(float x){return fract(sin(x*91.7)*43758.55);}
      vec2 cell(float who,float k,float yaw,vec2 q){bool lv=who>=${CALM}.;float i=(lv?who-${CALM}.:who)*15.+k*5.+yaw,cols=lv?33.:36.;vec2 s=lv?vec2(124.,186.):vec2(112.,126.),o=vec2(mod(i,cols),floor(i/cols))*s+vec2(0.,lv?1260.:0.);q=mix(vec2(.6)/s,1.-vec2(.6)/s,q);return vec2((o.x+q.x*s.x)/4096.,1.-(o.y+(1.-q.y)*s.y)/2048.);}`)
      .replace('#include <begin_vertex>', `float who=cl.x,sd=fract(cl.y),flip=cl.y>=1.?-1.:1.;bool lv=who>=${CALM}.;vec3 at=instanceMatrix[3].xyz,L=instanceMatrix[0].xyz,F=instanceMatrix[2].xyz;
        vec3 toC=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-at;vec2 e=vec2(dot(toC,L),dot(toC,F));float side=atan(e.x,e.y),view=clamp(floor(side*flip/.5585+2.5+(sd-.5)*.3),0.,4.);
        // the nearest car, seen from this seat
        vec2 cd=vec2(1e6);float best=1e6,spd=0.;for(int i=0;i<${MAXCARS};i++){vec2 d=cars[i].xy-at.xz;float l=length(d)+cars[i].z*-.35;if(l<best){best=l;cd=d;spd=cars[i].z;}}
        float near=length(cd),k,kb;
        if(!lv){float idle=1.+(floor(h1(floor(ct/(3.+5.*sd)+sd*17.)+sd*31.)*4.)-1.5)*.62,look=atan(dot(cd,L.xz),dot(cd,F.xz))*flip/.85+1.,f=clamp(mix(look,idle,smoothstep(110.,170.,near+60.*sd)),0.,2.);f=h1(sd*77.)<.12?idle:f;k=min(floor(f),1.);kb=k+1.;mixF=smoothstep(.3,.7,f-k);}
        else{float hot=step(near,45.+75.*h1(sd*53.))*step(12.,spd),kind=mod(who-${CALM}.,4.),rate=kind<.5?1.5:kind<1.5?3.4:kind<2.5?2.1:1.5,b=.5+.5*sin(ct*6.283*rate*(.85+.3*sd)+sd*40.);k=0.;kb=1.;mixF=smoothstep(.35,.65,b);if(hot<.5){k=kb=2.;mixF=0.;}}
        vec2 q=uv;q.x=flip>0.?uv.x:1.-uv.x;uA=cell(who,k,view,q);uB=cell(who,kb,view,q);vTn=tn;
        float W=lv?1.107:1.,H=lv?1.6607:1.125,yaw=(view-2.)*.5585*flip,x=(uv.x-.5)*W+(lv?0.:-.23*sin(yaw)),y=uv.y*H-(lv?.02:.13);
        float sz=.94+.1*h1(sd*19.);x*=sz;y*=sz;x+=sin(ct*(.5+.6*sd)+sd*40.)*.012*y;if(lv&&k<1.5)y+=abs(sin(ct*(3.+sd*2.)+sd*40.))*.035;
        vec2 r=normalize(e.yx*vec2(1.,-1.));vec3 transformed=vec3(r.x*x,y,r.y*x);`)
      // drawn a hand's breadth nearer than it stands, so nobody sinks into the seat behind
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position=projectionMatrix*vec4(mvPosition.xyz*(1.-.3/max(1.,length(mvPosition.xyz))),1.);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 uA,uB;varying float mixF;varying vec3 vTn;')
      .replace('#include <map_fragment>', `vec4 px=mix(texture2D(map,uA),texture2D(map,uB),mixF);float cloth=1.-smoothstep(.74,.96,px.a);diffuseColor.rgb*=px.rgb*mix(vec3(1.),vTn,cloth);
        float lod=max(length(dFdx(uA)*vec2(4096.,2048.)),length(dFdy(uA)*vec2(4096.,2048.)));diffuseColor.a=min(1.,px.a/.7*(1.+.25*max(0.,log2(max(lod,1.)))));`); };
  const o = new THREE.InstancedMesh(g, mat, n), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), C = new THREE.Color(); o.frustumCulled = false;
  who.forEach((p, i) => { const id = p[6] ? CALM + Math.floor(rnd() * LIVE) : Math.floor(rnd() * CALM), c = shirt(p[5]), w = .96 + rnd() * .08; a.set([id, Math.min(.999, rnd()) + (rnd() < .5 ? 1 : 0)], i * 2); tint.set([c.r * .97 + .015, c.g * .97 + .015, c.b * .97 + .015], i * 3); o.setMatrixAt(i, M.compose(V.set(p[0], p[1], p[2]), Q.setFromEuler(E.set(0, p[3], 0)), one)); o.setColorAt(i, C.setRGB(p[4] * w, p[4] * .985, p[4] * (1.96 - w)).multiplyScalar(1.12)); dc.fill(p[7] * w, i * 3, i * 3 + 3); }); dayMat(mat, 0xffffff); dayInst(o, dc);
  g.setAttribute('cl', new THREE.InstancedBufferAttribute(a, 2)); g.setAttribute('tn', new THREE.InstancedBufferAttribute(tint, 3));
  // cars: [{ x, y, v }] on the track, the ones nearest to the camera first
  o.userData.watch = cars => { for (let i = 0; i < MAXCARS; i++) { const c = cars[i], u = U.cars.value[i]; if (c) u.set(c.x, -c.y, c.v); else u.set(1e6, 1e6, 0); } };
  return o;
}
