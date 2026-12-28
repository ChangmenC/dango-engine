// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Marks on surfaces (sim.mark): bullet holes, scorch, paint, footprints, own pictures. They bend over edges and hills, stick to what moves, and are all drawn at once.
import * as THREE from 'three/webgpu';
import { attribute, texture, uv } from 'three/tsl';
import { MARKS } from './schema.js';
const TILE = 256, ACROSS = 4, N = 4, V = (N + 1) ** 2, PLAIN = { splat: '#d8403a', foot: '#2b231b', arrow: '#ffffff', circle: '#ffffff' }, DEEP = { foot: 0.6 };

const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** Every shape is drawn by code around 0,0 in a square from -1 to 1. */
const DRAW = {
  hole(g, r) { const blob = (R, rough) => { g.beginPath(); for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, d = R * (1 - rough * r()); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill(); }; g.fillStyle = '#00000050'; blob(0.8, 0.45); g.fillStyle = '#a8a198e0'; blob(0.56, 0.4); g.fillStyle = '#4a453f'; blob(0.4, 0.25); g.fillStyle = '#060505'; blob(0.29, 0.12); g.strokeStyle = '#000000a0'; g.lineWidth = 0.022; for (let i = 0; i < 5; i++) { const a = r() * 6.283, l = 0.5 + r() * 0.42; g.beginPath(); g.moveTo(Math.cos(a) * 0.3, Math.sin(a) * 0.3); g.lineTo(Math.cos(a + 0.12) * l * 0.7, Math.sin(a + 0.12) * l * 0.7); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.stroke(); } },
  scorch(g, r) { const s = g.createRadialGradient(0, 0, 0, 0, 0, 0.92); s.addColorStop(0, '#080605f0'); s.addColorStop(0.35, '#0d0a08d8'); s.addColorStop(0.7, '#15100c60'); s.addColorStop(1, '#15100c00'); g.fillStyle = s; g.fillRect(-1, -1, 2, 2); for (let i = 0; i < 70; i++) { const a = r() * 6.283, l = 0.5 + r() * 0.45, w = 0.012 + r() * 0.05; g.fillStyle = `rgba(10,8,6,${0.1 + r() * 0.3})`; g.beginPath(); g.moveTo(Math.cos(a - w) * 0.25, Math.sin(a - w) * 0.25); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); g.lineTo(Math.cos(a + w) * 0.25, Math.sin(a + w) * 0.25); g.fill(); } },
  splat(g, r) { g.fillStyle = '#fff'; const n = 15, arms = Array.from({ length: n }, () => 0.4 + r() * 0.36); g.beginPath(); for (let i = 0; i <= n; i++) { const a = i / n * 6.283, b = (i + 0.5) / n * 6.283, c = (i + 1) / n * 6.283, d = arms[i % n], e = arms[(i + 1) % n]; if (!i) g.moveTo(Math.cos(a) * d, Math.sin(a) * d); g.quadraticCurveTo(Math.cos(b) * 0.36, Math.sin(b) * 0.36, Math.cos(c) * e, Math.sin(c) * e); } g.fill(); for (let i = 0; i < 26; i++) { const a = r() * 6.283, d = 0.45 + r() * 0.47, s = 0.02 + r() * 0.07 * (1.1 - d); g.beginPath(); g.ellipse(Math.cos(a) * d, Math.sin(a) * d, s * 1.7, s, a, 0, 6.3); g.fill(); } },
  foot(g) { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-0.1, -0.9); g.bezierCurveTo(0.34, -0.96, 0.42, -0.42, 0.27, -0.06); g.lineTo(-0.23, -0.06); g.bezierCurveTo(-0.42, -0.42, -0.36, -0.86, -0.1, -0.9); g.fill(); g.beginPath(); g.moveTo(-0.23, 0.22); g.lineTo(0.25, 0.22); g.bezierCurveTo(0.32, 0.72, 0.22, 0.9, 0.01, 0.9); g.bezierCurveTo(-0.22, 0.9, -0.3, 0.7, -0.23, 0.22); g.fill(); g.globalCompositeOperation = 'destination-out'; g.lineWidth = 0.05; for (const y of [-0.72, -0.54, -0.36, -0.2, 0.4, 0.58, 0.74]) { g.beginPath(); g.moveTo(-0.5, y + 0.04); g.lineTo(0.5, y - 0.04); g.stroke(); } g.globalCompositeOperation = 'source-over'; },
  crack(g, r) { g.strokeStyle = '#0a0807e0'; g.lineCap = 'round'; const go = (x, y, a, l, w) => { while (l > 0 && Math.hypot(x, y) < 0.93) { const s = 0.06 + r() * 0.08, nx = x + Math.cos(a) * s, ny = y + Math.sin(a) * s; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; a += (r() - 0.5) * 1.1; l -= s; w *= 0.87; if (r() < 0.22 && w > 0.012) go(x, y, a + (r() < 0.5 ? 0.9 : -0.9), l * 0.6, w * 0.7); } }; for (let i = 0; i < 7; i++) go(0, 0, i / 7 * 6.283 + r() * 0.5, 0.6 + r() * 0.5, 0.055); },
  arrow(g) { g.fillStyle = '#fff'; g.beginPath(); for (const [x, y] of [[0, -0.9], [0.62, -0.2], [0.24, -0.2], [0.24, 0.9], [-0.24, 0.9], [-0.24, -0.2], [-0.62, -0.2]]) g.lineTo(x, y); g.fill(); },
  circle(g) { g.strokeStyle = '#fff'; g.lineWidth = 0.12; g.beginPath(); g.arc(0, 0, 0.82, 0, 6.3); g.stroke(); },
};

/** pics: name -> texture of the game's own pictures. max: the oldest go first. */
export function createDecals({ stage, pics, max = 400 }) {
  const cv = document.createElement('canvas'); cv.width = cv.height = TILE * ACROSS; const g = cv.getContext('2d'), tiles = new Map(), map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const tile = (name) => {
    if (tiles.has(name)) return tiles.get(name); const i = tiles.size; if (i >= ACROSS * ACROSS) return tiles.values().next().value; const at = [i % ACROSS, Math.floor(i / ACROSS)]; g.save(); g.beginPath(); g.rect(at[0] * TILE, at[1] * TILE, TILE, TILE); g.clip(); g.translate((at[0] + 0.5) * TILE, (at[1] + 0.5) * TILE);
    let wide = 1; if (DRAW[name]) { g.scale(TILE / 2, TILE / 2); DRAW[name](g, dice(name.length * 7919 + name.charCodeAt(0))); } else { const im = pics.get(name)?.image; if (im) { wide = im.width / im.height; g.drawImage(im, -TILE / 2 + 4, -TILE / 2 + 4, TILE - 8, TILE - 8); } } g.restore(); map.needsUpdate = true; const t = { at, wide }; tiles.set(name, t); return t;
  };
  for (const m in MARKS) tile(m);
  const geo = new THREE.BufferGeometry(), make = (name, size) => { const a = new THREE.BufferAttribute(new Float32Array(max * V * size), size); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; }, pos = make('position', 3), nor = make('normal', 3), uvs = make('uv', 2), tint = make('tint', 4), index = [];
  for (let m = 0; m < max; m++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = m * V + y * (N + 1) + x, b = a + 1, c = a + N + 1, d = c + 1; index.push(a, c, b, b, c, d); } geo.setIndex(index); geo.setDrawRange(0, 0);
  const m = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), t = texture(map, uv()), c = attribute('tint', 'vec4'); m.colorNode = t.rgb.mul(c.rgb); m.opacityNode = t.a.mul(c.a);
  const mesh = new THREE.Mesh(geo, m); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 1; mesh.userData.fx = true; mesh.visible = false; stage.add(mesh);
  const marks = Array(max).fill(null); let next = 0, used = 0; const v = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion(), hue = new THREE.Color();
  const touch = (a, i) => { a.addUpdateRange(i * V * a.itemSize, V * a.itemSize); a.needsUpdate = true; }, shade = (i, k) => { const o = marks[i]; for (let j = 0; j < V; j++) tint.setXYZW(i * V + j, o ? o.color.r : 0, o ? o.color.g : 0, o ? o.color.b : 0, k); touch(tint, i); };
  const drop = (i) => { if (!marks[i]) return; marks[i] = null; for (let j = 0; j < V; j++) pos.setXYZ(i * V + j, 0, -9999, 0); touch(pos, i); };
  const put = (i, o) => { q.copy(o.body.rotation()); p.copy(o.body.translation()); for (let j = 0; j < V; j++) { v.fromArray(o.local, j * 3).applyQuaternion(q).add(p); pos.setXYZ(i * V + j, v.x, v.y, v.z); v.fromArray(o.turned, j * 3).applyQuaternion(q); nor.setXYZ(i * V + j, v.x, v.y, v.z); } touch(pos, i); touch(nor, i); };
  return {
    /** e: the event of sim.mark. */
    add(e, sim, clock) {
      const i = next, T = tile(e.what), h = e.size * 0.35 + 0.06; next = (next + 1) % max; used = Math.max(used, i + 1); n.fromArray(e.normal).normalize();
      if (Array.isArray(e.turn)) up.set(e.turn[0], e.turn.length > 2 ? e.turn[1] : 0, e.turn.at(-1)); else up.set(0, Math.abs(n.y) > 0.9 ? 0 : 1, Math.abs(n.y) > 0.9 ? -1 : 0); up.addScaledVector(n, -up.dot(n)); if (up.lengthSq() < 1e-6) up.set(n.y, n.z, n.x).addScaledVector(n, -(n.y * n.x + n.z * n.y + n.x * n.z)); up.normalize(); if (typeof e.turn === 'number') up.applyAxisAngle(n, e.turn * Math.PI / 180); side.crossVectors(up, n);
      const wide = e.size * T.wide * (e.flip ? -1 : 1), feel = (a, b) => { v.fromArray(e.at).addScaledVector(side, a * wide).addScaledVector(up, b * e.size); const hit = sim.ray([v.x + n.x * h, v.y + n.y * h, v.z + n.z * h], [-n.x, -n.y, -n.z], h * 2); return hit && (hit.id ?? null) === (e.on ?? null) ? hit : null; };
      const thing = e.on ? sim.things.get(e.on) : null, moves = thing && (thing.mass > 0 || thing.move || thing.walk), o = { on: e.on, color: hue.set(e.color ?? PLAIN[e.what] ?? '#ffffff').clone(), ends: e.life ? clock + e.life : Infinity, strong: (e.strength ?? 1) * (DEEP[e.what] ?? 1), body: moves ? thing.body : null, local: moves ? [] : null, turned: moves ? [] : null }; if (moves) { q.copy(thing.body.rotation()).invert(); p.copy(thing.body.translation()); }
      for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) {
        let a = x / N - 0.5, b = 0.5 - y / N, hit = feel(a, b); const j = i * V + y * (N + 1) + x; if (!hit) { let lo = 0, hi = 1; for (let s = 0; s < 6; s++) { const k = (lo + hi) / 2, r = feel(a * k, b * k); if (r) { lo = k; hit = r; } else hi = k; } a *= lo; b *= lo; } // over an edge: pulled back to where the surface ends
        const w = hit?.at ?? e.at, k = hit?.normal ?? e.normal; v.set(w[0] + k[0] * 0.004, w[1] + k[1] * 0.004, w[2] + k[2] * 0.004); pos.setXYZ(j, v.x, v.y, v.z); nor.setXYZ(j, ...k); uvs.setXY(j, (T.at[0] + 0.5 + a * 0.97) / ACROSS, 1 - (T.at[1] + 0.5 - b * 0.97) / ACROSS); if (moves) { v.sub(p).applyQuaternion(q); o.local.push(v.x, v.y, v.z); v.fromArray(k).applyQuaternion(q); o.turned.push(v.x, v.y, v.z); }
      }
      marks[i] = o; for (const a of [pos, nor, uvs]) touch(a, i); shade(i, o.strong); geo.setDrawRange(0, used * N * N * 6); mesh.visible = true;
    },
    tick(sim, clock) {
      if (!used) return; for (let i = 0; i < used; i++) { const o = marks[i]; if (!o) continue; const t = o.on && sim.things.get(o.on); if (o.on && !t?.alive || clock > o.ends) { drop(i); continue; } if (o.ends - clock < 1) shade(i, o.strong * (o.ends - clock)); if (o.body && !(o.still && o.body.isSleeping())) { put(i, o); o.still = o.body.isSleeping(); } }
    },
    clear() { for (let i = 0; i < used; i++) drop(i); used = next = 0; geo.setDrawRange(0, 0); mesh.visible = false; },
    /** For the rehearsal of the shaders: drawn, but nothing to see. */ warm() { mesh.visible = true; geo.setDrawRange(0, 6); return () => { if (!used) { mesh.visible = false; geo.setDrawRange(0, 0); } }; },
    get count() { return marks.filter(Boolean).length; }, free() { stage.remove(mesh); geo.dispose(); m.dispose(); map.dispose(); },
  };
}
