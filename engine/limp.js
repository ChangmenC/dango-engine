// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// People who fall go limp: fifteen points held together by rods, drawn on the same body. Only the picture; the simulation knows nothing of it.
import * as THREE from 'three/webgpu';
/** [joint that carries it, x, y, z, radius] of a person 1.75 m tall, looking to +z. */
const P = [['hips', 0, 0.94, 0, 0.13], ['torso', 0, 1.46, 0, 0.11], ['head', 0, 1.68, 0, 0.13], ['hips', 0.1, 0.9, 0, 0.11], ['hips', -0.1, 0.9, 0, 0.11], ['torso', 0.21, 1.4, 0, 0.1], ['torso', -0.21, 1.4, 0, 0.1], ['handL', 0.25, 1.1, 0, 0.06], ['handR', -0.25, 1.1, 0, 0.06], ['handL', 0.254, 0.8, 0, 0.06], ['handR', -0.254, 0.8, 0, 0.06], ['footL', 0.1, 0.48, 0, 0.08], ['footR', -0.1, 0.48, 0, 0.08], ['footL', 0.1, 0.07, 0.02, 0.07], ['footR', -0.1, 0.07, 0.02, 0.07]], N = P.length;
const gap = (a, b) => Math.hypot(P[a][1] - P[b][1], P[a][2] - P[b][2], P[a][3] - P[b][3]), RODS = [], LEAST = [[5, 9, 0.26], [6, 10, 0.26], [3, 13, 0.4], [4, 14, 0.4], [2, 5, 0.27], [2, 6, 0.27], [2, 0, 0.62], [7, 0, 0.2], [8, 0, 0.2], [11, 12, 0.14], [13, 14, 0.12], [9, 1, 0.2], [10, 1, 0.2]];
for (const l of [[0, 1, 3, 4, 5, 6]]) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) RODS.push([l[i], l[j], gap(l[i], l[j])]); for (const [a, b] of [[1, 2], [5, 7], [6, 8], [7, 9], [8, 10], [3, 11], [4, 12], [11, 13], [12, 14]]) RODS.push([a, b, gap(a, b)]);
const PUSHED = [0.8, 1, 1.1, 0.7, 0.7, 1, 1, 0.9, 0.9, 0.8, 0.8, 0.45, 0.45, 0.2, 0.2], v = new THREE.Vector3(), w = new THREE.Vector3(), x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3(), M = new THREE.Matrix4(), DT = 1 / 60;

/** From the pose the body has now. rest: the joints of the standing person; vel, push: metres per second. */
export function limp({ J, rest, size, vel, push, face, seed }) {
  const p = new Float32Array(N * 3), o = new Float32Array(N * 3), k = size * 1.5 / 1.75, side = Math.sin(seed * 12.9898) * 0.7;
  P.forEach(([j, a, b, c], i) => { v.set(a - rest[j][1], b - rest[j][2], c - rest[j][3]).applyMatrix4(J[j].matrixWorld); const f = PUSHED[i], sway = (i > 10 && i < 13 ? 1.6 : i < 11 ? -0.9 : 0), V = [vel[0] * 0.8 + push[0] * f + face[0] * sway + face[1] * side * f, vel[1] + push[1] * f, vel[2] * 0.8 + push[2] * f + face[1] * sway - face[0] * side * f]; v.toArray(p, i * 3); for (let n = 0; n < 3; n++) o[i * 3 + n] = p[i * 3 + n] - V[n] * DT; });
  return { p, o, k, left: 0, quiet: 0 };
}
/** One sixtieth of a second. ray(from, dir, max) -> distance or null. */
function step(s, g, ray) {
  const { p, o, k } = s; let most = 0;
  for (let i = 0; i < N; i++) { const a = i * 3, r = P[i][4] * k; let dx = (p[a] - o[a]) * 0.985, dy = (p[a + 1] - o[a + 1]) * 0.992 - g * DT * DT, dz = (p[a + 2] - o[a + 2]) * 0.985; const l = Math.hypot(dx, dz); o[a] = p[a]; o[a + 1] = p[a + 1]; o[a + 2] = p[a + 2];
    if (l > 0.002) { const h = ray([p[a], p[a + 1], p[a + 2]], [dx / l, 0, dz / l], l + r); if (h === 0) { const to = (i ? 0 : 1) * 3; for (let c = 0; c < 3; c++) { p[a + c] += (p[to + c] - p[a + c]) * 0.25; o[a + c] = p[a + c]; } continue; } /* pushed into something by the rods: back to the trunk */ if (h !== null) { const m = Math.max(0, h - r) / l; dx *= m; dz *= m; } } p[a] += dx; p[a + 2] += dz;
    const down = ray([p[a], p[a + 1] + r, p[a + 2]], [0, -1, 0], Math.max(0, -dy) + r * 2); if (down === 0) { const to = (i ? 0 : 1) * 3; for (let c = 0; c < 3; c += 2) { p[a + c] += (p[to + c] - p[a + c]) * 0.25; o[a + c] = p[a + c]; } p[a + 1] += dy; } else if (down !== null && dy <= 0.001) { p[a + 1] = p[a + 1] + r - down + r; o[a + 1] = p[a + 1] + Math.min(0, dy) * 0.12; o[a] += (p[a] - o[a]) * 0.3; o[a + 2] += (p[a + 2] - o[a + 2]) * 0.3; } else p[a + 1] += dy; most = Math.max(most, Math.abs(p[a] - o[a]), Math.abs(p[a + 1] - o[a + 1]), Math.abs(p[a + 2] - o[a + 2])); }
  const pull = (i, j, want, least) => { const a = i * 3, b = j * 3, dx = p[b] - p[a], dy = p[b + 1] - p[a + 1], dz = p[b + 2] - p[a + 2], l = Math.hypot(dx, dy, dz) || 1e-5; if (least && l >= want) return; const m = (l - want) / l / 2; p[a] += dx * m; p[a + 1] += dy * m; p[a + 2] += dz * m; p[b] -= dx * m; p[b + 1] -= dy * m; p[b + 2] -= dz * m; };
  frame(s, 5, 6); const f = z.clone(); // knees bend forwards, elbows backwards
  for (let n = 0; n < 7; n++) { for (const [i, j, l] of RODS) pull(i, j, l * k); for (const [i, j, l] of LEAST) pull(i, j, l * k, true); for (const [mid, up, low, sign] of [[11, 3, 13, 1], [12, 4, 14, 1], [7, 5, 9, -1], [8, 6, 10, -1]]) { let d = 0; for (let c = 0; c < 3; c++) d += (p[mid * 3 + c] - (p[up * 3 + c] + p[low * 3 + c]) / 2) * f.getComponent(c); d *= sign; if (d < 0.01) for (let c = 0; c < 3; c++) p[mid * 3 + c] += f.getComponent(c) * (0.01 - d) * sign * 0.5; } }
  s.quiet = most < 0.0015 ? s.quiet + 1 : 0;
}
const at = (s, i, t) => t.fromArray(s.p, i * 3);
/** Axes of the trunk: x to the left, y up, z forwards. */
function frame(s, l, r) { at(s, l, x).sub(at(s, r, w)); at(s, 1, y).sub(at(s, 0, w)).normalize(); z.crossVectors(x, y).normalize(); x.crossVectors(y, z); return M.makeBasis(x, y, z); }
/** Puts the limp body on the joints of the rig. sink: metres into the ground at the end. */
export function wear(s, { J, root, rest }, sink) {
  const Q = {}, place = (j, parent, q) => { Q[j] = q; J[j].quaternion.copy(Q[parent] ?? new THREE.Quaternion()).invert().multiply(q); }, trunk = (l, r) => new THREE.Quaternion().setFromRotationMatrix(frame(s, l, r));
  root.rotation.set(0, 0, 0); at(s, 0, v); root.position.set(v.x, v.y - rest.hips[2] * s.k - sink, v.z); J.hips.parent.position.y = 0; place('hips', null, trunk(3, 4)); place('torso', 'hips', trunk(5, 6));
  const limb = (j, parent, a, b) => { const q = Q[parent].clone(); v.set(P[b][1] - P[a][1], P[b][2] - P[a][2], P[b][3] - P[a][3]).normalize().applyQuaternion(q); at(s, b, w).sub(at(s, a, y)).normalize(); place(j, parent, new THREE.Quaternion().setFromUnitVectors(v, w).multiply(q)); };
  limb('head', 'torso', 1, 2); limb('armL', 'torso', 5, 7); limb('armR', 'torso', 6, 8); limb('handL', 'armL', 7, 9); limb('handR', 'armR', 8, 10); limb('legL', 'hips', 3, 11); limb('legR', 'hips', 4, 12); limb('footL', 'legL', 11, 13); limb('footR', 'legR', 12, 14);
}
export function sag(s, dt, g, ray) { s.left += dt; for (let n = 0; s.left >= DT - 1e-6 && n < 4; n++) { s.left -= DT; if (s.quiet < 20) step(s, g, ray); } if (s.left > DT) s.left = 0; }
