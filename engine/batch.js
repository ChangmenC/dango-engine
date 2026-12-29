// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Fewer draw calls for a scene of somebody else's: equal meshes that stand still are drawn together, the picture stays the same. Used through parts.js.
// The meshes stay where they are in the scene, only their own drawing is left out: clicking them, reading and changing them works as before.
// Before every picture each one is looked at: whatever moves, gets another material, leaves the scene... is drawn the plain way again in that same picture.
import * as THREE from 'three';
import { pile, row } from './pile.js';

const FEW = 4, HEAVY = 200000, SMALL = 20000, never = () => false, plain = THREE.Object3D.prototype, bare = THREE.Material.prototype, has = Object.prototype.hasOwnProperty;
const HOOKS = ['onBeforeRender', 'onAfterRender', 'onBeforeShadow', 'onAfterShadow'], WATCH = ['version', 'visible', 'opacity', 'transparent', 'alphaTest', 'side', 'wireframe', 'flatShading', 'roughness', 'metalness', 'emissiveIntensity', 'envMapIntensity', 'map', 'normalMap', 'emissiveMap', 'envMap', 'colorWrite', 'depthWrite', 'depthTest', 'blending', 'vertexColors', 'toneMapped', 'fog', 'polygonOffset'];
const nodes = (m) => m.isNodeMaterial === true && Object.keys(m).some((k) => k.endsWith('Node') && m[k]);
const ver = (a) => (a.isInterleavedBufferAttribute ? a.data.version : a.version);
const partial = (g) => g.drawRange.start !== 0 || g.drawRange.count < (g.index?.count ?? g.attributes.position.count);

/** Everything that decides how a material looks, as text: two materials with the same text give the same picture. */
function look(m) {
  let s = m.type; for (const k of Object.keys(m).sort()) { if (k === 'uuid' || k === 'name' || k === 'version' || k === '_listeners') continue; const v = m[k];
    if (v === null || typeof v !== 'object') { if (typeof v === 'function') return m.uuid; s += `|${k}:${v}`; } else if (v.isTexture || v.isNode) s += `|${k}:${v.uuid}`; else if (typeof v.toArray === 'function') s += `|${k}:${v.toArray()}`;
    else if (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype) { try { s += `|${k}:${JSON.stringify(v)}`; } catch { return m.uuid; } } else return m.uuid; }
  return s;
}
// Use the same checks for live copies and the geometry key reused by refresh().
// A renamed attribute can have exactly the same object and version.
function geometryState(g) {
  return {
    start: g.drawRange.start, count: g.drawRange.count,
    index: g.index, indexVersion: g.index ? ver(g.index) : 0,
    attrs: Object.entries(g.attributes).map(([name, attr]) => ({ name, attr, version: ver(attr) })),
  };
}

function geometryChanged(g, old) {
  if (g.drawRange.start !== old.start || g.drawRange.count !== old.count ||
      g.index !== old.index || (g.index && ver(g.index) !== old.indexVersion)) return true;
  let n = 0;
  for (const name in g.attributes) {
    const prev = old.attrs[n++], attr = g.attributes[name];
    if (!prev || name !== prev.name || attr !== prev.attr || ver(attr) !== prev.version) return true;
  }
  return n !== old.attrs.length;
}

/** Two sums over the attributes. Large shapes are only equal to themselves. */
const shapes = new WeakMap();
function shape(g) {
  const { position } = g.attributes; if (position.count > SMALL || g.drawRange.start || g.drawRange.count !== Infinity || Object.values(g.attributes).some((a) => a.isInterleavedBufferAttribute)) return g.uuid;
  const old = shapes.get(g);
  if (old && !geometryChanged(g, old.state)) return old.key;
  const list = Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1));
  let a = 2166136261, b = 5381, key = ''; const sum = (x) => { const w = new Uint8Array(x.buffer, x.byteOffset, x.byteLength); for (let i = 0; i < w.length; i++) { a = Math.imul(a ^ w[i], 16777619); b = Math.imul(b, 33) + w[i] | 0; } };
  for (const [k, x] of list) { key += `${k}${x.itemSize}${x.array.constructor.name}${x.normalized}${x.count},`; sum(x.array); } if (g.index) { key += `index${g.index.count}`; sum(g.index.array); } key += `|${a}|${b}`; shapes.set(g, { state: geometryState(g), key }); return key;
}

/** Why a mesh is left alone, in words for the report; null: it may be drawn together with others. */
function reason(o) {
  const m = o.material, g = o.geometry;
  if (o.isSkinnedMesh) return 'skinned'; if (o.isInstancedMesh || o.isBatchedMesh || g?.isInstancedBufferGeometry || o.count > 1) return 'already many in one'; if (has.call(o, 'intersectsFrustum')) return 'already batched';
  if (Object.getPrototypeOf(o) !== THREE.Mesh.prototype) return 'a class of its own'; if (!m || !g?.attributes.position || Array.isArray(m)) return 'several materials'; if (Object.keys(g.morphAttributes).length) return 'morph targets';
  if (HOOKS.some((k) => o[k] !== plain[k]) || o.customDepthMaterial || o.customDistanceMaterial || m.onBeforeCompile !== bare.onBeforeCompile || m.onBeforeRender !== bare.onBeforeRender || m.customProgramCacheKey !== bare.customProgramCacheKey && has.call(m, 'customProgramCacheKey')) return 'own callbacks';
  if (m.isShaderMaterial || nodes(m) && !m.userData.dango) return 'own shader'; if (m.transparent || m.transmission > 0 || m.blending !== THREE.NormalBlending || m.alphaHash) return 'transparent';
  if (!m.depthTest || !m.depthWrite || m.stencilWrite || m.polygonOffset) return 'depends on the order'; if (nodes(m) && partial(g)) return 'draw range'; if (o.matrixWorld.determinant() <= 0) return 'mirrored'; return null;
}

/** root: the scene, or any part of it. least: from how many equal meshes on it is worth it. skip(mesh) => true leaves one alone, so does `mesh.userData.batch = false` (also on a group). */
export function createBatch(root, { least = FEW, skip = () => false, grain = null } = {}) {
  const restless = new WeakSet(), M = new THREE.Matrix4(), around = new Map(); let sets = [], holder = null, left = {}, seen = 0;

  /** Whether what hangs below `o` is in the scene (0: no) and to be seen (2) or hidden (1). */
  const state = (o) => { if (o === root) return 2; if (!o) return 0; let s = around.get(o); if (s === undefined) { s = state(o.parent); if (s === 2 && !o.visible) s = 1; around.set(o, s); } return s; };
  const put = (p) => { p.set.all.put(p.at, M.copy(p.o.matrixWorld).setPosition(p.was[12] - p.set.mid.x, p.was[13] - p.set.mid.y, p.was[14] - p.set.mid.z)); };
  const show = (p, on) => { p.on = on; if (on) put(p); p.set.all.show(p.at, on); p.set.dirty = true; };
  const free = (p) => { delete p.o.intersectsFrustum; p.o.frustumCulled = p.culled; };
  const same = (p) => { const { o, was } = p, e = o.matrixWorld.elements; for (let i = 0; i < 16; i++) if (e[i] !== was[i]) return false; return true; };
  const asIs = (p) => { const { o } = p, { one } = p.set; return o.geometry === p.g && o.material === p.m && o.frustumCulled && o.castShadow === one.castShadow && o.receiveShadow === one.receiveShadow && o.renderOrder === one.renderOrder && o.layers.mask === one.layers.mask; };
  /** Several materials or shapes that were equal when they were taken together: is this one still? */
  const stamp = (x) => x.isMaterial
    ? [...WATCH.map((k) => x[k]), ...(x.color?.toArray() ?? []), ...(x.emissive?.toArray() ?? [])]
    : geometryState(x);
  const turned = ({ x, old }) => {
    if (!x.isMaterial) return geometryChanged(x, old);
    let i = 0;
    for (const k of WATCH) if (x[k] !== old[i++]) return true;
    for (const c of [x.color, x.emissive]) {
      if (c && (c.r !== old[i++] || c.g !== old[i++] || c.b !== old[i++])) return true;
    }
    return false;
  };

  /** Runs when Three.js has worked out all places for the next picture, before it looks at what to draw. */
  function check() {
    around.clear();
    for (const set of sets) {
      for (const w of set.watch) if (!w.off && turned(w)) { w.off = true; for (const p of set.parts) if (p.g === w.x || p.m === w.x) p.gone = true; }
      let out = false; for (const p of set.parts) { const s = state(p.o.parent), still = same(p); if (!p.gone && s && still && asIs(p)) { const on = s === 2 && p.o.visible; if (on !== p.on) show(p, on); continue; } if (!still) restless.add(p.o); show(p, false); free(p); p.gone = out = true; }
      if (out) set.parts = set.parts.filter((p) => !p.gone); if (set.dirty) { set.all.done(); set.dirty = false; } set.all.mesh.visible = set.parts.length > 0;
    }
    if (holder.parent && holder.parent.children.at(-1) !== holder) queueMicrotask(() => { const c = holder?.parent?.children; if (c && c.at(-1) !== holder) { c.splice(c.indexOf(holder), 1); c.push(holder); } }); // stays the last one, so that the places of all others are known
  }

  /** Far apart and heavy: in halves, so that what is out of view still costs nothing. */
  const halves = (parts) => { const g = parts[0].o.geometry, size = (g.index?.count ?? g.attributes.position.count) / 3; if (size * parts.length < HEAVY || parts.length < least * 2) return [parts];
    const box = new THREE.Box3(); for (const p of parts) box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(p.o.matrixWorld)); const s = box.getSize(new THREE.Vector3()), k = s.x >= s.y && s.x >= s.z ? 12 : s.y >= s.z ? 13 : 14;
    if (s.length() < 1) return [parts]; parts.sort((a, b) => a.o.matrixWorld.elements[k] - b.o.matrixWorld.elements[k]); const n = parts.length >> 1; return [...halves(parts.slice(0, n)), ...halves(parts.slice(n))]; };

  function open(parts) {
    const one = parts[0].o, several = (k) => [...new Set(parts.map((p) => p.o[k]))], mats = several('material'), geos = several('geometry'), own = [];
    const copy = (list) => { if (list.length === 1) return list[0]; const c = list[0].clone(); own.push(c); return c; }, m = copy(mats), g = copy(geos), copied = nodes(m); // a copy: nobody else can change it; pile() copies geometry into BatchedMesh even when one geometry is shared
    const set = { parts, own, mid: new THREE.Box3().setFromPoints(parts.map((p) => new THREE.Vector3().setFromMatrixPosition(p.o.matrixWorld))).getCenter(new THREE.Vector3()), watch: [...(mats.length > 1 ? mats : []), ...(copied || geos.length > 1 ? geos : [])].map((x) => ({ x, old: stamp(x) })), dirty: false, one: { castShadow: one.castShadow, receiveShadow: one.receiveShadow, renderOrder: one.renderOrder, layers: { mask: one.layers.mask } } };
    set.all = copied ? pile(parts.map(() => g), m) : row(g, m, parts.length); // surfaces of the engine know how a pile is turned
    for (const [i, p] of parts.entries()) { const { o } = p; Object.assign(p, { set, g: o.geometry, m: o.material, was: o.matrixWorld.elements.slice(), at: set.all.slot ? set.all.slot[i] : set.all.add(), on: true, gone: false, culled: o.frustumCulled }); put(p); o.intersectsFrustum = never; o.frustumCulled = true; }
    set.all.done(); const { mesh } = set.all; Object.assign(mesh, { castShadow: one.castShadow, receiveShadow: one.receiveShadow, renderOrder: one.renderOrder, matrixAutoUpdate: false, matrixWorldAutoUpdate: false, raycast() {} /* the meshes themselves are hit */ });
    mesh.layers.mask = one.layers.mask; mesh.matrix.makeTranslation(set.mid); mesh.matrixWorld.copy(mesh.matrix); mesh.computeBoundingSphere(); mesh.frustumCulled = parts.every((p) => p.culled); holder.add(mesh); sets.push(set);
  }

  const api = {
    /** Looks at the whole scene again: takes in what is new. What has moved since the first time is left alone. */
    refresh() {
      api.undo(); left = {}; seen = 0; const kinds = new Map(), no = (why) => { left[why] = (left[why] ?? 0) + 1; }; root.updateWorldMatrix(true, true);
      const walk = (o, barred) => { if (o.userData.dangoBatch) return; barred ??= o.userData.batch === false ? 'asked for' : o.isLOD || o.isBundleGroup || o.isClippingGroup ? 'inside a LOD, bundle or clipping group' : null; const order = o.isGroup && o !== root && o.renderOrder ? 'depends on the order' : null;
        if (o.isMesh && o !== root) { seen++; const why = barred ?? (restless.has(o) ? 'moves' : skip(o) ? 'asked for' : reason(o)); if (why) no(why); else { if (grain && o.material.userData.dango === 'grain') grain(o.geometry); /* wood follows its pieces: worked out when a mesh is first drawn alone, a pile has to bring it along */ const key = [o.castShadow, o.receiveShadow, o.renderOrder, o.layers.mask, shape(o.geometry), look(o.material)].join('#'); kinds.has(key) ? kinds.get(key).push({ o }) : kinds.set(key, [{ o }]); } }
        for (const c of o.children) walk(c, barred ?? order); };
      walk(root, null); holder = new THREE.Object3D(); holder.name = 'dango batch'; holder.userData.dangoBatch = true; holder.updateMatrixWorld = check;
      for (const list of kinds.values()) if (list.length < Math.max(2, least)) for (const _ of list) no('too few alike'); else for (const part of halves(list)) open(part);
      if (sets.length) { root.add(holder); check(); } return api;
    },
    /** Everything as it was before. */
    undo() { for (const s of sets) { s.parts.forEach(free); s.all.free(); for (const x of s.own) x.dispose(); } sets = []; holder?.removeFromParent(); return api; },
    get batched() { return sets.reduce((n, s) => n + s.parts.length, 0); }, get groups() { return sets.filter((s) => s.parts.length).length; }, get left() { return { ...left }; },
    get report() { const rest = Object.entries(left).map(([k, n]) => `${n} ${k}`).join(', '); return `${api.batched} of ${seen} meshes in ${api.groups} groups${rest ? `; left alone: ${rest}` : ''}`; },
  };
  return api.refresh();
}
