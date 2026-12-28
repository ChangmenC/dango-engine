// Plain boxes of any size and colour in one draw call. Only the middle of each face stretches, so the rounded edges look the same as on a box built for its size.
import * as THREE from 'three/webgpu';
import { attribute, cross, Fn, normalLocal, positionGeometry, normalGeometry, vec3 } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

let unit = null;
/** The shape: which corner a point belongs to (-1 or 1 on each axis) and which way it leans out of it. */
function shape() {
  if (unit) return unit; const g = new RoundedBoxGeometry(2, 2, 2, 2, 0.5), p = g.attributes.position; for (let i = 0; i < p.array.length; i++) p.array[i] = Math.sign(p.array[i]);
  g.deleteAttribute('uv'); return (unit = mergeVertices(g));
}
export function boxMaterial(glow = false) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.62 }), q = attribute('boxTurn', 'vec4'), s = attribute('boxHalf', 'vec4'), turn = (v) => v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2));
  if (glow) { const c = attribute('boxColor', 'vec4'); m.roughness = 0.4; m.emissiveNode = c.xyz.mul(c.w); }
  m.positionNode = Fn(() => { normalLocal.assign(turn(vec3(normalGeometry))); return turn(positionGeometry.mul(s.xyz).add(normalGeometry.mul(s.w))).add(attribute('boxAt', 'vec3')); })(); m.colorNode = attribute('boxColor', 'vec4').xyz; return m;
}
const SHAPE = { boxAt: 3, boxTurn: 4, boxHalf: 4, boxColor: 4 }, c = new THREE.Color();
/** Room for boxes, more is made when needed. add(thing) gives a place, drop(place) frees it. bounds: a Sphere around boxes that stay where they are, so that they cost nothing out of view. */
export function boxRow(material, room = 1, bounds = null) {
  const spare = [], full = [], base = shape(); let top = 0, D = {};
  const make = (n, old) => { const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes.position = base.attributes.position; g.attributes.normal = base.attributes.normal; for (const [k, size] of Object.entries(SHAPE)) { const a = new Float32Array(n * size); if (old) a.set(old[k]); D[k] = a; g.setAttribute(k, new THREE.InstancedBufferAttribute(a, size).setUsage(bounds ? THREE.StaticDrawUsage : THREE.DynamicDrawUsage)); }
    g.boundingSphere = bounds ?? new THREE.Sphere(); const m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.frustumCulled = !!bounds; return m; };
  const loose = (g) => { g.attributes = {}; g.index = null; g.dispose(); }, touch = (...names) => { for (const k of names) r.mesh.geometry.attributes[k].needsUpdate = true; };
  const r = { mesh: make(room),
    add(t) { let i = spare.pop(); if (i === undefined) { if (top === D.boxAt.length / 3) { const old = r.mesh, m = r.mesh = make(Math.max(16, top * 2), { ...D }); old.parent?.add(m); old.removeFromParent(); loose(old.geometry); } i = top++; r.mesh.geometry.instanceCount = top; } const e = Math.min(0.06, Math.min(...t.box) * 0.2); full[i] = [...t.box.map((v) => v / 2 - e), e]; c.set(t.color).toArray(D.boxColor, i * 4); D.boxColor[i * 4 + 3] = t.glow ?? 0; touch('boxColor'); return i; },
    drop(i) { D.boxHalf.fill(0, i * 4, i * 4 + 4); touch('boxHalf'); spare.push(i); },
    put(i, p, q, alive) { p.toArray(D.boxAt, i * 3); q.toArray(D.boxTurn, i * 4); for (let k = 0; k < 4; k++) D.boxHalf[i * 4 + k] = alive ? full[i][k] : 0; }, done() { touch('boxAt', 'boxTurn', 'boxHalf'); }, free() { r.mesh.removeFromParent(); loose(r.mesh.geometry); } };
  r.mesh.geometry.instanceCount = 0; return r;
}
