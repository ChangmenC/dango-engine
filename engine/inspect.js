// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Text answers about a level, so an agent does not need screenshots.
import { curveOf } from './curve.js';
const r = (n) => +n.toFixed(2), r2 = r, rv = (v) => `[${v.map(r).join(', ')}]`;
export const sizeOf = (t) => t.size ?? t.box ?? (t.sphere ? [t.sphere * 2, t.sphere * 2, t.sphere * 2] : [t.capsule[0] * 2, t.capsule[1], t.capsule[0] * 2]);
const aabb = (t, at = t.at) => {
  const s = sizeOf(t), a = (t.yaw ?? 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), n = Math.abs(Math.sin(a));
  const h = [(s[0] * c + s[2] * n) / 2, s[1] / 2, (s[0] * n + s[2] * c) / 2];
  return { min: at.map((v, i) => v - h[i]), max: at.map((v, i) => v + h[i]) };
};
const swept = (t) => { const b = aabb(t); if (t.move) for (let i = 0; i < 3; i++) { b.min[i] += Math.min(0, t.move.to[i]); b.max[i] += Math.max(0, t.move.to[i]); } return b; };
const gap = (a, b) => Math.hypot(...[0, 2].map((i) => Math.max(0, a.min[i] - b.max[i], b.min[i] - a.max[i])));

export function jumpStats(scene) {
  const g = -scene.gravity, { jump, speed } = scene.player;
  return { height: jump * jump / (2 * g), distance: speed * (2 * jump / g) };
}
/** Horizontal reach of a jump with take-off speed v that must land dy higher (negative: lower). */
const reach = (v, dy, scene) => { const g = -scene.gravity, disc = v * v - 2 * g * dy; return disc < 0 ? -1 : scene.player.speed * (v + Math.sqrt(disc)) / g; };

export function describe(sim) {
  const { scene } = sim, all = [...sim.things.values()], j = jumpStats(scene), out = [];
  out.push(`${scene.name}: ${all.length} things, ${scene.models.length} models, win=${scene.win}, killY=${scene.killY}`);
  out.push(`player feet ${rv(scene.player.at)} speed ${scene.player.speed}; jumps ${r(j.height)} m high, ${r(j.distance)} m far on level ground`);
  for (const [id, s] of Object.entries(sim.modelStats)) out.push(`model ${id}: ${s.meshes} meshes, ${s.triangles} tris, ${s.materials} materials, ${s.textures} textures, ${s.animations} animations, ${r(s.bytes / 1024)} KB`);
  for (const t of all) out.push(`${t.id} ${t.kind}${t.mass ? ` mass ${t.mass}` : ''} center ${rv(t.at)} size ${rv(sizeOf(t))} top ${r(swept(t).max[1])}${t.move ? ` moves ${rv(t.move.to)} in ${t.move.seconds}s` : ''}`);
  return out.join('\n');
}

export function check(sim, rules = '') {
  const { scene } = sim, all = [...sim.things.values()], notes = [];
  const solids = all.filter((t) => t.kind === 'solid'), springs = all.filter((t) => t.kind === 'spring');
  const spawn = scene.player.at, under = sim.ray([spawn[0], spawn[1] + 0.2, spawn[2]], [0, -1, 0], 200);
  if (!scene.player.walk) ; else if (!under) notes.push(`ERROR spawn: nothing below the player at ${rv(spawn)}; it falls forever. Put a solid under it or move player.at.`);
  else if (under.distance > 3.2) notes.push(`WARN spawn: player starts ${r(under.distance - 0.2)} m above "${under.id}".`);
  for (const t of all) if (t.kind === 'coin' || t.kind === 'goal' || t.kind === 'checkpoint') {
    const b = aabb(t);
    for (const s of solids) { const o = aabb(s); if (!s.model && t.at.every((v, i) => v > o.min[i] && v < o.max[i])) notes.push(`ERROR ${t.id}: its center is inside solid "${s.id}"; raise it to y ${r(o.max[1] + (b.max[1] - b.min[1]) / 2 + 0.05)}.`); }
    if (b.max[1] < scene.killY) notes.push(`ERROR ${t.id}: is below killY ${scene.killY}.`);
  }
  for (const o of scene.strips) if (o.path) { const [r, at] = curveOf(scene, o.id).bend(), reach = (x) => Math.max(...[x.side ?? 0].flat().map((v) => Math.abs(v) + x.width / 2)), s = scene.strips.filter((x) => x === o || x.along === o.id).sort((a, b) => reach(b) - reach(a))[0], need = reach(s); if (r < need) notes.push(`WARN ${o.id}: the bend at ${rv(at)} has a radius of ${r2(r)} m, but ${s === o ? 'it' : `"${s.id}" along it`} reaches ${r2(need)} m to the side, so its inner edge folds over. Move the points of the path near there apart, or make it narrower.`); }
  if (scene.win.includes('goal') && !all.some((t) => t.kind === 'goal')) notes.push('ERROR scene.win needs a goal, but no thing has kind "goal". Add one or set win to "all-coins"/"none".');
  if (scene.win.includes('coins') && !sim.state.totalCoins) notes.push('ERROR scene.win needs coins, but there are none.');
  if (sim.areas?.bare) notes.push('WARN the land has no end but is bare: `export function area(sim, a)` in logic.js says what stands on it.');
  else if (sim.areas) try { const { things, decor } = sim.areas.trial(200); if (things > 60) notes.push(`WARN area(): ${Math.round(things)} things per square of ${sim.areas.size} m on average; physics looks after each. What nobody touches should be kind "decor".`); if (decor > 400) notes.push(`WARN area(): ${Math.round(decor)} pieces of decor per square; above some 400 the picture gets slow.`); } catch (e) { notes.push(`ERROR ${e.message}`); }
  // Estimated reachability over bounding boxes: walk + jump + springs. Optimistic; prove it with `play`.
  const v0 = scene.player.jump, boxes = new Map(solids.map((s) => [s.id, swept(s)])), seen = new Set(); if (scene.land?.endless) boxes.set(scene.land.id, { min: [-1e9, -1e9, -1e9], max: [1e9, scene.land.at[1] + scene.land.hills * 1.6, 1e9] });
  const first = under && boxes.has(under.id) ? under.id : null, queue = first ? [first] : [];
  if (first) seen.add(first);
  const launch = (id) => { const b = boxes.get(id); return Math.max(v0, ...springs.filter((s) => gap(swept(s), b) === 0 && Math.abs(swept(s).min[1] - b.max[1]) < 1).map((s) => s.power)); };
  const slack = scene.player.radius * 2;
  while (queue.length) { const id = queue.shift(), a = boxes.get(id), v = launch(id);
    for (const [other, b] of boxes) if (!seen.has(other)) { const top = swept(sim.things.get(other)), dy = (sim.things.get(other).move ? aabb(sim.things.get(other)).max[1] : top.max[1]) - a.max[1]; const d = reach(v, dy, scene); if (d >= 0 && gap(a, b) <= d + slack) { seen.add(other); queue.push(other); } } }
  if (first && !/\.hook\(/.test(rules)) /* a rope reaches farther than a jump */ for (const t of all) if (t.kind === 'coin' || t.kind === 'goal') {
    const b = swept(t);
    const ok = [...seen].some((id) => { const s = boxes.get(id), dy = b.min[1] - s.max[1] - scene.player.height; const d = reach(launch(id), dy, scene); return d >= 0 && gap(s, b) <= d + slack; });
    if (!ok) { const J = jumpStats(scene), under = sim.ray([t.at[0], t.at[1] - 0.5, t.at[2]], [0, -1, 0], 60), floor = under ? t.at[1] - 0.5 - under.distance : null, reach = floor === null ? null : floor + J.height + scene.player.height + 0.3; notes.push(`WARN ${t.id}: looks unreachable (a jump is ${r(J.height)} m high, ${r(J.distance)} m far)${floor !== null && t.at[1] > reach ? `: the floor under it is at y ${r(floor)}, a jumping player touches up to about y ${r(reach)}, it is at y ${r(t.at[1])}` : ''}.${t.kind === 'coin' && scene.win.includes('all-coins') ? ' The win needs every coin, so the game cannot be won like this.' : ''} Move it lower or closer, or put a platform within reach (a higher player.jump changes the whole game).`); }
  }
  for (const [id, s] of Object.entries(sim.modelStats)) { if (s.triangles > 300000) notes.push(`WARN model ${id}: ${s.triangles} triangles is heavy for the web; decimate it.`); if (s.bytes > 15e6) notes.push(`WARN model ${id}: ${r(s.bytes / 1e6)} MB download.`); }
  return notes;
}

/** Questions: "under player", "near player 5", "where <id>", "ray x,y,z dx,dy,dz", "state" */
export function ask(sim, q) {
  const [verb, a, b] = q.trim().split(/\s+/), has = (id) => id === 'player' || sim.things.has(id);
  if (verb === 'state') { const p = sim.player; return `frame ${sim.state.frame} ${sim.state.status} feet ${rv(p.feet)} vel ${rv(p.velocity)} ${p.grounded ? `on ${p.ground}` : 'in air'} coins ${sim.state.totalCoins ? sim.state.got ?? sim.state.coins : sim.state.coins}/${sim.state.totalCoins}${sim.state.totalCoins && sim.state.coins > (sim.state.got ?? sim.state.coins) ? ` +${sim.state.coins - sim.state.got}` : ''} deaths ${sim.state.deaths}`; }
  if (verb === 'vars') return `${JSON.stringify(sim.state.vars, (k, v) => typeof v !== 'number' ? v : Number.isFinite(v) ? +v.toFixed(2) : String(v)).slice(0, 1500)} hud "${sim.state.hud}" things ${sim.things.size}`;
  if (verb === 'ray') { const v = (s) => s?.split(',').map(Number), from = v(a), dir = v(b); if (!(from?.length === 3 && dir?.length === 3 && [...from, ...dir].every(Number.isFinite))) return 'ray needs a place and a direction: ray 0,1,0 1,0,0'; const h = sim.ray(from, dir); return h ? `${h.id} at ${r(h.distance)} m` : 'nothing'; }
  if (!['under', 'near', 'where'].includes(verb)) return `unknown question "${q}". Use: state | vars | where <id> | under <id> | near <id> <radius> | ray x,y,z dx,dy,dz`;
  if (!has(a)) return `no thing called "${a}".`;
  const at = sim.position(a);
  if (verb === 'where') return rv(at);
  if (verb === 'under') { const h = sim.ray([at[0], at[1] + (a === 'player' ? 0.2 : -sizeOf(sim.things.get(a))[1] / 2 - 0.01), at[2]], [0, -1, 0]); return h ? `${h.id}, ${r(Math.max(0, h.distance - (a === 'player' ? 0.2 : 0)))} m below` : 'nothing below'; }
  const max = Number(b ?? 5), person = (t) => t.kind === 'walker'; // people: feet to feet, the same number as sim.near; things: to their nearest side
  return [...sim.things.values()].filter((t) => t.alive && t.id !== a).map((t) => { if (person(t)) return [t, Math.hypot(...sim.position(t.id).map((v, i) => v - at[i]))]; const x = aabb(t, sim.position(t.id)); return [t, Math.hypot(...at.map((v, i) => Math.max(0, x.min[i] - v, v - x.max[i])))]; }).filter(([, d]) => d <= max).sort((x, y) => x[1] - y[1]).slice(0, 12).map(([t, d]) => `${t.id} (${t.kind}) ${r(d)} m`).join('; ') || 'nothing';
}
