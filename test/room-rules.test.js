// The rules a room keeps for everybody, checked with two players of our own: taking coins only within reach, walls stop shots, a jump across the map is refused but the way home is not, a quiet player is still seen, two of the same name are told apart, a full room has a place again when one leaves.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { createRoom, packMove, unpack } from '../engine/room.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const made = (things, o = {}, rules = {}) => { const { scene, errors } = normalize({ win: 'none', online: { players: 3, ...o }, player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [80, 1, 80], at: [0, -0.5, 0] }, ...things] }); assert.deepEqual(errors, []); const world = createSim(RAPIER, scene, {}), heard = new Map(), room = createRoom({ scene, world, rules, tell: (p, m) => { if (!heard.has(p.id)) heard.set(p.id, []); heard.get(p.id).push(m); } }); return { room, world, heard, said: (p) => (heard.get(p.id) ?? []).filter((m) => typeof m === 'string').map((m) => JSON.parse(m)) }; };
/** Walks a player there in small steps, as a page would report it. */
const walk = (r, p, to, steps = 60) => { const from = [...p.feet]; for (let i = 1; i <= steps; i++) { r.room.tick(r.room.time + 1000 / 60); r.room.receive(p, packMove({ epoch: p.epoch, time: r.room.time, at: from.map((v, k) => v + (to[k] - v) * i / steps), yaw: 0 })); } };

test('a coin is taken only by who is near it, also in height: not from the floor below', () => {
  const r = made([{ id: 'deck', box: [10, 0.4, 10], at: [0, 9.8, 0] }, { id: 'up', kind: 'coin', at: [0, 11, 0] }, { id: 'down', kind: 'coin', at: [2, 1, 0] }]); try {
    const a = r.room.join('Anna'); r.room.receive(a, JSON.stringify({ k: 'take', id: 'up' })); assert.ok(!r.room.taken.has('up'), 'the coin ten metres above is out of reach');
    r.room.receive(a, JSON.stringify({ k: 'take', id: 'down' })); assert.ok(r.room.taken.has('down'), 'the one beside is taken');
    a.place([0, 10, 0]); r.room.receive(a, JSON.stringify({ k: 'take', id: 'up' })); assert.ok(r.room.taken.has('up'), 'up there it can be taken'); } finally { r.world.world.free(); }
});
test('a shot through a wall does not hit; without the wall it does', () => {
  for (const wall of [true, false]) { const hits = [], r = made(wall ? [{ id: 'wall', box: [6, 4, 0.5], at: [0, 2, -3] }] : [], {}, { hit: (room, from, to) => hits.push(to.name) }); try { const a = r.room.join('Anna'), b = r.room.join('Ben'); a.place([0, 0, 0]); b.place([0, 0, -6]); r.room.tick(r.room.time + 16);
      r.room.receive(a, JSON.stringify({ k: 'shot', victim: b.id, seen: r.room.time, from: [0, 1.4, 0], dir: [0, 0, -1] })); assert.deepEqual(hits, wall ? [] : ['Ben'], wall ? 'the wall is in the way' : 'nothing in the way'); assert.ok(r.said(b).some((m) => m.k === 'shot'), 'the others hear it either way'); } finally { r.world.world.free(); } }
});
test('a jump across the map is refused and the player put back; the way back home is not; far numbers change nothing', () => {
  const r = made([]); try { const a = r.room.join('Anna'), home = [...a.feet]; walk(r, a, [10, 0, 0]); assert.ok(Math.abs(a.feet[0] - 10) < 0.5, `walked: ${a.feet}`);
    const n = r.said(a).filter((m) => m.k === 'place').length; r.room.tick(r.room.time + 16); r.room.receive(a, packMove({ epoch: a.epoch, time: r.room.time, at: [1e6, 0, 0], yaw: 0 })); assert.ok(a.feet[0] < 20, 'not taken'); assert.equal(r.said(a).filter((m) => m.k === 'place').length, n + 1, 'told where it really is');
    r.room.tick(r.room.time + 1500); r.room.receive(a, packMove({ epoch: a.epoch, time: r.room.time, at: home, yaw: 0 })); assert.ok(Math.hypot(a.feet[0] - home[0], a.feet[2] - home[2]) < 0.01, `home again: ${a.feet}`);
    r.room.receive(a, packMove({ epoch: a.epoch, time: r.room.time, at: [NaN, 0, 0], yaw: 0 })); assert.ok(a.feet.every(Number.isFinite)); } finally { r.world.world.free(); }
});
test('a player who sends nothing is still seen by the others, at least once a second', () => {
  const r = made([]); try { const a = r.room.join('Anna'), b = r.room.join('Ben'); r.heard.clear(); for (let i = 0; i < 120; i++) r.room.tick(r.room.time + 1000 / 60);
    const updates = (r.heard.get(b.id) ?? []).filter((m) => typeof m !== 'string'); assert.ok(updates.length >= 2, `${updates.length} updates in 2 s`); } finally { r.world.world.free(); }
});
test('two of the same name are told apart; a full room has a place again when one leaves', () => {
  const r = made([], { players: 2 }); try { const a = r.room.join('Anna'), b = r.room.join('anna'); assert.equal(a.name, 'Anna'); assert.equal(b.name, 'anna 2'); assert.equal(r.room.join('Cleo'), null, 'full');
    r.room.leave(a); const c = r.room.join('Anna'); assert.ok(c, 'a place again'); assert.equal(c.name, 'Anna', 'the name is free again too'); assert.equal(r.room.players.size, 2); } finally { r.world.world.free(); }
});
