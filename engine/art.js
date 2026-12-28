// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Hand-made look of every built-in prop: islands, trees, coins, springs, flags, the player... kit.js decides where they go.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute as each, texture as picture } from 'three/tsl';

let seed = 7; export const reseed = () => { seed = 7; older = shapes; shapes = new Map(); };
export const rnd = (a = 0, b = 1) => { seed = (seed * 1664525 + 1013904223) >>> 0; return a + (b - a) * seed / 4294967296; };
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
function noise(x, y, z) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = sm(x - X), v = sm(y - Y), w = sm(z - Z);
  const h = (i, j, k) => hash(X + i, Y + j, Z + k);
  return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u), mix(h(0, 1, 0), h(1, 1, 0), u), v), mix(mix(h(0, 0, 1), h(1, 0, 1), u), mix(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .75, ...o });
const paints = new Map(), tone = (color, o) => { const k = color + JSON.stringify(o ?? 0); if (!paints.has(k)) paints.set(k, std(color, o)); return paints.get(k); }; // the same material for the same look, so that things can be drawn together
let shapes = new Map(), older = shapes;
/** A shape that is computed once and shared by every thing of that kind and size. */
export const once = (key, make) => { if (!shapes.has(key)) shapes.set(key, older.get(key) ?? make()); return shapes.get(key); };
/** Nobody needs this shape any more. */
export const forget = (key) => { const s = shapes.get(key); shapes.delete(key); if (older !== shapes) older.delete(key); for (const o of [s].flat()) (o?.geometry ?? o)?.dispose?.(); };
const shadow = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; return m; };

/** What looks alike is one material: Three.js builds the shader of every material anew, 6 ms each. A road with 140 street lamps had 140 kinds of light bulb. */
const looks = new Map(), lookOf = (m) => [m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness, m.side, m.vertexColors, m.flatShading, m.transparent, m.opacity, m.name, m.map?.uuid, m.type, m.colorNode && m.uuid].join();
const alike = (m) => { const k = lookOf(m); if (!looks.has(k)) looks.set(k, m); return looks.get(k); };
/** Props that never move, joined into one mesh per material and 24 m of ground: the same picture with a fraction of the draw calls. */
export function weld(stage, pile) {
  pile.updateMatrixWorld(true); const sets = new Map(), at = new THREE.Vector3();
  pile.traverse((o) => { if (!o.isMesh) return; const m = o.material; o.getWorldPosition(at); o.material = alike(m); const key = [lookOf(m), o.castShadow, o.receiveShadow, Math.round(at.x / 24), Math.round(at.z / 24) /* a small prop stands around 0: floor() would cut it in four */].join(); sets.has(key) ? sets.get(key).push(o) : sets.set(key, [o]); });
  for (const list of sets.values()) {
    if (list.length === 1 && list[0].parent === pile) { stage.add(list[0]); continue; }
    const { material, castShadow, receiveShadow } = list[0], keep = ['position', 'normal', ...(material.vertexColors ? ['color'] : []), ...(material.map ? ['uv'] : [])];
    const parts = list.map((o) => { const g = o.geometry.clone().applyMatrix4(o.matrixWorld); for (const k of Object.keys(g.attributes)) if (!keep.includes(k)) g.deleteAttribute(k); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.clearGroups(); return g; });
    const mesh = new THREE.Mesh(mergeGeometries(parts), material); Object.assign(mesh, { castShadow, receiveShadow }); mesh.userData.still = true; stage.add(mesh); for (const g of parts) g.dispose();
  }
}
function paint(geo, fn) { // per-vertex colour from position + normal
  const p = geo.attributes.position, n = geo.attributes.normal, c = new Float32Array(p.count * 3), col = new THREE.Color();
  for (let i = 0; i < p.count; i++) { fn(col, p.getX(i), p.getY(i), p.getZ(i), n?.getY(i) ?? 0); col.toArray(c, i * 3); }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3)); return geo;
}

export function makeClouds(scene, { min, max }, low) {
  const blobs = [], w = max[0] - min[0], back = min[2];
  const cloud = (x, y, z, s) => { const n = 5 + (rnd() * 4 | 0); for (let i = 0; i < n; i++) { const k = i / (n - 1) - .5; blobs.push([x + k * 5.2 * s, y + rnd(-.2, .35) * s, z + rnd(-.8, .8) * s, s * (1.55 - Math.abs(k) * 1.9) * rnd(.85, 1.15)]); } };
  for (let i = 0; i < 16 + w / 8; i++) cloud(rnd(min[0] - 80, max[0] + 80), max[1] + rnd(6, 28), back - rnd(50, 115), rnd(1.6, 3.6));
  if (low !== null) for (let i = 0; i < 6 + w / 7; i++) cloud(rnd(min[0] - 30, max[0] + 30), low + rnd(3, 6), back - rnd(14, 44), rnd(.9, 2));
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), std('#eef5fa', { roughness: 1, emissive: '#bfdcf2', emissiveIntensity: .25 }), blobs.length), o = new THREE.Object3D();
  blobs.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.scale.set(s * 1.15, s * .78, s); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); });
  mesh.frustumCulled = false; scene.add(mesh);
  return t => { mesh.position.x = Math.sin(t * .02) * 6; };
}

const GRASS = ['#6cb14a', '#97c95c', '#4c9440'].map(c => new THREE.Color(c)), DIRT = new THREE.Color('#8a5f3f');
const grassMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9 });
const rockMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true });
const ROCK = ['#b9a184', '#9c8369', '#cdb797', '#7d6a5b'].map(c => new THREE.Color(c));

// x0..x1, top height, straight = depth of the vertical wall, deep = total depth of the tapered underside
export function island(scene, { x0, x1, top, z = 3, straight = 1.2, deep = 6, cz = 0, lawn = grassMat }) {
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
  const capM = shadow(new THREE.Mesh(cap, lawn)); capM.position.set(cx, top - .225, cz); scene.add(capM);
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

/** far: a simpler shape for the distance. */
export function scatter(scene, geo, mat, list, cast = true, far = null) {
  const m = shadow(new THREE.InstancedMesh(geo, mat, list.length), cast), o = new THREE.Object3D();
  list.forEach((l, i) => { o.position.set(l[0], l[1], l[2]); o.scale.setScalar(l[3] ?? 1); o.rotation.set(0, l[4] ?? rnd(0, 6.3), 0); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (l[5]) m.setColorAt(i, new THREE.Color(l[5])); });
  m.computeBoundingSphere(); m.userData.loose = true; if (far && (list.length > 60 || scene.userData.wide)) m.userData.far = far; else far?.dispose(); scene.add(m); return m;
}
const leafy = (color, o) => tone(color, { ...o, name: 'loose' }); // plants fade in front of the player, so they never share a material with walls
export function dressing(scene, spots, trees, pines = [], extra = {}) { // spots: [x0, x1, top, zCentre, halfDepth]
  const crownOf = (fine) => { const leaf = [[0, 1.75, 0, .78], [.42, 1.4, .2, .5], [-.45, 1.45, -.1, .52], [.05, 2.3, -.05, .5]].map(([x, y, z, r]) => new THREE.IcosahedronGeometry(r, fine).translate(x, y, z));
  const crown = paint(mergeGeometries(leaf), (c, x, y, z) => c.set('#2f8f4a').lerp(new THREE.Color('#9be05a'), Math.min(1, Math.max(0, (y - 1.05) / 1.7)) * .85 + noise(x * 4, y * 4, z * 4) * .15));
  const cp = crown.attributes.position; for (let i = 0; i < cp.count; i++) { const n = 1 + (noise(cp.getX(i) * 5, cp.getY(i) * 5, cp.getZ(i) * 5) - .5) * .12; cp.setXYZ(i, cp.getX(i) * n, cp.getY(i), cp.getZ(i) * n); } crown.computeVertexNormals(); return crown; };
  if (trees.length) scatter(scene, crownOf(2), leafy('#ffffff', { vertexColors: true, roughness: .85 }), trees.map((t, i) => [...t, i]), true, crownOf(1));
  if (trees.length) scatter(scene, new THREE.CylinderGeometry(.1, .17, 1.3, 9).translate(0, .62, 0), leafy('#7b5236'), trees.map((t, i) => [...t, i]), true, new THREE.CylinderGeometry(.1, .17, 1.3, 4, 1, true).translate(0, .62, 0));
  const blade = mergeGeometries([[0, 0, 0], [.08, .5, .05], [-.07, -.5, .03], [.01, .3, -.08]].map(([x, r, z]) => new THREE.ConeGeometry(.028, .26, 4).translate(0, .12, 0).rotateZ(r * .7).rotateX(z * 4).translate(x, 0, z)));
  const tufts = [], flowers = [...(extra.flowers ?? [])], stones = [...(extra.rocks ?? [])], bushes = [...(extra.bushes ?? [])];
  for (const [a, b, y, zc, hd] of spots) {
    const edge = (front, x0, x1) => zc + (front ? rnd(hd * x0, hd * x1) : -rnd(hd * x0, hd * x1)), n = b - a;
    for (let i = 0; i < n * 9; i++) tufts.push([rnd(a + .2, b - .2), y, edge(rnd() < .5, .5, .95), rnd(.7, 1.35), undefined, rnd() < .5 ? '#7fce4c' : '#59b03f']);
    for (let i = 0; i < n * 1.5; i++) flowers.push([rnd(a + .3, b - .3), y, edge(rnd() < .4, .62, .93), rnd(.8, 1.2), undefined, ['#ff8fb3', '#fff3f0', '#ffd84f', '#b79cff'][rnd() * 4 | 0]]);
    for (let i = 0; i < n * .35; i++) stones.push([rnd(a + .4, b - .4), y + .03, edge(rnd() < .4, .82, .92), rnd(.12, .3)]);
    for (let i = 0; i < n * .3; i++) bushes.push([rnd(a + .5, b - .5), y + .12, edge(false, .84, .9), rnd(.3, .48), undefined, rnd() < .5 ? '#4aa846' : '#6cc04a']);
  }
  if (pines.length) {
    const coneOf = (sides) => paint(mergeGeometries([[1.05, 1.5, 1.15], [.82, 1.3, 1.95], [.55, 1.1, 2.7]].map(([r, h, y]) => new THREE.ConeGeometry(r, h, sides, 1, sides < 9).translate(0, y, 0))), (c, x, y) => c.set('#1f7a4c').lerp(new THREE.Color('#6cc46a'), Math.min(1, Math.max(0, (y - .6) / 2.6))));
    scatter(scene, coneOf(11), leafy('#ffffff', { vertexColors: true, roughness: .85, flatShading: true }), pines, true, coneOf(6)); scatter(scene, new THREE.CylinderGeometry(.1, .16, .9, 8).translate(0, .4, 0), leafy('#7b5236'), pines, true, new THREE.CylinderGeometry(.1, .16, .9, 4, 1, true).translate(0, .4, 0));
  }
  if (tufts.length) scatter(scene, blade, leafy('#ffffff', { roughness: .9 }), tufts, false);
  const petal = mergeGeometries([0, 1, 2, 3, 4].map(i => new THREE.SphereGeometry(.05, 8, 6).scale(1, .5, 1).translate(Math.cos(i * 1.257) * .065, .27, Math.sin(i * 1.257) * .065)));
  if (flowers.length) { scatter(scene, petal, leafy('#ffffff'), flowers); scatter(scene, new THREE.SphereGeometry(.04, 8, 6).translate(0, .29, 0), leafy('#ffb81f'), flowers.map(f => f.slice(0, 4)), false);
  scatter(scene, new THREE.CylinderGeometry(.012, .012, .26, 5).translate(0, .13, 0), leafy('#4d9a3b'), flowers.map(f => f.slice(0, 4)), false); }
  if (stones.length) scatter(scene, new THREE.DodecahedronGeometry(1, 0).scale(1.2, .75, 1), leafy('#b5ab9d', { flatShading: true, roughness: .95 }), stones);
  if (bushes.length) scatter(scene, new THREE.IcosahedronGeometry(1, 2).scale(1.2, .85, 1), leafy('#ffffff', { roughness: .9 }), bushes, true, new THREE.IcosahedronGeometry(1, 1).scale(1.2, .85, 1));
}
export function pathTiles(scene, list) {
  scatter(scene, new RoundedBoxGeometry(.82, .1, 1.25, 3, .045), std('#ffffff', { roughness: .85 }), list.map(([x, y, z = 0]) => [x, y - .035, z + rnd(-.08, .08), rnd(.92, 1.05), rnd(-.09, .09), ['#efe3c8', '#e3d4b4', '#f5ecd6'][rnd() * 3 | 0]]), false).userData.loose = false;
}

export function starGeo(r, depth, bevel = .04) {
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 + Math.PI / 2, k = i % 2 ? r * .5 : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); } s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -depth / 2);
}
const gold = std('#ffbf1f', { metalness: .75, roughness: .24, emissive: '#ff9d00', emissiveIntensity: .5 });
export function coin(scene, x, y, z = 0) {
  const g = new THREE.Group(), body = shadow(new THREE.Mesh(once('coin', () => mergeGeometries([new THREE.CylinderGeometry(.34, .34, .09, 40).rotateX(Math.PI / 2), new THREE.TorusGeometry(.34, .055, 12, 40)])), gold));
  const st = new THREE.Mesh(once('coinStar', () => starGeo(.17, .11, .015)), tone('#fff0a8', { metalness: .4, roughness: .3, emissive: '#ffcf4a', emissiveIntensity: .5 }));
  g.add(body, st); g.position.set(x, y, z); scene.add(g); return g;
}

const box = (w, h, d, mat, r = .06, seg = 3) => shadow(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, seg, r), mat));
export function platform(scene, w, h, d, color, glow) { // origin = top surface centre
  const g = new THREE.Group(), wood = tone('#f3e6cc', { roughness: .7 }), n = Math.round(w / .5);
  for (let i = 0; i < n; i++) { const b = box(w / n - .035, h * .55, d - .24, i % 2 ? wood : tone('#e6d2ab', { roughness: .7 }), .03, 2); b.position.set((i + .5) / n * w - w / 2, -h * .275, 0); g.add(b); }
  const trim = tone(color, { roughness: .45, metalness: .1 }), lit = tone(glow, { emissive: glow, emissiveIntensity: 1.6 });
  for (const s of [-1, 1]) { const b = box(w, h, .14, trim, .05); b.position.set(0, -h / 2, s * (d / 2 - .07)); const l = new THREE.Mesh(new RoundedBoxGeometry(w * .8, h * .22, .03, 2, .012), lit); l.position.set(0, -h * .5, s * (d / 2 + .005)); g.add(b, l); }
  const under = box(w - .2, h * .5, d - .2, trim, .05); under.position.y = -h * .74; g.add(under); scene.add(g); return g;
}
const flame = new THREE.MeshBasicMaterial({ color: new THREE.Color('#5fe6ff').multiplyScalar(1.6), transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending });
export function thrusters(g, w, h) {
  const m = tone('#40597a', { metalness: .5, roughness: .4 }), fl = [], can = once('can', () => new THREE.CylinderGeometry(.16, .25, .28, 18)), jet = once('jet', () => new THREE.ConeGeometry(.17, .8, 16, 1, true).rotateX(Math.PI).translate(0, -.4, 0));
  for (const x of [-1, 1]) for (const z of [-.9, .9]) { const c = shadow(new THREE.Mesh(can, m)); c.position.set(x * w * .33, -h - .1, z); const j = new THREE.Mesh(jet, flame); j.position.set(c.position.x, -h - .22, z); g.add(c, j); fl.push(j); }
  return t => fl.forEach((j, i) => j.scale.set(1, .85 + .2 * Math.sin(t * 23 + i * 2), 1));
}
export function spring(scene, x, y, z = 0, size = 1) {
  const g = new THREE.Group(), base = shadow(new THREE.Mesh(once('foot', () => new THREE.CylinderGeometry(.95, 1.05, .12, 40)), tone('#40597a', { metalness: .4, roughness: .4 }))); base.position.y = .06;
  const wire = once('coil', () => { const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 6; pts.push(new THREE.Vector3(Math.cos(a) * .5, i / 90, Math.sin(a) * .5)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, .05, 8); });
  const coil = shadow(new THREE.Mesh(wire, tone('#e8eef5', { metalness: .85, roughness: .25 }))); coil.position.y = .1;
  const top = new THREE.Group(), plate = shadow(new THREE.Mesh(once('plate', () => new THREE.CylinderGeometry(.9, .86, .12, 40)), tone('#ff5fa2', { roughness: .4 }))), ring = new THREE.Mesh(once('ring', () => new THREE.TorusGeometry(.6, .05, 10, 40).rotateX(Math.PI / 2)), tone('#fff', { emissive: '#ffd0e6', emissiveIntensity: 1.2 })); ring.position.y = .06; top.add(plate, ring);
  g.add(base, coil, top); g.position.set(x, y, z); g.scale.set(size, 1, size); scene.add(g);
  return k => { coil.scale.y = .1 + k; top.position.y = .2 + k; }; // k = extension
}
/** The cloth of all flags: one shape, moved once per moment. */
const wave = (geo, t) => { if (geo.at === t) return; geo.at = t; const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 4 - t * 6) * .11 * p.getX(i)); p.needsUpdate = true; geo.computeVertexNormals(); };
export function flag(scene, x, y, z) {
  const g = new THREE.Group(), pole = shadow(new THREE.Mesh(once('pole', () => new THREE.CylinderGeometry(.06, .07, 2.9, 14)), tone('#f4f7fa', { roughness: .4 }))); pole.position.y = 1.45;
  const ball = shadow(new THREE.Mesh(once('knob', () => new THREE.SphereGeometry(.13, 18, 12)), gold)); ball.position.y = 2.95; const foot = shadow(new THREE.Mesh(once('stand', () => new THREE.CylinderGeometry(.34, .42, .18, 24)), tone('#cfc4b2'))); foot.position.y = .09;
  const geo = once('cloth', () => new THREE.PlaneGeometry(1.25, .78, 14, 4).translate(.65, 0, 0)), cloth = shadow(new THREE.Mesh(geo, tone('#ffffff', { side: 2, roughness: .8 }))), dye = cloth.userData.tint = new THREE.Color('#9fb2c4'); cloth.position.y = 2.4;
  g.add(pole, ball, foot, cloth); g.position.set(x, y, z); scene.add(g); let k = 0; const off = new THREE.Color('#a9b8c6'), on = new THREE.Color('#ff7a2f');
  return (t, active, dt) => { k += ((active ? 1 : 0) - k) * Math.min(1, dt * 5); dye.copy(off).lerp(on, k); cloth.position.y = 1.55 + .85 * k; wave(geo, t); };
}
let glare = null, word = null;
export function goal(scene, x, y, z = 0) {
  const g = new THREE.Group(), white = tone('#fbf3e2', { roughness: .55 }); // shapes, materials and the word are the same for every goal: only the first one costs anything
  for (const [r, h, yy] of [[1.5, .1, .05], [1.15, .1, .13]]) { const c = shadow(new THREE.Mesh(once(`step${r}`, () => new THREE.CylinderGeometry(r, r + .06, h, 48)), white)); c.position.y = yy; g.add(c); }
  const star = shadow(new THREE.Mesh(once('goalStar', () => starGeo(.72, .22, .08)), tone('#ffcc33', { metalness: .35, roughness: .25, emissive: '#ffae00', emissiveIntensity: .75 }))); star.position.y = 1.55; g.add(star);
  const bg = once('beam', () => paint(new THREE.CylinderGeometry(1.05, 1.05, 7, 40, 6, true).translate(0, 3.6, 0), (c, x, yy) => c.setRGB(1, .72, .28).multiplyScalar(Math.pow(Math.max(0, 1 - yy / 7.1), 2) * .5)));
  const beam = new THREE.Mesh(bg, glare ??= new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending })); g.add(beam);
  const arch = tone('#ff7a5c', { roughness: .5 }), part = (key, w, h, d, r) => shadow(new THREE.Mesh(once(key, () => new RoundedBoxGeometry(w, h, d, 3, r)), arch));
  for (const s of [-1, 1]) { const p = part('post', .3, 3.1, .3, .1); p.position.set(s * 1.75, 1.55, -.7); g.add(p); const b = shadow(new THREE.Mesh(once('goalKnob', () => new THREE.SphereGeometry(.24, 20, 14)), gold)); b.position.set(s * 1.75, 3.9, -.7); g.add(b); }
  const bar = part('bar', 4.3, .62, .34, .12); bar.position.set(0, 3.35, -.7); g.add(bar);
  if (!word) { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96; const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.font = '700 74px "Microsoft YaHei",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('终　点', 256, 52);
  const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; word = new THREE.MeshBasicMaterial({ map: tx, transparent: true }); }
  const lab = new THREE.Mesh(once('word', () => new THREE.PlaneGeometry(2.7, .5)), word); lab.position.set(0, 3.35, -.52); g.add(lab);
  g.position.set(x, y, z); scene.add(g);
  return (t, won) => { star.rotation.y = t * (won ? 5 : 1.4); star.position.y = 1.55 + Math.sin(t * 2) * .1; beam.rotation.y = t * .3; };
}
export function sign(scene, x, y, z) {
  const g = new THREE.Group(), w = std('#c58d55'), post = box(.12, 1.1, .12, std('#8a5c36'), .03); post.position.y = .55; const s = new THREE.Shape(); s.moveTo(-.55, -.22); s.lineTo(.35, -.22); s.lineTo(.65, 0); s.lineTo(.35, .22); s.lineTo(-.55, .22);
  const b = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .07, bevelSize: .02, bevelThickness: .02, bevelSegments: 2 }), w)); b.position.set(0, 1.05, .05); g.add(post, b); g.position.set(x, y, z); g.rotation.y = -.12; scene.add(g);
}
export function crate(scene, s) { const g = new THREE.Group(), a = std('#d99a55'), b = std('#a86c36'); g.add(box(s * .94, s * .94, s * .94, a, .03)); for (const x of [-1, 1]) for (const y of [-1, 1]) for (const r of [0, 1, 2]) { const e = box(s, s * .14, s * .14, b, .02, 2); e.position.set(0, x * s * .43, y * s * .43); const h = new THREE.Group(); h.add(e); if (r === 1) h.rotation.y = Math.PI / 2; if (r === 2) h.rotation.z = Math.PI / 2; g.add(h); } scene.add(g); return g; }
export function ball(scene, r) { const geo = paint(new THREE.SphereGeometry(r, 36, 24), (c, x, y, z) => c.set(Math.floor((Math.atan2(z, x) + Math.PI + 1e-4) / (Math.PI / 3)) % 2 ? '#ffffff' : '#ff5a5f')); const m = shadow(new THREE.Mesh(geo, std('#fff', { vertexColors: true, roughness: .35 }))); scene.add(m); return m; }

export function hero(scene, color = '#ff7d3b', fine = 1 /* 0.5: a quarter of the triangles, for crowds */) { // origin = feet; capsule r .35, 1.5 m tall
  const s = (n) => Math.max(6, Math.round(n * fine));
  const root = new THREE.Group(), body = new THREE.Group(), suit = std(color, { roughness: .45 }), pale = std('#fff6ea', { roughness: .5 }), dark = std('#22364f', { roughness: .25, metalness: .2 });
  const torso = shadow(new THREE.Mesh(new THREE.CapsuleGeometry(.33, .62, s(10), s(32)), suit)); torso.position.y = .82; torso.userData.suit = true; body.add(torso);
  const belt = shadow(new THREE.Mesh(new THREE.TorusGeometry(.325, .05, s(10), s(36)).rotateX(Math.PI / 2), pale)); belt.position.y = .62; body.add(belt);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(.27, s(28), s(18)).scale(1, .78, .62), dark); visor.position.set(0, 1.14, .19); body.add(visor);
  const rim = shadow(new THREE.Mesh(new THREE.TorusGeometry(.255, .045, s(10), s(36)).scale(1, .8, 1), pale)); rim.position.set(0, 1.14, .23); body.add(rim);
  const eye = new THREE.MeshBasicMaterial({ color: new THREE.Color('#8ff4ff').multiplyScalar(1.5) }), eyes = [];
  for (const m of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(.042, s(14), s(10)).scale(1, 1.5, .5), eye); e.position.set(m * .09, 1.15, .355); body.add(e); eyes.push(e); }
  const pack = box(.42, .46, .2, std('#2fa7a0', { roughness: .5 }), .08); pack.position.set(0, .86, -.36); body.add(pack);
  const ant = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.015, .015, .2, 8), dark)); ant.position.y = 1.52; const tip = new THREE.Mesh(new THREE.SphereGeometry(.05, s(14), s(10)), eye); tip.position.y = 1.63; body.add(ant, tip);
  const feet = [], hands = [];
  for (const m of [-1, 1]) { const f = shadow(new THREE.Mesh(new THREE.SphereGeometry(.15, s(20), s(14)).scale(.85, .66, 1.25), dark)); root.add(f); feet.push(f); const h = shadow(new THREE.Mesh(new THREE.SphereGeometry(.1, s(18), s(12)), pale)); body.add(h); hands.push(h); }
  root.add(body); scene.add(root); let ph = 0, sq = 0, sv = 0, yaw = Math.PI / 2, lean = 0;
  return {
    root, hangs: true, kick(v) { sv += v; }, act() {},
    /** Take over another figure's motion and hand back the present one: one rig can draw a crowd. */
    swap(m) { const now = { ph, sq, sv, yaw, lean }; ({ ph, sq, sv, yaw, lean } = m); return now; },
    update(dt, t, { speed, face, grounded, vy, won, hang = 0 }) {
      let d = ((face - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; yaw += d * Math.min(1, dt * 14); root.rotation.y = won ? yaw + 0 : yaw;
      sv += (-sq * 260 - sv * 17) * dt; sq = Math.max(-.3, Math.min(.3, sq + sv * dt)); const st = 1 + sq + (grounded ? Math.sin(t * 2.4) * .008 : Math.min(.1, Math.abs(vy) * .008)); body.scale.set(1 / Math.sqrt(st), st, 1 / Math.sqrt(st));
      const run = grounded ? Math.min(1, speed / 6) : 0; ph += dt * speed * 2.5; lean += (run * .17 - lean) * Math.min(1, dt * 10); body.rotation.x = lean; body.position.y = Math.abs(Math.sin(ph)) * .06 * run;
      for (const i of [0, 1]) { const s = i ? 1 : -1, a = Math.sin(ph + i * Math.PI), c = Math.cos(ph + i * Math.PI); feet[i].position.set(s * .15, .1 + (grounded ? Math.max(0, c) * .2 * run : .12 - i * .05), a * .34 * run + (grounded ? 0 : (i ? -.16 : .12))); feet[i].rotation.x = grounded ? -Math.max(0, c) * .5 * run : .35; hands[i].position.set(s * (.4 + (grounded ? 0 : .07)), won ? 1.45 + Math.sin(t * 12 + i) * .06 : grounded ? .7 : 1.02, -a * .3 * run); if (hang) hands[i].position.lerp(root.up.clone().set(s * .07, 1.62 - i * .16, .05), hang); }
      const bl = (t % 3.4) < .12 ? .15 : 1; eyes.forEach(e => { e.scale.y = bl; });
    },
  };
}
export function particles(scene, N = 220) {
  const m = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), std('#fff', { roughness: .8, emissive: '#fff', emissiveIntensity: .12 }), N), P = [], o = new THREE.Object3D(), c = new THREE.Color(); m.frustumCulled = false; let k = 0;
  let lights = null; const beam = () => { const n = 128, c2 = document.createElement('canvas'); c2.width = c2.height = n; const g = c2.getContext('2d'); g.translate(n / 2, n / 2); const r = g.createRadialGradient(0, 0, 0, 0, 0, n / 2); r.addColorStop(0, '#fff'); r.addColorStop(.18, 'rgba(255,255,255,.75)'); r.addColorStop(.5, 'rgba(255,255,255,.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; for (let i = 0; i < 7; i++) { g.rotate(.9); g.beginPath(); g.moveTo(0, -9); g.lineTo(n * (i % 2 ? .49 : .3), 0); g.lineTo(0, 9); g.fill(); } g.beginPath(); g.arc(0, 0, n * .2, 0, 7); g.fill(); const map = new THREE.CanvasTexture(c2); return [0, 1, 2, 3].map(() => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.visible = false; s.life = 0; s.renderOrder = 9; scene.add(s); return s; }); }; let turnOf = 0, dusty = null; const cloud = () => { const n = 128, c2 = document.createElement('canvas'); c2.width = c2.height = n; const g = c2.getContext('2d'); for (let i = 0; i < 26; i++) { const a = i * 2.4, q = Math.sqrt(i / 26) * n * .27, x = n / 2 + Math.cos(a) * q, y = n / 2 + Math.sin(a) * q, R = n * (.1 + (i * 7 % 5) * .022), r = g.createRadialGradient(x, y, 0, x, y, R); r.addColorStop(0, `rgba(255,255,255,${.2 + (i * 3 % 4) * .06})`); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); } const map = new THREE.CanvasTexture(c2); const list = Array.from({ length: 48 }, () => ({ position: new THREE.Vector3(), visible: false, life: 0 })), geo = new THREE.PlaneGeometry(1, 1), fade = new THREE.InstancedBufferAttribute(new Float32Array(48), 1), mat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }), sheet = new THREE.InstancedMesh(geo, mat, 48); geo.setAttribute('fade', fade); mat.opacityNode = picture(map).a.mul(each('fade')); mat.colorNode = picture(map).rgb; sheet.setColorAt(0, c.set('#fff')); sheet.renderOrder = 8; sheet.frustumCulled = false; sheet.visible = false; sheet.userData.fx = true; scene.add(sheet); return Object.assign(list, { sheet, fade }); };
  const spin = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), face = new THREE.Matrix4(), big = new THREE.Vector3();
  o.scale.setScalar(0); o.updateMatrix(); for (let i = 0; i < N; i++) { P.push({ l: 0 }); m.setMatrixAt(i, o.matrix); m.setColorAt(i, c); } scene.add(m);
  return {
    /** A flash of light for one moment: muzzle, hit, spell. */
    flash(x, y, z, size = 1, color = '#ffd28a', life = .07) { lights ??= beam(); const s = lights[turnOf++ % 4]; s.position.set(x, y, z); s.material.color.set(color).multiplyScalar(2); s.material.rotation = rnd(0, 6.28); s.size = size; s.life = s.full = life; s.scale.setScalar(size); s.visible = true; },
    /** Soft dust that spreads and thins out: someone falls, a wall is hit. */
    dust(x, y, z, size = 1, color = '#b9aa98', n = 6) { dusty ??= cloud(); for (let i = 0; i < n; i++) { const s = dusty[turnOf++ % dusty.length], a = rnd() * 6.283, v = size * (.3 + rnd() * .6); Object.assign(s, { life: .9 + rnd() * .5, size: size * (.5 + rnd() * .5), v: [Math.cos(a) * v, size * (.25 + rnd() * .5), Math.sin(a) * v] }); s.full = s.life; s.color = color; s.turn = a; s.position.set(x + s.v[0] * .3, y + rnd() * .3 * size, z + s.v[2] * .3); s.visible = true; } },
    /** Built before the game starts, for games that will need it. */
    ready() { dusty ??= cloud(); },
    burst(x, y, z, n, colors, { sp = 3, up = 3, g = 9, size = .08, life = .7, flat = 1 } = {}) { for (let i = 0; i < n; i++) { const a = rnd() * 6.283, s = sp * (.4 + rnd() * .6); P[k] = { x, y, z, a: Math.cos(a) * s, b: up * (.3 + rnd() * .7), c: Math.sin(a) * s * flat, g, s: size * (.6 + rnd() * .8), l: life * (.6 + rnd() * .4), L: life }; m.setColorAt(k, c.set(colors[rnd() * colors.length | 0])); k = (k + 1) % N; } m.instanceColor.needsUpdate = true; },
    update(dt, eye) { if (dusty) { let shown = 0; for (const s of dusty) if (s.visible) { s.life -= dt; if (s.life <= 0) { s.visible = false; continue; } const k = s.life / s.full, f = 1 - dt * 2.2; s.v[0] *= f; s.v[1] *= f; s.v[2] *= f; s.position.x += s.v[0] * dt; s.position.y += s.v[1] * dt; s.position.z += s.v[2] * dt; spin.setFromAxisAngle(Z, s.turn).premultiply(eye); face.compose(s.position, spin, big.setScalar(s.size * (1.9 - k))); dusty.sheet.setMatrixAt(shown, face); dusty.sheet.setColorAt(shown, c.set(s.color)); dusty.fade.array[shown++] = Math.min(1, (1 - k) * 8) * k * .6; } dusty.sheet.visible = shown > 0; if (shown) { dusty.sheet.count = shown; dusty.sheet.instanceMatrix.needsUpdate = dusty.sheet.instanceColor.needsUpdate = dusty.fade.needsUpdate = true; } } if (lights) for (const s of lights) if (s.visible) { s.life -= dt; if (s.life <= 0) s.visible = false; else { const k = s.life / s.full; s.material.opacity = k; s.scale.setScalar(s.size * (1.25 - k * .25)); } } P.forEach((p, i) => { if (p.l <= 0) return; p.l -= dt; p.b -= p.g * dt; const f = 1 - dt * 1.6; p.a *= f; p.c *= f; p.x += p.a * dt; p.y += p.b * dt; p.z += p.c * dt; o.position.set(p.x, p.y, p.z); o.scale.setScalar(Math.max(0, p.s * Math.min(1, p.l / p.L * 1.8))); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.instanceMatrix.needsUpdate = true; },
  };
}

export function spikes(scene, [w, h, d], at) { // fills the box with cones
  const cones = [], r = Math.min(.16, h * .45), nx = Math.max(1, Math.round(w / .42)), nz = Math.max(1, Math.round(d / .42)), y = at[1] - h / 2;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) cones.push([at[0] - w / 2 + (i + .5) / nx * w, y + .06, at[2] - d / 2 + (j + .5) / nz * d, i % 2 === j % 2 ? 1 : .82, 0]);
  const base = box(w, .12, d, tone('#5b2430', { roughness: .6 }), .04, 2), cone = new THREE.ConeGeometry(r, h, 16).translate(0, h / 2, 0), red = tone('#ff3b3f', { roughness: .32, metalness: .15, emissive: '#d00018', emissiveIntensity: .28 }); base.position.set(at[0], y + .04, at[2]); scene.add(base);
  for (const [x, up, z, k] of cones) { const c = shadow(new THREE.Mesh(cone, red)); c.position.set(x, up, z); c.scale.setScalar(k); scene.add(c); }
}

// ---- props for streets, rooms and snow ----
export function lamp(scene, at, yaw, k, tone) { // street lamp, arm along +x
  const g = new THREE.Group(), iron = std('#2c3038', { roughness: .45, metalness: .6 }), cyl = (a, b, h, y, x = 0) => { const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, 16), iron)); m.position.set(x, y, 0); g.add(m); return m; };
  cyl(.17, .21, .22, .11); cyl(.055, .085, 3.5, 1.9); const curve = new THREE.CatmullRomCurve3([[0, 3.55], [.08, 3.8], [.38, 3.92], [.72, 3.72]].map(([x, y]) => new THREE.Vector3(x, y, 0))); g.add(shadow(new THREE.Mesh(new THREE.TubeGeometry(curve, 20, .04, 10), iron))); const hood = cyl(.06, .27, .2, 3.62, .75);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(.15, 20, 14), new THREE.MeshStandardMaterial({ color: tone, emissive: tone, emissiveIntensity: 5 })); bulb.position.set(.75, 3.5, 0); g.add(bulb); hood.castShadow = false; g.position.fromArray(at); g.rotation.y = yaw * Math.PI / 180; g.scale.setScalar(k); scene.add(g);
}
export function lantern(scene, at, k, tone) { // paper lantern; `at` is the hook it hangs from
  const g = new THREE.Group(), pts = []; for (let i = 0; i <= 26; i++) { const a = i / 26; pts.push(new THREE.Vector2(.1 + Math.sin(a * Math.PI) ** .55 * .15 + (i % 2) * .006, -.62 + a * .5)); }
  const paper = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), new THREE.MeshStandardMaterial({ color: tone, emissive: tone, emissiveIntensity: 1.5, roughness: .8, side: THREE.DoubleSide })), dark = std('#241a16'); g.add(paper);
  for (const y of [-.63, -.11]) { const c = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.115, .115, .05, 20), dark)); c.position.y = y; g.add(c); } const cord = new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .12, 6), dark); cord.position.y = -.05; g.add(cord); g.position.fromArray(at); g.scale.setScalar(k); scene.add(g);
}
export function bench(scene, at, yaw, k) { const g = new THREE.Group(), w = std('#9a6a42'), i = std('#2f3239', { metalness: .5, roughness: .5 }); for (let n = 0; n < 4; n++) { const b = box(1.7, .05, .1, w, .015); b.position.set(0, .45, -.18 + n * .12); g.add(b); } for (const y of [.68, .84]) { const b = box(1.7, .1, .04, w, .015); b.position.set(0, y, -.27); g.add(b); } for (const x of [-.7, .7]) { const a = box(.06, .45, .42, i, .015), b = box(.06, .5, .05, i, .015); a.position.set(x, .22, 0); b.position.set(x, .68, -.24); g.add(a, b); } g.position.fromArray(at); g.rotation.y = yaw * Math.PI / 180; g.scale.setScalar(k); scene.add(g); }
export function plant(scene, at, k) { // potted plant with bent leaves
  const g = new THREE.Group(), pot = shadow(new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [.17, 0], [.23, .3], [.26, .3], [.26, .36], [.21, .36], [.2, .31], [0, .31]].map(p => new THREE.Vector2(...p)), 28), std('#c9704a'))), v = [], c = [], col = new THREE.Color();
  for (let i = 0; i < 26; i++) { const a = i * 2.4, tall = rnd(.5, 1), lean = rnd(.25, .75), w = rnd(.045, .075), pt = (t, s) => { const r = .05 + t * lean * .75, y = .3 + tall * (t - t * t * lean * .55), wide = Math.sin(Math.PI * Math.min(1, t * .92 + .08)) * w * s; return [Math.cos(a) * r - Math.sin(a) * wide, y - Math.abs(s) * .015, Math.sin(a) * r + Math.cos(a) * wide]; }; for (let j = 0; j < 7; j++) for (const [s0, s1] of [[-1, 0], [0, 1]]) { const t0 = j / 7, t1 = (j + 1) / 7; for (const [t, s] of [[t0, s0], [t1, s0], [t1, s1], [t0, s0], [t1, s1], [t0, s1]]) { v.push(...pt(t, s)); col.set('#3f8a4c').lerp(new THREE.Color('#8ccf6a'), t * .7 + (s ? 0 : .15)); c.push(col.r, col.g, col.b); } } }
  const geo = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)).setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); geo.computeVertexNormals(); g.add(pot, shadow(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .55 })))); g.position.fromArray(at); g.scale.setScalar(k); scene.add(g);
}
export function cabin(scene, at, yaw, k) { // log cabin with warm windows, front towards +z
  const g = new THREE.Group(), log = std('#8a5a38'), dark = std('#4a3224'), roof = std('#5a3b33'), warm = new THREE.MeshStandardMaterial({ color: '#ffb866', emissive: '#ff9a3c', emissiveIntensity: 1.7 });
  for (let i = 0; i < 9; i++) { const y = .16 + i * .27; for (const z of [-1.6, 1.6]) { const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.145, .145, 4.7, 12).rotateZ(Math.PI / 2), log)); m.position.set(0, y, z); g.add(m); } for (const x of [-2.1, 2.1]) { const m = shadow(new THREE.Mesh(new THREE.CylinderGeometry(.145, .145, 3.7, 12).rotateX(Math.PI / 2), log)); m.position.set(x, y + .1, 0); g.add(m); } }
  const s = new THREE.Shape([new THREE.Vector2(-1.62, 0), new THREE.Vector2(1.62, 0), new THREE.Vector2(0, 1.5)]); for (const x of [-2.12, 2]) { const m = shadow(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .12, bevelEnabled: false }).rotateY(Math.PI / 2), log)); m.position.set(x, 2.5, 0); g.add(m); }
  for (const z of [-1, 1]) { const m = box(5.4, .16, 2.75, roof, .05); m.position.set(0, 3.3, z * 1.07); m.rotation.x = z * .75; g.add(m); } const door = box(.85, 1.75, .1, dark, .03); door.position.set(-.9, .95, 1.75); g.add(door); const chim = box(.5, 1.5, .5, std('#7a746e'), .04); chim.position.set(1.3, 4, -.6); g.add(chim);
  for (const [x, y, z, r] of [[.85, 1.4, 1.74, 0], [2.24, 1.4, 0, Math.PI / 2], [-2.24, 1.4, 0, Math.PI / 2]]) { const w = new THREE.Group(), p = new THREE.Mesh(new THREE.BoxGeometry(1, .85, .05), warm); w.add(p); for (const q of [box(1.12, .09, .1, dark, .02), box(1.12, .09, .1, dark, .02), box(.09, .95, .1, dark, .02), box(.09, .95, .1, dark, .02), box(.05, .85, .08, dark, .01), box(1, .05, .08, dark, .01)].entries()) { q[1].position.set([0, 0, -.52, .52, 0, 0][q[0]], [.45, -.45, 0, 0, 0, 0][q[0]], .02); w.add(q[1]); } w.position.set(x, y, z); w.rotation.y = r; g.add(w); }
  g.position.fromArray(at); g.rotation.y = yaw * Math.PI / 180; g.scale.setScalar(k); scene.add(g);
}
/** Two rows of ridges behind the level, rock below and snow on top. */
export function mountains(scene, { min, max }, low) {
  const cx = (min[0] + max[0]) / 2, wide = max[0] - min[0] + 260, A = new THREE.Color('#5d6b80'), B = new THREE.Color('#f3f7fc'), C = new THREE.Color('#3f5a55');
  for (const [z, high, sd] of [[min[2] - 42, 26, 3], [min[2] - 95, 54, 11]]) {
    const depth = 46, nx = Math.round(wide / 1.3), nz = 40, geo = new THREE.PlaneGeometry(wide, depth, nx, nz).rotateX(-Math.PI / 2), p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, d = p.getZ(i) / depth + .5, ridge = Math.sin(Math.min(1, (1 - d) * 1.35) * Math.PI / 2) ** 1.2, f = (s, o) => 1 - Math.abs(noise(x * s + o, d * depth * s, sd) * 2 - 1); const a = f(.026, 0) ** 1.7, b = f(.068, 9) ** 1.4, c = f(.16, 5); p.setY(i, ridge * high * (a * .6 + a * b * .34 + b * .1 + (a * .6 + .4) * c * c * .17)); }
    // Rubble slides down what is too steep, as on a real mountain; the fine cracks come after it.
    { const W = nx + 1, dx = wide / nx, dz = depth / nz, h = Float32Array.from({ length: p.count }, (_, i) => p.getY(i)); for (let k = 0; k < 46; k++) for (let j = 0; j <= nz; j++) for (let i = 0; i < nx; i++) { const at = j * W + i; for (const [to, most] of j < nz ? [[at + 1, dx * 1.25], [at + W, dz * 1.25]] : [[at + 1, dx * 1.25]]) { const over = Math.abs(h[at] - h[to]) - most; if (over > 0) { const m = over * .28 * Math.sign(h[at] - h[to]); h[at] -= m; h[to] += m; } } }
      for (let i = 0; i < p.count; i++) { const x = p.getX(i) + cx, d = p.getZ(i) / depth + .5, up = Math.min(1, h[i] / high * 2), f = (s, o) => 1 - Math.abs(noise(x * s + o, d * depth * s, sd) * 2 - 1); p.setY(i, h[i] + up * high * (f(.3, 3) * .06 + noise(x * .9, d * 60, sd) * .03)); } }
    geo.computeVertexNormals(); paint(geo, (c, x, y, zz, n) => { const t = y / high + (noise(x * .09, zz * .09, 2) - .5) * .25, k = noise(x * .5, y * .9, zz * .5); c.copy(t < .16 ? C : A).multiplyScalar(.62 + k * .55).lerp(B, sm(Math.min(1, Math.max(0, (t - .3) * .9 + (n - .66) * 5.5 + (k - .5) * .5)))); }); const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); m.position.set(cx, low - 1, z); m.frustumCulled = false; m.userData.fx = true; scene.add(m);
  }
  const base = new THREE.Mesh(new THREE.PlaneGeometry(wide, 260).rotateX(-Math.PI / 2), std('#dbe6f2', { roughness: .95 })); base.position.set(cx, low - .5, min[2] - 60); base.receiveShadow = true; base.userData.fx = true; scene.add(base);
}
export function skyline({ min, max }, low) { const out = [], cx = (min[0] + max[0]) / 2, wide = max[0] - min[0] + 150; for (const [back, tall, gap] of [[26, 22, 9], [48, 38, 11], [80, 60, 14]]) for (let x = cx - wide / 2; x < cx + wide / 2; x += gap * rnd(.8, 1.3)) { const w = gap * rnd(.55, .95), h = tall * rnd(.45, 1), d = rnd(7, 12); out.push([x, low + h / 2, min[2] - back - rnd(0, 6), w, h, d]); } return out; }
