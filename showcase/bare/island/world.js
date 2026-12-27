// Look of the island: sky, sun, sea and see-through props.
import * as THREE from 'three';
export const SUN = new THREE.Vector3(-0.52, 0.66, 0.54).normalize();
const HAZE = new THREE.Color('#9dd3f2');
const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=mat2(1.6,1.2,-1.2,1.6)*p; a*=.5; } return s; }`;

export function makeSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN }, haze: { value: HAZE }, time: { value: 0 }, disc: { value: 1 } },
    vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: /* glsl */`varying vec3 d; uniform vec3 sun,haze; uniform float time,disc; ${NOISE}
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.);
        vec3 c=mix(haze,vec3(.09,.34,.78),pow(smoothstep(0.,.75,y),.62));
        if(v.y>0.02){ vec2 p=v.xz/(v.y+.16)*1.5+time*.006; float n=fbm(p); float a=smoothstep(.5,.74,n)*smoothstep(.02,.16,v.y);
          c=mix(c,mix(vec3(.80,.88,.96),vec3(1.12,1.09,1.04),smoothstep(.5,.85,fbm(p+sun.xz*.22)+.2)),a*.85); }
        float s=max(dot(v,sun),0.); c+=vec3(1.,.82,.55)*(pow(s,8.)*.12+pow(s,90.)*.35+disc*smoothstep(.9993,.9997,s)*8.);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), mat);
  const env = new THREE.Scene(); env.add(dome);
  mat.uniforms.disc.value = 0;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, 0, 0.1, 10).texture; pm.dispose();
  mat.uniforms.disc.value = 1;
  dome.scale.setScalar(300); dome.frustumCulled = false; dome.renderOrder = -1; scene.add(dome);
  scene.environmentIntensity = 0.62;
  scene.fog = new THREE.Fog(HAZE, 45, 108);
  const sun = new THREE.DirectionalLight('#ffe6bd', 3.0);
  sun.position.copy(SUN).multiplyScalar(50); sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 19, bottom: -19, near: 10, far: 90 });
  sun.shadow.normalBias = 0.035; sun.shadow.bias = -0.0002; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  return { dome, time: mat.uniforms.time };
}

// One top-down render of the island gives the sea its depth: clear shallows, foam on the shore.
export function dressSea(sea, solids, renderer) {
  const R = 26, rt = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType });
  const cam = new THREE.OrthographicCamera(-R, R, R, -R, 0, 60); cam.position.y = 30; cam.up.set(0, 0, -1); cam.lookAt(0, 0, 0);
  const s = new THREE.Scene(); s.background = new THREE.Color().setRGB(-6, 0, 0);
  const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float h; void main(){ vec4 w=modelMatrix*vec4(position,1.); h=w.y; gl_Position=projectionMatrix*viewMatrix*w; }', fragmentShader: 'varying float h; void main(){ gl_FragColor=vec4(h,0.,0.,1.); }' });
  for (const m of solids) { const c = new THREE.Mesh(m.geometry, hm); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); s.add(c); }
  renderer.setClearColor(0, 1); renderer.setRenderTarget(rt);
  s.background = null; const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2).translate(0, -6, 0), hm); s.add(g);
  renderer.render(s, cam); renderer.setRenderTarget(null);

  const u = { time: { value: 0 }, hmap: { value: rt.texture }, feet: { value: new THREE.Vector4() } };
  const m = sea.material = sea.material.clone(); m.side = THREE.FrontSide; m.depthWrite = false; m.roughness = 0.13; m.envMapIntensity = 1.25;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 wp;').replace('#include <project_vertex>', '#include <project_vertex>\nwp=(modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 wp; uniform float time; uniform sampler2D hmap; uniform vec4 feet; ${NOISE}
      float swell(vec2 p){ return vn(p*.55+vec2(time*.35,time*.2))*.55+vn(p*1.3+vec2(-time*.5,time*.42))*.27+vn(p*3.1+vec2(time*.8,-time*.6))*.09; }`)
      .replace('#include <map_fragment>', `
      vec2 q=wp.xz; vec2 uvh=vec2(q.x,-q.y)/${(R * 2).toFixed(1)}+.5;
      float bed=(uvh.x>0.&&uvh.x<1.&&uvh.y>0.&&uvh.y<1.)?texture2D(hmap,uvh).r:-6.;
      float dep=max(-bed,0.);
      vec3 deep=diffuseColor.rgb*vec3(.9,1.02,1.12), shal=vec3(.10,.66,.64);
      diffuseColor.rgb=mix(shal,deep,smoothstep(.1,3.6,dep));
      diffuseColor.rgb*=.86+.28*fbm(q*.07+time*.02);
      diffuseColor.a=mix(.30,.97,smoothstep(0.,3.,dep));
      float wob=vn(q*1.7+time*.25)*.22+vn(q*4.3-time*.3)*.12;
      float foam=smoothstep(.26,.10,dep+wob-.06+.07*sin(time*.9));
      float band=dep*2.1-time*.28+vn(q*.9)*.9; band=abs(fract(band)-.5)*2.;
      foam=max(foam,smoothstep(.80,.97,band)*smoothstep(1.7,.35,dep)*smoothstep(.32,.62,vn(q*3.+time*.2))*.75);
      float rr=length(q-feet.xy); foam=max(foam,feet.z*smoothstep(.13,.0,abs(rr-.45-.12*sin(time*7.)))*.8);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.93,.98,1.),foam); diffuseColor.a=max(diffuseColor.a,foam*.92);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.9,foam);')
      .replace('#include <normal_fragment_maps>', `
      { float e=.07, dist=length(cameraPosition-wp); float k=.62/(1.+dist*.035); float h0=swell(q);
        vec3 nw=normalize(vec3(-(swell(q+vec2(e,0.))-h0)/e*k,1.,-(swell(q+vec2(0.,e))-h0)/e*k)); normal=normalize((viewMatrix*vec4(nw,0.)).xyz); }`);
  };
  sea.receiveShadow = true; sea.castShadow = false;
  return u;
}

// Props between camera and player open a soft dithered hole, so the player is never hidden.
export const reveal = { eye: { value: new THREE.Vector3() }, who: { value: new THREE.Vector3() }, swayT: { value: 0 } };
export function makeRevealing(mesh, sway) {
  const m = mesh.material = mesh.material.clone();
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, reveal);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; uniform float swayT;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${sway ? 'transformed.xz+=vec2(sin(swayT*1.3+position.x*.8+position.y),cos(swayT*1.1+position.z*.8))*.035;' : ''}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nrp=(modelMatrix*vec4(transformed,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 rp; uniform vec3 eye,who;')
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 ax=who-eye; float L=length(ax); ax/=L; float t=dot(rp-eye,ax); float r=length(rp-eye-ax*t);
        float hide=(1.-smoothstep(.75,1.45,r))*(1.-smoothstep(L-1.0,L-.5,t));
        float n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))); if(n<hide*.92) discard; }`);
  };
  m.customProgramCacheKey = () => 'reveal' + !!sway;
}

export function makeHero() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const mat = (c, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
  const add = (geo, m, x, y, z, p = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
  const coral = mat('#ff6a45'), cream = mat('#fff0dc'), dark = mat('#22303c', 0.3), straw = mat('#f3cf7a', 0.8), navy = mat('#2b5d86');
  add(new THREE.CapsuleGeometry(0.33, 0.62, 10, 28), coral, 0, 0.8, 0);
  const face = add(new THREE.SphereGeometry(0.27, 24, 18), cream, 0, 1.06, 0.135); face.scale.set(1, 0.82, 0.86);
  for (const s of [-1, 1]) { add(new THREE.SphereGeometry(0.043, 12, 10), dark, s * 0.1, 1.09, 0.355).scale.y = 1.35; }
  const scarf = add(new THREE.TorusGeometry(0.315, 0.062, 10, 28), navy, 0, 0.8, 0); scarf.rotation.x = Math.PI / 2;
  add(new THREE.CylinderGeometry(0.5, 0.52, 0.045, 30), straw, 0, 1.32, 0);
  add(new THREE.CylinderGeometry(0.22, 0.3, 0.2, 26), straw, 0, 1.42, 0);
  add(new THREE.CylinderGeometry(0.297, 0.307, 0.06, 26), navy, 0, 1.365, 0);
  add(new THREE.BoxGeometry(0.4, 0.42, 0.2, 2, 2, 2), mat('#8b5a33', 0.8), 0, 0.72, -0.36);
  const limbs = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.position.set(s * 0.35, 0.82, 0); arm.rotation.z = s * 0.35; body.add(arm);
    add(new THREE.CapsuleGeometry(0.075, 0.2, 6, 12), coral, 0, -0.14, 0, arm); add(new THREE.SphereGeometry(0.09, 12, 10), cream, 0, -0.29, 0, arm);
    const leg = new THREE.Group(); leg.position.set(s * 0.15, 0.36, 0); g.add(leg);
    add(new THREE.CapsuleGeometry(0.1, 0.12, 6, 12), navy, 0, -0.12, 0, leg); add(new THREE.SphereGeometry(0.13, 14, 10), dark, 0, -0.28, 0.05, leg).scale.set(0.9, 0.6, 1.3);
    limbs.push([arm, leg, s]);
  }
  return { group: g, body, limbs };
}
