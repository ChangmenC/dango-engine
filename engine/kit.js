// Turns plain scene data into dressed-up props. Purely visual: physics never sees any of this.
import * as THREE from 'three/webgpu';
import { positionWorld, positionLocal, color, mix, floor, mod, mx_noise_float, vec3, vec2, float, fract, hash, smoothstep, step, abs, normalWorldGeometry, sin, uniform } from 'three/tsl';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as art from './art.js';
import { waterMaterial } from './look.js';

export const DRESSED = (t) => ['coin', 'spring', 'checkpoint', 'goal'].includes(t.kind) && !t.model || (t.skin ?? (t.move && t.box ? 'planks' : 'plain')) !== 'plain' && t.box && !t.model;
const cast = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const surface = {};
/** Position on a wall or floor in metres, whichever way the face looks. */
const onFace = () => { const p = positionWorld, n = abs(normalWorldGeometry); return n.y.greaterThan(0.6).select(p.xz, n.x.greaterThan(0.6).select(p.zy, p.xy)); };
const cellId = (c) => hash(c.x.mul(127).add(c.y.mul(3119)).add(50000));
/** Materials drawn by formula, so they stay sharp at any size. tint: the thing's own colour, if it has one. */
const SKIN = {
  asphalt: (m, tint) => { const p = positionWorld, g = mx_noise_float(p.mul(38)).mul(0.16).add(mx_noise_float(p.mul(0.6)).mul(0.16)).add(1); m.colorNode = color(tint ?? '#3d4048').mul(g); m.roughnessNode = float(0.88); },
  brick: (m, tint) => { const q = onFace().div(vec2(0.44, 0.16)), row = floor(q.y), u = vec2(q.x.add(mod(row, 2).mul(0.5)), q.y), c = floor(u), f = fract(u), gap = smoothstep(0.0, 0.05, f.x.min(f.x.oneMinus())).mul(smoothstep(0.02, 0.13, f.y.min(f.y.oneMinus()))), base = color(tint ?? '#a4553f'); m.colorNode = mix(color('#8d857c'), base.mul(cellId(c).mul(0.45).add(0.72)).mul(mx_noise_float(positionWorld.mul(14)).mul(0.12).add(1)), gap); m.roughnessNode = float(0.9); },
  wood: (m, tint) => { const p = positionWorld, up = abs(normalWorldGeometry.y).greaterThan(0.6), q = up.select(p.xz, onFace()), lane = q.y.div(0.18), row = floor(lane), shift = hash(row.add(500)).mul(9), board = vec2(floor(q.x.add(shift).div(2.1)), row), f = fract(lane), e = fract(q.x.add(shift).div(2.1)), k = cellId(board), grain = mx_noise_float(vec3(q.x.mul(1.6).add(k.mul(60)), q.y.mul(26), k.mul(30))).mul(0.16).add(sin(mx_noise_float(vec3(q.x.mul(0.7).add(k.mul(40)), q.y.mul(6), k.mul(9))).mul(22)).mul(0.05)), gap = smoothstep(0, 0.035, f.min(f.oneMinus())).mul(smoothstep(0, 0.003, e.min(e.oneMinus()))); m.colorNode = color(tint ?? '#a9744a').mul(k.mul(0.32).add(0.82)).mul(grain.add(1)).mul(gap.mul(0.65).add(0.35)); m.roughnessNode = grain.mul(0.5).add(0.5); },
  plaster: (m, tint) => { m.colorNode = color(tint ?? '#e9dfcd').mul(mx_noise_float(positionWorld.mul(5)).mul(0.03).add(mx_noise_float(positionWorld.mul(0.9)).mul(0.04)).add(1)); m.roughnessNode = float(0.95); },
  tatami: (m, tint) => { const p = positionWorld, q = p.xz.div(vec2(1.8, 0.9)), row = floor(q.y), u = vec2(q.x.add(mod(row, 2).mul(0.5)), q.y), f = fract(u), hem = smoothstep(0.045, 0.035, f.y.min(f.y.oneMinus())), line = smoothstep(0, 0.006, f.x.min(f.x.oneMinus())), weave = sin(p.x.mul(420)).mul(0.035).add(mx_noise_float(vec3(p.x.mul(3), p.z.mul(60), 0)).mul(0.07)), k = cellId(floor(u)); m.colorNode = mix(color(tint ?? '#c9bd83').mul(k.mul(0.12).add(0.92)).mul(weave.add(1)), color('#2f4a3a'), hem).mul(line.mul(0.5).add(0.5)); m.roughnessNode = float(0.85); },
  snow: (m, tint) => { const p = positionWorld, glint = smoothstep(0.985, 1, cellId(floor(p.xz.mul(40)))).mul(0.25); m.colorNode = color(tint ?? '#dde8f4').mul(mx_noise_float(p.mul(0.8)).mul(0.05).add(mx_noise_float(p.mul(6)).mul(0.03)).add(1)).add(glint); m.roughnessNode = float(0.75); },
  glass: (m, tint) => { m.color.set(tint ?? '#bfe3ee'); m.roughness = 0.04; m.metalness = 0; m.transparent = true; m.opacity = 0.22; m.envMapIntensity = 1.6; m.depthWrite = false; },
  /** House front: floors of 3 m with windows. At night some rooms are lit. */
  building: (m, tint, night) => {
    const q = onFace().div(vec2(2.1, 3)), c = floor(q), f = fract(q), wall = abs(normalWorldGeometry.y).lessThan(0.6), box = (x0, x1, y0, y1, s = 0.012) => smoothstep(x0 - s, x0 + s, f.x).mul(smoothstep(x1 + s, x1 - s, f.x)).mul(smoothstep(y0 - s, y0 + s, f.y)).mul(smoothstep(y1 + s, y1 - s, f.y));
    const pane = box(0.2, 0.8, 0.3, 0.8).mul(wall.select(1, 0)), frame = box(0.16, 0.84, 0.26, 0.84).mul(wall.select(1, 0)), bar = smoothstep(0.012, 0.022, f.x.sub(0.5).abs()), k = cellId(c), tone = cellId(c.add(77)), base = color(tint ?? '#8c8f9c').mul(mx_noise_float(positionWorld.mul(0.7)).mul(0.1).add(mx_noise_float(positionWorld.mul(9)).mul(0.05)).add(1)).mul(smoothstep(0, 0.05, f.y).mul(0.3).add(0.7));
    m.colorNode = mix(mix(base, base.mul(0.55), frame), color('#1a2836'), pane.mul(bar)); m.roughnessNode = mix(float(0.85), float(0.12), pane);
    const curtain = smoothstep(0.62, 0.3, f.y).mul(0.5).add(0.5), on = step(night ? 0.52 : 0.93, k); m.emissiveNode = mix(color('#ffc070'), color('#bfe0ff'), step(0.8, tone)).mul(tone.mul(0.8).add(0.5)).mul(curtain).mul(pane).mul(bar).mul(on).mul(night ? 1.25 : 0.25);
  },
};
function slab(t, kind, night = false) {
  if (SKIN[kind]) {
    const tint = t.color === '#8fa3b8' ? undefined : t.color, key = `${kind}${tint ?? ''}`; if (!surface[key]) SKIN[kind](surface[key] = new THREE.MeshStandardMaterial(), tint, night);
    const [w, h, d] = t.box, low = Math.min(w, h, d), r = { snow: 0.25, building: 0.03 }[kind] ?? 0.02, g = new THREE.Group(), m = cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, kind === 'snow' ? 4 : 1, Math.min(r, low * 0.45)), surface[key])); if (kind === 'glass') { m.castShadow = false; m.renderOrder = 2; }
    if (kind === 'building') { const trim = surface.trim ??= new THREE.MeshStandardMaterial({ color: '#4a4d58', roughness: 0.8 }), top = cast(new THREE.Mesh(new RoundedBoxGeometry(w + 0.3, 0.35, d + 0.3, 1, 0.04), trim)); top.position.y = h / 2; g.add(top); }
    g.add(m); return g;
  }
  if (!surface[kind]) {
    const m = (surface[kind] = new THREE.MeshStandardMaterial({ roughness: 0.8 })), p = positionWorld;
    m.colorNode = kind === 'tiles' ? mix(color('#ead9b8'), color('#d9c096'), mod(floor(p.x.div(2)).add(floor(p.z.div(2))), 2)).mul(mx_noise_float(p.mul(1.7)).mul(0.05).add(1)) : mix(color('#a79c8e'), color('#c9beac'), mx_noise_float(p.mul(vec3(0.9, 2.2, 0.9))).mul(0.5).add(0.5));
  }
  const g = new THREE.Group(), [w, h, d] = t.box; g.add(cast(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(0.08, h * 0.2)), surface[kind])));
  if (kind === 'tiles') { const rim = new THREE.MeshStandardMaterial({ color: '#2f9e8f', roughness: 0.6 }); for (const s of [-1, 1]) { const a = cast(new THREE.Mesh(new RoundedBoxGeometry(w + 0.5, h, 0.4, 2, 0.08), rim)), b = cast(new THREE.Mesh(new RoundedBoxGeometry(0.4, h, d + 0.02, 2, 0.08), rim)); a.position.set(0, -0.02, s * (d / 2 + 0.05)); b.position.set(s * (w / 2 + 0.05), -0.02, 0); g.add(a, b); } }
  return g;
}

/** Builds every dressed thing. Returns { nodes: Map id -> { group, update(time, state) } }. Groups sit at the thing's centre. */
export function dress(stage, sim, scene, preset = {}) {
  const nodes = new Map(), all = [...sim.things.values()], strips = [], trees = [], pines = [], extra = { flowers: [], rocks: [], bushes: [] }, ticks = [];
  for (const t of all) {
    if (!DRESSED(t) || t.hidden) continue;
    const g = new THREE.Group(), [w, h, d] = t.box ?? [t.sphere * 2, t.sphere * 2, t.sphere * 2], skin = t.skin ?? 'planks'; let update = null;
    if (t.kind === 'coin') { const c = art.coin(g, 0, 0); c.scale.setScalar((t.sphere ?? 0.35) / 0.35); const o = nodes.size; update = (time) => { c.rotation.y = time * 2.4 + o * 0.5; c.position.y = Math.sin(time * 2.5 + o) * 0.07; }; }
    else if (t.kind === 'spring') { const f = art.spring(g, 0, -h / 2, 0, Math.min(w, d) / 2.1); let last = -9; update = (time, s) => { if (s.event('spring', t.id)) last = time; const a = time - last; f(0.16 + (a < 1.2 ? Math.exp(-a * 5) * Math.abs(Math.cos(a * 16)) * 0.8 : 0)); }; }
    else if (t.kind === 'checkpoint') { const f = art.flag(g, 0, -h / 2, -Math.min(d / 2, 1.6)); let on = false; update = (time, s, dt) => { on ||= s.event('checkpoint', t.id); f(time, on, dt); }; }
    else if (t.kind === 'goal') { const f = art.goal(g, 0, -h / 2, 0); update = (time) => f(time, sim.state.status === 'won'); }
    else if (skin === 'spikes') art.spikes(g, t.box, [0, 0, 0]);
    else if (skin === 'grass') {
      art.island(g, { x0: -w / 2, x1: w / 2, top: h / 2, z: d / 2, straight: Math.min(1.2, h), deep: Math.max(h, Math.min(w, d) * 0.7) });
      if (t.dress !== false && !t.move) { strips.push([t.at[0] - w / 2, t.at[0] + w / 2, t.at[1] + h / 2, t.at[2], d / 2]); if (d >= 5) for (let x = -w / 2 + 1.6, i = 0; x < w / 2 - 1; x += 5.5, i++) (i % 3 === 2 ? pines : trees).push([t.at[0] + x, t.at[1] + h / 2, t.at[2] - d / 2 + 0.8, 1 + 0.35 * ((i * 7) % 3) / 2]); }
    } else if (skin === 'planks') { const p = art.platform(g, w, h, d, t.color === '#8fa3b8' ? '#2f7fd6' : t.color, '#9be8ff'); p.position.y = h / 2; if (t.move && t.move.to[1] === 0) ticks.push(art.thrusters(p, w, h)); }
    else if (skin === 'crate') { const c = art.crate(g, 1); c.scale.set(w, h, d); }
    else g.add(slab(t, skin, preset.night));
    g.position.fromArray(t.at); g.rotation.y = (t.yaw ?? 0) * Math.PI / 180; stage.add(g); nodes.set(t.id, { group: g, update });
  }
  const still = new THREE.Group(); // props that never move
  const put = { tree: (d) => trees.push([...d.at, d.scale]), pine: (d) => pines.push([...d.at, d.scale]), bush: (d) => extra.bushes.push([...d.at, d.scale * 0.5, undefined, '#5cb648']), rock: (d) => extra.rocks.push([...d.at, d.scale * 0.5]), flower: (d) => extra.flowers.push([...d.at, d.scale, undefined, d.color ?? '#ff8fb3']),
    sign: (d) => art.sign(still, ...d.at), crate: (d) => { const c = art.crate(still, d.scale); c.position.set(d.at[0], d.at[1] + d.scale / 2, d.at[2]); c.rotation.y = d.yaw * Math.PI / 180; }, lamp: (d) => art.lamp(still, d.at, d.yaw, d.scale, d.color === '#8fa3b8' ? '#ffd9a0' : d.color), lantern: (d) => art.lantern(still, d.at, d.scale, d.color === '#8fa3b8' ? '#ff9a4a' : d.color), bench: (d) => art.bench(still, d.at, d.yaw, d.scale), plant: (d) => art.plant(still, d.at, d.scale), cabin: (d) => art.cabin(still, d.at, d.yaw, d.scale),
    island: (d) => far(...d.at, d.scale * 4) };
  const far = (x, y, z, s) => { const g = new THREE.Group(); art.island(g, { x0: x - s, x1: x + s, top: y, z: s * 0.7, cz: z, straight: 0.8, deep: s * 1.5 }); g.traverse((o) => { o.castShadow = false; }); stage.add(g); for (let i = 0; i < 3; i++) (i ? trees : pines).push([x + art.rnd(-0.6, 0.6) * s, y, z + art.rnd(-0.4, 0.4) * s, art.rnd(1.1, 1.9)]); };
  for (const d of scene.decor) put[d.model](d); art.weld(stage, still);

  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const t of all) { const s = t.size ?? t.box ?? [1, 1, 1]; for (let i = 0; i < 3; i++) { min[i] = Math.min(min[i], t.at[i] - s[i] / 2); max[i] = Math.max(max[i], t.at[i] + s[i] / 2); } }
  const sea = ['islands', 'sea'].includes(scene.backdrop) ? scene.killY + 0.6 : null;
  if (sea !== null) { const m = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), waterMaterial(false)); m.position.set((min[0] + max[0]) / 2, sea, -60); stage.add(m); }
  if (scene.backdrop === 'islands') { const span = max[0] - min[0] + 70, n = Math.round(span / 15); for (let i = 0; i < n; i++) far(min[0] - 35 + (i + 0.5) / n * span + art.rnd(-3, 3), scene.player.at[1] - art.rnd(2.5, 6), min[2] - art.rnd(24, 62), art.rnd(4, 7)); }
  if (scene.backdrop === 'mountains') art.mountains(stage, { min, max }, scene.killY);
  if (scene.backdrop === 'city') { const m = new THREE.MeshStandardMaterial(), list = art.skyline({ min, max }, scene.killY); SKIN.building(m, '#6f7388', preset.night); const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), m, list.length), o = new THREE.Object3D(); list.forEach(([x, y, z, w, h, d], i) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.frustumCulled = false; stage.add(mesh); }
  if (['islands', 'sea', 'clouds'].includes(scene.backdrop) && !preset.night) ticks.push(art.makeClouds(stage, { min, max }, sea));
  if (strips.length || trees.length || pines.length || Object.values(extra).some((l) => l.length)) { const had = new Set(stage.children); art.dressing(stage, strips, trees, pines, extra); for (const o of stage.children) if (!had.has(o)) o.userData.loose = true; }
  return { nodes, tick: (time) => ticks.forEach((f) => f(time)) };
}
