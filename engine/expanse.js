// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// The picture of a world without an end: ground in tiles and everything decorative, for the areas that are there at the moment. One shape per kind of tree or prop, drawn
// as often as it stands within sight; a little work per frame, so that walking on never stutters.
import * as THREE from 'three/webgpu';
import * as art from './art.js';
import { oaks } from './oak.js';
import { SMALL } from './far.js';
const PLAIN = '#8fa3b8', ROOM = 1100; // above 1024 places Three.js keeps them in a buffer of which only the used part is sent
/** How each kind is built once, at 0,0,0. */
const MAKE = {
  tree: (g) => art.dressing(g, [], [[0, 0, 0, 1, 0]]), pine: (g) => art.dressing(g, [], [], [[0, 0, 0, 1, 0]]), oak: (g, tint, renderer) => oaks(g, [[0, 0, 0, 1]], renderer, true),
  bush: (g) => art.dressing(g, [], [], [], { bushes: [[0, 0, 0, 0.5, 0, '#5cb648']] }), rock: (g) => art.dressing(g, [], [], [], { rocks: [[0, 0, 0, 0.5, 0]] }), flower: (g) => art.dressing(g, [], [], [], { flowers: [[0, 0, 0, 1, 0, '#ff8fb3']] }),
  sign: (g) => art.sign(g, 0, 0, 0), crate: (g) => { art.crate(g, 1).position.set(0, 0.5, 0); }, lamp: (g, tint) => art.lamp(g, [0, 0, 0], 0, 1, tint ?? '#ffd9a0'), lantern: (g, tint) => art.lantern(g, [0, 0, 0], 1, tint ?? '#ff9a4a'), bench: (g) => art.bench(g, [0, 0, 0], 0, 1), plant: (g) => art.plant(g, [0, 0, 0], 1), cabin: (g) => art.cabin(g, [0, 0, 0], 0, 1),
  island: (g) => { art.island(g, { x0: -4, x1: 4, top: 0, z: 2.8, straight: 0.8, deep: 6 }); },
};
const kindOf = (d) => (['lamp', 'lantern'].includes(d.model) && d.color !== PLAIN ? `${d.model}|${d.color}` : d.model);

/** ready(mesh): gives its material weather and the window around the player. ground: the material of the land. */
export function createExpanse({ stage, sim, scene, renderer, ground, ready }) {
  const reach = scene.look.view, S = scene.areas.size, plants = new THREE.Group(), solid = new THREE.Group(), kinds = new Map(), cells = new Map(), o = new THREE.Object3D(), m = new THREE.Matrix4(), tint = new THREE.Color(), many = new Map(); for (const a of sim.areas.live.values()) for (const d of a.decor) many.set(kindOf(d), (many.get(kindOf(d)) ?? 0) + 1); plants.userData.loose = true; stage.add(plants, solid); let settled = false;
  /** One shape and material of a kind, with the places that are in sight now. */
  const part = (src, loose, first) => {
    const p = { room: Math.max(ROOM, Math.ceil(first * 1.7)) /* growing later costs a hitch */, own: new THREE.Matrix4(), tinted: !!src.instanceColor, base: src.instanceColor ? new THREE.Color().fromArray(src.instanceColor.array) : null, far: src.userData.far, near: null, twin: null }; if (src.isInstancedMesh) src.getMatrixAt(0, p.own); else src.updateMatrix(), p.own.copy(src.matrix);
    const geo = src.geometry; if (!geo.boundingSphere) geo.computeBoundingSphere(); const r = geo.boundingSphere.radius * p.own.getMaxScaleOnAxis(); p.swap = p.far ? r * 55 : Infinity; p.reach = Math.min(reach, Math.max(45, r * SMALL));
    const mesh = (g) => { const i = new THREE.InstancedMesh(g, src.material, p.room); if (p.tinted) i.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(p.room * 3), 3); Object.assign(i, { castShadow: src.castShadow, receiveShadow: src.receiveShadow, frustumCulled: false, count: 0, visible: false }); (loose ? plants : solid).add(i); if (settled) ready(i, loose); return i; };
    p.build = () => { const again = !!p.near; for (const k of ['near', 'twin']) { p[k]?.removeFromParent(); p[k]?.dispose(); } p.near = mesh(geo); p.twin = p.far ? mesh(p.far) : null; for (const k of ["near", "twin"]) if (p[k]) p[k].userData.now = again; }; p.build(); return p;
  };
  const kind = (d) => { const k = kindOf(d); if (kinds.has(k)) return kinds.get(k); const g = new THREE.Group(), whole = new THREE.Group(); g.userData.wide = true; const [model, color] = k.split('|'); MAKE[model](g, color, renderer); const loose = ['tree', 'pine', 'oak', 'bush', 'rock', 'flower'].includes(model); let list = [...g.children]; if (!loose) { art.weld(whole, g); list = [...whole.children]; } const v = { parts: list.map((x) => part(x, loose, many.get(k) ?? 0)) }; kinds.set(k, v); return v; };
  // The ground: one list of corners for all tiles, in three finenesses, with a skirt that closes the gap between a fine tile and a coarse one.
  const n = scene.land?.endless ? Math.round(S / scene.land.cell) : 0; let index = null; const spans = [], tiles = new Map(), spare = []; // tiles that are out of use take the next ground
  if (n) { const W = n + 1, list = [], rim = []; for (let i = 0; i < n; i++) rim.push(i); for (let i = 0; i < n; i++) rim.push(i * W + n); for (let i = n; i > 0; i--) rim.push(n * W + i); for (let i = n; i > 0; i--) rim.push(i * W); // once around
    for (const s of [1, 2, 4]) { const from = list.length; for (let j = 0; j < n; j += s) for (let i = 0; i < n; i += s) { const k = j * W + i; list.push(k, k + s * W, k + s, k + s, k + s * W, k + s * W + s); } for (let i = 0; i < rim.length; i += s) { const j = (i + s) % rim.length, a = rim[i], b = rim[j], c = W * W + i, d = W * W + j; list.push(a, b, c, b, d, c); } spans.push([from, list.length - from]); } index = new THREE.BufferAttribute(new Uint32Array(list), 1); index.rim = rim; }
  const tile = (a) => { const { positions, normals, lo, hi } = a.tile, W = (n + 1) ** 2, old = spare.pop(), g = old?.geometry ?? new THREE.BufferGeometry(), P = old ? g.attributes.position.array : new Float32Array((W + index.rim.length) * 3), N = old ? g.attributes.normal.array : new Float32Array(P.length); P.set(positions); N.set(normals); index.rim.forEach((k, i) => { for (let q = 0; q < 3; q++) { P[(W + i) * 3 + q] = positions[k * 3 + q] - (q === 1 ? 2 : 0); N[(W + i) * 3 + q] = normals[k * 3 + q]; } });
    if (old) g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; else { g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(index); } const [x, z] = a.at; g.boundingBox = new THREE.Box3(new THREE.Vector3(x - S / 2, lo - 2, z - S / 2), new THREE.Vector3(x + S / 2, hi, z + S / 2)); g.boundingSphere = g.boundingBox.getBoundingSphere(new THREE.Sphere()); const t = old ?? new THREE.Mesh(g, ground); if (!old) { t.name = scene.land.id; t.castShadow = t.receiveShadow = true; t.userData.tile = true; solid.add(t); } tiles.set(a.key, t); return t; };
  let was = null, version = -1, last = null, todo = [];
  const enter = (a) => { const sets = new Map(); for (const d of a.decor) { const k = kindOf(d); sets.has(k) ? sets.get(k).push(d) : sets.set(k, [d]); } const cell = { x: a.at[0], z: a.at[1], sets: new Map() };
    for (const [k, list] of sets) { kind(list[0]); const at = new Float32Array(list.length * 16), color = new Array(list.length); list.forEach((d, i) => { o.position.fromArray(d.at); o.rotation.y = (d.yaw ?? 0) * Math.PI / 180; o.scale.setScalar(d.model === 'sign' ? 1 : d.scale); o.updateMatrix(); o.matrix.toArray(at, i * 16); color[i] = d.color === PLAIN ? null : d.color; }); cell.sets.set(k, { at, color, n: list.length }); }
    cells.set(a.key, cell); if (a.tile) tile(a); return sets.keys(); };
  const leave = (key) => { const t = tiles.get(key), c = cells.get(key); if (t) { t.visible = false; spare.push(t); tiles.delete(key); } cells.delete(key); return c?.sets.keys() ?? []; };
  /** Sends one kind to the graphics card: what stands within sight, far ones in the simpler shape, at the edge growing out of the ground. */
  const show = (k, x, z) => { const v = kinds.get(k); let count = 0; for (const c of cells.values()) count += c.sets.get(k)?.n ?? 0;
    for (const p of v.parts) { if (count > p.room) { p.room = Math.ceil(count * 1.7); p.build(); } let a = 0, b = 0; for (const c of cells.values()) { const s = c.sets.get(k); if (!s || (c.x - x) ** 2 + (c.z - z) ** 2 > (p.reach + S * 0.71) ** 2) continue;
      for (let i = 0; i < s.n; i++) { const d = Math.hypot(s.at[i * 16 + 12] - x, s.at[i * 16 + 14] - z); if (d >= p.reach) continue; const g = Math.min(1, (p.reach - d) / (p.reach * 0.08)), far = p.twin && d > p.swap, to = far ? p.twin : p.near, j = far ? b++ : a++; m.fromArray(s.at, i * 16); if (g < 1) for (let q = 0; q < 12; q++) m.elements[q] *= g; m.multiply(p.own).toArray(to.instanceMatrix.array, j * 16); if (p.tinted) (s.color[i] ? tint.set(s.color[i]) : p.base).toArray(to.instanceColor.array, j * 3); } }
      for (const [to, c] of [[p.near, a], [p.twin, b]]) if (to) { to.count = c; to.visible = c > 0; if (c) for (const [buf, w] of [[to.instanceMatrix, 16], [to.instanceColor, 3]]) if (buf) { buf.clearUpdateRanges(); buf.addUpdateRange(0, c * w); buf.needsUpdate = true; } } } };
  const ground2 = (x, z) => { for (const [key, t] of tiles) { const c = cells.get(key), d = Math.max(0, Math.hypot(c.x - x, c.z - z) - S * 0.71), lod = d < 130 ? 0 : d < 320 ? 1 : 2, [from, many] = spans[lod]; t.visible = d < reach; if (t.geometry.drawRange.start !== from || t.geometry.drawRange.count !== many) t.geometry.setDrawRange(from, many); } };
  const api = { plants, solid,
    tick(sim, eye) {
      const live = sim.areas.live, jump = !last || last.distanceTo(eye) > reach * 0.2; if (sim !== was || sim.areas.version !== version) { was = sim; version = sim.areas.version; const some = new Set(); for (const key of [...cells.keys()]) if (!live.has(key)) for (const k of leave(key)) some.add(k); for (const a of live.values()) if (!cells.has(a.key)) for (const k of enter(a)) some.add(k); for (const k of some) if (!todo.includes(k)) todo.push(k); if (n) ground2(eye.x, eye.z); }
      if (jump || last.distanceTo(eye) > Math.max(3, reach * 0.012)) { last = (last ?? new THREE.Vector3()).copy(eye); todo = [...kinds.keys()]; if (n) ground2(eye.x, eye.z); }
      for (let i = jump ? todo.length : 1; i-- > 0 && todo.length;) show(todo.shift(), last.x, last.z);
    } };
  // What stands farther out may bring a kind that is not in sight yet: build it now rather than on the way.
  for (const d of sim.areas.kinds) kind(d); api.tick(sim, new THREE.Vector3(...sim.player.feet)); settled = true; return api;
}
