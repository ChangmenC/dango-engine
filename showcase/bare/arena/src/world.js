import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const {Vector3:V3,Matrix4:M4,Color}=THREE;
export const rng=s=>()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const sst=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
const hash=(a,b)=>{const s=Math.sin(a*127.1+b*311.7)*43758.5453;return s-Math.floor(s)};

/* ---------- procedural textures ---------- */
const N=(()=>{ const S=512,A=new Float32Array(S*S); let amp=1,sum=0; const r=rng(7);
  for(let per=8;per<=256;per*=2){ const g=Float32Array.from({length:per*per},r);
    for(let y=0;y<S;y++)for(let x=0;x<S;x++){ const u=x*per/S,v=y*per/S,i=u|0,j=v|0; let a=u-i,b=v-j;a=a*a*(3-2*a);b=b*b*(3-2*b);
      const i1=(i+1)%per,j1=((j+1)%per)*per,j0=j*per; A[y*S+x]+=amp*((g[j0+i]*(1-a)+g[j0+i1]*a)*(1-b)+(g[j1+i]*(1-a)+g[j1+i1]*a)*b); }
    sum+=amp; amp*=.55; }
  let lo=9,hi=-9; for(const v of A){lo=Math.min(lo,v);hi=Math.max(hi,v)} for(let i=0;i<A.length;i++)A[i]=(A[i]-lo)/(hi-lo); return A; })();
const n=(x,y,s=1,o=0,sy=s)=>N[(((y*sy+o*131)&511)<<9)|((x*s+o*197)&511)];
let aniso=8;
export const setAniso=v=>aniso=v;
function dtex(data,size,srgb){ const t=new THREE.DataTexture(data,size,size); t.wrapS=t.wrapT=THREE.RepeatWrapping; t.magFilter=THREE.LinearFilter; t.minFilter=THREE.LinearMipmapLinearFilter; t.generateMipmaps=true; t.anisotropy=aniso; if(srgb)t.colorSpace=THREE.SRGBColorSpace; t.needsUpdate=true; return t; }
function makeTex(S,k,fn){ const c=new Uint8Array(S*S*4),nn=new Uint8Array(S*S*4),ro=new Uint8Array(S*S*4),H=new Float32Array(S*S),o=[0,0,0,0,0];
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){ fn(x,y,o); const i=y*S+x,p=i*4; for(let q=0;q<3;q++){c[p+q]=Math.max(0,Math.min(255,o[q]));} c[p+3]=255; H[i]=o[3]; ro[p]=255;ro[p+1]=Math.max(0,Math.min(255,o[4]*255));ro[p+2]=0;ro[p+3]=255; }
  for(let y=0;y<S;y++)for(let x=0;x<S;x++){ const i=y*S+x,p=i*4,dx=(H[y*S+(x+1)%S]-H[y*S+(x+S-1)%S])*k,dy=(H[((y+1)%S)*S+x]-H[((y+S-1)%S)*S+x])*k,l=1/Math.hypot(dx,dy,1); nn[p]=(-dx*l*.5+.5)*255;nn[p+1]=(-dy*l*.5+.5)*255;nn[p+2]=(l*.5+.5)*255;nn[p+3]=255; }
  return {map:dtex(c,S,true),normalMap:dtex(nn,S),roughnessMap:dtex(ro,S)}; }
let MT;
function mats(){ if(MT) return MT;
  const col=(o,r,g,b,k)=>{o[0]=r*k;o[1]=g*k;o[2]=b*k};
  const rows=[[0,1.35,2.5,4],[0,.7,2.1,3.1,4],[0,1.6,2.8,4],[0,.95,1.9,3.2,4]];
  const flag=makeTex(1024,5,(x,y,o)=>{ const w=(n(x,y,.5,3)-.5)*.05,u=(x/256+w+4)%4,v=(y/256+(n(x,y,.5,5)-.5)*.05+4)%4,r=v|0,R=rows[r]; let c=0;while(c<R.length-2&&u>=R[c+1])c++;
    const d=Math.min(u-R[c],R[c+1]-u,v-r,r+1-v),e=sst(.008,.045,d),id=hash(r+1,c+3),f=n(x,y,1,id*9|0),f2=n(x,y,2,2),pit=sst(.6,.95,n(x,y,1,8))*n(x,y,4,2);
    const moss=(1-sst(.0,.07,d))*sst(.4,.65,n(x,y,.5,11)); const k=(.72+.34*id)*(.7+.5*f)*(.45+.55*e)*(1-.25*pit);
    col(o,146+14*hash(c,r),138,128,k); o[0]-=moss*45;o[1]-=moss*8;o[2]-=moss*50; o[3]=e*1.1+f*.45+f2*.22-pit*.25+(hash(c,r+9)-.5)*(u-R[c])*.5; o[4]=.62+.3*f2; });
  const brick=makeTex(512,4,(x,y,o)=>{ const r=y*12/512|0,u=(x*4/512+(r&1)*.5+(n(x,y,1,3)-.5)*.03+4)%4,v=y*12/512-r,c=u|0,fu=u-c,d=Math.min(Math.min(fu,1-fu)*.4,Math.min(v,1-v)*.133),e=sst(.003,.012,d),id=hash(c+2,r+5),f=n(x,y,2,id*9|0);
    const k=(.68+.4*id)*(.7+.5*f); if(e<.5) col(o,126,122,116,.75+.3*f); else col(o,112,119,124,k); o[3]=e*1.0+f*.35; o[4]=.9-.15*f; });
  const plaster=makeTex(512,2.4,(x,y,o)=>{ const f=n(x,y,1,1),g=n(x,y,3,4),st=n(x,y,4,6,.0+1),b=sst(.62,.8,f),k=.84+.16*g-.16*st*sst(.35,.8,n(x,y,1,9)); col(o,226-b*38,216-b*42,198-b*48,k); o[3]=f*.7+g*.3-b*.5; o[4]=.92; });
  const wood=makeTex(512,3,(x,y,o)=>{ const r=y*4/512|0,v=y*4/512-r,id=hash(r,3),g=n(x,y,1,(id*20|0),8),g2=n(x,y,2,r+7,16),e=sst(.0,.05,Math.min(v,1-v)),k=(.62+.35*id)*(.55+.7*g)*(.35+.65*e)*(.8+.3*g2); col(o,168,116,72,k); o[3]=e*1.2+g*.6+g2*.3; o[4]=.72+.2*g2; });
  const stone=makeTex(512,2.6,(x,y,o)=>{ const f=n(x,y,1,2),g=n(x,y,4,3),k=.6+.35*f+.2*g; col(o,150,146,138,k); if(f<.4)o[1]+=8*(1-f/.4); o[3]=f+g*.5; o[4]=.85; });
  const tile=makeTex(256,7,(x,y,o)=>{ const u=(x*4/256)%1,v=(y*3/256)%1,a=Math.abs(u-.5)*2,h=a<.6?Math.sqrt(1-(a/.6)**2):-.25+(a-.6)*.3,f=n(x,y,2,3),k=(.55+.35*h)*(.7+.5*f)*(.6+.4*sst(0,.12,v)); col(o,82,88,98,k); o[3]=h*1.5+(1-v)*.6+f*.2; o[4]=.6+.2*f; });
  const dirt=makeTex(512,3,(x,y,o)=>{ const f=n(x,y,1,5),g=n(x,y,4,6),k=.45+.5*g; col(o,74+34*f,82,48,k); o[3]=f+g; o[4]=.95; });
  const can=(w,h,fn)=>{const c=document.createElement('canvas');c.width=w;c.height=h;fn(c.getContext('2d'));const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=aniso;return t;};
  const R=rng(5);
  const leafT=can(256,256,g=>{ for(let i=0;i<34;i++){ const a=R()*6.28,d=Math.sqrt(R())*98; g.save();g.translate(128+Math.cos(a)*d,128+Math.sin(a)*d);g.rotate(R()*6.28);const s=15+R()*13,l=62+R()*38;g.fillStyle=`hsl(0,0%,${l}%)`;g.beginPath();
    for(let k=0;k<10;k++){const q=k/10*6.283-Math.PI/2,rr=(k&1)?s*.36:s*(k===4||k===6?.75:1);g.lineTo(Math.cos(q)*rr,Math.sin(q)*rr);}g.closePath();g.fill();g.restore(); } });
  const bamT=can(256,256,g=>{ for(let i=0;i<20;i++){ const a=.5+R()*2.1; g.save();g.translate(110+R()*36,50+R()*90);g.rotate(a);g.fillStyle=`hsl(0,0%,${55+R()*45}%)`;g.beginPath();const l=55+R()*50;g.moveTo(0,0);g.quadraticCurveTo(l*.35,-9,l,0);g.quadraticCurveTo(l*.35,9,0,0);g.fill();g.restore(); } });
  const lanT=can(512,256,g=>{ const q=g.createLinearGradient(0,0,0,256);q.addColorStop(0,'#6d1006');q.addColorStop(.5,'#ff6a2a');q.addColorStop(1,'#8a1608');g.fillStyle=q;g.fillRect(0,0,512,256);g.strokeStyle='#4a0803a0';g.lineWidth=3;for(let i=0;i<=16;i++){g.beginPath();g.moveTo(i*32,0);g.lineTo(i*32,256);g.stroke();} g.fillStyle='#ffd37a';g.font='bold 120px KaiTi,STKaiti,serif';g.textAlign='center';g.textBaseline='middle';g.fillText('守',128,130);g.fillText('守',384,130); });
  const std=(t,o={})=>new THREE.MeshStandardMaterial({...t,vertexColors:true,...o});
  const sway=m=>{m.onBeforeCompile=s=>{s.uniforms.uT=U.uT;s.vertexShader='uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nfloat sw=sin(uT*1.3+position.x*.8+position.z*.6)*.05+sin(uT*3.1+position.y*4.+position.x*3.)*.02; transformed.x+=sw; transformed.z+=sw*.6;')};return m;};
  MT={ flag:std(flag,{vertexColors:false}), flagOut:std(flag), brick:std(brick), plaster:std(plaster), wood:std(wood), stone:std(stone), tile:std(tile,{side:2}), dirt:std(dirt),
    paint:std({roughness:.55}), metal:std({roughness:.42,metalness:.85}),
    leaf:sway(std({map:leafT,alphaTest:.5,side:2,roughness:.75})), bam:sway(std({map:bamT,alphaTest:.5,side:2,roughness:.6})),
    lan:std({map:lanT,emissiveMap:lanT,emissive:0xffffff,emissiveIntensity:1.7,roughness:.7}) };
  // wet ground: puddles, rain rings and a real mirror picture of the yard
  MT.flag.onBeforeCompile=s=>{ Object.assign(s.uniforms,{uT:U.uT,uWet:U.uWet,uMir:U.uMir,uRes:U.uRes});
    s.fragmentShader=s.fragmentShader.replace('void main() {',`uniform float uT,uWet; uniform sampler2D uMir; uniform vec2 uRes;
float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
vec2 rings(vec2 p){ vec2 g=vec2(0.); for(int i=0;i<2;i++){ p+=float(i)*17.3; vec2 c=floor(p); float h=h2(c),t=fract(uT*1.4+h),id=floor(uT*1.4+h); vec2 q=fract(p)-.5-(vec2(h2(c+id),h2(c-id))-.5)*.5; float d=length(q),w=sin((d-t*.42)*70.)*smoothstep(.07,0.,abs(d-t*.42))*(1.-t); g+=q/max(d,.01)*w; } return g; }
void main() { float pud=0.; vec2 rg=vec2(0.);`)
    .replace('#include <map_fragment>',`#include <map_fragment>
 if(uWet>.0){ pud=smoothstep(.5,.62,texture2D(aoMap,vAoMapUv).g)*uWet; rg=rings(vAoMapUv*40.6*2.6); diffuseColor.rgb*=mix(.62,.4,pud); }`)
    .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(roughnessFactor,roughnessFactor*.5,uWet),.06,pud);')
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
 if(uWet>.0){ vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); normal=normalize(mix(normal,up,pud*.95)+(viewMatrix*vec4(rg.x,0.,rg.y,0.)).xyz*.16*(.3+pud)); }`)
    .replace('#include <opaque_fragment>',`if(uWet>.0){ vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz); float fr=pow(1.-clamp(dot(normalize(vViewPosition),up),0.,1.),3.); vec2 off=(normal-up).xy; vec2 uvm=vec2(gl_FragCoord.x/uRes.x,1.-gl_FragCoord.y/uRes.y)+off*.09;
 vec3 sharp=textureLod(uMir,uvm,pud>.5?.5:3.).rgb, soft=textureLod(uMir,uvm,3.5).rgb; outgoingLight=outgoingLight*(1.-.5*pud*fr)+mix(soft*.35,sharp*.95,pud)*(.1+.9*fr); }
#include <opaque_fragment>`); };
  return MT; }
export const U={uT:{value:0},uWet:{value:0},uMir:{value:null},uRes:{value:new THREE.Vector2(1,1)}};

/* ---------- sky ---------- */
export const sky=new THREE.Mesh(new THREE.SphereGeometry(300,32,20),new THREE.ShaderMaterial({side:1,depthWrite:false,fog:false,uniforms:{uT:U.uT,uS:{value:new V3()},uN:{value:0},uF:{value:0}},
 vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
 fragmentShader:`varying vec3 d;uniform vec3 uS;uniform float uT,uN,uF;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float ns(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*ns(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return s;}
void main(){ vec3 v=normalize(d); float y=v.y,mu=max(dot(v,uS),0.),az=dot(normalize(v.xz+1e-5),normalize(uS.xz))*.5+.5;
 vec3 hor=mix(vec3(.62,.3,.34),vec3(1.5,.62,.24),az*az),mid=mix(vec3(.27,.2,.4),vec3(.62,.32,.36),az),zen=vec3(.055,.075,.2);
 float e=max(y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.2,e)); c=mix(c,zen,smoothstep(.12,.75,e));
 c+=vec3(1.6,.75,.3)*pow(mu,14.)*.5+vec3(3.,1.7,.8)*pow(mu,260.)+vec3(14.,8.,4.)*smoothstep(.9992,.9996,mu);
 vec3 nc=mix(vec3(.022,.032,.055),vec3(.006,.01,.022),smoothstep(0.,.5,e))+vec3(.12,.16,.24)*pow(mu,24.);
 if(y>.01){ vec2 q=v.xz/(y+.12)*1.1; float f=fb(q*vec2(.8,1.5)+uT*.006),g=fb(q*2.2+7.+uT*.01); float cl=smoothstep(.47,.78,f+.18*g)*smoothstep(.01,.12,y);
  vec3 lit=mix(vec3(.42,.2,.28),vec3(2.1,.72,.3),pow(az,2.)*(1.-smoothstep(.1,.7,y))); lit=mix(lit,vec3(.2,.13,.24),smoothstep(.55,.95,f+.2*g)*.7);
  c=mix(c,lit,cl*.85); float nl=smoothstep(.3,.8,f); nc=mix(nc,vec3(.03,.038,.058)*(.5+g)+vec3(.16,.2,.28)*pow(mu,10.)*(1.-nl),nl*.9);
  float st=step(.9975,h(floor(v.xz/(y+.6)*170.))); c+=st*smoothstep(.45,.9,y)*(1.-cl)*.5; }
 c=mix(c,nc+vec3(.5,.6,.9)*uF*(.4+fb(v.xz*3.)),uN);
 vec2 r=normalize(v.xz+1e-5); float m1=.045+.13*fb(r*3.1+3.),m2=.015+.085*fb(r*6.+11.);
 vec3 far=mix(mix(vec3(.4,.24,.34),vec3(.95,.45,.28),az*az),vec3(.02,.028,.045)+uF*.1,uN),near=mix(vec3(.17,.11,.17),vec3(.009,.013,.02),uN);
 c=mix(far,c,smoothstep(m1-.002,m1+.002,y)); c=mix(mix(near,far,.35),c,smoothstep(m2-.0015,m2+.0015,y));
 if(y<0.) c=mix(c,mix(vec3(.2,.15,.14),vec3(.01,.013,.018),uN),smoothstep(0.,-.12,y));
 gl_FragColor=vec4(c,1.); }`}));
sky.frustumCulled=false; sky.renderOrder=-1;

/* ---------- building ---------- */
const box=(w,h,d,x=0,y=0,z=0)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z);
const cyl=(a,b,h,s=12,x=0,y=0,z=0)=>new THREE.CylinderGeometry(a,b,h,s).translate(x,y,z);
function wuv(g,s){ const p=g.attributes.position,m=g.attributes.normal,u=g.attributes.uv; for(let i=0;i<p.count;i++){ const ax=Math.abs(m.getX(i)),ay=Math.abs(m.getY(i)),az=Math.abs(m.getZ(i)),x=p.getX(i),y=p.getY(i),z=p.getZ(i); if(ay>ax&&ay>az)u.setXY(i,x/s,z/s);else if(ax>az)u.setXY(i,z/s,y/s);else u.setXY(i,x/s,y/s);} return g; }
export function hipRoof(w,d,h,lift){ const P=[],UV=[],I=[]; const A=16,B=8;
  for(let s=0;s<4;s++){ const W=s&1?d:w,D=s&1?w:d,a=s*Math.PI/2,ca=Math.cos(a),sa=Math.sin(a),b0=P.length/3;
    for(let j=0;j<=B;j++)for(let i=0;i<=A;i++){ const u=i/A*2-1,v=j/B,k=1-v*.97,x=u*W/2*k,z=D/2*k,y=h*(v*.45+v*v*.55)+lift*Math.abs(u)**3*(1-v)**2; P.push(x*ca+z*sa,y,-x*sa+z*ca); UV.push(x,v*Math.hypot(D/2,h)); }
    for(let j=0;j<B;j++)for(let i=0;i<A;i++){ const q=b0+j*(A+1)+i; I.push(q,q+1,q+A+2,q,q+A+2,q+A+1); } }
  const g=new THREE.BufferGeometry(); g.setAttribute('position',new THREE.Float32BufferAttribute(P,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2)); g.setIndex(I); g.computeVertexNormals(); return g; }

export const LEVELS=[
 { name:'黄昏', night:0, total:8, wave:4, speed:3.0, start:[0,16], gates:[0], sun:[-.62,.42,-.72], tree:[0xff7a30,0xd8401c,0xf0a030],
   walls:[[0,-10,8,0],[-10,-3,7,1],[11,-3,8,0],[-6,6,7,0],[8.5,7,5,1]],
   crates:[[5,1.5,.2],[-14,11,-.15],[14.5,-12,.1],[3.6,9.6,.5]], planters:[[-13.5,-12.5,0],[-1,0,1],[14.5,13.5,0]], barrels:[[-6.4,-7.4],[16.5,3.5]], wells:[[-15.3,2.5]], slan:[[-4,-15.5],[4,-15.5],[-4.2,13.2]], lanterns:[[-6.5,-19.3,3],[6.5,-19.3,3],[-19.3,3,3],[19.3,1,3]] },
 { name:'雨夜', night:1, total:12, wave:4, speed:3.3, start:[0,16.5], gates:[-11,11], sun:[.5,.72,-.5], tree:[0x4c7a44,0x6b8c46,0x35603c],
   walls:[[-11,-13,6,0],[11,-13,6,0],[-7.5,5,7,1],[7.5,5,7,1],[0,9.5,6,0],[-14.5,-3,5,0],[14.5,-3,5,0]],
   crates:[[-3.5,-11.5,.3],[4.2,-9.8,-.2],[-13.5,7.5,.1],[13.2,9,.4]], planters:[[-16,15.5,2],[16,15.5,2],[0,-16.6,2],[-17,-8,2]], barrels:[[-10.2,1],[9.8,-7]], wells:[[16,4]], slan:[[-3.8,3.6],[3.8,3.6]], pav:[0,-3], lanterns:[[-6,-19.3,3],[6,-19.3,3],[-19.3,2,3],[19.3,2,3]] } ];

export function buildLevel(L,hi){
  const M=mats(), bag=new Map(), cols=[], lights=[], R=rng(L.night?21:11), group=new THREE.Group(), T=new M4(), c0=new Color();
  const at=(x,y,z,yaw=0,s=1)=>new M4().makeRotationY(yaw).scale(new V3(s,s,s)).setPosition(x,y,z);
  const add=(m,g,mx,col=0xffffff,ao=.55)=>{ g=g.index?g.toNonIndexed():g; if(mx)g.applyMatrix4(mx); const p=g.attributes.position,c=new Float32Array(p.count*3); c0.set(col); for(let i=0;i<p.count;i++){ const k=1-ao*Math.exp(-Math.max(p.getY(i),0)*2.6); c[i*3]=c0.r*k;c[i*3+1]=c0.g*k;c[i*3+2]=c0.b*k; } g.setAttribute('color',new THREE.BufferAttribute(c,3)); for(const k in g.attributes) if(!['position','normal','uv','color'].includes(k)) g.deleteAttribute(k); if(!bag.has(m))bag.set(m,[]); bag.get(m).push(g); };
  const bcol=(x,z,hx,hz,h,yaw=0,tag)=>cols.push({x,z,hx,hz,h,c:Math.cos(yaw),s:Math.sin(yaw),tag}), ccol=(x,z,r,h,tag)=>cols.push({x,z,r,h,tag});
  const segs=(w,h,d,st)=>new THREE.BoxGeometry(w,h,d,Math.max(1,w/st|0),Math.max(1,h/.4|0),1);

  function cap(len,th,h,mx){ const o=th/2+.26,rise=.34,sl=Math.hypot(o,rise),ang=Math.atan2(rise,o); // tiled roof on a wall that runs along x
    for(const s of [1,-1]){ const base=new THREE.PlaneGeometry(len,sl).rotateX(-Math.PI/2).rotateX(s*ang).translate(0,h+rise/2+.02,s*o/2); const g=base; wuv(g,1); add('tile',g,mx,0x8f97a6,0);
      const k=Math.round(len/.27); for(let i=0;i<k;i++){ const x=-len/2+(i+.5)*len/k; add('tile',new THREE.CylinderGeometry(.075,.08,sl+.06,6,1).rotateX(Math.PI/2+s*ang).translate(x,h+rise/2+.05,s*(o/2+.02)),mx,0x7f8796,0);} }
    add('tile',cyl(.12,.12,len+.1,8).rotateZ(Math.PI/2).translate(0,h+rise+.08,0),mx,0x757d8c,0); add('paint',box(len,.07,th+.34,0,h-.0,0),mx,0x3a2219,0); }
  function wall(x,z,len,v,h=2.6,th=.6,m='brick',tag='wall'){ const yaw=v?Math.PI/2:0,mx=at(x,0,z,yaw); add(m,wuv(segs(len,h,th,2).translate(0,h/2,0),m==='brick'?1.6:4),mx,0xffffff,.45); add('stone',wuv(box(len+.12,.42,th+.14,0,.21,0),2),mx,0xb8b2a8,.5); cap(len+.1,th,h,mx); bcol(x,z,len/2+.06,th/2+.07,h+.35,yaw,tag); }
  // perimeter
  const H=3.7,E=20.3; wall(-E,0,2*E+.6,1,H,.6,'plaster','rim'); wall(E,0,2*E+.6,1,H,.6,'plaster','rim'); wall(0,E,2*E,0,H,.6,'plaster','rim');
  { const xs=[-E,...L.gates.flatMap(g=>[g-2.9,g+2.9]),E]; for(let i=0;i<xs.length;i+=2) wall((xs[i]+xs[i+1])/2,-E,xs[i+1]-xs[i],0,H,.6,'plaster','rim');
    for(const gx of L.gates){ // moon gate
      const s=new THREE.Shape(); s.moveTo(-2.95,0); s.lineTo(-1.25,0); const r=2.05,cy=1.63,a0=Math.asin(cy/r); s.absarc(0,cy,r,Math.PI+a0,-a0,true); s.lineTo(2.95,0); s.lineTo(2.95,4.6); s.lineTo(-2.95,4.6); s.closePath();
      const mx=at(gx,0,-E); add('plaster',wuv(new THREE.ExtrudeGeometry(s,{depth:.9,bevelEnabled:false,curveSegments:40}).translate(0,0,-.45),4),mx,0xffffff,.4);
      const ring=new THREE.TorusGeometry(r+.04,.13,8,48,Math.PI+2*a0).rotateZ(-a0); for(const q of [.45,-.45]) add('stone',ring.clone().translate(0,cy,q),mx,0x9a948c,.3);
      cap(6.3,1,4.6,mx); add('paint',box(2,.62,.1,0,4.12,.5),mx,0x241410,0); add('metal',box(2.1,.05,.12,0,4.45,.5),mx,0xc89a48,0); add('metal',box(2.1,.05,.12,0,3.8,.5),mx,0xc89a48,0);
      for(let i=-1;i<=1;i++) add('metal',new THREE.OctahedronGeometry(.16).scale(1,1,.3).translate(i*.6,4.12,.56),mx,0xe0b050,0);
      for(const q of [-1,1]) bcol(gx+q*2.1,-E,.85,.47,4.7,0,'rim'); } }
  // inner walls with stone medallion
  for(const w of L.walls){ wall(...w); if(!w[3]&&w[2]>=6){ const mx=at(w[0],0,w[1]); for(const q of [.32,-.32]){ add('stone',new THREE.TorusGeometry(.62,.07,8,32).translate(0,1.5,q),mx,0xb0a898,0); add('stone',cyl(.6,.6,.05,32).rotateX(Math.PI/2).translate(0,1.5,q),mx,0x8d877d,0); for(let i=0;i<6;i++){const a=i/6*6.283; add('stone',new THREE.SphereGeometry(.17,10,8).scale(1,1,.35).translate(Math.cos(a)*.3,1.5+Math.sin(a)*.3,q*1.12),mx,0xc4bcae,0);} add('stone',new THREE.SphereGeometry(.12,10,8).scale(1,1,.5).translate(0,1.5,q*1.14),mx,0xd6cdbb,0);} } }
  function crate(mx,s,col){ add('wood',wuv(box(s*.95,s*.95,s*.95,0,s/2,0),1),mx,col,.35); const b=s*.1; for(const a of [0,1]) for(const p of [-1,1]) for(const q of [-1,1]){ add('wood',wuv((a?box(s,b,b,0,s/2+p*(s-b)/2,q*(s-b)/2):box(b,b,s,p*(s-b)/2,s/2+q*(s-b)/2,0)),1),mx,0xc8a888,.35);} for(const p of [-1,1])for(const q of [-1,1]){ add('wood',wuv(box(b,s,b,p*(s-b)/2,s/2,q*(s-b)/2),1),mx,0xc8a888,.35); for(const y of [.05,.95]) add('metal',box(b*1.25,b*1.25,b*1.25,p*(s-b)/2,s*y,q*(s-b)/2),mx,0x4a4644,0); }
    for(const f of [0,1,2,3]) add('wood',wuv(box(b*.9,s*1.2,.03),1).rotateZ(.78).translate(0,s/2,s*.485).rotateY(f*Math.PI/2),mx,0xb89878,.3); }
  for(const [x,z,y] of L.crates){ const s=1.45; crate(at(x,0,z,y),s,0xffffff); const c=Math.cos(y),q=Math.sin(y),ox=1.47; crate(at(x+c*ox,0,z-q*ox,y),1.42,0xe0c8b0); crate(at(x+c*.6,s,z-q*.6,y+.35),1.05,0xf0dcc0); bcol(x+c*ox/2,z-q*ox/2,ox/2+.73,.73,1.5,y,'crate'); bcol(x+c*.6,z-q*.6,.53,.53,2.5,y+.35,'crate'); }
  for(const [x,z] of L.barrels){ for(const [dx,dz] of [[0,0],[.95,.25],[.35,.9]]){ const pr=[[.0,0],[.33,0],[.4,.3],[.43,.55],[.4,.8],[.33,1.1],[.31,1.1],[.3,1.04],[0,1.04]].map(a=>new THREE.Vector2(...a)); add('wood',new THREE.LatheGeometry(pr,18).rotateX(0),at(x+dx,0,z+dz,R()*6),0xd0a888,.4); for(const [y,r] of [[.22,.395],[.88,.4],[.04,.35]]) add('metal',new THREE.CylinderGeometry(r,r,.055,18,1,true).translate(0,y,0),at(x+dx,0,z+dz),0x55504c,0); ccol(x+dx,z+dz,.44,1.1,'barrel'); } }
  for(const [x,z] of L.wells){ const mx=at(x,0,z,.4); add('stone',wuv(new THREE.LatheGeometry([[1.05,0],[1.05,.18],[.9,.22],[.86,.85],[.98,.9],[.98,1.02],[.7,1.02],[.68,.3],[0,.3]].map(a=>new THREE.Vector2(...a)),8),2),mx,0xd0c8bc,.4); for(const q of [-1,1]) add('wood',cyl(.08,.09,2.5,8,q*.9,1.25,0),mx,0x9a7050); add('wood',cyl(.06,.06,2.1,8).rotateZ(1.5708).translate(0,1.85,0),mx,0xa87850); add('wood',cyl(.16,.16,.7,10).rotateZ(1.5708).translate(0,1.85,0),mx,0xc8b088); add('tile',hipRoof(2.7,2,.7,.18).translate(0,2.4,0),mx,0xa0a8b8,0); add('wood',cyl(.2,.16,.34,10,0,1.28,0),mx,0xb08058); add('wood',cyl(.012,.012,.5,4,0,1.65,0),mx,0xd8c8a0); ccol(x,z,1.05,1.05,'well'); }
  function stoneLantern(x,z){ const mx=at(x,0,z,.0),s=0xc8c2b6; for(const [a,b,h,y,n6] of [[.36,.42,.2,.1,6],[.13,.17,.8,.6,8],[.36,.2,.16,1.08,6],[.6,.62,.05,1.6,6]]) add('stone',cyl(a,b,h,n6,0,y,0),mx,s,.4); add('stone',new THREE.CylinderGeometry(.06,.6,.28,6).translate(0,1.76,0),mx,s,0); add('stone',new THREE.SphereGeometry(.1,10,8).translate(0,1.96,0),mx,s,0); for(let i=0;i<6;i++){const a=i/6*6.283; add('stone',cyl(.035,.035,.42,5,Math.cos(a)*.27,1.37,Math.sin(a)*.27),mx,s,0);} add('lan',cyl(.17,.17,.36,10,0,1.36,0),mx,0xffc070,0); ccol(x,z,.42,1.8,'slan'); lights.push([x,1.5,z,3.5,.0]); }
  L.slan.forEach(a=>stoneLantern(...a));
  function lantern(x,y,z,s=1,I=16){ const mx=at(x,y,z,R()*.6-.3,s); const p=[]; for(let i=0;i<=12;i++){const a=i/12*Math.PI; p.push(new THREE.Vector2(.13+.2*Math.sin(a)**.75,-.26*Math.cos(a)));} add('lan',new THREE.LatheGeometry(p,24),mx,0xffffff,0); for(const q of [-1,1]) add('metal',cyl(.15,.15,.06,14,0,q*.28,0),mx,0xd09a40,0); add('paint',cyl(.008,.008,.35,4,0,.45,0),mx,0x201008,0); add('paint',cyl(.05,.015,.34,8,0,-.5,0),mx,0xc02a18,0); if(I)lights.push([x,y,z,I,1]); }
  for(const [x,z,y] of L.lanterns){ const ix=Math.abs(x)>19?-Math.sign(x):0,iz=ix?0:1; add('wood',box(.1,.1,1.15).rotateY(ix?Math.PI/2:0),at(x+ix*.2,y+.62,z+iz*.2),0x6a4030,0); lantern(x+ix*.62,y,z+iz*.62,1.25); }
  // trees
  const leafCard=(m,p,s,col,cen)=>{ const g=new THREE.PlaneGeometry(s,s).rotateZ(R()*6.28).rotateX((R()-.5)*2.4).rotateY(R()*6.28); const q=g.attributes.position,nn=g.attributes.normal,v=new V3(); g.translate(p.x,p.y,p.z); for(let i=0;i<4;i++){ v.set(q.getX(i)-cen.x,(q.getY(i)-cen.y)*1.3+.5,q.getZ(i)-cen.z).normalize(); nn.setXYZ(i,v.x,v.y,v.z);} add(m,g,null,col,0); };
  function tree(x,z,y0,S,cards){ const tips=[]; const go=(p,d,len,r,dep)=>{ const e=p.clone().addScaledVector(d,len),g=new THREE.CylinderGeometry(r*.68,r,len*1.04,dep?5:8,1); g.applyMatrix4(new M4().compose(p.clone().add(e).multiplyScalar(.5),new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),d),new V3(1,1,1))); add('wood',g,null,0x6b5548,0); if(dep>=2)tips.push(e); if(dep<4){ const k=dep<1?3:2+(R()<.5?1:0); for(let i=0;i<k;i++){ const a=i/k*6.283+R()*1.4,t=.45+R()*.4; const nd=d.clone().multiplyScalar(Math.cos(t)).add(new V3(Math.cos(a)*Math.sin(t),.12,Math.sin(a)*Math.sin(t))).normalize(); go(e,nd,len*(.66+R()*.16),r*.66,dep+1);} } };
    go(new V3(x,y0,z),new V3(.1*(R()-.5),1,.1*(R()-.5)).normalize(),1.35*S,.15*S,0); const cen=new V3(x,y0+2.9*S,z); for(let i=0;i<cards;i++){ const t=tips[R()*tips.length|0],p=t.clone().add(new V3(R()-.5,R()-.5,R()-.5).multiplyScalar(1.0*S)); c0.set(L.tree[R()*3|0]).multiplyScalar(.55+.55*R()); leafCard('leaf',p,(.6+R()*.45)*S,c0.clone(),cen); } }
  function bamboo(x,z,y0,k,rad,Hh){ for(let i=0;i<k;i++){ const a=R()*6.283,d=Math.sqrt(R())*rad,bx=x+Math.cos(a)*d,bz=z+Math.sin(a)*d,h=Hh*(.7+R()*.5),lx=(R()-.5)*.5,lz=(R()-.5)*.5; for(let j=0;j<6;j++){ const y=y0+j*h/6,g=cyl(.032,.034,h/6-.02,6,0,h/12,0); add('paint',g,at(bx+lx*(j/6)**2*1.5,y,bz+lz*(j/6)**2*1.5),0x5d7a3a,0); add('paint',cyl(.042,.042,.025,6,0,h/6,0),at(bx+lx*(j/6)**2*1.5,y,bz+lz*(j/6)**2*1.5),0x93a366,0); if(j>1)for(let q=0;q<4;q++){ c0.set(L.tree[R()*3|0]).multiplyScalar(.6+R()*.6); leafCard('bam',new V3(bx+lx*(j/6)**2+(R()-.5)*.7,y+R()*h/6,bz+lz*(j/6)**2+(R()-.5)*.7),.8+R()*.4,c0.clone(),new V3(x,y0+h*.4,z)); } } } }
  for(const [x,z,k] of L.planters){ const r=k===1?1.7:1.25,sg=k===1?8:4,o=sg===4?Math.PI/4:Math.PI/8,q=sg===4?1.414:1; const pr=[[r*q,0],[r*q,.12],[r*q*.93,.16],[r*q*.93,.5],[r*q,.55],[r*q,.68],[r*q*.82,.68],[r*q*.82,.58],[0,.62]].map(a=>new THREE.Vector2(...a)); const g=new THREE.LatheGeometry(pr,sg).toNonIndexed(); g.computeVertexNormals(); add('stone',wuv(g,2),at(x,0,z,o),0xd8d0c4,.45); add('dirt',new THREE.CircleGeometry(r*q*.83,sg).rotateX(-Math.PI/2).translate(0,.6,0),at(x,0,z,o),0xffffff,.0);
    if(k===2) bamboo(x,z,.55,13,r*.7,4.4); else { tree(x,z,.55,k===1?1.15:1.0,k===1?420:260); for(let i=0;i<16;i++){const a=R()*6.283,d=R()*r*.75; c0.set(0x6d8a3c).multiplyScalar(.5+R()*.6); leafCard('bam',new V3(x+Math.cos(a)*d,.78,z+Math.sin(a)*d),.55,c0.clone(),new V3(x,.2,z));} }
    if(sg===4) bcol(x,z,r+.02,r+.02,.7,0,'planter'); else ccol(x,z,r,.7,'planter'); if(k!==2) ccol(x,z,.2,2,'trunk'); }
  if(L.pav){ const [x,z]=L.pav,w=2.7,mx=at(x,0,z); add('stone',wuv(box(7,.05,7,0,.025,0),2),mx,0xa8a298,.0); for(const p of [-1,1])for(const q of [-1,1]){ add('paint',cyl(.19,.2,3.5,16,p*w,1.75,q*w),mx,0x8c2016,.4); add('stone',cyl(.3,.36,.26,16,p*w,.13,q*w),mx,0xb8b0a4,.3); ccol(x+p*w,z+q*w,.36,3.4,'column'); lantern(x+p*(w+.72),2.75,z+q*(w+.72),.95,p*q>0?14:0); }
    for(const s of [0,1])for(const p of [-1,1]){ const f=g=>s?g.rotateY(Math.PI/2):g; add('paint',f(box(2*w+.5,.26,.16,0,3.35,p*w)),mx,0x7a1c14,0); add('paint',f(box(2*w,.12,.1,0,2.95,p*w)),mx,0x1f5a50,0); for(let i=-4;i<=4;i++) add('paint',f(box(.07,.24,.07,i*.58,3.12,p*w)),mx,0xb08038,0); for(let i=-7;i<=7;i++) add('paint',f(cyl(.05,.05,1.1,6).rotateX(Math.PI/2+.22).translate(i*.44,3.55,p*(w+.45))),mx,0x5a2a1c,0); }
    add('tile',hipRoof(8.4,8.4,2.3,.75).translate(0,3.55,0),mx,0xa6aebc,0); add('wood',hipRoof(8.2,8.2,2.2,.75).translate(0,3.47,0),mx,0x6a4030,0); add('metal',new THREE.LatheGeometry([[0,0],[.26,0],[.16,.15],[.3,.4],[.12,.65],[.06,.9],[0,1.1]].map(a=>new THREE.Vector2(...a)),14).translate(0,5.75,0),mx,0xc89a48,0);
    for(let i=0;i<4;i++){ const pts=[]; for(let j=0;j<=10;j++){ const v=j/10,k=(1-v*.97)*4.2; pts.push(new V3(k,3.62+2.3*(v*.45+v*v*.55)+.75*(1-v)**2,k)); } add('tile',new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts),12,.1,6).rotateY(i*Math.PI/2),mx,0x7c8494,0); }
    add('stone',cyl(.62,.55,.12,20,0,.98,0),mx,0xd0c8bc,.2); add('stone',cyl(.2,.32,.92,12,0,.46,0),mx,0xc0b8ac,.4); ccol(x,z,.64,1.05,'table'); }
  // outside: path, trees, pagoda
  for(const gx of L.gates){ add('flagOut',wuv(box(4.4,.04,24,gx,-.02,-32),4),null,0xb0a8a0,0); }
  add('dirt',wuv(new THREE.PlaneGeometry(260,260).rotateX(-Math.PI/2).translate(0,-.06,0),5),null,0xb09a90,0);
  for(const [x,z] of [[-17,-26],[-7.5,-27],[7,-28],[19,-25],[-26,-8],[27,-12],[-27,10],[26,8],[15,-36],[-25,-34]]) if(!L.gates.some(g=>Math.abs(g-x)<3)) L.night&&R()<.4?bamboo(x,z,0,22,2.2,7):tree(x+R()*2,z,0,1.9+R()*.7,230);
  { const mx=at(L.night?0:-24,0,-62,.3); let y=0; for(let i=0;i<5;i++){ const w=9-i*1.35; add('paint',box(w*.66,3.2,w*.66,0,y+1.6,0),mx,0x5a2a22,0); for(let a=0;a<4;a++)for(let q=-1;q<=1;q++) add('lan',box(.55,1.1,.05).translate(q*w*.18,y+1.5,w*.332).rotateY(a*Math.PI/2),mx,0xffb060,0); add('tile',hipRoof(w*1.25,w*1.25,1.5,.6).translate(0,y+3,0),mx,0x707888,0); y+=3.7; } add('metal',new THREE.ConeGeometry(.3,4,8).translate(0,y+1.6,0),mx,0xb08a48,0); }

  for(const [k,a] of bag){ const g=mergeGeometries(a); a.forEach(q=>q.dispose()); const m=new THREE.Mesh(g,M[k]); m.name=k; m.castShadow=!['dirt','flagOut','lan'].includes(k); m.receiveShadow=true; group.add(m); }
  // ground with baked contact shade (r) and puddle mask (g)
  { const S=hi?512:256,d=new Uint8Array(S*S*4),SZ=40.6; for(let j=0;j<S;j++)for(let i=0;i<S;i++){ const x=(i+.5)/S*SZ-SZ/2,z=SZ/2-(j+.5)/S*SZ; let a=1; for(const c of cols){ const q=dist(c,x,z); if(q<2.5) a*=1-.72*Math.exp(-Math.max(q,0)/.42); } const p=(j*S+i)*4; d[p]=a*255; d[p+1]=n(i*512/S,j*512/S,1,4)*255; d[p+3]=255; }
    const t=dtex(d,S); t.channel=1; t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping; if(M.flag.aoMap)M.flag.aoMap.dispose(); M.flag.aoMap=t; M.flag.aoMapIntensity=1; M.flag.needsUpdate=true;
    const g=new THREE.PlaneGeometry(SZ,SZ).rotateX(-Math.PI/2); g.setAttribute('uv1',g.attributes.uv.clone()); const u=g.attributes.uv; for(let i=0;i<4;i++)u.setXY(i,u.getX(i)*10.15,u.getY(i)*10.15); const m=new THREE.Mesh(g,M.flag); m.receiveShadow=true; m.name='ground'; group.add(m); }
  const nl=hi?8:5; while(lights.length<nl)lights.push([0,-50,0,0]); // same count in every level: no shader is built twice
  for(const [x,y,z,I] of lights.slice(0,nl)){ const l=new THREE.PointLight(0xff8a3c,I*(L.night?2.1:1),L.night?15:11,1.8); l.position.set(x,y,z); group.add(l); }
  return {group,cols,mats:M};
}

/* ---------- flat collision helpers (rotated boxes and circles) ---------- */
export function dist(c,x,z){ const dx=x-c.x,dz=z-c.z; if(c.r) return Math.hypot(dx,dz)-c.r; const lx=Math.abs(dx*c.c-dz*c.s)-c.hx,lz=Math.abs(dx*c.s+dz*c.c)-c.hz; return lx>0||lz>0?Math.hypot(Math.max(lx,0),Math.max(lz,0)):Math.max(lx,lz); }
export function resolve(cols,p,r){ for(let k=0;k<2;k++) for(const c of cols){ const dx=p.x-c.x,dz=p.z-c.z; if(c.r){ const d=Math.hypot(dx,dz)||1e-4,q=c.r+r; if(d<q){p.x=c.x+dx/d*q;p.z=c.z+dz/d*q;} continue; }
  let lx=dx*c.c-dz*c.s,lz=dx*c.s+dz*c.c; const ax=Math.abs(lx),az=Math.abs(lz); if(ax>=c.hx+r||az>=c.hz+r) continue;
  if(ax<=c.hx&&az<=c.hz){ if(c.hx-ax<c.hz-az) lx=Math.sign(lx||1)*(c.hx+r); else lz=Math.sign(lz||1)*(c.hz+r); }
  else { const qx=Math.max(-c.hx,Math.min(c.hx,lx)),qz=Math.max(-c.hz,Math.min(c.hz,lz)),ex=lx-qx,ez=lz-qz,d=Math.hypot(ex,ez); if(d>=r) continue; lx=qx+ex/d*r; lz=qz+ez/d*r; }
  p.x=c.x+lx*c.c+lz*c.s; p.z=c.z-lx*c.s+lz*c.c; } }
export function clear(cols,ax,az,bx,bz,r){ for(const c of cols){ const dx=bx-ax,dz=bz-az; if(c.r){ const L=dx*dx+dz*dz||1e-6,t=Math.max(0,Math.min(1,((c.x-ax)*dx+(c.z-az)*dz)/L)); if(Math.hypot(ax+dx*t-c.x,az+dz*t-c.z)<c.r+r) return false; continue; }
  const ox=(ax-c.x)*c.c-(az-c.z)*c.s,oz=(ax-c.x)*c.s+(az-c.z)*c.c,ex=dx*c.c-dz*c.s,ez=dx*c.s+dz*c.c; let t0=0,t1=1; for(const [o,e,h] of [[ox,ex,c.hx+r],[oz,ez,c.hz+r]]){ if(Math.abs(e)<1e-7){ if(Math.abs(o)>h){t0=2;break;} } else { let a=(-h-o)/e,b=(h-o)/e; if(a>b)[a,b]=[b,a]; t0=Math.max(t0,a); t1=Math.min(t1,b); } } if(t0<t1) return false; } return true; }
export function rayWorld(cols,o,d,max){ let T=max,n=null; if(d.y<0&&-o.y/d.y<T){T=-o.y/d.y;n=new V3(0,1,0);} 
  for(const c of cols){ const px=o.x-c.x,pz=o.z-c.z; if(c.r){ const a=d.x*d.x+d.z*d.z,b=px*d.x+pz*d.z,q=px*px+pz*pz-c.r*c.r,D=b*b-a*q; if(D>0&&a>1e-9){ const t=(-b-Math.sqrt(D))/a,y=o.y+d.y*t; if(t>0&&t<T&&y<c.h&&y>0){T=t;n=new V3(px+d.x*t,0,pz+d.z*t).normalize();} } continue; }
    const O=[px*c.c-pz*c.s,o.y-c.h/2,px*c.s+pz*c.c],E=[d.x*c.c-d.z*c.s,d.y,d.x*c.s+d.z*c.c],Hh=[c.hx,c.h/2,c.hz]; let t0=0,t1=T,ax=-1; for(let i=0;i<3;i++){ if(Math.abs(E[i])<1e-8){ if(Math.abs(O[i])>Hh[i]){t0=1e9;} continue; } let a=(-Hh[i]-O[i])/E[i],b=(Hh[i]-O[i])/E[i]; if(a>b)[a,b]=[b,a]; if(a>t0){t0=a;ax=i;} t1=Math.min(t1,b); }
    if(t0<t1&&ax>=0){ T=t0; const s=-Math.sign(E[ax]); n=ax===1?new V3(0,s,0):ax===0?new V3(c.c*s,0,-c.s*s):new V3(c.s*s,0,c.c*s); } }
  return {t:T,n}; }

/* ---------- flow field: every free cell knows the next cell on the shortest way to the player ---------- */
export class Nav{ constructor(cols){ this.x0=-20;this.z0=-31;this.C=.5;this.W=80;this.H=102; const n=this.W*this.H; this.block=new Uint8Array(n);this.cost=new Float32Array(n);this.D=new Float64Array(n);this.next=new Int32Array(n);
    for(let i=0;i<n;i++){ const x=this.cx(i),z=this.cz(i); let m=9; for(const c of cols)m=Math.min(m,dist(c,x,z)); this.block[i]=m<.46?1:0; this.cost[i]=1+Math.max(0,.9-m)*1.2; } }
  cx(i){return this.x0+(i%this.W+.5)*this.C} cz(i){return this.z0+((i/this.W|0)+.5)*this.C}
  cell(x,z){ const i=Math.max(0,Math.min(this.W-1,Math.floor((x-this.x0)/this.C))),j=Math.max(0,Math.min(this.H-1,Math.floor((z-this.z0)/this.C))); let k=j*this.W+i; if(!this.block[k]) return k; let b=k,bd=1e9; for(let q=-4;q<=4;q++)for(let p=-4;p<=4;p++){ const a=i+p,c=j+q; if(a<0||c<0||a>=this.W||c>=this.H)continue; const m=c*this.W+a; if(this.block[m])continue; const d=Math.hypot(this.cx(m)-x,this.cz(m)-z); if(d<bd){bd=d;b=m;} } return b; }
  solve(goal){ this.goal=goal; const {W,H,D,next,block,cost}=this; D.fill(1e9); next.fill(-1); D[goal]=0; const h=[[0,goal]]; 
    const push=a=>{let i=h.push(a)-1;while(i){const p=i-1>>1;if(h[p][0]<=h[i][0])break;[h[p],h[i]]=[h[i],h[p]];i=p;}},pop=()=>{const r=h[0],l=h.pop();if(h.length){h[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=h.length)break;if(c+1<h.length&&h[c+1][0]<h[c][0])c++;if(h[i][0]<=h[c][0])break;[h[i],h[c]]=[h[c],h[i]];i=c;}}return r;};
    while(h.length){ const [d,k]=pop(); if(d>D[k])continue; const i=k%W,j=k/W|0; for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++){ if(!p&&!q)continue; const a=i+p,b=j+q; if(a<0||b<0||a>=W||b>=H)continue; const m=b*W+a; if(block[m]||(p&&q&&(block[j*W+a]||block[b*W+i])))continue; const e=d+(p&&q?1.4142:1)*cost[m]; if(e<D[m]){D[m]=e;next[m]=k;push([e,m]);} } } } }
