// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Draws everybody who walks: the built-in figure (any number for the price of one) and animated .glb characters. Loaded only when a game has them.
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { seeThrough } from './look.js';
import * as art from './art.js';
import { troop } from './troop.js';
import * as LIMP from './limp.js';

const WORDS = { idle: /idle|stand|breath|rest|待机|站/i, walk: /walk|走/i, run: /run|jog|sprint|跑/i, jump: /jump|fall|air|跳/i };
const cache = new Map();
const load = (file, bytes) => { if (!cache.has(file)) cache.set(file, new GLTFLoader().parseAsync(bytes.slice().buffer, './').then(({ scene, animations }) => { scene.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; for (const m of [o.material].flat()) seeThrough(m, true); } }); scene.updateMatrixWorld(true); return { scene, clips: animations, box: new THREE.Box3().setFromObject(scene, true) }; })); return cache.get(file); };

const wardrobe = new Map();
/** The clips of a model, its own and those of other files, how fast each walks, and which way it looks. Worked out once per model. */
const dress = (file, bytes, turn, more) => { const key = JSON.stringify([file, turn, more.map((m) => m.file)]); if (!wardrobe.has(key)) wardrobe.set(key, (async () => {
  const { scene, clips, box } = await load(file, bytes); let bones = false; scene.traverse((o) => { bones ||= o.isBone; }); if (!bones && !more.length) return { scene, clips, box, turn, pace: new Map() }; const { bonesOf, facing, borrow, onTheSpot, pace } = await import('./puppet.js'), person = bonesOf(scene), list = []; if (person && !turn && (more.length || !clips.some((c) => WORDS.walk.test(c.name) || WORDS.run.test(c.name)))) turn = -facing(scene, person);
  for (const m of more) { const from = await load(m.file, m.bytes), got = borrow(scene, turn, from, m.file.replace(/^.*[\\/]|\.glb$/gi, '')); if (!got.length) throw new Error(from.clips.length ? `"clips": "${m.file}" does not fit "${file}": the bones have other names or places, and they are not two people. Their bones need the same names.` : `"clips": there is no animation in "${m.file}".`); list.push(...got); }
  onTheSpot(scene, clips); const all = [...list, ...clips]; return { scene, clips: all, box, turn, pace: new Map(person ? all.filter((c) => WORDS.walk.test(c.name) || WORDS.run.test(c.name)).map((c) => [c.name, pace(scene, c)]) : []) };
})()); return wardrobe.get(key); };

/** One animated character with the same functions as art.hero(). It is scaled to `height`, stands on its feet and picks its clips by name. */
export async function character(stage, { file, bytes, height, turn: asked = 0, clips: more = [] }) {
  const { scene, clips, box, turn, pace } = await dress(file, bytes, asked, more), root = new THREE.Group(), body = clone(scene), k = 1.5 / Math.max(0.01, box.max.y - box.min.y), mid = box.getCenter(new THREE.Vector3());
  const holder = new THREE.Group(); holder.add(body); holder.scale.setScalar(k); holder.rotation.y = turn * Math.PI / 180; body.position.x -= mid.x; body.position.y -= box.min.y; body.position.z -= mid.z; root.add(holder); stage.add(root); root.scale.setScalar(height / 1.5);
  const mixer = new THREE.AnimationMixer(body), play = {}, all = clips.map((c) => [c.name, mixer.clipAction(c)]);
  for (const [k, word] of Object.entries(WORDS)) play[k] = all.find(([n]) => word.test(n))?.[1]; play.walk ??= play.run; play.run ??= play.walk; /* a person: whatever there is no clip for, it does like the engine's own people */ let person = false; body.traverse((o) => { person ||= o.isBone; }); const doll = person ? (await import('./puppet.js')).puppet(body, turn) : null, rig = doll && (await import('./figure.js')).figure(new THREE.Group(), 'nobody', { body: false }, '#ffffff'); let go = all.length ? 0 : 1; if (!doll && all.length && !play.idle && !play.walk) play.idle = all[0][1];
  for (const a of new Set(Object.values(play))) if (a) { a.play(); a.setEffectiveWeight(0); } let once = null, yaw = null, phase = 0, did = 0, air = 0;
  return {
    root, rig, doll, hip: doll && (doll.height + body.position.y) * k, kick() {}, free() { stage.remove(root); mixer.stopAllAction(); body.traverse((o) => o.skeleton?.dispose()); },
    act(clip) { const a = all.find(([n]) => n.toLowerCase() === clip.toLowerCase())?.[1] ?? all.find(([n]) => n.toLowerCase().includes(clip.toLowerCase()))?.[1]; if (!a) { if (!rig || /^(death|die)$/i.test(clip)) return false; did = 0.5; return rig.act(clip); } once?.stop(); once = a.reset().setLoop(THREE.LoopOnce); once.clampWhenFinished = true; once.play(); return true; },
    update(dt, t, { speed, face, grounded, vy = 0 }) {
      yaw ??= face; const d = ((face - yaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; yaw += d * Math.min(1, dt * 14); root.rotation.y = yaw;
      if (once && once.time >= once.getClip().duration) { const a = once; once = null; if (!Object.values(play).includes(a)) a.fadeOut(0.15); }
      const s = speed / (height / 1.5), now = once ?? (!grounded && play.jump ? play.jump : s < 0.25 ? play.idle : s < 3.2 ? play.walk : play.run), f = 1 - Math.exp(-dt * 14);
      for (const [, a] of all) if (a.isRunning() || a === once) { const w = a.getEffectiveWeight(); a.setEffectiveWeight(w + ((a === now ? 1 : 0) - w) * (dt ? f : 1)); if (a === now && a !== once) a.timeScale = a === play.idle || a === play.jump ? 1 : Math.min(3, Math.max(0.5, s / (pace.get(a.getClip().name) * k || (a === play.run && play.run !== play.walk ? 5 : 1.6)))); }
      mixer.update(dt); if (doll) { rig.update(dt, t, { speed, face: yaw, grounded, vy, won: false }); rig.root.position.copy(root.position); rig.root.scale.copy(root.scale); rig.root.rotation.y = yaw; did -= dt; air = grounded ? 0 : air + dt; const want = once ? 0 : did > 0 ? 1 : (air > 0.12 ? play.jump : speed < 0.25 ? play.idle : play.walk) ? 0 : 1; go = all.length ? go + (want - go) * (dt ? f : 1) : 1; if (go > 0.01) { doll.follow(rig, go > 0.99 ? 1 : go); holder.position.y = rig.J.hips.parent.position.y * go; } } else if (!play.walk && grounded) { phase += dt * speed * 3; holder.position.y = Math.abs(Math.sin(phase)) * 0.06 * Math.min(1, s / 3); holder.rotation.z = Math.sin(phase) * 0.05 * Math.min(1, s / 3); } // no clip for walking: a little hop instead of sliding
    },
  };
}

const SHADOW = 6 /* metres a shadow may reach into the picture */, SMALL = 0.11 /* part of the height of the picture */;
/** All walkers. pose(t, k): where a thing is between two steps. figures: the ones made of parts, from scene.figures. */
export async function createActors({ stage, files, pose, at, puffs, figures: looks = {}, apart = false, more = 0 /* seats kept ready for those who come while playing */, everywhere = false /* a mirror shows also who is not in the picture */ }) {
  const FIG = await import('./figure.js'), kinds = new Map(), now = { dt: 0, clock: 0, k: 1 }, view = new THREE.Frustum(), all = new THREE.Matrix4(), ball = new THREE.Sphere(); let seen = -1, run = null, list = [], figures = new Map(), waiting = 0;
  /** Everybody with the same look: one rig poses them in turn, one instanced mesh per part draws them, two for those who are far away: small in the picture, a tenth of the triangles does. */
  const kind = (name) => { if (!kinds.has(name)) kinds.set(name, { name, rigs: new Map(), crew: new Map(), spare: [], top: 0, now: null, fine: 0 }); return kinds.get(name); };
  const wear = new Map(), make = (name, f) => { const rig = name ? FIG.figure(new THREE.Group(), name, looks[name], null, f) : art.hero(new THREE.Group(), '#ffffff', f), parts = []; rig.root.rotation.order = 'YXZ'; rig.root.traverse((o) => { if (o.isMesh) parts.push(o); }); const m = wear.get(name); if (m) parts.forEach((p, j) => { p.material = m[j]; }); else wear.set(name, parts.map((p) => p.material)); /* one material for every fineness: no new shader when somebody walks away */ return { rig, parts }; };
  const model = (K, f) => { if (K.fine === f || (K.name && K.fine)) return; K.fine = f; for (const b of K.now?.bodies ?? []) b.show(false); if (!K.rigs.has(f)) { const { rig, parts } = make(K.name, f), far = apart ? null : make(K.name, K.name ? 0.4 : f / 2).parts; rig.root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(rig.root), mid = box.getCenter(new THREE.Vector3()).y;
    K.rigs.set(f, { rig, parts, far, mid, reach: box.getSize(new THREE.Vector3()).length() / 2, blank: rig.swap({ ph: 0, sq: 0, sv: 0, yaw: 0, lean: 0 }), bodies: [], worn: [[], []], room: 0 }); } K.now = K.rigs.get(f); /* the other fineness keeps its meshes for next time */ for (const b of K.now.bodies) b.show(true); };
  const rebuild = (list) => {
    const here = new Map(list.map((t) => [t.id, t])); for (const K of kinds.values()) for (const [id, c] of K.crew) { const t = here.get(id); if (t && !t.file && (t.figure ?? '') === K.name) { c.t = t; continue; } K.crew.delete(id); K.spare.push(c.i); }
    const fresh = new Map(); for (const t of list) if (!t.file) { const K = kind(t.figure ?? ''); if (K.crew.has(t.id)) continue; const i = K.spare.length ? K.spare.splice(K.spare.indexOf(Math.min(...K.spare)), 1)[0] : K.top++, c = { t, i, late: 0 }; K.crew.set(t.id, c); fresh.has(K) ? fresh.get(K).push(c) : fresh.set(K, [c]); }
    for (const K of kinds.values()) { const n = K.crew.size, add = fresh.get(K) ?? []; if (!n) { for (const b of K.now?.bodies ?? []) b.count(0); continue; } model(K, n > (K.fine === 0.5 ? 16 : 24) ? 0.5 : 1); const R = K.now;
      for (const c of add) c.motion = { ...R.blank, yaw: Math.atan2(c.t.walk.face[0], c.t.walk.face[1]), ph: c.i * 1.7 };
      if (K.top > R.room) { for (const b of R.bodies) b.free(); R.room = R.room ? Math.max(16, K.top, R.room * (more ? 4 : 2)) : Math.max(K.top, more); /* each new size is a new shader and a hitch: few and large steps */ R.bodies = [R.parts, R.far].filter(Boolean).map((p) => troop(stage, p, R.room, apart, n > add.length)); R.worn = [[], []]; } }
    for (const [id, f] of figures) if (!list.some((t) => t.id === id)) { f.free(); figures.delete(id); }
    for (const t of list) if (t.file && !figures.has(t.id)) { const slot = { root: new THREE.Group(), update() {}, kick() {}, act() {}, free() {} }; figures.set(t.id, slot); if (!files[t.file]) throw new Error(`walker "${t.id}": list "${t.file}" in scene.assets so that it is loaded.`); waiting++; character(stage, { file: t.file, bytes: files[t.file], height: t.capsule[1], turn: t.turn, clips: [t.clips ?? []].flat().map((file) => { if (!files[file]) throw new Error(`walker "${t.id}": list "${file}" in scene.assets so that it is loaded.`); return { file, bytes: files[file] }; }) }).then((f) => { waiting--; if (figures.get(t.id) === slot) figures.set(t.id, f); else f.free(); }); }
  };
  /** sim.remove(id): the figure falls on its back and is gone after 0.9 s. Returns the angle; null: not to be drawn. */
  const fall = (o, t, clock) => { if (t.alive) { o.since = null; return 0; } if (o.since === null || o.since === undefined) { o.since = clock; o.puffed = false; } const s = clock - o.since; if (s > (o.soft ? t.fell?.stay ?? 0.9 : 0.9)) { if (!o.puffed) { o.puffed = true; pose(t, 1); if (t.figure) puffs.dust(...at(t), 1.5); else puffs.burst(...at(t), 14, [t.color ?? '#ffffff', '#ffffff']); } return null; } const k = Math.min(1, s / 0.4); return Math.PI / 2 * k * k; };
  return {
    get ready() { return !waiting; },
    /** Everybody who may turn up later is drawn once, unseen, while the game loads: no hitch when the first one arrives. */
    warm() { const temp = []; for (const name of ['', ...Object.keys(looks)]) { const K = kind(name); model(K, 1); const b = troop(stage, K.now.parts, more || 1, apart); for (let i = 0; i < (more || 1); i++) b.hide(i); temp.push(b); } return () => temp.forEach((b) => b.free()); },
    /** Where the built-in figures are drawn, for tests. */
    get lying() { return [...kinds.values()].flatMap((K) => [...K.crew.values()].filter((c) => c.limp).map((c) => ({ id: c.t.id, points: Array.from({ length: 15 }, (_, i) => [...c.limp.p.slice(i * 3, i * 3 + 3)]) }))); },
    get drawnAt() { return [...kinds.values()].flatMap((K) => [...K.crew.values()].map((c) => [c.at[0], c.at[2]])); },
    tick(sim, dt, clock, k, events) {
      if (run !== sim || seen !== sim.changes) { list = [...sim.things.values()].filter((t) => t.kind === 'walker'); run = sim; seen = sim.changes; rebuild(list); } // a restart makes a new simulation with new things
      for (const e of events) if (e.type === 'act') { figures.get(e.id)?.act(e.clip); if (looks[sim.things.get(e.id)?.figure]) for (const K of kinds.values()) { const c = K.crew.get(e.id); if (c) { c.motion.clip = FIG.actOf(e.clip); c.motion.since = 0; } } }
      now.dt += dt; now.clock = clock; now.k = k;
    },
    /** After the camera has found its place. Who is not in the picture, and whose shadow is not either, is neither posed nor drawn. */
    draw(camera) {
      const { dt, clock, k } = now; now.dt = 0; if (!list.length) return; view.setFromProjectionMatrix(all.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem); const e = camera.matrixWorld.elements, tall = 2 / camera.projectionMatrix.elements[5];
      const seen = (p, y, r) => { if (everywhere || apart) return true; ball.center.set(p[0], p[1] + y, p[2]); ball.radius = r + SHADOW; return view.intersectsSphere(ball); };
      const state = (t) => { const w = t.walk; pose(t, k); return { speed: run.state.panel && !run.state.panel.live ? 0 : Math.hypot(w.vel[0], w.vel[2]), face: Math.atan2(w.face[0], w.face[1]), grounded: w.grounded, vy: w.vel[1], won: false }; };
      for (const K of kinds.values()) { if (!K.crew.size) continue; const { rig, parts, bodies, worn, blank, mid, reach } = K.now, n = [0, 0]; const hits = (a, d, m) => run.ray(a, d, m, true)?.distance ?? null; let soft = 0; if (rig.J) for (const c of K.crew.values()) if (c.limp) soft++; if (apart) { n[0] = K.top; for (let i = 0; i < K.top; i++) bodies[0].hide(i); }
        for (const c of K.crew.values()) { if (c.t.alive) c.soft = false, c.limp = null; else if (rig.J && c.since == null && soft < 24 /* so many at once, the others fall stiff */) { c.soft = true; soft++; } const f = fall(c, c.t, clock), p = c.at = c.limp ? [...c.limp.p.slice(0, 3)] : at(c.t), size = c.t.capsule[1] / 1.5; if (c.limp) p[1] -= mid * size; if (f === null) { c.limp = null; continue; } if (!seen(p, mid * size, reach * size)) { c.late += dt; continue; }
          const s = state(c.t); if (f) s.speed = 0; rig.swap(c.motion); rig.root.scale.setScalar(size); if (!c.limp) { rig.root.position.set(p[0], p[1] - 0.02, p[2]); rig.update(Math.min(dt + c.late, c.late ? 0.5 : 0.05), clock + c.i * 0.7, s); rig.root.rotation.x = c.soft ? 0 : -f; if (c.soft) { rig.root.updateMatrixWorld(true); c.limp = LIMP.limp({ J: rig.J, rest: rig.rest, size, vel: c.t.walk.vel, push: c.t.fell?.push ?? [0, 0, 0], face: c.t.walk.face, seed: c.i + clock }); } } else { LIMP.sag(c.limp, dt + c.late, -run.scene.gravity, hits); LIMP.wear(c.limp, rig, Math.max(0, (clock - c.since) - (c.t.fell?.stay ?? 1.9) + 0.4) * 0.9 * size); } c.late = 0; rig.root.updateMatrixWorld(true);
          const l = !apart && reach * 2 * size < SMALL * tall * Math.hypot(p[0] - e[12], p[1] + mid * size - e[13], p[2] - e[14]) ? 1 : 0, i = apart ? c.i : n[l]++, b = bodies[l]; if (worn[l][i] !== c.t.color) { worn[l][i] = c.t.color; b.dye(i, c.t.color); } for (let j = 0; j < parts.length; j++) b.put(i, j, parts[j].matrixWorld); c.motion = rig.swap(blank); }
        bodies.forEach((b, l) => { b.count(n[l]); if (n[l]) b.done(); }); }
      for (const t of list) if (t.file) { const f = figures.get(t.id); if (!f) continue; if (t.alive) { if (f.limp) { f.limp = null; f.root.rotation.set(0, 0, 0); } f.soft = false; f.dead = undefined; } else if (f.since == null) { f.dead = f.act('death') || f.act('die') || 'none'; f.soft = f.dead === 'none' && !!f.doll; } const down = fall(f, t, clock), p = at(t); f.late ??= 0; f.root.visible = down !== null && seen(p, t.capsule[1] / 2, t.capsule[1]); if (down === null) continue; if (!f.root.visible) { f.late += dt; continue; } const s = state(t); if (down) s.speed = 0;
        if (f.limp) { const late = Math.max(0, clock - f.since - (t.fell?.stay ?? 1.9) + 0.4) * 0.9, up = t.capsule[1] / 1.5; LIMP.sag(f.limp, dt + f.late, -run.scene.gravity, (a, d, m) => run.ray(a, d, m, true)?.distance ?? null); f.late = 0; LIMP.wear(f.limp, f.rig, late); f.root.rotation.set(0, 0, 0); f.root.position.copy(f.rig.root.position); f.root.position.y += (f.rig.rest.hips[2] * 1.5 / 1.75 - f.hip) * up; f.doll.follow(f.rig); continue; }
        f.root.rotation.order = 'YXZ'; f.root.rotation.x = f.soft ? 0 : f.dead === 'none' || !f.dead ? -down : 0; f.root.position.set(p[0], p[1] - 0.02, p[2]); f.update(Math.min(dt + f.late, f.late ? 0.5 : 0.05), clock, s); f.late = 0; if (f.soft) { f.rig.root.updateMatrixWorld(true); f.limp = LIMP.limp({ J: f.rig.J, rest: f.rig.rest, size: t.capsule[1] / 1.5, vel: t.walk.vel, push: t.fell?.push ?? [0, 0, 0], face: t.walk.face, seed: clock }); } }
    },
  };
}
