// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Everybody who walks besides the player: finds a way around walls, climbs steps, falls, keeps a distance. Same result in Node and in the browser.
const CELL = 0.4, STEP = 0.35, DROP = 2.2, LIMIT = 4000, WIDE = 40000, PART = 40, DT = 1 / 60;
const V = (a) => ({ x: a[0], y: a[1], z: a[2] }), flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** The walkable ground, looked up when it is needed and remembered. All places are FEET positions. */
export function createGround(world, RAPIER, things) {
  let known = new Map(), fresh = 0, risky = null /* the hazards: thousands of other things need not be asked at every place */; const avoid = new Map(); /* where somebody got stuck, and in which step */ const F = RAPIER.QueryFilterFlags, FIXED = F.ONLY_FIXED | F.EXCLUDE_SENSORS, upright = { x: 0, y: 0, z: 0, w: 1 }, shapes = new Map();
  const shape = (r, h) => { const k = `${r}|${h}`; if (!shapes.has(k)) shapes.set(k, new RAPIER.Capsule(Math.max(0.01, (h - STEP) / 2 - r * 0.9), r * 0.9)); return shapes.get(k); };
  /** Height of the floor at x, z for somebody who stands at height y next to it; null when there is none or something is in the way. */
  const stand = (x, z, y, r, h) => {
    if (avoid.size && avoid.has((Math.round(x / CELL) + 4e6) * 8388608 + Math.round(z / CELL))) return null;
    const hit = world.castRay(new RAPIER.Ray({ x, y: y + STEP + 0.05, z }, { x: 0, y: -1, z: 0 }), STEP + 0.05 + DROP, true, FIXED); if (!hit || hit.timeOfImpact <= 0) return null;
    const floor = y + STEP + 0.05 - hit.timeOfImpact; if (world.intersectionWithShape({ x, y: floor + STEP + (h - STEP) / 2, z }, upright, shape(r, h), FIXED)) return null;
    risky ??= [...things.values()].filter((t) => t.kind === 'hazard'); for (const t of risky) if (t.alive && Math.abs(x - t.at[0]) < (t.box?.[0] ?? 1) / 2 + r && Math.abs(z - t.at[2]) < (t.box?.[2] ?? 1) / 2 + r && Math.abs(floor - t.at[1]) < 1.5) return null;
    return floor;
  };
  let was = [0, 0, 0]; const num = (i, k, y) => ((i + 4e6) * 8388608 + k + 4e6) * 128 + (y & 127) /* numbers instead of texts: asked a million times */, sizes = new Map(), sized = (r, h) => { if (was[0] === r && was[1] === h) return was[2]; const s = `${r}|${h}`; if (!sizes.has(s)) sizes.set(s, sizes.size); was = [r, h, sizes.get(s)]; return was[2]; }; let lastPart = null, lastMap = null;
  const cell = (i, k, y, r, h) => { if (avoid.size && avoid.has((i + 4e6) * 8388608 + k)) return null; const a = Math.floor(i / PART), b = Math.floor(k / PART), part = (a + 1e6) * 4e6 + b + 1e6; let m = lastPart === part && lastMap; if (!m) { m = known.get(part); if (!m) known.set(part, m = new Map()); lastPart = part; lastMap = m; } const s = sized(r, h); let by = m.get(s); if (!by) m.set(s, by = new Map()); const Y = Math.round(y * 4), key = ((i - a * PART) * PART + k - b * PART) * 65536 + Y; let v = by.get(key); if (v === undefined) fresh++, by.set(key, v = stand(i * CELL, k * CELL, y, r, h)); return v; };
  const wipe = () => { known = new Map(); lastMap = null; };
  /** Can one walk straight from a to b? */
  const line = function* (a, b, r, h) { const d = flat(a, b), n = Math.max(1, Math.ceil(d / 0.25)); let y = a[1]; for (let i = 1; i <= n; i++) { if (i % 100 === 0) yield; /* a long line is thousands of rays: not all in one step */ const f = stand(a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n, y, r, h); if (f === null || f - y > STEP) return false; y = f; } return Math.abs(y - b[1]) < 0.8; }, finish = (job) => { for (;;) { const n = job.next(); if (n.done) return n.value; } }, clear = (...a) => finish(line(...a));
  /** Corners to walk along, the last one is the goal. `whole` is false when the goal cannot be reached: then it ends at the nearest place. */
  const search = function* (from, to, r = 0.35, h = 1.5) { // pauses now and then, so that a long way can be worked out over several frames
    if (yield* line(from, to, r, h)) return { points: [[...to]], whole: true };
    const open = [], best = new Map(), push = (n) => { let i = open.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (open[p].f <= n.f) break; open[i] = open[p]; i = p; } open[i] = n; };
    const pop = () => { const top = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].f < open[c].f) c++; if (open[c].f >= n.f) break; open[i] = open[c]; i = c; } open[i] = n; } return top; };
    const visit = (i, k, y, g, prev) => { const key = `${i},${k},${Math.round(y * 2)}`; if ((best.get(key) ?? Infinity) <= g) return; best.set(key, g); const at = [i * CELL, y, k * CELL], left = Math.hypot(at[0] - to[0], at[2] - to[2]) + Math.abs(y - to[1]) * 0.5; push({ i, k, y, g, f: g + left * 1.25 /* straight for the goal: far fewer places to look at, hardly longer ways */, left, prev, at, key }); };
    const bi = Math.floor(from[0] / CELL), bk = Math.floor(from[2] / CELL); for (let wide = 0; wide < 3 && !open.length; wide++) /* pushed into a corner: from the nearest free place */ for (let di = -wide; di <= 1 + wide; di++) for (let dk = -wide; dk <= 1 + wide; dk++) { const y = cell(bi + di, bk + dk, from[1], r, h); if (y !== null) visit(bi + di, bk + dk, y, flat(from, [(bi + di) * CELL, 0, (bk + dk) * CELL]), null); }
    let end = null, near = null;
    for (let count = 0; open.length && count < LIMIT; count++) {
      if (fresh > 150 || count % 200 === 199) { fresh = 0; yield; }
      const n = pop(); if (best.get(n.key) < n.g) continue; if (!near || n.left < near.left) near = n;
      if (flat(n.at, to) < CELL * 1.5 && Math.abs(n.y - to[1]) < 0.8) { end = n; break; }
      const side = {}; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = cell(n.i + di, n.k + dk, n.y, r, h), ok = y !== null && y - n.y <= STEP; side[`${di},${dk}`] = ok; if (ok) visit(n.i + di, n.k + dk, y, n.g + CELL, n); }
      for (const [di, dk] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (side[`${di},0`] && side[`0,${dk}`]) { const y = cell(n.i + di, n.k + dk, n.y, r, h); if (y !== null && y - n.y <= STEP) visit(n.i + di, n.k + dk, y, n.g + CELL * 1.41421356, n); }
    }
    const list = []; for (let n = end ?? near; n; n = n.prev) list.push(n.at); list.reverse(); if (end) list.push([...to]); if (!list.length) return { points: [], whole: false };
    const points = []; let at = from; for (let i = 0; i < list.length;) { let j = i, far = list.length - 1; while (j < far) { const m = Math.ceil((j + far) / 2); if (yield* line(at, list[m], r, h)) j = m; else far = m - 1; } yield; /* the farthest place in a straight line */ points.push(list[j]); at = list[j]; i = j + 1; } return { points, whole: !!end };
  };
  /** The same as clear(), but with the places already known: strict at corners, and many times cheaper. */
  const open = (a, b, r, h) => { const d = flat(a, b), n = Math.max(1, Math.ceil(d / 0.3)); let y = a[1]; for (let q = 1; q <= n; q++) { const x = (a[0] + (b[0] - a[0]) * q / n) / CELL, z = (a[2] + (b[2] - a[2]) * q / n) / CELL, i = Math.floor(x), k = Math.floor(z); let top = -Infinity; for (let c = 0; c < 4; c++) { const di = c & 1, dk = c >> 1; if (di && x - i < 0.02 || dk && z - k < 0.02) continue; const f = cell(i + di, k + dk, y, r, h); if (f === null || f - y > STEP) return false; top = Math.max(top, f); } y = top; } return Math.abs(y - b[1]) < 0.8; };
  /** For many with the same goal: worked out once, from the goal outwards, until everybody who asks is reached. Every place then knows the next one on the way. askers: feet. */
  const flow = function* (to, r, h, askers) {
    let whole = true, goal = to; const NEAR = [[0, 0], [1, 0], [0, 1], [1, 1]];
    for (let round = 0; ; round++) {
      const done = new Map(), open = [], push = (n) => { let i = open.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (open[p].g <= n.g) break; open[i] = open[p]; i = p; } open[i] = n; }, pop = () => { const top = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].g < open[c].g) c++; if (open[c].g >= n.g) break; open[i] = open[c]; i = c; } open[i] = n; } return top; };
      const best = new Map(), visit = (i, k, y, g, next) => { const key = num(i, k, Math.round(y * 2)); if ((best.get(key) ?? Infinity) <= g) return; best.set(key, g); push({ i, k, y, g, next, key }); };
      const bi = Math.floor(goal[0] / CELL), bk = Math.floor(goal[2] / CELL); for (let wide = 0; wide < 4 && !open.length; wide++) for (let i = -wide; i <= wide + 1; i++) for (let k = -wide; k <= wide + 1; k++) { const y = cell(bi + i, bk + k, goal[1], r, h); if (y !== null) visit(bi + i, bk + k, y, flat(goal, [(bi + i) * CELL, 0, (bk + k) * CELL]), null); }
      let left = askers.map((p) => { const i = Math.floor(p[0] / CELL), k = Math.floor(p[2] / CELL); return NEAR.map(([a, b]) => { const y = cell(i + a, k + b, p[1], r, h); return y === null ? null : num(i + a, k + b, Math.round(y * 2)); }).filter((q) => q !== null); }).filter((l) => l.length), found = 0, count = 0, until = Infinity;
      for (; open.length && count < WIDE; count++) {
        if (fresh > 150 || count % 200 === 199) { fresh = 0; yield; if (count % 1000 < 200 || !left.length) { const was = left.length; left = left.filter((l) => !l.some((q) => done.has(q))); found += was - left.length; if (!left.length) until = Math.min(until, open[0].g + 2); } }
        const n = pop(); if (best.get(n.key) < n.g) continue; done.set(n.key, n); if (n.g > until) break;
        for (let di = -1; di <= 1; di++) for (let dk = -1; dk <= 1; dk++) { if (!di && !dk) continue; const i = n.i + di, k = n.k + dk; let y = cell(i, k, n.y, r, h); if (y === null) y = cell(i, k, n.y + 1.8, r, h); /* a ledge to jump down from */ if (y === null || n.y - y > STEP) continue;
          const f = cell(n.i, n.k, y, r, h); if (f === null || Math.abs(f - n.y) > 0.06) continue; if (di && dk) { const a = cell(n.i, k, y, r, h), b = cell(i, n.k, y, r, h); if (a === null || b === null || a - y > STEP || b - y > STEP) continue; }
          visit(i, k, y, n.g + (di && dk ? CELL * 1.41421356 : CELL), n); }
      }
      found += left.filter((l) => l.some((q) => done.has(q))).length; if (found || round || !askers.length) return { done, whole, goal, full: count >= WIDE };
      const s = yield* search(askers[0], to, r, h); if (!s.points.length) return { done, whole: false, goal }; whole = false; goal = s.points.at(-1); // nobody can get there: one finds the nearest place, the others follow
    }
  };
  /** The next corners on the way of a flow, for at least `far` metres. null: the flow does not come by here. */
  const follow = (at, map, r, h, far) => {
    const i0 = Math.floor(at[0] / CELL), k0 = Math.floor(at[2] / CELL); let n = null, g = Infinity; for (let wide = 0; wide < 3 && !n; wide++) for (let i = i0 - wide; i <= i0 + 1 + wide; i++) for (let k = k0 - wide; k <= k0 + 1 + wide; k++) { const y = cell(i, k, at[1], r, h); if (y === null || y - at[1] > STEP) continue; const m = map.done.get(num(i, k, Math.round(y * 2))), d = m && m.g + flat(at, [i * CELL, 0, k * CELL]); if (m && d < g) { g = d; n = m; } } if (!n) return null;
    const list = []; for (let m = n, s = 0; m && s < far * 1.6 + 6; m = m.next, s += CELL) list.push([m.i * CELL, m.y, m.k * CELL]); const ends = list.length && !(() => { let m = n; for (let q = 1; q < list.length; q++) m = m.next; return m.next; })(); if (ends) list.push([...map.goal]);
    const points = []; let from = at, way = 0; for (let i = 0; i < list.length && way < far;) { let j = i, last = list.length - 1; while (j < last) { const m = Math.ceil((j + last) / 2); if (open(from, list[m], r, h)) j = m; else last = m - 1; } points.push(list[j]); way += flat(from, list[j]); from = list[j]; i = j + 1; } return points;
  };
  const path = (...a) => finish(search(...a));
  /** The floor when everything around the place is free and flat, otherwise null: there nothing can happen to somebody who walks. */
  const plain = (x, z, y, r, h) => { const i = Math.floor(x / CELL), k = Math.floor(z / CELL), f = cell(i, k, y, r, h); if (f === null || Math.abs(f - y) > 0.06) return null; for (let c = 1; c < 4; c++) { const g = cell(i + (c & 1), k + (c >> 1), y, r, h); if (g === null || Math.abs(g - f) > 0.004) return null; } return f; };
  return { path, search, plain, flow, follow, clear, stand, danger(gone) { risky = null; if (gone) wipe(); }, forget: (box) => { risky = null; lastMap = null; if (!box) { known = new Map(); avoid.clear(); return; } const [a, b, c, d] = box.map((v) => Math.floor(v / CELL / PART)); for (let i = a; i <= c; i++) for (let k = b; k <= d; k++) known.delete((i + 1e6) * 4e6 + k + 1e6); }, block: (x, z, frame) => { avoid.set((Math.round(x / CELL) + 4e6) * 8388608 + Math.round(z / CELL), frame); }, /** What was in the way may have been pushed aside or opened: after 20 seconds such a place is tried again. */ retry(frame) { for (const [k, f] of avoid) if (frame - f > 1200) avoid.delete(k); } };
}

export function createWalkers({ world, RAPIER, things, sim, scene, mover }) {
  const ground = createGround(world, RAPIER, things), ctl = world.createCharacterController(0.02), solid = 0xffffffed /* everything but walkers and the player */, F = RAPIER.QueryFilterFlags; let list = [], stale = true, moved = false, parts = [], queue = [] /* who waits for a way of his own: first come, first served */; const flows = new Map() /* ways for many with one goal */, MANY = 4;
  ctl.setUp({ x: 0, y: 1, z: 0 }); ctl.enableAutostep(STEP, 0.15, false); ctl.enableSnapToGround(0.3); ctl.setMaxSlopeClimbAngle(50 * Math.PI / 180); ctl.setApplyImpulsesToDynamicBodies(true); ctl.setCharacterMass(60);
  const all = () => { if (stale) { list = [...things.values()].filter((t) => t.kind === 'walker'); stale = false; } return list; };
  /** Who stands near a place, in the order of the crew: asking everybody about everybody takes most of the time from some hundred walkers on. */
  const neighbours = (crew, spots) => {
    let wide = 0.5; for (const t of crew) wide = Math.max(wide, t.capsule[0]); wide = wide * 2 + 0.25; const grid = new Map(), key = (i, k) => (i + 1e6) * 4e6 + k + 1e6;
    spots.forEach((p, n) => { const q = key(Math.floor(p[0] / wide), Math.floor(p[2] / wide)), c = grid.get(q); if (c) c.push(n); else grid.set(q, [n]); });
    return (at) => { const i = Math.floor(at[0] / wide), k = Math.floor(at[2] / wide), out = []; for (let a = i - 1; a <= i + 1; a++) for (let b = k - 1; b <= k + 1; b++) { const c = grid.get(key(a, b)); if (c) for (const n of c) out.push(n); } return out.length > 1 ? out.sort((x, y) => x - y) : out; };
  };
  /** What moves by itself or can be pushed: near it nobody may take the short way. */
  let movers = null; const loose = () => { movers ??= [...things.values()].filter((t) => t.kind !== 'walker' && (t.mass > 0 || t.move || t.kind === 'car')); return movers.filter((t) => t.alive).map((t) => { const p = t.body.translation(), b = t.box ?? t.size; return [p.x, p.z, b ? Math.hypot(b[0], b[2]) / 2 : t.sphere ?? 1]; }); };
  const feet = (t) => { const p = t.body.translation(); return [p.x, p.y - t.capsule[1] / 2, p.z]; };
  const set = (id, goal, o = {}) => { const t = things.get(id); if (t?.kind !== 'walker') throw new Error(`walk: "${id}" is not a walker.`); if (typeof goal === 'string' && goal !== 'player' && !things.has(goal)) throw new Error(`walk: no thing called "${goal}".`); const w = t.walk, key = JSON.stringify(goal ?? null); if (o.speed !== undefined) w.speed = o.speed; w.stop = o.stop ?? (typeof goal === 'string' ? 1.2 : 0.15); w.fixed = true; if (key !== w.key) { w.key = key; w.team = goal ? `${key}|${t.capsule}` : null; w.goal = goal ?? null; w.route = []; w.job = null; w.again = 0; w.until = 0; w.there = false; } };
  const harm = (t, at, hero, r, h) => t.harm && flat(at, hero) < r + scene.player.radius + 0.05 && Math.abs(at[1] - hero[1]) < Math.min(h, scene.player.height) * 0.8 && (sim().player.die(t.id), true);
  return {
    ground, feet, set, all, left: () => { stale = true; }, wild: () => { movers = null; }, changed: () => { stale = moved = true; ground.forget(); },
    /** A square of a wide world came or went: [x from, z from, x to, z to]. Nobody has to think again about a way elsewhere. */
    part(box) { stale = true; ground.forget(box); parts.push(box); },
    init(t) { const a = (t.yaw ?? 0) * Math.PI / 180; t.walk = { vel: [0, 0, 0], face: [Math.sin(a), Math.cos(a)], goal: null, key: 'null', route: [], again: 0, speed: t.speed, stop: 0.15, grounded: false, there: false, leg: 0, fixed: false, on: null }; stale = true; },
    step(frame) {
      if (parts.length) { for (const b of parts) ground.forget(b); parts = []; }
      if (moved) { ground.forget(); moved = false; for (const f of flows.values()) f.redo = true; for (const t of all()) t.walk.until = 0; } // physics notices a change only at its next step
      if (frame % 60 === 0) ground.retry(frame); const crew = all(); if (!crew.length) return; const hero = sim().player.feet, spots = crew.map(feet), near = neighbours(crew, spots), wild = loose(); let ways = 3, turns = 3, asks = 10;
      const work = (t) => { const w = t.walk; while (w.job && ways > 0) { ways--; const s = w.job.next(); if (!s.done) continue; w.job = null; w.route = s.value.points; w.whole = s.value.whole; w.until = frame + 150 + w.n % 30; w.again = frame + (typeof w.goal === 'string' ? 24 : 90) + w.n % 12; } return !w.job; };
      const teams = new Map(); crew.forEach((t, n) => { const k = t.alive && t.walk.team; if (k) { const l = teams.get(k); if (l) l.push(n); else teams.set(k, [n]); } }); for (const k of flows.keys()) if (!((teams.get(k)?.length ?? 0) >= MANY)) flows.delete(k);
      for (const [k, l] of teams) { if (l.length < MANY) continue; const w = crew[l[0]].walk, [r, h] = crew[l[0]].capsule, to = Array.isArray(w.goal) ? w.goal : sim().position(w.goal); if (!to) continue; let f = flows.get(k); if (!f) flows.set(k, f = { map: null, job: null, from: null, since: -999 });
        if (!f.job && frame - f.since >= 20) { const away = l.filter((n) => flat(spots[n], to) > 6); if (away.length && (!f.map || frame - f.since > 240 || f.redo || flat(f.from, to) > 0.6 || Math.abs(f.from[1] - to[1]) > 0.6)) { f.from = [...to]; f.since = frame; f.redo = false; f.job = ground.flow([...to], r, h, away.map((n) => spots[n])); } }
        while (f.job && turns > 0) { turns--; const s = f.job.next(); if (s.done) { f.map = s.value; f.job = null; } } } // work per step, so that a new wave or a big crowd causes no hitch
      for (const [n, t] of crew.entries()) {
        if (!t.alive || t.walk.remote /* somebody at another computer */) continue; const w = t.walk, [r, h] = t.capsule, at = spots[n], by = near(at); let wx = 0, wz = 0;
        if (!w.fixed && t.path?.length) w.goal = t.path[w.leg % t.path.length];
        const to = w.goal && (Array.isArray(w.goal) ? w.goal : sim().position(w.goal));
        if (to) {
          const d = flat(at, to);
          const full = d > w.stop && d < 4 && by.some((j) => { const o = crew[j]; return o !== t && o.alive && o.walk.there && o.walk.key === w.key && flat(spots[j], at) < r + o.capsule[0] + 0.2; }); // the place is taken by others who go there: next to them counts
          let side = null; if (full && w.stop > 0.6) { // stand around it instead of queueing
            const mine = Math.atan2(at[0] - to[0], at[2] - to[2]), wide = 2 * Math.asin(Math.min(1, (r + 0.12) / w.stop)), used = crew.filter((o) => o !== t && o.alive && o.walk.there && o.walk.key === w.key).map((o) => { const p = feet(o); return Math.atan2(p[0] - to[0], p[2] - to[2]); }), free = (a) => used.every((u) => Math.abs(Math.atan2(Math.sin(a - u), Math.cos(a - u))) >= wide * 0.98);
            for (let i = 0; i < 24 && side === null; i++) for (const s of n % 2 ? [1, -1] : [-1, 1]) { const a = mine + s * i * 0.14; if (side === null && free(a)) side = [s, i * 0.14]; }
            if (side) { const a = mine + side[0] * Math.min(side[1], 0.6), p = [to[0] + Math.sin(a) * w.stop * 0.92, to[1], to[2] + Math.cos(a) * w.stop * 0.92]; if (ground.clear(at, p, r, h)) { const l = flat(at, p) || 1; wx = (p[0] - at[0]) / l; wz = (p[2] - at[2]) / l; } else side = null; }
          }
          if (side) { w.there = false; w.route = []; } else if ((d <= w.stop || full) && Math.abs(at[1] - to[1]) < 1.6) { if (typeof w.goal === 'string') { if (d > 0.01) w.face = [(to[0] - at[0]) / d, (to[2] - at[2]) / d]; } if (!w.there) { w.there = true; if (w.fixed) sim().emit('arrived', t.id); } if (!w.fixed) { w.leg++; w.again = 0; w.there = false; } w.route = []; if (typeof w.goal === 'string') w.again = Math.min(w.again, frame + 10); }
          else {
            if (d > w.stop + 0.5) w.there = false;
            const same = w.to && w.route.length && frame < w.until && Math.hypot(to[0] - w.to[0], to[1] - w.to[1], to[2] - w.to[2]) < 0.3; // the goal has not moved: the way is still good
            if (frame >= w.again && same) w.again = frame + 12; else if (frame >= w.again && w.grounded && !w.job) {
              const f = d > 6 && flows.get(w.team); w.to = [...to]; let points = null; if (f?.map && asks > 0) { asks--; points = ground.follow(at, f.map, r, h, Math.max(6, w.speed * 3.5)); if (!points && !f.map.full) f.redo = true; }
              if (points) { w.route = points; w.whole = f.map.whole; w.until = frame + 150 + n % 30; w.again = frame + (typeof w.goal === 'string' ? Math.max(24, crew.length / 7) : 90) + n % 12; } else if (f?.map && !asks) w.again = 0; else if (f && d > 30) { const k = 15 / d; w.job = ground.search(at, [at[0] + (to[0] - at[0]) * k, at[1], at[2] + (to[2] - at[2]) * k], r, h); } /* too far away for the common way so far: just come nearer */ else if (!f || f.map) w.job = ground.search(at, to, r, h); }
            if (w.job && w.job !== w.queued) { w.queued = w.job; w.n = n; queue.push(t); } if (w.job && queue[0] === t && work(t)) queue.shift();
            while (w.route.length > 1 && flat(at, w.route[0]) < 0.25) w.route.shift(); const next = w.route[0];
            if (next) { const l = flat(at, next); if (l > 0.08) { const k = Math.min(1, l / (w.speed * DT * 6), w.route.length === 1 ? Math.max(0.25, (d - w.stop + 0.12) / (w.speed * 0.12)) : 1); wx = (next[0] - at[0]) / l * k; wz = (next[2] - at[2]) / l * k; } }
          }
        }
        if (Math.hypot(wx, wz) > 0.1) { const l = Math.hypot(wx, wz), f = 0.2, x = w.face[0] + (wx / l - w.face[0]) * f, z = w.face[1] + (wz / l - w.face[1]) * f, m = Math.hypot(x, z) || 1; w.face = [x / m, z / m]; }
        // Wants to go but does not get anywhere (a corner the search took for a step): remember that spot as closed and look for another way.
        if (Math.hypot(wx, wz) > 0.3 && w.grounded && w.from) { if (flat(at, w.from) > 0.25) { w.from = at; w.stuck = 0; } else if (++w.stuck > 45) { const l = Math.hypot(wx, wz), queue = by.some((j) => j !== n && crew[j].alive && flat(spots[j], at) < r + crew[j].capsule[0] + 0.35); /* others in the way are no wall */ if (!queue) for (const k of [0.4, 0.75]) ground.block(at[0] + wx / l * k, at[2] + wz / l * k, frame); w.stuck = 0; w.until = w.again = 0; w.job = null; w.route = []; if (!queue) w.tries = (w.tries ?? 0) + 1; if (!queue && w.tries === 4) sim().emit('stuck', t.id); } } else { w.from = at; w.stuck = 0; }
        const ease = w.grounded ? 0.2 : 0.04; w.vel[0] += (wx * w.speed - w.vel[0]) * ease; w.vel[2] += (wz * w.speed - w.vel[2]) * ease; for (const i of [0, 2]) if (Math.abs(w.vel[i]) < 1e-3) w.vel[i] = 0;
        let sx = 0, sz = 0; for (const j of by) { const o = crew[j], p = spots[j]; if (j === n || !o.alive) continue; const dx = at[0] - p[0], dz = at[2] - p[2], d = Math.hypot(dx, dz), room = r + o.capsule[0] + 0.1; if (d >= room || Math.abs(at[1] - p[1]) > h) continue; const k = (room - d) * 7; if (d > 0.001) { sx += dx / d * k; sz += dz / d * k; } else sx += n % 2 ? k : -k; }
        w.vel[1] = w.grounded && w.vel[1] <= 0 ? -0.5 : Math.max(w.vel[1] + scene.gravity * DT, -40); if (w.vel[1] > 0) ctl.disableSnapToGround(); else ctl.enableSnapToGround(0.3);
        const ride = mover(w.on); if (w.on !== null && w.grounded && !w.vel[0] && !w.vel[2] && !sx && !sz && !ride[0] && !ride[1] && !ride[2] && (frame + n) % 20) { harm(t, at, hero, r, h); continue; } // stands still: nothing to work out
        const mx = (w.vel[0] + sx) * DT, mz = (w.vel[2] + sz) * DT, here = t.body.translation(); if (w.grounded && w.vel[1] <= 0 && !ride[0] && !ride[1] && !ride[2] && !wild.some((o) => Math.hypot(o[0] - at[0], o[1] - at[2]) < o[2] + r + 0.8)) {
          const f = ground.plain(at[0] + mx, at[2] + mz, at[1], r, h); if (f !== null) { t.body.setNextKinematicTranslation({ x: here.x + mx, y: f + 0.02 + h / 2, z: here.z + mz }); w.on = -1; if (harm(t, at, hero, r, h)) return; continue; } }
        ctl.computeColliderMovement(t.collider, { x: (w.vel[0] + sx) * DT, y: w.grounded && w.vel[1] <= 0 ? 0 : w.vel[1] * DT, z: (w.vel[2] + sz) * DT }, F.EXCLUDE_SENSORS, solid);
        const d = ctl.computedMovement(), p = t.body.translation(); w.grounded = ctl.computedGrounded() && w.vel[1] <= 0; if (w.vel[1] > 0 && d.y < 1e-3) w.vel[1] = 0;
        t.body.setNextKinematicTranslation({ x: p.x + d.x + ride[0], y: p.y + d.y + ride[1], z: p.z + d.z + ride[2] });
        w.on = null; if (w.grounded) { const under = world.castRay(new RAPIER.Ray(V([at[0], at[1] + 0.3, at[2]]), { x: 0, y: -1, z: 0 }), 0.8, true, F.EXCLUDE_SENSORS, solid, t.collider); if (under) w.on = under.collider.handle; }
        if (at[1] < scene.killY) { sim().emit('fell', t.id); sim().remove(t.id); continue; }
        if (harm(t, at, hero, r, h)) return;
      }
      while (queue.length && ways > 0) { const t = queue[0]; if (t.alive && things.get(t.id) === t && !work(t)) break; queue.shift(); }
    },
  };
}
