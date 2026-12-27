import * as THREE from 'three';
import RAPIER from 'rapier';
import { FLOOR, buildScenery, makeBlocks, makePlayer, makeBall } from './scenery.js';

await RAPIER.init();
const $ = id => document.getElementById(id);
const DT = 1 / 60, G = 20, SPEED = 6, JUMP = Math.sqrt(2 * G * 1.8) + G * DT / 2;
const RADIUS = 0.35, HALF = 0.4, FEET = RADIUS + HALF, GOAL = 20, MAX_BALLS = 12;
const COLORS = [0xef5b4c, 0xff9a3c, 0xffce45, 0x5cc48d, 0x3fa7dd];

// ---- rendering
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, 1, 0.1, 400);
const resize = () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); };
addEventListener('resize', resize); resize();
const scenery = buildScenery(scene, renderer);

// ---- physics
const world = new RAPIER.World({ x: 0, y: -G, z: 0 });
world.timestep = DT;
world.createCollider(RAPIER.ColliderDesc.cuboid(FLOOR.w / 2, 0.5, FLOOR.d / 2).setTranslation(FLOOR.x, -0.5, 0).setFriction(0.7));

// A physics body plus its last two poses, so drawing can interpolate between steps
class Actor {
  constructor(body) { this.body = body; this.p0 = new THREE.Vector3(); this.p1 = new THREE.Vector3(); this.q0 = new THREE.Quaternion(); this.q1 = new THREE.Quaternion(); this.snap(); }
  snap() { this.read(); this.p0.copy(this.p1); this.q0.copy(this.q1); }
  read() { this.p0.copy(this.p1); this.q0.copy(this.q1); this.p1.copy(this.body.translation()); this.q1.copy(this.body.rotation()); }
  pose(a, p, q) { p.lerpVectors(this.p0, this.p1, a); q?.slerpQuaternions(this.q0, this.q1, a); }
}
function reset(actor, p) {
  const b = actor.body, zero = { x: 0, y: 0, z: 0 };
  b.setEnabled(true); b.setTranslation(p, true); b.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); b.setLinvel(zero, true); b.setAngvel(zero, true);
  actor.snap();
}

const blockMesh = makeBlocks(30); scene.add(blockMesh);
const blocks = [];
for (let row = 0; row < 5; row++) for (let col = 0; col < 6; col++) {
  const home = new THREE.Vector3(8, row + 0.5, (col - 2.5) * 1.002);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(home.x, home.y, home.z).setAngularDamping(0.2));
  world.createCollider(RAPIER.ColliderDesc.cuboid(0.5, 0.5, 0.5).setMass(1).setFriction(0.55).setRestitution(0.05), body);
  const b = new Actor(body); b.home = home; b.down = false;
  blockMesh.setColorAt(blocks.length, new THREE.Color(COLORS[(row + col) % 5]));
  blocks.push(b);
}

const player = new Actor(world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, FEET, 0).lockRotations().setCanSleep(false).setCcdEnabled(true)));
const playerCollider = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, RADIUS).setMass(9).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setCollisionGroups(0x0001ffff), player.body);
const playerMesh = makePlayer(); scene.add(playerMesh);
const probe = new RAPIER.Ball(RADIUS * 0.85), bodyShape = new RAPIER.Capsule(HALF, RADIUS * 0.95);
const NOROT = { x: 0, y: 0, z: 0, w: 1 };

// ---- state
const balls = [], keys = new Set(), pressed = new Set(), face = new THREE.Vector3(1, 0, 0);
let count = 0, won = false, time = 0, throwAt = 0, groundedAt = -1, jumpAt = -1, yaw = 0;

function spawnPlayer() {
  let y = FEET; // stand on top of whatever may lie on the start mark
  while (y < 12 && world.intersectionWithShape({ x: 0, y: y + 0.03, z: 0 }, NOROT, bodyShape, undefined, undefined, undefined, player.body)) y += 0.25;
  reset(player, { x: 0, y, z: 0 }); face.set(1, 0, 0); groundedAt = jumpAt = -1;
}
function dropBall(i) { const [b] = balls.splice(i, 1); world.removeRigidBody(b.body); scene.remove(b.mesh); }
function restart() {
  while (balls.length) dropBall(0);
  for (const b of blocks) { reset(b, b.home); b.down = false; b.body.sleep(); }
  spawnPlayer(); count = 0; won = false; throwAt = 0; confetti.visible = false; showCount(); $('win').classList.remove('on');
}
function showCount() {
  $('count').textContent = `倒下 ${count}/30`; $('fill').style.width = `${count / 30 * 100}%`;
  $('count').classList.remove('pop'); if (count) { void $('count').offsetWidth; $('count').classList.add('pop'); }
}

function throwBall() {
  if (time < throwAt) return;
  throwAt = time + 0.3;
  if (balls.length >= MAX_BALLS) dropBall(0);
  // Starts inside the player (and ignores them until clear) so it can never appear inside a block
  const p = player.body.translation(), up = 5.4, flat = Math.sqrt(400 - up * up);
  const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + 0.2, p.z).setLinvel(face.x * flat, up, face.z * flat).setAngvel({ x: face.z * 12, y: 0, z: -face.x * 12 }).setCcdEnabled(true).setAngularDamping(0.6));
  const collider = world.createCollider(RAPIER.ColliderDesc.ball(0.3).setMass(3).setFriction(0.6).setRestitution(0.25).setCollisionGroups(0x0002fffe), body);
  const b = new Actor(body); b.collider = collider; b.fresh = true; b.mesh = makeBall(); scene.add(b.mesh); balls.push(b);
}

// ---- input
const MOVE = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (MOVE[e.code] || e.code === 'Space') e.preventDefault(); if (!e.repeat) { keys.add(e.code); pressed.add(e.code); } });
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('pointerdown', e => { if (e.button === 0) { keys.add('Mouse'); pressed.add('Mouse'); } });
addEventListener('pointerup', () => keys.delete('Mouse'));
addEventListener('blur', () => keys.clear());

// ---- one fixed step
const approach = (v, to, d) => v + Math.max(-d, Math.min(d, to - v));
function step() {
  time += DT;
  const on = k => keys.has(k) || pressed.has(k);
  if (pressed.has('KeyR')) restart();
  let mx = 0, mz = 0;
  for (const k in MOVE) if (on(k)) { mx += MOVE[k][0]; mz += MOVE[k][1]; }
  mx = Math.sign(mx); mz = Math.sign(mz);
  const len = Math.hypot(mx, mz) || 1;
  if (mx || mz) face.set(mx / len, 0, mz / len);
  if (on('KeyF') || on('Mouse')) throwBall();
  if (pressed.has('Space')) jumpAt = time;
  pressed.clear();

  const p = player.body.translation(), v = player.body.linvel();
  const hit = world.castShape(p, NOROT, { x: 0, y: -1, z: 0 }, probe, 0, FEET - RADIUS * 0.85 + 0.06, true, undefined, undefined, undefined, player.body);
  if (hit && v.y < 2) groundedAt = time;
  const grounded = time - groundedAt < 0.09, acc = (grounded ? 60 : 35) * DT;
  let vy = v.y;
  if (grounded && time - jumpAt < 0.12) { vy = JUMP; groundedAt = jumpAt = -1; }
  player.body.setLinvel({ x: approach(v.x, mx / len * SPEED, acc), y: vy, z: approach(v.z, mz / len * SPEED, acc) }, true);

  world.step();

  player.read();
  if (player.p1.y < -7) spawnPlayer();
  let n = 0;
  for (const b of blocks) {
    if (b.body.isEnabled()) { b.read(); if (b.p1.y < -30) b.body.setEnabled(false); }
    if (!b.down && b.p1.distanceToSquared(b.home) > 1) b.down = true;
    n += b.down;
  }
  for (let i = balls.length; i--;) {
    const b = balls[i]; b.read();
    if (b.fresh && b.p1.distanceToSquared(player.p1) > 1) { b.fresh = false; b.collider.setCollisionGroups(0x0002ffff); }
    if (b.p1.y < -30) dropBall(i);
  }
  if (n !== count) { count = n; showCount(); }
  if (!won && count >= GOAL) { won = true; $('win').classList.add('on'); burst(); }
}

// ---- confetti on winning
const CONF = 160, bits = [];
const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.16, 0.1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), CONF);
confetti.frustumCulled = false; confetti.visible = false; scene.add(confetti);
for (let i = 0; i < CONF; i++) { confetti.setColorAt(i, new THREE.Color(COLORS[i % 5])); bits.push({ p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), s: 0 }); }
function burst() {
  confetti.visible = true;
  for (const b of bits) { b.p.copy(player.p1).add(new THREE.Vector3((Math.random() - 0.5) * 3, 1, (Math.random() - 0.5) * 2)); b.v.set((Math.random() - 0.5) * 9, 6 + Math.random() * 7, (Math.random() - 0.5) * 7); b.s = 4 + Math.random() * 8; }
}

// ---- frame
const M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const follow = new THREE.Vector3(0, FEET, 0), OFFSET = new THREE.Vector3(2.2, 5.4, 10.6), LOOK = new THREE.Vector3(2.2, 0.9, 0);
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(Math.max(now - last, 0) / 1000, 0.1); last = now; acc += dt;
  while (acc >= DT) { step(); acc -= DT; }
  const a = acc / DT;
  blocks.forEach((b, i) => { b.pose(a, P, Q); blockMesh.setMatrixAt(i, M.compose(P, Q, ONE)); });
  blockMesh.instanceMatrix.needsUpdate = true;
  for (const b of balls) b.pose(a, b.mesh.position, b.mesh.quaternion);
  player.pose(a, playerMesh.position);
  const want = Math.atan2(-face.z, face.x);
  yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * (1 - Math.exp(-18 * dt)); playerMesh.rotation.y = yaw;

  P.copy(playerMesh.position); P.y = Math.max(P.y, -1);
  follow.x += (P.x - follow.x) * (1 - Math.exp(-9 * dt)); follow.z += (P.z - follow.z) * (1 - Math.exp(-9 * dt)); follow.y += (P.y - follow.y) * (1 - Math.exp(-5 * dt));
  camera.position.copy(follow).add(OFFSET); camera.lookAt(P.copy(follow).add(LOOK));

  if (confetti.visible) {
    bits.forEach((b, i) => { b.v.y -= 9 * dt; b.v.multiplyScalar(1 - 1.1 * dt); b.p.addScaledVector(b.v, dt); b.r.x += b.s * dt; b.r.y += b.s * 0.6 * dt; confetti.setMatrixAt(i, M.compose(b.p, Q.setFromEuler(b.r), ONE)); });
    confetti.instanceMatrix.needsUpdate = true;
    if (bits.every(b => b.p.y < -8)) confetti.visible = false;
  }
  scenery.update(now / 1000);
  renderer.render(scene, camera);
}
// Draw one ball and the confetti once now, so their first use does not stutter
{ const b = makeBall(); b.position.set(0, 1, 0); scene.add(b); confetti.visible = true; camera.position.copy(OFFSET); camera.lookAt(LOOK); renderer.render(scene, camera); scene.remove(b); }
restart();
window.game = () => { const p = player.body.translation(); return { x: p.x, y: p.y - FEET, z: p.z, won, count, balls: balls.length }; };
renderer.setAnimationLoop(frame);
