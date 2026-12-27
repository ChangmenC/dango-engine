// Draws everybody who walks: the built-in figure (any number for the price of one) and animated .glb characters. Loaded only when a game has them.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { seeThrough } from './look.js';
import * as art from './art.js';

const WORDS = { idle: /idle|stand|breath|rest|待机|站/i, walk: /walk|走/i, run: /run|jog|sprint|跑/i, jump: /jump|fall|air|跳/i };
const cache = new Map();
const load = (file, bytes) => { if (!cache.has(file)) cache.set(file, new GLTFLoader().parseAsync(bytes.slice().buffer, './').then(({ scene, animations }) => { scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; for (const m of [o.material].flat()) seeThrough(m, true); } }); scene.updateMatrixWorld(true); return { scene, clips: animations, box: new THREE.Box3().setFromObject(scene, true) }; })); return cache.get(file); };

/** One animated character with the same functions as art.hero(). It is scaled to `height`, stands on its feet and picks its clips by name. */
export async function character(stage, { file, bytes, height, turn = 0 }) {
  const { scene, clips, box } = await load(file, bytes), root = new THREE.Group(), body = clone(scene), k = 1.5 / Math.max(0.01, box.max.y - box.min.y), mid = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.add(body); holder.scale.setScalar(k); holder.rotation.y = turn * Math.PI / 180; body.position.x -= mid.x; body.position.y -= box.min.y; body.position.z -= mid.z; root.add(holder); stage.add(root); root.scale.setScalar(height / 1.5);
  const mixer = new THREE.AnimationMixer(body), play = {}, all = clips.map((c) => [c.name, mixer.clipAction(c)]);
  for (const [k, word] of Object.entries(WORDS)) play[k] = all.find(([n]) => word.test(n))?.[1]; play.walk ??= play.run; play.run ??= play.walk; if (all.length && !play.idle && !play.walk) play.idle = all[0][1];
  for (const a of new Set(Object.values(play))) if (a) { a.play(); a.setEffectiveWeight(0); } let once = null, yaw = null, phase = 0;
  return {
    root, kick() {},
    act(clip) { const a = all.find(([n]) => n.toLowerCase() === clip.toLowerCase())?.[1] ?? all.find(([n]) => n.toLowerCase().includes(clip.toLowerCase()))?.[1]; if (!a) return false; once?.stop(); once = a.reset().setLoop(THREE.LoopOnce); once.clampWhenFinished = true; once.play(); return true; },
    update(dt, t, { speed, face, grounded }) {
      yaw ??= face; const d = ((face - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; yaw += d * Math.min(1, dt * 14); root.rotation.y = yaw;
      if (once && once.time >= once.getClip().duration) { const a = once; once = null; if (!Object.values(play).includes(a)) a.fadeOut(0.15); }
      const s = speed / (height / 1.5), now = once ?? (!grounded && play.jump ? play.jump : s < 0.25 ? play.idle : s < 3.2 ? play.walk : play.run), f = 1 - Math.exp(-dt * 14);
      for (const [, a] of all) if (a.isRunning() || a === once) { const w = a.getEffectiveWeight(); a.setEffectiveWeight(w + ((a === now ? 1 : 0) - w) * (dt ? f : 1)); if (a === now && a !== once) a.timeScale = a === play.idle || a === play.jump ? 1 : Math.max(0.5, s / (a === play.run && play.run !== play.walk ? 5 : 1.6)); }
      mixer.update(dt); if (!play.walk && grounded) { phase += dt * speed * 3; holder.position.y = Math.abs(Math.sin(phase)) * 0.06 * Math.min(1, s / 3); holder.rotation.z = Math.sin(phase) * 0.05 * Math.min(1, s / 3); } // no clip for walking: a little hop instead of sliding
    },
  };
}

/** All walkers. pose(t, k): where a thing is between two steps. figures: the ones made of parts, from scene.figures. */
export async function createActors({ stage, files, pose, at, puffs, figures: looks = {} }) {
  const FIG = await import('./figure.js'), kinds = new Map(), color = new THREE.Color(), none = new THREE.Matrix4().makeScale(0, 0, 0); let drawn = null, run = null, figures = new Map(), waiting = 0;
  /** Everybody with the same look: one rig poses them in turn, one instanced mesh per part draws them. */
  const kind = (name) => { if (!kinds.has(name)) kinds.set(name, { name, rig: null, parts: [], crew: [], meshes: [], fine: 0, blank: null }); return kinds.get(name); };
  const model = (K, f) => { if (K.fine === f || (K.name && K.fine)) return; K.fine = f; K.rig = K.name ? FIG.figure(new THREE.Group(), K.name, looks[K.name], null) : art.hero(new THREE.Group(), '#ffffff', f); K.rig.root.rotation.order = 'YXZ'; K.parts = []; K.rig.root.traverse((o) => { if (o.isMesh) K.parts.push(o); }); K.blank = K.rig.swap({ ph: 0, sq: 0, sv: 0, yaw: 0, lean: 0 }); };
  const rebuild = (list) => {
    drawn = list.map((t) => t.id).join(); const old = new Map([...kinds.values()].flatMap((K) => K.crew.map((c) => [c.t.id, c.motion]))); for (const K of kinds.values()) { K.crew = []; for (const m of K.meshes) { stage.remove(m); if (m.userData.copy) m.geometry.dispose(); m.dispose(); } K.meshes = []; }
    for (const t of list) if (!t.file) { const K = kind(t.figure ?? ''); K.crew.push({ t, i: K.crew.length }); }
    for (const K of kinds.values()) { if (!K.crew.length) continue; model(K, K.crew.length > 24 ? 0.5 : 1); for (const c of K.crew) c.motion = old.get(c.t.id) ?? { ...K.blank, yaw: Math.atan2(c.t.walk.face[0], c.t.walk.face[1]), ph: c.i * 1.7 };
      K.meshes = K.parts.map((p) => { let geo = p.geometry; if (p.userData.own) { geo = new THREE.BufferGeometry(); geo.index = p.geometry.index; for (const [k, v] of Object.entries(p.geometry.attributes)) geo.setAttribute(k, v); const tint = new Float32Array(K.crew.length * 3); K.crew.forEach((c, i) => color.set(c.t.color).toArray(tint, i * 3)); geo.setAttribute('tint', new THREE.InstancedBufferAttribute(tint, 3)); }
        const m = new THREE.InstancedMesh(geo, p.material, K.crew.length); m.castShadow = p.castShadow; m.receiveShadow = p.receiveShadow; m.frustumCulled = false; if (p.userData.suit) K.crew.forEach((c, i) => m.setColorAt(i, color.set(c.t.color))); stage.add(m); return m; }); }
    for (const [id, f] of figures) if (!list.some((t) => t.id === id)) { stage.remove(f.root); figures.delete(id); }
    for (const t of list) if (t.file && !figures.has(t.id)) { const slot = { root: new THREE.Group(), update() {}, kick() {}, act() {} }; figures.set(t.id, slot); if (!files[t.file]) throw new Error(`walker "${t.id}": list "${t.file}" in scene.assets so that it is loaded.`); waiting++; character(stage, { file: t.file, bytes: files[t.file], height: t.capsule[1], turn: t.turn }).then((f) => { waiting--; if (figures.get(t.id) === slot) figures.set(t.id, f); else stage.remove(f.root); }); }
  };
  /** sim.remove(id): the figure falls on its back and is gone after 0.9 s. Returns the angle; null: not to be drawn. */
  const fall = (o, t, clock) => { if (t.alive) { o.since = null; return 0; } if (o.since === null || o.since === undefined) { o.since = clock; o.puffed = false; } const s = clock - o.since; if (s > 0.9) { if (!o.puffed) { o.puffed = true; pose(t, 1); if (t.figure) puffs.dust(...at(t), 1.5); else puffs.burst(...at(t), 14, [t.color ?? '#ffffff', '#ffffff']); } return null; } const k = Math.min(1, s / 0.4); return Math.PI / 2 * k * k; };
  return {
    get ready() { return !waiting; },
    /** Everybody who may turn up later is drawn once, unseen, while the game loads: no hitch when the first one arrives. */
    warm() { const temp = []; for (const name of ['', ...Object.keys(looks)]) { const K = kind(name); model(K, 1); for (const p of K.parts) { let geo = p.geometry; if (p.userData.own) { geo = new THREE.BufferGeometry(); geo.index = p.geometry.index; for (const [k, v] of Object.entries(p.geometry.attributes)) geo.setAttribute(k, v); geo.setAttribute('tint', new THREE.InstancedBufferAttribute(new Float32Array(3), 3)); } const m = new THREE.InstancedMesh(geo, p.material, 1); m.setMatrixAt(0, none); if (p.userData.suit) m.setColorAt(0, color.set('#ffffff')); m.castShadow = p.castShadow; m.receiveShadow = p.receiveShadow; m.frustumCulled = false; stage.add(m); temp.push(m); } } return () => { for (const m of temp) { stage.remove(m); m.dispose(); } }; },
    /** Where the built-in figures are drawn, for tests. */
    get drawnAt() { const m = new THREE.Matrix4(); return [...kinds.values()].flatMap((K) => K.crew.map((c, i) => { K.meshes[0].getMatrixAt(i, m); return [m.elements[12], m.elements[14]]; })); },
    tick(sim, dt, clock, k, events) {
      const list = [...sim.things.values()].filter((t) => t.kind === 'walker'); if (run !== sim || drawn !== list.map((t) => t.id).join()) { run = sim; rebuild(list); } // a restart makes a new simulation with new things
      for (const e of events) if (e.type === 'act') { figures.get(e.id)?.act(e.clip); if (looks[sim.things.get(e.id)?.figure]) for (const K of kinds.values()) for (const c of K.crew) if (c.t.id === e.id) { c.motion.clip = FIG.actOf(e.clip); c.motion.since = 0; } }
      const state = (t) => { const w = t.walk; pose(t, k); return { speed: Math.hypot(w.vel[0], w.vel[2]), face: Math.atan2(w.face[0], w.face[1]), grounded: w.grounded, vy: w.vel[1], won: false }; };
      for (const { rig, parts, crew, meshes, blank } of kinds.values()) { crew.forEach((c, i) => { const f = fall(c, c.t, clock); if (f === null) { for (const m of meshes) m.setMatrixAt(i, none); return; } const s = state(c.t), p = at(c.t); if (f) s.speed = 0; rig.swap(c.motion); rig.root.position.set(p[0], p[1] - 0.02, p[2]); rig.root.scale.setScalar(c.t.capsule[1] / 1.5); rig.update(Math.min(dt, 0.05), clock + i * 0.7, s); rig.root.rotation.x = -f; rig.root.updateMatrixWorld(true); parts.forEach((o, j) => meshes[j].setMatrixAt(i, o.matrixWorld)); c.motion = rig.swap(blank); });
      for (const m of meshes) m.instanceMatrix.needsUpdate = true; }
      for (const t of list) if (t.file) { const f = figures.get(t.id), down = fall(f, t, clock); f.root.visible = down !== null; if (down === null) continue; const s = state(t), p = at(t); if (down) { s.speed = 0; f.dead ??= f.act('death') || f.act('die') || 'none'; } else f.dead = undefined; f.root.rotation.order = 'YXZ'; f.root.rotation.x = f.dead === 'none' || !f.dead ? -down : 0; f.root.position.set(p[0], p[1] - 0.02, p[2]); f.update(Math.min(dt, 0.05), clock, s); }
    },
  };
}
