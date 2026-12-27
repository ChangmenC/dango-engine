// The game simulation. Runs identically in Node (headless) and in the browser. Fixed 60 Hz, deterministic.
import { readGlb, bounds, compose, yawQuat } from './glb.js';
import { normalize } from './schema.js';
export const DT = 1 / 60;
const TOUCH = new Set(['coin', 'goal', 'hazard', 'checkpoint', 'spring', 'trigger']);
const V = (a) => ({ x: a[0], y: a[1], z: a[2] });
const A = (v) => [v.x, v.y, v.z];
const wave = (t) => { const p = t - Math.floor(t), u = p < 0.5 ? p * 2 : 2 - p * 2; return u * u * (3 - 2 * u); }; // 0..1..0, eased, no Math.sin

/** RAPIER: an initialised rapier3d module. scene: from normalize(). files: { "assets/x.glb": Uint8Array }. logic: optional module. */
export function createSim(RAPIER, scene, files = {}, logic = null) {
  const world = new RAPIER.World({ x: 0, y: scene.gravity, z: 0 });
  world.timestep = DT;
  const things = new Map(), byCollider = new Map(), events = [], modelStats = {};
  const P = scene.player, half = P.height / 2 - P.radius;
  const state = { frame: 0, status: 'playing', coins: 0, deaths: 0, spawn: [...P.at], facing: [1, 0], hud: '', vars: {} };
  let vel = [0, 0, 0], grounded = false, sinceGround = 9, sinceJump = 9, held = false, acted = false, was = {}, groundId = null, spawned = 0;

  const emit = (type, id, extra) => events.push({ frame: state.frame, type, ...(id ? { id } : {}), ...extra });
  const register = (t, body, collider) => { things.set(t.id, { ...t, body, collider, alive: true, inside: false }); byCollider.set(collider.handle, t.id); };

  function add(t, descs) {
    const touch = TOUCH.has(t.kind);
    const type = t.move ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : t.mass > 0 ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
    const q = yawQuat(t.yaw ?? 0);
    const body = world.createRigidBody(type.setTranslation(...t.at).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }));
    const desc = descs ?? (t.box ? RAPIER.ColliderDesc.cuboid(t.box[0] / 2, t.box[1] / 2, t.box[2] / 2) : t.sphere ? RAPIER.ColliderDesc.ball(t.sphere) : RAPIER.ColliderDesc.capsule(Math.max(0.01, t.capsule[1] / 2 - t.capsule[0]), t.capsule[0]));
    desc.setFriction(t.friction ?? 0.8).setRestitution(t.bounce ?? 0).setSensor(touch).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL);
    if (t.mass > 0) desc.setMass(t.mass);
    register(t, body, world.createCollider(desc, body));
  }

  for (const m of scene.models) {
    const bytes = files[m.file];
    if (!bytes) throw new Error(`model "${m.id}": file "${m.file}" was not loaded.`);
    let glb;
    try { glb = readGlb(bytes, compose(m.at, yawQuat(m.yaw), [m.scale, m.scale, m.scale])); } catch (e) { throw new Error(`model "${m.id}" (${m.file}) ${e.message}`); }
    modelStats[m.id] = glb.stats;
    const used = new Map();
    for (const part of glb.parts) {
      const h = part.hint, kind = h.kind ?? 'solid';
      const mode = h.collider ?? (m.collider === 'auto' ? (kind !== 'solid' ? 'box' : h.mass ? 'hull' : 'mesh') : m.collider);
      if (mode === 'none' || !part.positions.length) continue;
      const n = used.get(part.name) ?? 0; used.set(part.name, n + 1);
      const b = bounds(part.positions), local = part.positions.map((v, i) => v - b.center[i % 3]);
      const desc = mode === 'mesh' ? RAPIER.ColliderDesc.trimesh(local, part.indices) : mode === 'hull' ? RAPIER.ColliderDesc.convexHull(local) : RAPIER.ColliderDesc.cuboid(...b.size.map((s) => Math.max(s / 2, 0.005)));
      if (!desc) throw new Error(`model "${m.id}" part "${part.name}": could not build a ${mode} collider (flat or empty mesh?). Set its collider to "mesh" or "box".`);
      add({ id: `${m.id}/${part.name}${n ? `#${n}` : ''}`, kind, at: b.center, size: b.size, mass: mode === 'mesh' ? 0 : h.mass ?? 0, power: h.power ?? 16, yaw: 0, model: m.id, part: part.name }, desc);
    }
  }
  for (const t of scene.things) add(t);

  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(P.at[0], P.at[1] + P.height / 2, P.at[2]));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(half, P.radius).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL), body);
  const ctl = world.createCharacterController(0.02);
  ctl.setUp({ x: 0, y: 1, z: 0 }); ctl.enableAutostep(0.3, 0.15, false); ctl.enableSnapToGround(0.25);
  ctl.setMaxSlopeClimbAngle(50 * Math.PI / 180); ctl.setApplyImpulsesToDynamicBodies(true); ctl.setCharacterMass(60);

  const feet = () => { const p = body.translation(); return [p.x, p.y - P.height / 2, p.z]; };
  const moveOffset = (t, frame) => { const k = wave((frame * DT) / t.move.seconds + (t.move.phase ?? 0)); return t.move.to.map((d) => d * k); };
  const teleport = (at) => { body.setTranslation({ x: at[0], y: at[1] + P.height / 2, z: at[2] }, true); body.setNextKinematicTranslation({ x: at[0], y: at[1] + P.height / 2, z: at[2] }); vel = [0, 0, 0]; groundId = null; };
  const die = (cause) => { state.deaths++; emit('died', cause, { at: feet().map((n) => +n.toFixed(2)) }); teleport(state.spawn); };
  const remove = (id) => { const t = things.get(id); if (t?.alive) { t.alive = false; t.collider.setEnabled(false); } };

  const api = {
    scene, state, events, things, modelStats, world, RAPIER,
    player: { get feet() { return feet(); }, get velocity() { return [...vel]; }, get grounded() { return grounded; }, get ground() { return groundId; }, set velocity(v) { vel = [...v]; }, teleport, die },
    emit, remove, pressed: false,
    /** tapped('dash'): true only on the frame a key of scene.keys goes down */
    tapped: () => false,
    /** Adds a thing while playing: spawn({ sphere: 0.3, at: [0, 2, 0], mass: 8, velocity: [20, 2, 0] }) -> id */
    spawn({ velocity, ...raw }) {
      const { scene: one, errors } = normalize({ things: [{ id: `spawn${++spawned}`, ...raw }] }), t = one?.things[0];
      if (errors.length || things.has(t.id)) throw new Error(`spawn: ${errors[0] ?? `id "${t.id}" is already used`}`);
      add(t); if (velocity) things.get(t.id).body.setLinvel(V(velocity), true); return t.id;
    },
    despawn(id) { const t = things.get(id); if (t) { byCollider.delete(t.collider.handle); world.removeRigidBody(t.body); things.delete(id); } },
    ray(from, dir, max = 100) {
      const l = Math.hypot(...dir) || 1;
      const hit = world.castRay(new RAPIER.Ray(V(from), V(dir.map((d) => d / l))), max, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, capsule);
      return hit ? { id: byCollider.get(hit.collider.handle), distance: hit.timeOfImpact } : null;
    },
    /** ids("wall") -> every living "wall.0", "wall.1"... made by repeat */
    ids(prefix) { return [...things.values()].filter((t) => t.alive && t.id.startsWith(`${prefix}.`)).map((t) => t.id); },
    position(id) { return id === 'player' ? feet() : (things.has(id) ? A(things.get(id).body.translation()) : null); },
    /** input: { x: -1..1 (right +), z: -1..1 (back +), jump: boolean, action: boolean } */
    step(input = {}) {
      if (state.status !== 'playing') return;
      state.frame++; const names = Object.keys(scene.keys), old = was; was = {}; for (const k of names) was[k] = !!input[k]; api.tapped = (k) => !!was[k] && !old[k]; if (logic?.before) input = logic.before(api, input) ?? input;
      let ride = [0, 0, 0];
      for (const t of things.values()) if (t.move) {
        const o = moveOffset(t, state.frame), now = A(t.body.translation()), step = t.at.map((v, i) => v + o[i] - now[i]);
        if (t.id === groundId) ride = step;
        t.body.setLinvel(V(step.map((n) => n / DT)), true);
      }
      world.step(); // platforms and crates move first, then the player reacts to where they are now
      for (const t of things.values()) if (t.move) t.body.setLinvel({ x: 0, y: 0, z: 0 }, false); // or the controller would carry the rider a second time
      if (ride.some((n) => n)) { const p = body.translation(); body.setTranslation({ x: p.x + ride[0], y: p.y + ride[1], z: p.z + ride[2] }, true); world.propagateModifiedBodyPositionsToColliders(); }
      let ix = input.x ?? 0, iz = input.z ?? 0; const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; } if (len > 0.1) { const l = Math.hypot(ix, iz); state.facing = [ix / l, iz / l]; }
      const ease = grounded ? 0.25 : 0.12;
      vel[0] += (ix * P.speed - vel[0]) * ease; vel[2] += (iz * P.speed - vel[2]) * ease;
      if (Math.abs(vel[0]) < 1e-3) vel[0] = 0; if (Math.abs(vel[2]) < 1e-3) vel[2] = 0;
      sinceGround = grounded ? 0 : sinceGround + DT; sinceJump = input.jump && !held ? 0 : sinceJump + DT; held = !!input.jump;
      api.pressed = !!input.action && !acted; if (api.pressed) emit('action'); acted = !!input.action;
      if (sinceJump <= P.buffer && sinceGround <= P.coyote) { vel[1] = P.jump; sinceJump = sinceGround = 9; grounded = false; emit('jump'); }
      else if (grounded && vel[1] <= 0) vel[1] = -0.5;
      vel[1] = Math.max(vel[1] + scene.gravity * DT, -40);
      if (vel[1] > 0) ctl.disableSnapToGround(); else ctl.enableSnapToGround(0.25);
      // On the ground, no downward push: snap-to-ground holds the player, and pushing causes one-frame hitches.
      // Rapier's controller swallows walking steps on kinematic bodies, so platforms count as fixed ground while it looks.
      for (const t of things.values()) if (t.move) t.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
      ctl.computeColliderMovement(capsule, { x: vel[0] * DT, y: grounded && vel[1] <= 0 ? 0 : vel[1] * DT, z: vel[2] * DT }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS);
      for (const t of things.values()) if (t.move) t.body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased, false);
      const d = ctl.computedMovement(), p = body.translation(), stood = grounded;
      grounded = ctl.computedGrounded() && vel[1] <= 0;
      if (vel[1] > 0 && d.y < 1e-3) vel[1] = 0; // bumped the head
      body.setNextKinematicTranslation({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z });
      const f = feet(); groundId = null;
      if (grounded) { const under = api.ray([f[0], f[1] + 0.3, f[2]], [0, -1, 0], 0.7); groundId = under?.id ?? null; if (!stood) emit('landed', groundId); }
      for (const t of things.values()) {
        if (!TOUCH.has(t.kind) || !t.alive) continue;
        const touching = world.intersectionPair(capsule, t.collider);
        if (touching && !t.inside) {
          if (t.kind === 'coin') { state.coins++; remove(t.id); emit('coin', t.id); }
          else if (t.kind === 'hazard') { die(t.id); break; }
          else if (t.kind === 'spring') { vel[1] = t.power; grounded = false; emit('spring', t.id); }
          else if (t.kind === 'checkpoint') { const c = api.position(t.id); state.spawn = [c[0], c[1] - (t.box?.[1] ?? t.size?.[1] ?? 0) / 2 + 0.05, c[2]]; emit('checkpoint', t.id); }
          else if (t.kind === 'goal') { if (scene.win === 'goal+all-coins' && state.coins < totalCoins) emit('goal-locked', t.id, { coins: `${state.coins}/${totalCoins}` }); else if (scene.win.startsWith('goal')) win(t.id); }
          else emit('trigger', t.id);
        }
        t.inside = touching;
      }
      if (scene.win === 'all-coins' && totalCoins && state.coins >= totalCoins) win();
      if (feet()[1] < scene.killY) die('fell');
      logic?.tick?.(api, input);
    },
    /** Same inputs => same hash, in Node and in the browser. */
    hash() {
      let h = 2166136261; const f32 = new Float32Array(1), u8 = new Uint8Array(f32.buffer);
      const put = (n) => { f32[0] = n; for (const b of u8) h = Math.imul(h ^ b, 16777619); };
      put(state.frame); put(state.coins); put(state.deaths); feet().forEach(put); vel.forEach(put);
      for (const t of things.values()) if (t.mass > 0 || t.move) { const p = t.body.translation(); put(p.x); put(p.y); put(p.z); }
      logic?.hash?.(api, put); return (h >>> 0).toString(16).padStart(8, '0');
    },
  };
  const totalCoins = [...things.values()].filter((t) => t.kind === 'coin').length; state.totalCoins = totalCoins;
  const win = (id) => { if (state.status === 'playing') { state.status = 'won'; emit('won', id, { seconds: +(state.frame * DT).toFixed(2) }); } };
  api.win = win; api.lose = (why) => { if (state.status === 'playing') { state.status = 'lost'; emit('lost', why, { seconds: +(state.frame * DT).toFixed(2) }); } };
  world.step(); // builds the query structures so frame 1 can already collide
  logic?.start?.(api);
  return api;
}

/** "right 60; right+jump 20; wait 30" -> [{ x, z, jump }, ...] one entry per frame. */
export function parseInputs(text, keys = {}) {
  const frames = [], KEYS = { right: ['x', 1], left: ['x', -1], back: ['z', 1], forward: ['z', -1], jump: ['jump', true], action: ['action', true], wait: null }; for (const k in keys) KEYS[k.toLowerCase()] = [k, true];
  for (const raw of text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) {
    const m = /^([a-z+]+)(?:\s+(\d+))?$/i.exec(raw);
    if (!m) throw new Error(`input "${raw}": write "<keys> <frames>", e.g. "right+jump 20".`);
    const one = {};
    for (const k of m[1].toLowerCase().split('+')) { if (!(k in KEYS)) throw new Error(`input "${raw}": unknown key "${k}". Keys: ${Object.keys(KEYS).join(', ')}.`); if (KEYS[k]) one[KEYS[k][0]] = KEYS[k][1]; }
    for (let i = 0; i < Number(m[2] ?? 1); i++) frames.push(one);
  }
  return frames;
}
