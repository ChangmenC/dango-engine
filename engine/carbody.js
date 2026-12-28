// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// What cars look like: body, glass, lights, turning wheels, tyre marks. Shapes are worked out once per kind of car; many cars are drawn together.
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { finish } from './finish.js';
import { wheels } from './car.js';
import { createCrowd } from './crowd.js';
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), soft = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
/** Height through points [[z, y], ...] from the front to the back, rounded. */
const line = (points) => (z) => { let i = 0; while (i < points.length - 2 && z < points[i + 1][0]) i++; const [a, b] = [points[i], points[i + 1]]; return lerp(a[1], b[1], soft((a[0] - z) / (a[0] - b[0] || 1)) * 0.5 + clamp((a[0] - z) / (a[0] - b[0] || 1), 0, 1) * 0.5); };
/** Sheet over rows of places; every row has the same number. */
function sheet(rows, shut = false) {
  const n = rows[0].length, pos = rows.flat(2), idx = []; for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  if (shut) for (const [j, turn] of [[0, 1], [rows.length - 1, 0]]) { const c = pos.length / 3, m = [0, 1, 2].map((k) => rows[j].reduce((s, p) => s + p[k], 0) / n), start = c + 1; pos.push(...m); for (const p of rows[j]) pos.push(...p); /* corners of its own: a hard edge */ for (let i = 0; i < n; i++) { const a = start + i, b = start + (i + 1) % n; idx.push(c, turn ? a : b, turn ? b : a); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g.toNonIndexed();
}
const box = (w, h, d, x, y, z, tilt = 0, turn = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (tilt) g.rotateX(tilt); if (turn) g.rotateY(turn); g.translate(x, y, z); g.deleteAttribute('uv'); return g.toNonIndexed(); };
const join = (list) => { for (const g of list) g.deleteAttribute('uv'); const g = mergeGeometries(list); for (const o of list) o.dispose(); return g; };
/** Shares of height and length. nose, cowl, deck: where hood, windscreen and tail begin; roof: from, to. */
const SHAPE = {
  sport: { nose: 0.5, cowl: [0.18, 0.7], roof: [0.01, -0.15], deck: [-0.37, 0.76], tail: 0.72, wide: 0.7, wing: true },
  hatch: { nose: 0.5, cowl: [0.25, 0.62], roof: [0.09, -0.39], deck: [-0.475, 0.64], tail: 0.6, wide: 0.78 },
  suv: { nose: 0.52, cowl: [0.23, 0.6], roof: [0.1, -0.41], deck: [-0.48, 0.61], tail: 0.58, wide: 0.8, rails: true },
  pickup: { nose: 0.55, cowl: [0.23, 0.6], roof: [0.11, -0.07], deck: [-0.12, 0.6], tail: 0.6, wide: 0.8, bed: true },
  van: { nose: 0.44, cowl: [0.39, 0.52], roof: [0.25, -0.47], deck: [-0.495, 0.55], tail: 0.55, wide: 0.88, closed: true },
};
function shapes(body, [w, h, l]) {
  const s = SHAPE[body], W = w / 2, F = l / 2, set = wheels([w, h, l]), r = set.r, arch = r * 1.2, wz = set.at[0][1], low = 0.15 + h * 0.035;
  const top = line([[F, h * s.nose * 0.86], [F - 0.25, h * s.nose], [s.cowl[0] * l, h * s.cowl[1]], [s.deck[0] * l, h * s.deck[1]], [-F, h * s.tail]]), wide = (z) => W * (1 - 0.13 * soft((Math.abs(z) / F - 0.62) / 0.38));
  const edge = (z) => { let y = low + 0.05 * soft((Math.abs(z) - wz - 0.4) / 0.4); for (const c of [wz, -wz]) { const d = Math.abs(z - c); if (d < arch) y = Math.max(y, r + Math.sqrt(arch * arch - d * d) * 0.98); } return y; };
  // Body: a sheet over cross sections, its lower edge follows the wheel arches.
  const zs = new Set([F, -F]); for (let i = 0; i <= 34; i++) zs.add(+(F - (i / 34) * l).toFixed(4)); for (const c of [wz, -wz]) for (let i = 0; i <= 16; i++) zs.add(+(c + arch * Math.cos(i / 16 * Math.PI)).toFixed(4)); const list = [...zs].sort((a, b) => b - a);
  const ring = (z) => { const y0 = edge(z), T = top(z), X = wide(z), end = soft((Math.abs(z) / F - 0.8) / 0.2), sgn = Math.sign(z), half = [[0.965, 0], [1, 0.3], [1, 0.62], [0.985, 0.82], [0.95, 0.93], [0.87, 1], [0.6, 1.02], [0.3, 1.035]].map(([x, y]) => { const bow = end * 0.2 * x * x + end * 0.07 * (1 - Math.min(1, y * 2.2)) + end * 0.05 * y * y; return [x * X, y <= 1 ? lerp(y0, T, y) : T * y, z - sgn * bow]; }), mid = [0, T * 1.04, z - 0]; return [...half.map((p) => [...p]), mid, ...half.map(([x, y, q]) => [-x, y, q]).reverse()]; };
  const paint = [sheet(list.map(ring), true)], glass = [], dark = [box(w * 0.8, 0.1, l * 0.86, 0, low + 0.05, 0), box(w * 0.9, r * 1.6, (wz - arch) * 1.96, 0, low + r * 0.8, 0)], head = [], tail = [], light = [];
  for (const c of [wz, -wz]) { const g = new THREE.CylinderGeometry(arch * 0.985, arch * 0.985, w * 0.9, 20, 1, false, -Math.PI / 2 * 0 + 0, Math.PI * 2).rotateZ(Math.PI / 2).translate(0, r, c); g.deleteAttribute('uv'); /* the hollow above the wheels, seen from outside */ const t = g.toNonIndexed(); dark.push(t); }
  // Cabin.
  const [cz, , rz0, rz1, dz] = [s.cowl[0] * l, 0, s.roof[0] * l, s.roof[1] * l, s.deck[0] * l], roof = line([[cz, top(cz)], [rz0, h * 0.985], [(rz0 + rz1) / 2, h], [rz1, h * 0.975], [dz, top(dz)]]), foot = (z) => wide(z) * 0.93, in2 = (k) => lerp(0.93, s.wide, k), steps = 18, rows = [];
  for (let i = 0; i <= steps; i++) { const z = lerp(cz, dz, i / steps), y0 = top(z) - 0.03, y1 = Math.max(roof(z), y0 + 0.012), k = clamp((y1 - y0) / (h - top(z)), 0, 1), X = wide(z), side = (t) => X * lerp(0.93, in2(k), t); rows.push([[side(0), y0, z], [side(0.5), lerp(y0, y1, 0.5), z], [side(0.92), lerp(y0, y1, 0.92), z], [side(1) * 0.94, y1, z], [0, y1 + 0.02 * k, z], [-side(1) * 0.94, y1, z], [-side(0.92), lerp(y0, y1, 0.92), z], [-side(0.5), lerp(y0, y1, 0.5), z], [-side(0), y0, z]]); }
  glass.push(sheet(rows)); const up = 0.012; paint.push(sheet(Array.from({ length: 9 }, (_, i) => { const z = lerp(rz0 + 0.06, rz1 - 0.06, i / 8), y = roof(z) + up, X = wide(z) * s.wide; return [[X * 1.0, y - 0.07, z], [X * 0.95, y - 0.004, z], [X * 0.5, y + 0.014, z], [0, y + 0.02, z], [-X * 0.5, y + 0.014, z], [-X * 0.95, y - 0.004, z], [-X * 1.0, y - 0.07, z]]; })));
  /** A band on the cabin from its foot to the roof, at both sides. */
  const post = (z0, z1, wideAt, into) => { for (const m of [1, -1]) { const n = 8, rows2 = Array.from({ length: n + 1 }, (_, i) => { const t = i / n, z = lerp(z0, z1, t), y0 = top(z) - 0.03, y1 = Math.max(roof(z), y0 + 0.01), k = clamp((y1 - y0) / (h - top(z)), 0, 1); return [z, y1, wide(z) * lerp(0.93, in2(k), 1) * 0.94]; }); const g = sheet(rows2.map(([z, y, x]) => (m > 0 ? [[x + 0.028, y - 0.075, z], [x + 0.012, y + 0.012, z], [x - wideAt, y + 0.016, z]] : [[-x + wideAt, y + 0.016, z], [-x - 0.012, y + 0.012, z], [-x - 0.028, y - 0.075, z]]))); into.push(g); } };
  post(cz - 0.02, rz0, 0.06, paint); post(rz1, dz + 0.02, s.closed ? 0.12 : 0.07, paint); const bz = (rz0 + rz1) / 2 + 0.06;
  /** A piece of skin on the side windows, both sides: from z0 back to z1. */
  const patch = (z0, z1, into, top1 = 0.97) => { for (const m of [1, -1]) { const nz = Math.max(1, Math.ceil((z0 - z1) / 0.2)); into.push(sheet(Array.from({ length: nz + 1 }, (_, j) => { const z = lerp(z0, z1, j / nz), y0 = top(z) - 0.04, y1 = Math.max(roof(z), y0 + 0.02), k = clamp((y1 - y0) / (h - top(z)), 0, 1), row = [0, 0.33, 0.66, top1].map((t) => [m * (wide(z) * lerp(0.93, in2(k), t) + 0.011), lerp(y0, y1, t), z]); return m > 0 ? row : row.reverse(); }))); } };
  if (s.closed) patch(lerp(rz0, rz1, 0.3), rz1 - 0.02, paint, 1); else { patch(bz + 0.04, bz - 0.04, dark); if (!s.bed && body !== 'sport') patch(lerp(bz, rz1, 0.84), lerp(bz, rz1, 0.93), dark); }
  // Face and tail.
  const hn = h * s.nose, nx = wide(F) - 0.02; head.push(...[1, -1].map((m) => box(nx * 0.42, h * 0.075, 0.1, m * nx * 0.68, hn * 0.86, F - 0.15, -0.25, m * 0.3))); dark.push(box(nx * 1.15, hn * 0.26, 0.06, 0, low + hn * 0.3, F - 0.03), box(nx * 1.36, 0.06, 0.2, 0, low + 0.03, F - 0.2));
  const ht = h * s.tail, tx = wide(-F) - 0.02; tail.push(box(tx * (s.wing ? 1.62 : 0.34), 0.05, 0.05, s.wing ? 0 : tx * 0.78, ht * 0.86, -F + 0.055)); if (!s.wing) { tail.pop(); for (const m of [1, -1]) tail.push(box(tx * 0.24, h * 0.13, 0.07, m * tx * 0.78, ht * 0.84, -F + 0.13, 0, -m * 0.3)); } light.push(...[1, -1].map((m) => box(tx * 0.3, h * 0.045, 0.07, m * tx * (s.wing ? 0.66 : 0.76), ht * 0.86, -F + (s.wing ? 0.06 : 0.1), 0, -m * (s.wing ? 0.12 : 0.3))));
  dark.push(box(tx * 1.24, ht * 0.2, 0.2, 0, low + ht * 0.12, -F + 0.17), box(0.44, 0.115, 0.02, 0, ht * 0.55, -F - 0.004)); for (const m of [1, -1]) { paint.push(box(0.17, 0.1, 0.09, m * (wide(cz) * 0.93 + 0.1), top(cz) + 0.06, cz - 0.16)); dark.push(box(0.03, 0.09, (wz - arch) * 2, m * (W - 0.012), low + 0.04, 0)); for (const z of [cz - 0.1, bz - 0.03]) dark.push(box(0.006, top(z) * 0.55, 0.012, m * (wide(z) + 0.001), low + 0.11 + top(z) * 0.28, z)); dark.push(box(0.018, 0.022, 0.15, m * (wide(bz) + 0.004), top(bz) * 0.84, bz + 0.12)); }
  if (s.wing) { paint.push(box(w * 0.78, 0.025, 0.24, 0, top(-F * 0.9) + 0.16, -F + 0.2, 0.08)); for (const m of [1, -1]) dark.push(box(0.03, 0.16, 0.12, m * w * 0.28, top(-F * 0.9) + 0.08, -F + 0.22)); }
  if (s.rails) for (const m of [1, -1]) dark.push(box(0.04, 0.045, (rz0 - rz1) * 0.8, m * wide(0) * s.wide * 0.84, h + 0.03, (rz0 + rz1) / 2)); if (s.bed) { const z0 = dz - 0.12, z1 = -F + 0.14; dark.push(box(w * 0.74, 0.02, z0 - z1, 0, h * 0.625, (z0 + z1) / 2)); for (const m of [1, -1]) paint.push(box(0.1, 0.09, z0 - z1 + 0.1, m * w * 0.415, h * 0.63, (z0 + z1) / 2)); paint.push(box(w * 0.8, 0.09, 0.08, 0, h * 0.63, z1), box(w * 0.8, 0.09, 0.06, 0, h * 0.63, z0)); }
  for (const g of [paint, glass, dark, head, tail, light]) for (const o of g) o.translate(0, -h / 2, 0);
  return { paint: join(paint), glass: join(glass), dark: join(dark), head: join(head), tail: join(tail), light: join(light), ...wheel(r) };
}
/** Tyre and rim, axle along x, outside to +x. */
function wheel(r) {
  const w = r * 0.62, p = [[0.62, -0.5], [0.94, -0.5], [1, -0.36], [1, 0.36], [0.94, 0.5], [0.66, 0.46]].map(([a, b]) => new THREE.Vector2(a * r, b * w)), tyre = new THREE.LatheGeometry(p, 28).rotateZ(-Math.PI / 2).toNonIndexed(), rim = [new THREE.LatheGeometry([[0.68, 0.44], [0.62, 0.4], [0.56, 0.12]].map(([a, b]) => new THREE.Vector2(a * r, b * w)), 28).rotateZ(-Math.PI / 2).toNonIndexed(), new THREE.CylinderGeometry(r * 0.15, r * 0.17, w * 0.2, 12).rotateZ(-Math.PI / 2).translate(w * 0.32, 0, 0).toNonIndexed()];
  for (let i = 0; i < 5; i++) rim.push(new THREE.BoxGeometry(w * 0.16, r * 0.5, r * 0.15).translate(w * 0.31, r * 0.37, 0).rotateX(i / 5 * Math.PI * 2).toNonIndexed()); const back = new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.08, 24).rotateZ(-Math.PI / 2).translate(w * 0.05, 0, 0).toNonIndexed();
  for (const g of [tyre, back, ...rim]) g.deleteAttribute('uv'); return { tyre: join([tyre, back]), rim: join(rim) };
}

const MARKS = 900;
export function createCarBodies({ stage, pose, puffs, sim: first, model, cover }) {
  const std = (color, o) => new THREE.MeshStandardMaterial({ color, ...o }), M = { glass: std('#0c1218', { roughness: 0.06, metalness: 0.1, envMapIntensity: 1.6 }), dark: std('#15171b', { roughness: 0.62 }), head: std('#ffffff', { emissive: '#fff3d6', emissiveIntensity: 0.8, roughness: 0.2 }), tail: std('#5a0a0c', { emissive: '#ff1a1a', emissiveIntensity: 0.5, roughness: 0.3 }), light: std('#ff2a22', { emissive: '#ff2418', emissiveIntensity: 3 }), tyre: std('#17181a', { roughness: 0.88 }), rim: std('#c3c8cf', { metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide }) };
  for (const m of Object.values(M)) cover?.(m); const made = new Map(), cars = new Map(), crowd = createCrowd(stage), o = new THREE.Object3D();
  const mesh = (g, m, parent, cast = true) => { const x = new THREE.Mesh(g, m); x.castShadow = cast; x.receiveShadow = true; parent.add(x); return x; };
  const make = async (t, late = false) => {
    const group = new THREE.Group(), key = `${t.form}|${t.box}`, own = t.file ? await model(t.file) : null; if (!made.has(key)) made.set(key, own ? wheel(t.wheels.r) : shapes(t.form, t.box)); const s = made.get(key), c = { group, wheels: [], brake: null, was: [null, null, null, null], puff: 0, coat: '' };
    if (own) { const b = new THREE.Box3().setFromObject(own), size = b.getSize(new THREE.Vector3()), k = t.box[2] / Math.max(size.x, size.z), hold = new THREE.Group(); own.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2); hold.add(own); hold.scale.setScalar(k); hold.rotation.y = (t.turn ?? 0) * Math.PI / 180; hold.position.y = -t.box[1] / 2; group.add(hold);
      const at = new THREE.Vector3(); group.updateMatrixWorld(true); own.traverse((n) => { if (/wheel|tire|tyre|轮/i.test(n.name) && !/steer/i.test(n.name) && ![...c.wheels].some((q) => q.has(n))) { const pivot = new THREE.Group(), bb = new THREE.Box3().setFromObject(n); bb.getCenter(at); c.wheels.push(Object.assign(new Set(), { n, at: at.clone(), pivot })); n.traverse((q) => c.wheels.at(-1).add(q)); } });
      c.wheels = c.wheels.slice(0, 4).map(({ n, at: p, pivot }) => { pivot.position.copy(p); group.add(pivot); pivot.updateMatrixWorld(true); pivot.attach(n); return { node: pivot, i: (p.z > 0 ? 0 : 2) + (p.x > 0 ? 0 : 1), y: p.y }; }); }
    else { c.body = mesh(s.paint, finish(t.finish, t.color), group); c.coat = `${t.finish}|${t.color}`; mesh(s.glass, M.glass, group); mesh(s.dark, M.dark, group); mesh(s.head, M.head, group, false); mesh(s.tail, M.tail, group, false); c.brake = mesh(s.light, M.light, group, false);
      t.wheels.at.forEach(([x, z], i) => { const node = new THREE.Group(); node.position.set(x, 0, z); mesh(s.tyre, M.tyre, node); mesh(s.rim, M.rim, node); group.add(node); c.wheels.push({ node, i, flip: x < 0 }); }); }
    cover?.(c.body?.material); stage.add(group); cars.set(t.id, c); crowd.add(t.id, { group, still: false, late }, 3); return c;
  };
  // Tyre marks: one strip of small dark fields, the oldest are used again.
  const place = new Float32Array(MARKS * 12), fade = new Float32Array(MARKS * 4), index = new Uint16Array(MARKS * 6); for (let i = 0; i < MARKS; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6); const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(place, 3)); mg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MARKS * 16), 4)); mg.setIndex(new THREE.BufferAttribute(index, 1));
  const marks = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ color: '#0b0b0c', vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); marks.frustumCulled = false; marks.visible = false; marks.userData.fx = true; marks.renderOrder = 1; stage.add(marks); let next = 0;
  const mark = (a, b, dark) => { const i = next++ % MARKS; place.set([...a.l, ...a.r, ...b.l, ...b.r], i * 12); const c = mg.attributes.color.array; for (let k = 0; k < 4; k++) c.set([1, 1, 1, k < 2 ? a.dark : dark], i * 16 + k * 4); mg.attributes.position.needsUpdate = mg.attributes.color.needsUpdate = true; marks.visible = true; };
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  return {
    async start() { for (const t of first.things.values()) if (t.kind === 'car') await make(t); crowd.settle(); }, crowd, cars,
    tick(sim, dt, clock) {
      let born = false; // in its place and in the common drawing before it is seen for the first time
      for (const t of sim.things.values()) { if (t.kind !== 'car') continue; let c = cars.get(t.id); if (!c) { if (c === null) continue; /* its model is on the way */ cars.set(t.id, null); make(t, true).then(() => crowd.settle()); c = cars.get(t.id); if (!c) continue; born = true; }
        const [at, turn] = pose(t), d = t.drive; c.group.position.copy(at); c.group.quaternion.copy(turn); const coat = `${t.finish}|${t.color}`; if (c.body && coat !== c.coat) { c.coat = coat; crowd.out(t.id); c.body.material = finish(t.finish, t.color); cover?.(c.body.material); crowd.add(t.id, { group: c.group, still: false }, 3); crowd.settle(); }
        for (const w of c.wheels) { const y = w.y ?? -t.box[1] / 2 + t.wheels.r; w.node.position.y = y + clamp(d.drop[w.i], -0.14, 0.2); w.node.rotation.set(0, 0, 0); if (w.flip) w.node.rotateY(Math.PI); if (w.i < 2) w.node.rotateY(-d.steer); w.node.rotateX(w.flip ? -d.spin[w.i] : d.spin[w.i]); }
        if (c.brake) c.brake.scale.setScalar(d.brake > 0.05 || d.loose > 0.95 ? 1 : 0.0001);
        if (dt) for (let i = 0; i < 4; i++) { const slip = d.on[i] ? d.slip[i] : 0; if (slip < 0.12) { c.was[i] = null; continue; } const [x, z] = t.wheels.at[i]; p.set(x, -t.box[1] / 2 + 0.03 + d.drop[i], z).applyQuaternion(turn).add(at); v.set(0.1, 0, 0).applyQuaternion(turn); const now = { p: p.clone(), l: [p.x - v.x, p.y, p.z - v.z], r: [p.x + v.x, p.y, p.z + v.z], dark: Math.min(0.62, slip) }, was = c.was[i]; if (!was || was.p.distanceTo(p) > 0.35) { if (was && was.p.distanceTo(p) < 3) mark(was, now, now.dark); c.was[i] = now; } if (slip > 0.35 && i > 1 && clock > c.puff) { c.puff = clock + 0.05; puffs.dust(p.x, p.y + 0.1, p.z, 0.55, '#e8e8ea', 1); } }
      }
      if (born) crowd.settle(); crowd.tick((id) => !!sim.things.get(id)?.alive);
      for (const [id, c] of cars) if (c && !sim.things.has(id)) { crowd.remove(id); c.group.removeFromParent(); cars.delete(id); }
    },
    clear() { next = 0; marks.visible = false; mg.attributes.color.array.fill(0); mg.attributes.color.needsUpdate = true; for (const c of cars.values()) c?.was.fill(null); },
    free() { crowd.free(); marks.removeFromParent(); mg.dispose(); for (const c of cars.values()) c?.group.removeFromParent(); for (const s of made.values()) for (const g of Object.values(s)) g.dispose(); cars.clear(); },
  };
}
