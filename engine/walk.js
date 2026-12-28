// Everybody who walks besides the player: finds a way around walls, climbs steps, falls, keeps a distance. Same result in Node and in the browser.
const CELL = 0.4, STEP = 0.35, DROP = 2.2, LIMIT = 4000, PART = 40, DT = 1 / 60;
const V = (a) => ({ x: a[0], y: a[1], z: a[2] }), flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

/** The walkable ground, looked up when it is needed and remembered. All places are FEET positions. */
export function createGround(world, RAPIER, things) {
  let known = new Map(), fresh = 0; const avoid = new Set(); /* where somebody got stuck */ const F = RAPIER.QueryFilterFlags, FIXED = F.ONLY_FIXED | F.EXCLUDE_SENSORS, upright = { x: 0, y: 0, z: 0, w: 1 }, shapes = new Map();
  const shape = (r, h) => { const k = `${r}|${h}`; if (!shapes.has(k)) shapes.set(k, new RAPIER.Capsule(Math.max(0.01, (h - STEP) / 2 - r * 0.9), r * 0.9)); return shapes.get(k); };
  /** Height of the floor at x, z for somebody who stands at height y next to it; null when there is none or something is in the way. */
  const stand = (x, z, y, r, h) => {
    if (avoid.size && avoid.has(`${Math.round(x / CELL)},${Math.round(z / CELL)}`)) return null;
    const hit = world.castRay(new RAPIER.Ray({ x, y: y + STEP + 0.05, z }, { x: 0, y: -1, z: 0 }), STEP + 0.05 + DROP, true, FIXED); if (!hit || hit.timeOfImpact <= 0) return null;
    const floor = y + STEP + 0.05 - hit.timeOfImpact; if (world.intersectionWithShape({ x, y: floor + STEP + (h - STEP) / 2, z }, upright, shape(r, h), FIXED)) return null;
    for (const t of things.values()) if (t.kind === 'hazard' && t.alive && Math.abs(x - t.at[0]) < (t.box?.[0] ?? 1) / 2 + r && Math.abs(z - t.at[2]) < (t.box?.[2] ?? 1) / 2 + r && Math.abs(floor - t.at[1]) < 1.5) return null;
    return floor;
  };
  const cell = (i, k, y, r, h) => { const part = `${Math.floor(i / PART)},${Math.floor(k / PART)}`, key = `${i},${k},${Math.round(y * 4)},${r},${h}`; let m = known.get(part); if (!m) known.set(part, m = new Map()); let v = m.get(key); if (v === undefined) fresh++, m.set(key, v = stand(i * CELL, k * CELL, y, r, h)); return v; };
  /** Can one walk straight from a to b? */
  const clear = (a, b, r, h) => { const d = flat(a, b), n = Math.max(1, Math.ceil(d / 0.25)); let y = a[1]; for (let i = 1; i <= n; i++) { const f = stand(a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n, y, r, h); if (f === null || f - y > STEP) return false; y = f; } return Math.abs(y - b[1]) < 0.8; };
  /** Corners to walk along, the last one is the goal. `whole` is false when the goal cannot be reached: then it ends at the nearest place. */
  const search = function* (from, to, r = 0.35, h = 1.5) { // pauses now and then, so that a long way can be worked out over several frames
    if (clear(from, to, r, h)) return { points: [[...to]], whole: true };
    const open = [], best = new Map(), push = (n) => { let i = open.push(n) - 1; while (i) { const p = (i - 1) >> 1; if (open[p].f <= n.f) break; open[i] = open[p]; i = p; } open[i] = n; };
    const pop = () => { const top = open[0], n = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].f < open[c].f) c++; if (open[c].f >= n.f) break; open[i] = open[c]; i = c; } open[i] = n; } return top; };
    const visit = (i, k, y, g, prev) => { const key = `${i},${k},${Math.round(y * 2)}`; if ((best.get(key) ?? Infinity) <= g) return; best.set(key, g); const at = [i * CELL, y, k * CELL], left = Math.hypot(at[0] - to[0], at[2] - to[2]) + Math.abs(y - to[1]) * 0.5; push({ i, k, y, g, f: g + left * 1.25 /* straight for the goal: far fewer places to look at, hardly longer ways */, left, prev, at, key }); };
    const bi = Math.floor(from[0] / CELL), bk = Math.floor(from[2] / CELL); for (const [di, dk] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const y = cell(bi + di, bk + dk, from[1], r, h); if (y !== null) visit(bi + di, bk + dk, y, flat(from, [(bi + di) * CELL, 0, (bk + dk) * CELL]), null); }
    let end = null, near = null;
    for (let count = 0; open.length && count < LIMIT; count++) {
      if (fresh > 150 || count % 200 === 199) { fresh = 0; yield; }
      const n = pop(); if (best.get(n.key) < n.g) continue; if (!near || n.left < near.left) near = n;
      if (flat(n.at, to) < CELL * 1.5 && Math.abs(n.y - to[1]) < 0.8) { end = n; break; }
      const side = {}; for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const y = cell(n.i + di, n.k + dk, n.y, r, h), ok = y !== null && y - n.y <= STEP; side[`${di},${dk}`] = ok; if (ok) visit(n.i + di, n.k + dk, y, n.g + CELL, n); }
      for (const [di, dk] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (side[`${di},0`] && side[`0,${dk}`]) { const y = cell(n.i + di, n.k + dk, n.y, r, h); if (y !== null && y - n.y <= STEP) visit(n.i + di, n.k + dk, y, n.g + CELL * 1.41421356, n); }
    }
    const list = []; for (let n = end ?? near; n; n = n.prev) list.push(n.at); list.reverse(); if (end) list.push([...to]); if (!list.length) return { points: [], whole: false };
    const points = []; let at = from; for (let i = 0; i < list.length;) { let j = i, far = list.length - 1; while (j < far) { const m = Math.ceil((j + far) / 2); if (clear(at, list[m], r, h)) j = m; else far = m - 1; } yield; /* the farthest place in a straight line */ points.push(list[j]); at = list[j]; i = j + 1; } return { points, whole: !!end };
  };
  const path = (...a) => { const s = search(...a); for (;;) { const n = s.next(); if (n.done) return n.value; } };
  return { path, search, clear, stand, forget: (box) => { if (!box) { known = new Map(); avoid.clear(); return; } const [a, b, c, d] = box.map((v) => Math.floor(v / CELL / PART)); for (let i = a; i <= c; i++) for (let k = b; k <= d; k++) known.delete(`${i},${k}`); }, block: (x, z) => { avoid.add(`${Math.round(x / CELL)},${Math.round(z / CELL)}`); known = new Map(); } };
}

export function createWalkers({ world, RAPIER, things, sim, scene, mover }) {
  const ground = createGround(world, RAPIER, things), ctl = world.createCharacterController(0.02), solid = 0xfffffffd /* everything but walkers */, F = RAPIER.QueryFilterFlags; let list = [], stale = true, moved = false, parts = [];
  ctl.setUp({ x: 0, y: 1, z: 0 }); ctl.enableAutostep(STEP, 0.15, false); ctl.enableSnapToGround(0.3); ctl.setMaxSlopeClimbAngle(50 * Math.PI / 180); ctl.setApplyImpulsesToDynamicBodies(true); ctl.setCharacterMass(60);
  const all = () => { if (stale) { list = [...things.values()].filter((t) => t.kind === 'walker'); stale = false; } return list; };
  const feet = (t) => { const p = t.body.translation(); return [p.x, p.y - t.capsule[1] / 2, p.z]; };
  const set = (id, goal, o = {}) => { const t = things.get(id); if (t?.kind !== 'walker') throw new Error(`walk: "${id}" is not a walker.`); if (typeof goal === 'string' && goal !== 'player' && !things.has(goal)) throw new Error(`walk: no thing called "${goal}".`); const w = t.walk, key = JSON.stringify(goal ?? null); if (o.speed !== undefined) w.speed = o.speed; w.stop = o.stop ?? (typeof goal === 'string' ? 1.2 : 0.15); w.fixed = true; if (key !== w.key) { w.key = key; w.goal = goal ?? null; w.route = []; w.job = null; w.again = 0; w.until = 0; w.there = false; } };
  const harm = (t, at, hero, r, h) => t.harm && flat(at, hero) < r + scene.player.radius + 0.05 && Math.abs(at[1] - hero[1]) < Math.min(h, scene.player.height) * 0.8 && (sim().player.die(t.id), true);
  return {
    ground, feet, set, all, changed: () => { stale = moved = true; ground.forget(); },
    /** A square of a wide world came or went: [x from, z from, x to, z to]. Nobody has to think again about a way elsewhere. */
    part(box) { stale = true; ground.forget(box); parts.push(box); },
    init(t) { const a = (t.yaw ?? 0) * Math.PI / 180; t.walk = { vel: [0, 0, 0], face: [Math.sin(a), Math.cos(a)], goal: null, key: 'null', route: [], again: 0, speed: t.speed, stop: 0.15, grounded: false, there: false, leg: 0, fixed: false, on: null }; stale = true; },
    step(frame) {
      if (parts.length) { for (const b of parts) ground.forget(b); parts = []; }
      if (moved) { ground.forget(); moved = false; for (const t of all()) t.walk.until = 0; } // physics notices a change only at its next step
      const crew = all(); if (!crew.length) return; const hero = sim().player.feet, spots = crew.map(feet); let ways = 3; // work per step, so that a new wave or a big crowd causes no hitch
      for (const [n, t] of crew.entries()) {
        if (!t.alive) continue; const w = t.walk, [r, h] = t.capsule, at = spots[n]; let wx = 0, wz = 0;
        if (!w.fixed && t.path?.length) w.goal = t.path[w.leg % t.path.length];
        const to = w.goal && (Array.isArray(w.goal) ? w.goal : sim().position(w.goal));
        if (to) {
          const d = flat(at, to);
          const full = d > w.stop && d < 4 && crew.some((o) => o !== t && o.alive && o.walk.there && o.walk.key === w.key && flat(feet(o), at) < r + o.capsule[0] + 0.2); // the place is taken by others who go there: next to them counts
          let side = null; if (full && w.stop > 0.6) { // stand around it instead of queueing
            const mine = Math.atan2(at[0] - to[0], at[2] - to[2]), wide = 2 * Math.asin(Math.min(1, (r + 0.12) / w.stop)), used = crew.filter((o) => o !== t && o.alive && o.walk.there && o.walk.key === w.key).map((o) => { const p = feet(o); return Math.atan2(p[0] - to[0], p[2] - to[2]); }), free = (a) => used.every((u) => Math.abs(Math.atan2(Math.sin(a - u), Math.cos(a - u))) >= wide * 0.98);
            for (let i = 0; i < 24 && side === null; i++) for (const s of n % 2 ? [1, -1] : [-1, 1]) { const a = mine + s * i * 0.14; if (side === null && free(a)) side = [s, i * 0.14]; }
            if (side) { const a = mine + side[0] * Math.min(side[1], 0.6), p = [to[0] + Math.sin(a) * w.stop * 0.92, to[1], to[2] + Math.cos(a) * w.stop * 0.92]; if (ground.clear(at, p, r, h)) { const l = flat(at, p) || 1; wx = (p[0] - at[0]) / l; wz = (p[2] - at[2]) / l; } else side = null; }
          }
          if (side) { w.there = false; w.route = []; } else if ((d <= w.stop || full) && Math.abs(at[1] - to[1]) < 1.6) { if (typeof w.goal === 'string') { if (d > 0.01) w.face = [(to[0] - at[0]) / d, (to[2] - at[2]) / d]; } if (!w.there) { w.there = true; if (w.fixed) sim().emit('arrived', t.id); } if (!w.fixed) { w.leg++; w.again = 0; w.there = false; } w.route = []; if (typeof w.goal === 'string') w.again = Math.min(w.again, frame + 10); }
          else {
            if (d > w.stop + 0.5) w.there = false;
            const same = w.to && w.route.length && frame < w.until && Math.hypot(to[0] - w.to[0], to[1] - w.to[1], to[2] - w.to[2]) < 0.3; // the goal has not moved: the way is still good
            if (frame >= w.again && same) w.again = frame + 12; else if (frame >= w.again && w.grounded && !w.job) { w.to = [...to]; w.job = ground.search(at, to, r, h); }
            while (w.job && ways > 0) { ways--; const s = w.job.next(); if (!s.done) continue; w.job = null; w.route = s.value.points; w.whole = s.value.whole; w.until = frame + 150 + n % 30; w.again = frame + (typeof w.goal === 'string' ? 24 : 90) + n % 12; }
            while (w.route.length > 1 && flat(at, w.route[0]) < 0.25) w.route.shift(); const next = w.route[0];
            if (next) { const l = flat(at, next); if (l > 0.08) { const k = Math.min(1, l / (w.speed * DT * 6), w.route.length === 1 ? Math.max(0.25, (d - w.stop + 0.12) / (w.speed * 0.12)) : 1); wx = (next[0] - at[0]) / l * k; wz = (next[2] - at[2]) / l * k; } }
          }
        }
        if (Math.hypot(wx, wz) > 0.1) { const l = Math.hypot(wx, wz), f = 0.2, x = w.face[0] + (wx / l - w.face[0]) * f, z = w.face[1] + (wz / l - w.face[1]) * f, m = Math.hypot(x, z) || 1; w.face = [x / m, z / m]; }
        // Wants to go but does not get anywhere (a corner the search took for a step): remember that spot as closed and look for another way.
        if (Math.hypot(wx, wz) > 0.3 && w.grounded && w.from) { if (flat(at, w.from) > 0.25) { w.from = at; w.stuck = 0; } else if (++w.stuck > 45) { const l = Math.hypot(wx, wz); for (const k of [0.4, 0.75]) ground.block(at[0] + wx / l * k, at[2] + wz / l * k); w.stuck = 0; w.until = w.again = 0; w.job = null; w.route = []; w.tries = (w.tries ?? 0) + 1; if (w.tries === 4) sim().emit('stuck', t.id); } } else { w.from = at; w.stuck = 0; }
        const ease = w.grounded ? 0.2 : 0.04; w.vel[0] += (wx * w.speed - w.vel[0]) * ease; w.vel[2] += (wz * w.speed - w.vel[2]) * ease; for (const i of [0, 2]) if (Math.abs(w.vel[i]) < 1e-3) w.vel[i] = 0;
        let sx = 0, sz = 0; for (let j = 0; j < crew.length; j++) { const o = crew[j], p = spots[j]; if (j === n || !o.alive) continue; const dx = at[0] - p[0], dz = at[2] - p[2], d = Math.hypot(dx, dz), room = r + o.capsule[0] + 0.1; if (d >= room || Math.abs(at[1] - p[1]) > h) continue; const k = (room - d) * 7; if (d > 0.001) { sx += dx / d * k; sz += dz / d * k; } else sx += n % 2 ? k : -k; }
        w.vel[1] = w.grounded && w.vel[1] <= 0 ? -0.5 : Math.max(w.vel[1] + scene.gravity * DT, -40); if (w.vel[1] > 0) ctl.disableSnapToGround(); else ctl.enableSnapToGround(0.3);
        const ride = mover(w.on); if (w.on !== null && w.grounded && !w.vel[0] && !w.vel[2] && !sx && !sz && !ride[0] && !ride[1] && !ride[2] && (frame + n) % 20) { harm(t, at, hero, r, h); continue; } // stands still: nothing to work out
        ctl.computeColliderMovement(t.collider, { x: (w.vel[0] + sx) * DT, y: w.grounded && w.vel[1] <= 0 ? 0 : w.vel[1] * DT, z: (w.vel[2] + sz) * DT }, F.EXCLUDE_SENSORS, solid, (c) => c.handle !== sim().capsule.handle);
        const d = ctl.computedMovement(), p = t.body.translation(); w.grounded = ctl.computedGrounded() && w.vel[1] <= 0; if (w.vel[1] > 0 && d.y < 1e-3) w.vel[1] = 0;
        t.body.setNextKinematicTranslation({ x: p.x + d.x + ride[0], y: p.y + d.y + ride[1], z: p.z + d.z + ride[2] });
        w.on = null; if (w.grounded) { const under = world.castRay(new RAPIER.Ray(V([at[0], at[1] + 0.3, at[2]]), { x: 0, y: -1, z: 0 }), 0.8, true, F.EXCLUDE_SENSORS, solid, t.collider); if (under) w.on = under.collider.handle; }
        if (at[1] < scene.killY) { sim().emit('fell', t.id); sim().remove(t.id); continue; }
        if (harm(t, at, hero, r, h)) return;
      }
    },
  };
}
