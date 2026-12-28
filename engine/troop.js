// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// A crowd of figures made of moving parts. All parts that share a material are one shape, drawn once for the whole crowd; a small table says where every part of everybody is.
import * as THREE from 'three/webgpu';
import { Fn, attribute, instanceIndex, int, ivec2, mat4, normalLocal, positionLocal, textureLoad, transformNormal } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NONE = new THREE.Matrix4().makeScale(0, 0, 0), SAME = new THREE.Matrix4(), WHITE = new THREE.Color('#ffffff'), dressed = new WeakMap(), joined = new WeakMap();
const layout = (g) => `${!!g.index}|${Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + a.array.constructor.name + a.normalized).sort()}`;
const placed = Fn((_, builder) => { const map = textureLoad(builder.object.userData.table).onObjectUpdate(({ object }) => object.userData.table), x = int(attribute('part', 'float')).mul(4), c = (k) => textureLoad(map, ivec2(x.add(k), int(instanceIndex))), M = mat4(c(0), c(1), c(2), c(3)).toVar(); normalLocal.assign(transformNormal(normalLocal, M)); return M.mul(positionLocal).xyz; });
/** The same material for a shape whose parts move by themselves. */
const moving = (m) => { if (!dressed.has(m)) { const c = m.clone(); for (const k in m) if (k.endsWith('Node') && m[k]) c[k] = m[k]; c.positionNode = placed(); dressed.set(m, c); } return dressed.get(m); };
/** Which parts are drawn together. `apart`: none, for motion blur, which has to know where every part was before. */
const sets = (parts, apart) => { const by = new Map(); parts.forEach((p, j) => { const key = apart || p.material.positionNode ? j : [p.material.uuid, p.castShadow, p.receiveShadow, !!p.userData.suit, !!p.userData.own, layout(p.geometry)].join(); by.has(key) ? by.get(key).push(j) : by.set(key, [j]); }); return [...by.values()]; };
const join = (parts, l) => { const first = parts[l[0]].geometry; if (l.length === 1) return first; if (!joined.has(first)) joined.set(first, mergeGeometries(l.map((j, s) => { const g = parts[j].geometry.clone(); g.morphAttributes = {}; g.setAttribute('part', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(s), 1)); return g; }))); return joined.get(first); };

/** parts: meshes of the rig. room: for how many. */
export function troop(stage, parts, room, apart = false, now = false) {
  const color = new THREE.Color(), of = [], groups = sets(parts, apart).map((l) => {
    const p = parts[l[0]], shape = join(parts, l); let geo = shape; if (p.userData.own) { geo = new THREE.BufferGeometry(); geo.index = shape.index; for (const [k, v] of Object.entries(shape.attributes)) geo.setAttribute(k, v); geo.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(room * 3), 3)); }
    const many = l.length > 1, m = new THREE.InstancedMesh(geo, many ? moving(p.material) : p.material, room); if (p.userData.suit) m.setColorAt(0, WHITE); m.castShadow = p.castShadow; m.receiveShadow = p.receiveShadow; m.frustumCulled = false; m.userData.now = now;
    if (many) { m.userData.table = new THREE.DataTexture(new Float32Array(room * l.length * 16), l.length * 4, room, THREE.RGBAFormat, THREE.FloatType); m.userData.table.needsUpdate = true; } for (let i = 0; i < room; i++) m.setMatrixAt(i, many ? SAME : NONE);
    const g = { m, l, table: many ? m.userData.table : null, suit: !!p.userData.suit }; l.forEach((j, s) => { of[j] = [g, s]; }); stage.add(m); return g; });
  const put = (i, j, M) => { const [g, s] = of[j]; if (g.table) M.toArray(g.table.image.data, (i * g.l.length + s) * 16); else g.m.setMatrixAt(i, M); };
  return { room, meshes: groups.map((g) => g.m), put, hide(i) { for (let j = 0; j < parts.length; j++) put(i, j, NONE); },
    at(i, M) { const [g, s] = of[0]; return g.table ? M.fromArray(g.table.image.data, (i * g.l.length + s) * 16) : (g.m.getMatrixAt(i, M), M); },
    dye(i, c) { color.set(c); for (const { m, suit } of groups) { const tint = m.geometry.attributes.tint; if (tint) { color.toArray(tint.array, i * 3); tint.needsUpdate = true; } if (suit) { m.setColorAt(i, color); m.instanceColor.needsUpdate = true; } } },
    done() { for (const g of groups) (g.table ?? g.m.instanceMatrix).needsUpdate = true; }, count(n) { for (const g of groups) g.m.count = n; }, show(on) { for (const g of groups) g.m.visible = on; },
    /** Leaves the shared shapes alone: only the table and the list of colours are its own. */
    free() { for (const { m, table } of groups) { stage.remove(m); table?.dispose(); if (m.geometry.attributes.tint) { m.geometry.attributes = { tint: m.geometry.attributes.tint }; m.geometry.index = null; m.geometry.dispose(); } m.dispose(); } } };
}
