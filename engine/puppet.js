// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// A person made in any program, with bones but without movements, moves like the built-in people: the bones are found by their names and follow the engine's own figure. Clips from other files ("clips") are fitted to the bones here too.
import * as THREE from 'three/webgpu';
const SKIP = /^(twist|roll|ik|fk|pole|target|helper|end|nub|top|tip|mch|def|org|thumb|index|middle|ring|pinky|little|finger|toe|toes|eye|eyes|jaw|hair|skirt|breast|bust|weapon|prop)$/;
/** "mixamorigLeftUpLeg", "thigh.L", "upperarm_l", "J_Bip_L_UpperLeg", "Bip001 L Thigh" -> [part, side] */
export function partOf(name) {
  const w = name.replace(/^mixamorig\d*:?/i, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([a-z])(\d)/gi, '$1 $2').toLowerCase().split(/[^a-z]+/).filter(Boolean), has = (...l) => l.some((x) => w.includes(x)); if (w.some((x) => SKIP.test(x))) return null;
  const side = has('left', 'l') ? 'L' : has('right', 'r') ? 'R' : '', upper = has('up', 'upper'), lower = has('lower', 'low', 'fore');
  if (!side) return has('hips', 'pelvis', 'hip') ? ['hips', ''] : has('spine', 'chest', 'torso') ? ['torso', ''] : has('neck') ? ['neck', ''] : has('head') ? ['head', ''] : null;
  if (has('thigh', 'upleg', 'upperleg') || upper && has('leg')) return ['leg', side]; if (has('shin', 'calf', 'knee', 'lowerleg') || has('leg')) return ['foot', side]; if (has('foot', 'ankle')) return ['sole', side];
  if (has('forearm', 'lowerarm', 'elbow') || lower && has('arm')) return ['hand', side]; if (has('upperarm') || has('arm') && !has('shoulder')) return ['arm', side]; if (has('hand', 'wrist')) return ['palm', side]; return null;
}
const NEED = ['hips', 'legL', 'legR', 'footL', 'footR', 'armL', 'armR'], ORDER = ['hips', 'torso', 'neck', 'head', 'armL', 'handL', 'palmL', 'armR', 'handR', 'palmR', 'legL', 'footL', 'soleL', 'legR', 'footR', 'soleR'], NEXT = { armL: 'handL', armR: 'handR', handL: 'palmL', handR: 'palmR', legL: 'footL', legR: 'footR', footL: 'soleL', footR: 'soleR' }, UP = { torso: 'hips', neck: 'torso', head: 'neck', handL: 'armL', handR: 'armR', palmL: 'handL', palmR: 'handR', armL: 'torso', armR: 'torso', soleL: 'footL', soleR: 'footR' };
/** Bones by part, the ones nearest to the hips first, all of the back in `back`; null when this is no person. */
export function bonesOf(root) { const found = {}, back = []; let skin = false; root.traverse((o) => { skin ||= o.isBone; }); root.traverse((o) => { if (skin && !o.isBone) return; /* a file with movements only has no skin, its bones are plain nodes */ const p = partOf(o.name); if (!p) return; found[p[0] + p[1]] ??= o; if (p[0] === 'torso' && (!back.length || within(o, back.at(-1)))) back.push(o); });
  if (!found.legL || !found.legR || !found.armL) return null; const chain = back.filter((o) => within(found.armL, o)), above = back.filter((o) => !chain.includes(o)); if (!found.hips) { let o = found.legL.parent; while (o && !within(found.legR, o)) o = o.parent; if (o && o !== root) found.hips = o; } // Rigify: the hips, the neck and the head are called "spine" too
  const own = chain.filter((o) => o !== found.hips); if (above.length && chain.length) { found.head ??= above.at(-1); if (above.length > 1) found.neck ??= above[0]; } if (own.length) found.torso = own[0]; return NEED.every((n) => found[n]) ? { ...found, back: own.length ? own : back.slice(0, 1) } : null; }
const within = (o, up) => { for (o = o.parent; o; o = o.parent) if (o === up) return true; return false; }, Y = new THREE.Vector3(0, 1, 0);

/** Which way a standing person looks, in degrees from +z, in quarter turns: from the left leg, the right leg and the feet. */
export function facing(root, bones) { root.updateMatrixWorld(true); const at = (b) => root.worldToLocal(b.getWorldPosition(new THREE.Vector3())), front = at(bones.legL).sub(at(bones.legR)).cross(Y).setY(0).normalize(), tip = bones.soleL?.children.find((o) => !o.isMesh); if (tip && at(tip).sub(at(bones.soleL)).setY(0).dot(front) < 0) return 0; return Math.round(Math.atan2(front.x, front.z) / (Math.PI / 2)) * 90; }

/** The bones of a person with the turns they have when it stands with hanging arms, looking to +z: so different skeletons can be compared. */
function standing(root, turn) {
  const bones = bonesOf(root); if (!bones) return null; root.updateMatrixWorld(true); const home = new THREE.Quaternion(), q = new THREE.Quaternion(), v = new THREE.Vector3(), w = new THREE.Vector3(), front = new THREE.Quaternion().setFromAxisAngle(Y, turn * Math.PI / 180);
  root.getWorldQuaternion(home).invert(); const list = [], place = (b, t) => root.worldToLocal(b.getWorldPosition(t)).applyQuaternion(front);
  for (const part of ORDER) for (const [i, b] of (part === 'torso' ? bones.back : [bones[part]]).entries()) { if (!b) continue; const rest = front.clone().multiply(home).multiply(b.getWorldQuaternion(q)); let up = b.parent; const between = new THREE.Quaternion(); while (up && up !== root && !list.some((x) => x.b === up)) { between.premultiply(up.quaternion); up = up.parent; }
    const next = bones[NEXT[part]]; if (next) { place(next, v).sub(place(b, w)).normalize(); const arm = part[0] === 'a' || part.startsWith('hand'); rest.premultiply(new THREE.Quaternion().setFromUnitVectors(v, new THREE.Vector3(arm ? (part.endsWith('L') ? 0.1 : -0.1) : 0, -1, 0).normalize())); } // arms stretched out to the sides hang down now
    else if (/^palm/.test(part)) { const x = list.find((x) => x.part === part.replace('palm', 'hand')); if (x) rest.copy(x.rest).multiply(x.b.getWorldQuaternion(q).invert()).multiply(b.getWorldQuaternion(q.clone())); }
    list.push({ part, b, rest, between, up: list.find((x) => x.b === up) ?? null, now: new THREE.Quaternion(), share: part === 'torso' ? (i + 1) / bones.back.length : 1 }); }
  return { bones, list, front, back: front.clone().invert(), home, place, height: place(bones.hips, v).y };
}

/** root: the model as it stands (its front looks to +z after `turn` degrees). Returns follow(rig), which takes over the pose of a figure (figure.js), or null. */
export function puppet(root, turn = 0) {
  const P = standing(root, turn); if (!P) return null; const q = new THREE.Quaternion(), D = new THREE.Quaternion(), R = new THREE.Quaternion(), own = new Set(P.list.filter((x) => !/^(sole|palm)/.test(x.part) && (x.part !== 'torso' || x.b === P.bones.torso)));
  return { bones: P.bones, height: P.height, /** part: 0 leaves the bones as they are, 1 takes the figure's pose. */ follow(rig, part = 1) {
    rig.root.updateMatrixWorld(true); rig.root.getWorldQuaternion(R).invert();
    for (const x of P.list) { if (!own.has(x)) { x.now.copy(x.up.now).multiply(x.between).multiply(x.b.quaternion); continue; } rig.J[x.part === 'neck' ? 'torso' : x.part].getWorldQuaternion(D).premultiply(R); x.now.copy(P.back).multiply(D).multiply(x.rest); above(x, q); if (part >= 1) x.b.quaternion.copy(q); else x.b.quaternion.slerp(q, part); }
  } };
}
const above = (x, q) => (x.up ? q.copy(x.up.now).multiply(x.between) : q.copy(x.between)).invert().multiply(x.now);

const plain = (n) => n.replace(/^mixamorig\d*:?/i, '').replace(/[\s.:_-]/g, '').toLowerCase(), split = (t) => { const i = t.name.lastIndexOf('.'); return [t.name.slice(0, i), t.name.slice(i + 1)]; };
const GAIT = /walk|run|jog|sprint|走|跑/i;
/** A walk that really moves forward stays on the spot: the simulation moves the character. track: places of the hips, up: the axis that points up there. */
function still(track, up, far) { const v = track.values, n = v.length / 3, d = new THREE.Vector3(v[3 * n - 3] - v[0], v[3 * n - 2] - v[1], v[3 * n - 1] - v[2]); d.addScaledVector(up, -d.dot(up)); if (n < 2 || d.length() < far) return; const T = track.times, t0 = T[0], t1 = T.at(-1); for (let i = 0; i < n; i++) { const s = (T[i] - t0) / (t1 - t0); v[3 * i] -= d.x * s; v[3 * i + 1] -= d.y * s; v[3 * i + 2] -= d.z * s; } }

/** The clips of another file for this model. Same skeleton: taken over bone by bone, fingers too; another person: turned part by part. [] when nothing fits. name: of the file, for a file with one clip. */
export function borrow(root, turn, from, name) {
  const mine = new Map(), theirs = new Map(); root.traverse((o) => { if (!mine.has(plain(o.name))) mine.set(plain(o.name), o); }); from.scene.traverse((o) => theirs.set(o.name, o)); const me = standing(root, turn), title = (c) => (from.clips.length === 1 ? name : c.name), size = me ? me.height * 1.85 : 1, bones = bonesOf(from.scene);
  const alike = (c) => { let all = 0, same = 0; for (const t of c.tracks) { const [n, what] = split(t); if (what !== 'quaternion') continue; all++; const a = theirs.get(n), b = mine.get(plain(n)); if (a && b && a.quaternion.angleTo(b.quaternion) < 0.06 && (a.position.lengthSq() * b.position.lengthSq() === 0 || a.position.angleTo(b.position) < 0.2)) same++; } return all > 0 && same >= all * (me && bones ? 0.95 : 0.6); };
  const up = me && new THREE.Vector3(0, 1, 0).applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(me.bones.hips.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
  let other = null; return from.clips.flatMap((c) => {
    const far = size * (GAIT.test(title(c)) ? 0.15 : 1);
    if (alike(c)) { const tracks = []; for (const t of c.tracks) { const [n, what] = split(t), a = theirs.get(n), b = mine.get(plain(n)); if (!a || !b || what === 'scale') continue; const x = t.clone(); x.name = `${b.name}.${what}`; if (what === 'position') { if (me && b !== me.bones.hips) continue; const k = b.position.length() / (a.position.length() || 1); for (let i = 0; i < x.values.length; i++) x.values[i] *= k || 1; if (me) still(x, up, far / (me.bones.hips.parent.getWorldScale(new THREE.Vector3()).y / root.getWorldScale(new THREE.Vector3()).y)); } tracks.push(x); } return [new THREE.AnimationClip(title(c), c.duration, tracks)]; }
    if (!me || !bones) return []; other ??= standing(from.scene, -facing(from.scene, bones));
    // Another skeleton: 30 pictures a second, each part of the body turned as the other one turns it.
    const n = Math.max(2, Math.ceil(c.duration * 30) + 1), old = [...theirs.values()].map((o) => [o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]), mixer = new THREE.AnimationMixer(from.scene), act = mixer.clipAction(c); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.play(); const times = new Float32Array(n), turns = new Map(me.list.map((x) => [x, new Float32Array(n * 4)])), hips = new Float32Array(n * 3), q = new THREE.Quaternion(), v = new THREE.Vector3(), ratio = me.height / other.height, D = {}, H = me.bones.hips, start = other.place(other.bones.hips, new THREE.Vector3()), last = new Map();
    const src = {}; for (const x of other.list) src[x.part] = x; // of the back the highest one
    const seat = me.place(H, new THREE.Vector3()), into = H.parent.matrixWorld.clone().invert().multiply(root.matrixWorld); for (const p of ORDER) D[p] = new THREE.Quaternion();
    for (let i = 0; i < n; i++) { times[i] = Math.min(c.duration, i / 30); mixer.setTime(times[i]); from.scene.updateMatrixWorld(true); for (const p of ORDER) { const x = src[p]; if (x) D[p].copy(other.front).multiply(other.home).multiply(x.b.getWorldQuaternion(q)).multiply(q.copy(x.rest).invert()); else D[p].copy(D[UP[p]] ?? D.hips); }
      for (const x of me.list) { x.now.copy(D[x.part]); if (x.share < 1) x.now.copy(D.hips).slerp(D.torso, x.share); x.now.premultiply(me.back).multiply(x.rest); above(x, q); const l = last.get(x); if (l && l.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w); last.set(x, q.clone()); q.toArray(turns.get(x), i * 4); }
      other.place(other.bones.hips, v).sub(start).multiplyScalar(ratio).add(seat).applyQuaternion(me.back).applyMatrix4(into).toArray(hips, i * 3); }
    mixer.stopAllAction(); mixer.uncacheRoot(from.scene); for (const [o, p, r, s] of old) { o.position.copy(p); o.quaternion.copy(r); o.scale.copy(s); } from.scene.updateMatrixWorld(true);
    const go = new THREE.VectorKeyframeTrack(`${H.name}.position`, times, hips); still(go, up, far / (me.bones.hips.parent.getWorldScale(v).y / root.getWorldScale(new THREE.Vector3()).y)); return [new THREE.AnimationClip(title(c), c.duration, [go, ...me.list.map((x) => new THREE.QuaternionKeyframeTrack(`${x.b.name}.quaternion`, times, turns.get(x)))])];
  });
}
/** How fast a walking clip really walks, in units of the model per second, from the foot that is on the ground: so feet do not slide. 0: cannot tell. */
export function pace(root, clip) {
  const bones = bonesOf(root); if (!bones?.soleL || !bones.soleR) return 0; const old = []; root.traverse((o) => old.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()])); const mixer = new THREE.AnimationMixer(root); mixer.clipAction(clip).play(); const n = 32, dt = clip.duration / n, was = { soleL: null, soleR: null }, speeds = [];
  for (let i = 0; i <= n; i++) { mixer.setTime(Math.min(i * dt, clip.duration * 0.9999)); root.updateMatrixWorld(true); const at = ['soleL', 'soleR'].map((k) => [k, root.worldToLocal(bones[k].getWorldPosition(new THREE.Vector3()))]), low = at[0][1].y < at[1][1].y ? 0 : 1, [k, p] = at[low]; if (was[k]) speeds.push(Math.hypot(p.x - was[k].x, p.z - was[k].z) / dt); for (const [k, p] of at) was[k] = p; }
  mixer.stopAllAction(); mixer.uncacheRoot(root); for (const [o, p, r, s] of old) { o.position.copy(p); o.quaternion.copy(r); o.scale.copy(s); } root.updateMatrixWorld(true); return speeds.reduce((a, b) => a + b, 0) / (speeds.length || 1);
}
/** The model's own clips: a walk that moves forward stays on the spot. Changes them, once. */
export function onTheSpot(root, clips) { const bones = bonesOf(root); if (!bones) return; root.updateMatrixWorld(true); const P = bones.hips.parent, up = Y.clone().applyQuaternion(root.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(P.getWorldQuaternion(new THREE.Quaternion()).invert()), k = P.getWorldScale(new THREE.Vector3()).y / root.getWorldScale(new THREE.Vector3()).y, size = root.worldToLocal(bones.hips.getWorldPosition(new THREE.Vector3())).y * 1.85; for (const c of clips) for (const t of c.tracks) if (t.name === `${bones.hips.name}.position`) still(t, up, size * (GAIT.test(c.name) ? 0.15 : 1) / k); }
