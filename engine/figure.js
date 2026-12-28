// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// People made of simple parts written in scene.figures. The engine brings the body, the joints and every movement; the game only says what the person looks like.
import * as THREE from 'three/webgpu';
import { attribute, uniform, mix, positionLocal, normalLocal, mx_noise_float, vec3, float } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/** Joints in metres of a person 1.75 m tall who stands with hanging arms and looks towards +z: [parent, x, y, z]. */
const JOINT = { hips: [null, 0, 0.94, 0], torso: ['hips', 0, 1.02, 0], head: ['torso', 0, 1.5, 0], armL: ['torso', 0.21, 1.4, 0], armR: ['torso', -0.21, 1.4, 0], handL: ['armL', 0.25, 1.1, 0], handR: ['armR', -0.25, 1.1, 0], legL: ['hips', 0.1, 0.9, 0], legR: ['hips', -0.1, 0.9, 0], footL: ['legL', 0.1, 0.48, 0], footR: ['legR', -0.1, 0.48, 0] };
export const JOINTS = Object.keys(JOINT), SHAPES = ['box', 'sphere', 'capsule', 'cylinder', 'cone', 'torus'];
const BODY = ({ skin = '#e3b18f', hair = '#2c2320', cloth = 'own', legs = '#2f3542', boots = '#23201f' }) => [
  { on: 'hips', box: [0.32, 0.2, 0.22], at: [0, 0.95, 0], color: legs, round: 0.08 }, { on: 'torso', capsule: [0.165, 0.5], at: [0, 1.22, 0], scale: [1.18, 1, 0.8], color: cloth }, { on: 'torso', capsule: [0.1, 0.44], at: [0, 1.38, 0], rot: [0, 0, 90], color: cloth }, { on: 'torso', cylinder: [0.17, 0.175, 0.055], at: [0, 1.02, 0], scale: [1.12, 1, 0.82], color: boots, rough: 0.5 },
  { on: 'torso', cylinder: [0.05, 0.06, 0.1], at: [0, 1.5, 0], color: skin }, { on: 'head', sphere: 0.125, at: [0, 1.63, 0.005], scale: [0.9, 1.1, 0.98], color: skin }, { on: 'head', sphere: 0.02, at: [0, 1.62, 0.13], color: skin }, { on: 'head', sphere: 0.017, at: [0.045, 1.645, 0.112], color: '#15161a', rough: 0.2, mirror: true },
  ...(hair === 'none' ? [] : [{ on: 'head', sphere: 0.135, at: [0, 1.665, -0.022], scale: [0.95, 0.98, 0.98], color: hair, hair: true }]),
  { on: 'armL', capsule: [0.062, 0.4], at: [0.235, 1.26, 0], rot: [0, 0, 6], color: cloth, mirror: true }, { on: 'handL', capsule: [0.05, 0.34], at: [0.252, 0.98, 0], color: cloth, mirror: true }, { on: 'handL', sphere: 0.055, at: [0.254, 0.8, 0.005], scale: [0.8, 1.15, 0.9], color: skin, mirror: true },
  { on: 'legL', capsule: [0.088, 0.52], at: [0.1, 0.7, 0], color: legs, mirror: true }, { on: 'footL', capsule: [0.066, 0.46], at: [0.1, 0.29, 0], color: legs, mirror: true }, { on: 'footL', cylinder: [0.078, 0.07, 0.2], at: [0.1, 0.18, 0], color: boots, mirror: true }, { on: 'footL', box: [0.115, 0.09, 0.27], at: [0.1, 0.045, 0.045], color: boots, round: 0.04, mirror: true },
];
const other = (on) => on.replace(/[LR]$/, (c) => (c === 'L' ? 'R' : 'L')), D = Math.PI / 180;
function shape(p, fine) { const s = (n) => Math.max(5, Math.round(n * fine));
  if (p.box) return new RoundedBoxGeometry(...p.box, fine < 1 ? 1 : 2, Math.min(p.round ?? 0.02, Math.min(...p.box) * 0.49));
  if (p.sphere) return new THREE.SphereGeometry(p.sphere, s(20), s(14)); if (p.capsule) return new THREE.CapsuleGeometry(p.capsule[0], Math.max(0.001, p.capsule[1] - p.capsule[0] * 2), fine < 1 ? 2 : 6, s(16));
  if (p.cylinder) return new THREE.CylinderGeometry(p.cylinder[0], p.cylinder[1], p.cylinder[2], s(20)); if (p.cone) return new THREE.ConeGeometry(p.cone[0], p.cone[1], s(24)); return new THREE.TorusGeometry(p.torus[0], p.torus[1], s(10), s(28)).rotateX(Math.PI / 2);
}
/** One geometry per joint, relative to the joint. Colour, roughness, metal and glow travel with the corners, so one material draws everybody. */
const built = new Map();
function build(name, spec, fine = 1) {
  const known = `${fine} ${name}`; if (built.has(known)) return built.get(known); const sets = {}, c = new THREE.Color(), o = new THREE.Object3D();
  const add = (p, flip) => { const on = flip ? other(p.on) : p.on, g = shape(p, fine), [x, y, z] = p.at ?? [0, 0, 0], r = p.rot ?? [0, 0, 0], J = JOINT[on], n = g.attributes.position.count, own = p.color === 'own' || p.color === undefined ? 1 : 0; g.deleteAttribute('uv'); o.position.set(flip ? -x : x, y, z); o.rotation.set(r[0] * D, (flip ? -r[1] : r[1]) * D, (flip ? -r[2] : r[2]) * D); o.scale.set(...(p.scale === undefined ? [1, 1, 1] : [p.scale].flat().length === 1 ? Array(3).fill([p.scale].flat()[0]) : p.scale)); o.updateMatrix(); g.applyMatrix4(o.matrix).translate(-J[1], -J[2], -J[3]);
    if (p.hair) { const a = g.attributes.position; for (let i = 0; i < n; i++) if (a.getZ(i) > 0.05 && a.getY(i) < 0.19) a.setZ(i, 0.05); g.computeVertexNormals(); } // leaves the face free
    c.set(own ? '#ffffff' : p.color); const paint = new Float32Array(n * 4), surf = new Float32Array(n * 3); for (let i = 0; i < n; i++) { paint.set([c.r, c.g, c.b, own], i * 4); surf.set([p.rough ?? (p.metal ? 0.35 : 0.78), p.metal ? (p.metal === true ? 0.9 : p.metal) : 0, p.glow ?? 0], i * 3); } g.setAttribute('paint', new THREE.BufferAttribute(paint, 4)); g.setAttribute('surf', new THREE.BufferAttribute(surf, 3)); if (!g.index) g.setIndex([...Array(n).keys()]); g.clearGroups(); (sets[on] ??= []).push(g); };
  for (const p of [...(spec.body === false ? [] : BODY(spec)), ...(spec.parts ?? [])]) { add(p, false); if (p.mirror) add(p, true); }
  const out = Object.fromEntries(Object.entries(sets).map(([k, l]) => [k, mergeGeometries(l)])); built.set(known, out); return out;
}
function material(tint) { const m = new THREE.MeshStandardNodeMaterial(), a = attribute('paint', 'vec4'), s = attribute('surf', 'vec3'), c = mix(a.rgb, a.rgb.mul(tint), a.a).mul(mx_noise_float(positionLocal.mul(38)).mul(0.05).add(1)); m.colorNode = c.mul(normalLocal.y.mul(0.06).add(0.97)); m.roughnessNode = s.x; m.metalnessNode = s.y; m.emissiveNode = c.mul(s.z); return m; }
let crowd = null; /** For many: every one has its own colour in the attribute "tint". */
export const crowdMaterial = () => crowd ??= material(attribute('tint', 'vec3'));

/** Movements that are played once by sim.act: time 0..1 -> angles in degrees that are added. */
const up = (k, a = 0.25, b = 0.7) => (k < a ? k / a : k < b ? 1 : Math.max(0, (1 - k) / (1 - b))), ease = (k) => k * k * (3 - 2 * k);
const ACTS = {
  attack: [0.62, (p, k) => { const w = k < 0.38 ? ease(k / 0.38) : k < 0.55 ? 1 - ease((k - 0.38) / 0.17) * 1.75 : -0.75 * ease(Math.max(0, (1 - k) / 0.45)); p.armR = [-w * 95 - 45 * up(k, 0.2, 0.75), 0, -w * 18]; p.handR = [-60 * up(k, 0.2, 0.5) * (w > 0 ? 1 : 0.2), 0, 0]; p.torso = [w < 0 ? 16 * -w : -6 * w, w * 32, 0]; p.armL = [-25 * up(k), 0, 12]; }],
  shoot: [0.35, (p, k) => { const r = up(k, 0.08, 0.2); p.armR = [-86 - r * 12, 12, 0]; p.armL = [-80 - r * 10, -28, 0]; p.handL = [-22, 0, 0]; p.torso = [-r * 4, 0, 0]; }],
  cast: [0.9, (p, k) => { const r = up(k, 0.35, 0.65); p.armR = [-150 * r, 0, -22 * r]; p.armL = [-150 * r, 0, 22 * r]; p.torso = [-10 * r, 0, 0]; p.head = [-14 * r, 0, 0]; }],
  hit: [0.32, (p, k) => { const r = up(k, 0.2, 0.3); p.torso = [-20 * r, 10 * r, 0]; p.head = [-16 * r, 0, 0]; p.armL = [-30 * r, 0, 25 * r]; p.armR = [-30 * r, 0, -25 * r]; }],
  wave: [1.4, (p, k) => { const r = up(k, 0.15, 0.85); p.armR = [0, 0, -150 * r]; p.handR = [0, 0, Math.sin(k * 25) * 24 * r]; }],
  jump: [0.5, (p, k) => { const r = up(k); p.armL = [-60 * r, 0, 20 * r]; p.armR = [-60 * r, 0, -20 * r]; }],
};
export const actOf = (clip) => (/shoot|fire|aim/i.test(clip) ? 'shoot' : /cast|spell|magic|cheer|win/i.test(clip) ? 'cast' : /hit|hurt|flinch/i.test(clip) ? 'hit' : /wave|hello|greet/i.test(clip) ? 'wave' : /jump/i.test(clip) ? 'jump' : 'attack');

/** A person with the same functions as art.hero(). color null: the crowd colours it by instance. */
export function figure(stage, name, spec, color, fine = 1) {
  const root = new THREE.Group(), body = new THREE.Group(), J = {}, geos = build(name, spec, fine), mat = color === null ? crowdMaterial() : material(uniform(new THREE.Color(color))), ready = spec.stance === 'ready', aim = spec.stance === 'aim'; root.add(body); body.scale.setScalar(1.5 / 1.75);
  for (const k of JOINTS) { const [parent, x, y, z] = JOINT[k], j = J[k] = new THREE.Group(), q = parent ? JOINT[parent] : [0, 0, 0, 0]; j.position.set(x - q[1], y - q[2], z - q[3]); (parent ? J[parent] : body).add(j); if (geos[k]) { const m = new THREE.Mesh(geos[k], mat); m.castShadow = m.receiveShadow = true; m.userData.own = true; j.add(m); } }
  stage.add(root); let ph = 0, yaw = 0, lean = 0, sv = 0, air = 0, clip = null, since = 0; const set = (j, x, y = 0, z = 0) => J[j].rotation.set(x * D, y * D, z * D);
  return {
    root, J, rest: JOINT, hangs: true, kick(v) { sv = v; }, act(c) { clip = actOf(c); since = 0; return true; },
    swap(m) { const now = { ph, yaw, lean, sv, air, clip, since }; ({ ph = 0, yaw = 0, lean = 0, sv = 0, air = 0, clip = null, since = 0 } = m); return now; },
    update(dt, t, { speed, face, grounded, vy, won, hang = 0 /* 0..1: both hands on a rope overhead */ }) {
      const d = ((face - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; yaw += d * Math.min(1, dt * 12); root.rotation.y = yaw; const s = speed / (root.scale.x * 1.5 / 1.75), go = Math.min(1, s / 1.4), run = Math.min(1, Math.max(0, (s - 2.2) / 3)); air += ((grounded ? 0 : 1) - air) * Math.min(1, dt * 14 || 1);
      ph += dt * (s * (3.4 - run * 1.35)); lean += (run * 13 + go * 3 - lean) * Math.min(1, dt * 8); const a = Math.sin(ph), swing = go * (24 + run * 22) * (1 - air), breath = Math.sin(t * 1.9), arms = go * (20 + run * 32) * (1 - air), bend = run * 78 * (1 - air);
      const knee = (v) => (go * 14 + Math.max(0, v) * go * (42 + run * 55)) * (1 - air); body.position.y = -(1 - Math.abs(Math.cos(ph))) * 0.035 * go + Math.abs(a) * 0.035 * run; const pose = {}; if (clip) { since += dt; const [len, f] = ACTS[clip], k = since / len; if (k >= 1) clip = null; else f(pose, k); }
      const busy = (j) => pose[j] !== undefined, plus = (j, x, y = 0, z = 0) => { const p = pose[j] ?? [0, 0, 0]; set(j, x + p[0], y + p[1], z + p[2]); };
      set('hips', 0, a * 7 * go, 0); plus('torso', lean + breath * 0.8, -a * 11 * go, 0); plus('head', -lean * 0.7 + breath * 0.5, a * 4 * go + Math.sin(t * 0.7) * 5 * (1 - go), 0);
      set('legL', -a * swing - run * 8 - air * 30); set('legR', a * swing - run * 8 + air * 14); set('footL', knee(Math.cos(ph)) + air * 50); set('footR', knee(-Math.cos(ph)) + air * 38);
      const hold = aim ? [-84, 12] : ready ? [-32 + a * arms * 0.25, 0] : null, rest = 3 + breath; plus('armR', busy('armR') ? 0 : hold ? hold[0] : -a * arms - air * 40, hold?.[1] ?? 0, -rest - air * 30); plus('handR', busy('handR') ? 0 : aim ? 0 : ready ? -48 : -bend - 8, 0, 0); plus('armL', busy('armL') ? 0 : aim ? -78 : a * arms - air * 40, aim ? -28 : 0, rest + air * 30); plus('handL', busy('handL') ? 0 : aim ? -22 : -bend - 8, 0, 0);
      if (hang) for (const [j, x, z] of [['torso', 0, 0], ['armR', -184, 10], ['handR', -4, 0], ['armL', -176, -12], ['handL', -12, 0]]) { const r = J[j].rotation; r.set(r.x + (x * D - r.x) * hang, r.y * (1 - hang), r.z + (z * D - r.z) * hang); }
      if (won) { set('armL', -165 + Math.sin(t * 9) * 8, 0, 14); set('armR', -165 - Math.sin(t * 9) * 8, 0, -14); }
    },
  };
}

/** What a first person player holds: parts measured from the eye (x right, y up, z minus = forward). Sways while walking, sinks on landing, jerks back on act('shoot'), swings on any other act. */
export function held(stage, camera, parts, color) {
  const all = build(`hold ${JSON.stringify(parts)}`, { body: false, parts: parts.map((p) => ({ ...p, on: 'hips', mirror: false })) }).hips, g = new THREE.Group(), m = new THREE.Mesh(all, material(uniform(new THREE.Color(color)))), K = 0.4; // small and near: does not poke into walls, looks the same
  m.position.set(0, JOINT.hips[2], 0); m.receiveShadow = true; m.frustumCulled = false; g.add(m); g.scale.setScalar(K); camera.add(g); if (!camera.parent) stage.add(camera); let ph = 0, go = 0, kick = 0, swing = 0, sink = 0, turn = [0, 0], old = null; const q = new THREE.Euler();
  return { /** A place given like the parts (the muzzle, a blade's tip), in the world. */ at: (x, y, z) => { camera.updateMatrixWorld(true); return m.localToWorld(new THREE.Vector3(x, y - JOINT.hips[2], z)).toArray(); }, act(c) { if (actOf(c) === 'shoot') kick = 1; else swing = 1; }, land() { sink = 1; }, hide() { g.visible = false; }, update(dt, t, speed, grounded) {
    go += ((grounded ? Math.min(1, speed / 4) : 0) - go) * Math.min(1, dt * 9); ph += dt * Math.min(speed, 8) * 1.7; kick *= Math.exp(-dt * 13); sink *= Math.exp(-dt * 8); swing = Math.max(0, swing - dt * 2.6); q.setFromQuaternion(camera.quaternion, 'YXZ'); if (old && dt) { const dy = ((q.y - old[0] + 9.42478) % 6.28319) - 3.14159, dx = q.x - old[1]; turn = [turn[0] + (Math.max(-0.12, Math.min(0.12, dy * 1.4)) - turn[0]) * Math.min(1, dt * 10), turn[1] + (Math.max(-0.12, Math.min(0.12, dx * 1.4)) - turn[1]) * Math.min(1, dt * 10)]; } old = [q.y, q.x];
    const s = Math.sin(Math.min(1, (1 - swing) * 1.25) * Math.PI) * (swing > 0 ? 1 : 0); g.position.set((Math.cos(ph) * 0.013 * go - s * 0.16) * K, (Math.abs(Math.sin(ph)) * 0.016 * go + Math.sin(t * 1.7) * 0.003 - sink * 0.05 - s * 0.05) * K, (kick * 0.075 - s * 0.12) * K); g.rotation.set(kick * 0.09 - turn[1] - s * 0.75, -turn[0] + s * 0.55, s * 0.35); } };
}
