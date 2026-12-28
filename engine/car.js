// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Cars: four sprung wheels on rays, tyres that hold up to a limit and then slide. Who drives: the player, the path of a strip, or logic.js. Same result in Node and in the browser.
import { curveOf } from './curve.js';
const DT = 1 / 60, OMEGA = 14, DAMP = 0.75, DROOP = 0.14, TRAVEL = 0.24, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit = (a) => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, V = (a) => ({ x: a[0], y: a[1], z: a[2] });
const turn = (q, x, y, z) => { const a = 2 * (q.y * z - q.z * y), b = 2 * (q.z * x - q.x * z), c = 2 * (q.x * y - q.y * x); return [x + q.w * a + q.y * c - q.z * b, y + q.w * b + q.z * a - q.x * c, z + q.w * c + q.x * b - q.y * a]; };
/** Where the wheels of a car sit: [x, z] from its middle, front left first; radius. The picture uses the same. */
export const wheels = ([w, h, l]) => { const r = Math.min(0.5, 0.22 + h * 0.09), x = w / 2 - 0.13, z = l * 0.31; return { r, at: [[x, z], [-x, z], [x, -z], [-x, -z]] }; };

export function createCars({ world, RAPIER, things, scene, sim, changes }) {
  const G = -scene.gravity || 0.01, solid = RAPIER.QueryFilterFlags.EXCLUDE_SENSORS, all = () => { if (seen !== changes()) { seen = changes(); known = [...things.values()].filter((t) => t.kind === 'car'); } return known.some((t) => !t.alive) ? known.filter((t) => t.alive) : known; }; let list = null, known = [], seen = -1;
  const frame = (t) => { const q = t.body.rotation(), p = t.body.translation(), v = t.body.linvel(); return { p: [p.x, p.y, p.z], v: [v.x, v.y, v.z], up: turn(q, 0, 1, 0), ahead: turn(q, 0, 0, 1), right: turn(q, -1, 0, 0) }; };
  /** What a driver who keeps to a path does now: brakes before bends, goes around whoever is in the way. */
  const follow = (t, f) => {
    const c = curveOf(scene, t.follow), d = t.drive, feet = add(f.p, f.up, -t.box[1] / 2), n = c.near(feet, d.s, 20), v = dot(f.v, f.ahead); d.s = n.distance > 25 ? null : n.s; let lane = t.side ?? 0, want = t.speed;
    for (const o of list) if (o !== t) { const g = o.body.translation(), to = [g.x - f.p[0], g.y - f.p[1], g.z - f.p[2]], far = dot(to, f.ahead), beside = dot(to, f.right); if (far > 1 && far < 7 + v * 0.8 && Math.abs(beside) < 2.4) { const u = o.body.linvel(), theirs = dot([u.x, u.y, u.z], f.ahead); if (theirs < v + 1) { lane = clamp(n.side + (beside > 0 ? -3 : 3), -d.room, d.room); if (far < 6) want = Math.min(want, Math.max(2, theirs)); } } }
    for (let far = 4; far < 8 + v * v / 14; far += 4) { const a = c.at(n.s + far - 3).dir, b = c.at(n.s + far + 3).dir, bend = Math.sqrt((b[0] - a[0]) ** 2 + (b[2] - a[2]) ** 2) / 6, most = Math.sqrt(t.grip * 9.5 / Math.max(bend, 1e-4)); want = Math.min(want, Math.sqrt(most * most + 2 * 8 * Math.max(0, far - 4))); }
    if (!c.loop && n.s > c.length - 6) want = 0; d.lane += clamp(lane - d.lane, -0.05, 0.05); const aim = c.at(n.s + 4 + v * 0.45, d.lane).at, to = [aim[0] - feet[0], 0, aim[2] - feet[2]], side = dot(to, f.right), far2 = dot(to, to) || 1, sharp = 2 * side / far2; // the circle that leads there
    const back = dot(to, f.ahead) < 0; return { gas: want > v ? clamp((want - v) * 0.6, 0.15, 1) : 0, brake: want < v - 0.5 ? clamp((v - want) * 0.35, 0, 1) : 0, turn: back ? Math.sign(side) || 1 : sharp, bend: !back, hand: false };
  };
  return {
    init(t) { t.wheels = wheels(t.box); const half = Math.max(0, ...scene.strips.filter((s) => s.id === t.follow).map((s) => s.width / 2 - 1.2)); t.drive = { steer: 0, gas: 0, brake: 0, spin: [0, 0, 0, 0], drop: [0, 0, 0, 0], slip: [0, 0, 0, 0], on: [false, false, false, false], loose: 0, over: 0, s: null, lane: t.side ?? 0, room: half, order: null, v: null, speed: 0 }; },
    all, frame,
    /** Before physics moves on: springs, engine, tyres. `hands`: what the player presses, for the car they sit in. */
    step(hands, mine) {
      list = all(); for (const t of list) {
        const d = t.drive, f = frame(t), v = dot(f.v, f.ahead), m = t.mass, base = t.wheels.at[0][1] * 2;
        const o = t.id === mine ? { gas: clamp(-hands.z, 0, 1), brake: clamp(hands.z, 0, 1), turn: hands.x, hand: !!hands.jump } : d.order ?? (t.follow ? follow(t, f) : { gas: 0, brake: 0, turn: 0, hand: true });
        // Never more lock than the tyres can use at this speed: full key means as tight as possible, not spinning out.
        const most = Math.min(0.62, Math.atan(base * 15 * t.grip * 1.15 / Math.max(v * v, 1))), aim = o.bend ? clamp(Math.atan(o.turn * base) * 1.05, -most, most) : clamp(o.turn, -1, 1) * most, rate = (Math.abs(aim) < Math.abs(d.steer) ? 3.2 : 2) * DT; d.steer += clamp(aim - d.steer, -rate, rate);
        const back = o.brake > 0 && v < 1 ? o.brake : 0, engine = o.gas * Math.max(0, t.power * (1 - (Math.max(0, v) / t.speed) ** 2) + 0.009 * v * v + 0.35 /* what air and tyres take, so that `speed` is really reached */) - back * t.power * 0.6 * Math.max(0, 1 + v / 8); d.gas = o.gas; d.brake = back ? 0 : o.brake; d.speed = v; d.loose = o.hand ? 1 : Math.max(0, d.loose - DT * 2.2); d.back = back > 0;
        const held = !o.gas && !back && (o.hand || Math.abs(v) < 0.6 && !o.brake); let down = 0; const load = m * G * DT, w = t.body.angvel(), spinning = [w.x, w.y, w.z];
        for (let i = 0; i < 4; i++) {
          const [x, z] = t.wheels.at[i], r = t.wheels.r, rest = r + TRAVEL, arm = add(add([0, 0, 0], f.right, -x), f.ahead, z), top = add(add(f.p, arm, 1), f.up, -t.box[1] / 2 + rest), hit = world.castRayAndGetNormal(new RAPIER.Ray(V(top), V(add([0, 0, 0], f.up, -1))), rest + DROOP, true, solid, 0x0004fffd /* not walkers, not the own body */, t.collider);
          const far = hit ? hit.timeOfImpact : rest + DROOP; d.drop[i] += (rest - far - d.drop[i]) * 0.5; d.on[i] = !!hit; d.slip[i] = 0;
          const cos = Math.cos(i < 2 ? d.steer : 0), sin = Math.sin(i < 2 ? d.steer : 0); let to = add(add([0, 0, 0], f.ahead, cos), f.right, sin); if (!hit) { d.spin[i] += (o.gas ? t.speed * 0.5 : v) / r * DT; continue; } down++;
          const n = [hit.normal.x, hit.normal.y, hit.normal.z], reach = add(top, f.up, -far), off = [reach[0] - f.p[0], reach[1] - f.p[1], reach[2] - f.p[2]], u = [f.v[0] + spinning[1] * off[2] - spinning[2] * off[1], f.v[1] + spinning[2] * off[0] - spinning[0] * off[2], f.v[2] + spinning[0] * off[1] - spinning[1] * off[0]];
          const push = clamp(G + OMEGA * OMEGA * (rest - far) - 2 * DAMP * OMEGA * dot(u, f.up), 0, G * 4) * m / 4 * DT, share = Math.min(1.6, push * 4 / load); t.body.applyImpulseAtPoint(V(add([0, 0, 0], n, push)), V(reach), true);
          to = unit(add(to, n, -dot(to, n))); const across = [to[1] * n[2] - to[2] * n[1], to[2] * n[0] - to[0] * n[2], to[0] * n[1] - to[1] * n[0]], slide = dot(u, across), roll = dot(u, to), hold = 15 * t.grip * share * (i > 1 ? 1 - 0.68 * d.loose : 1) * DT, need = -slide * 0.8, side = clamp(need, -hold, hold);
          let long = engine * DT; if (d.brake) long -= clamp(roll, -15 * d.brake * DT, 15 * d.brake * DT); if (held || o.hand && i > 1) long -= clamp(roll, -8 * DT, 8 * DT); long -= clamp(roll, -1, 1) * 0.35 * DT; long = clamp(long, -hold * 1.15, hold * 1.15);
          d.slip[i] = Math.max(0, Math.abs(slide) - 1.6) / 6 + (o.hand && i > 1 ? Math.min(1, Math.abs(roll) / 12) : 0); d.spin[i] += (o.hand && i > 1 ? 0 : roll) / r * DT;
          t.body.applyImpulseAtPoint(V(add(add([0, 0, 0], across, side * m / 4), to, long * m / 4)), V(add(reach, f.up, t.box[1] * 0.28)), true); // gripped a little higher than the ground: leans in bends, never rolls over by itself
        }
        const drag = 0.0009 * Math.sqrt(dot(f.v, f.v)); t.body.applyImpulse(V(f.v.map((n) => -n * drag * m * DT * 10)), true);
        if (!down) t.body.setAngvel(V([w.x * 0.97 + (f.up[2]) * -0.04, w.y * 0.985, w.z * 0.97 + f.up[0] * 0.04]), true); // in the air it slowly comes level
        d.over = f.up[1] < 0.35 && dot(f.v, f.v) < 4 ? d.over + 1 : 0; if (d.over > 70) this.put(t, add(f.p, [0, 1, 0], 0.4), Math.atan2(f.ahead[0], f.ahead[2]) * 180 / Math.PI);
        const now = t.body.linvel(); d.v = [now.x, now.y, now.z];
      }
    },
    /** After physics: a sudden change of speed was a knock; walkers are thrown aside. */
    after() { for (const t of list ?? []) { if (!t.alive) continue; const f = frame(t), was = t.drive.v; if (was) { const hit = Math.sqrt((f.v[0] - was[0]) ** 2 + (f.v[1] - was[1]) ** 2 + (f.v[2] - was[2]) ** 2); if (hit > 3 && sim().state.frame > 30) sim().emit('crash', t.id, { speed: +hit.toFixed(1), at: f.p.map((n) => +n.toFixed(2)) }); } const fast = Math.sqrt(dot(f.v, f.v)); if (fast < 3) continue; for (const o of sim().walkers) { const p = o.body.translation(), to = [p.x - f.p[0], p.y - f.p[1], p.z - f.p[2]]; if (Math.abs(dot(to, f.ahead)) < t.box[2] / 2 + o.capsule[0] && Math.abs(dot(to, f.right)) < t.box[0] / 2 + o.capsule[0] && Math.abs(to[1]) < (t.box[1] + o.capsule[1]) / 2 && !(o.walk.hit > sim().state.frame)) { o.walk.hit = sim().state.frame + 40; sim().emit('ram', o.id, { by: t.id, speed: +fast.toFixed(1) }); sim().push(o.id, [f.v[0] * 0.9, 3 + fast * 0.15, f.v[2] * 0.9]); } } } },
    /** Stand it upright on a place (the ground under its middle). */
    put(t, at, yaw = 0) { const a = yaw * Math.PI / 360; t.body.setTranslation({ x: at[0], y: at[1] + t.box[1] / 2, z: at[2] }, true); t.body.setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }, true); t.body.setLinvel({ x: 0, y: 0, z: 0 }, true); t.body.setAngvel({ x: 0, y: 0, z: 0 }, true); Object.assign(t.drive, { v: null, over: 0, s: null, steer: 0 }); },
  };
}
