// Draws a player's own paint (src/paint.js). Every pattern is worked out for each pixel from its place on the car, so it runs true
// over all the panels, stays sharp close up, and a new colour shows at once.
import * as THREE from 'three'; import { PARTS, inkOn, teamColour } from '../paint.js';
const N = PARTS.length, C = h => new THREE.Color(h);
export const paintUniforms = () => ({ uOwn: { value: 0 }, uDec: { value: null }, uPt: { value: Array(N).fill(0) }, uPc: { value: Array.from({ length: N * 3 }, () => C('#000')) }, uInk: { value: Array.from({ length: N }, () => C('#fff')) }, uEdge: { value: Array.from({ length: N }, () => C('#000')) } });
export function setPaint(U, team, o) {
  const any = !!o && PARTS.some(p => o.parts[p.id].p); U.uOwn.value = any ? 1 : 0; if (!any) return false;
  PARTS.forEach(({ id }, z) => { const q = o.parts[id], cs = q.c.map((c, i) => c || teamColour(team, i)); U.uPt.value[z] = q.p; cs.forEach((c, i) => U.uPc.value[z * 3 + i].set(c)); const ink = o.ink || inkOn(cs[0]); U.uInk.value[z].set(ink); U.uEdge.value[z].set(q.p === 1 && !o.ink ? cs[0] : inkOn(ink)); }); return true;
}
// marks every point of a mesh with its part + 1; 0 = never painted, 20 = the body, which the shader divides by position
export function markParts(P) {
  for (const k of ['paint', 'paint_far', 'dark', 'dark_far', 'carbon', 'carbon_far']) { const g = P[k]; if (!g) continue; const p = g.attributes.position, n = p.count, up = Int32Array.from({ length: n }, (_, i) => i), top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, seen = new Map(), ix = g.index.array;
    for (let i = 0; i < n; i++) { const q = `${Math.round(p.getX(i) * 1500)} ${Math.round(p.getY(i) * 1500)} ${Math.round(p.getZ(i) * 1500)}`, was = seen.get(q); if (was === undefined) seen.set(q, i); else up[top(i)] = top(was); }
    for (let i = 0; i < ix.length; i += 3) { up[top(ix[i])] = top(ix[i + 1]); up[top(ix[i + 1])] = top(ix[i + 2]); }
    const B = {}; for (let i = 0; i < n; i++) { const b = B[top(i)] ??= [9, 9, 9, -9, -9, -9]; [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, j) => { b[j] = Math.min(b[j], v); b[j + 3] = Math.max(b[j + 3], v); }); }
    const kind = k.split('_')[0], id = {}, at = {}; PARTS.forEach((q, i) => { id[q.id] = i + 1; }); for (const r in B) { const [x0, y0, z0, x1, y1, z1] = B[r]; at[r] = kind === 'paint' ? (x1 - x0 > 3 ? 20 : x0 > 2.1 ? id.fwing : x1 < -1.9 ? id.rwing : x0 > .3 ? id.mirrors : id.cover) : kind === 'dark' ? (y1 > .795 && y0 > .55 && x1 - x0 > .15 && x1 < .95 && (z1 - z0 > .7 || x0 > .45 || (Math.max(Math.abs(z0), Math.abs(z1)) > .35 && x1 < -.1)) ? id.halo : 0) : armLike(x0, y0, z0, x1, y1, z1) ? id.arms : y1 < .36 && x0 > -2.45 && x1 < 1.6 ? id.floor : 0; }
    g.setAttribute('zn', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => at[top(i)]), 1)); }
}
const armLike = (x0, y0, z0, x1, y1, z1) => { const zi = Math.min(Math.abs(z0), Math.abs(z1)), zo = Math.max(Math.abs(z0), Math.abs(z1)), xm = (x0 + x1) / 2; return z0 * z1 > 0 && zo - zi > .25 && zo < .72 && y0 > .15 && (xm > 1.2 || xm < -1.1); };
export const PAINT_VERT = 'attribute float zn;varying float vZn;';
export const PAINT_GLSL = `
varying float vZn;uniform float uOwn;uniform sampler2D uDec;uniform int uPt[${N}];uniform vec3 uPc[${N * 3}],uInk[${N}],uEdge[${N}];
float pH(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float pN(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(pH(i),pH(i+vec2(1.,0.)),f.x),mix(pH(i+vec2(0.,1.)),pH(i+1.),f.x),f.y);}
float pF(vec2 p){return pN(p)*.6+pN(p*2.1+7.)*.28+pN(p*4.3+3.)*.12;}
float weave(vec3 o,vec3 n){ // coarser than the bare carbon of the floor, so that it shows from the grandstand
  n=abs(n);vec2 p=n.y>.6?o.xz:n.z>.6?o.xy:o.zy;vec2 g=p*95.;float fw=length(fwidth(g));vec2 c=floor(g);float tw=mod(c.x+c.y,4.)<2.?0.:1.;vec2 f=fract(g);float th=tw>.5?sin(f.x*3.14):sin(f.y*3.14);return mix(.32+.68*tw*th+.25*(1.-tw)*th,.62,smoothstep(.5,1.4,fw));}
// which part this point belongs to, -1 for none
int partOf(vec3 o){if(vZn<.5)return -1;if(vZn<15.)return int(vZn-.5);if(o.x>1.02-.12*(o.y-.3))return 0;return o.y>.603-max(0.,-.9-o.x)*.17?3:2;}
#define IN(d) smoothstep(-e,e,d)
// the share of the second and the third colour. p: metres along and across, unfolded at the shoulder of the car; a: 0 to 1 along the part; m: distance from the centre line; e: size of a pixel
vec2 pattern(int k,vec2 p,float a,float m,float e,float x){
  if(k==2)return vec2(smoothstep(.06,.94,a),0.);if(k==3)return vec2(smoothstep(1.9,-1.9,x),0.);if(k==4)return vec2(smoothstep(.05,.5,a),smoothstep(.5,.95,a));
  if(k==5){float d=(a-.5)*.9+p.y*.45;return vec2(IN(d),IN(.018-abs(d)));}
  if(k==6)return vec2(IN(.075-m),IN(.011-abs(m-.1)));
  if(k==7){float f=abs(fract((p.x+p.y*.8)*3.4)-.5)/4.35;return vec2(IN(f-.062),IN(.0065-abs(f-.047)));}
  if(k==8){float f=abs(fract((p.x+abs(fract(p.y*2.6+.1)-.5)*.62)*3.2)-.5)/3.6;return vec2(IN(f-.08),IN(.007-abs(f-.06)));}
  if(k==9){float f=abs(fract(p.y*13.)-.5)/13.;return vec2(IN(.0055-f),0.);}
  if(k==10){vec2 q=abs(fract(p*5.2)-.5)-.25;float d=q.x*q.y/max(abs(q.x)+abs(q.y),.02)/5.2*2.;return vec2(IN(d),0.);}
  if(k==11){vec2 q=p*vec2(9.,9.),r=vec2(1.,1.732),h=r*.5,A=mod(q,r)-h,B=mod(q-h,r)-h,g=dot(A,A)<dot(B,B)?A:B,id=q-g;g=abs(g);float d=(.5-max(dot(g,normalize(r)),g.x))/9.,t=pH(floor(id*3.+.5));float i=IN(d-.0045);return vec2(max(1.-i,step(.72,t)),i*step(.9,t));}
  if(k==12){vec2 q=mat2(.707,.707,-.707,.707)*p*24.;float r=length(fract(q)-.5);return vec2(IN((mix(.02,.74,smoothstep(.05,.95,a))-r)/24.),0.);}
  if(k==13){float n=pF(p*5.6+2.),q=pF(p*6.6+31.);return vec2(IN((n-.52)*.16),IN((q-.58)*.16));}
  if(k==14){float w=(p.x*1.35+(pN(p*vec2(3.,5.))-.5)*.34)*6.5,f=abs(fract(w)-.5),t=.13+.3*pN(vec2(floor(w)*3.7,p.y*6.5));return vec2(IN((t-.13-f*.62)*.13),0.);}
  if(k==15){float h=p.y+.055*sin(p.x*7.5)+.02*sin(p.x*17.+1.),f=abs(fract(h*3.3)-.5)/3.3;return vec2(IN(f-.085),IN(.008-abs(f-.066)));}
  if(k==16){vec2 q=p*3.1;q.x+=q.y*.42;vec2 i=floor(q),f=fract(q);float s=pH(i)<.5?f.x-f.y:f.x+f.y-1.;float up=IN(s/3.1),r0=pH(i+vec2(11.,3.)),r1=pH(i+vec2(5.,17.)),r=up>.5?r0:r1;return vec2(step(.45,r),step(.8,r));}
  if(k==17){vec2 q=p*6.4,i=floor(q);q.x+=mod(i.y,2.)*.5;i=floor(q);vec2 f=fract(q)-.5;float an=atan(f.x,f.y)+pH(i)*6.28,r=length(f),k5=.6283;an=abs(mod(an+k5,2.*k5)-k5);vec2 u=r*vec2(sin(an),cos(an));float R=.2+.2*pH(i+4.);vec2 A=vec2(0.,R),B2=.42*R*vec2(.5878,.809),ed=B2-A,nn=normalize(vec2(-ed.y,ed.x));if(nn.y<0.)nn=-nn;float d=-dot(u-A,nn);return vec2(IN(d/6.4),0.);}
  if(k==18){float w=p.y*2.9+.35,f=fract(p.x*4.6+pH(vec2(floor(w),2.))),z=f<.66?f/.66:(1.-f)/.34,d=(.036-abs(fract(w)-.5-(z-.5)*.42)/2.9)*.75;return vec2(IN(d-.007),IN(d)*(1.-IN(d-.007)));}
  if(k==19){vec2 r=vec2(0.);for(int l=0;l<2;l++){float s=l==0?15.:31.;vec2 q=p*s+float(l)*9.,i=floor(q),f=fract(q)-.5,o=(vec2(pH(i),pH(i+7.))-.5)*.5;float R=.05+.2*pH(i+3.)*step(.35,pH(i+13.));float v=IN((R-length(f-o))/s);if(pH(i+21.)<.68)r.x=max(r.x,v);else r.y=max(r.y,v);}return r;}
  if(k==20){float t=1.15-a*1.25,n=pN(vec2(p.x*2.2,p.y*7.))*.5+pN(vec2(p.x*4.5+4.,p.y*15.))*.22,y=abs(fract(p.y*3.6+.15*sin(p.x*6.))-.5)*2.;float d=t-.2-y*.52-n*.62;return vec2(IN(d*.16),IN((d-.24)*.16));}
  return vec2(0.);}
vec3 ownPaint(int z,vec3 o,vec3 n){
  float x=o.x,az=abs(o.z),s=o.y-az,a,sc=1.,m=az;vec2 p=vec2(x,s);float e=max(length(fwidth(o))*.62,.0004);bool plate=(z==1||z==4)&&abs(n.z)>.6;
  if(z==0)a=(2.72-x)/1.7;else if(z==1){sc=1.5;if(plate){a=1.;m=abs(o.y-.21);}else{a=az/.93;p=vec2(az,x);}}else if(z==2){a=(1.02-x)/2.9;m=abs(o.y-.36+max(0.,-.4-x)*.08);}else if(z==3)a=(1.-x)/2.8;
  else if(z==4){sc=1.5;if(plate){a=(1.01-o.y)/.65;m=abs(o.y-.7);}else{a=az/.49;p=vec2(az,x+o.y);}}else if(z==5){sc=2.6;a=(.59-x)/.19;m=abs(o.y-.755)*1.6;}else if(z==6){sc=2.2;a=(.64-x)/1.05;m=az;}else if(z==7){a=(1.02-x)/3.4;m=abs(az-.5);}else{sc=2.6;a=(az-.15)/.55;p=vec2(az,x);m=1.;}
  int k=uPt[z];a=clamp(a,0.,1.);vec3 A=uPc[z*3];if(k==21)return A*(.04+1.05*weave(o,n));vec2 w=clamp(pattern(k,p*sc,a,m,e*sc,x),0.,1.);return mix(mix(A,uPc[z*3+1],w.x),uPc[z*3+2],w.y);}
`;
