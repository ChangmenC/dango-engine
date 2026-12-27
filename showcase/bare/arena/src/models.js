import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const {Vector3:V3,Vector2:V2,Matrix4:M4}=THREE;
// one material for figures and the gun: colour, roughness, metal and glow come from the vertices
export function pbrMat(){ const m=new THREE.MeshStandardMaterial({vertexColors:true,side:2}); m.u={uFlash:{value:0},uDis:{value:0},uWetF:{value:0}};
  m.onBeforeCompile=s=>{ Object.assign(s.uniforms,m.u); s.vertexShader='attribute vec3 aPbr;varying vec3 vPbr;varying vec3 vL;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPbr=aPbr;vL=position;');
    s.fragmentShader=`varying vec3 vPbr;varying vec3 vL;uniform float uFlash,uDis,uWetF;
float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
`+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
 float ds=n3(vL*9.)*.65+n3(vL*28.)*.35; if(uDis>0.&&ds<uDis*1.05) discard; diffuseColor.rgb*=.78+.4*n3(vL*vec3(60.,60.,60.))*n3(vL*13.)+.1;`)
    .replace('#include <roughnessmap_fragment>','float roughnessFactor=clamp(vPbr.x*(1.-.35*uWetF),.05,1.);').replace('#include <metalnessmap_fragment>','float metalnessFactor=vPbr.y;')
    .replace('#include <emissivemap_fragment>','totalEmissiveRadiance+=diffuseColor.rgb*vPbr.z+vec3(1.,.3,.12)*uFlash; if(uDis>0.) totalEmissiveRadiance+=vec3(6.,1.7,.35)*smoothstep(.09,0.,ds-uDis*1.05);'); };
  m.customProgramCacheKey=()=>'pbrv'; return m; }
function kit(){ const L=[]; return {L,add(g,col,rough=.8,metal=0,emi=0,bone=0,wf){ g=g.index?g.toNonIndexed():g; const p=g.attributes.position,k=p.count,c=new Float32Array(k*3),q=new Float32Array(k*3),si=new Uint16Array(k*4),sw=new Float32Array(k*4),C=new THREE.Color(col);
  for(let i=0;i<k;i++){ c.set([C.r,C.g,C.b],i*3); q.set([rough,metal,emi],i*3); if(wf){ wf(p.getX(i),p.getY(i),p.getZ(i)).forEach(([b,w],j)=>{si[i*4+j]=b;sw[i*4+j]=w;}); } else { si[i*4]=bone; sw[i*4]=1; } }
  g.setAttribute('color',new THREE.BufferAttribute(c,3));g.setAttribute('aPbr',new THREE.BufferAttribute(q,3));g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4)); g.deleteAttribute('uv'); L.push(g); return this; },
  done(){ return mergeGeometries(L); }}; }
const lathe=(p,s=16)=>new THREE.LatheGeometry(p.map(a=>new V2(a[0],a[1])),s);
function limb(a,b,r1,r2,s=10){ const A=new V3(...a),B=new V3(...b),d=B.clone().sub(A),l=d.length(),p=[]; for(let i=0;i<=4;i++){const t=-Math.PI/2+i*Math.PI/8;p.push([Math.cos(t)*r1,Math.sin(t)*r1]);} for(let i=0;i<=4;i++){const t=i*Math.PI/8;p.push([Math.cos(t)*r2,l+Math.sin(t)*r2]);} return lathe(p,s).applyMatrix4(new M4().compose(A,new THREE.Quaternion().setFromUnitVectors(new V3(0,1,0),d.normalize()),new V3(1,1,1))); }
const B=(w,h,d,x,y,z)=>new THREE.BoxGeometry(w,h,d).translate(x,y,z), SP=(r,x,y,z,sx=1,sy=1,sz=1,a=14,b=10)=>new THREE.SphereGeometry(r,a,b).scale(sx,sy,sz).translate(x,y,z);
const sst=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)};
// bones: 0 hips 1 spine 2 head 3 armL 4 foreL 5 armR 6 foreR 7 thighL 8 shinL 9 thighR 10 shinR 11 scarf
const BP=[[0,.95,0,-1],[0,1.06,0,0],[0,1.5,0,1],[.235,1.4,0,1],[.285,1.12,0,3],[-.235,1.4,0,1],[-.285,1.12,0,5],[.1,.92,0,0],[.115,.5,0,7],[-.1,.92,0,0],[-.115,.5,0,9],[.04,1.45,-.11,1]];
const cache={};
function figure(night){ if(cache[night]) return cache[night]; const K=kit(); const cloth=night?0x27405e:0x4a2622,cl2=night?0x1a2b42:0x331a1a,armor=night?0x3c4650:0x3a3230,trim=night?0x8fa6b8:0xb98a3c,scarf=night?0x3f8fa8:0xb5261a,eye=night?0x70e0ff:0xffa030;
  const ws=(x,y)=>{const t=sst(1.0,1.18,y);return [[0,1-t],[1,t]];};
  K.add(lathe([[.0,.9],[.16,.92],[.165,1.02],[.185,1.18],[.205,1.32],[.18,1.42],[.1,1.48],[.06,1.52]],18).scale(1,1,.72),cloth,.9,0,0,0,ws);
  for(let i=0;i<5;i++){ const y=1.06+i*.075,r=.182+.028*Math.sin((i+1)/5*2.2); K.add(new THREE.CylinderGeometry(r*.985,r+.024,.088,20,1,true).scale(1,1,.76).translate(0,y,0),i&1?armor:new THREE.Color(armor).multiplyScalar(1.35),.42,.75,0,0,ws); for(let j=0;j<12;j++){const a=j/12*6.283; K.add(SP(.011,Math.cos(a)*(r+.02),y-.025,Math.sin(a)*(r+.02)*.76,1,1,1,5,4),trim,.35,.9,0,0,ws);} }
  K.add(SP(.055,0,1.3,.165,1,1,.4),trim,.3,1,0,1);
  K.add(new THREE.CylinderGeometry(.182,.186,.085,18,1,true).scale(1,1,.8).translate(0,1.0,0),scarf,.8).add(SP(.04,.02,1.0,.155),scarf,.8).add(B(.06,.36,.015,.05,.82,.185),scarf,.85,0,0,0,(x,y)=>[[0,.6],[7,.4]]);
  const sk=(x,y)=>{const t=sst(1.0,.5,y)*.78,l=sst(-.1,.1,x);return [[0,1-t],[7,t*l],[9,t*(1-l)]];};
  const skirt=new THREE.CylinderGeometry(.18,.315,.5,28,6,true).translate(0,.745,0); { const p=skirt.attributes.position; for(let i=0;i<p.count;i++){ const a=Math.atan2(p.getZ(i),p.getX(i)),t=(1-p.getY(i))*2,f=1+Math.sin(a*9)*.07*t; p.setXYZ(i,p.getX(i)*f,p.getY(i)-Math.max(0,Math.sin(a*4.5+1))*.05*t,p.getZ(i)*f*.82); } skirt.computeVertexNormals(); } K.add(skirt,cl2,.95,0,0,0,sk);
  for(const s of [-1,1])for(let j=0;j<3;j++) K.add(new THREE.CylinderGeometry(.205+j*.035,.232+j*.035,.125,8,1,true,(s>0?Math.PI/2:-Math.PI/2)-.72,1.44).scale(1,1,.86).translate(0,.92-j*.105,0),j&1?armor:new THREE.Color(armor).multiplyScalar(1.35),.42,.75,0,0,sk);
  for(const [s,a,f,t,sh] of [[1,3,4,7,8],[-1,5,6,9,10]]){
    K.add(limb([.1*s,.9,0],[.115*s,.5,0],.085,.062),cl2,.95,0,0,t).add(limb([.115*s,.5,0],[.115*s,.13,-.01],.06,.045),0x2a211d,.8,0,0,sh);
    for(let i=0;i<4;i++) K.add(new THREE.TorusGeometry(.056-i*.003,.009,5,12).rotateX(Math.PI/2+.2).translate(.115*s,.42-i*.075,0),0x8a765c,.95,0,0,sh);
    K.add(limb([.115*s,.055,-.05],[.12*s,.045,.13],.055,.045),0x1a1412,.55,0,0,sh).add(B(.105,.02,.27,.117*s,.012,.04),0x0d0a09,.8,0,0,sh);
    K.add(limb([.235*s,1.4,0],[.285*s,1.12,0],.068,.055),cloth,.9,0,0,a).add(limb([.285*s,1.12,0],[.3*s,.88,.02],.05,.036),cl2,.9,0,0,f);
    K.add(new THREE.CylinderGeometry(.05,.064,.17,12,1,true).rotateZ(.06*s).translate(.294*s,.98,.012),armor,.4,.8,0,f); for(const y of [.9,1.06]) K.add(new THREE.TorusGeometry(y<1?.053:.063,.008,5,14).rotateX(1.57).translate(.294*s,y,.012),trim,.3,.95,0,f);
    K.add(SP(.045,.302*s,.83,.03,.8,1.15,1),0x201815,.7,0,0,f); for(let i=0;i<4;i++) K.add(limb([.3*s,.8,.0+i*.02],[.285*s,.77,.012+i*.02],.014,.012,6),0x201815,.7,0,0,f);
    for(let j=0;j<3;j++) K.add(new THREE.SphereGeometry(.112+j*.008,14,5,0,6.283,.25,.95).scale(1,.8,1).rotateZ(-.42*s).translate((.24+j*.022)*s,1.375-j*.052,0),j&1?armor:new THREE.Color(armor).multiplyScalar(1.4),.4,.78,0,a);
  }
  // head: mask, eyes, straw hat
  K.add(limb([0,1.46,0],[0,1.56,0],.055,.05),0x1a1412,.8,0,0,2).add(SP(.105,0,1.64,-.005,.92,1.15,1),0x15100f,.75,0,0,2);
  const mask=new THREE.SphereGeometry(.112,20,16,0,Math.PI,.5,2.0).scale(.92,1.16,1.02).translate(0,1.635,.006); { const p=mask.attributes.position; for(let i=0;i<p.count;i++){ const x=p.getX(i),y=p.getY(i)-1.635,z=p.getZ(i); let d=0; for(const s of[-1,1]) d-=.028*Math.exp(-((x-s*.042)**2/.0007+(y-.018)**2/.0002)); d+=.02*Math.exp(-(x*x/.0002+(y+.012)**2/.0015))-.018*Math.exp(-(x*x/.0011+(y+.066)**2/.00008))+.012*Math.exp(-((Math.abs(x)-.04)**2/.0006+(y-.045)**2/.0001)); if(z>.02)p.setZ(i,z+d);} mask.computeVertexNormals(); } K.add(mask,night?0xb9c8d0:0xd8c8a8,.45,0,0,2);
  for(const s of[-1,1]){ K.add(SP(.017,.042*s,1.653,.094,1.25,.55,.5,8,6).rotateZ(0),eye,.4,0,9,2).add(B(.012,.05,.006,.052*s,1.6,.1),scarf,.6,0,0,2); }
  K.add(lathe([[0,1.885],[.02,1.88],[.1,1.835],[.22,1.775],[.335,1.725],[.34,1.715],[.22,1.758],[.1,1.8],[0,1.82]],26),0xa88a58,.95,0,0,2); for(let i=0;i<5;i++) K.add(new THREE.TorusGeometry(.06+i*.065,.0045,4,26).rotateX(1.5708).translate(0,1.862-i*.032,0),0x6e5630,.95,0,0,2); K.add(new THREE.TorusGeometry(.336,.009,5,30).rotateX(1.5708).translate(0,1.72,0),0x4a3820,.9,0,0,2);
  K.add(new THREE.TorusGeometry(.088,.042,8,18).rotateX(1.45).scale(1.1,1,1).translate(0,1.475,0),scarf,.9,0,0,1); { const g=new THREE.PlaneGeometry(.15,.62,3,8).rotateX(.35).translate(.04,1.2,-.24); K.add(g,scarf,.9,0,0,0,(x,y)=>{const t=sst(1.46,1.2,y);return[[1,1-t],[11,t]];}); }
  // sword in the right hand: points forward
  { const s=new THREE.Shape(); s.moveTo(0,-.018); s.quadraticCurveTo(.45,-.03,.78,.05); s.quadraticCurveTo(.45,.022,0,.026); K.add(new THREE.ExtrudeGeometry(s,{depth:.007,bevelEnabled:false,curveSegments:10}).rotateY(-Math.PI/2).translate(-.295,.795,.1),0xd5dbe2,.18,1,.04,6); K.add(new THREE.CylinderGeometry(.045,.045,.014,14).rotateX(1.5708).translate(-.298,.8,.1),trim,.3,1,0,6).add(limb([-.298,.8,-.12],[-.298,.8,.09],.014,.015),0x5a1c14,.8,0,0,6); }
  return cache[night]=K.done(); }
export function makeEnemy(night){ const geo=figure(night?1:0),mat=pbrMat(),bones=BP.map(b=>{const o=new THREE.Bone();o.position.set(b[0],b[1],b[2]);return o;}); BP.forEach((b,i)=>{ if(b[3]>=0){ const p=BP[b[3]]; bones[i].position.set(b[0]-p[0],b[1]-p[1],b[2]-p[2]); bones[b[3]].add(bones[i]); } });
  mat.u.uWetF.value=night?1:0; const mesh=new THREE.SkinnedMesh(geo,mat); mesh.add(bones[0]); mesh.updateMatrixWorld(true); mesh.bind(new THREE.Skeleton(bones)); mesh.castShadow=mesh.receiveShadow=true; mesh.frustumCulled=false; const root=new THREE.Group(); root.add(mesh); return {root,mesh,bones,mat,free(){mat.dispose();mesh.skeleton.dispose();}}; }
export function poseEnemy(e,dt){ const b=e.m.bones,w=e.walk,s=Math.sin(e.ph),c=Math.cos(e.ph),r=(i,x,y=0,z=0)=>b[i].rotation.set(x,y,z);
  const st=e.stag>0?e.stag/.3:0; let raise=0,sl=0; if(e.near){ const q=e.cool; raise=q<.55?sst(.55,.18,q)*(q>.06?1:q/.06):0; sl=q>.7?sst(.7,.95,q):q<.06?1-q/.06:0; }
  b[0].position.y=.95-.035*w+.03*w*Math.abs(c)+.006*Math.sin(e.t*2.2); r(0,.03*w,-s*.1*w); r(1,.13*w+.05*Math.sin(e.t*2.2)-.55*st+.28*sl-.12*raise,s*.17*w-.35*raise+.45*sl,0); r(2,-.12*w+.4*st-.1*sl,-s*.05*w,.03*Math.sin(e.t*1.3));
  r(7,-s*.62*w-.06+.1*sl); r(8,.1+w*Math.max(0,c)*.95); r(9,s*.62*w+.08-.35*sl); r(10,.1+w*Math.max(0,-c)*.95+.2*sl);
  r(3,s*.55*w+.1-.7*st,0,.13+.5*st); r(4,-.45-.3*w+.2*s*w); r(5,-s*.32*w-.25-2.25*raise-1.25*sl,0,-.15-.25*raise+.3*sl-.5*st); r(6,-.5-.75*raise+.35*sl); r(11,-.25-.55*w+.12*Math.sin(e.t*7+e.ph),0,.12*Math.sin(e.t*4.3)); }
// the gun and both hands; muzzle at z=-1
export function makeGun(){ const K=kit(),st=0x3a3d44,br=0xc08c3e,wd=0x6a3218,gl=0x2c211d,sl=0x33191a; const cy=(r1,r2,l,x,y,z,s=16)=>new THREE.CylinderGeometry(r1,r2,l,s).rotateX(Math.PI/2).translate(x,y,z);
  K.add(cy(.03,.034,.62,0,.055,-.62,8),st,.3,.95).add(cy(.043,.038,.08,0,.055,-.95),br,.25,1).add(cy(.024,.024,.01,0,.055,-.993),0x050505,1).add(cy(.018,.018,.5,0,.0,-.58),st,.35,.95);
  for(const z of[-.42,-.62,-.82]) K.add(cy(.043,.043,.03,0,.053,z,20),br,.25,1);
  K.add(new RoundBox(.085,.13,.34,.018,0,.03,-.17),st,.36,.9).add(new RoundBox(.092,.05,.2,.012,0,.03,-.19),br,.28,1).add(cy(.052,.052,.13,0,.03,-.3,12),br,.3,1); for(let i=0;i<6;i++){const a=i/6*6.283; K.add(cy(.013,.013,.134,Math.cos(a)*.042,.03+Math.sin(a)*.042,-.3,8),0x17120f,.5,.8);}
  K.add(new RoundBox(.06,.055,.27,.02,0,-.035,-.52),wd,.45).add(limb([0,-.0,.0],[0,-.17,.075],.036,.04),wd,.42).add(limb([0,.03,.02],[0,-.03,.32],.034,.045),wd,.42).add(new RoundBox(.05,.14,.03,.012,0,-.04,.36),br,.3,1);
  K.add(new THREE.TorusGeometry(.038,.006,6,18).rotateY(Math.PI/2).translate(0,-.06,-.06),br,.3,1).add(B(.008,.035,.01,0,-.05,-.055),st,.3,.9).add(B(.007,.03,.02,0,.105,-.93),br,.3,1); for(const s of[-1,1]) K.add(B(.009,.018,.012,.015*s,.103,-.06),st,.4,.9); K.add(limb([0,.08,.0],[0,.108,.03],.008,.01,8),st,.3,.95);
  for(const s of[-1,1]) K.add(new THREE.OctahedronGeometry(.02).scale(.3,1,1.4).translate(.047*s,.03,-.17),0xffa040,.3,0,3.5);
  // right hand on grip
  K.add(new RoundBox(.075,.1,.085,.03,.008,-.085,.055),gl,.7); for(let i=0;i<4;i++){ const y=-.05-i*.027,z=.0+i*.011; if(i) K.add(limb([.048,y,z+.045],[.045,y,z-.012],.0155,.0145,8),gl,.7).add(limb([.045,y,z-.012],[-.035,y,z-.022],.0145,.013,8),gl,.7); else K.add(limb([.05,-.035,.03],[.034,-.045,-.055],.016,.013,8),gl,.7); }
  K.add(limb([-.03,-.05,.07],[-.045,-.02,-.01],.018,.014,8),gl,.7).add(limb([.02,-.12,.1],[.13,-.3,.42],.042,.06,14),sl,.95).add(limb([.025,-.13,.115],[.05,-.17,.19],.05,.054,14),br,.35,.9);
  // left hand under the fore-end
  K.add(new RoundBox(.09,.05,.1,.022,-.012,-.085,-.5),gl,.7); for(let i=0;i<4;i++){ const z=-.462-i*.027; K.add(limb([.03,-.085,z],[.05,-.045,z],.015,.014,8),gl,.7).add(limb([.05,-.045,z],[.036,-.008,z-.003],.014,.012,8),gl,.7); } K.add(limb([-.045,-.075,-.47],[-.045,-.015,-.52],.018,.014,8),gl,.7);
  K.add(limb([-.03,-.11,-.47],[-.24,-.33,-.1],.04,.062,14),sl,.95).add(limb([-.045,-.125,-.445],[-.09,-.172,-.365],.049,.053,14),br,.35,.9);
  const g=K.done(); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); const m=new THREE.Mesh(g,pbrMat()); m.frustumCulled=false; return m; }
class RoundBox{ constructor(w,h,d,r,x,y,z){ const g=new THREE.BoxGeometry(w,h,d,4,4,4),p=g.attributes.position,v=new V3(),q=new V3(); for(let i=0;i<p.count;i++){ v.fromBufferAttribute(p,i); // push the cut lines to the rounding edge, then round
      const f=(a,s)=>{const e=s/2-r;return Math.abs(a)>=s/2-1e-6?a:Math.abs(a)>1e-6?Math.sign(a)*e:0;}; v.set(f(v.x,w),f(v.y,h),f(v.z,d)); q.set(Math.max(-w/2+r,Math.min(w/2-r,v.x)),Math.max(-h/2+r,Math.min(h/2-r,v.y)),Math.max(-d/2+r,Math.min(d/2-r,v.z))); v.sub(q); if(v.lengthSq()>0)v.setLength(r); v.add(q); p.setXYZ(i,v.x+x,v.y+y,v.z+z); } g.computeVertexNormals(); return g; } }
