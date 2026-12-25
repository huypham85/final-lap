// Scanned surfaces and trees, CC0 from Poly Haven (sources: src/tex/SOURCES.md).
import * as THREE from 'three'; import { HILLFOG, DAY, S, SKY, skyU } from './day.js';
import roadUrl from '../tex/road.webp'; import grassUrl from '../tex/grass.webp'; import concUrl from '../tex/concrete.webp'; import treeUrl from '../tex/trees.webp'; import treeNUrl from '../tex/trees-n.webp'; import palmUrl from '../tex/palms.webp'; import palmNUrl from '../tex/palms-n.webp'; import firUrl from '../tex/firs.webp'; import firNUrl from '../tex/firs-n.webp'; import skyUrl from '../tex/sky.webp';

const all = [], load = (url, o = {}) => { if (typeof document === 'undefined') return new THREE.Texture(); let done; all.push(new Promise(f => { done = f; })); const t = new THREE.TextureLoader().load(url, done, undefined, done); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return Object.assign(t, o); };
export const SCAN = { road: load(roadUrl), grass: load(grassUrl), concrete: load(concUrl), sky: load(skyUrl, { wrapT: THREE.ClampToEdgeWrapping, generateMipmaps: false, minFilter: THREE.LinearFilter, anisotropy: 1 }) }; // road: tone, normal x, normal y
export const scansReady = Promise.all(all);

// Trees: each is a card that turns to the camera and shows the photograph taken from that side.
// Rows of the sheet: a flame tree and a fig, or two date palms. size is the width of the square card in metres.
const VIEWS = 8;
export function makeTrees(list, lamps, palms) {
  const col = load(palms === 'fir' ? firUrl : palms ? palmUrl : treeUrl, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping }), nor = load(palms === 'fir' ? firNUrl : palms ? palmNUrl : treeNUrl, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  const g = new THREE.InstancedBufferGeometry(), n = list.length, A = new Float32Array(n * 4), B = new Float32Array(n * 4), C = new Float32Array(n * 4);
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  list.forEach((t, i) => { let b = null, bd = 1e9; for (const l of lamps) { const d = (l.x - t.x) ** 2 + (l.z + t.y) ** 2; if (d < bd) { bd = d; b = l; } } A.set([t.x, -t.y, t.size, t.yaw], i * 4); B.set([b.x, b.z, t.kind, t.yaw * 3.7], i * 4); C.set([...t.tint, t.y0 || 0], i * 4); });
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4));
  const u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: col }, nm: { value: nor }, t: { value: 0 }, wet: { value: 1 } }; Object.assign(u, skyU);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, fog: true, side: THREE.DoubleSide, alphaToCoverage: true,
    vertexShader: `${SKY}attribute vec4 iA,iB,iC;uniform float t;varying vec2 q;varying vec3 wp,R,D,tint,lp;varying float v0,f,kind;
    #include <fog_pars_vertex>
    void main(){vec3 b=vec3(iA.x,iC.w-.12,iA.y);vec2 d=normalize(cameraPosition.xz-b.xz);R=vec3(d.y,0.,-d.x);D=vec3(d.x,0.,d.y);
      float a=mod(atan(d.x,d.y)-iA.w,6.28318)/6.28318*${VIEWS}.;v0=floor(a);f=a-v0;q=vec2(position.x*.5+.5,position.y);kind=iB.z;tint=iC.rgb;lp=vec3(iB.x,13.,iB.y);
      float sway=(sin(t*.9+iB.w)*.6+sin(t*2.3+iB.w*2.)*.4)*.012*q.y*q.y*iA.z;
      wp=b+R*(position.x*iA.z*.5+sway)+vec3(0.,position.y*iA.z,0.);vec4 mvPosition=viewMatrix*modelMatrix*vec4(wp,1.);gl_Position=projectionMatrix*mvPosition;if(distance(cameraPosition.xz,b.xz)>(modelMatrix[1][1]<0.?140.:iC.w>1.?1500.:620.))gl_Position=vec4(2.,2.,2.,1.);
      #include <fog_vertex>
      ${HILLFOG('iC.w')}
    }`,
    fragmentShader: `${SKY}uniform sampler2D map,nm;uniform float wet;varying vec2 q;varying vec3 wp,R,D,tint,lp;varying float v0,f,kind;
    #include <fog_pars_fragment>
    vec2 cell(float v){vec2 p=clamp(q,.004,.996);p.y=min(p.y,1.-min(.03,max(abs(dFdx(q.y)),abs(dFdy(q.y)))));return vec2((mod(v+.5,${VIEWS}.)-.5+p.x)/${VIEWS}.,(p.y+1.-kind)*.5);}
    void main(){vec2 a=cell(v0),b=cell(v0+1.),dx=dFdx(q)*vec2(${1 / VIEWS},.5),dy=dFdy(q)*vec2(${1 / VIEWS},.5);float k=smoothstep(.35,.65,f);
      vec4 c0=textureGrad(map,a,dx,dy),c1=textureGrad(map,b,dx,dy);float al=mix(c0.a,c1.a,k),px=max(length(dFdx(q)),length(dFdy(q)))*512.;al*=1.+.22*max(0.,log2(max(px,1.)));if(al<.3)discard;
      vec3 c=mix(c0.rgb*c0.a,c1.rgb*c1.a,k)/max(mix(c0.a,c1.a,k),.01);c=pow(c,vec3(2.2))*tint;c=mix(vec3(dot(c,vec3(.3,.6,.1))),c,.66)*.82;
      vec3 n=mix(textureGrad(nm,a,dx,dy).xyz,textureGrad(nm,b,dx,dy).xyz,k)*2.-1.;n=normalize(R*n.x+vec3(0.,n.y,0.)+D*n.z);
      vec3 L=lp-wp;float d2=dot(L,L);L/=sqrt(d2);float at=1./(1.+d2/70.),nl=dot(n,L);vec3 V=normalize(cameraPosition-wp);
      float leaf=smoothstep(.0,.03,c.g-c.r*.85);float lit=max(0.,(nl+.3)/1.3)+leaf*.55*pow(max(0.,dot(-V,L)),3.);
      float sp=pow(max(0.,dot(n,normalize(L+V))),22.)*wet*.05;
      vec3 amb=mix(vec3(.075,.06,.045),vec3(.05,.06,.08),n.y*.5+.5);
      vec3 o=c*(amb+vec3(3.1,3.2,3.3)*at*lit)+vec3(3.4,3.6,3.9)*at*sp;
      if(uDay>.5){float k2=dot(n,uS),l2=max(0.,(k2+.25)/1.25)+leaf*.6*pow(max(0.,dot(-V,uS)),2.);o=c*(mix(vec3(1.25,1.36,1.5),vec3(.62,.76,.95),uSun)*(.7+.3*n.y)*(.55+.45*q.y)+vec3(3.1,2.85,2.35)*l2*uSun)+vec3(.9)*pow(max(0.,dot(n,normalize(uS+V))),18.)*.05*(wet+uSun*.5);}
      gl_FragColor=vec4(o,clamp((al-.42)/max(fwidth(al),.001)+.5,0.,1.));if(gl_FragColor.a<.05)discard;
      #include <fog_fragment>
    }` })); m.frustumCulled = false; m.userData.u = u;
  // by day each tree lays the shape the sun sees along the ground
  const h = Math.hypot(S.x, S.z), sh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -8, uniforms: { map: u.map, fogDensity: u.fogDensity, ...skyU },
    vertexShader: `attribute vec4 iA,iB,iC;varying vec2 q;varying float v0,kind,dz;void main(){vec3 a=vec3(${(-S.x / h).toFixed(4)},0.,${(-S.z / h).toFixed(4)}),r=vec3(a.z,0.,-a.x);v0=floor(mod(atan(-a.x,-a.z)-iA.w,6.28318)/6.28318*${VIEWS}.+.5);kind=iB.z;q=vec2(position.x*.5+.5,position.y);vec3 p=vec3(iA.x,.03,iA.y)+r*position.x*iA.z*.5+a*position.y*iA.z*${(h / S.y).toFixed(4)};vec4 m=viewMatrix*vec4(p,1.);dz=-m.z;gl_Position=iC.w>.3||distance(cameraPosition.xz,iA.xy)>420.?vec4(2.,2.,2.,1.):projectionMatrix*m;}`,
    fragmentShader: `uniform sampler2D map;uniform float uSun;varying vec2 q;varying float v0,kind,dz;void main(){vec2 p=clamp(q,.004,.996);float a=texture2D(map,vec2((mod(v0,${VIEWS}.)+p.x)/${VIEWS}.,(p.y+1.-kind)*.5),1.).a;gl_FragColor=vec4(.01,.015,.03,smoothstep(.15,.7,a)*.56*uSun*smoothstep(420.,200.,dz));}` })); sh.frustumCulled = false; sh.visible = false; sh.renderOrder = 1; m.userData.shade = sh; return m;
}

// adds dirt, lamp falloff and joints to the flat barrier boards; uv.x repeats every 64 m
export function weatherBoard(mat, wetU, picks) {
  const pick = new THREE.DataTexture(new Uint8Array(picks), picks.length, 1, THREE.RedFormat); pick.needsUpdate = true;
  mat.onBeforeCompile = sh => { sh.uniforms.cn = { value: SCAN.concrete }; sh.uniforms.bw = wetU; sh.uniforms.bp = { value: pick };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D cn,bp;uniform float bw;').replace('#include <map_fragment>', `float bu=vMapUv.x*8.,bn=floor(bu),bk=floor(texture2D(bp,vec2((mod(bn,${picks.length}.)+.5)/${picks.length}.,.5)).r*255.+.5),br=step(5.5,bk);
      vec2 bs=vec2(1./6.,.5);diffuseColor*=textureGrad(map,vec2(bk-br*6.+clamp(bu-bn,.003,.997),1.-br+clamp(vMapUv.y,.03,.97))*bs,dFdx(vec2(bu,vMapUv.y))*bs,dFdy(vec2(bu,vMapUv.y))*bs);
      vec2 bm=vec2(vMapUv.x*64.,vMapUv.y*.94);float g1=texture2D(cn,bm*.31).r,g2=texture2D(cn,bm*vec2(.09,.5)+.37).r,run=texture2D(cn,vec2(bm.x*.9,bm.y*.06)).r;
      float low=smoothstep(.55,0.,bm.y);diffuseColor.rgb*=.78+.44*(g1-.5)+.3*(g2-.5)+.22;diffuseColor.rgb*=1.-smoothstep(.55,.8,run)*.35*bw;
      vec3 mud=vec3(.055,.05,.044)*(.7+g1*.6);diffuseColor.rgb=mix(diffuseColor.rgb,mud,clamp(low*low*(.35+1.1*(g2-.2)),0.,.75));
      float jx=abs(fract(bm.x/4.)-.5)*4.;float jw=max(.012,fwidth(bm.x)*.7);diffuseColor.rgb*=1.-.75*smoothstep(2.-jw*2.2,2.-jw,jx)*min(1.,.02/jw);
      diffuseColor.rgb*=.62+.5*smoothstep(0.,1.,bm.y);`); };
  return mat;
}

// concrete grain, rain streaks and light from the street on walls; night: how much street light the base catches
// towers: tall blocks carry an attribute `gt` that turns their front into a glass curtain wall by day
export function weatherWall(mat, night = 0, towers = false) {
  mat.onBeforeCompile = sh => { sh.uniforms.cn = { value: SCAN.concrete }; sh.uniforms.uDay = DAY; sh.uniforms.tSky = { value: SCAN.sky };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;' + (towers ? 'attribute float gt;varying float vGt;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;' + (towers ? 'vGt=gt;' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D cn,tSky;uniform float uDay;varying vec3 vWp;' + (towers ? 'varying float vGt;' : '')).replace('#include <map_fragment>', `#include <map_fragment>
      {vec2 p=vec2(vWp.x+vWp.z,vWp.y);float a=texture2D(cn,p*.21).r,b=texture2D(cn,p*vec2(.05,.017)+.3).r;float k=.62+.5*a+.5*(b-.2);
      ${night ? `if(uDay>.5){diffuseColor.rgb*=.5+.5*k;
        // glass mirrors the clouds opposite
        float gl=smoothstep(.38,.26,sampledDiffuseColor.r),pane=1.;${towers ? 'if(vGt>.5){vec2 c=vMapUv*16.,f=fract(c),fw=fwidth(c);float m=smoothstep(.06+fw.x,.06,min(f.x,1.-f.x)),sl=smoothstep(.24+fw.y,.24,f.y);gl=(1.-m*.8)*(1.-sl*.75);vec2 i=floor(c);pane=mix(.72+.5*fract(sin(dot(i,vec2(12.98,78.23)))*43758.5),1.,smoothstep(.3,1.2,max(fw.x,fw.y)));vec3 wall=diffuseColor.rgb/max(sampledDiffuseColor.rgb,vec3(.05));diffuseColor.rgb=mix(wall*mix(vec3(.62),vec3(.42,.45,.48),m)*k,wall*vec3(.055,.08,.10)*pane,gl);}' : ''}if(gl>.01){vec3 N=normalize(cross(dFdx(vWp),dFdy(vWp))),V=normalize(vWp-cameraPosition),r=reflect(V,N);float e=clamp(asin(clamp(r.y,0.,1.))/1.5708,0.,1.);vec4 s=texture2D(tSky,vec2(atan(r.x,r.z)/6.28318+.5,pow(e,.714)));vec3 sk=mix(vec3(.46,.6,.76),vec3(.08,.2,.48),pow(e,.55));sk=mix(sk,vec3(s.r*s.r*1.5+s.g*.3),s.b);sk=mix(vec3(.12,.15,.14),sk,smoothstep(-.03,.03,r.y));float F=(.16+.7*pow(1.-abs(dot(V,N)),4.))${towers ? '*mix(1.,2.2*pane,vGt)' : ''};F=min(F,.92);diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(1.-F)+sk*F,gl);}}else{float win=smoothstep(.03,.10,dot(diffuseColor.rgb,vec3(.333)));vec3 wall=vec3(.055,.05,.044)*k*(.16+${night.toFixed(2)}*exp(-max(vWp.y,0.)/7.));diffuseColor.rgb=mix(diffuseColor.rgb*k+wall,diffuseColor.rgb,win);}` : 'diffuseColor.rgb*=k;'}}`); };
  mat.customProgramCacheKey = () => 'wall' + night + towers; return mat;
}
