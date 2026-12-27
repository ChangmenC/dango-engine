import * as THREE from 'three';
import RAPIER from 'rapier';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeSky, dressSea, makeRevealing, makeHero, reveal } from './world.js';

const START = [-18.5, 1.2, 0], SPEED = 6, G = 24, JUMP = Math.sqrt(2 * G * 1.8), DT = 1 / 60;
const RAD = 0.33, HALF = 0.42, MID = RAD + HALF, DEEP = -1.2;   // capsule 1.5 m tall
const $ = (q) => document.querySelector(q);

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.06;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(52, 1, 0.1, 700);
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(640, 360), 0.2, 0.45, 1.15));
composer.addPass(new OutputPass());
const resize = () => { renderer.setSize(innerWidth, innerHeight); composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();

const [gltf] = await Promise.all([new GLTFLoader().loadAsync('island.glb'), RAPIER.init()]);
const sky = makeSky(scene, renderer);
scene.add(gltf.scene); gltf.scene.updateMatrixWorld(true);

// ---- level: object names decide what each object is ----
const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
const coins = [], crates = [], crateOf = new Map(), ground = []; let sea, goal, land;
const parts = (o) => { const a = []; o.traverse((m) => m.isMesh && a.push(m)); return a; };
function points(o, local) {            // vertices + indices of every part, in world space or the object's own
  const v = [], idx = [], p = new THREE.Vector3(), inv = o.matrixWorld.clone().invert(), scl = o.getWorldScale(new THREE.Vector3());
  for (const m of parts(o)) {
    const a = m.geometry.attributes.position, base = v.length / 3, ix = m.geometry.index;
    for (let i = 0; i < a.count; i++) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); if (local) p.applyMatrix4(inv).multiply(scl); v.push(p.x, p.y, p.z); }
    for (let i = 0, n = ix ? ix.count : a.count; i < n; i++) idx.push(base + (ix ? ix.getX(i) : i));
  }
  return [new Float32Array(v), new Uint32Array(idx)];
}
for (const o of [...gltf.scene.children]) {
  const kind = o.name.split('-').pop();
  for (const m of parts(o)) { m.castShadow = m.receiveShadow = true; m.material.emissiveIntensity = Math.min(m.material.emissiveIntensity, 1.6); }
  if (kind === 'col') {
    const c = world.createCollider(RAPIER.ColliderDesc.trimesh(...points(o), RAPIER.TriMeshFlags.FIX_INTERNAL_EDGES).setFriction(0.8)); if (o.name.startsWith('Island')) { ground.push(...parts(o)); land = c; }
  } else if (kind === 'hull') {
    world.createCollider(RAPIER.ColliderDesc.convexHull(points(o)[0]).setFriction(0.8));
  } else if (kind === 'rigid') {
    const p = o.position, q = o.quaternion;
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q).setLinearDamping(0.4).setAngularDamping(0.8).setCcdEnabled(true));
    const col = world.createCollider(RAPIER.ColliderDesc.convexHull(points(o, true)[0]).setMass(2).setFriction(0.55), body);
    const c = { o, body, p0: p.clone(), q0: q.clone(), pp: p.clone(), pq: q.clone() }; crates.push(c); crateOf.set(col.handle, c);
  } else if (kind === 'coin') coins.push({ o, y: o.position.y, q: o.quaternion.clone(), got: false, t: 0 });
  else if (kind === 'goal') { goal = o; goal.q0 = o.quaternion.clone(); }
  else if (kind === 'water') sea = parts(o)[0];
  if (/^(Leaves|Trunks|Lighthouse)/.test(o.name)) for (const m of parts(o)) makeRevealing(m, o.name.startsWith('Leaves'));
}
const water = dressSea(sea, ground, renderer);
const goalInv = goal.matrixWorld.clone().invert();
const glow = new THREE.PointLight('#5cffa0', 5, 7, 1.8); glow.position.copy(goal.position); scene.add(glow);

// ---- player ----
const hero = makeHero(); scene.add(hero.group);
const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
const capsule = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RAD), body);
const kcc = world.createCharacterController(0.02);
kcc.setMaxSlopeClimbAngle(50 * Math.PI / 180); kcc.setMinSlopeSlideAngle(55 * Math.PI / 180); kcc.enableAutostep(0.35, 0.15, false); kcc.setSlideEnabled(true);
const P = { pos: new THREE.Vector3(), prev: new THREE.Vector3(), v: new THREE.Vector3(), ground: false, air: 0, buf: 0, yaw: Math.PI / 2, stride: 0, squash: 0 };
let count = 0, won = false, time = 0, clock = 0, winTime = 0;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

const keys = new Set(), MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', (e) => { if (MOVE[e.code] || e.code === 'Space') e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code === 'Space') P.buf = 0.12; if (e.code === 'KeyR') restart(); });
addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

let toastT; const toast = (s) => { const t = $('#toast'); t.textContent = s; t.style.opacity = 1; clearTimeout(toastT); toastT = setTimeout(() => t.style.opacity = 0, 1600); };
const hud = () => { $('#coins span').textContent = `金币 ${count}/${coins.length}`; };
function spawn() {
  P.pos.set(...START); P.prev.copy(P.pos); P.v.set(0, 0, 0); P.yaw = Math.PI / 2; P.ground = false; P.air = 1;
  body.setTranslation({ x: START[0], y: START[1] + MID, z: START[2] }, true); body.setNextKinematicTranslation({ x: START[0], y: START[1] + MID, z: START[2] });
  camGoal(P.pos); camPos.copy(tmpA); camLook.copy(tmpB);
}
function resetCrate(c) { c.body.setTranslation(c.p0, true); c.body.setRotation(c.q0, true); c.body.setLinvel({ x: 0, y: 0, z: 0 }, true); c.body.setAngvel({ x: 0, y: 0, z: 0 }, true); c.pp.copy(c.p0); c.pq.copy(c.q0); }
function restart() { count = 0; won = false; clock = 0; for (const c of coins) { c.got = false; c.t = 0; c.o.visible = true; } crates.forEach(resetCrate); $('#win').classList.remove('on'); hud(); spawn(); }
const tmpA = new THREE.Vector3(), tmpB = new THREE.Vector3(), tmpC = new THREE.Vector3(), tq = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
let lift = 0;   // the camera climbs when the hill itself hides the player
const hillHides = (p) => land.castRay(new RAPIER.Ray({ x: p.x, y: p.y + 1.1, z: p.z }, { x: 0, y: 3.8, z: 10 }), 1, true) >= 0;
function camGoal(p) { tmpA.set(p.x, p.y + 4.9 + lift, p.z + 10 - lift * 0.55); tmpB.set(p.x, p.y + 1.75, p.z); }

function step() {
  P.prev.copy(P.pos); for (const c of crates) { c.pp.copy(c.body.translation()); c.pq.copy(c.body.rotation()); }
  let mx = 0, mz = 0; for (const k of keys) if (MOVE[k]) { mx += MOVE[k][0]; mz += MOVE[k][1]; }
  mx = Math.sign(mx); mz = Math.sign(mz); const l = Math.hypot(mx, mz) || 1; mx /= l; mz /= l;
  const wade = P.pos.y < -0.35 ? 0.6 : 1, acc = (P.ground ? 60 : 32) * DT;
  const dx = mx * SPEED * wade - P.v.x, dz = mz * SPEED * wade - P.v.z, d = Math.hypot(dx, dz), k = d > acc ? acc / d : 1;
  P.v.x += dx * k; P.v.z += dz * k;
  P.buf -= DT; P.air = P.ground ? 0 : P.air + DT;
  if (P.buf > 0 && P.air < 0.1) { P.v.y = JUMP; P.buf = 0; P.air = 1; P.ground = false; P.squash = -0.16; }
  const rising = P.v.y > 0;
  if (P.ground && !rising) { P.v.y = -1; kcc.enableSnapToGround(0.3); } else kcc.disableSnapToGround();
  const move = { x: P.v.x * DT, y: P.v.y * DT - 0.5 * G * DT * DT, z: P.v.z * DT };
  kcc.computeColliderMovement(capsule, move);
  const m = kcc.computedMovement(), was = P.ground, fall = P.v.y;
  P.ground = kcc.computedGrounded() && !rising;
  if (P.ground) { P.v.y = 0; if (!was && fall < -4) P.squash = Math.min(0.24, -fall * 0.02); }
  else { P.v.y -= G * DT; if (rising && m.y < move.y * 0.3) P.v.y = Math.min(P.v.y, 0); }
  // crates: shove what we run into, at a walking pace
  for (let i = 0; i < kcc.numComputedCollisions(); i++) {
    const c = kcc.computedCollision(i), crate = c?.collider && crateOf.get(c.collider.handle); if (!crate) continue;
    let nx = c.normal1.x, nz = c.normal1.z; const h = Math.hypot(nx, nz); if (h < 0.6) continue; nx /= h; nz /= h;
    if (nx * mx + nz * mz < 0) { nx = -nx; nz = -nz; }
    const want = (nx * mx + nz * mz) * SPEED * 0.6, lv = crate.body.linvel(), need = want - (lv.x * nx + lv.z * nz);
    if (need > 0) { const t = crate.body.translation(), j = need * 2 * 0.6; crate.body.applyImpulseAtPoint({ x: nx * j, y: 0, z: nz * j }, { x: t.x, y: t.y - 0.1, z: t.z }, true); }
  }
  P.pos.x += m.x; P.pos.y += m.y; P.pos.z += m.z;
  // speed really achieved, so walls stop us instead of storing speed
  const sx = m.x / DT, sz = m.z / DT; if (Math.hypot(sx, sz) < Math.hypot(P.v.x, P.v.z) * 0.6) { P.v.x = sx; P.v.z = sz; }
  body.setNextKinematicTranslation({ x: P.pos.x, y: P.pos.y + MID, z: P.pos.z });
  world.step();

  for (const c of crates) if (c.body.translation().y < -2.5) resetCrate(c);
  if (P.pos.y < DEEP) { spawn(); toast('水太深了，回到码头'); return; }
  for (const c of coins) if (!c.got && c.o.position.distanceToSquared(tmpC.set(P.pos.x, THREE.MathUtils.clamp(c.o.position.y, P.pos.y + 0.2, P.pos.y + 1.4), P.pos.z)) < 0.75 * 0.75) {
    c.got = true; count++; burst(c.o.position, '#ffd65a', 16); hud(); const e = $('#coins'); e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop');
  }
  if (!won) {
    clock += DT; tmpC.set(P.pos.x, P.pos.y + MID, P.pos.z).applyMatrix4(goalInv);   // ring axis = its local y
    if (Math.abs(tmpC.y) < 0.45 && Math.hypot(tmpC.x, tmpC.z) < 1.4) { won = true; winTime = time; burst(goal.position, '#8dffbd', 70); $('#win p').textContent = `金币 ${count}/${coins.length}　用时 ${clock.toFixed(1)} 秒　按 R 再玩一次`; $('#win').classList.add('on'); }
  }
}

// ---- little sparks ----
const N = 160, sparks = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.07), new THREE.MeshBasicMaterial({ toneMapped: false }), N), sp = Array.from({ length: N }, () => ({ p: new THREE.Vector3(0, -99, 0), v: new THREE.Vector3(), t: 0 })); let sn = 0;
sparks.frustumCulled = false; for (let i = 0; i < N; i++) sparks.setColorAt(i, new THREE.Color(1, 1, 1)); scene.add(sparks);
function burst(p, color, n) { const c = new THREE.Color(color).multiplyScalar(1.6); while (n--) { const i = sn++ % N, s = sp[i], a = Math.random() * 6.283, r = 1 + Math.random() * 2.2; s.p.copy(p); s.v.set(Math.cos(a) * r, 1.5 + Math.random() * 3.5, Math.sin(a) * r); s.t = 0.6 + Math.random() * 0.5; sparks.setColorAt(i, c); } sparks.instanceColor.needsUpdate = true; }

const mtx = new THREE.Matrix4(), pos = new THREE.Vector3(), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
function draw(a, dt) {
  time += dt; pos.lerpVectors(P.prev, P.pos, a);
  const speed = Math.hypot(P.v.x, P.v.z), g = hero.group;
  if (speed > 0.6) { const w = Math.atan2(P.v.x, P.v.z); P.yaw += Math.atan2(Math.sin(w - P.yaw), Math.cos(w - P.yaw)) * (1 - Math.exp(-14 * dt)); }
  P.stride += speed * dt * 2.1; P.squash = damp(P.squash, 0, 9, dt);
  g.position.copy(pos); g.position.y -= 0.02; g.rotation.y = P.yaw;
  const run = Math.min(speed / SPEED, 1), sw = Math.sin(P.stride) * run, air = P.ground || P.air < 0.08 ? 0 : 1;
  hero.body.scale.set(1 + P.squash * 0.6, 1 - P.squash, 1 + P.squash * 0.6);
  hero.body.position.y = air ? 0 : Math.abs(Math.cos(P.stride)) * 0.07 * run + Math.sin(time * 2.4) * 0.012 * (1 - run); hero.body.rotation.x = damp(hero.body.rotation.x, run * 0.16, 12, dt);
  for (const [arm, leg, s] of hero.limbs) { arm.rotation.x = air ? -0.5 : -sw * s * 0.95; arm.rotation.z = damp(arm.rotation.z, s * (air ? 1.5 : 0.35), 14, dt); leg.rotation.x = air ? 0.5 * s : sw * s * 0.95; }
  for (const c of crates) { c.o.position.copy(c.pp).lerp(c.body.translation(), a); c.o.quaternion.copy(c.pq).slerp(tq.copy(c.body.rotation()), a); }
  coins.forEach((c, i) => {
    if (c.got) { c.t += dt; if (c.t > 0.35) { c.o.visible = false; c.o.scale.setScalar(1); return; } c.o.scale.setScalar(1 - c.t / 0.35); }
    c.o.position.y = c.y + Math.sin(time * 2 + i) * 0.07 + c.t * 3; c.o.quaternion.setFromAxisAngle(UP, time * 2.2 + i * 0.7).multiply(c.q);
  });
  const pulse = 1 + Math.sin(time * 2.6) * 0.035 + (won ? Math.exp(-(time - winTime) * 3) * 0.5 : 0); goal.scale.setScalar(pulse); glow.intensity = 5 * pulse;
  sp.forEach((s, i) => { s.t -= dt; if (s.t > 0) { s.v.y -= 9 * dt; s.p.addScaledVector(s.v, dt); } const k = Math.max(s.t, 0); mtx.makeScale(k, k, k).setPosition(s.p); sparks.setMatrixAt(i, mtx); }); sparks.instanceMatrix.needsUpdate = true;
  lift = damp(lift, hillHides(pos) ? 5.5 : 0, 3, dt); camGoal(pos); const kx = 1 - Math.exp(-9 * dt), ky = 1 - Math.exp(-6 * dt);
  for (const [v, t] of [[camPos, tmpA], [camLook, tmpB]]) { v.x += (t.x - v.x) * kx; v.z += (t.z - v.z) * kx; v.y += (t.y - v.y) * ky; }
  camera.position.copy(camPos); camera.lookAt(camLook); sky.dome.position.copy(camPos); sky.time.value = water.time.value = reveal.swayT.value = time;
  reveal.eye.value.copy(camPos); reveal.who.value.set(pos.x, pos.y + 0.8, pos.z); water.feet.value.set(pos.x, pos.z, pos.y < 0 && pos.y > -1.5 ? 1 : 0, 0);
  composer.render(dt);
}
window.game = () => ({ x: P.pos.x, y: P.pos.y, z: P.pos.z, won, count });
restart(); draw(1, 0);
$('#load').style.opacity = 0;
let last = performance.now(), acc = 0;
renderer.setAnimationLoop(() => { const now = performance.now(), dt = Math.min((now - last) / 1000, 0.1); last = now; acc += dt; while (acc >= DT) { step(); acc -= DT; } draw(acc / DT, dt); });
