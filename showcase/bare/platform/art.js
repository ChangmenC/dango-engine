// Everything visual: sky, sea, islands, props, player model, particles. No game rules here.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let seed = 7;
export const rnd = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * seed / 4294967296; };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
  const h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
export const SUN = new THREE.Vector3(-9, 15, 9).normalize();
const HORIZON = new THREE.Color('#bfe6fa'), ZENITH = new THREE.Color('#1f7fd6');
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, ...o });
const shadow = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };

function paint(geo, fn) { // per-vertex colour from position + normal
  const p = geo.attributes.position, n = geo.attributes.normal, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i), n?.getY(i) ?? 0); col.toArray(c, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}

export function makeSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { a: { value: HORIZON }, b: { value: ZENITH }, s: { value: SUN } },
    vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform vec3 a,b,s; void main(){ vec3 v=normalize(d); float h=max(v.y,0.);
      vec3 c=mix(a,b,1.-exp(-h*4.6)); float k=max(dot(v,s),0.); c+=vec3(1.,.85,.6)*(pow(k,900.)*6.+pow(k,40.)*.25+pow(k,6.)*.1);
      gl_FragColor=vec4(c,1.); }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), mat); sky.frustumCulled = false; sky.renderOrder = -1;
  const envScene = new THREE.Scene(), g = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, 6.3, Math.PI * .53, 1.5), new THREE.MeshBasicMaterial({ color: '#6fae9a', side: THREE.BackSide }));
  envScene.add(new THREE.Mesh(sky.geometry, mat), g);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, .02).texture; scene.environmentIntensity = .55; pm.dispose();
  scene.background = HORIZON.clone(); scene.fog = new THREE.Fog(HORIZON, 45, 190); scene.add(sky);
}

export function makeSea(scene) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, hz: { value: HORIZON }, s: { value: SUN }, deep: { value: new THREE.Color('#1583c4') }, shal: { value: new THREE.Color('#3fc3dc') } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w; uniform float t; uniform vec3 hz,s,deep,shal;
      vec2 h2(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
      float vor(vec2 p){ vec2 i=floor(p),f=fract(p); float a=8.,b=8.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y),o=.5+.42*sin(t*.7+6.28*h2(i+g)); float d=length(g+o-f); if(d<a){b=a;a=d;}else b=min(b,d);} return b-a; }
      void main(){ vec3 v=cameraPosition-w; float D=length(v); v/=D; vec2 p=w.xz*.3;
        float near=exp(-D*.022), e=vor(p+vec2(t*.05,0.)), e2=vor(p*.37-vec2(t*.03,.0));
        vec3 c=mix(deep,shal,.35+.45*smoothstep(0.,.8,e2)); c=mix(c,vec3(.85,.98,1.),(1.-smoothstep(.02,.09,e))*.3*near);
        vec3 n=normalize(vec3(sin(p.x*5.+t+e*3.)*.06,1.,cos(p.y*6.-t*.8+e2*4.)*.06)); float f=pow(1.-max(dot(v,n),0.),4.);
        c=mix(c,hz,f*.6); c+=vec3(1.,.92,.75)*pow(max(dot(n,normalize(v+s)),0.),260.)*1.2;
        c=mix(c,hz,smoothstep(60.,230.,D)); gl_FragColor=vec4(c,1.); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), mat); m.position.set(20, -14, -60); scene.add(m);
  return t => { mat.uniforms.t.value = t; };
}

export function makeClouds(scene) {
  const blobs = [];
  const cloud = (x, y, z, s) => { const n = 5 + (rnd() * 4 | 0); for (let i = 0; i < n; i++) { const k = i / (n - 1) - .5; blobs.push([x + k * 5.2 * s, y + rnd(-.2, .35) * s, z + rnd(-.8, .8) * s, s * (1.55 - Math.abs(k) * 1.9) * rnd(.85, 1.15)]); } };
  for (let i = 0; i < 20; i++) cloud(rnd(-85, 135), rnd(9, 34), rnd(-120, -52), rnd(1.6, 3.6));
  for (let i = 0; i < 13; i++) cloud(rnd(-35, 85), rnd(-11, -7), rnd(-48, -16), rnd(.9, 2));
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), std('#e9f2f8', { roughness: 1, emissive: '#bfdcf2', emissiveIntensity: .22 }), blobs.length), o = new THREE.Object3D();
  blobs.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.scale.set(s * 1.15, s * .78, s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.frustumCulled = false; scene.add(mesh);
  return t => { mesh.position.x = Math.sin(t * .02) * 6; };
}

const GRASS = ['#69bf45', '#8fd957', '#4fa83c'].map(c => new THREE.Color(c)), DIRT = new THREE.Color('#8a5f3f');
const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true });
const ROCK = ['#b9a184', '#9c8369', '#cdb797', '#7d6a5b'].map(c => new THREE.Color(c));

// x0..x1, top height, straight = depth of the vertical wall, deep = total depth of the tapered underside
export function island(scene, { x0, x1, top, z = 3, straight = 1.2, deep = 6, cz = 0 }) {
  const w = x1 - x0, cx = (x0 + x1) / 2, d = z * 2, S = Math.max(2, Math.round(w * 2.5)), D = Math.max(2, Math.round(d * 2.5));
  const cap = new THREE.BoxGeometry(w, .45, d, S, 1, D), p = cap.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), Z = p.getZ(i);
    if (y < 0) { y -= noise((x + cx) * 1.9, top, (Z + cz) * 1.9) * .55 - .1; x *= 1 + .05 / (w / 2); Z *= 1 + .05 / z; }
    p.setXYZ(i, x, y, Z);
  }
  paint(cap, (c, x, y, Z, ny) => {
    const X = x + cx, W = Z + cz, a = noise(X * .55, 3, W * .55), b = noise(X * 2.3, 9, W * 2.3);
    c.copy(GRASS[0]).lerp(GRASS[1], a * .9).lerp(GRASS[2], b * .4);
    if (ny < .5) c.multiplyScalar(y < 0 ? .72 : 1.02); else { const e = Math.min(w / 2 - Math.abs(x), z - Math.abs(Z)); if (e < .3) c.lerp(GRASS[1], .55); }
  });
  const capM = shadow(new THREE.Mesh(cap, grassMat)); capM.position.set(cx, top - .225, cz); scene.add(capM);
  const H = straight + deep, R = Math.max(5, Math.round(H * 1.5)); let rock = new THREE.BoxGeometry(w - .1, H, d - .1, Math.max(3, Math.round(w * 1.1)), R, 6);
  const q = rock.attributes.position;
  for (let i = 0; i < q.count; i++) {
    let x = q.getX(i), y = q.getY(i), Z = q.getZ(i); const dn = H / 2 - y, X = x + cx, Y = y + top, W = Z + cz;
    const k = Math.max(0, (dn - straight) / deep), s = 1 - Math.pow(k, 1.35) * .82, n = noise(X * .9, Y * .9, W * .9);
    const inn = (n * .22) + k * n * 1.1;
    x = x * s - Math.sign(x) * Math.min(Math.abs(x) * .5, inn); Z = Z * s - Math.sign(Z) * Math.min(Math.abs(Z) * .5, inn);
    if (k > 0) y += (noise(X * .7, 5, W * .7) - .5) * 2.2 * k;
    q.setXYZ(i, x, y, Z);
  }
  rock = rock.toNonIndexed(); const r = rock.attributes.position, col = new Float32Array(r.count * 3), c = new THREE.Color();
  for (let i = 0; i < r.count; i += 3) {
    const y = (r.getY(i) + r.getY(i + 1) + r.getY(i + 2)) / 3, x = r.getX(i) + cx, dn = H / 2 - y;
    c.copy(ROCK[0]).lerp(ROCK[1], noise(x * .3, y * 1.7, 2)).lerp(ROCK[2], hash(i, 1, 2) * .45).lerp(ROCK[3], Math.min(.6, dn / H * .7));
    if (dn < 1) c.lerp(DIRT, (1 - dn) * .75);
    for (let j = 0; j < 3; j++) c.toArray(col, (i + j) * 3);
  }
  rock.setAttribute('color', new THREE.BufferAttribute(col, 3)); rock.computeVertexNormals();
  const rm = shadow(new THREE.Mesh(rock, rockMat)); rm.position.set(cx, top - .3 - H / 2, cz); scene.add(rm);
}

export function farIslands(scene) {
  for (const [x, y, z, s] of [[-20, -3, -34, 5], [6, 2, -46, 4], [30, -5, -38, 6], [58, 5, -44, 5], [74, -2, -60, 9], [-46, 6, -66, 8], [22, 12, -78, 6]]) {
    island(scene, { x0: x - s, x1: x + s, top: y, z: s * .7, cz: z, straight: .8, deep: s * 1.5 });
    for (let i = 0; i < 3; i++) trees.push([x + rnd(-.65, .65) * s, y, z + rnd(-.4, .4) * s, rnd(1.1, 1.9)]);
  }
}
export const trees = [];
function scatter(scene, geo, mat, list, cast = true) {
  const m = shadow(new THREE.InstancedMesh(geo, mat, list.length), cast), o = new THREE.Object3D();
  list.forEach((l, i) => { o.position.set(l[0], l[1], l[2]); o.scale.setScalar(l[3] ?? 1); o.rotation.set(0, l[4] ?? rnd(0, 6.3), 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (l[5]) m.setColorAt(i, new THREE.Color(l[5])); });
  m.computeBoundingSphere(); scene.add(m); return m;
}
export function dressing(scene, spots) { // spots: [x0, x1, y] grass strips
  const leaf = [[0, 1.75, 0, .78], [.42, 1.4, .2, .5], [-.45, 1.45, -.1, .52], [.05, 2.3, -.05, .5]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, 2).translate(x, y, z));
  const crown = paint(mergeGeometries(leaf), (c, x, y, z) => c.set('#2f8f4a').lerp(new THREE.Color('#9be05a'), Math.min(1, Math.max(0, (y - 1.05) / 1.7)) * .85 + noise(x * 4, y * 4, z * 4) * .15));
  const cp = crown.attributes.position; for (let i = 0; i < cp.count; i++) { const n = 1 + (noise(cp.getX(i) * 5, cp.getY(i) * 5, cp.getZ(i) * 5) - .5) * .12; cp.setXYZ(i, cp.getX(i) * n, cp.getY(i), cp.getZ(i) * n); } crown.computeVertexNormals();
  scatter(scene, crown, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85 }), trees.map((t, i) => [...t, i]));
  scatter(scene, new THREE.CylinderGeometry(.1, .17, 1.3, 9).translate(0, .62, 0), std('#7b5236'), trees.map((t, i) => [...t, i]));
  const blade = mergeGeometries([[0, 0, 0], [.08, .5, .05], [-.07, -.5, .03], [.01, .3, -.08]].map(([x, r, z]) => new THREE.ConeGeometry(.028, .26, 4).translate(0, .12, 0).rotateZ(r * .7).rotateX(z * 4).translate(x, 0, z)));
  const tufts = [], flowers = [], stones = [], bushes = [];
  for (const [a, b, y] of spots) {
    for (let i = 0; i < (b - a) * 9; i++) { const f = rnd() < .5; tufts.push([rnd(a + .2, b - .2), y, f ? rnd(1.5, 2.85) : rnd(-2.85, -1.4), rnd(.7, 1.35), undefined, rnd() < .5 ? '#7fce4c' : '#59b03f']); }
    for (let i = 0; i < (b - a) * 1.5; i++) flowers.push([rnd(a + .3, b - .3), y, rnd() < .4 ? rnd(2, 2.8) : rnd(-2.8, -1.8), rnd(.8, 1.2), undefined, ['#ff8fb3', '#fff3f0', '#ffd84f', '#b79cff'][rnd() * 4 | 0]]);
    for (let i = 0; i < (b - a) * .35; i++) stones.push([rnd(a + .4, b - .4), y + .03, rnd() < .4 ? 2.65 : rnd(-2.8, -2.4), rnd(.12, .3)]);
    for (let i = 0; i < (b - a) * .3; i++) bushes.push([rnd(a + .5, b - .5), y + .12, -2.6, rnd(.3, .48), undefined, rnd() < .5 ? '#4aa846' : '#6cc04a']);
  }
  scatter(scene, blade, std('#ffffff', { roughness: .9 }), tufts, false);
  const petal = mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.SphereGeometry(.05, 8, 6).scale(1, .5, 1).translate(Math.cos(i * 1.257) * .065, .27, Math.sin(i * 1.257) * .065)));
  scatter(scene, petal, std('#ffffff'), flowers); scatter(scene, new THREE.SphereGeometry(.04, 8, 6).translate(0, .29, 0), std('#ffb81f'), flowers.map(f => f.slice(0, 4)), false);
  scatter(scene, new THREE.CylinderGeometry(.012, .012, .26, 5).translate(0, .13, 0), std('#4d9a3b'), flowers.map(f => f.slice(0, 4)), false);
  scatter(scene, new THREE.DodecahedronGeometry(1, 0).scale(1.2, .75, 1), std('#b5ab9d', { flatShading: true, roughness: .95 }), stones);
  scatter(scene, new THREE.IcosahedronGeometry(1, 2).scale(1.2, .85, 1), std('#ffffff', { roughness: .9 }), bushes);
}
export function pathTiles(scene, list) {
  scatter(scene, new RoundedBoxGeometry(.82, .1, 1.25, 3, .045), std('#ffffff', { roughness: .85 }), list.map(([x, y, z = 0]) => [x, y - .035, z + rnd(-.08, .08), rnd(.92, 1.05), rnd(-.09, .09), ['#efe3c8', '#e3d4b4', '#f5ecd6'][rnd() * 3 | 0]]), false);
}

export function starGeo(r, depth, bevel = .04) {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, k = i % 2 ? r * .5 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -depth / 2);
}
const gold = std('#ffbf1f', { metalness: .75, roughness: .24, emissive: '#ff9d00', emissiveIntensity: .5 });
export function coin(scene, x, y) {
  const g = new THREE.Group(), disc = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.34, .34, .09, 40).rotateX(Math.PI / 2), gold)), rim = shadow(new THREE.Mesh(new THREE.TorusGeometry(.34, .055, 12, 40), gold));
  const st = new THREE.Mesh(starGeo(.17, .11, .015), std('#fff0a8', { metalness: .4, roughness: .3, emissive: '#ffcf4a', emissiveIntensity: .5 }));
  g.add(disc, rim, st); g.position.set(x, y, 0); scene.add(g); return g;
}

const box = (w, h, d, mat, r = .06, seg = 3) => shadow(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat));
export function platform(scene, w, h, d, color, glow) { // origin = top surface centre
  const g = new THREE.Group(), wood = std('#f3e6cc', { roughness: .7 }), n = Math.round(w / .5);
  for (let i = 0; i < n; i++) { const b = box(w / n - .035, h * .55, d - .24, i % 2 ? wood : std('#e6d2ab', { roughness: .7 }), .03, 2); b.position.set((i + .5) / n * w - w / 2, -h * .275, 0); g.add(b); }
  const trim = std(color, { roughness: .45, metalness: .1 }), lit = std(glow, { emissive: glow, emissiveIntensity: 1.6 });
  for (const s of [-1, 1]) { const b = box(w, h, .14, trim, .05); b.position.set(0, -h / 2, s * (d / 2 - .07)); const l = new THREE.Mesh(new RoundedBoxGeometry(w * .8, h * .22, .03, 2, .012), lit); l.position.set(0, -h * .5, s * (d / 2 + .005)); g.add(b, l); }
  const under = box(w - .2, h * .5, d - .2, trim, .05); under.position.y = -h * .74; g.add(under); scene.add(g); return g;
}
export function thrusters(g, w, h) {
  const m = std('#40597a', { metalness: .5, roughness: .4 }), f = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5fe6ff').multiplyScalar(1.6), transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }), fl = [];
  for (const x of [-1, 1]) for (const z of [-.9, .9]) { const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.16, .25, .28, 18), m)); c.position.set(x * w * .33, -h - .1, z); const j = new THREE.Mesh(new THREE.ConeGeometry(.17, .8, 16, 1, true).rotateX(Math.PI).translate(0, -.4, 0), f); j.position.set(c.position.x, -h - .22, z); g.add(c, j); fl.push(j); }
  return t => fl.forEach((j, i) => j.scale.set(1, .85 + .2 * Math.sin(t * 23 + i * 2), 1));
}
export function rail(scene, x0, x1, y) { // dotted guide showing where the platform travels
  const n = Math.round((x1 - x0) / .7), m = new THREE.InstancedMesh(new THREE.SphereGeometry(.07, 10, 8), new THREE.MeshBasicMaterial({ color: '#e9fbff' }), n * 2), o = new THREE.Object3D();
  for (let i = 0; i < n; i++) for (const s of [0, 1]) { o.position.set(x0 + (i + .5) / n * (x1 - x0), y, s ? 1.75 : -1.75); o.updateMatrix(); m.setMatrixAt(i * 2 + s, o.matrix); } scene.add(m);
}
export function spikes(scene, x0, x1) {
  const cones = [], r = 5, n = 15; for (let i = 0; i < r; i++) for (let j = 0; j < n; j++) cones.push([x0 + .22 + i * (x1 - x0 - .44) / (r - 1), .1, -2.72 + j * 5.44 / (n - 1), i % 2 === j % 2 ? 1 : .82]);
  const base = box(x1 - x0, .16, 5.92, std('#5b2430', { roughness: .6 }), .05); base.position.set((x0 + x1) / 2, .03, 0); scene.add(base);
  scatter(scene, new THREE.ConeGeometry(.15, .62, 20).translate(0, .31, 0), std('#ff3b3f', { roughness: .32, metalness: .15, emissive: '#d00018', emissiveIntensity: .28 }), cones);
}
export function liftFrame(scene, x0, x1, top) {
  const m = std('#3f6f9e', { metalness: .35, roughness: .45 }), y = std('#ffc63d', { roughness: .5 });
  for (const x of [x0 + .1, x1 - .1]) { const p = box(.22, top + 1.7, .22, m, .05); p.position.set(x, (top + 1.7) / 2, -1.95); scene.add(p); for (let i = 0; i < 5; i++) { const b = box(.26, .16, .26, y, .04, 2); b.position.set(x, .6 + i * (top + .4) / 4, -1.95); scene.add(b); } }
  const b = box(x1 - x0 + .3, .3, .34, y, .08); b.position.set((x0 + x1) / 2, top + 1.75, -1.95); scene.add(b);
  const a = new THREE.Shape(); a.moveTo(0, .42); a.lineTo(.4, 0); a.lineTo(.15, 0); a.lineTo(.15, -.4); a.lineTo(-.15, -.4); a.lineTo(-.15, 0); a.lineTo(-.4, 0);
  const am = new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffe27a').multiplyScalar(1.3), side: 2 }), arrows = [];
  for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(new THREE.ShapeGeometry(a), am); q.position.set((x0 + x1) / 2, 0, -1.95); scene.add(q); arrows.push(q); }
  return t => arrows.forEach((q, i) => { const k = (t * .22 + i / 3) % 1; q.position.y = .6 + k * (top + .4); q.scale.setScalar(Math.sin(k * Math.PI) * .9 + .001); });
}
export function spring(scene, x, y) {
  const g = new THREE.Group(), base = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.05, .12, 40), std('#40597a', { metalness: .4, roughness: .4 }))); base.position.y = .06;
  const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 6; pts.push(new THREE.Vector3(Math.cos(a) * .5, i / 90, Math.sin(a) * .5)); }
  const coil = shadow(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .05, 8), std('#e8eef5', { metalness: .85, roughness: .25 }))); coil.position.y = .1;
  const top = new THREE.Group(), plate = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.9, .86, .12, 40), std('#ff5fa2', { roughness: .4 }))), ring = new THREE.Mesh(new THREE.TorusGeometry(.6, .05, 10, 40).rotateX(Math.PI / 2), std('#fff', { emissive: '#ffd0e6', emissiveIntensity: 1.2 })); ring.position.y = .06; top.add(plate, ring);
  g.add(base, coil, top); g.position.set(x, y, 0); scene.add(g);
  return k => { coil.scale.y = .1 + k; top.position.y = .2 + k; }; // k = extension
}
export function flag(scene, x, z) {
  const g = new THREE.Group(), pole = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.06, .07, 2.9, 14), std('#f4f7fa', { roughness: .4 }))); pole.position.y = 1.45;
  const ball = shadow(new THREE.Mesh(new THREE.SphereGeometry(.13, 18, 12), gold)); ball.position.y = 2.95; const foot = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.34, .42, .18, 24), std('#cfc4b2'))); foot.position.y = .09;
  const geo = new THREE.PlaneGeometry(1.25, .78, 14, 4).translate(.65, 0, 0), mat = std('#9fb2c4', { side: 2, roughness: .8 }), cloth = shadow(new THREE.Mesh(geo, mat)); cloth.position.y = 2.4;
  g.add(pole, ball, foot, cloth); g.position.set(x, 0, z); scene.add(g); let k = 0; const off = new THREE.Color('#a9b8c6'), on = new THREE.Color('#ff7a2f');
  return (t, active, dt) => { k += ((active ? 1 : 0) - k) * Math.min(1, dt * 5); mat.color.copy(off).lerp(on, k); cloth.position.y = 1.55 + .85 * k; const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4 - t * 6) * .11 * p.getX(i)); p.needsUpdate = true; geo.computeVertexNormals(); };
}
export function goal(scene, x, y) {
  const g = new THREE.Group(), white = std('#fbf3e2', { roughness: .55 });
  for (const [r, h, yy] of [[1.5, .1, .05], [1.15, .1, .13]]) { const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(r, r + .06, h, 48), white)); c.position.y = yy; g.add(c); }
  const star = shadow(new THREE.Mesh(starGeo(.72, .22, .08), std('#ffcc33', { metalness: .35, roughness: .25, emissive: '#ffae00', emissiveIntensity: .75 }))); star.position.y = 1.55; g.add(star);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 9, 40, 1, true).translate(0, 4.6, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u; uniform float t; void main(){ float a=pow(1.-u.y,1.8)*(.3+.12*sin(u.x*44.+t*1.5)*sin(u.x*17.-t)); gl_FragColor=vec4(1.,.78,.32,a); }' })); g.add(beam);
  const arch = std('#ff7a5c', { roughness: .5 });
  for (const s of [-1, 1]) { const p = box(.3, 3.1, .3, arch, .1); p.position.set(s * 1.75, 1.55, -.7); g.add(p); const b = shadow(new THREE.Mesh(new THREE.SphereGeometry(.24, 20, 14), gold)); b.position.set(s * 1.75, 3.9, -.7); g.add(b); }
  const bar = box(4.3, .62, .34, arch, .12); bar.position.set(0, 3.35, -.7); g.add(bar);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.font = '700 74px "Microsoft YaHei",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('终　点', 256, 52);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; const lab = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .5), new THREE.MeshBasicMaterial({ map: tx, transparent: true })); lab.position.set(0, 3.35, -.52); g.add(lab);
  g.position.set(x, y, 0); scene.add(g);
  return (t, won) => { star.rotation.y = t * (won ? 5 : 1.4); star.position.y = 1.55 + Math.sin(t * 2) * .1; beam.material.uniforms.t.value = t; };
}
export function sign(scene, x, y, z) {
  const g = new THREE.Group(), w = std('#c58d55'), post = box(.12, 1.1, .12, std('#8a5c36'), .03); post.position.y = .55; const s = new THREE.Shape(); s.moveTo(-.55, -.22); s.lineTo(.35, -.22); s.lineTo(.65, 0); s.lineTo(.35, .22); s.lineTo(-.55, .22);
  const b = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .07, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }), w)); b.position.set(0, 1.05, .05); g.add(post, b); g.position.set(x, y, z); g.rotation.y = -.12; scene.add(g);
}
export function crate(scene, s) { const g = new THREE.Group(), a = std('#d99a55'), b = std('#a86c36'); g.add(box(s * .94, s * .94, s * .94, a, .03)); for (const x of [-1, 1]) for (const y of [-1, 1]) for (const r of [0, 1, 2]) { const e = box(s, s * .14, s * .14, b, .02, 2); e.position.set(0, x * s * .43, y * s * .43); const h = new THREE.Group(); h.add(e); if (r === 1) h.rotation.y = Math.PI / 2; if (r === 2) h.rotation.z = Math.PI / 2; g.add(h); } scene.add(g); return g; }
export function ball(scene, r) { const geo = paint(new THREE.SphereGeometry(r, 36, 24), (c, x, y, z) => c.set(Math.floor((Math.atan2(z, x) + Math.PI + 1e-4) / (Math.PI / 3)) % 2 ? '#ffffff' : '#ff5a5f')); const m = shadow(new THREE.Mesh(geo, std('#fff', { vertexColors: true, roughness: .35 }))); scene.add(m); return m; }

export function hero(scene) { // origin = feet; capsule r .35, 1.5 m tall
  const root = new THREE.Group(), body = new THREE.Group(), suit = std('#ff7d3b', { roughness: .45 }), pale = std('#fff6ea', { roughness: .5 }), dark = std('#22364f', { roughness: .25, metalness: .2 });
  const torso = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(.33, .62, 10, 32), suit)); torso.position.y = .82; body.add(torso);
  const belt = shadow(new THREE.Mesh(new THREE.TorusGeometry(.325, .05, 10, 36).rotateX(Math.PI / 2), pale)); belt.position.y = .62; body.add(belt);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(.27, 28, 18).scale(1, .78, .62), dark); visor.position.set(0, 1.14, .19); body.add(visor);
  const rim = shadow(new THREE.Mesh(new THREE.TorusGeometry(.255, .045, 10, 36).scale(1, .8, 1), pale)); rim.position.set(0, 1.14, .23); body.add(rim);
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8ff4ff').multiplyScalar(1.5) }), eyes = [];
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.042, 14, 10).scale(1, 1.5, .5), eye); e.position.set(s * .09, 1.15, .355); body.add(e); eyes.push(e); }
  const pack = box(.42, .46, .2, std('#2fa7a0', { roughness: .5 }), .08); pack.position.set(0, .86, -.36); body.add(pack);
  const ant = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .2, 8), dark)); ant.position.y = 1.52; const tip = new THREE.Mesh(new THREE.SphereGeometry(.05, 14, 10), eye); tip.position.y = 1.63; body.add(ant, tip);
  const feet = [], hands = [];
  for (const s of [-1, 1]) { const f = shadow(new THREE.Mesh(new THREE.SphereGeometry(.15, 20, 14).scale(.85, .66, 1.25), dark)); root.add(f); feet.push(f); const h = shadow(new THREE.Mesh(new THREE.SphereGeometry(.1, 18, 12), pale)); body.add(h); hands.push(h); }
  root.add(body); scene.add(root); let ph = 0, sq = 0, sv = 0, yaw = Math.PI / 2, lean = 0;
  return {
    root, kick(v) { sv += v; },
    update(dt, t, { speed, face, grounded, vy, won }) {
      let d = ((face - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; yaw += d * Math.min(1, dt * 14); root.rotation.y = won ? yaw + 0 : yaw;
      sv += (-sq * 260 - sv * 17) * dt; sq = Math.max(-.3, Math.min(.3, sq + sv * dt)); const st = 1 + sq + (grounded ? Math.sin(t * 2.4) * .008 : Math.min(.1, Math.abs(vy) * .008)); body.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
      const run = grounded ? Math.min(1, speed / 6) : 0; ph += dt * speed * 2.5; lean += (run * .17 - lean) * Math.min(1, dt * 10); body.rotation.x = lean; body.position.y = Math.abs(Math.sin(ph)) * .06 * run;
      for (const i of [0, 1]) { const s = i ? 1 : -1, a = Math.sin(ph + i * Math.PI), c = Math.cos(ph + i * Math.PI); feet[i].position.set(s * .15, .1 + (grounded ? Math.max(0, c) * .2 * run : .12 - i * .05), a * .34 * run + (grounded ? 0 : (i ? -.16 : .12))); feet[i].rotation.x = grounded ? -Math.max(0, c) * .5 * run : .35; hands[i].position.set(s * (.4 + (grounded ? 0 : .07)), won ? 1.45 + Math.sin(t * 12 + i) * .06 : grounded ? .7 : 1.02, -a * .3 * run); }
      const bl = (t % 3.4) < .12 ? .15 : 1; eyes.forEach(e => { e.scale.y = bl; });
    },
  };
}
export function particles(scene, N = 220) {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std('#fff', { roughness: .8, emissive: '#fff', emissiveIntensity: .12 }), N), P = [], o = new THREE.Object3D(), c = new THREE.Color(); m.frustumCulled = false; let k = 0;
  o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) { P.push({ l: 0 }); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); } scene.add(m);
  return {
    burst(x, y, z, n, colors, { sp = 3, up = 3, g = 9, size = .08, life = .7, flat = 1 } = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, s = sp * (.4 + Math.random() * .6); P[k] = { x, y, z, a: Math.cos(a) * s, b: up * (.3 + Math.random() * .7), c: Math.sin(a) * s * flat, g, s: size * (.6 + Math.random() * .8), l: life * (.6 + Math.random() * .4), L: life }; m.setColorAt(k, c.set(colors[Math.random() * colors.length | 0])); k = (k + 1) % N; } m.instanceColor.needsUpdate = true; },
    update(dt) { P.forEach((p, i) => { if (p.l <= 0) return; p.l -= dt; p.b -= p.g * dt; const f = 1 - dt * 1.6; p.a *= f; p.c *= f; p.x += p.a * dt; p.y += p.b * dt; p.z += p.c * dt; o.position.set(p.x, p.y, p.z); o.scale.setScalar(Math.max(0, p.s * Math.min(1, p.l / p.L * 1.8))); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; },
  };
}
