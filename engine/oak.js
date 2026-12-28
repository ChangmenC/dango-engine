// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Broad-leaved trees made of leaf cards: branches, some hundred bunches of leaves with holes, light shining through. One shape, drawn as many times as needed.
import * as THREE from 'three/webgpu';
import { Fn, uv, vec2, vec3, float, mix, smoothstep, instance, attribute, positionLocal, positionWorld, normalLocal, sin, time, color, hash, instanceIndex, floor, fract, length, log2, fwidth, transformNormalToView, normalize, texture, varying } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rnd } from './art.js';
import { grain, relief } from './surfaces.js';
import { pile } from './crowd.js';

const kept = {}; // materials are built once, also when the scene is built again
/** A bunch of leaves with gaps, drawn once. */
function bunch() {
  const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const g = c.getContext('2d'); let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 92, x = N / 2 + Math.cos(a) * d, y = N / 2 + Math.sin(a) * d, l = 17 + r() * 13, v = 150 + r() * 105 | 0; g.save(); g.translate(x, y); g.rotate(a + (r() - 0.5) * 1.9); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(0, -l * 0.62, l, 0); g.quadraticCurveTo(0, l * 0.62, -l, 0); g.fill(); g.strokeStyle = `rgba(60,60,60,.5)`; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-l, 0); g.lineTo(l, 0); g.stroke(); g.restore(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; t.anisotropy = 4; return t;
}
/** list: [x, y, z, scale, colour]. About 4 m high at scale 1. */
export function oaks(stage, list, renderer, wide = false /* for a world without an end: one shape to be drawn anywhere */) {
  const wood = [], leaves = [], up = new THREE.Vector3(0, 1, 0), limb = (from, to, a, b) => { const d = to.clone().sub(from), g = new THREE.CylinderGeometry(b, a, d.length(), 9, 3); g.translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(from.x, from.y, from.z); wood.push(g); };
  const fork = new THREE.Vector3(0.08, 1.35, 0.03); limb(new THREE.Vector3(0, -0.1, 0), fork, 0.2, 0.13);
  const crowns = []; for (let i = 0; i < 7; i++) { const a = i * 2.4 + rnd(-0.3, 0.3), out = i === 6 ? 0.1 : rnd(0.75, 1.2), end = new THREE.Vector3(Math.cos(a) * out, rnd(2.15, 2.75) + (i === 6 ? 0.65 : 0), Math.sin(a) * out), mid = fork.clone().lerp(end, 0.5).add(new THREE.Vector3(0, -0.12, 0)); limb(fork, mid, 0.1, 0.065); limb(mid, end, 0.065, 0.025); crowns.push([end, rnd(0.62, 0.85)]); }
  const middle = new THREE.Vector3(0, 2.3, 0), v = new THREE.Vector3(), out = new THREE.Vector3(), look = new THREE.Object3D();
  for (const [c, r] of crowns) for (let i = 0; i < 46; i++) {
    out.set(rnd(-1, 1), rnd(-0.75, 1), rnd(-1, 1)).normalize(); v.copy(out).multiplyScalar(r * rnd(0.55, 1.05)); v.y *= 0.78; v.add(c); const size = rnd(0.42, 0.7), g = new THREE.PlaneGeometry(size, size); look.position.copy(v); look.lookAt(v.x + out.x + rnd(-0.7, 0.7), v.y + out.y + rnd(-0.5, 0.9), v.z + out.z + rnd(-0.7, 0.7)); look.rotateZ(rnd(0, 6.28)); look.updateMatrix(); g.applyMatrix4(look.matrix);
    const n = v.clone().sub(middle).normalize().lerp(out, 0.45).normalize(), nn = g.attributes.normal, tone = new Float32Array(4).fill(Math.min(1, 0.42 + 0.5 * Math.min(1, v.distanceTo(middle) / 1.5) + 0.16 * out.y) * rnd(0.82, 1.12)); for (let k = 0; k < 4; k++) nn.setXYZ(k, n.x, n.y, n.z); g.setAttribute('tone', new THREE.BufferAttribute(tone, 1)); leaves.push(g);
  }
  const m = kept.leaf ?? new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide, roughness: 0.8, alphaTest: 0.45 }), map = texture(kept.bunch ??= bunch(), uv()), tone = attribute('tone', 'float');
  /* far away: every third bunch, drawn larger */ const few = leaves.filter((_, i) => i % 3 === 0).map((g) => { const f = g.clone(), p = f.attributes.position, c = new THREE.Vector3(); for (let k = 0; k < 4; k++) c.add(v.fromBufferAttribute(p, k)); c.multiplyScalar(0.25); for (let k = 0; k < 4; k++) { v.fromBufferAttribute(p, k).sub(c).multiplyScalar(1.6).add(c); p.setXYZ(k, v.x, v.y, v.z); } return f; });
  const mesh = new THREE.InstancedMesh(mergeGeometries(leaves), m, list.length), stem = mergeGeometries(wood), _ = grain(stem) /* bark runs up the trunk and out along every branch */, bark = kept.bark ??= relief(renderer, new THREE.MeshStandardMaterial(), 'wood', '#6b5140', true), trunk = wide ? new THREE.InstancedMesh(stem, bark, list.length) : pile(list.map(() => stem), bark).mesh, o = new THREE.Object3D(), c = new THREE.Color();
  list.forEach(([x, y, z, s, tint], i) => { o.position.set(x, y, z); o.rotation.y = i * 2.4; o.scale.set(s * rnd(0.92, 1.08), s * rnd(0.92, 1.1), s * rnd(0.92, 1.08)); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); trunk.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(tint ?? '#5f9440')); });
  if (!kept.leaf) { const warm = mix(vec3(0.86, 0.95, 0.9), vec3(1.16, 1.04, 0.8), hash(floor(positionLocal.x.mul(9)).add(floor(positionLocal.z.mul(9)).mul(37)).add(900)));
  const green = map.r.div(map.a.max(0.2)).min(1); /* small versions of the picture have the black of the holes mixed in */ m.colorNode = vec3(green.mul(0.9).add(0.25)).mul(tone).mul(warm); m.opacityNode = map.a.mul(log2(fwidth(uv()).length().mul(256).max(1)).mul(0.2).add(1)); /* from afar the holes between the leaves would eat the tree */ m.emissiveNode = null;
  m.normalNode = transformNormalToView(normalLocal).normalize(); // both sides are lit like the outside of the crown
  const sway = sin(time.mul(1.3).add(positionLocal.x.mul(2.1)).add(positionLocal.z.mul(1.7))).mul(0.018).add(sin(time.mul(3.1).add(positionLocal.y.mul(5))).mul(0.007)); m.positionNode = positionLocal.add(vec3(sway, 0, sway.mul(0.6)).mul(smoothstep(1.4, 3, positionLocal.y))); kept.leaf = m; }
  for (const x of [mesh, trunk]) { x.castShadow = x.receiveShadow = true; x.computeBoundingSphere(); x.userData.loose = true; stage.add(x); } if (wide || list.length > 60) mesh.userData.far = mergeGeometries(few); return mesh;
}
