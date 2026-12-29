// Another player never takes the name of a thing of the scene: with a box or a walker called "player2", B joins and leaves, comes back, leaves twice; the box and the walker stay as they were (A08).
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { createNet } from '../engine/net.js'; import { createRoom } from '../engine/room.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
/** A room and its clients in memory, all on the room's clock. */
const together = (more) => { const { scene, errors } = normalize({ win: 'none', player: { at: [0, 0.05, 0] }, online: { players: 4 }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }, ...more] }); assert.deepEqual(errors, []);
  const world = createSim(RAPIER, scene), out = [], clients = [], room = createRoom({ scene, world, rules: {}, tell: (p, m) => out.push([p, m]) });
  const drain = () => { while (out.length) { const [p, m] = out.shift(); clients.find((c) => c.p === p && !c.gone)?.receive(m); } };
  const join = (name) => { const sim = createSim(RAPIER, scene); let receive; const c = { sim, name }; sim.net = createNet({ sim, scene: sim.scene, connect(cb) { receive = cb; return { send() {}, close() {} }; }, clock: () => room.time, name }); c.receive = receive; c.p = room.join(name); clients.push(c); drain(); return c; };
  const leave = (c) => { room.leave(c.p); c.gone = true; drain(); };
  return { join, leave, drain, done: () => { for (const c of clients) c.sim.world.free(); world.world.free(); } };
};

for (const [what, thing] of [['a box', { id: 'player2', box: [1, 1, 1], at: [9, 0.5, 0] }], ['a walker', { id: 'player2', kind: 'walker', at: [9, 0, 0] }]]) test(`${what} called player2 stays itself while another player joins, leaves and comes back`, () => {
  const r = together([thing]); try { const a = r.join('Alice'), own = a.sim.things.get('player2'), at = [...a.sim.position('player2')], walks = !!own.walk;
    const b = r.join('Bob'), seen = a.sim.net.others[0]; assert.ok(seen, 'A sees B'); assert.notEqual(seen.thing, 'player2', 'B got a name of its own'); assert.equal(a.sim.things.get(seen.thing).walk.remote, true);
    assert.equal(a.sim.things.get('player2'), own, 'the same thing'); assert.equal(!!own.walk?.remote, false, 'not taken over'); assert.equal(!!own.walk, walks);
    r.leave(b); assert.equal(a.sim.net.others.length, 0); assert.equal(a.sim.things.has(seen.thing), false, 'what was made for B goes'); assert.equal(a.sim.things.get('player2'), own, 'player2 stays'); assert.ok(own.alive); assert.deepEqual(a.sim.position('player2').map((v) => +v.toFixed(3)), at.map((v) => +v.toFixed(3)));
    const b2 = r.join('Bob'); assert.equal(a.sim.net.others.length, 1); assert.notEqual(a.sim.net.others[0].thing, 'player2'); r.leave(b2); r.leave(b2); assert.ok(a.sim.things.get('player2').alive, 'leaving twice changes nothing more');
    for (let i = 0; i < 10; i++) a.sim.step({}); assert.ok(a.sim.things.get('player2').alive);
  } finally { r.done(); }
});

test('an empty map: the other player comes and goes under its usual name', () => {
  const r = together([]); try { const a = r.join('Alice'), b = r.join('Bob'); assert.equal(a.sim.net.others[0].thing, `player${b.p.id}`); r.leave(b); assert.equal(a.sim.things.has(`player${b.p.id}`), false); } finally { r.done(); }
});
