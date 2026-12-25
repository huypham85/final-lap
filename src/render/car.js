import { haloSign } from './halo.js'; import { PAINT_GLSL, PAINT_VERT, markParts, paintUniforms, setPaint } from './paint.js'; import { FINISHES, inkOn, lum } from '../paint.js'; import { COMP } from '../tyres.js';
import * as THREE from 'three'; import { SCAN } from './scans.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { SPEC } from '../physics.js'; import { helmetParts, merge } from './car-geo.js'; import { unpack } from './bin.js'; import data from '../car/car.bin'; import { COLOURS, DESIGNS, VISORS, paintHelmet, paintVisor } from './helmet.js';
const FONT = '"Titillium Web", sans-serif', X0 = -2.6, LX = 5.5, HY = 1.1, LZ = 2.0;

// ---------- livery: one canvas per team, projected from the sides and from above
// with `mask` only what lies on top of the paint: lettering in red, its edge in green, panel gaps in blue, for a car in a player's own paint
function livery(team, W, mask) {
  const k = W / LX, Hs = Math.round(HY * k), Ht = Math.round(LZ * k), H = Hs * 2 + Ht, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  const on = inkOn, write = (t, h, col, max) => { if (mask) { g.lineWidth = h * .2; g.lineJoin = 'round'; g.strokeStyle = '#0f0'; g.strokeText(t, 0, h * .06, max); } g.fillStyle = mask ? '#f00' : col; g.fillText(t, 0, h * .06, max); }, gap = mask ? '#00f' : '#0000008c', bolt = mask ? '#00d' : '#00000080', hole = mask ? '#00f' : '#050607';
  // side view: x forward, y up. The left side is mirrored, so its text is flipped back.
  const side = (row, left) => {
    g.save(); g.beginPath(); g.rect(0, row * Hs, W, Hs); g.clip(); g.translate(-X0 * k, (row + 1) * Hs); g.scale(k, -k); draw(poly => { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); }, 0);
    const text = (t, x, y, h, col, o = {}) => { g.save(); g.translate(x, y); g.scale(left ? -1 : 1, -1); g.transform(1, 0, (o.skew ?? -.16), 1, 0, 0); g.font = `${o.w || 900} ${h * 1.36}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; write(t, h, col, o.max || 9); g.restore(); };
    const pod = team.style === 'split' && left ? on(team.alt) : on(team.style === 'fade' ? team.alt : team.base); text(team.name.toUpperCase(), -.2, .545, .088, team.style === 'fade' ? '#ffffff' : pod, { max: .84 });
    text(team.num, -1.38, .72, .2, team.style === 'nosecone' || team.style === 'line' ? '#ffffff' : on(team.style === 'chevron' ? team.alt : team.style === 'sweep' ? team.base : team.alt), { skew: -.2 });
    text('NORDLYS', 1.42, .5, .06, on(team.base), { w: 700, max: .4 }); text('ORIEL', -.62, .84, .055, team.style === 'sweep' ? team.base : on(team.base), { w: 700, max: .3 });
    text(team.name.toUpperCase(), -2.22, .68, .075, on(team.wing || team.base), { max: .42 }); text('KESTRAL', 2.5, .2, .055, on(team.base), { w: 700, max: .32 });
    // panel gaps and fasteners
    g.lineWidth = .0045; g.strokeStyle = gap; for (const [x, a, b] of [[2.06, .1, .5], [1.02, .3, .72], [-.32, .62, 1.1], [-.92, .2, 1], [.34, .35, .72]]) { g.beginPath(); g.moveTo(x, a); g.lineTo(x - .05, b); g.stroke(); } g.beginPath(); g.moveTo(1.0, .6); g.lineTo(-.9, .605); g.stroke();
    g.fillStyle = bolt; for (let x = -.86; x < 1; x += .115) { g.beginPath(); g.arc(x, .625, .0055, 0, 7); g.fill(); }
    for (let i = 0; i < 5; i++) { g.fillStyle = hole; g.save(); g.translate(-.5 - i * .085, .66 - i * .018); g.rotate(-.5); g.fillRect(0, 0, .06, .011); g.restore(); }
    g.restore();
  };
  const top = () => {
    g.save(); g.beginPath(); g.rect(0, Hs * 2, W, Ht); g.clip(); g.translate(-X0 * k, Hs * 2 + Ht / 2); g.scale(k, k); draw(poly => { g.beginPath(); poly.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); }, 1);
    const text = (t, x, z, h, col, o = {}) => { g.save(); g.translate(x, z); g.rotate(o.r ?? Math.PI / 2); g.font = `900 ${h * 1.36}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; write(t, h, col, o.max || 9); g.restore(); };
    text(team.num, 1.75, 0, .17, team.style === 'split' ? team.hi : on(team.base), { r: -Math.PI / 2 }); for (const q of [1, -1]) text(team.name.toUpperCase(), 2.36, .53 * q, .1, on(team.base), { max: .62, r: -Math.PI / 2 });
    { const bg = { sweep: team.base, fade: team.alt, split: team.base }[team.style] || team.alt; text(team.name.toUpperCase(), -2.385, 0, .1, team.style === 'split' ? team.hi : on(bg), { r: -Math.PI / 2, max: .86 }); }
    g.lineWidth = .0045; g.strokeStyle = gap; for (const x of [2.06, 1.02, .34, -.92]) { g.beginPath(); g.moveTo(x, -.9); g.lineTo(x, .9); g.stroke(); } g.beginPath(); g.moveTo(1, -.3); g.lineTo(1, .3); g.stroke(); g.restore();
  };
  function draw(P, isTop) {
    if (mask) { g.fillStyle = '#000'; P([[-2.7, -1.1], [3, -1.1], [3, 1.2], [-2.7, 1.2]]); g.fill(); return; }
    const { base, alt, hi, style } = team, F = (col, poly) => { g.fillStyle = col; P(poly); g.fill(); }, all = [[-2.7, -1.1], [3, -1.1], [3, 1.2], [-2.7, 1.2]], sym = (col, poly) => { F(col, poly); F(col, poly.map(([x, z]) => [x, -z])); };
    F(base, all);
    if (style === 'fade') { const q = g.createLinearGradient(1.2, 0, -.5, 0); q.addColorStop(0, base); q.addColorStop(1, alt); g.fillStyle = q; P([[-2.7, -1.1], [2, -1.1], [2, 1.2], [-2.7, 1.2]]); g.fill(); if (!isTop) { F(hi, [[1.9, .36], [.7, .4], [-.9, .3], [-1.6, .24], [-1.6, .215], [-.9, .27], [.7, .365], [1.9, .335]]); } else sym(hi, [[2.72, .93], [2.0, .93], [2.0, .8], [2.6, .8]]); F(hi, isTop ? [[2.9, -.2], [2.72, -.2], [2.72, .2], [2.9, .2]] : [[2.9, 0], [2.68, 0], [2.68, .4], [2.9, .4]]); }
    if (style === 'sweep') { if (!isTop) { F(hi, [[-.25, 1.1], [-.75, 1.1], [-1.2, .6], [-.7, .6]]); F(alt, [[.85, .4], [.3, .365], [-.5, .35], [-1.6, .2], [-1.6, 0], [.85, 0]]); } else { sym(hi, [[-.38, 0], [-.88, 0], [-.94, .15], [-.44, .15]]); sym(alt, [[2.95, .95], [2.0, .95], [2.0, .82], [2.6, .82]]); } }
    if (style === 'nosecone') { if (!isTop) { F(hi, [[2.95, 0], [2.36, 0], [2.24, .5], [2.95, .5]]); F(alt, [[2.24, 0], [2.18, 0], [2.06, .5], [2.12, .5]]); F(alt, [[.85, .4], [.2, .37], [-.7, .345], [-1.7, .2], [-1.7, 0], [.85, 0]]); F(alt, [[-.95, .62], [-1.95, .56], [-1.95, .78], [-1.3, .95]]); F(hi, [[-.95, .62], [-1.95, .56], [-1.95, .53], [-.95, .59]]); } else { F(hi, [[2.95, -.16], [2.3, -.16], [2.2, 0], [2.3, .16], [2.95, .16]]); F(alt, [[-1.96, -.6], [-2.7, -.6], [-2.7, .6], [-1.96, .6]]); sym(alt, [[2.62, .95], [2.0, .95], [2.0, .8], [2.55, .8]]); } }
    if (style === 'chevron') { if (!isTop) { F(alt, [[.7, .41], [-.3, .42], [-.62, .7], [-.95, 1.1], [-2.7, 1.1], [-2.7, 0], [.7, 0]]); F(base, [[-.98, .9], [-1.12, 1.1], [-1.24, 1.1], [-.8, .42], [-.68, .42]]); F(hi, [[2.0, .3], [.8, .345], [.8, .3], [2.0, .27]]); } else { sym(alt, [[-.5, 0], [-.95, 0], [-1.5, .6], [-1.1, .6]]); F(alt, [[-1.9, -.6], [-2.7, -.6], [-2.7, .6], [-1.9, .6]]); sym(alt, [[2.95, .95], [2, .95], [2, .72], [2.66, .72]]); } }
    if (style === 'line') { if (!isTop) { F(hi, [[2.1, .325], [.75, .4], [-.5, .345], [-1.6, .2], [-1.6, .175], [-.5, .318], [.75, .372], [2.1, .3]]); F(alt, [[.75, .372], [-.5, .318], [-1.6, .175], [-1.6, 0], [.75, 0]]); F(alt, [[-1.12, .5], [-1.95, .45], [-1.95, .8], [-1.5, .95]]); } else { sym(hi, [[2.7, .93], [2, .93], [2, .87], [2.66, .87]]); F(alt, [[-1.98, -.6], [-2.7, -.6], [-2.7, .6], [-1.98, .6]]); } }
    if (style === 'split') { if (isTop) { F(alt, [[-2.7, -1.1], [3, -1.1], [3, 0], [-2.7, 0]]); F(hi, [[3, -.012], [3, .012], [-2.7, .012], [-2.7, -.012]]); } else if (g.__left) F(alt, all); }
  }
  g.__left = false; side(0, false); g.__left = true; side(1, true); top();
  const t = new THREE.CanvasTexture(c); t.colorSpace = mask ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { r: Hs / H }; return t;
}
const lin = `
float cH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
// height of standing water beads; a few run back along the body
float beads(vec2 p,float t){float h=0.;for(int i=0;i<3;i++){float s=i==0?34.:i==1?61.:19.;vec2 g=p*s+float(i)*7.3;if(i==2)g.x+=t*.9*(.4+cH(vec2(floor(g.y),3.)));vec2 c=floor(g),f=fract(g)-.5;float r=cH(c),r2=cH(c+5.5);vec2 o=(vec2(r,r2)-.5)*.55;vec2 e=f-o;if(i==2)e.x*=.45;float R=.13+.2*r2;float d=length(e)/R;h+=step(.42,cH(c+9.1))*sqrt(max(0.,1.-d*d))*R/s;}return h;}`;
// shared shader work: projected livery, baked occlusion, water beads, carbon weave
function dress(mat, U, kind) {
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float ao;${PAINT_VERT}varying float vAO;varying vec3 vO;varying vec3 vON;uniform vec4 uDm;`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvAO=ao;vZn=zn;vO=position;vON=normal;if(position.x>2.1&&position.y<.45)transformed.y-=.07*(position.z<0.?uDm.x:uDm.y)*abs(position.z);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vAO;varying vec3 vO;varying vec3 vON;uniform sampler2D uLiv;uniform float uRow,uBead,uT,uLit;uniform sampler2D uCn;uniform vec4 uDm;float grime;${lin}${PAINT_GLSL}`)
      // broken carbon: wings are lost from the tips inwards, along a ragged edge
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
{float az=abs(vO.z);if((vO.x>2.1||vO.x>1.9&&az>.9)&&vO.y<.45){float d=vO.z<0.?uDm.x:uDm.y;if(d>.12&&az+.1*cH(floor(vO.xy*vec2(26.,34.)))-.05>mix(1.,.15,smoothstep(.1,.9,d)))discard;}if(uDm.z>.35&&vO.x<-2.12&&vO.y>.48&&az+.12*cH(floor(vO.xy*24.))-.05>mix(.56,.02,smoothstep(.35,1.,uDm.z)))discard;}`)
      .replace('#include <map_fragment>', kind === 'paint' ? `{vec3 n=normalize(vON);float u=(vO.x+2.6)/5.5;float cv=smoothstep(1.,.7,vO.x)*step(-1.94,vO.x);float sd=smoothstep(mix(.5,.24,cv),mix(.66,.4,cv),abs(n.z));
        vec2 us=vec2(u,1.-uRow*(1.-clamp(vO.y/1.1,0.,1.))-(vO.z<0.?uRow:0.));float rw=step(vO.x,-1.9)*step(.7,vO.y);float zz=rw>.5&&n.y<0.?-vO.z:vO.z;vec2 ut=vec2(u,(1.-2.*uRow)*(.5-zz/2.));if(rw>.5&&n.y<0.&&n.x<.1){ut=vec2((-2.385+2.6)/5.5,(1.-2.*uRow)*(.5-.482/2.));}
        vec3 a=texture2D(uLiv,us).rgb,b=texture2D(uLiv,ut).rgb;vec3 c=mix(b,a,sd);if(uOwn>.5){int z=partOf(vO);if(z>=0&&uPt[z]>0){vec3 d=mix(texture2D(uDec,ut).rgb,texture2D(uDec,us).rgb,sd);c=ownPaint(z,vO,n);c=mix(c,uEdge[z],smoothstep(.15,.75,d.g));c=mix(c,uInk[z],smoothstep(.2,.8,d.r));c*=1.-.6*d.b;}}c=mix(c,vec3(.012),smoothstep(-.35,-.6,n.y)*(1.-rw));diffuseColor.rgb*=c;
        {float fx=max(fwidth(vO.x),.0008),w=max(.0035,fx*.8),body=step(abs(vO.z),.72)*step(.16,vO.y)*step(-1.95,vO.x);float g=0.;g=max(g,1.-smoothstep(w*.5,w,abs(vO.x-1.72)));g=max(g,1.-smoothstep(w*.5,w,abs(vO.x-.18)));g=max(g,1.-smoothstep(w*.5,w,abs(vO.x+1.28)));diffuseColor.rgb*=1.-.8*g*body*min(1.,.0035/w+.25);}
        {vec2 p=abs(n.z)>.5?vO.xy:vO.xz;float a=texture2D(uCn,p*vec2(.35,1.1)).r,b=texture2D(uCn,p*vec2(1.7,2.6)+.4).r;grime=clamp(smoothstep(.62,.08,vO.y)*(.2+.9*(a-.25))+.22*smoothstep(.5,.85,b)*smoothstep(1.,.3,vO.y),0.,.62);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.05,.046,.041),grime);}}` : kind === 'carbon' ? `{vec3 n=abs(normalize(vON));vec2 p=n.y>.6?vO.xz:n.z>.6?vO.xy:vO.zy;vec2 g=p*170.;float fw=length(fwidth(g));vec2 c=floor(g);float tw=mod(c.x+c.y,4.)<2.?0.:1.;vec2 f=fract(g);float th=tw>.5?sin(f.x*3.14):sin(f.y*3.14);float w=mix(.32+.68*tw*th+.25*(1.-tw)*th,.62,smoothstep(.5,1.4,fw));diffuseColor.rgb*=.45+w*1.1;}` : '#include <map_fragment>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + (kind === 'paint' ? '' : 'float own=0.;if(uOwn>.5&&vZn>.5){int z=partOf(vO);if(uPt[z]>0){own=1.;diffuseColor.rgb=ownPaint(z,vO,normalize(vON));}}'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + (kind === 'paint' ? 'roughnessFactor=mix(roughnessFactor,.75,grime);' : 'roughnessFactor=mix(roughnessFactor,.36,own);'))
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nvec3 wetN=normal;{vec3 n=abs(normalize(vON));vec2 p=n.y>.55?vO.xz:n.z>.55?vO.xy:vO.zy;float fd=smoothstep(.0055,.0016,length(fwidth(p)))*uBead;if(fd>.01){float h=beads(p,uT)*fd*.7;vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float dt=dot(dx,r1);vec3 gr=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2);wetN=normalize(abs(dt)*normal-gr);normal=normalize(mix(normal,wetN,.35));}}`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>\n').replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(mix(normal,wetN,.34));\n#endif')
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n{float o=vAO*vAO*(1.4-.4*vAO);reflectedLight.indirectDiffuse*=o;reflectedLight.indirectSpecular*=mix(.12,1.,smoothstep(.1,.75,vAO))*uLit;reflectedLight.directDiffuse*=mix(.35,1.,vAO);reflectedLight.directSpecular*=mix(.2,1.,vAO);
        #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=mix(.08,1.,smoothstep(.15,.8,vAO))*uLit;
        #endif
        }`);
  };
  const own = mat.onBeforeCompile; mat.onBeforeCompile = sh => { own(sh); sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(2.6));\n#include <opaque_fragment>'); };
  mat.customProgramCacheKey = () => 'car-' + kind; return mat;
}

// ---------- tyres and wheels
const WALL = '#17181a', TREAD = '#121315'; // a player may choose the colours of the lettering, the side wall and the tread
function tyreTexture(kind, own = {}) {
  const wall = own.wall || WALL, tread = own.tread || TREAD, shade = (h, k) => '#' + h.slice(1).match(/../g).map(v => Math.round(Math.max(0, Math.min(255, parseInt(v, 16) * k))).toString(16).padStart(2, '0')).join(''), col = own.mark || COMP[kind].col, word = COMP[kind].name.toUpperCase(), W = 2048, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, W, H);
  // v runs across the tyre: outer sidewall, tread, inner sidewall
  for (const [y0, flip] of [[H * .115, 1], [H * .885, -1]]) for (const u of [.25, .75]) { g.save(); g.translate(u * W, H - y0 - 0); g.scale(-1, flip); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = col; g.font = `900 96px ${FONT}`; g.fillText('NORDLYS', 0, 4, 330); g.fillRect(-335, -40, 130, 13); g.fillRect(-335, 27, 130, 13); g.fillRect(205, -40, 130, 13); g.fillRect(205, 27, 130, 13); g.font = `800 52px ${FONT}`; g.fillStyle = own.wall ? inkOn(wall) : '#d9dbdd'; g.fillText(word, 510, 3, 200); g.restore(); }
  const a = H * .335, b = H * .665; g.fillStyle = tread; g.fillRect(0, a, W, b - a); const spots = own.tread ? [shade(tread, .8), shade(tread, 1.12)] : ['#0b0c0d', '#232528']; for (let i = 0; i < 9000; i++) { g.fillStyle = spots[Math.random() < .5 ? 0 : 1]; g.fillRect(Math.random() * W, a + Math.random() * (b - a), 3, 1.5); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping; if (tyreCache[kind]) return { t, bt: tyreCache[kind].bt };
  const bc = document.createElement('canvas'); bc.width = 2048; bc.height = 256; const x = bc.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 2048, 256); const y0 = 256 * .335, y1 = 256 * .665, h = y1 - y0;
  if (!COMP[kind].slick) { x.strokeStyle = '#000'; const n = kind === 'W' ? 26 : 34; x.lineWidth = kind === 'W' ? 9 : 5; for (let i = 0; i <= n; i++) { const p = i * 2048 / n; x.beginPath(); x.moveTo(p, y0); x.quadraticCurveTo(p + 44, y0 + h * .28, p + 12, y0 + h * .46); x.moveTo(p + 30, y1); x.quadraticCurveTo(p + 74, y1 - h * .28, p + 42, y1 - h * .46); x.stroke(); } if (kind === 'W') { x.lineWidth = 5; for (const z of [.3, .5, .7]) { x.beginPath(); x.moveTo(0, y0 + h * z); x.lineTo(2048, y0 + h * z); x.stroke(); } } }
  const bt = new THREE.CanvasTexture(bc); bt.wrapS = THREE.RepeatWrapping; bt.anisotropy = 8; return { t, bt };
}
const tyreCache = {}; const tyre = k => tyreCache[k] ??= tyreTexture(k);
function rimTexture(team, own = {}) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); g.translate(S / 2, S / 2); const ring = (r0, r1, col) => { g.beginPath(); g.arc(0, 0, r1 * S / 2, 0, 7); g.arc(0, 0, r0 * S / 2, 0, 7, true); g.fillStyle = col; g.fill(); };
  ring(0, 1, '#0d0e10'); ring(.93, 1, '#3a3d42'); ring(.86, .885, own.ring || (team.hi === '#0d0e10' ? team.base : team.hi)); const metal = own.rim ? new THREE.Color(own.rim) : null, tone = (h, k) => metal ? '#' + metal.clone().multiplyScalar(k).getHexString() : h;
  for (let i = 0; i < 10; i++) { g.save(); g.rotate(i / 10 * Math.PI * 2); const q = g.createLinearGradient(0, -20, 0, 20); q.addColorStop(0, tone('#2a2d31', .5)); q.addColorStop(.5, tone('#4a4e54', 1)); q.addColorStop(1, tone('#1a1c1f', .35)); g.fillStyle = q; g.beginPath(); g.moveTo(40, -16); g.lineTo(212, -10); g.lineTo(212, 10); g.lineTo(40, 16); g.fill(); g.fillStyle = '#050506'; g.beginPath(); g.moveTo(90, 24); g.lineTo(200, 26); g.lineTo(196, 48); g.lineTo(86, 38); g.fill(); g.restore(); }
  ring(0, .2, '#1b1d20'); ring(0, .12, '#8c1f1f'); ring(0, .06, '#0a0a0b'); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let shared; const TILT = .4, PIVOT = [.455, .72, 0];
const RIMZ = [.112, .15]; // how far out the face of a front and a rear rim sits, as in build/car
function parts() {
  if (shared) return shared; const P = { ...unpack(data).geo, ...helmetParts() }; markParts(P);
  P.led = merge([1, -1].map(q => new THREE.BoxGeometry(.012, .06, .008).translate(2.62, .13, .955 * q))); P.tail = merge([new THREE.BoxGeometry(.012, .11, .1).translate(-2.515, .33, 0), ...[1, -1].map(q => new THREE.BoxGeometry(.01, .2, .014).translate(-2.5, .82, .5 * q))]);
  P.wheel = [.3, .39].map((w, i) => { const R = SPEC.R, h = w / 2, r = .228, pts = [[r, -.8], [r + .012, -.93], [r + .03, -.985], [R - .062, -1], [R - .04, -.985], [R - .021, -.945], [R - .008, -.875], [R - .002, -.78], [R + .001, -.4], [R + .002, 0], [R + .001, .4], [R - .002, .78], [R - .008, .875], [R - .021, .945], [R - .04, .985], [R - .062, 1], [r + .03, .985], [r + .012, .93], [r, .8]].map(p => new THREE.Vector2(p[0], p[1] * h)), g = new THREE.LatheGeometry(pts, 72);
    // v: 0-.33 outer wall, .33-.67 tread, .67-1 inner wall
    const at = p => Math.abs(p.y) > h * .77 ? .335 * Math.min(1, Math.max(0, (p.x - r) / (R - .002 - r))) : null, vm = pts.map(p => { const a = at(p); return a === null ? .5 + p.y / h / .78 * .165 : p.y < 0 ? a : 1 - a; }), uv = g.attributes.uv, N = pts.length; for (let k = 0; k < uv.count; k++) uv.setY(k, vm[k % N]); g.rotateX(Math.PI / 2);
    // the blurred face that a turning wheel shows; the rim with its spokes; the barrel behind them
    const d = new THREE.CircleGeometry(.224, 48).translate(0, 0, RIMZ[i] + .012), sp = P[(i ? 'rr' : 'rf') + '_spoke'], lip = new THREE.CylinderGeometry(.227, .227, w * .8, 40, 1, true).rotateX(Math.PI / 2); return { g, d, lip, sp }; });
  return shared = P;
}

const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
export function makeCarModel(team, size = 1536) {
  const P = parts(), g = new THREE.Group(), body = new THREE.Group(), liv = livery(team, size); g.add(body);
  const U = { uCn: { value: SCAN.concrete }, uLiv: { value: liv }, uRow: { value: liv.userData.r }, uBead: { value: 1 }, uT: { value: 0 }, uLit: { value: 1 }, uDm: { value: new THREE.Vector4() }, ...paintUniforms() }; U.uDec.value = blank;
  const paint = dress(new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: team.rough, metalness: .12, clearcoat: team.coat, clearcoatRoughness: .11, side: THREE.DoubleSide }), U, 'paint');
  const carbon = dress(new THREE.MeshPhysicalMaterial({ color: 0x0b0c0d, roughness: .5, metalness: 0, specularIntensity: .55, clearcoat: .22, clearcoatRoughness: .2, side: THREE.DoubleSide }), U, 'carbon');
  const plain = (col, r, m = 0, o = {}) => dress(new THREE.MeshPhysicalMaterial({ color: col, roughness: r, metalness: m, side: THREE.DoubleSide, ...o }), U, 'plain');
  const mats = { paint, carbon, dark: plain(0xffffff, .62, .1, { vertexColors: true }), suit: plain(team.base, .85), metal: plain(0xffffff, .12, .9, { vertexColors: true }), helmet: new THREE.MeshPhysicalMaterial({ roughness: .3, clearcoat: .8, clearcoatRoughness: .1 }), visor: new THREE.MeshPhysicalMaterial({ roughness: .05, metalness: .85 }) };
  // the driver's camera sits right behind the helmet: an uncapped glint there blooms over the whole screen
  for (const m of [mats.helmet, mats.visor]) { m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(1.1));\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'helmet'; }
  const near = [], far = [], put = (geo, mat, list, to = body) => { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; to.add(m); list?.push(m); return m; };
  for (const k in mats) { const m = put(P[k], mats[k], k === 'helmet' ? null : near); m.name = k; if (P[k + '_far']) put(P[k + '_far'], mats[k], far).visible = false; }
  // steering wheel: turns with the front wheels
  const sw = new THREE.Group(), turn = new THREE.Group(), rev = { value: 0 }; sw.matrixAutoUpdate = false; sw.matrix.makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(Math.sin(TILT), Math.cos(TILT), 0), new THREE.Vector3(-Math.cos(TILT), Math.sin(TILT), 0)).setPosition(...PIVOT); body.add(sw); sw.add(turn); near.push(sw);
  mats.grip = plain(0xffffff, .5, .1, { vertexColors: true }); mats.plate = dress(new THREE.MeshPhysicalMaterial({ color: 0x1b1d20, roughness: .4, metalness: .3, clearcoat: .6, clearcoatRoughness: .15 }), U, 'carbon'); put(P.w_dark, mats.grip, null, turn); put(P.w_carbon, mats.plate, null, turn);
  const revM = new THREE.MeshBasicMaterial(); revM.onBeforeCompile = sh => { sh.uniforms.uRev = rev; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI=floor((position.x+.0533)/.0076);'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vI;uniform float uRev;').replace('#include <map_fragment>', 'diffuseColor.rgb=vI+.5<uRev*14.?vI<5.?vec3(.1,2.2,.25):vI<10.?vec3(2.6,.1,.06):vec3(.3,.35,3.):vec3(.012);'); }; revM.customProgramCacheKey = () => 'rev'; put(P.w_led, revM, null, turn).castShadow = false;
  const sc = document.createElement('canvas'); sc.width = 384; sc.height = 222; const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace; st.anisotropy = 4; const screen = new THREE.Mesh(new THREE.PlaneGeometry(.122, .0705), new THREE.MeshBasicMaterial({ map: st, color: 0xcccccc })); screen.position.set(0, .022, .0112); turn.add(screen);
  const sign = haloSign(); body.add(sign); near.push(sign);
  const led = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 4.9, 5.4) }); const leds = new THREE.Mesh(P.led, led); body.add(leds);
  const tailM = new THREE.MeshBasicMaterial({ color: 0xff0000 }), tail = new THREE.Mesh(P.tail, tailM); body.add(tail);
  tailM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;').replace('#include <map_fragment>', 'vec2 lg=vec2(vL.z,vL.y-.275)*vec2(50.,45.);float lw=length(fwidth(lg));float ld=smoothstep(.42,.2,length(fract(lg)-.5));diffuseColor.rgb*=mix(.1+1.5*ld,.5,smoothstep(.35,1.1,lw));'); };
  const spun = [0, 1].map(() => ({ value: 0 })), smear = (m, i, code) => { m.onBeforeCompile = sh => { sh.uniforms.uSp = spun[i]; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSp;').replace('#include <map_fragment>', `{vec4 q=vec4(0.);float jt=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.23)))*43758.5);for(int i=0;i<10;i++){float k=(float(i)+jt)/10.-.5;${code}}diffuseColor*=q/10.;}`); }; m.customProgramCacheKey = () => 'spin' + i; return m; };
  const rubber = new THREE.MeshStandardMaterial({ roughness: .5, side: THREE.DoubleSide }), rimM = new THREE.MeshStandardMaterial({ map: rimTexture(team), roughness: .35, metalness: .65, transparent: true }), spokeM = plain(0xffffff, .34, .5, { vertexColors: true, clearcoat: .3, side: THREE.FrontSide }), lipM = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .35, metalness: .8, side: THREE.DoubleSide });
  smear(rubber, 0, 'q+=texture2D(map,vMapUv+vec2(k*uSp/6.283,0.));'); smear(rimM, 1, 'float a=k*uSp,c=cos(a),s=sin(a);vec2 p=vMapUv-.5;q+=texture2D(map,mat2(c,s,-s,c)*p+.5);');
  const faces = [], wheels = [0, 1, 2, 3].map(i => { const f = i < 2, q = P.wheel[f ? 0 : 1], hub = new THREE.Group(), s = new THREE.Group(); hub.position.set(f ? SPEC.a : -SPEC.b, SPEC.R, (i % 2 ? 1 : -1) * SPEC.tw); hub.add(s); put(q.g, rubber, null, s); const o = new THREE.Group(); if (!(i % 2)) o.rotation.y = Math.PI; s.add(o); const disc = put(q.d, rimM, null, o), lip = put(q.lip, lipM, near, o), spoke = put(q.sp, spokeM, null, o); disc.castShadow = false; faces.push([disc, spoke]); g.add(hub); return { h: hub, s }; });
  const env = [...Object.values(mats), sign.material, rubber, rimM, lipM, spokeM]; g.userData = { num: team.num, team, size, mats, leds, body, wheels, tailM, spun, rubber, U, env, near, far, faces, rimM, spokeM, sign, close: true, rev, turn, screen: { c: sc, t: st, last: '' } }; setLook(g, null); return g;
}
// number, helmet and paint: a player's own, or the team's when look is null
export function setLook(g, look) {
  const u = g.userData, T0 = u.team, M = u.mats, num = look?.num ? String(look.num) : T0.num, own = look && look.hel, hat = JSON.stringify([num, look && [look.hel, look.c1, look.c2, look.c3, look.vis]]), coat = look?.paint ? JSON.stringify(look.paint) : '';
  if (u.num !== num) { u.num = num; u.U.uLiv.value?.dispose(); u.U.uLiv.value = livery({ ...T0, num }, u.size); }
  if (u.coat !== coat || u.dec && u.dec !== num) dressPaint(g, look?.paint, num); u.coat = coat; if (u.hat === hat) return; u.hat = hat;
  const c = own ? [look.c1, look.c2, look.c3].map(i => COLOURS[i][1]) : [T0.helmet[0], T0.helmet[1], T0.helmet[1]]; M.helmet.map?.dispose(); M.visor.map?.dispose();
  M.helmet.map = paintHelmet(own ? DESIGNS[look.hel] : 'Bands', c, num); M.visor.map = paintVisor(VISORS[look ? look.vis : 0][1], c[1]); M.helmet.needsUpdate = M.visor.needsUpdate = true;
}
function dressPaint(g, o, num) {
  const u = g.userData, T0 = u.team, U = u.U, p = u.mats.paint; if (setPaint(U, T0, o)) { if (u.dec !== num) { if (u.dec) U.uDec.value.dispose(); U.uDec.value = livery({ ...T0, num }, 2048, true); u.dec = num; } } else if (u.dec) { U.uDec.value.dispose(); U.uDec.value = blank; u.dec = ''; }
  { const h = o?.parts.halo; u.sign.material.userData.dark.value = h?.p && lum(h.c[0] || T0.base) > .45 ? 1 : 0; }
  const f = o && FINISHES[o.fin]?.m; [p.roughness, p.metalness, p.clearcoat, p.clearcoatRoughness] = f || [T0.rough, .12, T0.coat, .11];
  const rim = o ? [o.rim, o.ring].join() : ',', ty = o && (o.mark || o.wall || o.tread) ? { mark: o.mark, wall: o.wall, tread: o.tread } : null;
  if ((u.rim || ',') !== rim) { u.rim = rim; u.rimM.map.dispose(); u.rimM.map = rimTexture(T0, o || {}); rimColour(u.spokeM, o?.rim); }
  const key = ty ? JSON.stringify(ty) : ''; if ((u.rubberKey || '') !== key) { u.rubberKey = key; u.ty = ty; for (const t of Object.values(u.sets || {})) t.dispose(); u.sets = {}; const k = u.fit; if (k) { u.fit = ''; fitTyres(g, k); } }
}
// the spokes are modelled in dark metal; this brings that metal to the chosen colour
const rimColour = (m, h) => { m.color.set(h || '#ffffff'); if (h) m.color.multiplyScalar(26).addScalar(.35); m.metalness = h ? .35 : .5; };
const setOf = (u, kind) => u?.ty ? { t: (u.sets[kind] ??= tyreTexture(kind, u.ty).t), bt: tyre(kind).bt } : tyre(kind);
export function setEnv(g, tex) { g.userData.env.forEach(m => { m.envMap = tex; m.needsUpdate = true; }); }
// close up: every detail; further off a lighter body, and a painted disc for the rims, which is also what a turning wheel shows
export function detail(g, close) { const u = g.userData, k = close ? Math.min(1, Math.max(0, (u.spun[0].value - .3) / .5)) : 1; if (u.close !== close) { u.close = close; for (const m of u.near) m.visible = close; for (const m of u.far) m.visible = !close; } u.rimM.opacity = k; for (const [d, s] of u.faces) { d.visible = k > 0; s.visible = k < 1; } }
// a loose wheel for the pit crew, and how high the car is on its jacks through a stop (0..1)
const rims = {}, rubbers = {}; export const LIFT = s => { const f = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }; return f(.04, .15, s) * (1 - f(.91, .99, s)); };
export function spareWheel(rear) { const q = parts().wheel[rear], g = new THREE.Group(); for (const x of [q.g, q.sp, q.lip, q.sp]) { const m = new THREE.Mesh(x); m.castShadow = m.receiveShadow = true; g.add(m); } g.children[3].rotation.y = Math.PI; return g; }
// `of`: the car these wheels are for, so that the crew brings the player's own colours
export function dressWheel(g, team, kind, of) {
  const u = of?.userData, own = u?.ty || u?.spokeM && u.rim && u.rim !== ',' ? u : null, key = team.code + kind + (own ? (u.rubberKey || '') + u.rim : ''); if (g.userData.key === key) return; g.userData.key = key; const slick = COMP[kind].slick, bump = slick ? 0 : kind === 'W' ? 5 : 3;
  const rub = (t, bt) => new THREE.MeshStandardMaterial({ map: t, bumpMap: bt, bumpScale: bump, roughness: slick ? .62 : .46, side: THREE.DoubleSide }); rims.spoke ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .5 }); rims.lip ??= new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: .35, metalness: .8, side: THREE.DoubleSide });
  const { t, bt } = setOf(own, kind); let r = rubbers[kind] ??= rub(tyre(kind).t, bt), s = rims.spoke; if (own) { r = g.userData.rub ??= rub(t, bt); r.map = t; r.bumpMap = bt; r.bumpScale = bump; r.roughness = slick ? .62 : .46; r.needsUpdate = true; s = g.userData.spoke ??= rims.spoke.clone(); rimColour(s, u.rim.split(',')[0]); }
  g.children[0].material = r; g.children[1].material = g.children[3].material = s; g.children[2].material = rims.lip;
}
export const warmTyres = () => Object.keys(COMP).forEach(tyre);
export function fitTyres(g, kind) { if (g.userData.fit === kind) return; g.userData.fit = kind; const { t, bt } = setOf(g.userData, kind), r = g.userData.rubber; r.map = t; r.bumpMap = bt; r.bumpScale = COMP[kind].slick ? 0 : kind === 'W' ? 5 : 3; r.roughness = COMP[kind].slick ? .62 : .46; r.needsUpdate = true; }
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), Zv = new THREE.Vector3(0, 0, 1);
export function poseCar(g, p, time, wet = 1, lamp = 1, phase = 0, day = false) {
  const u = g.userData; const sv = p.sv || 0, up = sv ? LIFT(sv) * .07 : 0, bare = sv > .15 && sv < .615, dm = p.dm; g.position.set(p.x, up + (p.z || 0), -p.y); g.rotation.set(p.tr || 0, p.h, p.tp || 0, 'YXZ'); u.body.rotation.set(p.roll, 0, p.pitch); u.body.position.y = p.heave;
  u.wheels.forEach((w, i) => { const bent = dm && !bare ? dm.sus[i] : 0, flat = dm && dm.flat[i]; w.h.rotation.set(bent * (i % 2 ? .34 : -.34), (i < 2 ? p.steer : 0) + bent * (i % 2 ? -.22 : .22), 0); w.h.position.y = SPEC.R - (flat ? .035 : 0); w.h.scale.y = flat ? .9 : 1; w.h.visible = !bare; w.s.rotation.z = -p.spin[i]; });
  { const a = Math.max(-1.7, Math.min(1.7, (p.steer || 0) * 4.2)); u.turn.rotation.z = a; }
  if (dm) { u.U.uDm.value.set(dm.wing[0], dm.wing[1], dm.rear, 0); u.leds.visible = dm.wing[0] < .12 && dm.wing[1] < .12; } else if (u.U.uDm.value.lengthSq()) { u.U.uDm.value.set(0, 0, 0, 0); u.leds.visible = true; }
  for (const s of u.spun) s.value = Math.min(2.4, Math.abs(p.v || 0) / .33 / 125);
  const on = wet > .2 && (time * 4) % 1 < .55; u.tailM.color.setRGB(on ? 7.5 : .5, on ? .16 : .01, on ? .1 : .01);
  u.U.uBead.value = Math.min(1, wet * 1.4); u.U.uT.value = time % 600; u.U.uLit.value = day ? .85 : .55 + .6 * lamp;
  // lamps sweep over the bodywork as the car passes under them
  if (day) qa.identity(); else qa.setFromAxisAngle(Y, p.h).multiply(qb.setFromAxisAngle(Zv, phase)); for (const m of u.env) m.envMapRotation.setFromQuaternion(qa); return on;
}
// the display on the steering wheel. q: { gear, speed, rpm 0-1, lap, laps, pos, of, time, last, best, batt }
export function wheelScreen(g, q) {
  const u = g.userData, s = u.screen; u.rev.value = q.rpm; const key = [q.gear, Math.round(q.speed / 2), q.time, q.lap, q.pos, Math.round(q.batt * 30), q.last, q.best].join('|'); if (key === s.last) return; s.last = key; const x = s.c.getContext('2d'), T = (t, a, b, h, c = '#fff', al = 'center', w = 700) => { x.font = `${w} ${h}px ${FONT}`; x.textAlign = al; x.fillStyle = c; x.fillText(t, a, b); };
  x.fillStyle = '#020304'; x.fillRect(0, 0, 384, 222); x.fillStyle = '#1a1e23'; for (const a of [126, 257]) x.fillRect(a, 14, 2, 150); x.fillRect(12, 172, 360, 2); T(q.gear, 192, 142, 158, '#fff', 'center', 900);
  T('KM/H', 64, 32, 19, '#8b939c'); T(Math.round(q.speed), 64, 76, 46); T('LAP', 64, 112, 19, '#8b939c'); T(q.laps ? `${q.lap}/${q.laps}` : q.lap, 64, 154, 42); T('TIME', 320, 32, 19, '#8b939c'); T(q.time, 320, 74, 36); T('POS', 320, 112, 19, '#8b939c'); T(q.of ? `${q.pos}/${q.of}` : '–', 320, 154, 42, '#ffd400');
  T('BATT', 14, 206, 19, '#8b939c', 'left'); x.fillStyle = '#23282e'; x.fillRect(66, 190, 128, 18); x.fillStyle = q.batt < .2 ? '#ff3b30' : '#2ee06a'; x.fillRect(66, 190, 128 * q.batt, 18); T('BEST', 212, 206, 19, '#8b939c', 'left'); T(q.best, 372, 207, 26, '#c77dff', 'right'); s.t.needsUpdate = true;
}
