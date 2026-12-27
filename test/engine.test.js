import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from '../engine/schema.js';
import { createSim, parseInputs } from '../engine/sim.js';
import { check, ask } from '../engine/inspect.js';
import { hints, readGlb } from '../engine/glb.js';
import { start } from '../engine/load.js';
await RAPIER.init();
const here = (f) => fileURLToPath(new URL(f, import.meta.url));
const floor = { id: 'floor', box: [40, 1, 10], at: [0, -0.5, 0] };
const make = (things, extra = {}) => { const { scene, errors } = normalize({ win: 'none', ...extra, things: [floor, ...things] }); assert.deepEqual(errors, []); return createSim(RAPIER, scene); };
const run = (sim, text) => { for (const i of parseInputs(text)) sim.step(i); return sim; };
const types = (sim) => sim.events.map((e) => e.type);

test('walks at the set speed and jumps to the predicted height', () => {
  const sim = run(make([]), 'wait 30; right 60'); const x0 = sim.player.feet[0]; run(sim, 'right 120');
  assert.ok(Math.abs(sim.player.feet[0] - x0 - 12) < 0.1, `moved ${sim.player.feet[0] - x0}`);
  let top = 0; run(sim, 'jump 1'); for (let i = 0; i < 60; i++) { sim.step({}); top = Math.max(top, sim.player.feet[1]); }
  assert.ok(Math.abs(top - 81 / 44) < 0.15, `top ${top}`);
});
test('walking never hitches on flat ground', () => {
  const sim = run(make([]), 'right 30'); let px = sim.player.feet[0];
  for (let i = 0; i < 150; i++) { sim.step({ x: 1 }); const x = sim.player.feet[0]; assert.ok(x - px > 0.09, `frame ${i} moved ${x - px}`); px = x; }
});
test('a wall blocks the player', () => { const sim = run(make([{ id: 'wall', box: [1, 4, 10], at: [4, 2, 0] }]), 'right 180'); assert.ok(sim.player.feet[0] < 3.2, `${sim.player.feet[0]}`); });
test('rides a horizontal and a vertical moving platform', () => {
  const side = run(make([{ id: 'raft', box: [3, 0.4, 3], at: [0, 0.2, 0], move: { to: [6, 0, 0], seconds: 6 } }], { player: { at: [0, 0.5, 0] } }), 'wait 180');
  assert.equal(side.player.ground, 'raft'); assert.ok(Math.abs(side.player.feet[0] - side.position('raft')[0]) < 0.15, `${side.player.feet[0]} vs ${side.position('raft')[0]}`);
  const lift = run(make([{ id: 'lift', box: [3, 0.4, 3], at: [0, 0.2, 0], move: { to: [0, 4, 0], seconds: 6 } }], { player: { at: [0, 0.5, 0] } }), 'wait 180');
  assert.equal(lift.player.ground, 'lift'); assert.ok(lift.player.feet[1] > 4, `${lift.player.feet[1]}`);
  run(lift, 'wait 90'); assert.equal(lift.player.ground, 'lift', 'stays on while it goes down');
});
test('coin, spring, checkpoint, hazard, goal', () => {
  const sim = run(make([{ id: 'c', kind: 'coin', at: [2, 0.7, 0] }, { id: 'cp', kind: 'checkpoint', at: [4, 1, 0] }, { id: 'spike', kind: 'hazard', box: [1, 0.5, 3], at: [7, 0.25, 0] }]), 'right 75');
  assert.equal(sim.state.coins, 1); assert.equal(sim.state.deaths, 1); assert.ok(Math.abs(sim.player.feet[0] - 4) < 1.5, 'respawns at the checkpoint'); assert.ok(types(sim).includes('checkpoint'));
  let top = 0; const up = make([{ id: 's', kind: 'spring', at: [0, 0.15, 0], power: 16 }]); for (let i = 0; i < 90; i++) { up.step({}); top = Math.max(top, up.player.feet[1]); } assert.ok(top > 5, `spring top ${top}`);
  const g = run(make([{ id: 'c', kind: 'coin', at: [-3, 0.7, 0] }, { id: 'end', kind: 'goal', at: [3, 1, 0] }], { win: 'goal+all-coins' }), 'right 60'); assert.equal(g.state.status, 'playing'); assert.ok(types(g).includes('goal-locked')); run(g, 'left 90; right 120'); assert.equal(g.state.status, 'won');
});
test('action key, spawn and despawn', () => {
  const sim = run(make([]), 'left 5; action 10; wait 5; action 3'); assert.equal(types(sim).filter((t) => t === 'action').length, 2); assert.deepEqual(sim.state.facing, [-1, 0]);
  const id = sim.spawn({ sphere: 0.3, at: [0, 3, 2], mass: 4, velocity: [10, 0, 0] }); run(sim, 'wait 30'); assert.ok(sim.position(id)[0] > 4); sim.despawn(id); assert.ok(!sim.things.has(id)); run(sim, 'wait 5');
  assert.throws(() => sim.spawn({ at: [0, 0, 0] }), /needs a shape/);
});
test('walking on a moving platform never loses a step, and crates ride along', () => {
  for (const to of [[0, 0, 0], [4, 0, 0], [0, 4, 0], [0, -4, 0]]) {
    const sim = make([{ id: 'f', box: [16, 0.4, 16], at: [6, 5, 0], move: { to, seconds: 4 } }, { id: 'c', box: [1, 1, 1], at: [6, 5.71, 5], mass: 5 }]); sim.player.teleport([0, 5.25, 0]); for (let i = 0; i < 30; i++) sim.step({});
    const c0 = sim.position('c'), f0 = sim.position('f');
    for (let i = 0; i < 60; i++) { const a = sim.player.feet, p = sim.position('f'); sim.step({ x: 1 }); const b = sim.player.feet, q = sim.position('f'); if (i > 20) assert.ok(b[0] - a[0] - (q[0] - p[0]) > 0.09, `platform ${to}: lost the step at frame ${i}`); }
    const c1 = sim.position('c'), f1 = sim.position('f'); for (const k of [0, 1]) assert.ok(Math.abs(c1[k] - c0[k] - (f1[k] - f0[k])) < 0.12, `crate left behind on ${to}: ${c1[k] - c0[k]} vs ${f1[k] - f0[k]}`);
  }
});
test('repeat, decor, skins', () => {
  const sim = make([{ id: 'w', box: [1, 1, 1], at: [5, 0.5, 0], mass: 1, color: ['#ff0000', '#00ff00'], repeat: { count: [1, 3, 2], step: [0, 1, 1] } }, { id: 't', kind: 'decor', model: 'tree', at: [1, 0, 0] }]);
  assert.deepEqual(sim.ids('w'), ['w.0', 'w.1', 'w.2', 'w.3', 'w.4', 'w.5']); assert.deepEqual(sim.things.get('w.5').at, [5, 2.5, 1]); assert.ok(!sim.things.has('t')); assert.equal(sim.position('nope'), null);
  const bad = normalize({ things: [{ id: 'a', kind: 'decor', model: 'treee', at: [0, 0, 0] }, { id: 'b', box: [1, 1, 1], at: [0, 0, 0], skin: 'gras' }, { id: 'c', box: [1, 1, 1], at: [0, 0, 0], repeat: { count: [0, 1, 1], step: [1, 1, 1] } }] }).errors.join(); for (const m of ['decor needs', 'Did you mean "grass"', '"repeat" needs']) assert.ok(bad.includes(m), bad);
});
test('falling below killY respawns', () => { const sim = run(make([], { player: { at: [19, 0.1, 0] } }), 'right 150'); assert.ok(sim.state.deaths >= 1); });
test('pushes dynamic crates, stacks stay up', () => {
  const sim = run(make([{ id: 'box', box: [0.8, 0.8, 0.8], at: [2, 0.4, 0], mass: 5 }, { id: 'a', box: [1, 1, 1], at: [-5, 0.5, 0], mass: 5 }, { id: 'b', box: [1, 1, 1], at: [-5, 1.5, 0], mass: 5 }]), 'right 90');
  assert.ok(sim.position('box')[0] > 3); assert.ok(Math.abs(sim.position('b')[1] - 1.5) < 0.05);
});
test('same inputs give the same hash; different inputs do not', () => {
  const t = [{ id: 'box', box: [1, 1, 1], at: [3, 3, 0.2], mass: 2 }, { id: 'm', box: [2, 0.3, 2], at: [6, 1, 0], move: { to: [0, 2, 0], seconds: 3 } }], s = 'right 80; right+jump 30; left 50';
  assert.equal(run(make(t), s).hash(), run(make(t), s).hash()); assert.notEqual(run(make(t), s).hash(), run(make(t), 'right 160').hash());
});
test('validation names the field and the fix', () => {
  const { errors } = normalize({ thigns: [], models: [{ id: 'm', file: '../x.glb' }], things: [{ id: 'a', bocks: [1, 1, 1], at: [0, 0, 0] }, { id: 'a', kind: 'con', at: [0, 0, 0] }, { id: 'b', box: [1, 1, 1] }] }), all = errors.join('\n');
  for (const s of ['"thigns". Did you mean "things"?', '"bocks". Did you mean "box"?', 'already used', 'Did you mean "coin"?', 'needs "at"', 'outside the game folder']) assert.ok(all.includes(s), `${s}\n${all}`);
});
test('check finds a missing floor, buried coins and unreachable goals', () => {
  const notes = check(make([{ id: 'c', kind: 'coin', at: [1, -0.5, 0] }, { id: 'far', kind: 'goal', at: [60, 1, 0] }], { win: 'goal' })).join('\n');
  assert.match(notes, /ERROR c: its center is inside solid "floor"/); assert.match(notes, /WARN far: looks unreachable/);
  assert.match(check(make([], { player: { at: [100, 1, 0] } })).join(), /nothing below the player/);
});
test('ask answers in text', () => { const sim = run(make([{ id: 'c', kind: 'coin', at: [3, 0.7, 0] }]), 'wait 20'); assert.match(ask(sim, 'under player'), /^floor/); assert.match(ask(sim, 'near player 5'), /c \(coin\)/); assert.match(ask(sim, 'where nope'), /no thing/); });
test('name suffixes and custom properties become collider hints', () => {
  assert.deepEqual(hints('Rock-convcolonly'), { collider: 'hull', hidden: true }); assert.deepEqual(hints('Coin_coin.003'), { kind: 'coin' }); assert.deepEqual(hints('Column'), {}); assert.deepEqual(hints('A-box', { collider: 'mesh', mass: 3 }), { collider: 'mesh', mass: 3 });
  assert.throws(() => readGlb(new Uint8Array(40)), /not a GLB/);
});
for (const f of ['blender.json', 'fbx.json', 'obj.json']) test(`Blender level via ${f} is playable`, async () => { const sim = run(await start(here(f)), 'right 200; right+jump 20; right 60'); assert.equal(sim.state.coins, 1); assert.ok(sim.player.feet[0] > 12.5, `${sim.player.feet}`); });
test('mood: weather, style, lights and effects are checked, and physics never sees them', () => {
  const extra = [{ id: 'l', kind: 'light', at: [0, 3, 0], repeat: { count: [3, 1, 1], step: [4, 0, 0] } }, { id: 'n', kind: 'neon', text: '団子', at: [0, 3, -4] }, { id: 'f', kind: 'effect', effect: 'fire', at: [2, 0, 0] }, { id: 'p', kind: 'decor', model: 'lamp', at: [5, 0, 0] }];
  const mood = { weather: 'storm', style: 'ink', sky: 'night', backdrop: 'city' }, a = run(make([]), 'right 60; right+jump 30'), b = run(make(extra, mood), 'right 60; right+jump 30');
  assert.equal(a.hash(), b.hash()); assert.equal(b.things.size, 1); assert.equal(b.scene.lights.length, 6); assert.equal(b.scene.weather.wet, 1, 'rain makes the ground wet');
  const bad = normalize({ weather: { rian: 1, fog: 9 }, style: 'inc', things: [{ id: 'n', kind: 'neon', at: [0, 0, 0] }, { id: 'e', kind: 'effect', effect: 'fier', at: [0, 0, 0] }, { id: 'l', kind: 'light', at: [0, 0, 0], box: [1, 1, 1] }] }).errors.join('\n');
  for (const m of [/unknown field "rian".*"rain"/, /weather\.fog.*up to 3/, /unknown style "inc".*"ink"/, /neon needs "text"/, /needs "effect": fire/, /unknown field "box"/]) assert.match(bad, m);
});
