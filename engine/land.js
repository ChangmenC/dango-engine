// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Ground with hills. The height of every place is one formula, so rules, physics, pictures and scattered things agree without a file. Roads and rivers press their bed into it.
import { curveOf, piecesIn } from './curve.js';
const lerp = (a, b, t) => a + (b - a) * t, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * t * (t * (t * 6 - 15) + 10));
const dot = (n, x, y, seed) => { let h = Math.imul(n * 374761 + x * 668265263 + y * 1274126177 + seed * 69069, 0x9e3779b1); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
/** Smooth noise from -1 to 1, one bump per unit. */
const noise = (x, y, seed) => { const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), v = ease(y - j), n = (a, b) => dot(1, a, b, seed); return lerp(lerp(n(i, j), n(i + 1, j), u), lerp(n(i, j + 1), n(i + 1, j + 1), u), v) * 2 - 1; };

/** The hills alone, before roads and rivers. */
export function hills(L) {
  const [w, d] = L.size, [cx, base, cz] = L.at;
  return (x, z) => { let h = 0, a = 1, all = 0, f = 1 / L.wave; for (let i = 0; i < 4; i++) { h += noise(x * f + i * 17.3, z * f - i * 9.1, L.seed + i) * a; all += a; a *= 0.42; f *= 2.13; } h = base + h / all * 1.6 * L.hills; if (L.edge) { const r = Math.max(Math.abs(x - cx) / (w / 2), Math.abs(z - cz) / (d / 2)); h += L.edge * ease((r - 0.55) / 0.45); } for (const [fx, fz, r, y] of L.flat) { const q = Math.sqrt((x - fx) ** 2 + (z - fz) ** 2); if (q < r * 2) h = lerp(y ?? base, h, ease(q / r - 1)); } return h; };
}

/** -> { height(x, z), x0, z0, nx, nz, cell, heights } ; heights: columns along x, rows along z, as drawn and as felt by physics. at, size: one tile of an endless land */
export function land(scene, at = scene.land.at, size = scene.land.size) {
  const L = scene.land, [w, d] = size, [cx, base, cz] = at, beds = scene.strips.filter((s) => !s.hidden && s.path).flatMap((s) => piecesIn(curveOf(scene, s.id), [cx - w / 2 - 60, cz - d / 2 - 60, cx + w / 2 + 60, cz + d / 2 + 60]).map((c) => ({ c, half: s.water ? s.width / 2 + 0.4 : Math.max(s.width / 2, ...scene.strips.filter((o) => o.along === s.id && !o.water).flatMap((o) => [o.side ?? 0].flat().map((x) => Math.abs(x) + o.width / 2))) + 0.6, low: s.water ? s.depth ?? 1.5 : Math.min(0.12, s.thick * 0.6), water: s.water, lift: s.lift ?? 0 })));
  const raw = hills(L);
  const cell = Math.max(L.cell, Math.sqrt(w * d / 160000)), nx = Math.max(2, Math.round(w / cell)), nz = Math.max(2, Math.round(d / cell)), sx = w / nx, sz = d / nz, /* a few millimetres aside: physics misses the ground under a ray that runs exactly along an edge, and people write round numbers */ mx = cx + 0.0073, mz = cz + 0.0031, x0 = mx - w / 2, z0 = mz - d / 2, heights = new Float32Array((nx + 1) * (nz + 1)), far = new Float32Array(heights.length).fill(1e9), bed = new Float32Array(heights.length);
  // Beds: walk along every path and note the nearest one for the ground around it.
  for (const b of beds) { const reach = b.half + L.blend, own = new Map(), [bx, bz, ex, ez] = b.c.box; if (bx > cx + w / 2 + reach || ex < cx - w / 2 - reach || bz > cz + d / 2 + reach || ez < cz - d / 2 - reach) continue; for (let s = 0; s <= b.c.length; s += Math.min(sx, sz) * 0.7) { const p = b.c.at(s, 0, b.lift).at, i0 = Math.max(0, Math.ceil((p[0] - reach - x0) / sx)), i1 = Math.min(nx, Math.floor((p[0] + reach - x0) / sx)), j0 = Math.max(0, Math.ceil((p[2] - reach - z0) / sz)), j1 = Math.min(nz, Math.floor((p[2] + reach - z0) / sz)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = (x0 + i * sx - p[0]) ** 2 + (z0 + j * sz - p[2]) ** 2, k = j * (nx + 1) + i, old = own.get(k); if (q < reach * reach && (!old || q < old[0])) own.set(k, [q, p[1]]); } }
    for (const [k, [q, y]] of own) { const r = Math.sqrt(q), out = Math.max(0, r - b.half), t = b.water ? y - b.low * (1 - ease(r / b.half)) + (r > b.half * 0.8 ? 0.25 * ease((r / b.half - 0.8) / 0.2) : 0) : y - b.low; if (out < far[k]) { far[k] = out; bed[k] = t; } } }
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const k = j * (nx + 1) + i, h = raw(x0 + i * sx, z0 + j * sz); heights[k] = far[k] < 1e9 ? lerp(bed[k], h, ease(far[k] / L.blend)) : h; }
  /** The same two triangles per field that physics and picture use. */
  const height = (x, z) => { const u = Math.max(0, Math.min(nx - 1e-6, (x - x0) / sx)), v = Math.max(0, Math.min(nz - 1e-6, (z - z0) / sz)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * (nx + 1) + i, h00 = heights[k], h10 = heights[k + 1], h01 = heights[k + nx + 1], h11 = heights[k + nx + 2]; return a + b <= 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b); };
  return { height, mx, mz, x0, z0, nx, nz, sx, sz, heights, inside: (x, z) => x >= x0 && x <= x0 + w && z >= z0 && z <= z0 + d };
}
const kept = new WeakMap();
export const landOf = (scene) => { if (!scene.land) return null; if (!kept.has(scene)) kept.set(scene, scene.land.endless ? endless(scene) : land(scene)); return kept.get(scene); };
/** Land without an end, in square tiles that are made when somebody asks for them. Each is worked out one field wider than it is, so that light and shade run on over the edges. */
function endless(scene) {
  const L = scene.land, S = scene.areas.size, cell = L.cell, n = Math.round(S / cell), tiles = new Map(), most = Math.ceil(5 * (scene.look.view / S + 2.5) ** 2);
  const tile = (i, j) => { const k = `${i},${j}`; let t = tiles.get(k); if (t) return t; const g = land(scene, [i * S, L.at[1], j * S], [S + 2 * cell, S + 2 * cell]), H = g.heights, W = n + 3, heights = new Float32Array((n + 1) ** 2), turned = new Float32Array(heights.length), positions = new Float32Array(heights.length * 3), normals = new Float32Array(heights.length * 3); let lo = Infinity, hi = -Infinity;
    for (let b = 0; b <= n; b++) for (let a = 0; a <= n; a++) { const q = (b + 1) * W + a + 1, o = b * (n + 1) + a, h = H[q], x = (H[q - 1] - H[q + 1]) / (2 * cell), z = (H[q - W] - H[q + W]) / (2 * cell), m = 1 / Math.sqrt(x * x + 1 + z * z); heights[o] = turned[a * (n + 1) + b] = h; if (h < lo) lo = h; if (h > hi) hi = h; positions.set([g.x0 + (a + 1) * cell, h, g.z0 + (b + 1) * cell], o * 3); normals.set([x * m, m, z * m], o * 3); }
    t = { height: g.height, mx: g.mx, mz: g.mz, nx: n, nz: n, heights, turned, positions, normals, lo, hi }; tiles.set(k, t); if (tiles.size > most) tiles.delete(tiles.keys().next().value); return t; };
  return { tile, n, height: (x, z) => tile(Math.round((x - 0.0073) / S), Math.round((z - 0.0031) / S)).height(x, z), inside: () => true };
}
/** Corners for the picture. */
export function mesh(l) { const n = (l.nx + 1) * (l.nz + 1), positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), W = l.nx + 1, H = l.heights; for (let j = 0; j <= l.nz; j++) for (let i = 0; i <= l.nx; i++) { const k = j * W + i, a = H[k - (i > 0 ? 1 : 0)], b = H[k + (i < l.nx ? 1 : 0)], c = H[k - (j > 0 ? W : 0)], d = H[k + (j < l.nz ? W : 0)], x = (a - b) / (l.sx * (i > 0 && i < l.nx ? 2 : 1)), z = (c - d) / (l.sz * (j > 0 && j < l.nz ? 2 : 1)), m = 1 / Math.sqrt(x * x + 1 + z * z); positions.set([l.x0 + i * l.sx, H[k], l.z0 + j * l.sz], k * 3); normals.set([x * m, m, z * m], k * 3); } return { positions, normals }; }
