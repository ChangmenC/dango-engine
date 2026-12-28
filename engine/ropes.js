// Draws ropes and springs of the joints, and the rope that holds the player. A rope with slack hangs through.
import * as THREE from 'three/webgpu';
const PARTS = 10;
export function createRopes(stage) {
  const up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), q = new THREE.Quaternion(), d = new THREE.Vector3(), s = new THREE.Vector3(), M = new THREE.Matrix4(), hue = new THREE.Color();
  /** A coil one metre long; the wire is thin along it, because it is stretched to the length of the spring. */
  const coil = () => { const N = 200, K = 6, v = [], f = []; for (let i = 0; i <= N; i++) { const t = i / N, a = t * 9 * 6.2832; for (let k = 0; k < K; k++) { const b = k / K * 6.2832, r = 1 + Math.cos(b) * 0.16; v.push(Math.cos(a) * r, t - 0.5 + Math.sin(b) * 0.016, Math.sin(a) * r); if (i < N) { const x = i * K + k, y = i * K + (k + 1) % K; f.push(x, y, x + K, y, y + K, x + K); } } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(f); g.computeVertexNormals(); return g; };
  const kinds = { rope: { geo: new THREE.CylinderGeometry(0.03, 0.03, 1, 7, 1, true), parts: PARTS, material: { roughness: 0.95 } }, spring: { geo: null, parts: 1, material: { roughness: 0.35, metalness: 0.8 } } }; let seen = null, count = -1;
  const room = (k, n) => { const K = kinds[k]; if (K.mesh && K.size >= n) return K; if (K.mesh) { stage.remove(K.mesh); K.mesh.dispose(); } K.size = Math.max(8, n * 2); K.geo ??= coil(); K.mesh = new THREE.InstancedMesh(K.geo, K.m ??= new THREE.MeshStandardMaterial(K.material), K.size); K.mesh.castShadow = K.mesh.receiveShadow = true; K.mesh.frustumCulled = false; stage.add(K.mesh); seen = null; return K; };
  const stick = (K, i, a, b, wide) => { d.subVectors(b, a); const l = d.length() || 1e-4; q.setFromUnitVectors(up, d.divideScalar(l)); p.addVectors(a, b).multiplyScalar(0.5); K.mesh.setMatrixAt(i, M.compose(p, q, s.set(wide, l, wide))); }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    /** held: the rope of player.hook(), or null; ends(): its two ends, how far the hand is from where the rope is measured, and how thick it looks (thinner right before the eye). */
    tick(joints, pose, held = null, ends = null) {
      const list = joints.list.filter((j) => j.draw); if (held?.draw) list.push(held); if (!list.length && !seen?.length) return; const same = seen && seen.length === list.length && list.every((j, i) => j === seen[i]);
      for (const k of ['rope', 'spring']) { const l = list.filter((j) => (j.how === 'spring') === (k === 'spring')), n = l.length * kinds[k].parts; if (!n) { if (kinds[k].mesh) kinds[k].mesh.count = 0; continue; } const K = room(k, n); K.mesh.count = n;
        l.forEach((j, i) => { const [e, f, arm = 0, wide = 1] = j === held ? ends() : joints.ends(j, pose), L = j.length - arm, gap = Math.hypot(e[0] - f[0], e[1] - f[1], e[2] - f[2]); if (k === 'spring') { stick(K, i, a.fromArray(e), b.fromArray(f), 0.13); } else { const drop = j.how === 'rope' && L > gap ? Math.sqrt(Math.max(0, 0.375 * gap * (L - gap))) + Math.max(0, L - gap) * (gap < L * 0.4 ? 0.3 : 0) : 0; a.fromArray(e); for (let n = 1; n <= PARTS; n++) { const t = n / PARTS; b.set(e[0] + (f[0] - e[0]) * t, e[1] + (f[1] - e[1]) * t - drop * 4 * t * (1 - t), e[2] + (f[2] - e[2]) * t); stick(K, i * PARTS + n - 1, a, b, wide); c.copy(b); a.copy(c); } }
          if (!same) for (let n = 0; n < K.parts; n++) K.mesh.setColorAt(i * K.parts + n, hue.set(j.draw === true ? '#6b4f35' : j.draw)); }); K.mesh.instanceMatrix.needsUpdate = true; if (!same && K.mesh.instanceColor) K.mesh.instanceColor.needsUpdate = true; }
      seen = list;
    },
    /** Stands there once for the rehearsal, so that its shader exists before the first rope is thrown. */
    warm() { const K = room('rope', PARTS); stick(K, 0, a.set(0, 0, 0), b.set(0, 1, 0), 1); K.mesh.setColorAt(0, hue.set('#fff')); K.mesh.count = 0; },
    clear() { seen = []; for (const k in kinds) if (kinds[k].mesh) kinds[k].mesh.count = 0; },
  };
}
