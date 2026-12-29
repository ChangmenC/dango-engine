// A call the engine refuses leaves the world as it was: spawn with a joint that cannot be made, remove with a wrong field, drive to a car that is not there. The same call, put right, then works (A05).
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const make = (more = []) => { const { scene, errors } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, { id: 'post', box: [0.3, 3, 0.3], at: [-3, 1.5, 0] }, ...more] }); assert.deepEqual(errors, []); const sim = createSim(RAPIER, scene); sim.step({}); return sim; };
const count = (s) => ({ things: s.things.size, bodies: s.world.bodies.len(), colliders: s.world.colliders.len(), joints: s.joints.list.length });

test('spawn with a joint to nothing, or a good joint and then a bad one: nothing of it stays, and the same id can be spawned right after', () => {
  const s = make(), before = count(s);
  assert.throws(() => s.spawn({ id: 'ball1', sphere: 0.3, at: [0, 2, 2], mass: 1, join: [{ how: 'hinge', to: 'absent' }] }), /"to" names "absent", which is not there/); assert.deepEqual(count(s), before, 'no thing, body, collider or joint more');
  assert.throws(() => s.spawn({ id: 'ball2', sphere: 0.3, at: [0, 2, 2], mass: 1, join: [{ how: 'hinge', to: 'post' }, { how: 'hinge', to: 'absent' }] }), /absent/); assert.deepEqual(count(s), before, 'the good joint made before the bad one goes too');
  assert.equal(s.spawn({ id: 'ball1', sphere: 0.3, at: [0, 2, 2], mass: 1, join: [{ how: 'hinge', to: 'post' }] }), 'ball1', 'put right, the same id works'); assert.deepEqual(count(s), { ...before, things: before.things + 1, bodies: before.bodies + 1, colliders: before.colliders + 1, joints: before.joints + 1 });
  for (let i = 0; i < 30; i++) s.step({}); assert.ok(s.things.get('ball1').alive); s.world.free();
});

test('remove a walker with a wrong field: it stays standing; removed right, it falls', () => {
  const s = make([{ id: 'bob', kind: 'walker', at: [3, 0, 0] }]), bob = s.things.get('bob');
  assert.throws(() => s.remove('bob', { stay: -1 }), /stay: needs a number from 0/); assert.equal(bob.alive, true); assert.equal(bob.collider.isEnabled(), true); assert.equal(bob.fell, undefined);
  assert.throws(() => s.remove('bob', { sit: 1 }), /unknown field "sit"/); assert.equal(bob.alive, true);
  s.remove('bob', { stay: 0.5 }); assert.equal(bob.alive, false); assert.deepEqual(bob.fell, { push: [0, 0, 0], stay: 0.5 }); s.world.free();
});

test('drive to a car that is not there while driving: still in the car, inside and outside the same', () => {
  const s = make([{ id: 'car', kind: 'car', at: [3, 0, 0] }]); s.drive('car'); s.step({}); const at = [...s.player.feet];
  assert.throws(() => s.drive('absent'), /drive: "absent" is not a car\. There is: car\./); assert.equal(s.driving, 'car'); assert.equal(s.state.driving, 'car'); s.step({}); assert.ok(Math.hypot(s.player.feet[0] - at[0], s.player.feet[2] - at[2]) < 0.5, 'not put out beside the car');
  s.drive(null); assert.equal(s.driving, null); assert.equal(s.state.driving, null); s.world.free();
});

test('paint a group where one cannot be painted: none of them is painted; drive a removed car: no; a joint replaced by one that cannot be made: the old one stays', () => {
  const s = make([{ id: 'grp', box: [1, 1, 1], at: [5, 0.5, 0], repeat: { count: [3, 1, 1], step: [2, 0, 0] } }, { id: 'car1', kind: 'car', at: [-6, 0, 4] }, { id: 'door', box: [1, 2, 0.1], at: [0, 1, 4], mass: 1 }]);
  const g = s.ids('grp'); s.things.get(g[1]).skin = 'grass'; const colours = g.map((n) => s.things.get(n).color);
  assert.throws(() => s.paint('grp', 'gold'), /only things without a skin/); assert.deepEqual(g.map((n) => s.things.get(n).color), colours, 'the first was not painted either'); assert.deepEqual(g.map((n) => s.things.get(n).finish ?? null), [null, null, null]);
  s.remove('car1'); assert.throws(() => s.drive('car1'), /drive: "car1" is gone/); assert.equal(s.driving, null);
  s.join('door', { how: 'hinge', to: 'post', axis: [0, 1, 0] }); assert.equal(s.joints.list.length, 1); s.things.get('door').body.setRotation({ x: 0, y: 0.38, z: 0, w: 0.92 }, true);
  assert.throws(() => s.join('door', { how: 'hinge', to: 'post', axis: [0, 1, 0], limits: [-90, 90] }), /hinge/); assert.equal(s.joints.list.length, 1, 'the joint that was there is still there'); s.world.free();
});

test('roam starts every run from a fresh save; ask "ray" without a direction says how', async () => {
  const { roam } = await import('../tools/roam.js'), { ask } = await import('../engine/inspect.js'), seen = [], { scene } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }] });
  const first = createSim(RAPIER, scene, {}, { start(sim) { sim.save.n = (sim.save.n ?? 0) + 1; seen.push(sim.save.n); } }, {}); roam(first, { minutes: 0.02, runs: 3 }); assert.ok(seen.length >= 4, `${seen.length} starts`); assert.deepEqual([...new Set(seen)], [1], `every run saw a fresh save: ${seen}`);
  assert.equal(ask(first, 'ray 0,1,0'), 'ray needs a place and a direction: ray 0,1,0 1,0,0'); assert.match(ask(first, 'ray 0,1,0 1,0,0'), /nothing|at \d/); first.world.free();
});

test('a spawn that fails leaves nothing, also halfway (a wrong join on a thing with mass); the same id works next time', () => {
  const { scene } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [20, 1, 20], at: [0, -0.5, 0] }] }), s = createSim(RAPIER, scene); try {
    for (const bad of [{ colour: 'red' }, { box: [1, -1, 1] }, { join: [{ how: 'bogus' }] }, { mass: 1, join: [{ how: 'bogus' }] }, { mass: 1, join: [{ how: 'hinge', to: 'nobody' }] }]) { const before = s.hash(), n = s.things.size; assert.throws(() => s.spawn({ id: 'x', box: [1, 1, 1], at: [0, 1, 0], ...bad }), undefined, JSON.stringify(bad)); assert.equal(s.things.has('x'), false, `${JSON.stringify(bad)}: nothing left`); assert.equal(s.things.size, n); assert.equal(s.hash(), before); }
    s.spawn({ id: 'x', box: [1, 1, 1], at: [0, 1, 0], mass: 1 }); for (let i = 0; i < 30; i++) s.step({}); assert.equal(s.things.get('x').alive, true, 'the same id, made right'); assert.ok(s.position('x')[1] < 0.6, 'and it falls like any other');
  } finally { s.world.free(); }
});
