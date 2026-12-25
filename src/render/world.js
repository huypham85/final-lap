import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as TX from './tex.js'; import { SPEC } from '../physics.js';
import { makeStands } from './stands.js'; import { makePit } from './pit.js'; import { HALF_WIDTH, KERB, mod } from '../track.js'; import { makePlace } from './place.js'; import { makeBridge } from './bridge.js'; import { makeArches } from './arch.js'; import { SCAN, weatherBoard, weatherWall } from './scans.js';
export { FOG };
export const LAMP_GAP = 46; const SANDS = V => V.land === 'sand' || V.land === 'dune';
import { FOG, HILLFOG, S as SDIR, SKY, dayColors, dayMat, overcast, rest, clearDay, setDay as swapDay, shade, skyU } from './day.js';
const rnd = TX.rnd;

const NOISE = `
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){return n2(p)*.55+n2(p*2.1+7.)*.28+n2(p*4.3+3.)*.17;}`;

// the sky by day: blue air, the clouds from build/sky (red: sunlight, green: skylight, blue: how solid) and, in bad weather, a closed grey layer
const DAYSKY = `uniform sampler2D tSky;vec3 dayC(vec3 d){float y=max(d.y,0.),sd=max(dot(d,uS),0.),e=asin(min(y,1.))/1.5708;vec3 s=mix(c,vec3(.055,.165,.46),pow(smoothstep(0.,.8,y),.62));s=mix(s,c*1.12,exp(-y*14.)*.6);
      s+=vec3(1.,.82,.55)*(.16*pow(sd,18.)+.45*pow(sd,300.))*uSun;vec3 t=texture2D(tSky,vec2(atan(d.x,d.z)/6.28318+.5,pow(e,.7143))).rgb;float cl=t.b*smoothstep(.0,.05,y);
      vec3 lit=min(t.r*t.r*1.6,1.25)*vec3(1.02,.96,.87)*1.12+t.g*vec3(.20,.27,.37);s=mix(s,mix(lit,c*1.15,exp(-y*11.)*.55),cl);s+=vec3(9.,8.4,7.)*smoothstep(.99985,.99994,dot(d,uS))*uSun*(1.-cl*.95);
      if(uSun<.99){vec2 q=d.xz/(y+.16);float a=fbm(q*.9+3.),b=fbm(q*2.7+a*1.5);vec3 g=mix(c,mix(vec3(.30,.35,.41),vec3(.30,.33,.37)*(.75+.7*b),smoothstep(.30,.75,a*.7+b*.3)),pow(smoothstep(0.,.3,y),.6));s=mix(g,s,smoothstep(.45,1.,uSun));}
      float an=atan(d.x,d.z),far=.006+.014*n2(vec2(an*9.,1.))+.008*n2(vec2(an*40.,3.)),near=.002+.005*n2(vec2(an*60.,5.))+.005*n2(vec2(an*170.,9.))+.02*step(.86,h2(vec2(floor(an*29.),5.)))*h2(vec2(floor(an*29.),9.));
      s=mix(s,c*vec3(.86,.91,.95),smoothstep(.0012,-.0012,d.y-far));return mix(s,c*vec3(.60,.70,.70),smoothstep(.0008,-.0008,d.y-near));}`;

// a marshal panel is a grid of LEDs, not a lit sheet
const ledPanel = m => { m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ=uv;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;').replace('#include <map_fragment>', 'vec2 g=vQ*vec2(24.,16.);float d=smoothstep(.46,.2,length(fract(g)-.5)),lw=length(fwidth(g));diffuseColor.rgb*=mix(.06+1.5*d,.5,smoothstep(.4,1.1,lw));'); }; return m; };

// hand the graphics memory of a finished circuit back
export function freeWorld(W) {
  W.scene.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [o.material].flat()) if (m) { for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u?.value), ...Object.values(m.userData.held || {}).map(u => u?.value)]) if (v?.isTexture) v.dispose(); m.dispose(); } });
  W.maps.forEach(t => t.dispose()); for (const k in W.U) if (k !== 'uRefl' && W.U[k].value?.isTexture) W.U[k].value.dispose(); clearDay();
}
export function makeWorld(T, renderer) {
  TX.reseed(); const V = T.venue;
  const scene = new THREE.Scene(), refl = new THREE.Group(); scene.add(refl);
  const lampOf = s => { const e = mod(s - T.startS + LAMP_GAP / 2, LAMP_GAP) - LAMP_GAP / 2; return .24 + .76 * Math.exp(-(e * e) / 170); };

  // --- sky
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { c: { value: FOG }, tSky: { value: SCAN.sky }, ...skyU },
    vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 p;uniform vec3 c;${SKY}${NOISE}
    ${DAYSKY}
    void main(){vec3 d=normalize(p);if(uDay>.5){gl_FragColor=vec4(dayC(d),1.);return;}float y=max(d.y,0.);float cl=fbm(d.xz/(y+.25)*1.6);vec3 s=c*mix(1.2,.07+.26*cl,smoothstep(0.,.3,y));float a=atan(d.x,d.z);
      float hill=.006+.016*h2(vec2(floor(a*46.),1.))+.03*step(.8,h2(vec2(floor(a*29.),5.)))*h2(vec2(floor(a*29.),9.));float m=step(d.y,hill);vec3 hc=c*(.42+.4*smoothstep(hill,0.,d.y));
      vec2 g=vec2(a*190.,d.y*190.);float r=h2(floor(g));float dt=step(.965,r)*smoothstep(.32,.05,length(fract(g)-.5))*step(d.y,hill-.002)*step(0.,d.y);hc+=mix(vec3(1.,.62,.28),vec3(.8,.9,1.),step(.985,r))*dt*.5;
      s=mix(s,hc,m);s+=vec3(.06,.042,.026)*exp(-abs(d.y)*11.)*(.5+n2(vec2(a*2.,5.)));gl_FragColor=vec4(s,1.);}` }));
  sky.renderOrder = -10; refl.add(sky);

  const STANDS = T.stands, g0 = T.pit.side;
  // --- road, kerbs, grass: one ribbon with a wet shader
  const U = { uRefl: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uTime: { value: 0 }, uFog: { value: FOG }, uCar: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e5, 1e5, 1, 0)) }, uTail: { value: Array.from({ length: 5 }, () => new THREE.Vector4(1e5, 1e5, 0, 0)) }, uSc: { value: -1 }, uAmb: { value: 0 }, uLev: { value: 0 }, uTun: { value: new THREE.Vector3() }, uLine: { value: 0 }, uHQ: { value: 1 }, uWet: { value: 1 }, uRain: { value: 1 }, uFogD: { value: .0052 }, tRoad: { value: SCAN.road }, tGrass: { value: SCAN.grass }, uKa: { value: new THREE.Vector3(...V.kerb[0]) }, uKb: { value: new THREE.Vector3(...V.kerb[1]) }, uPaint: { value: new THREE.Vector4(...(V.paint || [0, 0, 0]), V.paint ? 1 : 0) }, ...skyU };
  const lane = [-7.9, -7, -5.5, -4, -2.5, -1, 1, 2.5, 4, 5.5, 7, 7.9], colsAt = k => { const l = T.wall[0][k], q = T.wall[1][k]; return [-q, -(q + 7.9) / 2, ...lane, (l + 7.9) / 2, l]; }, nc = 16, pos = [], aa = [], bb = [], cc = [], sl = [], idx = [];
  const guide = T.speedProfile(.88), guideD = T.speedProfile(.88 * 1.3);
  for (let i = 0; i <= T.n; i++) { const k = i % T.n, s = i * T.ds, slowOf = g => { let q = 0; for (let j = 0; j < 60; j += 6) q = Math.max(q, g[k] - g[(k + j) % T.n]); return Math.min(1, q / 14); }, sw = slowOf(guide), sd = slowOf(guideD);
    for (const d of colsAt(k)) { cc.push(T.street[k], T.kerb[k], T.wall[d > 0 ? 0 : 1][k]); { const l = (-T.TY[k] * SDIR.x - T.TX[k] * SDIR.z) / SDIR.y, q = l > 0 ? 1 : -1; sl.push(l, STANDS.some(([a, n, e]) => e === q && mod(s - T.startS - a + 5, T.length) < n) ? 1 : 0); } pos.push(T.X[k] - T.TY[k] * d, T.H[k], -(T.Y[k] + T.TX[k] * d)); aa.push(d, s, T.water(s, d), lampOf(s)); bb.push(T.line[k], sw, sd); } }
  for (let i = 0; i < T.n; i++) for (let j = 0; j < nc - 1; j++) { const a = i * nc + j, b = a + 1, c = a + nc, d = c + 1; idx.push(a, c, b, b, c, d); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); rg.setAttribute('aA', new THREE.Float32BufferAttribute(aa, 4)); rg.setAttribute('aB', new THREE.Float32BufferAttribute(bb, 3)); rg.setAttribute('aC', new THREE.Float32BufferAttribute(cc, 3)); rg.setIndex(idx);
  // for shadows by day: how squarely the sun stands to the side of the road, and which side has a grandstand
  rg.setAttribute('aL', new THREE.Float32BufferAttribute(sl, 2));
  // beside a road that is not walled in: gravel on the outside of the corners, sand in the desert and the dunes
  const RUNOFF = `float soil=0.;{float pb=h2(floor(w*15.)),pc=n2(w*3.1),pd=fbm(w*.4);vec3 gv=mix(vec3(.095,.080,.060),vec3(.15,.134,.108),pb)*(.62+.5*pc)*(1.-.22*smoothstep(.42,.6,abs(sin(w.x*1.9+w.y*.7+pd*3.))));vec3 sa=vec3(.185,.140,.088)*(.74+.36*pd+.16*pc)*(.95+.1*pb);
      ${V.land === 'sand' ? 'soil=1.;gc=mix(sa,pave,smoothstep(16.,18.,vC.z)*(1.-smoothstep(-.4,.4,ad-13.5+1.2*(pd-.5))));' : (V.land === 'dune' ? 'soil=smoothstep(.40,.58,pd+.25*smoothstep(9.,14.,ad));gc=mix(gc,sa,soil);' : '') + 'float gt=smoothstep(16.4,18.4,vC.z)*smoothstep(10.2,10.5,ad+.35*(pd-.5));gc=mix(gc,gv,gt);soil=max(soil,gt);'}gc*=1.-.27*smoothstep(0.,.75,uWet);}`;
  const roadMat = new THREE.ShaderMaterial({ uniforms: U, side: THREE.DoubleSide,
    vertexShader: 'attribute vec4 aA;attribute vec3 aB,aC;attribute vec2 aL;varying vec4 vA;varying vec3 vB,vC;varying vec3 vP;varying vec2 vL;void main(){vL=aL;vA=aA;vB=aB;vC=aC;vP=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec4 vA;varying vec3 vB,vC;varying vec3 vP;varying vec2 vL;${SKY}uniform float uWet,uRain,uFogD;uniform vec3 uKa,uKb;uniform vec4 uPaint;uniform sampler2D uRefl,tRoad,tGrass;uniform vec2 uRes;uniform float uTime,uLine,uHQ;uniform vec3 uFog;uniform vec4 uCar[5];uniform vec4 uTail[5];uniform int uSc;uniform float uAmb,uLev;uniform vec3 uTun;float rbx(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}${NOISE}
    float ring(vec2 p,float t){vec2 i=floor(p);vec2 f=fract(p)-.5;float r=h2(i+floor(t+h2(i)));vec2 o=vec2(r-.5,fract(r*17.)-.5)*.5;float a=fract(t+h2(i));float d=length(f-o);return sin((d-a*.45)*60.)*smoothstep(.09,.0,abs(d-a*.45))*(1.-a);}
    void main(){
      float d=vA.x,s=vA.y,ad=abs(d),lamp=mix(vA.w,1.,uDay);vec2 w=vP.xz;vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;float det=exp(-dist*.03);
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
      float kb=step(.5,fract(s/3.2));vec3 kc=mix(uKa,uKb,kb);float rid=sin((ad-6.5)*38.);kc*=(.82+.18*rid*smoothstep(.05,.01,px))*(.62+.5*mid)*(.86+.28*agg);kc*=1.-.5*smoothstep(.5,.8,n2(vec2(d*3.,s*.09)))*smoothstep(.9,.2,ad-6.5);kc*=1.-.7*smoothstep(.05,.0,fract(s/3.2)*3.2);
      vec3 g1=pow(texture2D(tGrass,w*.42).rgb,vec3(2.2)),g2=pow(texture2D(tGrass,mat2(.6,.8,-.8,.6)*w*.13).rgb,vec3(2.2));float bl=clamp(dot(g1,vec3(5.)),0.,1.);float mow=.5+.5*smoothstep(-.15,.15,sin(s*.36));
      vec3 gc=(g1*.75+g2*.45)*vec3(.20,.37,.20)*(.72+.5*big)*(.86+.2*mow);gc=mix(gc,vec3(.03,.025,.016)*(.6+.7*bl),smoothstep(.66,.8,n2(w*.45+5.))*smoothstep(3.,.4,ad-7.8)*.8);
      gc=mix(gc,vec3(.043,.043,.044)*(.6+.35*fine+.5*agg),smoothstep(vC.z-1.5,vC.z-1.35,ad));
      float st=vC.x;vec3 pave=asphalt*vec3(1.12,1.1,1.07)*(.85+.3*mid);pave*=1.-.5*smoothstep(.05,.02,abs(ad-7.9));if(uPaint.w>.5){float pb=ad-7.9,band=step(.5,fract(pb/3.4+.12));vec3 pc=mix(uPaint.rgb,uPaint.rgb*2.1+.012,band*step(1.2,pb));pave=mix(pave,pc*(.62+.5*agg+.3*mid),step(.35,pb)*step(ad,vC.z-1.4)*(.93-.35*smoothstep(.55,.8,n2(w*.5))));}${RUNOFF}gc=mix(gc,pave,st);kc=mix(gc,kc,smoothstep(.35,.65,vC.y));
      float dash=smoothstep(.09,.06,abs(abs(d)-2.15))*step(fract(s/7.5),.4)*st;asphalt=mix(asphalt,vec3(.3,.3,.29)*(.6+.6*agg),dash*(.35+.4*smoothstep(.3,.6,n2(w*4.))));
      vec3 alb=asphalt*road+kc*kerb+gc*grass;
      if(uDay>.5){alb=mix(alb,g1*vec3(.15,.33,.09)*(.7+.6*big)*(.8+.35*mow)+g2*vec3(.09,.2,.06),grass*(1.-soil)*(1.-st)*(1.-smoothstep(vC.z-1.5,vC.z-1.35,ad)));alb=min(alb,vec3(.24));}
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
      if(uDay>.5){alb=mix(alb,alb*vec3(.88,.845,.80),max(road,st*grass));float reach=abs(vL.x),out1=vC.z-d*sign(vL.x),vis=smoothstep(-.06,.06,out1-1.08*reach);vis*=1.-.13*step(out1,3.8*reach);vis=min(vis,1.-vL.y*smoothstep(.25,-.25,out1+3.9-13.*reach));light=mix(vec3(1.25,1.36,1.5),vec3(.80,.95,1.2),uSun)+vec3(2.35,2.2,1.92)*uSun*vis;}
      for(int i=0;i<5;i++){vec2 r=w-uCar[i].xy;if(dot(r,r)>900.||abs(vP.y-uLev)>3.)continue;vec2 l=vec2(r.x*uCar[i].z-r.y*uCar[i].w,r.x*uCar[i].w+r.y*uCar[i].z);float sh=smoothstep(1.35,.55,length(l/vec2(2.35,.95)));vec2 tp=vec2(l.x-(l.x>0.?${SPEC.a.toFixed(3)}:-${SPEC.b.toFixed(3)}),abs(l.y)-${SPEC.tw.toFixed(3)});float ct=exp(-dot(tp*vec2(3.2,3.6),tp*vec2(3.2,3.6))); sh=max(sh,ct*.95);
        // the safety car is a closed coupe: body, cabin and light bar
        if(i==uSc){sh=smoothstep(.12,-.2,rbx(l-vec2(.2,0.),vec2(2.02,1.06),.4))*.97;if(uDay>.5){vec2 o=uS.xz/uS.y,k=vec2(o.x*uCar[i].z-o.y*uCar[i].w,o.x*uCar[i].w+o.y*uCar[i].z);float s=1e3;for(int j=0;j<4;j++){float t=float(j)/3.;s=min(s,rbx(l+k*mix(.2,.78,t)-vec2(mix(.2,-.1,t),0.),mix(vec2(2.02,1.03),vec2(1.35,.9),t),.4));}s=min(s,min(rbx(l+k*1.04-vec2(-.25,0.),vec2(.72,.62),.25),rbx(l+k*1.16-vec2(-.1,0.),vec2(.12,.5),.03)));sh=max(sh,smoothstep(.05,-.05,s)*uSun*.72);}else light+=vec3(1.1,.36,.03)*uAmb/(1.+dot(l,l)*.34);}
        else if(uDay>.5){vec2 o=uS.xz/uS.y,k=vec2(o.x*uCar[i].z-o.y*uCar[i].w,o.x*uCar[i].w+o.y*uCar[i].z);vec2 a=abs(l+k*.22),b=abs(l+k*.62+vec2(.35,0.)),e=abs(l+k*.85+vec2(2.3,0.)),g=abs(vec2(abs(l.x+k.x*.36+.1)-1.72,abs(l.y+k.y*.36)-.8));float s=max(smoothstep(.06,-.06,max(a.x-2.55,a.y-mix(.34,.82,smoothstep(1.2,.7,a.x)))),max(smoothstep(.06,-.06,max(b.x-.75,b.y-.32)),max(smoothstep(.05,-.05,max(e.x-.2,e.y-.48)),smoothstep(.06,-.06,max(g.x-.34,g.y-.17)))));sh=max(sh*.6,s*uSun*.72);}
        if(uTun.y>0.){float tq=mod(s-uTun.x,uTun.z),tk=smoothstep(-2.,14.,tq)*(1.-smoothstep(uTun.y-14.,uTun.y+2.,tq));light*=1.-tk*mix(.35,.28,uDay);rf*=1.-tk*.6*uDay;}
        light*=1.-.9*sh;rf*=1.-.72*sh;
        vec2 q=w-uTail[i].xy;light+=vec3(1.1,.02,.014)*uTail[i].z/(1.+dot(q,q)*.55);}
      vec3 col=alb*light*(1.-.5*wet*road)+rf*F*wet*mix(2.3,1.5,pool)*mix(1.,.62,uDay);
      // splash glints
      vec2 gc2=w*7.;float gr=h2(floor(gc2)+floor(uTime*15.));float gl=step(.985,gr)*smoothstep(.13,.02,length(fract(gc2)-.5))*smoothstep(26.,5.,dist)*road;col+=gl*.085*lamp*uRain;
      float f=1.-exp(-pow(dist*uFogD,1.35));col=mix(col,uFog*mix(.75+.5*lamp,1.,uDay),f);
      gl_FragColor=vec4(col,1.);}` });
  const road = new THREE.Mesh(rg, roadMat); road.frustumCulled = false; scene.add(road);
  scene.fog = new THREE.FogExp2(FOG, .0048);
  // cut up and pushed back in depth: as two huge triangles its depth was rough enough to cover the road
  const SOIL = V.soil ? `${SANDS(V) ? 'diffuseColor.rgb' : 'k'}*=vec3(${V.soil.map(v => v.toFixed(2)).join()});` : '', SANDY = V.land === 'sand' || V.land === 'dune', groundM = dayMat(new THREE.MeshStandardMaterial({ color: SANDY ? 0x14110d : V.land === 'city' ? 0x0c0e0d : 0x0b120a, roughness: .95, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }), V.land === 'dune' ? 0xb79f73 : V.land === 'sand' ? 0xb08a5c : V.land === 'city' ? 0x565d4c : 0x4c5a38);
  groundM.userData.dayC = V.land === 'dune' ? 0xb79f73 : V.land === 'sand' ? 0xb08a5c : V.land === 'city' ? 0x565d4c : 0x4c5a38;
  groundM.customProgramCacheKey = () => 'ground-' + V.land + V.id; groundM.onBeforeCompile = sh => { Object.assign(sh.uniforms, skyU, { tG: U.tGrass }); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 gw;').replace('#include <begin_vertex>', '#include <begin_vertex>\ngw=position.xz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 gw;uniform sampler2D tG;${SKY}${NOISE}`).replace('#include <map_fragment>', SANDY ? `if(uDay>.5){float dst=length(cameraPosition.xz-gw),p=fbm(gw*.03),q=fbm(gw*.21),g=texture2D(tG,gw*.31).g,g2=texture2D(tG,mat2(.6,.8,-.8,.6)*gw*.087).g;
        float rp=sin(dot(gw,vec2(.83,.55))*5.2+fbm(gw*.12)*16.)*exp(-dst*.022);diffuseColor.rgb*=mix(vec3(.80,.77,.72),vec3(1.16,1.08,.98),p)*(.74+.34*q+.55*(g-.35)+.45*(g2-.35)+.09*rp);${SOIL}
        float stone=smoothstep(.62,.72,n2(gw*2.3))*smoothstep(.55,.7,q),scrub=${V.land === 'dune' ? '1.35*' : ''}smoothstep(${V.land === 'dune' ? '.40,.56' : '.60,.72'},n2(gw*.55)*.6+n2(gw*1.9)*.4)*smoothstep(.45,.62,fbm(gw*.05+9.));diffuseColor.rgb=mix(diffuseColor.rgb*(1.-.35*stone),vec3(.105,.115,.05)*(.6+1.4*g),scrub*.75);}` : `if(uDay>.5){vec3 a=pow(texture2D(tG,gw*.42).rgb,vec3(2.2)),b=pow(texture2D(tG,mat2(.6,.8,-.8,.6)*gw*.13).rgb,vec3(2.2)),e=pow(texture2D(tG,mat2(.8,-.6,.6,.8)*gw*.031).rgb,vec3(2.2));float p=fbm(gw*.035),q=fbm(gw*.16),m=.5+.5*sin(gw.x*.55+gw.y*.12);
        vec3 k=(a*vec3(.33,.62,.17)+b*vec3(.24,.44,.13)+e*vec3(.16,.28,.09))*(.62+.75*p)*(.9+.16*smoothstep(.3,.7,m));k=mix(k,(a+b)*vec3(.62,.52,.24),smoothstep(.52,.74,p*.55+q*.45)*.6);k=mix(k,vec3(.13,.105,.07)*(.6+dot(a,vec3(2.2))),smoothstep(.66,.78,q)*.7);${SOIL}diffuseColor.rgb=${V.land === 'city' ? 'mix(k,vec3(.20,.195,.18)*(.7+.5*q),smoothstep(.5,.62,fbm(gw*.02+4.)))' : 'k'};}`); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000, 60, 60).rotateX(-Math.PI / 2).translate(400, 0, 0), groundM); ground.position.y = -.06; scene.add(ground);

  // --- walls, sponsor boards, debris fence
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), v3 = (x, y, z) => new THREE.Vector3(x, y, z), C = new THREE.Color();
  const inst = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; refl.add(o); return o; };
  const ad = TX.boards(V.board), mesh = TX.fence(), steel = new THREE.MeshStandardMaterial({ color: 0x5a6167, roughness: .42, metalness: .75 }), darkSteel = new THREE.MeshStandardMaterial({ color: 0x23272c, roughness: .45, metalness: .6 });
  for (const q of [1, -1]) {
    const strip = (y0, y1, uvs, off, off1 = off, hi = 1) => { const p = [], uv = [], ix = [], col = [], dc = []; for (let i = 0; i <= T.n; i++) { const k = i % T.n, D = shade(q * T.TY[k], 0, q * T.TX[k]), L = lampOf(i * T.ds) * hi, u = i / T.n * uvs * q; for (const [y, o, v] of [[y0, off, 0], [y1, off1, 1]]) { const d = q * (T.side(k, q)[k] + o); p.push(T.X[k] - T.TY[k] * d, y + T.H[k], -(T.Y[k] + T.TX[k] * d)); uv.push(u, off ? v * (y1 - y0) * 2.2 : v); col.push(L, L, L); dc.push(D, D, D); } if (i < T.n && (q !== g0 || (T.zone[k] === 2) === (T.zone[(k + 1) % T.n] === 2))) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); return dayColors(g, dc); };
    refl.add(new THREE.Mesh(strip(.12, 1.06, Math.round(T.length / 64), 0), weatherBoard(dayMat(new THREE.MeshBasicMaterial({ map: ad, vertexColors: true, side: THREE.DoubleSide, color: 0x676b70 }), 0xeeeeee), U.uWet, TX.boardPicks())));
    refl.add(new THREE.Mesh(strip(0, .12, 1, 0), dayMat(new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x0d0e10, side: THREE.DoubleSide }), 0x4c4f52)), new THREE.Mesh(strip(1.06, 1.1, 1, 0, .35), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x4a4f54, side: THREE.DoubleSide })));
    const fm = dayMat(new THREE.MeshBasicMaterial({ map: mesh, vertexColors: true, transparent: true, opacity: .2, side: THREE.DoubleSide, depthWrite: false }), 0x9da4aa, { opacity: .3 }); refl.add(new THREE.Mesh(strip(1.1, 3.5, Math.round(T.length * 2.2), .34), fm), new THREE.Mesh(strip(3.5, 4.15, Math.round(T.length * 2.2), .34, -.35), fm));
    for (const y of [1.9, 2.7, 3.5]) refl.add(new THREE.Mesh(strip(y, y + .025, 1, .33), new THREE.MeshBasicMaterial({ vertexColors: true, color: 0x565c62, side: THREE.DoubleSide })));
  }
  const np = Math.floor(T.length / 4), postG = mergeGeometries([new THREE.BoxGeometry(.09, 3.5, .09).translate(0, 1.75, 0), new THREE.BoxGeometry(.08, .08, .95).rotateX(.75).translate(0, 3.8, -.34)]), fp = inst(postG, steel, np * 2);
  for (let i = 0; i < np; i++) for (const q of [0, 1]) { const sd = q ? -1 : 1, p = T.at(i * 4, sd * (T.edge(i * 4, sd) + .4)); fp.setMatrixAt(i * 2 + q, M.compose(v3(p.x, p.z, -p.y), Q.setFromEuler(E.set(0, p.h + (q ? 0 : Math.PI), 0)), v3(1, 1, 1))); }

  const BR = makeBridge(T, refl, scene, lampOf);
  const HN = makePlace(T, refl, lampOf), inPit = s => mod(s - HN.pit[0], T.length) < HN.pit[1] - HN.pit[0];
  // the hills are the same ground, darker under woods and bare at the top
  if (HN.hills) { const m = groundM.clone(); m.polygonOffset = false; dayMat(m, groundM.userData.dayC); m.customProgramCacheKey = () => 'hill-' + V.id; m.onBeforeCompile = sh => { groundM.onBeforeCompile(sh); sh.vertexShader = sh.vertexShader.replace('varying vec2 gw;', 'varying vec2 gw;attribute vec4 hc;varying vec4 hv;').replace('gw=position.xz;', 'gw=position.xz;hv=hc;').replace('#include <common>', '#include <common>\n' + SKY).replace('#include <fog_vertex>', '#include <fog_vertex>\n' + HILLFOG('position.y')); sh.fragmentShader = sh.fragmentShader.replace('varying vec2 gw;', 'varying vec2 gw;varying vec4 hv;').replace('#include <color_fragment>', '#include <color_fragment>\n{float ca=n2(gw*.16),cb=n2(gw*.5+3.);diffuseColor.rgb*=hv.rgb*(1.+(ca-.5)*.5+(cb-.5)*.5);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.32,.29)*(.55+.5*ca+.4*cb)*mix(.12,1.,uDay),hv.a);}'); }; refl.add(new THREE.Mesh(HN.hills, m)); }

  const pit = makePit(T, refl, road, U, lampOf);

  // --- floodlights: a head of eight lamps on each mast, with a visible beam in the rain
  const lamps = []; const nl = Math.floor(T.length / LAMP_GAP);
  for (let i = 0; i < nl; i++) { const s = T.startS + i * LAMP_GAP, spot = q => T.at(s, q * (T.edge(s, q) + 2.6)), room = q => { const p = spot(q); return HN.clear(p.x, p.y); }; let q = inPit(s) ? -g0 : i % 2 ? 1 : -1; if (room(q) < 1.5 && !inPit(s) && room(-q) > room(q)) q = -q; /* where two roads run back to back the mast would stand on the other one */ const p = spot(q); if (!BR.over(p, s)) lamps.push({ x: p.x, y: p.z, z: -p.y, h: p.h, q }); }
  HN.plant(lamps);
  const pole = inst(mergeGeometries([new THREE.CylinderGeometry(.08, .17, 13, 10).translate(0, 6.5, 0), new THREE.BoxGeometry(3, .09, .12).translate(0, 12.72, 0), new THREE.BoxGeometry(3, .09, .12).translate(0, 13.32, 0), new THREE.BoxGeometry(.6, 1, .5).translate(0, .5, .1)]), steel, lamps.length);
  const cells = [], hous = []; for (let i = 0; i < 4; i++) for (const y of [0, .6]) { cells.push(new THREE.CircleGeometry(.21, 20).rotateX(.5).translate(-1.05 + i * .7, y, .24)); hous.push(new THREE.CylinderGeometry(.24, .13, .3, 16).rotateX(Math.PI / 2 + .5).translate(-1.05 + i * .7, y + .06, .1)); }
  // bloom only sees what is on screen, so a lamp dims towards the edge instead of its glare vanishing in one frame
  const lampM = dayMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(17, 18, 19.5), fog: false, side: THREE.DoubleSide }), 0xc4cace); lampM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float ed;').replace('#include <project_vertex>', '#include <project_vertex>\nvec2 e2=abs(gl_Position.xy)/max(gl_Position.w,.01);ed=1.-smoothstep(.6,1.,max(e2.x,e2.y));'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float ed;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=.04+.96*ed*ed;'); };
  const head = inst(mergeGeometries(cells), lampM, lamps.length), shell = inst(mergeGeometries(hous), darkSteel, lamps.length);
  const beamU = { k: { value: 1 } }, beam = inst(new THREE.ConeGeometry(8.2, 13.2, 28, 1, true).translate(0, -6.6, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: beamU, vertexShader: 'varying float y;varying vec3 n,v;void main(){y=-position.y/13.2;vec4 p=modelViewMatrix*instanceMatrix*vec4(position,1.);n=normalize(mat3(modelViewMatrix)*mat3(instanceMatrix)*normal);v=-p.xyz;gl_Position=projectionMatrix*p;}', fragmentShader: 'varying float y;varying vec3 n,v;uniform float k;void main(){float e=pow(abs(dot(normalize(n),normalize(v))),1.6)*smoothstep(2.,14.,length(v));gl_FragColor=vec4(vec3(.72,.82,.95)*e*pow(max(0.,1.-y),1.7)*.085*k,1.);}' }), lamps.length);
  lamps.forEach((l, i) => { const ry = l.h + (l.q > 0 ? 0 : Math.PI); Q.setFromEuler(E.set(0, ry, 0)); pole.setMatrixAt(i, M.compose(v3(l.x, l.y, l.z), Q, v3(1, 1, 1))); for (const o of [head, shell]) o.setMatrixAt(i, M.compose(v3(l.x, 12.8 + l.y, l.z), Q, v3(1, 1, 1))); beam.setMatrixAt(i, M.compose(v3(l.x, 13 + l.y, l.z), Q.setFromEuler(E.set(-.55, ry, 0, 'YXZ')), v3(1, 1, 1))); });
  const gp = new THREE.BufferGeometry(); gp.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap(l => [l.x, 13.1 + l.y, l.z]), 3));
  const glow = new THREE.Points(gp, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { h: { value: 900 }, haze: { value: 1 } }, vertexShader: 'uniform float h;varying float f;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;float d=-m.z;gl_PointSize=min(h*13./d,900.);f=exp(-d*.0045)*smoothstep(3.,14.,d);}', fragmentShader: 'varying float f;uniform float haze;void main(){float r=length(gl_PointCoord-.5)*2.;float a=pow(max(0.,1.-r),mix(5.,2.8,haze))*mix(.6,1.,haze);gl_FragColor=vec4(vec3(.8,.9,1.)*a*.36*f,1.);}' })); glow.frustumCulled = false; refl.add(glow);

  // --- grandstands
  const GS = makeStands(T, refl, HN, STANDS);

  // --- start gantry with five lights, pit building
  const st = T.at(T.startS + 6), gantry = new THREE.Group(); gantry.position.set(st.x, 0, -st.y); gantry.rotation.y = st.h;
  const bx = (w, h, d, x, y, z, m) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); gantry.add(o); return o; };
  const gz = { 1: T.edge(T.startS + 6, -1) + .7, [-1]: -T.edge(T.startS + 6, 1) - .7 }, gc = (gz[1] + gz[-1]) / 2, gw = gz[1] - gz[-1];
  for (const q of [1, -1]) { for (const x of [-.45, .45]) bx(.14, 7.9, .14, x, 3.95, gz[q], darkSteel); for (let y = .6; y < 7.6; y += .9) { const o = bx(1.05, .06, .06, 0, y, gz[q], darkSteel); o.rotation.z = (Math.round(y / .9) % 2 ? 1 : -1) * .75; } }
  bx(.9, 1.7, gw + .3, 0, 7.6, gc, darkSteel);
  const ch = document.createElement('canvas'); ch.width = 2048; ch.height = 136; const c2 = ch.getContext('2d'); c2.fillStyle = '#0c0d0f'; c2.fillRect(0, 0, 2048, 136); for (const x0 of [0, 1504]) for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) { c2.fillStyle = (i + j) % 2 ? '#0c0d0f' : '#f2f3f4'; c2.fillRect(x0 + i * 34, j * 34, 34, 34); } c2.fillStyle = '#fff'; c2.font = 'italic 700 104px "Titillium Web"'; c2.textAlign = 'center'; c2.textBaseline = 'middle'; c2.fillText(V.sign, 1024, 74, 900); const cht = new THREE.CanvasTexture(ch); cht.colorSpace = THREE.SRGBColorSpace; cht.anisotropy = 8;
  for (const q of [1, -1]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(gw + .1, 1.6), new THREE.MeshBasicMaterial({ map: cht, color: 0xa4a8ac })); o.position.set(.47 * q, 7.6, gc); o.rotation.y = q * Math.PI / 2; gantry.add(o); }
  const lights = [0, 1, 2, 3, 4].map(i => { bx(.24, 1.35, .66, -.6, 6.0, (i - 2) * .9, darkSteel); const m = new THREE.MeshBasicMaterial({ color: 0x140202 }); m.userData.day = 1; for (const y of [5.72, 6.28]) { const o = new THREE.Mesh(new THREE.CylinderGeometry(.21, .21, .06, 24).rotateZ(Math.PI / 2), m); o.position.set(-.74, y, (i - 2) * .9); gantry.add(o); } return m; });
  refl.add(gantry); makeArches(T, refl, darkSteel);
  // --- marshal light panels
  const pn = 40, pan = inst(new THREE.BoxGeometry(1.1, .8, .12), darkSteel, pn), panL = inst(new THREE.PlaneGeometry(.96, .66), ledPanel(dayMat(new THREE.MeshBasicMaterial({ color: new THREE.Color(.04, .85, .22), side: THREE.DoubleSide }), new THREE.Color(.05, 1.1, .3))), pn); for (let i = 0; i < pn; i++) { const p = T.at(T.startS + 60 + i * T.length / pn, (i % 2 ? 1 : -1) * (T.edge(T.startS + 60 + i * T.length / pn, i % 2 ? 1 : -1) + .1)); Q.setFromEuler(E.set(0, p.h - Math.PI / 2, 0)); pan.setMatrixAt(i, M.compose(v3(p.x, 2.3 + p.z, -p.y), Q, v3(1, 1, 1))); panL.setMatrixAt(i, M.compose(v3(p.x - Math.cos(p.h) * .08, 2.3 + p.z, -(p.y - Math.sin(p.h) * .08)), Q, v3(1, 1, 1))); panL.setColorAt(i, new THREE.Color(1, 1, 1)); }
  // yellow before an accident, green everywhere else
  let shown = ''; const flags = (at, t, all) => { const blink = at.length || all ? Math.floor(t * 3) % 2 : 0, key = at.map(s => Math.round(s / 20)).join() + blink + !!all; if (key === shown) return; shown = key; for (let i = 0; i < pn; i++) { const s = T.startS + 60 + i * T.length / pn, y = all || at.some(a => { const d = mod(a - s, T.length); return d < 420; }); panL.setColorAt(i, y ? new THREE.Color(28, 1.1, .02).multiplyScalar(blink ? 1 : .12) : new THREE.Color(1, 1, 1)); } panL.instanceColor.needsUpdate = true; };

  // --- braking boards before the slow corners
  const prof = T.speedProfile(.9); let lastS = -999;
  for (let i = 0; i < T.n; i++) { const v = prof[i]; if (v < 40 && prof[mod(i - 45, T.n)] > v + 17 && prof[(i + 6) % T.n] >= v - .2 && i * T.ds - lastS > 180) { lastS = i * T.ds; const q = Math.sign(T.K[i]) || 1;
    for (const m of [150, 100, 50]) { const ms = i * T.ds - m, p = T.at(ms, -q * (T.edge(ms, -q) + (-q === g0 && T.zone[Math.floor(mod(ms, T.length) / T.ds) % T.n] === 2 ? .1 : .5))), o = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.12), new THREE.MeshBasicMaterial({ map: TX.sign(m), color: 0xa9adb1 })); o.position.set(p.x, 2 + p.z, -p.y); o.rotation.y = p.h - Math.PI / 2; refl.add(o); const bk = new THREE.Mesh(new THREE.BoxGeometry(1.52, 1.14, .05), darkSteel); bk.position.set(p.x + Math.cos(p.h) * .04, 2 + p.z, -(p.y + Math.sin(p.h) * .04)); bk.rotation.y = o.rotation.y; refl.add(bk); const lg = new THREE.Mesh(new THREE.BoxGeometry(.06, 1.5, .06), steel); lg.position.set(p.x, .75 + p.z, -p.y); refl.add(lg); } } }

  // --- light on the cars: a key light that casts their shadows, and lamp reflections that
  // are laid out around the car's lateral axis so they can roll over the bodywork
  let dim = -1, lit = []; if (T.tunnel) U.uTun.value.set(mod(T.tunnel[0], T.length), T.tunnel[1] - T.tunnel[0], T.length);
  const hemi = new THREE.HemisphereLight(0xa9b9cc, 0x101215, .2); scene.add(hemi); const key = new THREE.DirectionalLight(0xeaf2ff, 2.7); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 60 }); key.shadow.bias = -.0004; key.shadow.normalBias = .012; key.shadow.radius = 3; const rim = new THREE.DirectionalLight(0xffe2c0, .55); rim.position.set(.6, .5, -.8); scene.add(key, key.target, rim);
  const es = new THREE.Scene(); es.background = new THREE.Color(.018, .021, .026); const bar = (a, z, w, l, k) => { const o = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: new THREE.Color(k, k * 1.05, k * 1.13), side: THREE.DoubleSide })); o.position.set(Math.cos(a) * 11, Math.sin(a) * 11, z); o.lookAt(0, 0, 0); es.add(o); };
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; bar(a, i % 2 ? 7 : -7, 2.6, 1.1, 15); bar(a + .3, 0, 1, 20, .12); } for (const z of [15, -15]) { const o = new THREE.Mesh(new THREE.CircleGeometry(9, 32), new THREE.MeshBasicMaterial({ color: 0x24282e, side: THREE.DoubleSide })); o.position.z = z; es.add(o); }
  const pm = new THREE.PMREMGenerator(renderer), envA = pm.fromScene(es, .012), envTex = envA.texture; scene.environment = envTex; scene.environmentIntensity = .35;
  // the open sky that the cars mirror by day
  const ds = new THREE.Scene(); ds.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { c: { value: new THREE.Color(.62, .74, .88) }, tSky: { value: SCAN.sky }, uS: skyU.uS, uSun: { value: 1 }, uDay: { value: 1 } }, vertexShader: 'varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform vec3 c;${SKY}${NOISE}${DAYSKY}void main(){vec3 d=normalize(p);vec3 s=min(dayC(d),vec3(1.05));s=mix(s,vec3(.115,.12,.115),smoothstep(.03,-.03,d.y-.05*n2(vec2(atan(d.x,d.z)*6.,1.))));gl_FragColor=vec4(s,1.);}` })));
  const envB = pm.fromScene(ds, .01), envDay = envB.texture; pm.dispose(); for (const q of [es, ds]) q.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); const SUNC = new THREE.Color(0xfff0da), LAMPC = key.color.clone(), HS = new THREE.Color(0xa9b9cc), HD = new THREE.Color(0xc4d2e2), GN = new THREE.Color(0x101215), GD = new THREE.Color(0x5b5d52);
  rest(refl); scene.add(HN.shade);
  const out = { env: envTex, day: false,
    setDay(on) { swapDay(on); out.day = on; out.env = scene.environment = on ? envDay : envTex; key.color.copy(on ? SUNC : LAMPC); hemi.color.copy(on ? HD : HS); hemi.groundColor.copy(on ? GD : GN); rim.intensity = on ? 0 : .55; glow.visible = beam.visible = !on; HN.shade.visible = on; out.sky3(0); },
    // the lights follow the clouds
    sky3(k) { overcast(k); const on = out.day; dim = -1; key.intensity = on ? 3.4 * (1 - k) + .25 : 2.7; hemi.intensity = on ? 1.02 + .45 * k : .2; scene.environmentIntensity = on ? .5 : .35; scene.fog.color.copy(FOG); },
    // under a roof the sun is gone and the lamps are weak
    tunnel(s) { if (!T.tunnel) return; const [a, b] = T.tunnel, q = mod(s - a, T.length), k = Math.max(0, Math.min(1, q / 14, (b - a - q) / 14)); if (dim < 0) lit = [key.intensity, hemi.intensity, scene.environmentIntensity]; if (Math.abs(k - dim) < .01) return; dim = k; key.intensity = lit[0] * (1 - .86 * k); hemi.intensity = lit[1] * (1 - .5 * k); scene.environmentIntensity = lit[2] * (1 - .6 * k); },
    sun(x, z, y = 0) { key.target.position.set(x, y, z); if (out.day) key.position.set(x + SDIR.x * 30, y + SDIR.y * 30, z + SDIR.z * 30); else key.position.set(x - 9, y + 26, z + 11); } };
  return Object.assign(out, { maps: [envA, envB, key.shadow], flags, scene, refl, road, ground, U, lights, lampOf: s => out.day ? 1 : lampOf(s), glow, sky, key, beamU, HN, pit, crowd: GS.crowd, noRefl: [...GS.hide, shell, pan, fp, HN.poles] });
}
