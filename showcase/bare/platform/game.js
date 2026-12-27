// Rules, physics and camera. Physics runs at a fixed 60 Hz; rendering interpolates between the last two steps.
import * as THREE from 'three';
import RAPIER from 'rapier';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as art from './art.js';

const DT = 1 / 60, G = 22, SPEED = 6, JUMP = Math.sqrt(2 * G * 1.8) - G * DT / 2, R = .35, HALF = .4, SKIN = .02, SPRING_V = 16.6;
const START = [0, 0, 0], CHECK = [16.5, 0, 0], L1 = 4, L2 = 9, SPIKE = [20, 22], LIFT = { x: 27.45, w: 2.8, lo: .14, hi: L1 }, SPRING_X = 33, GOAL_X = 43;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t), $ = id => document.getElementById(id);

// ---------- renderer ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.0; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(48, 1, .1, 400);
art.makeSky(scene, renderer);
const sun = new THREE.DirectionalLight('#fff0d2', 3.1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 3; sun.shadow.normalBias = .035; sun.shadow.bias = -.0003;
const sc = sun.shadow.camera; sc.left = sc.bottom = -21; sc.right = sc.top = 21; sc.near = 1; sc.far = 90; scene.add(sun, sun.target);
scene.add(new THREE.HemisphereLight('#cfeaff', '#7fb08a', .75));
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
composer.addPass(new RenderPass(scene, camera)); const bloom = new UnrealBloomPass(new THREE.Vector2(640, 360), .16, .4, 1.0); composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { const w = innerWidth, h = innerHeight, p = Math.min(devicePixelRatio, 1.5); renderer.setPixelRatio(p); renderer.setSize(w, h); composer.setPixelRatio(p); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener('resize', resize); resize();

// ---------- world ----------
await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -G, z: 0 }); world.timestep = DT;
const fixed = (x, y, z, hx, hy, hz) => world.createCollider(RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z));
function ground(x0, x1, top, straight, deep) { fixed((x0 + x1) / 2, top - (straight + .3) / 2, 0, (x1 - x0) / 2, (straight + .3) / 2, 3); art.island(scene, { x0, x1, top, straight, deep }); }
ground(-4, 5, 0, 1.4, 5); ground(14, 29, 0, 1.6, 6); ground(29, 36.5, L1, 5, 5); ground(36.5, 47, L2, 10, 6);
function tree(x, y, z, s) { art.trees.push([x, y, z, s]); world.createCollider(RAPIER.ColliderDesc.cylinder(.65 * s, .16 * s).setTranslation(x, y + .65 * s, z)); }
tree(-2.8, 0, -2, 1.25); tree(2.9, 0, -2.3, 1); tree(18.6, 0, -2.25, 1.2); tree(24.3, 0, -2.2, 1.05); tree(30.2, L1, -2.2, 1.1); tree(35.4, L1, -2.3, 1); tree(37.6, L2, -2.2, 1.15); tree(46, L2, -2.2, 1.2);
art.farIslands(scene); art.dressing(scene, [[-4, 5, 0], [14, 19.8, 0], [22.2, 25.9, 0], [29, 36.5, L1], [36.5, 41, L2], [45, 47, L2]]);
const tiles = []; for (const [a, b, y] of [[-1.2, 4.7, 0], [14.6, 19.6, 0], [22.8, 25.6, 0], [29.7, 31.4, L1], [35, 36.2, L1], [37.2, 41, L2]]) for (let x = a; x <= b; x += 1.02) tiles.push([x, y]); art.pathTiles(scene, tiles);
art.sign(scene, 1.3, 0, -1.7); art.sign(scene, 23, 0, -1.6); art.sign(scene, 31.6, L1, -1.7);
art.spikes(scene, ...SPIKE); art.rail(scene, 5.3, 13.7, -.35);
const tickSea = art.makeSea(scene), tickCloud = art.makeClouds(scene), tickFlag = art.flag(scene, CHECK[0], -1.7), tickLift = art.liftFrame(scene, LIFT.x - LIFT.w / 2, LIFT.x + LIFT.w / 2, L1), tickGoal = art.goal(scene, GOAL_X, L2), setSpring = art.spring(scene, SPRING_X, L1);
fixed(CHECK[0], 1.4, -1.7, .1, 1.4, .1); for (const s of [-1, 1]) { fixed(GOAL_X + s * 1.75, L2 + 1.5, -.7, .15, 1.5, .15); fixed(LIFT.x + s * 1.3, 2.8, -1.95, .11, 2.8, .11); }
for (const [r, h] of [[1.5, .1], [1.15, .18]]) world.createCollider(RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(GOAL_X, L2 + h / 2, 0));
world.createCollider(RAPIER.ColliderDesc.cylinder(.13, .9).setTranslation(SPRING_X, L1 + .13, 0));

// Kinematic movers: `p` is this step's position, `q` the previous one, both of the top surface centre.
function mover(x, y, w, h, d, mesh) { const body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, y - h / 2, 0)), col = world.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2), body); return { body, col, mesh, h, w, d, p: new THREE.Vector3(x, y, 0), q: new THREE.Vector3(x, y, 0) }; }
const slider = mover(6.8, 0, 3, .36, 3, art.platform(scene, 3, .36, 3, '#2f7fd0', '#6fe3ff')), tickJet = art.thrusters(slider.mesh, 3, .36);
const lift = mover(LIFT.x, LIFT.lo, LIFT.w, .14, 3.2, art.platform(scene, LIFT.w, .14, 3.2, '#f0a92b', '#ffe27a')); Object.assign(lift, { u: 0, v: 0, hold: 0 });
const movers = [slider, lift];

const props = [];
function prop(x, y, z, desc, mesh, density) { const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setLinearDamping(.3).setAngularDamping(.5)); world.createCollider(desc.setDensity(density).setFriction(.7), b); props.push({ b, mesh, home: [x, y, z], p: new THREE.Vector3(x, y, z), q: new THREE.Vector3(x, y, z), r: new THREE.Quaternion(), s: new THREE.Quaternion() }); }
const crateAt = (x, y, z, s) => prop(x, y, z, RAPIER.ColliderDesc.cuboid(s / 2, s / 2, s / 2), art.crate(scene, s), .5);
crateAt(-2.2, .36, 1.7, .7); crateAt(-1.35, .36, 1.75, .7); crateAt(-1.8, 1.07, 1.7, .7); prop(2.2, .36, 1.8, RAPIER.ColliderDesc.ball(.35).setRestitution(.6), art.ball(scene, .35), .25);

const coins = [[2.6, 1], [9.5, 1.15], [21, 2.15], [LIFT.x, 3], [33.7, 7.6], [40.2, L2 + 1]].map(([x, y]) => ({ x, y, got: false, g: art.coin(scene, x, y) }));
const hero = art.hero(scene), fx = art.particles(scene);

// ---------- player ----------
const pBody = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, HALF + R + SKIN, 0)), pCol = world.createCollider(RAPIER.ColliderDesc.capsule(HALF, R), pBody);
const kcc = world.createCharacterController(SKIN); kcc.enableAutostep(.32, .2, false); kcc.setMaxSlopeClimbAngle(.9); kcc.setMinSlopeSlideAngle(.9); kcc.setApplyImpulsesToDynamicBodies(true); kcc.setCharacterMass(12);
const probe = new RAPIER.Ball(R * .8), NOROT = { x: 0, y: 0, z: 0, w: 1 };
const P = { p: new THREE.Vector3(), q: new THREE.Vector3(), vx: 0, vy: 0, vz: 0, cx: 0, grounded: false, on: null, coyote: 0, buffer: 0, face: Math.PI / 2, step: 0 }; // p = feet
let won = false, count = 0, checkpoint = false, time = 0, started = false, deaths = 0, springT = 9, tick = 0;

function place([x, y, z]) { P.p.set(x, y, z); P.q.copy(P.p); P.vx = P.vy = P.vz = P.cx = P.step = 0; P.on = null; P.coyote = P.buffer = 0; pBody.setTranslation({ x, y: y + R + HALF + SKIN, z }, true); }
function respawn(why) { deaths++; fx.burst(P.p.x, P.p.y + .7, P.p.z, 16, ['#ff7d3b', '#fff6ea', '#22364f'], { sp: 4, up: 5 }); place(checkpoint ? CHECK : START); flash(); toast(why + (checkpoint ? '，回到存档点' : '，回到起点')); }
function reset() {
  won = checkpoint = started = false; count = time = deaths = 0; coins.forEach(c => { c.got = false; c.g.visible = true; }); place(START); P.face = Math.PI / 2; lift.u = lift.v = lift.hold = 0; camFocus.set(START[0], START[1], START[2]);
  for (const o of props) { const [x, y, z] = o.home; o.b.setTranslation({ x, y, z }, true); o.b.setRotation(NOROT, true); o.b.setLinvel({ x: 0, y: 0, z: 0 }, true); o.b.setAngvel({ x: 0, y: 0, z: 0 }, true); o.p.set(x, y, z); o.q.copy(o.p); o.r.identity(); o.s.identity(); }
  $('win').classList.remove('on'); hudCoins(); flash();
}

const keys = new Set(); const pressed = (...k) => k.some(c => keys.has(c));
addEventListener('keydown', e => { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; keys.add(e.code); if (e.code === 'Space') P.buffer = .13; if (e.code === 'KeyR') reset(); });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

function moveMovers() {
  for (const m of movers) m.q.copy(m.p);
  slider.p.x = 9.5 - 2.7 * Math.cos(tick * DT * 2 * Math.PI / 6.4);
  lift.hold = P.on === lift ? 1 : Math.max(0, lift.hold - DT);
  const below = g => Math.abs(P.p.x - LIFT.x) < LIFT.w / 2 + R + g && Math.abs(P.p.z) < 1.6 + R + g && P.p.y + 1.5 < lift.p.y + g, under = below(.05); // never crush the player
  let want = lift.hold > 0 ? .5 : -.42; if (under && want < 0 && lift.p.y - lift.h - P.p.y - 1.5 < .25) want = lift.v = 0;
  lift.v += clamp(want - lift.v, -2.5 * DT, 2.5 * DT); lift.u = clamp(lift.u + lift.v * DT, 0, 1); if (lift.u === 0 || lift.u === 1) lift.v = 0;
  lift.p.y = LIFT.lo + (LIFT.hi - LIFT.lo) * ease(lift.u); lift.near = below(.3) && lift.v <= 0 && lift.u < .9 && lift.u > .001; lift.squeeze = lift.near && under;
  for (const m of movers) m.body.setNextKinematicTranslation({ x: m.p.x, y: m.p.y - m.h / 2, z: 0 });
}

function stepPlayer() {
  P.q.copy(P.p);
  let ix = 0, iz = 0; if (!won) { ix = pressed('KeyD', 'ArrowRight') - pressed('KeyA', 'ArrowLeft'); iz = pressed('KeyS', 'ArrowDown') - pressed('KeyW', 'ArrowUp'); }
  const len = Math.hypot(ix, iz) || 1; ix /= len; iz /= len; if (ix || iz || P.buffer > 0) started = true;
  const acc = (P.grounded ? 60 : 38) * DT; P.vx += clamp(ix * SPEED - P.vx, -acc, acc); P.vz += clamp(iz * SPEED - P.vz, -acc, acc); if (lift.near) P.vx = lift.squeeze ? -SPEED : Math.min(P.vx, 0); // a descending lift nudges you out from under it if (ix || iz) P.face = Math.atan2(ix, iz);
  P.coyote = P.grounded ? .1 : P.coyote - DT; P.buffer -= DT;
  if (P.grounded) P.vy = 0; else P.vy = Math.max(-28, P.vy - G * DT);
  let up = false;
  if (P.on) P.cx = (P.on.p.x - P.on.q.x) / DT; else if (P.grounded) P.cx = 0; // keep the platform's speed while airborne
  if (P.buffer > 0 && P.coyote > 0 && !won) { P.vy = JUMP + (P.on ? Math.max(0, (P.on.p.y - P.on.q.y) / DT) : 0); up = true; P.on = null; P.coyote = P.buffer = 0; hero.kick(2.2); fx.burst(P.p.x, P.p.y + .05, P.p.z, 6, ['#fffbe8', '#e9dcc0'], { sp: 2, up: 1, g: 3, size: .09, life: .45 }); }
  if (P.grounded && Math.hypot(P.p.x - SPRING_X, P.p.z) < .95 && P.p.y > L1 + .1 && P.p.y < L1 + .6 && P.vy < SPRING_V) { P.vy = SPRING_V; up = true; springT = 0; P.on = null; P.coyote = 0; hero.kick(4); fx.burst(SPRING_X, L1 + .3, 0, 18, ['#ff5fa2', '#ffffff', '#ffd0e6'], { sp: 5, up: 4 }); }
  const rising = P.vy > 0, cx = P.on ? 0 : P.cx; // when standing on a mover its exact displacement is added below instead
  if (rising) kcc.disableSnapToGround(); else kcc.enableSnapToGround(.25);
  const want = { x: (P.vx + cx) * DT, y: P.grounded && !up ? 0 : P.vy * DT, z: P.vz * DT };
  kcc.computeColliderMovement(pCol, want); const m = kcc.computedMovement(), was = P.grounded, vy = P.vy;
  for (let i = 0; i < kcc.numComputedCollisions(); i++) { const c = kcc.computedCollision(i); if (P.vy > 0 && c.normal1.y < -.6) P.vy = 0; }
  P.p.x += m.x; P.p.y += m.y; P.p.z += m.z; P.grounded = !rising && kcc.computedGrounded();
  // what are we standing on?
  P.on = null; if (P.grounded) { const h = world.castShape({ x: P.p.x, y: P.p.y + SKIN + R, z: P.p.z }, NOROT, { x: 0, y: -1, z: 0 }, probe, 0, .3, true, undefined, undefined, pCol); P.on = movers.find(o => h && o.col.handle === h.collider.handle) ?? null;
    // Rest 1 mm outside the controller's skin on flat ground: at or inside the skin Rapier's controller can refuse to slide.
    if (h && h.normal1.y > .99) { const floor = P.p.y + SKIN + R * .2 - h.time_of_impact; if (Math.abs(P.p.y - floor) < .03) P.p.y = floor + .001; } }
  if (P.on) { P.p.x += P.on.p.x - P.on.q.x; P.p.y += P.on.p.y - P.on.q.y; } else if (was && P.grounded && Math.abs(m.y) > .03) P.step -= m.y; // soften small steps visually
  if (P.grounded && !was && vy < -4) { hero.kick(clamp(vy * .28, -4, 0)); fx.burst(P.p.x, P.p.y + .05, P.p.z, 8, ['#fffbe8', '#e9dcc0'], { sp: 2.6, up: 1.2, g: 3, size: .1, life: .5 }); }
  pBody.setNextKinematicTranslation({ x: P.p.x, y: P.p.y + R + HALF + SKIN, z: P.p.z });
}

function rules() {
  const { x, y, z } = P.p; if (started && !won) time += DT; springT += DT;
  if (!checkpoint && P.grounded && x > CHECK[0] - 1.2 && y < 1) { checkpoint = true; toast('存档点已激活'); fx.burst(CHECK[0], 2.6, -1.7, 24, ['#ff7a2f', '#ffd34d', '#ffffff'], { sp: 4, up: 4 }); }
  for (const c of coins) if (!c.got && Math.hypot(c.x - x, z, c.y - clamp(c.y, y + .3, y + 1.2)) < .8) { c.got = true; c.g.visible = false; count++; hudCoins(); fx.burst(c.x, c.y, 0, 14, ['#ffd34d', '#fff3b0', '#ffb01f'], { sp: 3, up: 4, size: .07 }); }
  if (won) return;
  if (x > SPIKE[0] - .1 && x < SPIKE[1] + .1 && y < .5 && y > -.5) return respawn('被尖刺扎到了');
  if (y < -8) return respawn('掉下去了');
  if (y > L2 - .5 && Math.hypot(x - GOAL_X, z) < 1.3 && y < L2 + 2.4) {
    won = true; P.face = 0; $('stat').textContent = `用时 ${time.toFixed(1)} 秒　金币 ${count}/6${count === 6 ? '　全收集！' : ''}`; $('win').classList.add('on');
    for (const s of [-1, 0, 1]) fx.burst(GOAL_X + s * 1.6, L2 + 2.4, 0, 45, ['#ff5fa2', '#ffd34d', '#6fe3ff', '#8fd957', '#ffffff'], { sp: 5, up: 8, g: 7, life: 2.4, size: .1 });
  }
}
function step() {
  tick++; moveMovers(); stepPlayer(); for (const o of props) { o.q.copy(o.p); o.s.copy(o.r); }
  world.step(); for (const o of props) { o.p.copy(o.b.translation()); o.r.copy(o.b.rotation()); if (o.p.y < -20 && !o.b.isSleeping()) o.b.sleep(); }
  rules();
}

// ---------- HUD ----------
let toastT; function toast(s) { const e = $('toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 1500); }
function flash() { $('flash').animate([{ opacity: .75 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' }); }
function hudCoins() { const e = $('coins'); e.lastElementChild.textContent = `金币 ${count}/6`; e.classList.remove('pop'); void e.offsetWidth; if (count) e.classList.add('pop'); }
const stage = () => { const { x, y } = P.p; return won ? '到达终点' : y > L2 - 1 && x > 36 ? '目标：碰到金色星星' : y > L1 - .5 && x > 28.8 ? '目标：踩上弹簧，向右飞上高台' : x > 22 ? '目标：站上升降台' : x > 15 ? '目标：跳过红色尖刺' : '目标：乘移动平台越过缺口'; };
let hudText = '', hudTime = '';
function hud() { const s = stage(), t = time.toFixed(1) + ' 秒'; if (s !== hudText) $('goal').firstElementChild.textContent = hudText = s; if (t !== hudTime) { $('time').textContent = hudTime = t; $('bar').firstElementChild.style.width = clamp(P.p.x / GOAL_X * 100, 0, 100) + '%'; } }

// ---------- frame ----------
const camFocus = new THREE.Vector3(), eye = new THREE.Vector3(), look = new THREE.Vector3(); let last = performance.now(), acc = 0, t = 0;
function frame(now) {
  requestAnimationFrame(frame); const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now; acc += dt; t += dt;
  while (acc >= DT) { step(); acc -= DT; }
  const a = acc / DT; for (const m of movers) m.mesh.position.lerpVectors(m.q, m.p, a);
  for (const o of props) { o.mesh.position.lerpVectors(o.q, o.p, a); o.mesh.quaternion.slerpQuaternions(o.s, o.r, a); }
  P.step *= Math.exp(-dt * 18); hero.root.position.lerpVectors(P.q, P.p, a); const px = hero.root.position.x, py = hero.root.position.y, pz = hero.root.position.z; hero.root.position.y += P.step;
  hero.update(dt, t, { speed: Math.hypot(P.vx, P.vz), face: P.face, grounded: P.grounded, vy: P.vy, won });
  coins.forEach((c, i) => { if (!c.got) { c.g.rotation.y = t * 2.4 + i * .5; c.g.position.y = c.y + Math.sin(t * 2.2 + i) * .08; } });
  setSpring(springT < 1.2 ? .02 + Math.max(0, Math.exp(-springT * 4) * .75 * Math.cos(springT * 14)) : .02); tickSea(t); tickCloud(t); tickFlag(t, checkpoint, dt); tickLift(t); tickGoal(t, won); tickJet(t); fx.update(dt);
  if (camFocus.distanceTo(hero.root.position) > 14) camFocus.set(px, py, pz);
  camFocus.x += (px - camFocus.x) * (1 - Math.exp(-dt * 9)); camFocus.z += (pz * .7 - camFocus.z) * (1 - Math.exp(-dt * 6)); camFocus.y += (Math.max(py, -4) - camFocus.y) * (1 - Math.exp(-dt * 5));
  eye.set(camFocus.x + .4, camFocus.y + 4.6, camFocus.z + 10.6); camera.position.copy(eye); look.set(camFocus.x + 1.5, camFocus.y + 1.35, camFocus.z - .4); camera.lookAt(look);
  const tx = 42 / 2048 * 8; sun.target.position.set(Math.round(px / tx) * tx + 1, Math.round(camFocus.y / tx) * tx, -2); sun.position.copy(sun.target.position).addScaledVector(art.SUN, 45);
  hud(); composer.render();
}
window.game = () => ({ x: P.p.x, y: P.p.y, z: P.p.z, won, count });
window.game.debug = () => ({ grounded: P.grounded, vy: P.vy,  on: P.on === slider ? 'slider' : P.on === lift ? 'lift' : null, slider: slider.p.x, lift: lift.p.y, checkpoint, deaths, time, rendered: { x: hero.root.position.x, y: hero.root.position.y, sx: slider.mesh.position.x, ly: lift.mesh.position.y }, calls: renderer.info.render });
place(START); hudCoins(); $('load').remove(); requestAnimationFrame(n => { last = n; frame(n); });
if (location.search.includes('stress')) window.stress = (n, xs, y) => { // headless soak: random walking on a mover, counts steps where walking is blocked although nothing is in the way
  let bad = 0, sink = 0, off = 0, k = 0; const all = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
  for (let i = 0; i < n; i++) { const m = y ? lift : slider; if (P.on !== m || Math.abs(P.p.x - m.p.x) > 1.1 || Math.abs(P.p.z) > 1.1) { if (P.on !== m) off++; place([m.p.x, m.p.y + .02, 0]); keys.clear(); }
    if (i % 17 === 0) { keys.clear(); for (const a of all) if (Math.random() < .4) keys.add(a); } step(); k++;
    const h = Math.hypot(P.vx, P.vz), d = Math.hypot(P.p.x - P.q.x - (m.p.x - m.q.x), P.p.z - P.q.z); if (P.on && P.grounded && h > 3 && d < h * DT * .5) bad++; if (P.on === m && Math.abs(P.p.y - m.p.y) > .012) sink++; }
  keys.clear(); return { k, bad, sink, off };
};
