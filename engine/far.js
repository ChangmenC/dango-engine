// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Wide worlds. Of thousands of trees only those within sight are sent to the graphics card, far ones in a simpler shape, and at the edge of sight they grow out of
// the ground instead of jumping in. Everything else that stands far beyond the haze is left out as a whole. Nobody has to ask for it; `look.view` says how far one sees.
import * as THREE from 'three/webgpu';
const CELL = 32, MANY = 64;
/** A flower 15 cm across is smaller than a dot at 450 times its size: nobody sees that it is not drawn. */
export const SMALL = 450;

/** Of one InstancedMesh or BatchedMesh: keeps all places, shows those near `eye`. */
function flock(mesh, sight, stage) {
  const n = mesh.isBatchedMesh ? mesh.instanceCount : mesh.count, all = new Float32Array(n * 16), m = new THREE.Matrix4(), cells = new Map(), batch = mesh.isBatchedMesh, tint = !batch && mesh.instanceColor?.array.slice(), simple = mesh.userData.far; let twin = null;
  for (let i = 0; i < n; i++) { mesh.getMatrixAt(i, m); m.toArray(all, i * 16); const k = `${Math.floor(all[i * 16 + 12] / CELL)},${Math.floor(all[i * 16 + 14] / CELL)}`; cells.has(k) ? cells.get(k).push(i) : cells.set(k, [i]); }
  const size = batch ? 0 : (mesh.geometry.boundingSphere ?? (mesh.geometry.computeBoundingSphere(), mesh.geometry.boundingSphere)).radius, swap = simple ? size * 55 : Infinity, reach = batch ? sight : Math.min(sight, Math.max(45, size * SMALL)); // metres at which nobody can tell the simple shape any more
  if (!batch) { mesh.frustumCulled = false; if (simple) { twin = new THREE.InstancedMesh(simple, mesh.material, n); if (tint) { twin.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); } Object.assign(twin, { castShadow: mesh.castShadow, receiveShadow: mesh.receiveShadow, renderOrder: mesh.renderOrder, frustumCulled: false, count: 0 }); twin.userData.loose = true; stage.add(twin); } }
  const put = (to, j, i, k) => { const a = to.instanceMatrix.array; for (let q = 0; q < 16; q++) a[j * 16 + q] = q < 12 ? all[i * 16 + q] * k : all[i * 16 + q]; if (tint) for (let q = 0; q < 3; q++) to.instanceColor.array[j * 3 + q] = tint[i * 3 + q]; };
  const sent = (to, c) => { to.count = c; to.visible = c > 0; if (!c) return; to.instanceMatrix.clearUpdateRanges(); to.instanceMatrix.addUpdateRange(0, c * 16); to.instanceMatrix.needsUpdate = true; if (tint) { to.instanceColor.clearUpdateRanges(); to.instanceColor.addUpdateRange(0, c * 3); to.instanceColor.needsUpdate = true; } };
  let on = new Set([...Array(n).keys()]);
  return { twin, tick(x, z) {
    let a = 0, b = 0; const now = batch && new Set();
    for (const [key, list] of cells) { const [cx, cz] = key.split(',').map((v) => (+v + 0.5) * CELL); if ((cx - x) ** 2 + (cz - z) ** 2 > (reach + CELL * 0.71) ** 2) continue;
      for (const i of list) { const d = Math.hypot(all[i * 16 + 12] - x, all[i * 16 + 14] - z); if (d >= reach) continue; const k = Math.min(1, (reach - d) / (reach * 0.08));
        if (batch) { now.add(i); if (k < 1 || !on.has(i) || on.edge?.has(i)) { m.fromArray(all, i * 16); for (let q = 0; q < 12; q++) m.elements[q] *= k; mesh.setMatrixAt(i, m); } if (k < 1) (now.edge ??= new Set()).add(i); if (!on.has(i)) mesh.setVisibleAt(i, true); } else if (twin && d > swap) put(twin, b++, i, k); else put(mesh, a++, i, k); } }
    if (batch) { for (const i of on) if (!now.has(i)) mesh.setVisibleAt(i, false); on = now; } else { sent(mesh, a); if (twin) sent(twin, b); } } };
}

/** content: what stands still for the whole level. */
export function createFar(stage, content, reach) {
  const flocks = [], still = [], ball = new THREE.Sphere(); let last = null, turn = 0; const step = Math.max(3, reach * 0.012);
  for (const o of content) { if (!o.userData.loose && !o.userData.still) continue; const many = (o.isInstancedMesh ? o.count : o.isBatchedMesh ? o.instanceCount : 0);
    o.updateMatrixWorld(); if (many) { if (!o.boundingSphere) o.computeBoundingSphere(); ball.copy(o.boundingSphere); } else if (o.isMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); ball.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); } else continue;
    if (many >= MANY && ball.radius > Math.min(reach, 90)) flocks.push(flock(o, reach, stage)); else if (o.userData.still) still.push([o, ball.center.clone(), ball.radius]); }
  if (!flocks.length && still.length < 8) return null;
  return { added: flocks.map((f) => f.twin).filter(Boolean),
    /** Only every few metres is it worth looking again, and then one kind per frame. */
    tick(eye) { if (last && last.distanceTo(eye) < reach * 0.2) { if (turn < flocks.length) { const f = flocks[turn++]; f.tick(eye.x, eye.z); return; } if (last.distanceTo(eye) < step) return; turn = 0; last.copy(eye); } else { last = (last ?? new THREE.Vector3()).copy(eye); turn = flocks.length; for (const f of flocks) f.tick(eye.x, eye.z); } for (const [o, c, r] of still) o.visible = c.distanceTo(eye) - r < reach; } };
}
