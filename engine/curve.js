// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Smooth paths: roads, rivers, rails, fences and whatever stands along them. Only + - * / and roots, so Node and every browser get the same numbers.
const lerp = (a, b, t) => a + (b - a) * t;
/** points: [[x, y, z], ...], the path goes through all of them. -> { length, loop, at, near, bend } */
export function curve(points, loop = false, ends = null /* the points before and after, if this is a piece of a longer path */) {
  const n = points.length, seg = loop ? n : n - 1, p = (i) => (loop ? points[(i + n) % n] : i < 0 ? ends?.[0] ?? points[0].map((v, k) => 2 * v - points[1][k]) : i >= n ? ends?.[1] ?? points[n - 1].map((v, k) => 2 * v - points[n - 2][k]) : points[i]), raw = [];
  for (let i = 0; i < seg; i++) { // centripetal Catmull-Rom: no loops and no overshoot where points are close together
    const q = [p(i - 1), p(i), p(i + 1), p(i + 2)], gap = (a, b) => Math.sqrt(Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)) || 1e-4, t0 = 0, t1 = gap(q[0], q[1]), t2 = t1 + gap(q[1], q[2]), t3 = t2 + gap(q[2], q[3]), m = Math.max(8, Math.ceil((t2 - t1) ** 2 * 4));
    const mix = (a, b, ta, tb, t) => a.map((v, k) => (v * (tb - t) + b[k] * (t - ta)) / (tb - ta));
    for (let j = 0; j < m; j++) { const t = lerp(t1, t2, j / m), a = mix(q[0], q[1], t0, t1, t), b = mix(q[1], q[2], t1, t2, t), c = mix(q[2], q[3], t2, t3, t); raw.push(mix(mix(a, b, t0, t2, t), mix(b, c, t1, t3, t), t1, t2, t)); }
  }
  raw.push([...p(seg)]); const cum = [0]; for (let i = 1; i < raw.length; i++) cum.push(cum[i - 1] + Math.sqrt((raw[i][0] - raw[i - 1][0]) ** 2 + (raw[i][1] - raw[i - 1][1]) ** 2 + (raw[i][2] - raw[i - 1][2]) ** 2));
  const length = cum.at(-1), N = Math.max(2, Math.ceil(length * 2)), step = length / N, P = [], D = []; for (let i = 0, j = 0; i <= N; i++) { const s = i * step; while (j < cum.length - 2 && cum[j + 1] < s) j++; const t = Math.min(1, (s - cum[j]) / (cum[j + 1] - cum[j] || 1)); P.push(raw[j].map((v, k) => lerp(v, raw[j + 1][k], t))); }
  const clip = (i) => (loop ? ((i % N) + N) % N : Math.max(0, Math.min(N, i))); for (let i = 0; i <= N; i++) { const a = P[clip(i - 1)], b = P[clip(i + 1)], x = b[0] - a[0], z = b[2] - a[2], l = Math.sqrt(x * x + z * z) || 1; D.push([x / l, (b[1] - a[1]) / l, z / l]); }
  if (ends) { D[0] = heading(ends[0], points[0], points[1]); D[N] = heading(points[n - 2], points[n - 1], ends[1]); }
  const wrap = (s) => (loop ? ((s % length) + length) % length : Math.max(0, Math.min(length, s)));
  const box = [Infinity, Infinity, -Infinity, -Infinity]; for (const q of P) { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[2]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[2]); }
  return { length, loop, box,
    /** The place `s` metres from the start, `side` metres to the right, `up` metres higher. dir: along the path, level; slope: rise per metre; yaw: degrees, so that a thing's depth follows the path. */
    at(s, side = 0, up = 0) { const f = wrap(s) / step, i = Math.min(N - 1, Math.floor(f)), t = f - i, a = P[i], b = P[i + 1], c = D[i], d = D[i + 1], x = lerp(c[0], d[0], t), z = lerp(c[2], d[2], t), l = Math.sqrt(x * x + z * z) || 1, dir = [x / l, 0, z / l]; return { at: [lerp(a[0], b[0], t) - dir[2] * side, lerp(a[1], b[1], t) + up, lerp(a[2], b[2], t) + dir[0] * side], dir, slope: lerp(c[1], d[1], t), get yaw() { return Math.atan2(dir[0], dir[2]) * 180 / Math.PI; } }; },
    /** Where on the path a place is: s metres from the start, side (+ right), up, distance to the middle line. `from`: the last s; looks only `reach` metres around it, which tells crossing roads apart. */
    near([x, y, z], from = null, reach = 15) { let best = Infinity, k = 0, u = 0; const a = from === null ? 0 : Math.floor((from - reach) / step), b = from === null ? N : Math.ceil((from + reach) / step); for (let q = a; q < b; q++) { if (!loop && (q < 0 || q >= N)) continue; const i = loop ? ((q % N) + N) % N : q, c = P[i], d = P[i + 1], e = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], t = Math.max(0, Math.min(1, ((x - c[0]) * e[0] + (y - c[1]) * e[1] + (z - c[2]) * e[2]) / (step * step))), h = (c[0] + e[0] * t - x) ** 2 + (c[1] + e[1] * t - y) ** 2 + (c[2] + e[2] * t - z) ** 2; if (h < best) { best = h; k = i; u = t; } } const c = P[k], d = P[k + 1], w = D[k], m = [lerp(c[0], d[0], u), lerp(c[1], d[1], u), lerp(c[2], d[2], u)]; return { s: (k + u) * step, side: (x - m[0]) * -w[2] + (z - m[2]) * w[0], up: y - m[1], distance: Math.sqrt(best) }; },
    /** The tightest bend: [radius, place]. */
    bend() { let r = Infinity, at = P[0]; for (let i = loop ? 0 : 2; i < (loop ? N : N - 1); i++) { const a = D[clip(i - 2)], b = D[clip(i + 2)], x = b[0] - a[0], z = b[2] - a[2], v = 4 * step / (Math.sqrt(x * x + z * z) || 1e-9); if (v < r) { r = v; at = P[i]; } } return [r, at]; } };
}

const gap = (a, b) => Math.sqrt(Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2)) || 1e-4;
/** The direction of the smooth path in its point b. Two pieces that meet there come to the very same numbers. */
const heading = (a, b, c) => { const t = gap(a, b), u = gap(b, c), v = b.map((n, k) => (n - a[k]) / t - (c[k] - a[k]) / (t + u) + (c[k] - n) / u), l = Math.sqrt(v[0] ** 2 + v[2] ** 2) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
/** A path without an end, both ways: the points are a pattern, the last of them is the first of the next round. level(i, x, z): the height of point i of the pattern when it comes to lie there. Works like curve(), s may be any number. */
export function endless(points, level = (i) => points[i][1]) {
  const n = points.length - 1, [dx, , dz] = points[n].map((v, k) => v - points[0][k]), step = Math.sqrt(dx * dx + dz * dz), rounds = new Map(), starts = new Map([[0, 0]]); let last = 0;
  const place = (j) => { const k = Math.floor(j / n), i = j - k * n, x = points[i][0] + k * dx, z = points[i][2] + k * dz; return [x, level(i, x, z), z]; };
  const round = (k) => { let c = rounds.get(k); if (!c) { rounds.set(k, c = curve(Array.from({ length: n + 1 }, (_, i) => place(k * n + i)), false, [place(k * n - 1), place(k * n + n + 1)])); if (rounds.size > 24) for (const old of rounds.keys()) if (Math.abs(old - k) > 9) { rounds.delete(old); break; } } return c; };
  const start = (k) => { if (!starts.has(k)) { let i = k; while (!starts.has(i)) i -= Math.sign(k); for (; i < k; i++) starts.set(i + 1, starts.get(i) + round(i).length); for (; i > k; i--) starts.set(i - 1, starts.get(i) - round(i - 1).length); } return starts.get(k); };
  const find = (s) => { while (s < start(last)) last--; while (s >= start(last + 1)) last++; return last; }, about = (x, z) => Math.floor(((x - points[0][0]) * dx + (z - points[0][2]) * dz) / (step * step));
  return { length: Infinity, endless: true, loop: false, box: [-Infinity, -Infinity, Infinity, Infinity], /** Metres of road per metre as the crow flies. */ winding: Math.min(3, Math.max(1, round(0).length / step)),
    at(s, side, up) { const k = find(s); return round(k).at(s - start(k), side, up); },
    near(p, from = null, reach = 15) { const k = about(p[0], p[2]), a = from === null ? k - 1 : find(from - reach), b = from === null ? k + 1 : find(from + reach); let best = null; for (let q = a; q <= b; q++) { const r = round(q).near(p, from === null ? null : from - start(q), reach); if (!best || r.distance < best.distance) best = { ...r, s: r.s + start(q) }; } return best; },
    bend: () => round(0).bend(),
    /** The rounds that come into a box [x from, z from, x to, z to], as curves with an end; begin: metres before each. */
    pieces([a, b, c, d]) { const l = [[a, b], [a, d], [c, b], [c, d]].map((p) => about(...p)), out = []; for (let k = Math.min(...l) - 1; k <= Math.max(...l) + 1; k++) { const r = round(k), q = r.box; if (q[0] <= c && q[2] >= a && q[1] <= d && q[3] >= b) out.push(Object.assign(r, { begin: start(k) })); } return out; } };
}
/** A curve, or the parts of an endless one near a box. */
export const piecesIn = (c, box) => (c.endless ? c.pieces(box) : [c]);

const kept = new WeakMap();
/** The curve of a strip, or of the strip it runs along. One per scene and id. */
export function curveOf(scene, id) { let m = kept.get(scene); if (!m) kept.set(scene, m = new Map()); const s = scene.strips.find((x) => x.id === id); if (!s) return null; const key = s.along ?? s.id; if (!m.has(key)) { const o = scene.strips.find((x) => x.id === key); m.set(key, o.endless ? endless(o.path, o.level) : curve(o.path, o.loop)); } return m.get(key); }

/** The body of a strip: a bar of width x thick swept along the path, its top at the path plus lift. -> { positions, normals, indices, tones } (tones: which colour, per corner) */
export function sweep(c, s) {
  const positions = [], normals = [], indices = [], tones = [], from = c.endless ? s.from : Math.max(0, s.from ?? 0), to = Math.min(c.length, s.to ?? c.length), whole = c.loop && from === 0 && to === c.length && !s.dash, runs = [];
  if (s.dash) for (let a = from; a < to - 0.01; a += s.dash[0] + s.dash[1]) runs.push([a, Math.min(to, a + s.dash[0]), 0]); else if (s.every) { const n = Math.max(1, Math.round((to - from) / s.every / s.color.length) * s.color.length), l = (to - from) / n; for (let i = 0; i < n; i++) runs.push([from + i * l, from + (i + 1) * l, i % s.color.length]); } else runs.push([from, to, 0]);
  const point = (p, n, tone) => { positions.push(p[0], p[1], p[2]); normals.push(n[0], n[1], n[2]); tones.push(tone); return positions.length / 3 - 1; }, quad = (a, b, c2, d) => indices.push(a, b, c2, a, c2, d);
  for (const side of [s.side ?? 0].flat()) for (const [a, b, tone] of runs) {
    const cuts = [a]; let last = c.at(a); for (let x = a + 0.5; x < b - 0.25; x += 0.5) { const q = c.at(x); if (x - cuts.at(-1) >= 8 || Math.abs(q.dir[0] - last.dir[0]) + Math.abs(q.dir[2] - last.dir[2]) + Math.abs(q.slope - last.slope) > 0.035) { cuts.push(x); last = q; } } cuts.push(b);
    let old = null; cuts.forEach((x, i) => { const end = whole && x >= c.length - 1e-6 ? c.at(0) : c.at(x), k = end.slope, l = Math.sqrt(1 + k * k), up = [-end.dir[0] * k / l, 1 / l, -end.dir[2] * k / l], r = [-end.dir[2], 0, end.dir[0]], h = s.width / 2, top = s.lift ?? 0, L = [end.at[0] + r[0] * (side - h), end.at[1] + top, end.at[2] + r[2] * (side - h)], R = [end.at[0] + r[0] * (side + h), end.at[1] + top, end.at[2] + r[2] * (side + h)], low = (p) => [p[0], p[1] - s.thick, p[2]], neg = (v) => v.map((n) => -n);
      const now = [point(L, up, tone), point(R, up, tone), point(R, r, tone), point(low(R), r, tone), point(low(R), neg(up), tone), point(low(L), neg(up), tone), point(low(L), neg(r), tone), point(L, neg(r), tone)]; if (old) for (let f = 0; f < 8; f += 2) quad(old[f], old[f + 1], now[f + 1], now[f]);
      if ((i === 0 || i === cuts.length - 1) && !whole && !(s.every && !s.dash && i && b < to - 0.01) && !(s.every && !s.dash && !i && a > from + 0.01)) { const n = i ? end.dir : neg(end.dir), e = [point(L, n, tone), point(R, n, tone), point(low(R), n, tone), point(low(L), n, tone)]; i ? quad(e[0], e[1], e[2], e[3]) : quad(e[3], e[2], e[1], e[0]); } old = now; });
  }
  return { positions, normals, indices, tones };
}
