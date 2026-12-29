// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Shelves for things that are drawn together: one draw call for shapes that share a material (pile), or for copies of one shape (row).
// Imports plain 'three', which has the same classes in both builds: so these also serve a project with a WebGLRenderer (parts.js).
import * as THREE from 'three';

const NONE = new THREE.Matrix4().makeScale(0, 0, 0), WHITE = new THREE.Color('#ffffff'), LIGHT = 60000;

/** One draw call for shapes of any size that share a material. add(shape) gives a place, drop(place) frees it. The first `shapes` get places 0, 1, 2... sorted by shape. */
export function pile(shapes, material) {
  const kinds = new Map(), of = [], slot = []; let points = 0, corners = 0, used = 0, begun = false; for (const g of new Set(shapes)) { points += g.attributes.position.count; corners += g.index?.count ?? 0; }
  const mesh = new THREE.BatchedMesh(shapes.length, points, corners, material); mesh.sortObjects = false; mesh.frustumCulled = false; let load = 0; const size = (g) => (g.index?.count ?? g.attributes.position.count) / 3, weigh = (n) => { load += n; mesh.perObjectFrustumCulled = load > LIGHT; }; // few triangles: drawing them all costs less than asking for each whether it is in view, and still.js can record them
  const p = { mesh, slot,
    add(g) {
      let k = kinds.get(g); if (!k) { const n = g.attributes.position.count, c = g.index?.count ?? 0, full = () => mesh.unusedVertexCount < n || mesh.unusedIndexCount < c; if (begun && full()) { mesh.optimize(); if (full()) { points = points * 2 + n; corners = corners * 2 + c; mesh.setGeometrySize(points, corners); } } let id; try { id = mesh.addGeometry(g); } catch (e) { throw new Error(`pile(): one draw call holds shapes alike only (all with an index or none, the same attributes); ${g.type} does not fit: ${e.message}`); } kinds.set(g, k = { id, n: 0 }); begun = true; }
      if (used === mesh.maxInstanceCount) mesh.setInstanceCount(Math.max(16, used * 2)); used++; k.n++; const i = mesh.addInstance(k.id); of[i] = g; weigh(size(g)); return i; },
    drop(i) { const g = of[i], k = kinds.get(g); mesh.deleteInstance(i); weigh(-size(g)); used--; if (!--k.n) { mesh.deleteGeometry(k.id); kinds.delete(g); } },
    put(i, m) { mesh.setMatrixAt(i, m); }, show(i, on) { mesh.setVisibleAt(i, on); }, done() {}, free() { mesh.removeFromParent(); mesh.dispose(); } };
  for (const g of new Set(shapes)) shapes.forEach((s, i) => { if (s === g) slot[i] = p.add(g); }); return p;
}

/** One draw call for copies of one shape, each with its own colour. (No DynamicDrawUsage anywhere in here: Three.js then sends the whole buffer again in every pass of every frame.) */
export function row(geometry, material, room = 1) {
  const spare = [], make = (n) => { const m = new THREE.InstancedMesh(geometry, material, n); m.setColorAt(0, WHITE); m.frustumCulled = false; return m; }; let top = 0;
  const r = { mesh: make(room),
    add() { if (spare.length) return spare.pop(); const old = r.mesh; if (top === old.instanceMatrix.count) { const m = r.mesh = make(Math.max(16, top * 2)); m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); m.castShadow = old.castShadow; m.receiveShadow = old.receiveShadow; m.renderOrder = old.renderOrder; old.parent?.add(m); old.removeFromParent(); old.dispose(); } r.mesh.count = ++top; return top - 1; },
    drop(i) { r.put(i, NONE); r.done(); spare.push(i); }, put(i, m) { r.mesh.setMatrixAt(i, m); }, show(i, on) { if (!on) r.put(i, NONE); }, tint(i, c) { r.mesh.setColorAt(i, c); r.mesh.instanceColor.needsUpdate = true; }, done() { r.mesh.instanceMatrix.needsUpdate = true; }, free() { r.mesh.removeFromParent(); r.mesh.dispose(); } };
  r.mesh.count = 0; return r;
}

/** Remembers what is in use. The last `room` things nobody uses stay at hand; gone(key) is told about older ones. */
export function shelfLife(room, gone) {
  const users = new Map(), idle = new Set();
  return { take(key) { idle.delete(key); users.set(key, (users.get(key) ?? 0) + 1); }, clear() { users.clear(); idle.clear(); },
    give(key) { const n = users.get(key) - 1; if (n > 0) return users.set(key, n); users.delete(key); idle.add(key); if (idle.size > room) { const [old] = idle; idle.delete(old); gone(old); } } };
}
