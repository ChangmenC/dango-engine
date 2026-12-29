// Two games from one scene object play apart: what the rules or a test change in one never shows in the other, in whichever order they began. A restart still plays on the same object, so a page keeps its hold on it.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const LOGIC = { tick(sim) { if (sim.scene.player.speed > 10) sim.save.fast = (sim.save.fast ?? 0) + 1; } }, raw = () => ({ win: 'none', player: { at: [0, 0.1, 0] }, things: [{ id: 'g', box: [80, 1, 30], at: [0, -0.5, 0] }, { id: 'crate', box: [1, 1, 1], at: [9, 0.5, 0], mass: 2 }], look: { sun: [-9, 15, 9] } });
const scene = () => { const { scene: s, errors } = normalize(raw()); assert.deepEqual(errors, []); return s; }, walk = (s, n) => { for (let k = 0; k < n; k++) s.step({ x: 1 }); return s; };
const alone = () => { const s = walk(createSim(RAPIER, scene(), {}, LOGIC, {}), 60), out = { x: s.player.feet[0], hash: s.hash() }; s.world.free(); return out; };

for (const order of ['A first', 'B first']) test(`two games from one scene (${order}): A runs fast and restarts, B plays as if alone`, () => {
  const one = scene(), saveA = {}, saveB = {}, make = { A: () => createSim(RAPIER, one, {}, LOGIC, saveA), B: () => createSim(RAPIER, one, {}, LOGIC, saveB) }, made = order === 'A first' ? { A: make.A(), B: make.B() } : (() => { const B = make.B(); return { A: make.A(), B }; })();
  let { A, B } = made; const solo = alone();
  try {
    A.scene.player.speed = 12; A.scene.things[1].at[0] = 3; A.scene.look.sun[1] = 2; walk(A, 15); assert.ok(saveA.fast > 0, 'A ran fast');
    assert.equal(B.scene.player.speed, 6, 'B does not see A\'s speed'); assert.equal(B.scene.things[1].at[0], 9, 'nor a nested change'); assert.equal(B.scene.look.sun[1], 15);
    const A2 = A.again(); A.world.free(); A = A2; assert.equal(A.scene.player.speed, 6, 'a restart begins as written'); assert.equal(A.scene.things[1].at[0], 9);
    walk(B, 60); assert.equal(B.player.feet[0], solo.x, 'B walks as far as alone'); assert.equal(B.hash(), solo.hash, 'the same game as alone'); assert.deepEqual(saveB, {}, 'B\'s save is its own');
    walk(A, 60); assert.equal(A.hash(), solo.hash, 'and A after its restart is that game too');
  } finally { A.world.free(); B.world.free(); }
});

test('a restart plays on the same scene object, written back as it was; one that begins after the other was freed plays on it too', () => {
  const one = scene(), a = createSim(RAPIER, one, {}, LOGIC, {}); assert.equal(a.scene, one, 'the first plays on the object it was given');
  a.scene.player.speed = 12; const b = a.again(); assert.equal(b.scene, one, 'again(): the same object, so a page keeps its hold'); assert.equal(one.player.speed, 6); a.world.free();
  const c = createSim(RAPIER, one, {}, LOGIC, {}); assert.notEqual(c.scene, one, 'b still plays on it: c gets its own'); c.world.free(); b.world.free();
  const d = createSim(RAPIER, one, {}, LOGIC, {}); assert.equal(d.scene, one, 'nobody plays on it any more: d plays on it'); d.world.free();
});
