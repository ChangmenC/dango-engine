import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { LEVELS, buildLevel, Nav, resolve, clear, rayWorld, sky, U, setAniso } from './world.js';
import { makeEnemy, poseEnemy, makeGun } from './models.js';
import * as A from './audio.js';
const V3=THREE.Vector3, $=i=>document.getElementById(i), clamp=(x,a,b)=>Math.min(b,Math.max(a,x)), rnd=(a,b)=>a+Math.random()*(b-a);
let touch=matchMedia('(pointer: coarse)').matches; const hi=!touch;

/* ---------- renderer ---------- */
const R=new THREE.WebGLRenderer({antialias:false,powerPreference:'high-performance'}); document.body.prepend(R.domElement);
R.shadowMap.enabled=true; R.shadowMap.type=THREE.PCFShadowMap; R.toneMapping=THREE.ACESFilmicToneMapping; setAniso(Math.min(8,R.capabilities.getMaxAnisotropy()));
const scene=new THREE.Scene(), cam=new THREE.PerspectiveCamera(72,1,.03,700); cam.rotation.order='YXZ'; scene.add(cam); scene.add(sky);
const sun=new THREE.DirectionalLight(0xffffff,1), hemi=new THREE.HemisphereLight(0xffffff,0,1); sun.castShadow=true; const sm=sun.shadow; sm.mapSize.set(hi?4096:2048,hi?4096:2048); Object.assign(sm.camera,{left:-31,right:31,top:31,bottom:-31,near:1,far:130}); sm.bias=-.0004; sm.normalBias=.035; sm.radius=hi?2.2:1.5; scene.add(sun,sun.target,hemi);
const rt=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:hi?4:2}); const comp=new EffectComposer(R,rt), rp=new RenderPass(scene,cam), bloom=new UnrealBloomPass(new THREE.Vector2(4,4),.34,.55,1.0); comp.addPass(rp);comp.addPass(bloom);comp.addPass(new OutputPass());
const mir=new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter}), mcam=cam.clone(); mcam.clear(); U.uMir.value=mir.texture;
let pr=Math.min(devicePixelRatio||1,hi?2:1.5);
function resize(){ const w=innerWidth,h=innerHeight; R.setPixelRatio(pr);R.setSize(w,h,false);comp.setPixelRatio(pr);comp.setSize(w,h);cam.aspect=w/h;cam.fov=w<h?82:72;cam.updateProjectionMatrix(); const k=pr*(hi?.6:.4); mir.setSize(Math.max(2,w*k|0),Math.max(2,h*k|0)); U.uRes.value.set(Math.floor(w*pr),Math.floor(h*pr)); }
addEventListener('resize',resize); resize();
const pm=new THREE.PMREMGenerator(R); let envRT=null;
const gun=makeGun(); gun.scale.setScalar(.34); cam.add(gun); const GUN0=new V3(.098,-.098,-.15);

/* ---------- effects ---------- */
const PN=500, pp=new Float32Array(PN*3),pc=new Float32Array(PN*4),ps=new Float32Array(PN),PS=Array.from({length:PN},()=>({l:0,p:new V3(),v:new V3()})); let pi=0;
const pg=new THREE.BufferGeometry(); pg.setAttribute('position',new THREE.BufferAttribute(pp,3)); pg.setAttribute('c',new THREE.BufferAttribute(pc,4)); pg.setAttribute('s',new THREE.BufferAttribute(ps,1));
const VH={value:800};
const pts=new THREE.Points(pg,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{H:VH},vertexShader:'attribute vec4 c;attribute float s;uniform float H;varying vec4 v;void main(){v=c;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=s*H/max(.1,-p.z);}',fragmentShader:'varying vec4 v;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,d);if(a<.01)discard;gl_FragColor=v*a;}'})); pts.frustumCulled=false; scene.add(pts);
function puff(p,v,l,s,r,g,b,add,grav=9,grow=0){ const q=PS[pi=(pi+1)%PN]; q.p.copy(p);q.v.copy(v);q.l=q.L=l;q.s=s;q.r=r;q.g=g;q.b=b;q.add=add;q.gr=grav;q.gw=grow; }
const _v=new V3(); const rv=(k,n,m=0)=>_v.set(rnd(-k,k),rnd(-k,k),rnd(-k,k)).addScaledVector(n,m);
function fxTick(dt){ for(let i=0;i<PN;i++){ const q=PS[i]; if(q.l>0){ q.l-=dt; q.v.y-=q.gr*dt; q.v.multiplyScalar(1-dt*1.5); q.p.addScaledVector(q.v,dt); if(q.p.y<.02&&q.gr>0){q.p.y=.02;q.v.y*=-.3;} const a=Math.max(0,q.l/q.L); pp.set([q.p.x,q.p.y,q.p.z],i*3); const k=q.add?a:a*.5; pc.set([q.r*k,q.g*k,q.b*k,q.add?0:k],i*4); ps[i]=q.s*(1+q.gw*(1-a)); } else ps[i]=0; } for(const k in pg.attributes)pg.attributes[k].needsUpdate=true; }
const tracers=Array.from({length:4},()=>{const m=new THREE.Mesh(new THREE.CylinderGeometry(.006,.012,1,5).rotateX(Math.PI/2).translate(0,0,.5),new THREE.MeshBasicMaterial({color:new THREE.Color(5,2.6,1),transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}));m.visible=false;m.life=0;scene.add(m);return m;}); let ti=0;
const holeT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),q=g.createRadialGradient(32,32,2,32,32,30);q.addColorStop(0,'rgba(8,6,5,1)');q.addColorStop(.25,'rgba(20,16,12,.85)');q.addColorStop(.5,'rgba(60,50,42,.35)');q.addColorStop(1,'rgba(60,50,42,0)');g.fillStyle=q;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c);})();
const holes=Array.from({length:40},()=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(.2,.2),new THREE.MeshBasicMaterial({map:holeT,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));m.visible=false;scene.add(m);return m;}); let hoi=0;
const flash=new THREE.Mesh(new THREE.PlaneGeometry(.3,.3),new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{a:{value:0},r:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 u;uniform float a,r;void main(){float d=length(u),t=atan(u.y,u.x)+r;float s=pow(max(0.,1.-d),2.)*(.35+pow(abs(cos(t*2.5)),6.));s+=smoothstep(.28,0.,d);gl_FragColor=vec4(vec3(7.,3.2,1.)*s*a,1.);}'})); gun.add(flash); flash.position.set(0,.055,-1.06); flash.scale.setScalar(2.2); const flashL=new THREE.PointLight(0xffa850,0,9,1.8); flashL.position.set(.05,-.02,-.9); cam.add(flashL);
// weather: falling leaves or rain, both follow the player on the graphics card
const wx=(()=>{ const n=hi?5000:2500,p=new Float32Array(n*6),e=new Float32Array(n*2); for(let i=0;i<n;i++){const a=[Math.random(),Math.random(),Math.random()];p.set([...a,...a],i*6);e[i*2+1]=1;} const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('e',new THREE.BufferAttribute(e,1));
  const u={uT:U.uT,uC:{value:new V3()},uP:{value:new THREE.Vector4(99,99,0,0)},H:VH,uF:{value:0}};
  const roof='if(abs(w.x-uP.x)<uP.z&&abs(w.z-uP.y)<uP.z&&w.y<4.2)gl_Position=vec4(9.,9.,9.,1.);';
  const rain=new THREE.LineSegments(g,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`attribute float e;uniform float uT;uniform vec3 uC;uniform vec4 uP;varying float a;void main(){vec3 B=vec3(26.,13.,26.);vec3 q=position*B;q.y-=uT*(17.+position.x*5.);q.x+=uT*1.6;vec3 w=mod(q-uC,B)+uC-B*.5+vec3(0.,2.5,0.);w+=e*vec3(-.035,.46,0.);a=(.05+.12*position.z)*(1.-e*.75)*smoothstep(13.,5.,length(w.xz-uC.xz))*smoothstep(.4,1.6,length(w-uC));vec4 v=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*v;if(w.y<0.)gl_Position=vec4(9.,9.,9.,1.);${roof}}`,fragmentShader:'varying float a;uniform float uF;void main(){gl_FragColor=vec4(vec3(.6,.72,.95)*a*(1.+uF),1.);}'}));
  const m=hi?900:400,sp=new Float32Array(m*3).map(Math.random),sg=new THREE.BufferGeometry();sg.setAttribute('position',new THREE.BufferAttribute(sp,3));
  const spl=new THREE.Points(sg,new THREE.ShaderMaterial({uniforms:u,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`uniform float uT,H;uniform vec3 uC;uniform vec4 uP;varying float k;float h(float n){return fract(sin(n)*43758.5);}void main(){float t=uT*3.+position.x*7.,i=floor(t);k=fract(t);vec3 w=vec3(h(i*1.7+position.y*91.),0.,h(i*2.3+position.z*77.))*22.;w=mod(w-uC,22.)+uC-11.;w.y=.05+.05*k;vec4 v=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*v;gl_PointSize=.085*(.3+k)*H/max(.3,-v.z);${roof}}`,fragmentShader:'varying float k;void main(){vec2 p=gl_PointCoord-.5;float d=length(p*vec2(1.,1.6));float a=smoothstep(.5,.38,d)*smoothstep(.2,.38,d)*step(p.y,.15)*(1.-k);gl_FragColor=vec4(vec3(.3,.36,.46)*a*.5,1.);}'}));
  const lp=new Float32Array(130*3).map(Math.random),lg=new THREE.BufferGeometry();lg.setAttribute('position',new THREE.BufferAttribute(lp,3));
  const lv=new THREE.Points(lg,new THREE.ShaderMaterial({uniforms:u,vertexShader:`uniform float uT,H;uniform vec3 uC;varying float r,s;void main(){vec3 B=vec3(34.,9.,34.);vec3 q=position*B;q.y-=uT*(.5+position.x*.5);q.x+=uT*.7+sin(uT*1.1+position.z*40.)*.7;q.z+=sin(uT*.8+position.x*40.)*.6;vec3 w=mod(q-uC,B)+uC-B*.5;w.y+=2.9;r=uT*(1.+position.y*2.)+position.x*30.;s=position.z;vec4 v=viewMatrix*vec4(w,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(40.,.11*H/max(.3,-v.z));if(length(w-uC)<1.)gl_Position=vec4(9.,9.,9.,1.);}`,fragmentShader:'varying float r,s;void main(){vec2 p=gl_PointCoord-.5;float c=cos(r),n=sin(r);p=mat2(c,n,-n,c)*p;p.y/=.25+.7*abs(sin(r*1.7));if(length(p*vec2(1.,1.9))+abs(p.x)*.35>.42)discard;gl_FragColor=vec4(mix(vec3(.55,.09,.03),vec3(.95,.38,.07),s)*(.55+.4*abs(sin(r*1.7))),1.);}'}));
  for(const o of [rain,spl,lv]){o.frustumCulled=false;scene.add(o);} return {rain,spl,lv,u}; })();
const barMat=()=>new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{v:{value:1},g:{value:1}},vertexShader:'varying vec2 u;void main(){u=uv;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);float k=clamp(-p.z*.11,.42,3.);p.xy+=position.xy*k;gl_Position=projectionMatrix*p;}',fragmentShader:'varying vec2 u;uniform float v,g;void main(){vec2 b=min(u,1.-u)*vec2(.95,.12);float e=min(b.x,b.y);vec3 c=vec3(.02);if(e>.017){c=u.x<v?mix(vec3(.75,.07,.03),vec3(1.1,.3,.1),u.y):u.x<g?vec3(1.,.8,.5):vec3(.05,.03,.03);}float s=step(.985,1.-min(abs(u.x-.3333),abs(u.x-.6667)));c*=1.-.6*s;gl_FragColor=vec4(c,.92);}'}); const barG=new THREE.PlaneGeometry(.95,.12);

/* ---------- state ---------- */
const S={mode:'menu',level:0,time:0,kills:0,spawned:0,waves:0,waveT:0,hp:100,shots:0,hits:0};
const P={x:0,z:16,y:0,vx:0,vz:0,vy:0,yaw:0,pitch:0,bob:0,cool:0,kick:0,rec:0,swx:0,swy:0,ground:true};
let W=null,L=LEVELS[0],nav=null,enemies=[],navT=0,shake=0,flashSky=0,nextFlash=6;
const store={get(i){try{return +localStorage.getItem('courtyard.best.'+i)||0}catch{return 0}},set(i,v){try{localStorage.setItem('courtyard.best.'+i,v)}catch{}}};
const fmt=t=>t?t.toFixed(1)+' 秒':'—';
function load(i){ L=LEVELS[i]; S.level=i; for(const e of enemies){scene.remove(e.m.root);e.m.free();} enemies=[];
  if(!W||W.i!==i){ if(W){scene.remove(W.group);W.group.traverse(o=>o.geometry&&o.geometry.dispose());} W=buildLevel(L,hi);W.i=i;scene.add(W.group);nav=new Nav(W.cols);
    const n=L.night; sky.material.uniforms.uN.value=n; sky.material.uniforms.uS.value.set(...L.sun).normalize(); sun.position.copy(sky.material.uniforms.uS.value).multiplyScalar(62); sun.color.set(n?0x9db8ff:0xffb27a); sun.intensity=n?1.5:6.2; hemi.color.set(n?0x5a74b0:0xa9a0dc); hemi.groundColor.set(n?0x1a1c28:0x7a5540); hemi.intensity=n?1.1:1.25;
    scene.fog=new THREE.FogExp2(n?0x0b1120:0xa8705f,n?.02:.0075); R.toneMappingExposure=n?1.25:.95; bloom.strength=n?.45:.3; U.uWet.value=n; W.mats.lan.emissiveIntensity=n?2.6:2.0;
    for(const k of ['brick','plaster','stone','tile','wood','paint'])W.mats[k].roughness=n?(k==='tile'||k==='stone'?.5:.72):(k==='paint'?.55:1);
    wx.rain.visible=wx.spl.visible=!!n; wx.lv.visible=!n; wx.u.uP.value.set(...(L.pav?[L.pav[0],L.pav[1],3.7,0]:[99,99,0,0]));
    const es=new THREE.Scene(); es.add(sky); if(envRT)envRT.dispose(); envRT=pm.fromScene(es,0,.1,1000); scene.add(sky); scene.environment=envRT.texture; scene.environmentIntensity=n?1.5:.75; gun.material.envMap=envRT.texture; gun.material.envMapIntensity=n?7:1.5; gun.material.needsUpdate=true; }
  holes.forEach(h=>h.visible=false); Object.assign(S,{time:0,kills:0,spawned:0,waves:0,waveT:0,hp:100,shots:0,hits:0}); Object.assign(P,{x:L.start[0],z:L.start[1],y:0,vx:0,vz:0,vy:0,yaw:0,pitch:0,cool:0,kick:0,rec:0}); nav.solve(nav.cell(P.x,P.z)); hud(); if(!W.warm){W.warm=true;warm();} }
// draw one frame with everything in it, so that nothing is compiled during play
function warm(){ const m=makeEnemy(L.night),b=new THREE.Mesh(barG,barMat()); m.root.add(b); m.root.position.set(P.x,0,P.z-4); scene.add(m.root); const h=[holes[0],tracers[0]]; h.forEach(o=>{o.visible=true;o.position.set(P.x,1,P.z-3);}); gun.visible=true; aim(); render(); const g=R.getContext(); g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array(4)); h.forEach(o=>o.visible=false); scene.remove(m.root); m.free(); }
function spawnWave(){ S.waves++; S.waveT=0; const n=Math.min(L.wave,L.total-S.spawned); for(let i=0;i<n;i++){ const g=L.gates[i%L.gates.length],m=makeEnemy(L.night),k=i/L.gates.length|0; const e={m,x:g+(L.gates.length>1?0:(i&1?.75:-.75)),z:-23.5-k*2.2-(i&1)*.8,hp:3,cool:0,near:false,vx:0,vz:0,yaw:0,ph:Math.random()*6,t:Math.random()*9,walk:0,stag:0,flash:0,dead:0,sp:L.speed*rnd(.9,1.08),tx:g,tz:-20,think:0,stuck:0,ghost:1,seen:false};
    e.bar=new THREE.Mesh(barG,barMat()); e.bar.position.y=2.15; e.bar.frustumCulled=false; e.bar.renderOrder=5; m.root.add(e.bar); m.root.position.set(e.x,0,e.z); scene.add(m.root); enemies.push(e); S.spawned++; }
  banner('第'+'一二三四'[S.waves-1]+'波'); A.play('gong'); }
function start(i){ A.initAudio(); load(i); S.mode='play'; gun.visible=true; ui(); A.ambience(L.night); spawnWave(); hud(); }
function end(win){ S.mode=win?'win':'lose'; if(win){ const b=store.get(S.level); S.rec=!b||S.time<b; if(S.rec)store.set(S.level,S.time.toFixed(2)); } A.play(win?'win':'lose'); fire=false; if(document.pointerLockElement)document.exitPointerLock(); ui(); }
function hurt(d){ if(S.mode!=='play')return; S.hp=Math.max(0,S.hp-d); shake=1; $('hurt').style.opacity=.9; A.play('hurt'); hud(); if(S.hp<=0)end(false); }

const eye=new V3(),dir=new V3(),o3=new V3();
function shoot(){ if(P.cool>0||S.mode!=='play')return false; P.cool=.2; S.shots++; P.kick=1; P.rec+=.013; A.play('shot'); flash.material.uniforms.a.value=1; flash.material.uniforms.r.value=Math.random()*6; flashL.intensity=L.night?3.5:5;
  aim(); eye.copy(cam.position); dir.set(0,0,-1).applyQuaternion(cam.quaternion); const w=rayWorld(W.cols,eye,dir,120); let T=w.t,hit=null;
  for(const e of enemies){ if(e.dead)continue; // ray against an upright capsule
    const lo=.36,hiY=1.62,r=.34; const ox=eye.x-e.x,oz=eye.z-e.z,a=dir.x**2+dir.z**2; let best=null; for(const y of [null,lo,hiY]){ let t; if(y===null){ if(a<1e-8)continue; const b=ox*dir.x+oz*dir.z,D=b*b-a*(ox*ox+oz*oz-r*r); if(D<0)continue; t=(-b-Math.sqrt(D))/a; const yy=eye.y+dir.y*t; if(yy<lo||yy>hiY)continue; } else { const oy=eye.y-y,b=ox*dir.x+oy*dir.y+oz*dir.z,D=b*b-(ox*ox+oy*oy+oz*oz-r*r); if(D<0)continue; t=-b-Math.sqrt(D); } if(t>0&&(best===null||t<best))best=t; } if(best!==null&&best<T){T=best;hit=e;} }
  const p=o3.copy(eye).addScaledVector(dir,T).clone(), mz=flash.getWorldPosition(new V3()), tr=tracers[ti++%4]; const md=mz.distanceTo(p); mz.lerp(p,Math.min(.6,1.6/md)); tr.position.copy(mz); tr.lookAt(p); tr.scale.z=mz.distanceTo(p); tr.visible=true; tr.life=.06; // starts a little ahead of the barrel
  if(hit){ S.hits++; hit.hp--; hit.flash=1; hit.stag=.3; const k=Math.hypot(dir.x,dir.z)||1; hit.vx+=dir.x/k*5.5; hit.vz+=dir.z/k*5.5; const back=dir.clone().negate(); for(let i=0;i<16;i++)puff(p,rv(2.6,back,2.2),rnd(.2,.5),rnd(.03,.06),6,2.2,.5,true); for(let i=0;i<6;i++)puff(p,rv(.7,back,.6),rnd(.4,.8),.22,.16,.11,.1,false,-.3,1.5);
    const kill=hit.hp<=0,m=$('mark'); m.className=kill?'kill':''; m.getAnimations().forEach(a=>a.cancel()); m.animate([{opacity:1,transform:'rotate(45deg) scale(1.3)'},{opacity:1,transform:'rotate(45deg) scale(1)',offset:.4},{opacity:0,transform:'rotate(45deg) scale(1)'}],{duration:kill?420:220});
    if(kill){ hit.dead=.0001; hit.bar.visible=false; S.kills++; A.play('kill'); hud(); } else A.play('hit'); }
  else if(w.n){ A.play('wall'); const h=holes[hoi++%holes.length]; h.position.copy(p).addScaledVector(w.n,.012); h.lookAt(o3.copy(p).add(w.n)); h.rotateZ(Math.random()*6); h.visible=true; for(let i=0;i<7;i++)puff(p,rv(1.4,w.n,1.8),rnd(.2,.4),.022,4,2.4,1,true); for(let i=0;i<5;i++)puff(p,rv(.4,w.n,.7),rnd(.5,1),.2,.34,.3,.27,false,-.1,2); }
  return true; }

function aim(){ cam.position.set(P.x,P.y+1.66+Math.sin(P.bob*2)*.028*P.mv,P.z); const s=shake*.018; cam.rotation.set(clamp(P.pitch+P.rec,-1.5,1.5)+s*Math.sin(S.time*70),P.yaw+s*Math.sin(S.time*83),0); cam.updateMatrixWorld(); }
P.mv=0;
function update(dt){ S.time+=dt; S.waveT+=dt;
  // player
  let ix=(K.KeyD||K.ArrowRight?1:0)-(K.KeyA||K.ArrowLeft?1:0)+joy.x, iz=(K.KeyS||K.ArrowDown?1:0)-(K.KeyW||K.ArrowUp?1:0)+joy.y; const l=Math.hypot(ix,iz); if(l>1){ix/=l;iz/=l;}
  const c=Math.cos(P.yaw),s=Math.sin(P.yaw),sp=5.2,ac=1-Math.exp(-dt*(P.ground?13:3)); P.vx+=((ix*c+iz*s)*sp-P.vx)*ac; P.vz+=((iz*c-ix*s)*sp-P.vz)*ac; P.x+=P.vx*dt; P.z+=P.vz*dt;
  for(const e of enemies){ if(e.dead)continue; const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz)||1e-3; if(d<.8){P.x+=dx/d*(.8-d)*.6;P.z+=dz/d*(.8-d)*.6;} }
  resolve(W.cols,P,.42); P.x=clamp(P.x,-19.5,19.5); P.z=clamp(P.z,-19.2,19.5);
  if((K.Space||jump)&&P.ground){P.vy=6.4;P.ground=false;A.play('jump');} jump=false; P.vy-=19*dt; P.y+=P.vy*dt; if(P.y<=0){ if(!P.ground&&P.vy<-3)A.play('step'); P.y=0;P.vy=0;P.ground=true;}
  const v=Math.hypot(P.vx,P.vz); P.mv+=((P.ground?Math.min(1,v/sp):0)-P.mv)*Math.min(1,dt*9); const b0=Math.floor(P.bob/Math.PI); P.bob+=v*dt*1.75*(P.ground?1:0); if(Math.floor(P.bob/Math.PI)!==b0&&P.mv>.4)A.play('step');
  P.cool-=dt; P.rec*=Math.exp(-dt*9); if(fire)shoot();
  // waves
  const alive=enemies.filter(e=>!e.dead); if(S.spawned<L.total&&(!alive.length&&S.waveT>1||S.waveT>32))spawnWave();
  // paths
  navT-=dt; const g=nav.cell(P.x,P.z); if(navT<=0&&g!==nav.goal){nav.solve(g);navT=.12;}
  for(const e of enemies){ e.t+=dt; e.flash=Math.max(0,e.flash-dt*7); e.stag=Math.max(0,e.stag-dt); if(e.dead){e.dead+=dt; continue;}
    const dx=P.x-e.x,dz=P.z-e.z,d=Math.hypot(dx,dz); e.think-=dt; if(e.think<=0){ e.think=rnd(.07,.12); e.direct=clear(W.cols,e.x,e.z,P.x,P.z,.4); if(e.direct){e.tx=P.x;e.tz=P.z;} else { let k=nav.cell(e.x,e.z),bx=nav.cx(k),bz=nav.cz(k); for(let i=0;i<16&&nav.next[k]>=0;i++){ k=nav.next[k]; const x=nav.cx(k),z=nav.cz(k); if(i<2||clear(W.cols,e.x,e.z,x,z,.4)){bx=x;bz=z;}else break; } e.tx=bx;e.tz=bz; } }
    else if(e.direct){e.tx=P.x;e.tz=P.z;}
    const near=d<=1.6&&P.y<1.5&&clear(W.cols,e.x,e.z,P.x,P.z,.02); e.cool=Math.max(0,e.cool-dt); if(near&&!e.near)e.cool=Math.max(e.cool,.4); e.near=near; if(near&&e.cool<=0){hurt(10);e.cool=1;}
    let mx=e.tx-e.x,mz=e.tz-e.z; const ml=Math.hypot(mx,mz)||1; mx/=ml;mz/=ml; for(const q of enemies){ if(q===e||q.dead)continue; const ex=e.x-q.x,ez=e.z-q.z,r=Math.hypot(ex,ez)||.01; if(r<1.15){const f=(1.15-r)*1.5;mx+=ex/r*f;mz+=ez/r*f;} }
    const want=d<1.15&&near||e.stag>0?0:e.sp*(near?.45:1),m2=Math.max(1,Math.hypot(mx,mz)); const ox=e.x,oz=e.z,kb=Math.exp(-dt*7); e.vx*=kb;e.vz*=kb; e.wx=(e.wx||0)+(mx/m2*want-(e.wx||0))*Math.min(1,dt*8); e.wz=(e.wz||0)+(mz/m2*want-(e.wz||0))*Math.min(1,dt*8); e.x+=(e.wx+e.vx)*dt; e.z+=(e.wz+e.vz)*dt; resolve(W.cols,e,.38);
    const mv=Math.hypot(e.x-ox,e.z-oz)/dt; const w=clamp(Math.hypot(e.wx,e.wz)/e.sp,0,1)*Math.min(1,mv/1.2); e.walk+=(w-e.walk)*Math.min(1,dt*10); e.ph+=e.walk*e.sp*dt*2.35; const ty=near||e.walk<.2?Math.atan2(dx,dz):Math.atan2(e.wx,e.wz); let dy=ty-e.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy)); e.yaw+=dy*Math.min(1,dt*9); }
  if(S.mode==='play'&&S.kills>=L.total&&enemies.every(e=>e.dead>.9))end(true); }
function visuals(dt){ U.uT.value+=dt; P.kick*=Math.exp(-dt*13); shake*=Math.exp(-dt*6); $('hurt').style.opacity*=Math.exp(-dt*3.5); aim();
  P.swx+=((clamp(look.x,-.06,.06))-P.swx)*Math.min(1,dt*12); P.swy+=((clamp(look.y,-.06,.06))-P.swy)*Math.min(1,dt*12); look.x=look.y=0;
  const pt=cam.aspect<1?.045:0; gun.position.set(GUN0.x-pt+Math.cos(P.bob)*.0045*P.mv+P.swx*.16,GUN0.y-Math.abs(Math.sin(P.bob))*.005*P.mv-P.swy*.12+Math.sin(U.uT.value*1.4)*.0008+clamp(P.vy*.0014,-.01,.01),GUN0.z+P.kick*.028); gun.rotation.set(P.kick*.13+P.swy*.6,.045+P.swx*.9,P.swx*.8);
  flash.material.uniforms.a.value*=Math.exp(-dt*38); flashL.intensity*=Math.exp(-dt*26); $('cross').style.setProperty('--s',(P.kick*9+P.mv*4).toFixed(1)+'px');
  for(const t of tracers){ if(t.visible){t.life-=dt;t.material.opacity=Math.max(0,t.life/.06);if(t.life<=0)t.visible=false;} }
  for(let i=enemies.length;i--;){ const e=enemies[i],r=e.m.root; r.position.set(e.x,0,e.z); r.rotation.y=e.yaw; poseEnemy(e,dt); e.m.mat.u.uFlash.value=e.flash*.2; const u=e.bar.material.uniforms; u.v.value=e.hp/3; u.g.value+=(e.hp/3-u.g.value)*Math.min(1,dt*5);
    if(e.dead){ const f=clamp(e.dead/.55,0,1); e.m.mesh.rotation.x=-1.45*f*f; e.m.mesh.position.y=.13*f*f; e.m.mat.u.uDis.value=clamp((e.dead-.45)/1.1,0,1); if(e.dead>.5&&e.dead<1.4)puff(o3.set(e.x-Math.sin(e.yaw)*rnd(0,1.6)+rnd(-.2,.2),rnd(.1,.35),e.z-Math.cos(e.yaw)*rnd(0,1.6)+rnd(-.2,.2)),rv(.3,o3.set(0,1,0),1),rnd(.5,1),rnd(.02,.045),5,1.5,.3,true,-1.2); if(e.dead>.95)e.m.mesh.castShadow=false; if(e.dead>1.65){scene.remove(r);e.m.free();e.bar.material.dispose();enemies.splice(i,1);} } }
  if(L.night){ nextFlash-=dt; if(nextFlash<=0){flashSky=1;nextFlash=rnd(9,18);setTimeout(()=>S.mode==='play'&&A.play('thunder'),900);} flashSky*=Math.exp(-dt*5); const f=flashSky*(.6+.4*Math.sin(U.uT.value*60)); sky.material.uniforms.uF.value=f; sun.intensity=1.5+f*5; wx.u.uF.value=f; } else sky.material.uniforms.uF.value=0;
  fxTick(dt); wx.u.uC.value.copy(cam.position); }
function render(){ VH.value=innerHeight*pr/(2*Math.tan(cam.fov*Math.PI/360)); if(U.uWet.value){ mcam.projectionMatrix.copy(cam.projectionMatrix); mcam.projectionMatrixInverse.copy(cam.projectionMatrixInverse); mcam.position.copy(cam.position); mcam.position.y*=-1; mcam.rotation.set(-cam.rotation.x,cam.rotation.y,0,'YXZ'); mcam.updateMatrixWorld(); const gr=W.group.getObjectByName('ground'),of=W.group.getObjectByName('flagOut'),di=W.group.getObjectByName('dirt'); gr.visible=of.visible=di.visible=gun.visible=wx.spl.visible=false; R.setRenderTarget(mir); R.clear(); R.render(scene,mcam); R.setRenderTarget(null); gr.visible=of.visible=di.visible=gun.visible=wx.spl.visible=true; R.shadowMap.autoUpdate=false; } comp.render(); R.shadowMap.autoUpdate=true; }

/* ---------- screens ---------- */
function banner(t){ const b=$('ban'); b.textContent=t; b.classList.remove('on'); void b.offsetWidth; b.classList.add('on'); }
function hud(){ $('cnt').textContent=L.total-S.kills; $('hpn').textContent=S.hp; $('fill').style.transform=$('lag').style.transform=`scaleX(${S.hp/100})`; $('best').textContent=`第${S.level+1}关 · ${L.name}　最佳 ${fmt(store.get(S.level))}`; }
const bests=()=>`<p>最佳　第1关 ${fmt(store.get(0))}　·　第2关 ${fmt(store.get(1))}</p>`;
function ui(){ const c=$('card'),m=S.mode; document.body.classList.toggle('play',m==='play'); document.body.classList.toggle('touch',touch); if(m==='play')return; const btn=(id,t,a)=>`<button data-a="${id}"${a?' class="alt"':''}>${t}</button>`;
  if(m==='menu') c.innerHTML=`<h1>守住庭院</h1><p>守到最后一个敌人倒下。每个敌人要打三枪，别让他们近身。</p><p class="keys"><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> 走动　鼠标 看　左键 射击　<kbd>空格</kbd> 跳</p><p class="tk">左手拖动走，右手拖动看。按住“射击”时也能转动视角。</p>${bests()}${btn('l0','第1关　黄昏')}${btn('l1','第2关　雨夜',1)}<p class="keys">按 <kbd>1</kbd> 或 <kbd>2</kbd> 开始</p>`;
  if(m==='pause') c.innerHTML=`<h1>暂停</h1><p class="keys">点“继续”或按 <kbd>P</kbd></p>${btn('go','继续')}${btn('re','重新开始',1)}`;
  if(m==='lose') c.innerHTML=`<h1>庭院失守</h1><p>还剩 ${L.total-S.kills} 个敌人。</p><p class="keys">按 <kbd>R</kbd> 重来</p>${btn('re','重新开始')}${btn('menu','选关',1)}`;
  if(m==='win'){ const last=S.level===1; c.innerHTML=`<h1>${last?'天亮了':'庭院守住了'}</h1><p class="big">用时 ${S.time.toFixed(1)} 秒${S.rec?'　新纪录':''}</p>${bests()}<p class="keys">${last?'':'按 <kbd>N</kbd> 去第2关　'}<kbd>R</kbd> 再打一次</p>${last?btn('l0','回到第1关'):btn('l1','去第2关　雨夜')}${btn('re','再打一次',1)}`; } }
let busy=false;
function act(a){ if(busy)return; if((a==='l0'||a==='l1')&&W.i!==+a[1]){ busy=true; A.initAudio(); $('card').innerHTML='<h1>'+LEVELS[a[1]].name+'</h1><p>正在布置庭院……</p>'; lock(); setTimeout(()=>{busy=false;start(+a[1]);last=performance.now();},60); return; }
  if(a==='l0'||a==='l1')start(+a[1]); else if(a==='re')start(S.level); else if(a==='menu'){S.mode='menu';ui();return;} else if(a==='go'){S.mode='play';A.initAudio();ui();} lock(); }
function lock(){ if(touch)return; try{const p=R.domElement.requestPointerLock();if(p&&p.catch)p.catch(()=>{});}catch{} }
$('panel').addEventListener('click',e=>{const a=e.target.dataset.a;if(a)act(a);});
let muted=false; $('mute').onclick=()=>{muted=!muted;A.setMute(muted);$('mute').textContent='声音：'+(muted?'关':'开');};
const pause=()=>{ if(S.mode==='play'){S.mode='pause';fire=false;ui();} };
document.addEventListener('pointerlockchange',()=>{ if(!document.pointerLockElement)pause(); }); addEventListener('blur',()=>{for(const k in K)K[k]=false;fire=false;if(S.mode==='play'&&!GAME.manual)pause();}); document.addEventListener('visibilitychange',()=>document.hidden&&pause());

/* ---------- input ---------- */
const K={},joy={x:0,y:0},look={x:0,y:0}; let fire=false,jump=false;
const turn=(dx,dy)=>{P.yaw-=dx;P.pitch=clamp(P.pitch-dy,-1.45,1.45);look.x+=dx;look.y+=dy;};
addEventListener('keydown',e=>{ if(['Space','ArrowUp','ArrowDown'].includes(e.code))e.preventDefault(); if(e.repeat)return; K[e.code]=true; const m=S.mode,c=e.code; if(c==='Space'&&m==='play')jump=true;
  if(m==='play'){ if(c==='KeyP'){pause();document.exitPointerLock&&document.exitPointerLock();} return; }
  if(m==='menu'){ if(c==='Digit1'||c==='Enter')act('l0'); if(c==='Digit2')act('l1'); } else if(m==='pause'){ if(c==='KeyP'||c==='Enter')act('go'); if(c==='KeyR')act('re'); } else { if(c==='KeyR')act('re'); if(m==='win'&&S.level===0&&(c==='KeyN'||c==='Enter'))act('l1'); if(m==='win'&&S.level===1&&c==='Digit1')act('l0'); } });
addEventListener('keyup',e=>K[e.code]=false);
addEventListener('mousemove',e=>{ if(S.mode==='play'&&!touch&&Math.abs(e.movementX)<400&&Math.abs(e.movementY)<400)turn(e.movementX*.0022,e.movementY*.0022); });
R.domElement.addEventListener('mousedown',e=>{ if(S.mode!=='play'||touch)return; if(!document.pointerLockElement)lock(); if(e.button===0){fire=true;shoot();} }); addEventListener('mouseup',e=>{if(e.button===0)fire=false;}); addEventListener('contextmenu',e=>e.preventDefault());
const T={}; const isIn=(id,x,y)=>{const r=$(id).getBoundingClientRect();return Math.hypot(x-r.x-r.width/2,y-r.y-r.height/2)<r.width/2+8;};
addEventListener('touchstart',e=>{ if(!touch){touch=true;ui();} if(S.mode!=='play')return; e.preventDefault(); for(const t of e.changedTouches){ const x=t.clientX,y=t.clientY; let k='look'; if(isIn('fire',x,y)){k='fire';fire=true;shoot();} else if(isIn('jump',x,y)){k='jump';jump=true;} else if(x<innerWidth*.42&&!Object.values(T).some(q=>q.k==='joy')){k='joy';const s=$('stick').style;s.left=x-60+'px';s.top=y-60+'px';s.bottom='auto';} T[t.identifier]={k,x,y,x0:x,y0:y}; } },{passive:false});
addEventListener('touchmove',e=>{ if(S.mode!=='play')return; e.preventDefault(); for(const t of e.changedTouches){ const q=T[t.identifier]; if(!q)continue; if(q.k==='joy'){ let a=(t.clientX-q.x0)/48,b=(t.clientY-q.y0)/48; const l=Math.max(1,Math.hypot(a,b)); joy.x=a/l;joy.y=b/l; $('knob').style.transform=`translate(${joy.x*36}px,${joy.y*36}px)`; } else if(q.k!=='jump') turn((t.clientX-q.x)*.0062,(t.clientY-q.y)*.0055); q.x=t.clientX;q.y=t.clientY; } },{passive:false});
const tend=e=>{ for(const t of e.changedTouches){ const q=T[t.identifier]; if(!q)continue; if(q.k==='joy'){joy.x=joy.y=0;const s=$('stick').style;s.left=s.top=s.bottom='';$('knob').style.transform='';} if(q.k==='fire')fire=false; delete T[t.identifier]; } }; addEventListener('touchend',tend); addEventListener('touchcancel',tend);

/* ---------- loop ---------- */
let last=0,acc=0,frames=0,slow=0,menuT=0;
function frame(now){ requestAnimationFrame(frame); const raw=(now-last)/1000; last=now; const dt=clamp(raw,0,.05); if(GAME.manual)return;
  if(S.mode==='play')update(dt); else if(S.mode==='menu'){ menuT+=dt; P.x=Math.sin(menuT*.07)*5; P.z=15.5; P.yaw=Math.sin(menuT*.07)*.3; P.pitch=.03; gun.visible=false; } if(S.mode!=='menu')gun.visible=true;
  if(S.mode!=='pause')visuals(dt); render(); $('clock').textContent=S.time.toFixed(1);
  acc+=raw;frames++; if(acc>1.5){ const f=frames/acc; GAME.fps=f; if(f<42&&!document.hidden){ if(++slow>1&&pr>.7){pr=Math.max(.7,pr*.82);resize();slow=0;} } else slow=0; acc=frames=0; } }
const GAME=window.GAME={S,P,K,get enemies(){return enemies},get W(){return W},get nav(){return nav},LEVELS,start,shoot,clear,R,cam,scene,counts:A.counts,manual:false,fps:0,touch:()=>touch,
  sim(sec,each){ for(let t=0;t<sec&&S.mode==='play';t+=1/60){ if(each)each(); update(1/60); visuals(1/60); } }, draw(){aim();render();$('clock').textContent=S.time.toFixed(1);} };
setTimeout(()=>{ load(0); ui(); requestAnimationFrame(t=>{last=t;frame(t);}); },30);
