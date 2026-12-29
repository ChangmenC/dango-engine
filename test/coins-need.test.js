// "all-coins" means the coins of the level: a coin the rules make while playing is a bonus. It counts as a coin, never in place of one of the level (A07).
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { ask } from '../engine/inspect.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const make = (win, more = []) => { const { scene, errors } = normalize({ win, player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }, { id: 'far', kind: 'coin', at: [20, 0.7, 0] }, ...more] }); assert.deepEqual(errors, []); return createSim(RAPIER, scene); };
const steps = (s, n) => { for (let i = 0; i < n; i++) s.step({}); }, types = (s) => s.events.map((e) => e.type);

test('all-coins: a bonus coin at the feet is a coin, not the coin of the level; the level coin wins', () => {
  const s = make('all-coins'); s.spawn({ id: 'bonus', kind: 'coin', at: [0, 0.7, 0] }); steps(s, 3);
  assert.equal(s.state.coins, 1, 'the bonus counts as a coin'); assert.equal(s.state.got, 0); assert.equal(s.state.status, 'playing', 'but the coin of the level is still out there'); assert.ok(s.things.get('far').alive);
  assert.match(ask(s, 'state'), /coins 0\/1 \+1/); s.player.teleport([20, 0, 0]); steps(s, 3); assert.equal(s.state.status, 'won'); assert.equal(s.state.got, 1); s.world.free();
});

test('goal+all-coins: standing in the goal with only a bonus keeps it locked; with the level coin it opens', () => {
  const s = make('goal+all-coins', [{ id: 'end', kind: 'goal', at: [0, 1, 0] }]); s.spawn({ id: 'bonus', kind: 'coin', at: [0, 0.7, 0] }); steps(s, 3);
  assert.equal(s.state.status, 'playing'); const lock = s.events.find((e) => e.type === 'goal-locked'); assert.equal(lock?.coins, '0/1', 'it says how many coins of the level are taken');
  s.player.teleport([20, 0, 0]); steps(s, 3); assert.equal(s.state.got, 1); s.player.teleport([0, 0, 0]); steps(s, 5); assert.equal(s.state.status, 'won'); s.world.free();
});

test('the last coin of the level and the goal in the same frame still win; a restart counts from nothing; a level without coins of its own keeps its score', () => {
  const s = make('goal+all-coins', [{ id: 'end', kind: 'goal', at: [20, 1, 0] }]); s.player.teleport([20, 0, 0]); steps(s, 3); assert.equal(s.state.status, 'won', 'coin before goal in one frame'); assert.ok(types(s).indexOf('coin') < types(s).indexOf('won'));
  const t = make('all-coins'); t.spawn({ id: 'bonus', kind: 'coin', at: [0, 0.7, 0] }); steps(t, 3); const u = t.again(); t.world.free(); assert.deepEqual([u.state.coins, u.state.got, u.state.totalCoins], [0, 0, 1]); assert.equal(u.things.has('bonus'), false); u.world.free();
  const { scene } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }] }), v = createSim(RAPIER, scene); v.spawn({ id: 'b', kind: 'coin', at: [0, 0.7, 0] }); steps(v, 3); assert.equal(v.state.coins, 1); assert.match(ask(v, 'state'), /coins 1\/0/, 'no coins of its own: the score as before'); v.world.free();
});

/** Two coins of the level: c1 at the feet, c2 a step ahead; rules that do something to c2 at frame 3, and maybe more later. */
const rules = (tick, win = 'all-coins') => { const { scene, errors } = normalize({ win, player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [0, 0.7, 0] }, { id: 'c2', kind: 'coin', at: [3, 0.7, 0] }] }); assert.deepEqual(errors, []); const said = [], was = console.warn; console.warn = (m) => said.push(String(m)); try { const s = createSim(RAPIER, scene, {}, { tick }); return { s, said, run(n) { console.warn = (m) => said.push(String(m)); try { steps(s, n); } finally { console.warn = was; } } }; } finally { console.warn = was; } };
const walk = (r) => { r.run(5); r.s.player.teleport([3, 0, 0]); r.run(5); };

test('the rules take a coin of the level away for good: not counted, the goal stays where it was, and once nothing is left to take it is said once, with the coin and what to do', () => {
  const r = rules((sim) => { if (sim.state.frame === 3) sim.remove('c2'); }); walk(r); r.run(280); assert.deepEqual(r.said, [], 'not before 5 s: it may be hidden for a moment'); r.run(30);
  assert.deepEqual([r.s.state.got, r.s.state.totalCoins, r.s.state.status], [1, 2, 'playing'], 'not taken by the player, not taken off the goal: no win made of nothing');
  const out = r.s.events.filter((e) => e.type === 'coins-out'); assert.equal(out.length, 1, 'said once'); assert.deepEqual(out[0].ids, ['c2']); assert.equal(out[0].coins, '1/2');
  assert.equal(r.said.length, 1); assert.match(r.said[0], /"all-coins" cannot be won as things are: the rules took away "c2" before the player got it, and for 5 s no other coin of the level has been left to take \(1\/2\)/); assert.match(r.said[0], /sim\.win\(\)/); assert.match(r.said[0], /sim\.restore\('c2'\)/);
});
test('hidden for a while and back, or made again with its id: the level can still be won, and nothing is said', () => {
  for (const [what, tick] of [['restore', (sim) => { if (sim.state.frame === 3) sim.remove('c2'); if (sim.state.frame === 7) sim.restore('c2'); }], ['spawn again', (sim) => { if (sim.state.frame === 3) sim.despawn('c2'); if (sim.state.frame === 7) sim.spawn({ id: 'c2', kind: 'coin', at: [3, 0.7, 0] }); }]]) {
    const r = rules(tick); r.run(8); r.s.player.teleport([3, 0, 0]); r.run(5); assert.equal(r.s.state.status, 'won', `${what}: won`); assert.equal(r.s.state.got, 2, `${what}: it counts as the coin of the level`); assert.deepEqual(r.said, [], `${what}: nothing said`); assert.equal(r.s.events.filter((e) => e.type === 'coins-out').length, 0);
  }
});
test('rules that end the level themselves, a win without all-coins, a coin taken and made again: nothing said, nothing counted twice', () => {
  let r = rules((sim) => { if (sim.state.frame === 3) sim.remove('c2'); if (sim.state.got === 1) sim.win(); }); walk(r); assert.equal(r.s.state.status, 'won'); assert.deepEqual(r.said, [], 'the rules won it: nothing to say');
  r = rules((sim) => { if (sim.state.frame === 3) sim.remove('c2'); }, 'none'); walk(r); assert.deepEqual(r.said, []);
  r = rules((sim) => { if (sim.state.frame === 6) { sim.despawn('c1'); sim.spawn({ id: 'c1', kind: 'coin', at: [0, 0.7, 0] }); } }, 'none'); r.run(12); assert.deepEqual([r.s.state.coins, r.s.state.got], [2, 1], 'the same coin taken twice: once for the level, once as a bonus');
});
test('hidden longer than 5 s, then back: said once that it cannot be won as things are; back, it counts and the level is won', () => {
  const r = rules((sim) => { if (sim.state.frame === 3) sim.remove('c2'); if (sim.state.frame === 400) sim.restore('c2'); }); r.run(410); assert.equal(r.said.length, 1); r.s.player.teleport([3, 0, 0]); r.run(5); assert.equal(r.s.state.status, 'won'); assert.equal(r.said.length, 1, 'not said again');
});
