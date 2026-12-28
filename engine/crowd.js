// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Many things, few draw calls. Whatever shares a material is drawn together, each thing with its own shape, place and turn. The picture stays the same.
// Places are reused when things come and go, so that bullets, drops and enemies never cause a rebuild.
import * as THREE from 'three/webgpu';
import { Fn, batchIndirectIndex, textureLoad, textureSize, ivec2, int, transformNormalToView } from 'three/tsl';
import { pile, row, shelfLife } from './pile.js';
export { pile, row, shelfLife };

/** A direction on the thing itself, turned the way the thing is turned, for `normalNode`. Three.js alone forgets the turn of a thing that is drawn together with others. */
export const turned = Fn(([n], builder) => {
  if (!builder.object?.isBatchedMesh) return transformNormalToView(n);
  const map = textureLoad(builder.object._matricesTexture).onObjectUpdate(({ object }) => object._matricesTexture), wide = int(textureSize(map, 0).x), at = int(batchIndirectIndex).mul(4), x = at.mod(wide), y = at.div(wide), axis = (k) => textureLoad(map, ivec2(x.add(k), y)).xyz, a = axis(0).toVar(), b = axis(1).toVar(), c = axis(2).toVar();
  return transformNormalToView(a.mul(n.x.div(a.dot(a))).add(b.mul(n.y.div(b.dot(b)))).add(c.mul(n.z.div(c.dot(c)))));
});

const FEW = 4, FLAMES = 24, layout = (g) => Object.entries(g.attributes).map(([k, a]) => `${k}${a.itemSize}${a.array.constructor.name}${a.normalized}`).sort().join(), seen = (o, f) => { f(o); for (const c of o.children) if (c.visible) seen(c, f); };
/** Takes the meshes out of dressed things and draws them together. add(id, node), then settle(). node: { group, still, late }.
 *  late: it came while playing. Its kind is drawn together from the first one on: the shader for that is another one, and building it with the fourth would stop the game. */
export function createCrowd(stage) {
  const sets = new Map(), nodes = new Map(), loose = new Set(); let fresh = new Set();
  const place = (set, p) => { p.at = set.all.add(p.o.geometry); set.all.put(p.at, p.o.matrixWorld); if (set.tint) set.all.tint(p.at, p.o.userData.tint); set.all.done(); p.o.layers.disableAll(); };
  const open = (set) => { const one = set.parts[0].o;
    if (set.tint) { set.all = row(one.geometry, one.material, set.parts.length); for (const p of set.parts) place(set, p); }
    else { set.all = pile(set.parts.map((p) => p.o.geometry), one.material); set.parts.forEach((p, i) => { p.at = set.all.slot[i]; set.all.put(p.at, p.o.matrixWorld); p.o.layers.disableAll(); }); set.all.mesh.computeBoundingSphere(); }
    Object.assign(set.all.mesh, { castShadow: one.castShadow, receiveShadow: one.receiveShadow, renderOrder: one.renderOrder }); if (set.parts.some((p) => p.drawn)) set.all.mesh.userData.now = true; /* they were to be seen already */ stage.add(set.all.mesh); };
  return {
    add(id, n, least = FEW) { const parts = []; n.group.updateMatrixWorld(true); seen(n.group, (o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.geometry.morphAttributes.position || o.userData.floor || Array.isArray(o.material) || o.matrixWorld.determinant() < 0 /* mirrored */) return; const m = o.material, tint = !!o.userData.tint; if (m.transparent && m.blending !== THREE.AdditiveBlending) return; // what is behind glass depends on the order
      const key = [tint ? o.geometry.uuid : m.uuid, o.castShadow, o.receiveShadow, o.renderOrder, !!o.geometry.index, layout(o.geometry)].join('|'); if (!sets.has(key)) sets.set(key, { tint, min: tint ? 1 : m.transparent ? FLAMES : least, parts: [], all: null }); const set = sets.get(key); if (n.late && !m.transparent) set.min = 1; const p = { o, id, set, at: null }; set.parts.push(p); parts.push(p); fresh.add(set); }); nodes.set(id, { n, parts, on: true }); loose.add(id); },
    /** After adding: finds a place for everything new. What is left over is drawn the plain way. */
    settle() { for (const set of fresh) { if (set.all) { for (const p of set.parts) if (p.at === null) place(set, p); } else if (set.parts.length >= set.min) { open(set); for (const p of set.parts) loose.add(p.id); } else for (const p of set.parts) p.drawn = true; } fresh = new Set();
      for (const id of loose) { const g = nodes.get(id)?.n.group; if (!g) continue; let left = false; seen(g, (o) => { if ((o.isMesh || o.isLight || o.isSprite) && o.layers.mask) left = true; }); if (!left) g.removeFromParent(); } loose.clear(); },
    remove(id) { const e = nodes.get(id); if (!e) return; nodes.delete(id); for (const p of e.parts) { p.set.parts.splice(p.set.parts.indexOf(p), 1); if (p.at !== null) p.set.all.drop(p.at); } e.n.group.removeFromParent(); },
    /** Back to a thing of its own, which may be changed freely. */
    out(id) { const e = nodes.get(id); if (!e) return; this.remove(id); for (const p of e.parts) p.o.layers.set(0); stage.add(e.n.group); },
    tick(alive) { const done = new Set(); for (const [id, e] of nodes) { const on = alive(id), move = on && (!e.n.still || !e.on); if (move) e.n.group.updateMatrixWorld(); for (const p of e.parts) { if (p.at === null) continue; const { all, tint } = p.set; if (on !== e.on) { all.show(p.at, on); done.add(all); } if (move) { all.put(p.at, p.o.matrixWorld); if (tint) all.tint(p.at, p.o.userData.tint); done.add(all); } } e.on = on; } for (const a of done) a.done(); },
    free() { for (const s of sets.values()) s.all?.free(); sets.clear(); nodes.clear(); loose.clear(); fresh.clear(); },
  };
}
