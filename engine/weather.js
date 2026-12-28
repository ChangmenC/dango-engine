// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Weather: rain, snow, fog, petals, leaves, fireflies, dust, lightning, wet ground. Loaded only when a scene asks for it. Everything moves on the graphics card.
import { curveOf, piecesIn } from './curve.js';
import * as THREE from 'three/webgpu';
import { Fn, uniform, texture, vec2, vec3, vec4, float, color, time, hash, instanceIndex, mod, floor, fract, sin, cos, exp, pow, mix, smoothstep, normalize, cross, length, dot, positionGeometry, positionWorld, positionView, cameraPosition, normalWorld, normalViewGeometry, diffuseColor, materialRoughness, materialEmissive, mx_noise_float, varying, reflector, rangeFogFactor, fog } from 'three/tsl';
import { common } from './still.js';

/** Where rain and snow land: a small height picture of the level, made with rays. What is under a roof stays dry. */
function groundMap(sim, scene) {
  if (sim.areas) return travelling(sim, scene); const lo = [scene.player.at[0], scene.player.at[2]], hi = [...lo], N = 160;
  for (const t of sim.things.values()) { const s = t.size ?? t.box ?? [1, 1, 1]; if (Math.max(...s) > (t.id === scene.land?.id ? 2000 : 400)) continue; for (const [i, a] of [0, 2].entries()) { lo[i] = Math.min(lo[i], t.at[a] - s[a] / 2); hi[i] = Math.max(hi[i], t.at[a] + s[a] / 2); } }
  const size = [Math.max(4, hi[0] - lo[0]) + 2, Math.max(4, hi[1] - lo[1]) + 2], data = new Uint16Array(N * N); lo[0]--; lo[1]--; const row = rows(() => sim, scene, N, lo, size, data); for (let j = 0; j < N; j++) row(j); for (const _ of dryUnder(data, N, size)); const map = picture(data, N);
  return Object.assign((p) => texture(map, p.sub(vec2(...lo)).div(vec2(...size))).level(0).r, { slack: scene.land ? Math.max(...size) / N * 0.6 : 0 /* a coarse map is wrong by this much on a slope */, free: () => map.dispose() });
}
const picture = (data, N) => { const map = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType); map.minFilter = map.magFilter = THREE.LinearFilter; map.needsUpdate = true; return map; };
/** In a world without an end the picture covers what is around the player and is made anew, a few rows per frame, when they have gone some way. */
function travelling(sim, scene) {
  const N = 160, W = 176, size = [W, W], at = (p) => p.map((v) => Math.round(v / 8) * 8 - W / 2), data = new Uint16Array(N * N), next = new Uint16Array(N * N), map = picture(data, N), from = common(new THREE.Vector2()), f = sim.player.feet; let lo = at([f[0], f[2]]), now = lo, line = N, world = sim, job = null, dry = null;
  const start = () => { job = rows(() => world, scene, N, lo, size, next); line = 0; dry = null; }, some = (n) => { if (line < N) { for (let k = n; k-- && line < N; line++) job(line); if (n < N) return; for (const _ of dryUnder(next, N, size)); } else if (!(dry ??= dryUnder(next, N, size)).next().done) return; dry = null; data.set(next); map.needsUpdate = true; from.value.set(...lo); now = lo; job = null; }; start(); some(N);
  return Object.assign((p) => { const q = p.sub(from).div(W), out = q.x.lessThan(0).or(q.x.greaterThan(1)).or(q.y.lessThan(0)).or(q.y.greaterThan(1)); return out.select(float(-1e4), texture(map, q).level(0).r); }, { slack: W / N * 0.6, free: () => map.dispose(),
    tick(sim) { world = sim; if (job) return some(3); const f = sim.player.feet, c = at([f[0], f[2]]); if (Math.max(Math.abs(c[0] - now[0]), Math.abs(c[1] - now[1])) >= 32) { const far = Math.abs(c[0] - now[0]) + Math.abs(c[1] - now[1]) > W; lo = c; start(); if (far) some(N); } } });
}
/** One row of the picture: rays from above. */
function rows(world, scene, N, lo, size, data) {
  const low = scene.killY, high = 80 + (scene.land ? scene.land.at[1] + scene.land.hills * 1.6 : 0), rivers = scene.strips.filter((s) => s.water && !s.hidden).flatMap((s) => piecesIn(curveOf(scene, s.id), [lo[0] - s.width, lo[1] - s.width, lo[0] + size[0] + s.width, lo[1] + size[1] + s.width]).map((c) => [c, s])).filter(([c, s]) => c.box[0] - s.width < lo[0] + size[0] && c.box[2] + s.width > lo[0] && c.box[1] - s.width < lo[1] + size[1] && c.box[3] + s.width > lo[1]);
  return (j) => { const sim = world(); for (let i = 0; i < N; i++) {
    const x = lo[0] + (i + 0.5) / N * size[0], z = lo[1] + (j + 0.5) / N * size[1]; let y = high, top = low; const end = world().areas && scene.land?.endless ? (top = sim.ground(x, z)) : low;
    for (let k = 0; k < 6; k++) { const h = sim.ray([x, y, z], [0, -1, 0], y - end, end === low ? false : 2); if (!h) break; const t = sim.things.get(h.id); y -= h.distance; if (t && !t.hidden && !t.move && !(t.mass > 0) && t.kind !== 'trigger') { top = y; break; } y -= 0.05; }
    for (const [c, s] of rivers) { const n = c.near([x, top, z]), y = top + n.distance; if (Math.abs(n.side) < s.width / 2) top = Math.max(top, Math.min(y, c.at(n.s, 0, s.lift ?? 0).at[1])); } // the bed of a river stays free of snow
    data[j * N + i] = THREE.DataUtils.toHalfFloat(top);
  } };
}
/** Beams and wires are no roof: only what is wider than 1.5 m keeps the ground dry. */
function* dryUnder(data, N, size) {
  const cell = Math.max(size[0], size[1]) / N, R = cell > 0.8 ? 1 : Math.max(1, Math.round(0.75 / cell)), v = Float32Array.from(data, THREE.DataUtils.fromHalfFloat), sweep = (pick, dx, dz) => { const old = v.slice(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let m = old[j * N + i]; for (let k = -R; k <= R; k++) { const x = i + k * dx, z = j + k * dz; if (x >= 0 && z >= 0 && x < N && z < N) m = pick(m, old[z * N + x]); } v[j * N + i] = m; } };
  for (const s of [[Math.min, 1, 0], [Math.min, 0, 1], [Math.max, 1, 0], [Math.max, 0, 1]]) { yield; sweep(...s); } yield; for (let i = 0; i < N * N; i++) data[i] = THREE.DataUtils.toHalfFloat(Math.min(v[i], THREE.DataUtils.fromHalfFloat(data[i])));
}

/** What a material was before it got wet: materials are kept when a scene is built again, and must not get a second coat. */
const DRY = new WeakMap(), COAT = ['roughnessNode', 'emissiveNode', 'normalNode'];
const dry = (m) => { const d = DRY.get(m); if (!d) { DRY.set(m, Object.fromEntries(COAT.map((k) => [k, m[k]]))); return; } for (const k of COAT) if (d[k]) m[k] = d[k]; else if (m.isNodeMaterial) m[k] = null; else delete m[k]; delete m.setupDiffuseColor; m.needsUpdate = true; };
export function createWeather({ scene, sim, look }) {
  const { stage, camera, u, now, most } = look, live = Object.keys(scene.moods).length > 0, eye = common(new THREE.Vector3()), gust = common(new THREE.Vector2(now.wind * 6, now.wind * 1.5)), W = Object.fromEntries(['rain', 'snow', 'fog', 'petals', 'leaves', 'fireflies', 'dust', 'lightning', 'wet', 'white'].map((k) => [k, most(k)])) /* the most of it the scene ever gets; u.* is how much there is at the moment */, top = groundMap(sim, scene), parts = [];
  const lamps = scene.lights.slice(0, 10).map((l) => ({ at: vec3(...l.at), tint: color(l.color).mul(l.power), reach: l.reach }));
  /** Light that reaches a drop or flake: the sky plus the lamps close to it. */
  const lit = (p, base) => lamps.reduce((sum, l) => { const d = length(p.sub(l.at)); return sum.add(l.tint.mul(smoothstep(l.reach, 0, d).pow(2)).mul(1.6)); }, vec3(base));
  const air = u.horizon, dim = (night, day) => mix(day, night, u.night);

  /** N small cards in a box that travels with the camera. `card` returns { at, right, up, tint, alpha } for one card. */
  const cards = (kind, N, box, card, blending = THREE.NormalBlending) => { N = Math.round(N * W[kind]);
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending, fog: false }), g = positionGeometry, id = instanceIndex, r = vec4(hash(id), hash(id.add(70001)), hash(id.add(140009)), hash(id.add(210011)));
    const c = card(r, (speed, drift) => { // position inside the box, wrapping around the camera
      const b = vec3(...box), raw = r.xyz.mul(b).add(vec3(drift.x, speed.negate(), drift.y).mul(time)).sub(eye); return mod(raw, b).sub(b.mul(0.5)).add(eye); });
    const near = smoothstep(0.6, 2.5, length(c.at.sub(cameraPosition)));
    m.positionNode = c.at.add(c.right.mul(g.x)).add(c.up.mul(g.y)); m.colorNode = varying(c.tint); m.opacityNode = c.shape(g.xy.mul(2)).mul(varying(c.alpha.mul(near).mul(live ? smoothstep(0, 0.12, u[kind].div(W[kind]).mul(1.12).sub(hash(id.add(280013)))) : 1)));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); mesh.count = N; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.userData.fx = true; stage.add(mesh); parts.push([kind, mesh]);
  };
  const toEye = (p) => normalize(cameraPosition.sub(p)), dot2 = (p) => smoothstep(1, 0.15, length(p)), falls = (p) => smoothstep(-0.1, 0.05, p.y.sub(top(p.xz)));
  const flat = (p) => { const f = toEye(p), right = normalize(cross(vec3(0, 1, 0), f)); return [right, cross(f, right)]; };
  const spin = (r, k) => { const a = time.mul(r.w.mul(2).add(1)).mul(k).add(r.x.mul(6.28)), b = time.mul(r.y.add(0.6)).mul(k * 0.8).add(r.z.mul(6.28)); return [vec3(cos(a), sin(b).mul(0.6), sin(a)), vec3(sin(a).mul(sin(b)).negate(), cos(b), cos(a).mul(sin(b)))]; };

  if (W.rain) {
    cards('rain', 5200, [30, 16, 30], (r, place) => { const v = r.w.mul(5).add(15), at = place(v, gust), along = normalize(vec3(gust.x, v.negate(), gust.y)), len = r.w.mul(0.45).add(0.5); return { at, up: along.mul(len), right: normalize(cross(along, toEye(at))).mul(0.013), tint: lit(at, air.mul(0.75).add(0.12)), alpha: falls(at).mul(r.w.mul(0.25).add(0.22)), shape: (p) => smoothstep(1, 0.2, p.y.abs()) }; });
    // Splashes: each one appears somewhere new every half second.
    cards('rain', 900, [1, 1, 1], (r) => { const beat = time.mul(2.2).add(r.w), n = floor(beat), k = fract(beat), id = instanceIndex.toFloat(), x = hash(id.add(n.mul(911))), z = hash(id.add(n.mul(577)).add(33333)), xz = vec2(x, z).sub(0.5).mul(vec2(26, 22)).add(eye.xz), y = top(xz), at = vec3(xz.x, y.add(k.mul(0.07)).add(0.02), xz.y), [right, up] = flat(at), s = k.mul(0.13).add(0.03); return { at, right: right.mul(s), up: up.mul(s.mul(0.8)), tint: lit(at, air.mul(0.9).add(0.15)), alpha: k.oneMinus().mul(0.5).mul(y.greaterThan(scene.killY + 0.5).select(1, 0)), shape: (p) => smoothstep(0.35, 0.0, length(p.mul(vec2(1, 1.2)).add(vec2(0, 0.5))).sub(0.75).abs()).mul(smoothstep(-0.7, -0.2, p.y)) }; });
  }
  if (W.snow) cards('snow', 5200, [34, 18, 34], (r, place) => { const at0 = place(r.w.mul(0.9).add(1.1), gust.mul(0.6)), at = at0.add(vec3(sin(time.mul(1.3).add(r.x.mul(40))), 0, cos(time.mul(1.1).add(r.z.mul(40)))).mul(0.25)), [right, up] = flat(at), s = pow(r.w, 3).mul(0.07).add(0.035); return { at, right: right.mul(s), up: up.mul(s), tint: lit(at, mix(air, vec3(1), 0.55).mul(dim(0.55, 1.05))), alpha: falls(at).mul(0.9), shape: dot2 }; });
  const flutter = (kind, n, tones, size, shape) => cards(kind, n, [26, 13, 26], (r, place) => { const at = place(r.w.mul(0.6).add(0.7), gust.add(vec2(0.7, 0.2))).add(vec3(sin(time.add(r.x.mul(30))), sin(time.mul(1.7).add(r.y.mul(30))).mul(0.3), cos(time.mul(0.8).add(r.z.mul(30)))).mul(0.5)), [right, up] = spin(r, 1.6), s = r.w.mul(0.5).add(0.75).mul(size); return { at, right: right.mul(s), up: up.mul(s), tint: lit(at, mix(color(tones[0]), color(tones[1]), r.y).mul(dim(0.35, 1))), alpha: falls(at), shape }; });
  if (W.petals) flutter('petals', 700, ['#ffb3cc', '#ffe3ec'], 0.13, (p) => smoothstep(0.02, -0.06, length(p.mul(vec2(1.5, 1)).add(vec2(0, 0.1))).sub(0.85)).mul(smoothstep(0.0, 0.08, length(p.sub(vec2(0, 0.98))).sub(0.2))));
  if (W.leaves) flutter('leaves', 420, ['#d9641e', '#f0b030'], 0.2, (p) => smoothstep(0.04, -0.04, p.x.abs().sub(p.y.mul(p.y).oneMinus().mul(0.45))));
  if (W.fireflies) cards('fireflies', 150, [26, 5, 22], (r, place) => { const at = place(float(0), vec2(0.1, 0.05)).add(vec3(sin(time.mul(0.7).add(r.x.mul(50))), sin(time.mul(0.9).add(r.y.mul(50))).mul(0.5), cos(time.mul(0.6).add(r.z.mul(50)))).mul(0.8)), [right, up] = flat(at), blink = smoothstep(0.1, 0.9, sin(time.mul(r.w.add(0.7)).add(r.x.mul(40)))); return { at, right: right.mul(0.26), up: up.mul(0.26), tint: vec3(2.2, 2.6, 0.6), alpha: blink.mul(falls(at)), shape: (p) => pow(smoothstep(1, 0, length(p)), 3) }; }, THREE.AdditiveBlending);
  if (W.dust) cards('dust', 700, [16, 8, 16], (r, place) => { const at = place(r.w.mul(0.05), gust.mul(0.1)).add(vec3(sin(time.mul(0.3).add(r.x.mul(50))), sin(time.mul(0.25).add(r.y.mul(50))), cos(time.mul(0.2).add(r.z.mul(50)))).mul(0.4)), [right, up] = flat(at), s = r.w.mul(0.02).add(0.012); return { at, right: right.mul(s), up: up.mul(s), tint: lit(at, u.light.mul(0.9)), alpha: sin(time.mul(0.8).add(r.x.mul(60))).mul(0.3).add(0.45), shape: dot2 }; }, THREE.AdditiveBlending);

  if (W.fog) { // thicker near the ground, slowly drifting
    const p = positionWorld, d = positionView.z.negate(), drift = mx_noise_float(vec3(p.x.mul(0.07).sub(time.mul(0.12)), p.y.mul(0.16), p.z.mul(0.07).add(time.mul(0.05)))).mul(0.45).add(1), high = exp(p.y.sub(scene.player.at[1]).max(0).mul(-0.12)).mul(0.75).add(0.25);
    stage.fogNode = fog(look.fogColor, float(1).sub(exp(d.mul(drift).mul(high).mul(u.fog).mul(-0.028))).max(look.thin));
  }

  // Surfaces: wet ground with puddles that mirror the scene, snow on everything that faces up.
  const wet = W.wet, damp = u.wet.min(1), done = new WeakSet(), floors = [], filmed = new Map(), box = new THREE.Box3(); let mirror = null, level = 0;
  if (wet) {
    let area = 0; for (const t of sim.things.values()) if (t.box && !t.model && !t.hidden && t.kind === 'solid' && !t.move && t.box[0] * t.box[2] > area) { area = t.box[0] * t.box[2]; level = t.at[1] + t.box[1] / 2; }
    if (scene.models.length) { const p = scene.player.at, hit = sim.ray([p[0], p[1] + 0.5, p[2]], [0, -1, 0], 50, true); if (hit) level = p[1] + 0.5 - hit.distance; } // the ground may be part of a model
    mirror = reflector({ resolutionScale: 0.5, bounces: false, samples: scene.look.ao ? 0 : look.renderer.samples /* without ao both views share their shaders, so their depth pictures must be of the same kind */ }); mirror.target.rotateX(-Math.PI / 2); mirror.target.position.y = level; mirror.target.userData.fx = true; stage.add(mirror.target);
    // The ground shows the mirror picture, so it must not be drawn into it.
    const own = mirror.reflector.updateBefore; mirror.reflector.updateBefore = function (f) { if (!now.wet && !look.warming) return; const on = floors.filter((o) => o.visible); for (const o of on) o.visible = false; const r = own.call(this, f); for (const o of on) o.visible = true; return r; };
  }
  const rings = (p) => { let sum = vec2(0); for (const [s, o] of [[1.3, 0], [2.1, 7.3]]) { const q = p.mul(s).add(o), c = floor(q), k = c.x.mul(127.1).add(c.y.mul(311.7)).abs(), t = fract(time.mul(1.1).add(hash(k))), off = q.sub(c).sub(vec2(hash(k.add(11)), hash(k.add(23))).mul(0.5).add(0.25)), d = length(off).max(0.001), w = d.sub(t.mul(0.42)); sum = sum.add(off.div(d).mul(sin(w.mul(60)).mul(smoothstep(0.07, 0, w.abs())).mul(t.oneMinus()))); } return sum; };
  const once = (make) => { let n; return () => n ??= make(); }; // one node, however often it is used: the shader works it out once
  const open = once(() => { const p = positionWorld.xz, stray = vec2(mx_noise_float(p.mul(1.6)), mx_noise_float(p.mul(1.6).add(31))).mul(0.55).add(vec2(mx_noise_float(p.mul(7)), mx_noise_float(p.mul(7).add(31))).mul(0.12)); /* no ruler-straight edge under a roof */ return smoothstep(-0.45 - top.slack, -0.15 - top.slack, positionWorld.y.sub(top(p.add(stray)))); }), up = once(() => smoothstep(0.55, 0.85, normalWorld.y));
  const puddle = once(() => smoothstep(0.62, 0.78, mx_noise_float(positionWorld.xz.mul(0.38)).mul(0.5).add(u.wet.mul(0.2).add(0.42))).mul(up()).mul(open()).mul(live ? u.wet.mul(4).min(1) : 1));
  const N = THREE.NodeMaterial.prototype;
  /** Ground that lies on the mirror level gets its own copy of the material, with reflections. */
  const lay = (o) => { if (!mirror || o.isInstancedMesh || o.userData.tile || Array.isArray(o.material) || !o.material.isMeshStandardMaterial || o.material.transparent) return; o.updateWorldMatrix(true, false); box.setFromObject(o); if (Math.abs(box.max.y - level) > 0.06 || Math.min(box.max.x - box.min.x, box.max.z - box.min.z) < 1) return; if (!filmed.has(o.material)) { if (DRY.has(o.material) && !done.has(o.material)) dry(o.material); const m = o.material.clone(); for (const k of ['colorNode', 'roughnessNode', 'normalNode', 'aoNode']) if (o.material[k]) m[k] = o.material[k]; /* undefined would break the shader */ filmed.set(o.material, m); cover(m, true); } o.material = filmed.get(o.material); floors.push(o); o.userData.floor = true; };
  /** moves: a car carries the pattern of the place it drives through; snow on it would crawl over the bonnet. */
  const cover = (m, film = false, moves = false) => {
    if (done.has(m) || !m.isMeshStandardMaterial && !m.isMeshStandardNodeMaterial || m.transparent) return; const white = m.userData.sea || moves ? 0 : W.white; /* snow melts in the sea */ done.add(m); dry(m); if (!wet && !white) return;
    const snow = once(() => smoothstep(0.3, 0.46, normalWorld.y.add(mx_noise_float(positionWorld.mul(3.4)).mul(0.13))).mul(open()).mul(smoothstep(0, 0.25, u.white.mul(1.25).sub((scene.land ? mx_noise_float(positionWorld.xz.mul(0.8)).mul(0.25).add(mx_noise_float(positionWorld.xz.mul(0.07)).mul(0.5)) /* wide drifts, seen from afar */ : mx_noise_float(positionWorld.xz.mul(0.8)).mul(0.6)).add(0.5).clamp(0, 1))))); // it settles in patches that grow together
    m.setupDiffuseColor = function (b) { N.setupDiffuseColor.call(this, b); if (wet) diffuseColor.rgb.mulAssign(mix(1, moves ? 0.85 : mix(0.72, 0.5, puddle()), open().mul(damp))); if (white) diffuseColor.rgb.assign(mix(diffuseColor.rgb, vec3(0.8, 0.87, 0.96), snow())); };
    let rough = m.roughnessNode ?? materialRoughness; if (wet) rough = mix(rough, moves ? rough.mul(0.5) : mix(rough.mul(0.5), 0.05, puddle()), open().mul(damp)); if (white) rough = mix(rough, 0.85, snow()); m.roughnessNode = rough;
    if (film) {
      if (m.normalNode) m.normalNode = mix(m.normalNode, normalViewGeometry, puddle()).normalize(); // water lies flat
      const shine = Fn(() => {
        const pool = puddle().toVar(), v = normalize(cameraPosition.sub(positionWorld)), f = pow(v.y.max(0).oneMinus(), 3).mul(0.8).add(0.12), stir = (W.rain ? rings(positionWorld.xz).mul(u.rain.min(1.5).mul(0.012)) : vec2(0)).mul(pool), grain = vec2(mx_noise_float(positionWorld.mul(9)), mx_noise_float(positionWorld.mul(9).add(40))).mul(0.012).mul(pool.oneMinus());
        const at = mirror.uvNode.add(stir).add(grain), sharp = mirror.sample(at).rgb, soft = vec3(0).toVar(), j = hash(positionWorld.xz.mul(371).floor().dot(vec2(1, 917)).add(4e5)).sub(0.5);
        for (let i = 0; i < 10; i++) soft.addAssign(mirror.sample(at.add(vec2(((i * 0.618) % 1 - 0.5) * 0.02, j.add(i - 4.5).mul(0.016)))).rgb.min(6)); soft.divAssign(10); // rough wet ground: long upright streaks
        return mix(soft.mul(0.9), sharp, pool).mul(f).mul(up()).mul(open()).mul(smoothstep(0.12, 0.03, positionWorld.y.sub(level).abs())).mul(damp);
      });
      m.emissiveNode = (m.emissiveNode ?? materialEmissive).add(shine());
    }
  };

  // Lightning: a flash every few seconds, always at the same moments.
  let bolt = null; if (W.lightning) { bolt = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 10, 14), side: THREE.DoubleSide, fog: false })); bolt.frustumCulled = false; bolt.userData.fx = true; stage.add(bolt); strike(0); }
  function strike(n) { let s = n * 7919 + 13; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), v = [], line = (x, y, z, w, steps, lean) => { for (let i = 0; i < steps; i++) { const nx = x + (rnd() - 0.5) * 7 + lean, ny = y - 5 - rnd() * 3; v.push(x - w, y, z, x + w, y, z, nx + w, ny, z, x - w, y, z, nx + w, ny, z, nx - w, ny, z); if (w > 0.2 && rnd() < 0.35) line(nx, ny, z, w * 0.45, 4, (rnd() - 0.5) * 8); x = nx; y = ny; } }; line(eye.value.x + (rnd() - 0.5) * 90, 62, eye.value.z - 95, 0.28, 13, 0); bolt.geometry.dispose(); bolt.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); }
  let last = 0;
  return { cover, lay, parts, free() { mirror?.reflector.dispose(); top.free?.(); },
    tick(clock, sim) { top.tick?.(sim);
      if (live) { for (const [k, o] of parts) o.visible = now[k] > 0; gust.value.set(now.wind * 6, now.wind * 1.5); } eye.value.copy(camera.position).lerp(look.focus, 0.55);
      if (mirror) mirror.target.position.set(eye.value.x, level, eye.value.z);
      if (bolt) { const gap = 6.5 / W.lightning, n = Math.floor(clock / gap), a = clock - n * gap - 2.4, on = a > 0 && a < 1; if (on && n !== last) strike(last = n); const f = on ? Math.exp(-a * 7) + (a > 0.16 ? Math.exp(-(a - 0.16) * 6) * 0.8 : 0) : 0; const g = f * Math.min(1, now.lightning); bolt.visible = g > 0.35; look.flash.value = g; look.hemi.intensity = now.fill * look.open * (1 + g * 5); }
    } };
}
