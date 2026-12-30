// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// The game simulation. Runs identically in Node (headless) and in the browser. Fixed 60 Hz, deterministic.
import './same.js'; // first: the same Math everywhere
import { readGlb, bounds, compose, yawQuat } from './glb.js';
import { createCars } from './car.js';
import { createTrack } from './track.js';
import { normalize, BODY, FINISHES, WAYS, MARKS } from './schema.js';
import { createWalkers } from './walk.js';
import { curveOf, sweep } from './curve.js';
import { landOf } from './land.js';
import { createAreas } from './areas.js';
import { createRoads } from './roads.js';
import { createAsk } from './ask.js';
import { createJoints } from './joints.js';
import { createHook } from './hook.js';
export const DT = 1 / 60;
const TOUCH = new Set(['coin', 'goal', 'hazard', 'checkpoint', 'spring', 'trigger']), ORDER = { hazard: 0, coin: 1, spring: 2, checkpoint: 3, trigger: 4, goal: 5 }, STATUS = { playing: 0, won: 1, lost: 2 };
/** The scene as written, before any rules changed it (sim.scene.player.speed = 10...): every new game of it starts from there, also R in the page. */
/** WRITTEN: scene -> how it was written (restored when a game begins). OWNER: scene -> { alive } of the game that plays on it in place. */
const OWNER = new WeakMap(), WRITTEN = new WeakMap(), plain = (v) => !!v && typeof v === 'object' && (Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(v)));
/** Plain data is copied; what is more (the function of an endless road, a picture) is the same thing in both. */
const copy = (v, deep = 0) => (!plain(v) || deep > 60 ? v : Array.isArray(v) ? v.map((x) => copy(x, deep + 1)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, copy(x, deep + 1)])));
const refill = (to, from, deep = 0) => { for (const k of Object.keys(to)) if (!(k in from)) delete to[k]; for (const [k, v] of Object.entries(from)) { const o = to[k]; if (plain(v) && plain(o) && Array.isArray(v) === Array.isArray(o) && deep < 60) { if (Array.isArray(v)) o.length = v.length; refill(o, v, deep + 1); } else to[k] = copy(v); } };
const V = (a) => ({ x: a[0], y: a[1], z: a[2] });
const A = (v) => [v.x, v.y, v.z], add3 = (p, up) => [p[0], p[1] + up, p[2]];
/** A place or speed that is not a number spreads silently and ends as a black picture, so it is refused where it comes in. */
const within = (v, min, max, what) => { if (typeof v !== 'number' || !(v >= min && v <= max)) throw new Error(`${what}: needs a number from ${min} to ${max}, got ${v}.`); };
const real = (v, what) => { if (!Array.isArray(v) || v.length !== 3 || !v.every(Number.isFinite)) throw new Error(`${what}: needs three numbers, got ${Array.isArray(v) ? `[${v.join(', ')}]` : v}.`); return v; };
const wave = (t) => { const p = t - Math.floor(t), u = p < 0.5 ? p * 2 : 2 - p * 2; return u * u * (3 - 2 * u); }; // 0..1..0, eased, no Math.sin

/** RAPIER: an initialised rapier3d module. scene: from normalize(). files: { "assets/x.glb": Uint8Array }. logic: optional module. save: what earlier runs and levels kept. */
/** Names other engines use for the same thing: they would be ignored without a word. */
const HOOKS = { start: ['init', 'setup', 'begin', 'create', 'onStart', 'ready', 'awake'], tick: ['update', 'step', 'loop', 'frame', 'onTick', 'onUpdate', 'fixedUpdate', 'process'] };
export function createSim(RAPIER, scene, files = {}, logic = null, save = {}, link = null /* (sim) => sim.net, for scenes with "online" */, heir = false /* takes over from the game before it (restart): the same scene object, in place */) {
  /* Each game plays on a scene of its own. The first, and one that takes over (again(), R in the page), plays on the given object, written back as it was: the same objects stay, so the page keeps its hold on them. While another game still plays on it (rooms of a server, two games side by side), a new one gets a copy, made once: what the rules change in one never shows in the other. */
  const written = WRITTEN.get(scene); if (!written) WRITTEN.set(scene, copy(scene)); else if (!heir && OWNER.get(scene)?.alive) { scene = copy(written); WRITTEN.set(scene, written); } else refill(scene, written); const me = { alive: true }; OWNER.set(scene, me);
  if (scene.seed === 'daily') scene.seed = 0; let luck = (scene.seed ?? 1) | 0; for (const [name, others] of Object.entries(HOOKS)) { const o = !logic?.[name] && others.find((k) => typeof logic?.[k] === 'function'); if (o) throw new Error(`${scene.logic} exports ${o}(), which nobody calls. The engine calls start(sim) once at the beginning and tick(sim, input) 60 times per second: rename it to ${name}.`); }
  const world = new RAPIER.World({ x: 0, y: scene.gravity, z: 0 }), recount = world.mapNewSoftBodies, free = world.free.bind(world); world.free = () => { me.alive = false; free(); }; /* a freed game plays on its scene no more */
  // After every step Rapier's JavaScript looks at each body and collider again, in case a soft body was torn in two. Thousands of trees and no soft body: nothing to look for.
  if (recount) world.mapNewSoftBodies = function () { if (this.softBodies.len()) recount.call(this); };
  world.timestep = DT;
  const things = new Map(), byCollider = new Map(), events = [], modelStats = {};
  const P = scene.player, half = P.height / 2 - P.radius;
  const state = { frame: 0, status: 'playing', tasks: [], coins: 0, deaths: 0, spawn: [...P.at], facing: [1, 0], hud: '', bars: {}, hums: {}, aim: null, vars: {} };
  let vel = [0, 0, 0], grounded = false, sinceGround = 9, sinceJump = 9, held = false, acted = false, was = {}, groundId = null, spawned = 0, changes = 0, driving = null, still = false /* areas come and go without everybody looking for a new way */, areas = null, roads = null;

  let api = null; const walkers = createWalkers({ world, RAPIER, things, scene, mover: (handle) => (handle === null ? [0, 0, 0] : things.get(byCollider.get(handle))?.step ?? [0, 0, 0]), sim: () => api });
  const cars = createCars({ world, RAPIER, things, scene, sim: () => api, changes: () => changes });
  const emit = (type, id, extra) => events.push({ frame: state.frame, type, ...(id ? { id } : {}), ...extra });
  const joints = createJoints({ world, RAPIER, things });
  const asking = createAsk(state, emit, () => { vel = [0, vel[1], 0]; }, files);
  const register = (t, body, collider) => { changes++; walkers?.wild(); things.set(t.id, { ...t, body, collider, alive: true, inside: false }); byCollider.set(collider.handle, t.id); if (t.kind === 'hazard') walkers.ground.danger(); if (t.kind === 'walker') walkers.init(things.get(t.id)); else if (t.kind === 'car') cars.init(things.get(t.id)); else if (!t.mass && !t.move && !still) walkers.changed(); };

  function add(t, descs) {
    const touch = TOUCH.has(t.kind);
    const type = t.kind === 'walker' ? RAPIER.RigidBodyDesc.kinematicPositionBased() : t.move ? RAPIER.RigidBodyDesc.kinematicVelocityBased() : t.mass > 0 ? RAPIER.RigidBodyDesc.dynamic() : RAPIER.RigidBodyDesc.fixed();
    const q = yawQuat(t.yaw ?? 0);
    if (t.kind === 'car') { const [w, h, l] = t.box, m = t.mass; type.setAdditionalMassProperties(m, { x: 0, y: -h * 0.24, z: 0 }, { x: m * (h * h + l * l) / 13, y: m * (w * w + l * l) / 12, z: m * (w * w + h * h) / 9 }, { x: 0, y: 0, z: 0, w: 1 }).setCcdEnabled(true).setAngularDamping(0.6).setCanSleep(false); descs = RAPIER.ColliderDesc.roundCuboid(w / 2 - 0.12, h * 0.36 - 0.12, l / 2 - 0.12, 0.12).setTranslation(0, h * 0.14, 0).setDensity(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min); t = { ...t, friction: 0.12, bounce: 0.1 }; }
    const body = world.createRigidBody(type.setTranslation(...t.at).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }));
    const desc = descs ?? (t.box ? RAPIER.ColliderDesc.cuboid(t.box[0] / 2, t.box[1] / 2, t.box[2] / 2) : t.sphere ? RAPIER.ColliderDesc.ball(t.sphere) : RAPIER.ColliderDesc.capsule(Math.max(0.01, t.capsule[1] / 2 - t.capsule[0]), t.capsule[0]));
    desc.setFriction(t.friction ?? 0.8).setRestitution(t.bounce ?? 0).setSensor(touch).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL);
    if (t.kind === 'car') desc.setCollisionGroups(0x0004fffd); else if (t.mass > 0) desc.setMass(t.mass); if (t.kind === 'walker') desc.setCollisionGroups(0x0002ffff); // a group of its own: walkers and the player pass through each other instead of getting stuck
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
  const field = landOf(scene); if (scene.land?.endless) { add({ id: scene.land.id, kind: 'solid', at: [0, -1e5, 0], size: [0.1, 0.1, 0.1], mass: 0, yaw: 0, model: scene.land.id, strip: true }, RAPIER.ColliderDesc.cuboid(0.05, 0.05, 0.05)); } else if (field) { const { nx, nz, heights } = field, L = scene.land, [w, d] = L.size, turned = new Float32Array(heights.length); let lo = Infinity, hi = -Infinity; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const h = heights[j * (nx + 1) + i]; turned[i * (nz + 1) + j] = h; if (h < lo) lo = h; if (h > hi) hi = h; } add({ id: L.id, kind: 'solid', at: [field.mx, 0, field.mz], size: [w, Math.max(Math.abs(lo), Math.abs(hi)) * 2 || 0.1, d], mass: 0, yaw: 0, friction: L.friction, model: L.id, strip: true }, RAPIER.ColliderDesc.heightfield(nz, nx, turned, { x: w, y: 1, z: d })); }
  for (const d of scene.decor) if (d.solid) { const b = BODY[d.model].map((v) => v * d.scale), q = yawQuat(d.yaw ?? 0), h = b[1]; byCollider.set(world.createCollider((b.length === 3 ? RAPIER.ColliderDesc.cuboid(b[0] / 2, h / 2, b[2] / 2) : RAPIER.ColliderDesc.cylinder(h / 2, b[0])).setTranslation(d.at[0], d.at[1] + h / 2, d.at[2]).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] })).handle, d.id); } // only a body: nothing moves it, so it is no entry in `things`
  for (const s of scene.strips) if (s.solid) if (curveOf(scene, s.id).endless) add({ id: s.id, kind: 'solid', at: [0, -1e5, 0], size: [0.1, 0.1, 0.1], mass: 0, yaw: 0, model: s.id, strip: true }, RAPIER.ColliderDesc.cuboid(0.05, 0.05, 0.05)); else { const m = sweep(curveOf(scene, s.id), s), b = bounds(m.positions), local = m.positions.map((v, i) => v - b.center[i % 3]); add({ id: s.id, kind: 'solid', at: b.center, size: b.size, mass: 0, yaw: 0, friction: s.friction, bounce: s.bounce, model: s.id, strip: true }, RAPIER.ColliderDesc.trimesh(new Float32Array(local), new Uint32Array(m.indices))); }
  for (const t of scene.things) add(t);

  const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(P.at[0], P.at[1] + P.height / 2, P.at[2]));
  const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(half, P.radius).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL).setCollisionGroups(0x0010ffff) /* a group of its own: walkers leave it out */, body);
  const ctl = world.createCharacterController(0.02);
  ctl.setUp({ x: 0, y: 1, z: 0 }); ctl.enableAutostep(0.3, 0.15, false); ctl.enableSnapToGround(0.25);
  ctl.setMaxSlopeClimbAngle(50 * Math.PI / 180); ctl.setApplyImpulsesToDynamicBodies(true); ctl.setCharacterMass(60);

  const feet = () => { const p = body.translation(); return [p.x, p.y - P.height / 2, p.z]; };
  /** The rope of player.hook() is held at the chest. */
  const hook = createHook({ things, player: P, hand: () => add3(feet(), P.height * 0.7), emit });
  const moveOffset = (t, frame) => { const k = wave((frame * DT) / t.move.seconds + (t.move.phase ?? 0)); return t.move.to.map((d) => d * k); };
  /** What touches coins, checkpoints and triggers: the player, or the car they sit in. */
  const hull = () => (driving ? things.get(driving).collider : capsule);
  const drive = (id) => {
    if (id && things.get(id)?.kind !== 'car') throw new Error(`drive: "${id}" is not a car. There is: ${cars.all().map((t) => t.id).join(', ') || 'none'}.`); if (id && !things.get(id).alive) throw new Error(`drive: "${id}" is gone (removed).`); /* before anything changes: a wrong name leaves the player in the car it is in */
    const old = driving && things.get(driving); driving = null; if (old) { const f = cars.frame(old), low = -old.box[1] / 2 + 0.1, w = old.box[0] / 2 + P.radius + 0.25, l = old.box[2] / 2 + P.radius + 0.25; let to = null; for (const [x, z] of [[-w, 0.3], [w, 0.3], [0, -l], [0, l]]) { const p = [0, 1, 2].map((i) => f.p[i] + f.right[i] * x + f.ahead[i] * z + (i === 1 ? low : 0)); if (!world.intersectionWithShape(V([p[0], p[1] + P.height / 2, p[2]]), { x: 0, y: 0, z: 0, w: 1 }, new RAPIER.Capsule(half, P.radius), RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, capsule)) { to = p; break; } } capsule.setEnabled(true); teleport(to ?? [f.p[0], f.p[1] + old.box[1] / 2 + 0.1, f.p[2]]); emit('out', old.id); }
    hook.off('car', false); if (id) { if (things.get(id)?.kind !== 'car') throw new Error(`drive: "${id}" is not a car. There is: ${cars.all().map((t) => t.id).join(', ') || 'none'}.`); driving = id; capsule.setEnabled(false); sit(); emit('in', id); }
    state.driving = driving;
  };
  /** The player is where the car is. */
  const sit = () => { const t = things.get(driving), f = cars.frame(t), l = Math.sqrt(f.ahead[0] ** 2 + f.ahead[2] ** 2) || 1, at = f.p.map((n, i) => n - f.up[i] * t.box[1] / 2); body.setTranslation({ x: at[0], y: at[1] + P.height / 2, z: at[2] }, true); vel = f.v; state.facing = [f.ahead[0] / l, f.ahead[2] / l]; grounded = t.drive.on.some((x) => x); };
  const teleport = (at) => { hook.off('moved', false); if (driving) { cars.put(things.get(driving), at, Math.atan2(state.facing[0], state.facing[1]) * 180 / Math.PI); return sit(); } body.setTranslation({ x: at[0], y: at[1] + P.height / 2, z: at[2] }, true); body.setNextKinematicTranslation({ x: at[0], y: at[1] + P.height / 2, z: at[2] }); vel = [0, 0, 0]; groundId = null; };
  let dead = -1; const die = (cause) => { if (dead === state.frame) return; dead = state.frame; /* two at once is one death */ state.deaths++; emit('died', cause, { at: feet().map((n) => +n.toFixed(2)) }); if (driving) recover(driving, track || state.spawnYaw === undefined ? null : state.spawn); else teleport(state.spawn); };
  const track = scene.track ? createTrack({ scene, sim: () => api, runners: () => [['player', feet(), vel, 4], ...cars.all().filter((t) => t.id !== driving && t.follow === scene.track.path).map((t) => { const p = t.body.translation(), v = t.body.linvel(); return [t.id, [p.x, p.y, p.z], [v.x, v.y, v.z], 4]; })] }) : null;
  const recover = (id, at) => { const t = things.get(id), me = id === driving ? 'player' : id, [p, yaw] = at ? [at, state.spawnYaw ?? t.yaw] : track?.of[me] ? track.back(me) : t.follow ? (() => { const c = curveOf(scene, t.follow), n = c.near(A(t.body.translation())), q = c.at(n.s, t.side ?? 0); return [q.at, q.yaw]; })() : [[t.at[0], t.at[1] - t.box[1] / 2, t.at[2]], t.yaw]; cars.put(t, add3(p, 0.15), yaw); if (id === driving) sit(); };
  const doomed = []; /* spawned, then removed: forgotten once they have fallen over, or a long game gets slower and slower */
  /** What holds on to a thing lets go at once when it goes, before its body may be freed: the rope (one unhook) and its joints. Read in the same frame, player.hooked and joint() then say so instead of touching a freed body. */
  const release = (id) => { if (hook.now?.id === id) hook.off('gone'); if (joints.list.some((j) => j.id === id || j.to === id)) joints.unjoin(id); };
  const remove = (id, how) => { const t = things.get(id); if (t?.kind === 'coin') recheck = true; if (t?.alive && t.walk && how) { for (const k of Object.keys(how)) if (!['push', 'stay'].includes(k)) throw new Error(`remove: unknown field "${k}". It knows push [x, y, z] and stay (seconds).`); if (how.push) real(how.push, 'remove: push'); if (how.stay !== undefined) within(how.stay, 0, Infinity, 'remove: stay'); } /* checked before anything changes: a wrong field leaves it standing */ if (t?.alive) { release(id); if (id === driving) drive(null); t.alive = false; if (t.walk) { t.fell = { push: how?.push ?? [0, 0, 0], stay: how?.stay ?? 1.9 }; } if (t.spawned) { const at = state.frame + Math.max(120, Math.ceil((t.fell?.stay ?? 0) * 60)); if (at < Infinity) { doomed.push([at, t]); doomed.sort((a, b) => a[0] - b[0]); } } t.collider.setEnabled(false); if (!t.mass && !t.move && t.kind !== 'walker' && !TOUCH.has(t.kind)) walkers.changed(); if (t.kind === 'hazard') walkers.ground.danger(true); } };

  api = {
    scene, state, events, things, modelStats, world, RAPIER, capsule,
    /** A plain object that outlives restarts, levels and closing the page: best score, unlocked levels... */
    save,
    player: { get feet() { return feet(); }, get velocity() { return [...vel]; }, get grounded() { return grounded; }, get ground() { return groundId; }, set velocity(v) { vel = [...real(v, 'player.velocity')]; }, teleport(at) { teleport(real(at, 'player.teleport')); }, die,
      /** Hangs the player on a rope: hook(place | id | what look() or ray() found, { length: metres it ends up with, pull: metres per second it is hauled in, draw: colour or false }). The way it is now without both. */
      hook(to, o) { if (driving) throw new Error('player.hook: not while driving.'); return hook.on(to, o); },
      /** Lets go; the player flies on with the speed they have. */
      unhook() { return hook.off(); },
      /** The rope that holds the player: { to: id or null, at, length, taut }, or null. */
      get hooked() { const h = hook.now; return h && { to: h.id, at: hook.spot(), length: h.length, taut: h.taut }; } },
    /** Chance: a number from .. to (0 .. 1); pick(list): one of them. Tests get the same numbers every time, players other ones in every game ("seed" in the scene: always the same). */
    rnd(from = 0, to = 1) { luck = luck + 0x6d2b79f5 | 0; let h = Math.imul(luck ^ (luck >>> 15), 1 | luck); h = h + Math.imul(h ^ (h >>> 7), 61 | h) ^ h; return from + (to - from) * ((h ^ (h >>> 14)) >>> 0) / 4294967296; },
    pick(list) { return list[Math.floor(api.rnd() * list.length)]; },
    emit, remove, pressed: false,
    /** Send a walker to 'player', another id or [x, y, z]; it finds the way. null: stand still. { speed, stop: distance to keep }. Event "arrived" when there. */
    walk(id, goal, o) { walkers.set(id, goal, o); },
    /** The corners of the way from one place (id or [x, y, z]) to another; null when there is none. */
    path(from, to) { const p = walkers.ground.path(...[from, to].map((a) => (Array.isArray(a) ? a : api.position(a)))); return p.whole ? p.points : null; },
    /** Height of the land at a place, or null beside it. */
    ground(x, z) { return field && field.inside(x, z) ? field.height(x, z) : null; },
    /** The path of a strip: { length, at(s, side, up) -> { at, dir, yaw, slope }, near(place, lastS) -> { s, side, up, distance } }. s: metres from the start, side: metres to the right. For laps, cars, rails, cameras. */
    strip(id) { const c = curveOf(scene, id); if (!c) throw new Error(`strip "${id}" is not in the scene. It has: ${scene.strips.map((s) => s.id).join(', ') || 'none'}.`); return c; },
    /** Cars. drive('car'): the player gets in; drive(null): gets out beside it. sim.driving: the id or null. */
    drive, get driving() { return driving; },
    /** The car somebody drives, or one by id: { speed m/s (minus: backwards), steer, gas, brake, slip 0.., grounded, yaw }; null without one. */
    car(id = driving) { const t = things.get(id); if (t?.kind !== 'car') return null; const d = t.drive, f = cars.frame(t); return { id, speed: d.speed, steer: d.steer, gas: d.gas, brake: d.brake, slip: Math.max(...d.slip), grounded: d.on.some((x) => x), yaw: Math.atan2(f.ahead[0], f.ahead[2]) * 180 / Math.PI }; },
    /** Steer a car from the rules: steer('van', { gas: 0..1, brake: 0..1, turn: -1..1 (right +), hand: true }); it stays until the next call; null: by itself again. */
    steer(id, order) { const t = things.get(id); if (t?.kind !== 'car') throw new Error(`steer: "${id}" is not a car.`); t.drive.order = order && { gas: 0, brake: 0, turn: 0, hand: false, ...order }; },
    /** Back on the wheels, on the road where it was last (or at the start). */
    recover: (id = driving) => { if (things.get(id)?.kind !== 'car') throw new Error(`recover: "${id}" is not a car.`); recover(id); },
    /** Every living car as a thing: .id, .drive, .speed (its top speed)... */
    get cars() { return cars.all(); },
    get walkers() { return walkers.all().filter((t) => t.alive); },
    /** A sound that lasts: hum('drill', { wave: 'sawtooth' | 'sine' | 'triangle' | 'square' | 'noise' | 'engine', pitch: Hz, gain: 0..1, at: id or place }) changes it, hum('drill', null) ends it. */
    hum(name, how) { if (how === null) delete state.hums[name]; else { for (const k of ['pitch', 'gain']) if (how[k] !== undefined && !Number.isFinite(how[k])) throw new Error(`hum "${name}": ${k} is ${how[k]}.`); state.hums[name] = { ...state.hums[name], ...how }; } },
    /** The race of scene.track: { of: { player: { lap, place, progress, off, wrong, times, done } }, order: [ids], length } */
    get race() { return track; },
    /** Knock somebody (or a thing with mass) in a direction, metres per second; up is +y. */
    push(id, v) { real(v, `push "${id}"`); if (id === 'player') { vel = vel.map((n, i) => n + v[i]); if (v[1] > 0) grounded = false; return; } const t = things.get(id); if (!t) return; if (t.walk) { t.walk.vel = t.walk.vel.map((n, i) => n + v[i]); if (v[1] > 0) t.walk.grounded = false; } else if (t.mass > 0) { const l = t.body.linvel(); t.body.setLinvel({ x: l.x + v[0], y: l.y + v[1], z: l.z + v[2] }, true); } },
    /** Ids of what is within `radius` of an id or place, nearest first; of one kind if given: near('player', 3, 'walker') */
    near(from, radius, kind) { const c = Array.isArray(from) ? from : api.position(from); if (!c) return []; return [...things.values()].filter((t) => t.alive && t.id !== from && (!kind || t.kind === kind)).map((t) => { const p = api.position(t.id); return [Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]), t.id]; }).filter((x) => x[0] <= radius).sort((a, b) => a[0] - b[0]).map((x) => x[1]); },
    /** Eyes of the player, the direction they look in, and what is there: look(50) -> { id, distance } or null */
    get eye() { const f = feet(); return [f[0], f[1] + P.height * 0.88, f[2]]; },
    get aim() { return state.aim ?? [state.facing[0], 0, state.facing[1]]; },
    look(max = 100) { return api.ray(api.eye, api.aim, max); },
    /** A line of text: without an id in the middle of the screen, with one in a bubble over that head. */
    say(text, id) { emit('say', id, { text }); },
    /** Tie things together while playing: join('crate', { how: 'rope', to: [0, 8, 0], length: 3 }); the same fields as "join" in the scene. unjoin(id) lets go. joint(id) -> { how, to, length, angle }. */
    hook, join(id, o) { joints.join(id, o); }, unjoin(id, to) { return joints.unjoin(id, to); }, joint(id, to) { return joints.joint(id, to); }, joints,
    /** Leave a mark on a surface: mark('hole', sim.look(50)), mark('foot', 'player', { turn: sim.state.facing }), mark('logo.png', [x, y, z]). The place is what ray() or look() found, an id (the ground under it) or a place on the ground. */
    mark(what, hit, o = {}) {
      if (!(what in MARKS) && !(/\.(png|jpe?g|webp|avif)$/i.test(what ?? '') && files[what])) throw new Error(`mark: "${what}" is unknown. There is ${Object.keys(MARKS).join(', ')}, or a picture named in "assets".`); for (const k of Object.keys(o)) if (!['size', 'color', 'turn', 'life', 'flip', 'strength'].includes(k)) throw new Error(`mark: unknown field "${k}". It knows size, color, turn, life, flip, strength.`); if (!hit) return; const { size = MARKS[what] ?? 1 } = o; within(size, 0.01, 60, 'mark: size'); if (o.life !== undefined) within(o.life, 0, Infinity, 'mark: life');
      if (typeof hit === 'string' || Array.isArray(hit)) { const p = typeof hit === 'string' ? api.position(hit) : real(hit, 'mark: place'); if (!p) return; hit = api.ray([p[0], p[1] + 0.3, p[2]], [0, -1, 0], 2); if (!hit) return; }
      emit('mark', null, { what, at: hit.at.map((v) => +v.toFixed(4)), normal: hit.normal, on: hit.id, ...o, size, turn: o.turn ?? (what === 'hole' || what === 'scorch' || what === 'splat' || what === 'crack' ? events.length * 137 % 360 : 0) });
    },
    /** How a hit feels. Only what players see and feel changes, never the steps: tests and hashes stay the same.
     *  shake(0..1, from): the picture shakes; weaker the farther away `from` (id or place) is. */
    shake(k = 0.5, from) { within(k, 0, 1, 'shake: strength'); const p = from === undefined ? null : Array.isArray(from) ? from : api.position(from), f = feet(); if (p) k /= 1 + (Math.hypot(p[0] - f[0], p[1] - f[1], p[2] - f[2]) / 10) ** 2; if (k > 0.02) emit('feel', null, { shake: +k.toFixed(3) }); },
    /** Everything stands still for a moment when a hit lands: freeze(0.07) */
    freeze(seconds = 0.07) { within(seconds, 0, 2, 'freeze: seconds'); emit('feel', null, { freeze: seconds }); },
    /** Slow motion for `seconds` of real time: slow(0.25, 1.5). Without seconds until slow(1). Above 1: faster, up to 4. */
    slow(rate = 0.3, seconds = Infinity) { within(rate, 0.02, 4, 'slow: rate (0 stops: use freeze)'); within(seconds, 0, Infinity, 'slow: seconds'); emit('feel', null, { slow: rate, ...(seconds < Infinity ? { seconds } : {}) }); },
    /** The controller, or the phone, shakes in the hand: rumble(0..1, seconds) */
    rumble(k = 0.5, seconds = 0.2) { within(k, 0, 1, 'rumble: strength'); within(seconds, 0, 5, 'rumble: seconds'); emit('feel', null, { rumble: k, seconds }); },
    /** Talk, choice, shop, bag: a window with lines to choose from. The world waits, except with live: true. ask('Buy it?', ['Yes', 'No'], (i) => ...) */
    ask: asking.ask,
    /** A bar over somebody's head, 0 to 1; null takes it away. Bars of the player: sim.state.bars = { HP: 0.8 } */
    bar(id, part) { const t = things.get(id); if (t) t.bar = part; },
    /** Play a clip of an animated model once: act('foe', 'Attack'). The player is 'player'. */
    act(id, clip) { emit('act', id, { clip }); },
    /** Turn sky, weather and art style into those of scene.moods while playing: mood('night'), mood(['night', 'ink'], { seconds: 3, how: 'wipe' }); mood() goes back to the scene as written. */
    mood(names = [], o = {}) {
      const l = [names ?? []].flat(), at = l.findIndex((n) => typeof n !== 'string'); if (at >= 0) { const given = JSON.stringify(l[at]) ?? String(l[at]); throw new Error(l[at] && typeof l[at] === 'object' ? `mood: ${given} is a setting, not a name. Give it a name in scene.json: "moods": { "evening": ${given} }, then sim.mood('evening').` : `mood: ${given} is not a name out of scene.moods; sim.mood() without anything goes back to the scene as written.`); } const lost = l.find((n) => !scene.moods[n]), of = (k) => o[k] ?? l.map((n) => scene.moods[n]?.[k]).findLast((v) => v !== undefined); if (typeof o === 'number') o = { seconds: o };
      if (lost !== undefined) throw new Error(`mood: "${lost}" is not in scene.moods. It has: ${Object.keys(scene.moods).join(', ') || 'none; add e.g. "moods": { "night": { "sky": "night" } }'}.`); if (of('how') && !WAYS.includes(of('how'))) throw new Error(`mood: "how" is one of ${WAYS.join(', ')}.`);
      state.mood = l; emit('mood', l.join('+') || 'scene', { names: l, seconds: state.frame ? of('seconds') ?? 1.5 : 0, how: of('how') ?? 'fade' });
    },
    /** New colour or material while playing: paint('car', '#c4122f'), paint('box', 'gold'), paint('wall', { finish: 'glass', color: '#abc' }); a name of a repeat paints all of them. Parts of a model: paint('car', { 'Body*': 'chrome' }). */
    paint(id, what) {
      const one = (w) => { const r = typeof w === 'string' ? (w[0] === '#' ? { color: w } : { finish: w }) : w; if (r.finish && !FINISHES.includes(r.finish)) throw new Error(`paint "${id}": unknown finish "${r.finish}". It is one of ${FINISHES.join(', ')}.`); if (r.color && !/^#[0-9a-f]{3,6}$/i.test(r.color)) throw new Error(`paint "${id}": a colour looks like "#c4122f".`); return r; };
      if (scene.models.some((m) => m.id === id)) { if (typeof what === 'string') what = { '*': what }; return emit('paint', id, { parts: Object.fromEntries(Object.entries(what).map(([k, v]) => [k, one(v)])) }); }
      const list = things.has(id) ? [things.get(id)] : api.ids(id).map((n) => things.get(n)), w = one(what); if (!list.length) throw new Error(`paint: nothing is called "${id}".`);
      for (const t of list) if (t.skin && t.skin !== 'plain' || t.kind === 'walker' || t.model) throw new Error(`paint "${t.id}": only things without a skin or with a "finish" can be painted.`); /* all checked before one is painted */
      for (const t of list) { if ('finish' in w) { t.finish = w.finish; t.color = null; /* its own colour, unless one is given */ } if ('color' in w) t.color = w.color; } changes++; state.painted = (state.painted ?? 0) + 1; emit('paint', id);
    },
    /** tapped('dash'): true only on the frame a key of scene.keys goes down */
    tapped: () => false,
    /** Adds a thing while playing: spawn({ sphere: 0.3, at: [0, 2, 0], mass: 8, velocity: [20, 2, 0] }) -> id */
    spawn({ velocity, ...raw }) {
      if (velocity) real(velocity, 'spawn: velocity');
      const { scene: one, errors } = normalize({ things: [{ id: `spawn${++spawned}`, ...raw }], figures: scene.figures }, scene.strips.map((s) => s.id)), t = one?.things[0]; if (!errors.length && !t) throw new Error(`spawn: "${raw.kind}" is only for the scene file; while playing, spawn takes boxes, balls, capsules, coins, springs, hazards, checkpoints, triggers and walkers.`);
      if (errors.length || things.has(t.id)) throw new Error(`spawn: ${errors[0] ?? `id "${t.id}" is already used`}`);
      add(t); things.get(t.id).spawned = true; if (velocity) things.get(t.id).body.setLinvel(V(velocity), true); try { for (const j of t.join ?? []) joints.join(t.id, j); } catch (e) { api.despawn(t.id); throw e; } /* all of it or nothing: the thing and the joints made before go again, the same id may be spawned right after */ return t.id;
    },
    despawn(id) { const t = things.get(id); if (t) { if (t.kind === 'coin') recheck = true; release(id); if (id === driving) drive(null); /* out first, beside where it stood: the car is gone the next moment */ changes++; walkers.wild(); if (t.kind === 'walker') walkers.left(); else if (!still && !t.mass && !t.move && !TOUCH.has(t.kind)) walkers.changed(); if (t.kind === 'hazard') walkers.ground.danger(true); byCollider.delete(t.collider.handle); world.removeRigidBody(t.body); things.delete(id); } },
    /** First thing hit, walkers included; `walls` true: look through walkers; 2: and past the ground of an endless land. */
    ray(from, dir, max = 100, walls = false) {
      const l = Math.hypot(...dir) || 1;
      if (walls) { const hit = world.castRay(new RAPIER.Ray(V(from), V(dir.map((d) => d / l))), max, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, walls === 2 ? 0xfffffff5 : 0xfffffffd, hull()); return hit ? { id: byCollider.get(hit.collider.handle), distance: hit.timeOfImpact } : null; }
      const hit = world.castRayAndGetNormal(new RAPIER.Ray(V(from), V(dir.map((d) => d / l))), max, true, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, undefined, hull()), d = hit?.timeOfImpact;
      return hit ? { id: byCollider.get(hit.collider.handle), distance: d, at: from.map((v, i) => v + dir[i] / l * d), normal: A(hit.normal) } : null;
    },
    /** Playing together: the room gave this coin to somebody who was first. What this page counted for it goes back (state.coins, state.got) and the event coin-lost says so. True if there was something to take back. */
    untake(id) { const t = things.get(id); if (t?.kind !== 'coin' || !taken.delete(id)) return false; state.coins--; if (got.delete(id)) state.got--; emit('coin-lost', id); if (state.status === 'won' && /all-coins/.test(scene.win) && state.got < totalCoins) { state.status = 'playing'; emit('unwon', id); } /* a win made of that coin goes too */ return true; },
    /** Playing together: the room never got this coin to anybody (too far when it asked): it is out there again. */
    restore(id) { const t = things.get(id); if (t?.kind !== 'coin' || t.alive) return false; const k = doomed.findIndex(([, x]) => x === t); if (k >= 0) doomed.splice(k, 1); t.alive = true; t.inside = false; /* a player standing on it takes it again, without stepping off first */ t.collider.setEnabled(true); emit('coin-back', id); return true; },
    /** ids("wall") -> every living "wall.0", "wall.1"... made by repeat */
    ids(prefix) { return [...things.values()].filter((t) => t.alive && t.id.startsWith(`${prefix}.`)).map((t) => t.id); },
    position(id) { const t = things.get(id); return id === 'player' ? feet() : !t ? null : t.walk ? walkers.feet(t) : A(t.body.translation()); },
    /** input: { x: -1..1 (right +), z: -1..1 (back +), jump: boolean, action: boolean } */
    step(input = {}) {
      if (state.status !== 'playing') { api.net?.step(); return; }
      if (input.choose !== undefined) asking.answer(input.choose); else if (state.panel) state.panel.idle = (state.panel.idle ?? 0) + 1; if (state.panel) { if (!state.panel.live) { api.net?.step(); return; } input = {}; } /* a window stops this game, not the others: they go on moving and taking on the screen; nothing of this player is sent but where it stands */ else if (input.choose !== undefined) return;
      const names = Object.keys(scene.keys); input = { x: 0, z: 0, jump: false, action: false, ...Object.fromEntries(names.map((k) => [k, false])), ...input };
      state.frame++; while (doomed[0]?.[0] <= state.frame) { const [, t] = doomed.shift(); if (things.get(t.id) === t) api.despawn(t.id); } const old = was; was = {}; for (const k of names) was[k] = !!input[k]; api.tapped = (k) => !!was[k] && !old[k]; if (input.mood) api.mood(input.mood); if (logic?.before) { input = logic.before(api, input) ?? input; if (Number.isNaN(input.x) || Number.isNaN(input.z)) throw new Error(`frame ${state.frame}: before() of ${scene.logic} gave input x ${input.x}, z ${input.z}.`); }
      if (input.look) { const to = Array.isArray(input.look) ? input.look : input.look === 'ahead' ? null : (() => { const t = things.get(input.look); return t ? A(t.body.translation()) : null; })(); if (to) input = { ...input, aim: to.map((v, i) => v - api.eye[i]) }; const [ax, , az] = input.aim ?? api.aim, l = Math.hypot(ax, az) || 1, fx = ax / l, fz = az / l, x = input.x ?? 0, f = -(input.z ?? 0); input = { ...input, x: fx * f - fz * x, z: fz * f + fx * x }; }
      if (input.aim) { const l = Math.hypot(...input.aim) || 1; state.aim = input.aim.map((n) => n / l); }
      let ride = [0, 0, 0];
      for (const t of things.values()) if (t.move) {
        const o = moveOffset(t, state.frame + (state.lag ?? 0) /* platforms run by the clock of the room */), now = A(t.body.translation()), step = t.at.map((v, i) => v + o[i] - now[i]);
        t.step = step; if (t.id === groundId) ride = step;
        t.body.setLinvel(V(step.map((n) => n / DT)), true);
      }
      areas?.step(feet()); roads?.step(feet()); cars.step(input, driving); if (joints.list.length) joints.tidy(); world.step(); cars.after(); // platforms and crates move first, then the player reacts to where they are now
      for (const t of things.values()) if (t.move) t.body.setLinvel({ x: 0, y: 0, z: 0 }, false); // or the controller would carry the rider a second time
      if (ride.some((n) => n)) { const p = body.translation(); body.setTranslation({ x: p.x + ride[0], y: p.y + ride[1], z: p.z + ride[2] }, true); world.propagateModifiedBodyPositionsToColliders(); }
      const walk = P.walk && !driving; let ix = input.x ?? 0, iz = input.z ?? 0; const len = Math.hypot(ix, iz); if (len > 1) { ix /= len; iz /= len; } if (len > 0.1 && !driving) { const l = Math.hypot(ix, iz); state.facing = [ix / l, iz / l]; }
      hook.carry(vel); const free = walk && !grounded && !!(hook.now || hook.thrown); if (grounded) hook.thrown = false;
      if (free) { const was = Math.sqrt(vel[0] ** 2 + vel[2] ** 2), k = P.speed * (hook.now ? 1.2 : 2) * DT; vel[0] += ix * k; vel[2] += iz * k; const l = Math.sqrt(vel[0] ** 2 + vel[2] ** 2), most = Math.max(was, P.speed * (hook.now ? 1.5 : 1)); if (l > most) { vel[0] *= most / l; vel[2] *= most / l; } } // on a rope and thrown by it: the keys push a little, nothing slows down
      else if (walk) { const ease = grounded ? 0.25 : 0.12; vel[0] += (ix * P.speed - vel[0]) * ease; vel[2] += (iz * P.speed - vel[2]) * ease; }
      if (!driving && Math.abs(vel[0]) < 1e-3) vel[0] = 0; if (!driving && Math.abs(vel[2]) < 1e-3) vel[2] = 0; // player.walk false: no gravity, no walls, only what the rules set as velocity or by teleport
      sinceGround = grounded ? 0 : sinceGround + DT; sinceJump = input.jump && !held ? 0 : sinceJump + DT; held = !!input.jump;
      api.pressed = !!input.action && !acted; if (api.pressed) emit('action'); acted = !!input.action;
      if (walk && sinceJump <= P.buffer && sinceGround <= P.coyote) { vel[1] = P.jump; sinceJump = sinceGround = 9; grounded = false; emit('jump'); }
      else if (walk && grounded && vel[1] <= 0) vel[1] = -0.5;
      if (walk) vel[1] = Math.max(vel[1] + scene.gravity * DT, -40);
      const way = hook.now && walk ? hook.hold(vel, grounded) : null; if (way && vel[1] > 0) grounded = false;
      if (vel[1] > 0 || way && !grounded) ctl.disableSnapToGround(); else ctl.enableSnapToGround(0.25);
      // On the ground, no downward push: snap-to-ground holds the player, and pushing causes one-frame hitches.
      // Rapier's controller swallows walking steps on kinematic bodies, so platforms count as fixed ground while it looks.
      for (const t of things.values()) if (t.move) t.body.setBodyType(RAPIER.RigidBodyType.Fixed, false);
      if (walk) ctl.computeColliderMovement(capsule, way ? { x: way[0], y: grounded && vel[1] <= 0 ? 0 : way[1], z: way[2] } : { x: vel[0] * DT, y: grounded && vel[1] <= 0 ? 0 : vel[1] * DT, z: vel[2] * DT }, RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, 0xfffffffd);
      walkers.step(state.frame); for (const t of things.values()) if (t.move) t.body.setBodyType(RAPIER.RigidBodyType.KinematicVelocityBased, false);
      const d = walk ? ctl.computedMovement() : V(vel.map((n) => n * DT)), p = body.translation(), stood = grounded || !!driving;
      if (!driving) grounded = walk && ctl.computedGrounded() && vel[1] <= 0;
      if (walk && vel[1] > 0 && d.y < 1e-3) vel[1] = 0; // bumped the head
      if (free) { const got = [d.x, d.y, d.z], want = way ?? vel.map((n) => n * DT); if (want.some((n, i) => Math.abs(n - got[i]) > 1e-3)) for (let i = 0; i < 3; i++) vel[i] = Math.max(Math.min(0, want[i]), Math.min(Math.max(0, want[i]), got[i])) / DT; } // a wall takes the speed away
      if (driving) sit(); else body.setNextKinematicTranslation({ x: p.x + d.x, y: p.y + d.y, z: p.z + d.z });
      const f = feet(); groundId = null;
      if (grounded) { const under = api.ray([f[0], f[1] + 0.3, f[2]], [0, -1, 0], 0.7, true); groundId = under?.id ?? null; if (!stood) emit('landed', groundId); }
      // What is touched in one step is settled in one order, whatever the order of the things in the scene: a death first, then what is collected, then the goal, which then knows every coin of this step.
      const met = []; for (const t of things.values()) { if (!TOUCH.has(t.kind) || !t.alive) continue; const touching = world.intersectionPair(hull(), t.collider); if (touching && (!t.inside || t.locked)) met.push(t); if (!touching) t.locked = false; t.inside = touching; }
      met.sort((x, y) => ORDER[x.kind] - ORDER[y.kind]);
      for (const t of met) {
        if (t.kind === 'hazard') { die(t.id); break; }
        if (t.kind === 'coin') { state.coins++; if (need.has(t.id) && !got.has(t.id)) { state.got++; got.add(t.id); } /* a coin of the level, also when the rules made it again with its id; once */ taken.add(t.id); remove(t.id); emit('coin', t.id); recheck = true; }
        else if (t.kind === 'spring') { vel[1] = t.power; grounded = false; emit('spring', t.id); }
        else if (t.kind === 'checkpoint') { state.spawnYaw = Math.atan2(state.facing[0], state.facing[1]) * 180 / Math.PI; const c = api.position(t.id); state.spawn = [c[0], c[1] - (t.box?.[1] ?? t.size?.[1] ?? 0) / 2 + 0.05, c[2]]; emit('checkpoint', t.id); }
        else if (t.kind === 'goal') { if (scene.win === 'goal+all-coins' && state.got < totalCoins) { if (!t.locked) emit('goal-locked', t.id, { coins: `${state.got}/${totalCoins}` }); t.locked = true; } else { t.locked = false; if (scene.win.startsWith('goal')) win(t.id); } } // standing in a locked goal: it opens when the last coin comes
        else emit('trigger', t.id);
      }
      if (scene.win === 'all-coins' && totalCoins && state.got >= totalCoins) win();
      if (feet()[1] < scene.killY) die('fell'); for (const t of cars.all()) if (t.id !== driving && t.body.translation().y < scene.killY) recover(t.id);
      if (track) { track.step(state.frame); const me = track.of.player; if (me.done && scene.win === 'track') win(); }
      api.net?.step(); logic?.tick?.(api, input); if (recheck || since !== null) { recheck = false; out(); }
    },
    /** Same inputs => same hash, in Node and in the browser. */
    /** Counts up whenever things were added, taken away or painted: the picture looks through them only then. Not part of the game. */
    get changes() { return changes; },
    /** The squares of a wide world that are there now: { live: Map of { i, j, at, decor, tile }, size, version }; null without. */
    get areas() { return areas; },
    /** The pieces of endless roads that are there now: { live, version }; null without. */
    get roads() { return roads; },
    /** The same game from the beginning; `save` stays. */
    again(o = {}) { return createSim(RAPIER, scene, files, logic, o.save ?? save, link, true); }, /* { save }: another save, e.g. a fresh one for a test of its own */
    /** What the hash is made of, with names: tells which value came out differently. */
    values() {
      const out = [['frame', state.frame], ['status', state.status], ['coins', state.coins], ['deaths', state.deaths]], put = (name, v) => v.forEach((n, i) => out.push([`${name}.${'xyz'[i]}`, n])); put('player feet', feet()); put('player velocity', vel);
      for (const t of things.values()) if (t.mass > 0 || t.move || t.walk) put(t.id, A(t.body.translation())); let n = 0; logic?.hash?.(api, (v) => out.push([`hash() of ${scene.logic}, number ${++n}`, v]));
      const walk = (o, name, deep) => { if (typeof o === 'number') out.push([name, o]); else if (o && typeof o === 'object' && deep < 6) for (const k of Object.keys(o)) { if (out.length > 5000) return; walk(o[k], `${name}.${k}`, deep + 1); } }; walk(state.vars, 'vars', 0); return out.map(([k, v]) => [k, String(v)]);
    },
    hash() {
      let h = 2166136261; const f32 = new Float32Array(1), u8 = new Uint8Array(f32.buffer);
      const put = (n) => { f32[0] = n; for (const b of u8) h = Math.imul(h ^ b, 16777619); };
      put(state.frame); put(state.coins); put(state.deaths); put(STATUS[state.status] ?? 3); /* won and lost are not the same game */ feet().forEach(put); vel.forEach(put);
      for (const t of things.values()) if (t.mass > 0 || t.move || t.walk) { const p = t.body.translation(); put(p.x); put(p.y); put(p.z); }
      if (state.panel) { put(state.panel.page); put(state.panel.options.length); } logic?.hash?.(api, put); return (h >>> 0).toString(16).padStart(8, '0');
    },
  };
  /* the coins of the level: what all-coins asks for. A coin made while playing is a bonus: one more in state.coins, never one of these (state.got) */ const need = new Set([...things.values()].filter((t) => t.kind === 'coin').map((t) => t.id)), totalCoins = need.size, taken = new Set() /* coins this page counted: sim.untake */, got = new Set() /* coins of the level counted in state.got */;
  /* all-coins that cannot be won as things are: every coin of the level not yet taken is gone (the rules took it away) and the game goes on. Said once, after the rules of the step and after 5 s, so that a win of their own or a coin hidden for a moment is not taken for a level that cannot be won. Not online: there the room takes coins away. */
  let recheck = false, told = false, since = null /* the frame since which nothing of the level is left to take */; const out = () => { const left = told || api.net || !/all-coins/.test(scene.win) || !totalCoins || state.status !== 'playing' || state.got >= totalCoins ? [] : [...need].filter((id) => !got.has(id)); if (!left.length || left.some((id) => things.get(id)?.alive)) { since = null; return; } since ??= state.frame; if (state.frame - since < 300) return; /* hidden for a moment is not gone: 5 s first */ told = true; since = null; const q = left.map((id) => `"${id}"`).join(', '), it = left.length > 1 ? 'them' : 'it';
    emit('coins-out', null, { ids: left, coins: `${state.got}/${totalCoins}` }); console.warn(`"win": "${scene.win}" cannot be won as things are: the rules took away ${q} before the player got ${it}, and for 5 s no other coin of the level has been left to take (${state.got}/${totalCoins}). Meant so: let the rules end the level (sim.win()) or choose another "win". Not meant: bring ${it} back, sim.restore('${left[0]}') or sim.spawn a coin with the id "${left[0]}"; then it counts again.`); }; state.totalCoins = totalCoins; state.got = 0;
  const win = (id) => { if (state.status === 'playing') { state.status = 'won'; emit('won', id, { seconds: +(state.frame * DT).toFixed(2) }); } };
  api.win = (text) => { if (state.status === 'playing') { state.note = text; win(text); } }; api.lose = (why) => { if (state.status === 'playing') { state.note = why; state.status = 'lost'; emit('lost', why, { seconds: +(state.frame * DT).toFixed(2) }); } };
  if (scene.camera.first) { const to = scene.camera.look, d = to ? to.map((v, i) => v - api.eye[i]) : [0, 0, -1], l = Math.hypot(...d) || 1; state.aim = d.map((n) => n / l); }
  if (field && scene.land.endless || logic?.area) {
    if (logic?.area && scene.win.includes('all-coins')) throw new Error(`${scene.logic}: with area() there is always another coin, so scene.win cannot be "${scene.win}". Use "win": "none" or "goal", or call sim.win() in tick().`);
    areas = createAreas({ scene, logic, field: scene.land?.endless ? field : null, ground: field, sim: () => api, files, world, RAPIER, byCollider, quat: yawQuat, add, despawn: (id) => api.despawn(id), part: (box) => walkers.part(box), quiet: (f) => { still = true; try { f(); } finally { still = false; } } }); areas.begin(feet()); state.totalCoins = 0;
  }
  if (scene.strips.some((s) => s.endless)) { roads = createRoads({ scene, world, RAPIER, byCollider, part: (box) => walkers.part(box) }); roads?.step(feet(), true); }
  for (const t of scene.things) if (t.join) for (const j of t.join) joints.join(t.id, j);
  world.step(); // builds the query structures so frame 1 can already collide
  if (scene.online && link) api.net = link(api);
  try { api.begun = structuredClone(save); } catch { api.begun = null; } /* the save as it was before start(): what a record of this game begins from */
  try { logic?.start?.(api); if (P.drive) drive(P.drive); track?.step(0); } catch (e) { /* a game that cannot begin holds nothing: its world and line go, the first error stays */ try { api.net?.close?.(); } catch {} try { world.free(); } catch {} throw e; }
  return api;
}

/** "right 60; right+jump 20; wait 30" -> [{ x, z, jump }, ...] one entry per frame. After "look <id>" or "look x,y,z" forward means towards it. */
export function parseInputs(text, keys = {}) {
  const frames = [], KEYS = { right: ['x', 1], left: ['x', -1], back: ['z', 1], forward: ['z', -1], jump: ['jump', true], action: ['action', true], wait: null }; for (const k in keys) KEYS[k.toLowerCase()] = [k, true]; let look = null; // "restart" = the R key, "choose 2" = the answer to sim.ask
  for (const raw of text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) {
    const l = /^look\s+(\S+)$/i.exec(raw); const md = /^mood(?:\s+(\S+))?$/i.exec(raw); if (md) { frames.push({ mood: md[1]?.split('+') ?? [], ...(look ? { look: 'ahead' } : {}) }); continue; } if (l) { const p = l[1].split(',').map(Number); look = p.length === 3 && p.every(Number.isFinite) ? p : l[1]; frames.push({ look }); continue; }
    if (/^restart$/i.test(raw)) { frames.push({ restart: true }); look = null; continue; }
    const c = /^choose(?:\s+(\d+))?$/i.exec(raw); if (c) { frames.push({ choose: c[1] === undefined ? true : +c[1] }); continue; }
    const m = /^([a-z]\w*(?:\+[a-z]\w*)*)(?:\s+(\d+))?$/i.exec(raw); /* own keys may be dash2 or dash_alt, as scene.keys allows */
    if (!m) throw new Error(`input "${raw}": write "<keys> <frames>", e.g. "right+jump 20", "look <id>", "choose 2", "mood <name>" or "restart".`);
    const one = {};
    for (const k of m[1].toLowerCase().split('+')) { if (!(k in KEYS)) throw new Error(`input "${raw}": unknown key "${k}". Keys: ${Object.keys(KEYS).join(', ')}.`); if (KEYS[k]) one[KEYS[k][0]] = KEYS[k][1]; }
    for (let i = 0; i < Number(m[2] ?? 1); i++) frames.push(look ? { ...one, look: 'ahead' } : one);
  }
  return frames;
}
