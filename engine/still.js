// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// What stands still costs next to nothing. Three.js looks at every object again in every pass of every frame, also at a house that has not moved for an hour.
// Here everything that has kept still for a moment is recorded once per pass (a WebGPU render bundle) and played back with one call. Whatever moves, changes its
// material, comes or goes drops out by itself and is drawn the plain way. Nobody has to mark anything as static, and the picture stays the same.
import * as THREE from 'three/webgpu';
import { uniform, renderGroup } from 'three/tsl';
const { NONE, OBJECT } = THREE.NodeUpdateType, CALM = 20, FEWEST = 4, PAUSE = 15, LONG = 240, idle = THREE.Object3D.prototype.onBeforeRender, idle2 = THREE.Object3D.prototype.onAfterRender, idle3 = THREE.Material.prototype.onBeforeRender, idle4 = THREE.BatchedMesh.prototype.onBeforeRender;

const same = (a, b) => a === b || (a !== null && typeof a === 'object' && b !== null && typeof b === 'object' && a.constructor === b.constructor && typeof b.equals === 'function' && a.equals(b));
const copy = (v) => (v !== null && typeof v === 'object' && typeof v.clone === 'function' && !v.isTexture ? v.clone() : v);

/** A number for the whole picture (clock, weather, place of the player): sent once per pass, not with every object, so it does not wake what stands still. */
export const common = (v) => uniform(v).setGroup(renderGroup);

/** What a shader depends on besides the place of the object and the plain settings of its material. null: something in it cannot be watched. */
function study(state, batch) {
  const { observer } = state, values = [], own = [], pictures = [], each = [], known = new Set(), tables = new Set(), early = state.updateBeforeNodes, late = state.updateAfterNodes; if (observer.hasAnimation) return null;
  if (early.some((n) => n.getUpdateBeforeType() === OBJECT) || late.some((n) => n.getUpdateAfterType() === OBJECT)) return null;
  for (const n of state.updateNodes) {
    const type = n.constructor.type; if (n.getUpdateType() !== OBJECT) { each.push(n); continue; } if (type === 'UniformGroupNode') continue;
    if (type === 'TextureNode') { tables.add(n); continue; } if (type === 'EventNode' && batch) continue; // the places of a batch: watched with the object
    if (type === 'ModelNode' && n.scope !== 'viewPosition') known.add(n.uniformNode);
    else if (type === 'MaterialReferenceNode' && observer.refreshUniforms.includes(n.property)) known.add(n.node);
    else if (n.isUniformNode === true) own.push([n, n]);
    else if (n.node && !n.count && n.object) { each.push(n); values.push(n.node); }
    else if (n.node && !n.count) own.push([n, n.node]);
    else return null;
  }
  const mine = new Set(own.map((o) => o[1]));
  for (const g of state.bindings) for (const b of g.bindings) {
    if (b.isSampledTexture) { if (b.store) return null; if (!tables.has(b.textureNode) && !(batch && b.textureNode.value.format === THREE.RedIntegerFormat)) pictures.push(b.textureNode); } else if (b.isSampler || b.groupNode?.shared === true) continue;
    else if (b.isUniformsGroup) { for (const u of b.uniforms) { const n = u.nodeUniform.node; if (!known.has(n) && !mine.has(n)) values.push(n); } }
    else if (b.isUniformBuffer && b.nodeUniform?.value?.length) known.add(b); // the places of a few copies: their version is watched with the object
    else return null;
  }
  return { early, late, each, values, own, pictures, copies: [...known].some((b) => b.isUniformBuffer) };
}

export function still(renderer) {
  const { backend } = renderer, none = { forget() {}, stats: () => ({ recorded: 0, passes: 0 }) }; if (!backend.isWebGPUBackend) return none;
  const nodes = renderer._nodes, draw = renderer._renderObjects, whole = renderer.render, plans = new WeakMap(), marks = new WeakMap(), loud = new WeakMap(); let passes = new Map(), now = 0, deep = 0, turns = 0;
  renderer.render = function (...a) { if (!deep++) now++; try { return whole.apply(this, a); } finally { deep--; } };

  /** Whether an object is as it was, looked at once per picture. `v` counts its changes. */
  const mark = (o) => {
    let m = marks.get(o); if (!m) marks.set(o, m = { at: -1, v: 0, calm: 0, need: CALM, matrix: new Float64Array(16), g: null, m: null, k: 0, n: 0, flags: 0 }); if (m.at === now) return m; m.at = now;
    const e = o.matrixWorld.elements, g = o.geometry, h = m.matrix; let moved = m.g !== g || m.m !== o.material; for (let i = 0; i < 16; i++) if (h[i] !== e[i]) { h[i] = e[i]; moved = true; }
    let k = g.id + (g.index?.version ?? 0) + g.drawRange.start * 3 + (g.drawRange.count === Infinity ? 0 : g.drawRange.count + 1); for (const a in g.attributes) { const x = g.attributes[a]; k += x.isInterleavedBufferAttribute ? x.data.version : x.version; }
    const n = o.isInstancedMesh ? o.count + o.instanceMatrix.version * 7 + (o.instanceColor?.version ?? 0) * 13 : o.isBatchedMesh ? o._matricesTexture.version * 7 + o._indirectTexture.version + (o._colorsTexture?.version ?? 0) * 13 + (o._visibilityChanged ? now : 0) : o.count ?? 1, f = (o.castShadow ? 1 : 0) + (o.receiveShadow ? 2 : 0) + o.material.version * 4;
    if (moved || m.k !== k || m.n !== n || m.flags !== f) { m.g = g; m.m = o.material; m.k = k; m.n = n; m.flags = f; if (m.calm >= m.need) m.need = Math.min(600, m.need * 2); /* moves now and then: wait longer next time */ m.v++; m.calm = 0; } else m.calm++;
    return m;
  };
  const fits = ({ object: o, material: m, group, clippingContext }) => o.isMesh === true && (!o.isBatchedMesh || !o.perObjectFrustumCulled && !o.sortObjects) && !o.isSkinnedMesh && !o.userData.table && !group && !(clippingContext?.unionPlanes.length || clippingContext?.intersectionPlanes.length) && !o.morphTargetInfluences && o.renderOrder === 0 && o.layers.mask === 1 && !m.transparent && !(m.transmission > 0) && !m.userData.live && !(loud.get(m) > 2) && o.onBeforeRender === (o.isBatchedMesh ? idle4 : idle) && o.onAfterRender === idle2 && m.onBeforeRender === idle3;
  const there = (o, scene) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === scene) return true; } return false; };
  const drop = (p) => { for (const t of p.heard) t.removeEventListener('dispose', p.spoil); p.heard = []; p.gpu = null; p.items = new Map(); };

  function record(p, items, camera, scene, lights) {
    drop(p); const ctx = renderer._currentRenderContext, key = { bundleGroup: { isBundleGroup: true, static: false, version: 0 } }, data = backend.get(key), was = renderer._currentRenderBundle, count = { ...renderer.info.render }; data.renderObjects = []; data.version = 0; p.made = now;
    for (const i of items) if (i.object.isInstancedMesh) i.object.instanceMatrix.version = i.object.instanceMatrix.version; // nothing to do: buffers are sent by the recording itself
    backend.beginBundle(ctx); renderer._currentRenderBundle = key; try { draw.call(renderer, items, camera, scene, lights, null); } finally { renderer._currentRenderBundle = was; backend.finishBundle(ctx, key); }
    const ros = data.renderObjects, gpu = data.bundleGPU, w = { early: new Map(), late: new Map(), each: new Map(), values: new Map(), pictures: new Map(), groups: new Set(), own: [], materials: new Map() }; for (const r of ros) r.bundle = null; if (data.version === -1) return play(gpu, ctx); // some shader is not ready yet
    let bad = false; const states = new Set(), saved = { drawCalls: renderer.info.render.drawCalls - count.drawCalls, triangles: renderer.info.render.triangles - count.triangles };
    for (const r of ros) { const s = r.getNodeBuilderState(); let plan = plans.get(s); if (plan === undefined) plans.set(s, plan = study(s, r.object.isBatchedMesh)); const from = r.object.material; if (!plan || plan.copies && !r.object.isInstancedMesh) { loud.set(from, 9); bad = true; if (api.log) { const k = `cannot watch ${s.updateNodes.filter((n) => n.getUpdateType() === OBJECT).map((n) => n.constructor.type)} | ${s.updateBeforeNodes.filter((n) => n.getUpdateBeforeType() === OBJECT).map((n) => n.constructor.type)} | ${s.bindings.flatMap((g) => g.bindings).map((b) => b.constructor.name)}`; api.log[k] = (api.log[k] ?? 0) + 1; } continue; }
      for (const o of plan.own) { nodes.getNodeFrameForRender(r).updateNode(o[0]); w.own.push([r, o[0], o[1], copy(o[1].value), from]); } for (const g of r.getBindings()) for (const b of g.bindings) if ((b.isNodeUniformsGroup || b.isNodeUniformBuffer) && b.groupNode.shared) w.groups.add(b);
      w.materials.set(from, r.getMonitor()); if (states.has(s)) continue; states.add(s); for (const k of ['early', 'late', 'each']) for (const n of plan[k]) if (!w[k].has(n)) w[k].set(n, r); /* with the object it belongs to: a mirror hides its own surface while it looks */
      for (const n of plan.values) (w.values.get(n) ?? w.values.set(n, { v: copy(n.value), of: new Set() }).get(n)).of.add(from); for (const n of plan.pictures) (w.pictures.get(n) ?? w.pictures.set(n, { t: n.value, v: n.value.version, of: new Set() }).get(n)).of.add(from); }
    play(gpu, ctx); if (bad || !ros.length) return;
    for (const [m, monitor] of w.materials) w.materials.set(m, { monitor, d: monitor.getMaterialData(m), v: -1 }); for (const x of w.materials.values()) x.v = x.d._version;
    p.heard = [...new Set(ros.flatMap((r) => [r.object.geometry, r.object.material, r.object, r.material]))]; for (const t of p.heard) t.addEventListener('dispose', p.spoil);
    Object.assign(p, { gpu, w, rep: ros[0], saved, spoiled: false, wide: ctx.width, high: ctx.height, items: new Map(items.map((i) => [i.object, { v: marks.get(i.object).v, turn: 0 }])) });
  }
  const play = (gpu, ctx) => { const d = backend.get(ctx); d.currentPass.executeBundles([gpu]); d.currentSets = { attributes: {}, bindingGroups: [], pipeline: null, index: null }; /* a bundle leaves no settings behind */ };
  const noisy = (of, why) => { if (api.log) { const k = why(); api.log[k] = (api.log[k] ?? 0) + 1; } for (const m of of) loud.set(m, (loud.get(m) ?? 0) + 1); return false; };

  /** Brings what all recorded objects share up to date (camera, light, time) and tells whether the recording still holds. */
  function fresh(p, camera, scene) {
    const { w, rep } = p, by = (r) => { r.camera = camera; r.scene = scene; return nodes.getNodeFrameForRender(r); };
    for (const [n, r] of w.early) by(r).updateBeforeNode(n); /* a shadow may be drawn here, and leaves its own camera behind */ const id = by(rep).renderId; for (const [n, r] of w.each) by(r).updateNode(n);
    for (const [n, x] of w.values) if (!same(x.v, n.value)) return noisy(x.of, () => `value ${n.name || n.constructor.type} ${JSON.stringify(x.v)?.slice(0, 60)} -> ${JSON.stringify(n.value)?.slice(0, 60)}`); for (const [n, x] of w.pictures) if (x.t !== n.value || x.v !== n.value.version) return noisy(x.of, () => `picture ${n.constructor.type} ${n.value.name} ${n.value.image?.width} ${x.t === n.value} ${x.v} -> ${n.value.version}`);
    for (const x of w.own) { by(x[0]).updateNode(x[1]); if (!same(x[3], x[2].value)) return noisy([x[4]], () => `own ${x[1].constructor.type} ${x[1].property ?? ''} ${x[1].update} `); }
    for (const [m, x] of w.materials) { if (x.d._renderId !== id) { x.d._renderId = id; if (!x.monitor.equalsMaterialData(m, x.d)) x.d._version++; } if (x.d._version !== x.v) return noisy([m], () => `material ${m.type} ${m.name}`); }
    for (const b of w.groups) { if (!nodes.updateGroup(b)) continue; if (b.update()) backend.updateBinding(b); if (b.updateRanges.length) b.clearUpdateRanges(); }
    for (const [n, r] of w.late) by(r).updateAfterNode(n); return true;
  }

  let glassy = false; const clear = renderer._renderTransparents; renderer._renderTransparents = function (...a) { const was = glassy; glassy = true; try { return clear.apply(this, a); } finally { glassy = was; } }; // see-through things come last and in order: never recorded
  const nested = renderer._renderScene; renderer._renderScene = function (...a) { const was = glassy; glassy = false; try { return nested.apply(this, a); } finally { glassy = was; } };
  renderer._renderObjects = function (list, camera, scene, lights, passId = null) {
    if (this._currentRenderBundle !== null || passId !== null || glassy || list.length < FEWEST || !scene.isScene || camera.isArrayCamera || api.off) return draw.call(this, list, camera, scene, lights, passId);
    const ctx = this._currentRenderContext; let byCam = passes.get(ctx); if (!byCam) passes.set(ctx, byCam = new Map()); let p = byCam.get(camera); if (!p) { p = { gpu: null, items: new Map(), heard: [], made: -99, spoiled: false }; p.spoil = () => { p.spoiled = true; }; byCam.set(camera, p); }
    const rest = [], calm = [], sky = [], turn = ++turns; let seen = 0, broken = p.spoiled || p.gpu && (p.wide !== ctx.width || p.high !== ctx.height);
    for (const i of list) { if (!i.material.depthTest || !i.material.depthWrite) { sky.push(i); continue; } /* the background: before everything else */ const has = p.items.get(i.object), ok = fits(i); if (has) { seen++; has.turn = turn; if (ok && mark(i.object).v === has.v) { calm.push(i); continue; } broken = true; } if (ok) { const m = mark(i.object); if (m.calm >= m.need) { calm.push(i); if (!has) p.waits = true; continue; } } rest.push(i); }
    if (p.gpu && !broken && seen < p.items.size) for (const [o, has] of p.items) if (has.turn !== turn && (mark(o).v !== has.v || !there(o, scene))) { broken = true; break; } // out of view is fine, hidden or gone is not
    const under = () => { if (sky.length) draw.call(this, sky, camera, scene, lights, passId); }, age = now - p.made, ripe = age > PAUSE; if (age > LONG && seen < p.items.size * 0.6) p.waits = true; /* much of it is out of view by now: record only what is seen */ if (p.gpu && !broken && !(p.waits && ripe) && fresh(p, camera, scene)) { p.waits = false; under(); play(p.gpu, ctx); this.info.render.drawCalls += p.saved.drawCalls; this.info.render.triangles += p.saved.triangles; for (const i of calm) if (!p.items.has(i.object)) rest.push(i); }
    else { p.waits = false; p.spoiled = false; if (calm.length < FEWEST || !ripe) { drop(p); return draw.call(this, list, camera, scene, lights, passId); } under(); record(p, calm, camera, scene, lights); }
    if (rest.length) draw.call(this, rest, camera, scene, lights, passId);
  };
  const api = { off: false, has: (o) => [...passes.values()].some((c) => [...c.values()].some((p) => p.items.has(o))), /** Everything is looked at anew: after a level was exchanged. */ forget() { for (const c of passes.values()) for (const p of c.values()) drop(p); passes = new Map(); }, stats() { let n = 0, k = 0; for (const c of passes.values()) for (const p of c.values()) if (p.gpu) { k++; n += p.items.size; } return { recorded: n, passes: k }; }, loud, why: () => [...passes.values()].flatMap((c) => [...c.values()]).map((p) => [p.items.size, !!p.gpu, p.made]) };
  return api;
}
