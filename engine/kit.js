// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Turns plain scene data into dressed-up props. Purely visual: physics never sees any of this.
import { oaks as growOaks } from './oak.js';
import * as THREE from 'three/webgpu';
import { positionWorld, positionLocal, color, mix, floor, mod, mx_noise_float, vec3, vec2, float, fract, hash, smoothstep, step, abs, normalWorldGeometry, sin, uniform, attribute } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as art from './art.js';
import { createCrowd, shelfLife } from './crowd.js';
import { waterMaterial } from './look.js';
import { curveOf, sweep } from './curve.js';
import { landOf, mesh } from './land.js';
import { grain, relief, RELIEF } from './surfaces.js';

export const DRESSED = (t) => ['coin', 'spring', 'checkpoint', 'goal'].includes(t.kind) && !t.model || (t.skin ?? (t.move && t.box ? 'planks' : 'plain')) !== 'plain' && t.box && !t.model;
/** Walls of these get dirty at the foot and streaked from the top. */
const AGES = new Set(['plaster', 'brick', 'stone', 'concrete', 'wood', 'metal']);
const cast = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const surface = {};
/** Position on a wall or floor in metres, whichever way the face looks. */
const onFace = () => { const p = positionWorld, n = abs(normalWorldGeometry); return n.y.greaterThan(0.6).select(p.xz, n.x.greaterThan(0.6).select(p.zy, p.xy)); };
const cellId = (c) => hash(c.x.mul(127).add(c.y.mul(3119)).add(50000));
/** Materials drawn by formula, so they stay sharp at any size. tint: the thing's own colour, if it has one. */
const SKIN = {
  tatami: (m, tint) => { const p = positionWorld, q = p.xz.div(vec2(1.8, 0.9)), row = floor(q.y), u = vec2(q.x.add(mod(row, 2).mul(0.5)), q.y), f = fract(u), hem = smoothstep(0.045, 0.035, f.y.min(f.y.oneMinus())), line = smoothstep(0, 0.006, f.x.min(f.x.oneMinus())), weave = sin(p.x.mul(420)).mul(0.035).add(mx_noise_float(vec3(p.x.mul(3), p.z.mul(60), 0)).mul(0.07)), k = cellId(floor(u)); m.colorNode = mix(color(tint ?? '#c9bd83').mul(k.mul(0.12).add(0.92)).mul(weave.add(1)), color('#2f4a3a'), hem).mul(line.mul(0.5).add(0.5)); m.roughnessNode = float(0.85); },
  snow: (m, tint) => { const p = positionWorld, glint = smoothstep(0.985, 1, cellId(floor(p.xz.mul(40)))).mul(0.25); m.colorNode = color(tint ?? '#dde8f4').mul(mx_noise_float(p.mul(0.8)).mul(0.05).add(mx_noise_float(p.mul(6)).mul(0.03)).add(1)).add(glint); m.roughnessNode = float(0.75); },
  glass: (m, tint) => { m.color.set(tint ?? '#bfe3ee'); m.roughness = 0.04; m.metalness = 0; m.transparent = true; m.opacity = 0.22; m.envMapIntensity = 1.6; m.depthWrite = false; },
  /** House front: floors of 3 m with windows. At night some rooms are lit. */
  building: (m, tint, night) => {
    const q = onFace().div(vec2(2.1, 3)), c = floor(q), f = fract(q), wall = abs(normalWorldGeometry.y).lessThan(0.6), box = (x0, x1, y0, y1, s = 0.012) => smoothstep(x0 - s, x0 + s, f.x).mul(smoothstep(x1 + s, x1 - s, f.x)).mul(smoothstep(y0 - s, y0 + s, f.y)).mul(smoothstep(y1 + s, y1 - s, f.y));
    const pane = box(0.2, 0.8, 0.3, 0.8).mul(wall.select(1, 0)), frame = box(0.16, 0.84, 0.26, 0.84).mul(wall.select(1, 0)), bar = smoothstep(0.012, 0.022, f.x.sub(0.5).abs()), k = cellId(c), tone = cellId(c.add(77)), base = color(tint ?? '#8c8f9c').mul(mx_noise_float(positionWorld.mul(0.7)).mul(0.1).add(mx_noise_float(positionWorld.mul(9)).mul(0.05)).add(1)).mul(smoothstep(0, 0.05, f.y).mul(0.3).add(0.7));
    m.colorNode = mix(mix(base, base.mul(0.55), frame), color('#1a2836'), pane.mul(bar)); m.roughnessNode = mix(float(0.85), float(0.12), pane);
    const curtain = smoothstep(0.62, 0.3, f.y).mul(0.5).add(0.5), on = step(mix(0.93, 0.52, night), k); m.emissiveNode = mix(color('#ffc070'), color('#bfe0ff'), step(0.8, tone)).mul(tone.mul(0.8).add(0.5)).mul(curtain).mul(pane).mul(bar).mul(on).mul(mix(0.25, 1.25, night));
  },
};
/** Adds the parts of a dressed thing to `g`. They are made once per kind and size, and then shared. */
function same(g, key, make) { g.userData.shape = key; for (const p of art.once(key, () => { const own = new THREE.Group(); make(own); return [...own.children]; })) g.add(p.clone()); }
const welded = (make) => (g) => { const own = new THREE.Group(); make(own); art.weld(g, own); };
function slab(t, kind, night, renderer) {
  if (RELIEF.includes(kind)) {
    const tint = t.color === '#8fa3b8' ? undefined : t.color, free = !!(t.move || t.mass || (t.yaw ?? 0) % 90), [w, h, d] = t.box, aged = h > 0.4 && Math.min(w, d) < 3 * h /* no floors */ && !t.move && !t.mass && AGES.has(kind), beam = kind === 'wood' && [w, h, d].sort((a, b) => a - b)[1] <= 0.4 /* one post or board: the grain runs along it; wider ones are made of boards */, key = `${kind}${tint ?? ''}${free}${aged}${beam}`, low = Math.min(w, h, d), g = new THREE.Group();
    surface[key] ??= relief(renderer, new THREE.MeshStandardMaterial(), kind, tint, free || beam, aged); const shape = new RoundedBoxGeometry(w, h, d, 2, Math.min({ stone: 0.05, tiles: 0.03, concrete: 0.03 }[kind] ?? 0.015, low * 0.2)); if (beam) grain(shape); if (aged) { const y = shape.attributes.position; shape.setAttribute('age', new THREE.BufferAttribute(Float32Array.from({ length: y.count * 2 }, (_, i) => (i % 2 ? h / 2 - y.getY(i >> 1) : y.getY(i >> 1) + h / 2)), 2)); } g.add(cast(new THREE.Mesh(shape, surface[key])));
    if (kind === 'tiles' && h <= 1.5) { const rim = surface.rim ??= new THREE.MeshStandardMaterial({ color: '#2f9e8f', roughness: 0.6 }); for (const s of [-1, 1]) { const a = cast(new THREE.Mesh(new RoundedBoxGeometry(w + 0.5, h, 0.4, 2, 0.08), rim)), b = cast(new THREE.Mesh(new RoundedBoxGeometry(0.4, h, d + 0.02, 2, 0.08), rim)); a.position.set(0, -0.02, s * (d / 2 + 0.05)); b.position.set(s * (w / 2 + 0.05), -0.02, 0); g.add(a, b); } } return g;
  }
  if (SKIN[kind]) {
    const tint = t.color === '#8fa3b8' ? undefined : t.color, key = `${kind}${tint ?? ''}`; if (!surface[key]) SKIN[kind](surface[key] = new THREE.MeshStandardMaterial(), tint, night);
    const [w, h, d] = t.box, low = Math.min(w, h, d), r = { snow: 0.25, building: 0.03 }[kind] ?? 0.02, g = new THREE.Group(), m = cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, kind === 'snow' ? 4 : 1, Math.min(r, low * 0.45)), surface[key])); if (kind === 'glass') { m.castShadow = false; m.renderOrder = 2; }
    if (kind === 'building') { const trim = surface.trim ??= new THREE.MeshStandardMaterial({ color: '#4a4d58', roughness: 0.8 }), top = cast(new THREE.Mesh(new RoundedBoxGeometry(w + 0.3, 0.35, d + 0.3, 1, 0.04), trim)); top.position.y = h / 2; g.add(top); }
    g.add(m); return g;
  }
}

/** What the land is made of; steep places show the earth below. */
export function landMaterial(scene, renderer, night) {
  const kind = { grass: 'lawn', planks: 'wood', crate: 'wood' }[scene.land.skin] ?? scene.land.skin, key = `land${kind}${scene.land.color ?? ''}`;
  const base = (k, tint) => { const m = new THREE.MeshStandardMaterial(); if (k === 'lawn' || RELIEF.includes(k)) relief(renderer, m, k, tint, false); else if (SKIN[k]) SKIN[k](m, tint, night); else { m.colorNode = color(tint ?? '#8fa3b8'); m.roughnessNode = float(0.8); } return m; };
  return surface[key] ??= (() => { const a = base(kind, scene.land.color), b = base(kind === 'sand' ? 'sand' : 'dirt', kind === 'sand' ? undefined : kind === 'snow' ? '#77757a' : undefined), k = smoothstep(0.86, 0.72, normalWorldGeometry.y.add(mx_noise_float(positionWorld.mul(0.7)).mul(0.06))); a.colorNode = mix(a.colorNode, b.colorNode, k); if (b.roughnessNode && a.roughnessNode) a.roughnessNode = mix(a.roughnessNode, b.roughnessNode, k); return a; })();
}

/** Roads, rivers, kerbs, rails and lines: every strip is one shape and one draw. */
export function strips(stage, sim, scene, { night, renderer, paint, pics }) {
  if (scene.land && !scene.land.endless) { // in tiles, so that what is out of view is not drawn
    const l = landOf(scene), { positions, normals } = mesh(l), at = new THREE.BufferAttribute(positions, 3), up = new THREE.BufferAttribute(normals, 3), m = landMaterial(scene, renderer, night);
    const T = Math.max(16, Math.round(48 / Math.max(l.sx, l.sz))); for (let j = 0; j < l.nz; j += T) for (let i = 0; i < l.nx; i += T) { const w = Math.min(T, l.nx - i), d = Math.min(T, l.nz - j), index = new Uint32Array(w * d * 6), W = l.nx + 1; let q = 0, lo = Infinity, hi = -Infinity; for (let z = j; z < j + d; z++) for (let x = i; x < i + w; x++) { const k = z * W + x; index.set([k, k + W, k + 1, k + 1, k + W, k + W + 1], q); q += 6; lo = Math.min(lo, l.heights[k]); hi = Math.max(hi, l.heights[k]); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setAttribute('normal', up); g.setIndex(new THREE.BufferAttribute(index, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(l.x0 + (i + w / 2) * l.sx, (lo + hi) / 2, l.z0 + (j + d / 2) * l.sz), Math.hypot(w * l.sx, hi - lo + 2, d * l.sz) / 2 + 1); g.boundingBox = new THREE.Box3(new THREE.Vector3(l.x0 + i * l.sx, lo, l.z0 + j * l.sz), new THREE.Vector3(l.x0 + (i + w) * l.sx, hi, l.z0 + (j + d) * l.sz)); const o = cast(new THREE.Mesh(g, m)); o.name = scene.land.id; o.userData.still = true; stage.add(o); }
  }
  const road = (s, { positions, normals, indices, tones }) => {
    const skin = { grass: 'lawn', planks: 'wood', crate: 'wood' }[s.skin] ?? s.skin, g = new THREE.BufferGeometry(), tint = s.color[0] === '#8fa3b8' ? undefined : s.color[0], color = new THREE.Color(); g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3)); g.setIndex(indices);
    let m; if (s.water) m = surface.river ??= waterMaterial(); else if (s.finish) m = paint().finish(s.finish, s.color[0] === '#8fa3b8' ? null : s.color[0]); else if (s.picture) m = paint().pictured(s.picture, s.color[0] === '#8fa3b8' ? '#ffffff' : s.color[0], pics(), false); else if (skin === 'lawn' || RELIEF.includes(skin)) m = surface[`${skin}${tint ?? ''}false`] ??= relief(renderer, new THREE.MeshStandardMaterial(), skin, tint, false); else if (SKIN[skin]) { const key = `${skin}${tint ?? ''}`; if (!surface[key]) SKIN[skin](surface[key] = new THREE.MeshStandardMaterial(), tint, night); m = surface[key]; }
    else { m = surface.band ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62 }); const list = s.color.map((c) => color.set(c).toArray()); g.setAttribute('color', new THREE.Float32BufferAttribute(tones.flatMap((t) => list[t]), 3)); }
    const o = cast(new THREE.Mesh(g, m)); o.name = s.id; o.castShadow = !s.water && s.thick > 0.05; return o;
  }, live = new Map(), group = new THREE.Group(); let seen = null, version = -1;
  for (const s of scene.strips) if (!s.hidden && !curveOf(scene, s.id).endless) stage.add(road(s, sweep(curveOf(scene, s.id), s)));
  if (!sim.roads) return null; stage.add(group);
  /** Endless roads: the same pieces that physics has. */
  const follow = ({ roads }) => { if (roads === seen && roads.version === version) return; if (roads !== seen) { for (const o of live.values()) { o.removeFromParent(); o.geometry.dispose(); } live.clear(); } seen = roads; version = roads.version; for (const [k, o] of live) if (!roads.live.has(k)) { o.removeFromParent(); o.geometry.dispose(); live.delete(k); } for (const [k, a] of roads.live) if (!live.has(k)) { const o = road(a.s, a); o.position.fromArray(a.at); group.add(o); live.set(k, o); } }; follow(sim); return follow;
}

/** Walls and floors that never move, joined into one mesh per surface and 32 m of ground. One that gets removed by the rules loses its triangles; it gets them back after a restart. */
function join(stage, nodes, sim) {
  const sets = new Map(); for (const [id, n] of nodes) if (n.fixed) n.group.traverse((o) => { if (!o.isMesh) return; const p = n.group.position, key = [o.material.uuid, Math.round(p.x / 32), Math.round(p.z / 32)].join(); sets.has(key) ? sets.get(key).push([n, o]) : sets.set(key, [[n, o]]); });
  for (const list of sets.values()) {
    if (list.length < 2) continue; let from = 0; const spans = [], parts = list.map(([n, o]) => { n.group.updateMatrixWorld(true); const g = o.geometry.clone().applyMatrix4(o.matrixWorld); if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()]); g.clearGroups(); spans.push([from, from += g.index.count]); return g; });
    const mesh = cast(new THREE.Mesh(mergeGeometries(parts), list[0][1].material)), index = mesh.geometry.index, full = index.array.slice(); stage.add(mesh); for (const g of parts) g.dispose();
    list.forEach(([n, o], i) => { o.removeFromParent(); o.geometry.dispose(); const [a, b] = spans[i]; let there = true; (n.parts ??= []).push((alive) => { if (alive === there) return; there = alive; alive ? index.array.set(full.subarray(a, b), a) : index.array.fill(0, a, b); index.needsUpdate = true; }); });
  }
}

/** Builds every dressed thing. Returns { nodes: Map id -> { group, update(time, state) } }. Groups sit at the thing's centre. */
export function dress(stage, sim, scene, preset = {}, renderer) {
  const nodes = new Map(), all = [...sim.things.values()], strips = [], trees = [], pines = [], extra = { flowers: [], rocks: [], bushes: [] }, ticks = [];
  let count = 0; const crowd = createCrowd(stage), dressed = (t) => DRESSED(t) && !t.hidden, sizes = shelfLife(24, art.forget);
  /** late: the thing came while playing. */
  const make = (t, late) => {
    const g = new THREE.Group(), [w, h, d] = t.box ?? [t.sphere * 2, t.sphere * 2, t.sphere * 2], skin = t.skin ?? 'planks'; let update = null;
    if (t.kind === 'coin') { const c = art.coin(g, 0, 0); c.scale.setScalar((t.sphere ?? 0.35) / 0.35); const o = count; update = (time) => { c.rotation.y = time * 2.4 + o * 0.5; c.position.y = Math.sin(time * 2.5 + o) * 0.07; }; }
    else if (t.kind === 'spring') { const f = art.spring(g, 0, -h / 2, 0, Math.min(w, d) / 2.1); let last = -9; update = (time, s) => { if (s.event('spring', t.id)) last = time; const a = time - last; f(0.16 + (a < 1.2 ? Math.exp(-a * 5) * Math.abs(Math.cos(a * 16)) * 0.8 : 0)); }; }
    else if (t.kind === 'checkpoint') { const f = art.flag(g, 0, -h / 2, -Math.min(d / 2, 1.6)); let on = false; update = (time, s, dt) => { on ||= s.event('checkpoint', t.id); f(time, on, dt); }; }
    else if (t.kind === 'goal') { const f = art.goal(g, 0, -h / 2, 0); update = (time) => f(time, sim.state.status === 'won'); }
    else if (skin === 'spikes') same(g, `spikes${t.box}`, welded((own) => art.spikes(own, t.box, [0, 0, 0])));
    else if (skin === 'grass') {
      const drawn = ['toon', 'ink', 'comic', 'sketch', 'oil', 'pixel'].includes(scene.style); same(g, `grass${t.box}${drawn}${!!t.move}`, (own) => art.island(own, { x0: -w / 2, x1: w / 2, top: h / 2, z: d / 2, straight: Math.min(1.2, h), deep: Math.max(h, Math.min(w, d) * 0.7), lawn: drawn ? undefined /* drawn styles want calm areas */ : surface[t.move ? 'lawnFree' : 'lawn'] ??= relief(renderer, new THREE.MeshStandardMaterial(), 'lawn', attribute('color', 'vec3'), !!t.move) }));
      if (t.dress !== false && !t.move && !late) { strips.push([t.at[0] - w / 2, t.at[0] + w / 2, t.at[1] + h / 2, t.at[2], d / 2]); if (d >= 5) for (let x = -w / 2 + 1.6, i = 0; x < w / 2 - 1; x += 5.5, i++) (i % 3 === 2 ? pines : trees).push([t.at[0] + x, t.at[1] + h / 2, t.at[2] - d / 2 + 0.8, 1 + 0.35 * ((i * 7) % 3) / 2]); }
    } else if (skin === 'planks') { same(g, `planks${t.box}${t.color}`, welded((own) => { art.platform(own, w, h, d, t.color === '#8fa3b8' ? '#2f7fd6' : t.color, '#9be8ff').position.y = h / 2; })); if (t.move && t.move.to[1] === 0) { const jets = new THREE.Group(); jets.position.y = h / 2; g.add(jets); update = art.thrusters(jets, w, h); } }
    else if (skin === 'crate') same(g, `crate${t.box}`, welded((own) => { const c = art.crate(own, 1); c.scale.set(w, h, d); c.traverse((o) => { if (o.isMesh) o.material = surface[`crate${o.material.color.getHex()}`] ??= relief(renderer, new THREE.MeshStandardMaterial(), 'wood', `#${o.material.color.getHexString()}`, true); }); }));
    else same(g, [skin, t.box, t.color, !!(t.move || t.mass || (t.yaw ?? 0) % 90)].join('|'), (own) => own.add(...slab(t, skin, preset.dark, renderer).children));
    if (g.userData.shape) sizes.take(g.userData.shape); g.position.fromArray(t.at); g.rotation.y = (t.yaw ?? 0) * Math.PI / 180; stage.add(g); count++; nodes.set(t.id, { t, late, group: g, update, still: !update && !t.move && !t.mass, fixed: !update && !t.move && !t.mass && !(t.yaw % 90) && !late && RELIEF.includes(skin) }); return nodes.get(t.id);
  };
  for (const t of all) if (dressed(t)) make(t, false);
  join(stage, nodes, sim);
  const still = new THREE.Group(), oaks = []; // props that never move
  const put = { oak: (d) => oaks.push([...d.at, d.scale, d.color === '#8fa3b8' ? undefined : d.color]), tree: (d) => trees.push([...d.at, d.scale]), pine: (d) => pines.push([...d.at, d.scale]), bush: (d) => extra.bushes.push([...d.at, d.scale * 0.5, undefined, '#5cb648']), rock: (d) => extra.rocks.push([...d.at, d.scale * 0.5]), flower: (d) => extra.flowers.push([...d.at, d.scale, undefined, d.color ?? '#ff8fb3']),
    sign: (d) => art.sign(still, ...d.at), crate: (d) => { const c = art.crate(still, d.scale); c.position.set(d.at[0], d.at[1] + d.scale / 2, d.at[2]); c.rotation.y = d.yaw * Math.PI / 180; }, lamp: (d) => art.lamp(still, d.at, d.yaw, d.scale, d.color === '#8fa3b8' ? '#ffd9a0' : d.color), lantern: (d) => art.lantern(still, d.at, d.scale, d.color === '#8fa3b8' ? '#ff9a4a' : d.color), bench: (d) => art.bench(still, d.at, d.yaw, d.scale), plant: (d) => art.plant(still, d.at, d.scale), cabin: (d) => art.cabin(still, d.at, d.yaw, d.scale),
    island: (d) => far(...d.at, d.scale * 4) };
  const isles = new THREE.Group(), far = (x, y, z, s) => { const g = new THREE.Group(); art.island(g, { x0: x - s, x1: x + s, top: y, z: s * 0.7, cz: z, straight: 0.8, deep: s * 1.5 }); g.traverse((o) => { o.castShadow = false; }); isles.add(g); for (let i = 0; i < 3; i++) (i ? trees : pines).push([x + art.rnd(-0.6, 0.6) * s, y, z + art.rnd(-0.4, 0.4) * s, art.rnd(1.1, 1.9)]); };
  for (const d of scene.decor) put[d.model](d); art.weld(stage, still);

  // Without an end the backdrop goes along with the player, all around at the edge of sight.
  const open = sim.areas ? new THREE.Group() : stage, V = scene.look.view; if (sim.areas) stage.add(open);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  if (sim.areas) for (let i = 0; i < 3; i++) { min[i] = i === 1 ? scene.player.at[1] : -V * 0.8; max[i] = i === 1 ? scene.player.at[1] : V * 0.8; } else for (const t of all) { const s = t.size ?? t.box ?? [1, 1, 1]; for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], t.at[i] - s[i] / 2); max[i] = Math.max(max[i], t.at[i] + s[i] / 2); } }
  const sea = ['islands', 'sea'].includes(scene.backdrop) ? scene.killY + 0.6 : null;
  if (sea !== null) { const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), waterMaterial(false)); m.position.set((min[0] + max[0]) / 2, sea, sim.areas ? 0 : -60); if (sim.areas) m.scale.setScalar(Math.max(1, V / 260)); open.add(m); }
  if (scene.backdrop === 'islands' && !sim.areas) { const span = max[0] - min[0] + 70, n = Math.round(span / 15); for (let i = 0; i < n; i++) far(min[0] - 35 + (i + 0.5) / n * span + art.rnd(-3, 3), scene.player.at[1] - art.rnd(2.5, 6), min[2] - art.rnd(24, 62), art.rnd(4, 7)); }
  art.weld(stage, isles);
  if (scene.backdrop === 'mountains') art.mountains(open, { min, max }, sim.areas ? (scene.land?.at[1] ?? 0) - (scene.land?.hills ?? 0) : scene.killY);
  if (scene.backdrop === 'city') { const m = new THREE.MeshStandardMaterial(), list = art.skyline({ min, max }, scene.killY); SKIN.building(m, '#6f7388', preset.dark); const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, w, h, d], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.frustumCulled = false; open.add(mesh); }
  if (['islands', 'sea', 'clouds'].includes(scene.backdrop) && !preset.night) ticks.push(art.makeClouds(open, { min, max }, sea));
  if (sim.areas) { for (const o of [...open.children]) if (scene.backdrop !== 'sea' || o.isInstancedMesh) for (let i = 1; i < 4; i++) { const side = new THREE.Group(); side.rotation.y = i * Math.PI / 2; side.add(o.clone()); open.add(side); } ticks.push((time, eye) => { if (eye) open.position.set(eye.x, 0, eye.z); }); }
  if (oaks.length) growOaks(stage, oaks, renderer);
  if (strips.length || trees.length || pines.length || Object.values(extra).some((l) => l.length)) { const had = new Set(stage.children); art.dressing(stage, strips, trees, pines, extra); for (const o of stage.children) if (!had.has(o)) o.userData.loose = true; }
  const alike = (a, b) => ['kind', 'skin', 'box', 'sphere', 'color', 'at', 'yaw', 'mass', 'move'].every((k) => a[k] === b[k]); let ready = null, was = null, seen = -1;
  const drop = (id, n) => { nodes.delete(id); for (const f of n.parts ?? []) f(false); crowd.remove(id); n.group.removeFromParent(); if (n.group.userData.shape) sizes.give(n.group.userData.shape); };
  return { nodes, tick: (time, eye) => ticks.forEach((f) => f(time, eye)),
    /** Everything of the scene is there and has its final material: draw it together. finish(mesh) prepares the material of what comes later. */
    settle(finish) { ready = finish; for (const [id, n] of nodes) crowd.add(id, n); crowd.settle(); },
    /** Things that came, went or were replaced while playing. */
    follow(sim) { if (sim === was && sim.changes === seen) return; was = sim; seen = sim.changes; let some = false;
      for (const [id, n] of nodes) { const t = sim.things.get(id); if (t === n.t) continue; if (t && alike(t, n.t)) n.t = t; else if (n.late || t) drop(id, n); }
      for (const t of sim.things.values()) if (dressed(t) && !nodes.has(t.id)) { const n = make(t, true); n.group.traverse((o) => { if (o.isMesh) ready(o); }); crowd.add(t.id, n); some = true; } if (some) crowd.settle(); },
    draw(sim) { crowd.tick((id) => !!sim.things.get(id)?.alive); },
    free() { for (const [id, n] of nodes) if (n.late) drop(id, n); crowd.free(); } };
}
