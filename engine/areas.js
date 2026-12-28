// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// A world without an end. logic.js says what one square of it holds (`export function area(sim, a)`); here the squares around the player are made and cleared away, a little
// in every step, so that no frame is long. Which square comes when depends only on where the player is: Node and every browser do the same.
import { normalize, BODY } from './schema.js';
const PER_STEP = 14;
/** The same numbers for the same square, every time. */
const dice = (i, j, seed) => { let h = Math.imul(i * 374761393 + j * 668265263 + seed * 69069 | 0, 0x9e3779b1) ^ 0x5bd1e995; return (from = 0, to = 1) => { h = Math.imul(h ^ (h >>> 15), 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); h = (h ^ (h >>> 16)) + 0x6d2b79f5 | 0; return from + (h >>> 0) / 4294967296 * (to - from); }; };

export function createAreas({ scene, logic, field, ground, sim, files, world, RAPIER, byCollider, quat, add, despawn, part, quiet }) {
  const S = scene.areas.size, strips = scene.strips.map((s) => s.id), view = scene.look.view, L = field && scene.land, live = new Map(), gone = new Map(), home = new Map(), ring = [], IN = view + S * 1.25, OUT = view + S * 2.25; let here = null, queue = [], old = [], version = 0;
  const R = Math.ceil(IN / S), far = (a, i, j) => Math.sqrt((a.i - i) ** 2 + (a.j - j) ** 2) * S; for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) { const d = Math.sqrt(i * i + j * j); if (d * S < IN) ring.push([i, j, d]); } ring.sort((a, b) => a[2] - b[2] || a[0] - b[0] || a[1] - b[1]);
  const key = (i, j) => `${i},${j}`, body = (d) => { const b = BODY[d.model].map((v) => v * d.scale), q = quat(d.yaw ?? 0); return (b.length === 3 ? RAPIER.ColliderDesc.cuboid(b[0] / 2, b[1] / 2, b[2] / 2) : RAPIER.ColliderDesc.cylinder(b[1] / 2, b[0])).setTranslation(d.at[0], d.at[1] + b[1] / 2, d.at[2]).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] }); };
  const square = (a) => [a.at[0] - S / 2, a.at[1] - S / 2, a.at[0] + S / 2, a.at[1] + S / 2];
  const ask = (i, j) => { const at = [i * S, j * S], list = logic.area(sim(), { x: i, z: j, at, size: S, rnd: dice(i, j, scene.land?.seed ?? 1), ground: (x, z) => sim().ground(at[0] + x, at[1] + z) }) ?? []; if (!Array.isArray(list)) throw new Error(`area(${i}, ${j}): must return a list of things, e.g. [{ id: 'tree', kind: 'decor', model: 'pine', scatter: 12 }].`); return list; };
  const read = (i, j) => {
    const at = [i * S, j * S], name = `area(${i}, ${j})`, list = ask(i, j);
    const shift = (p) => (Array.isArray(p) ? p.length === 2 ? [p[0] + at[0], p[1] + at[1]] : [p[0] + at[0], p[1], p[2] + at[1]] : p), box = [at[0] - S / 2, at[1] - S / 2, at[0] + S / 2, at[1] + S / 2];
    const { scene: one, errors } = normalize({ player: { at: scene.player.at }, figures: scene.figures, things: list.map((t, n) => ({ ...t, id: `${t.id ?? `${t.kind ?? 'thing'}${n}`}.${i}.${j}`, ...(t.at ? { at: shift(t.at) } : {}), ...(t.path ? { path: t.path.map(shift) } : {}), ...(t.in ? { in: [t.in[0] + at[0], t.in[1] + at[1], t.in[2] + at[0], t.in[3] + at[1]] } : {}) })) }, strips, { scene, ground, box });
    if (errors.length) throw new Error(`${name}: ${errors[0]}`); const missing = one.files.find((f) => !files[f]); if (missing) throw new Error(`${name}: "${missing}" is not loaded. Add it to the scene: "assets": ["${missing}"].`);
    return one;
  };
  const make = (i, j) => {
    const at = [i * S, j * S], a = { i, j, key: key(i, j), at, todo: [], ids: [], colliders: [], decor: [], tile: null }; live.set(a.key, a); version++;
    if (L) { a.tile = field.tile(i, j); const { nx, nz, turned } = a.tile; const c = world.createCollider(RAPIER.ColliderDesc.heightfield(nz, nx, turned, { x: S, y: 1, z: S }).setTranslation(a.tile.mx, 0, a.tile.mz).setFriction(L.friction).setCollisionGroups(0x0008ffff) /* a group of its own, so that a ray can pass it by */); byCollider.set(c.handle, L.id); a.colliders.push(c); }
    if (logic?.area) {
      const one = read(i, j);
      a.decor = one.decor; for (const d of one.decor) if (d.solid) { const c = world.createCollider(body(d)); byCollider.set(c.handle, d.id); a.colliders.push(c); } const left = gone.get(a.key); a.todo = one.things.filter((t) => !left?.has(t.id) && !sim().things.has(t.id));
    }
    return a;
  };
  const fill = (a, most = Infinity) => { const n = Math.min(most, a.todo.length); if (n) quiet(() => { for (const t of a.todo.splice(0, n)) { add(t); a.ids.push(t.id); home.set(t.id, a.key); } }); if (!a.todo.length) part(square(a)); return n; };
  /** What the player took or broke stays gone when they come back; the rest is as it was. Who followed the player out of its square stays with them. */
  const clear = (a) => { live.delete(a.key); version++; const { things, driving } = sim(); quiet(() => { for (const id of a.ids) { const t = things.get(id); if (t?.alive && (t.mass > 0 || t.walk)) { const p = sim().position(id), next = id === driving ? live.get(key(...here)) : live.get(key(Math.round(p[0] / S), Math.round(p[2] / S))); if (next) { next.ids.push(id); continue; } } if (!t?.alive) { const h = home.get(id); if (!gone.has(h)) gone.set(h, new Set()); gone.get(h).add(id); } home.delete(id); despawn(id); } }); for (const c of a.colliders) { byCollider.delete(c.handle); world.removeCollider(c, false); } part(square(a)); };
  /** What the squares farther out are decorated with: asked for at the start, so that the picture has every kind ready. */
  const kinds = () => { const seen = new Map(), R2 = R + 8; if (!logic?.area) return []; for (const a of live.values()) for (const d of a.decor) seen.set(`${d.model}|${d.color}`, d); for (let i = -R2; i <= R2; i++) for (let j = -R2; j <= R2; j++) if (!live.has(key(i, j))) for (const t of ask(i, j)) if (t?.kind === 'decor' && BODY[t.model] !== undefined) for (const c of [t.color].flat()) { const color = c ?? '#8fa3b8'; if (!seen.has(`${t.model}|${color}`)) seen.set(`${t.model}|${color}`, { model: t.model, color }); } return [...seen.values()]; };
  /** Asks for `n` squares that are not there, without putting them anywhere: a mistake that only one square in fifty makes is found before a player walks into it. */
  const trial = (n) => { let count = 0, things = 0, decor = 0; for (let k = 0; count < n; k++) { const i = Math.round((k % 2 ? 1 : -1) * (R + 1 + (k * 7) % 40)), j = Math.round(((k >> 1) % 2 ? 1 : -1) * ((k * 13) % 50)); const one = read(i, j); things += one.things.length; decor += one.decor.length; count++; } return { things: things / n, decor: decor / n }; };
  const look = (feet) => { const i = Math.round(feet[0] / S), j = Math.round(feet[2] / S); if (here?.[0] === i && here[1] === j) return; here = [i, j]; queue = ring.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => !live.has(key(a, b))); old = [...live.values()].filter((a) => far(a, i, j) > OUT); };
  return { live, size: S, bare: !logic?.area, get kinds() { return kinds(); }, trial, get version() { return version; },
    /** Everything in sight at once: at the start and after a long jump. */
    begin(feet) { look(feet); for (const [i, j] of queue) fill(make(i, j)); queue = []; },
    step(feet) {
      look(feet); const [i, j] = here, near = (a, b) => Math.abs(a - i) <= 1 && Math.abs(b - j) <= 1; while (queue.length && near(...queue[0])) fill(make(...queue.shift())); // never without ground under the feet
      for (const a of live.values()) if (a.todo.length) { fill(a, near(a.i, a.j) ? Infinity : PER_STEP); return; }
      if (queue.length) make(...queue.shift()); else if (old.length) { const a = old.shift(); clear(a); }
    } };
}
