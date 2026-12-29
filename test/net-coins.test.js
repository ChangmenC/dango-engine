// One coin, two pages touching it in the same frame: the room gives it to the first, and the other page takes back what it had counted (event coin-lost). Either order; alone it is simply yours (A09).
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { createNet } from '../engine/net.js'; import { createRoom } from '../engine/room.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const run = ({ both, bobFirst = false, rejoin = false }) => {
  const { scene } = normalize({ win: 'none', player: { at: [0, 0.05, 0] }, online: { players: 4 }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }, { id: 'coin', kind: 'coin', at: [0, 1, 0] }] });
  const world = createSim(RAPIER, scene), out = [], queue = [], awards = [], clients = [], room = createRoom({ scene, world, rules: { take(r, p, id) { awards.push(p.name); } }, tell: (p, m) => out.push([p, m]) });
  const drain = () => { while (out.length) { const [p, m] = out.shift(); clients.find((c) => c.p === p && !c.gone)?.receive(m); } };
  const join = (name) => { const sim = createSim(RAPIER, scene), c = { sim, name }; let receive; sim.net = createNet({ sim, scene: sim.scene, connect(cb) { receive = cb; return { send(m) { queue.push([c, m]); }, close() {} }; }, clock: () => room.time, name }); c.receive = receive; c.p = room.join(name); clients.push(c); drain(); return c; };
  try { const a = join('Alice'), b = join('Bob'); a.p.place([0, 0.05, 0]); b.p.place(both ? [0, 0.05, 0] : [8, 0.05, 0]); drain();
    for (let f = 1; f <= 24; f++) { for (const c of [a, b]) c.sim.step({}); const q = queue.splice(0); for (const [c, m] of bobFirst ? q.reverse() : q) room.receive(c.p, m); room.tick(f * 1000 / 60); drain(); }
    let b2 = null; if (rejoin) { room.leave(b.p); b.gone = true; drain(); b2 = join('Bob'); for (let f = 25; f <= 30; f++) { for (const c of [a, b2]) c.sim.step({}); room.tick(f * 1000 / 60); drain(); } }
    const count = (c, t) => c.sim.events.filter((e) => e.type === t).length;
    return { awards, coins: [a, b].map((c) => c.sim.state.coins), lost: [a, b].map((c) => count(c, 'coin-lost')), got: [a, b].map((c) => count(c, 'coin')), again: b2 && { coins: b2.sim.state.coins, alive: !!b2.sim.things.get('coin')?.alive } };
  } finally { for (const c of clients) c.sim.world.free(); world.world.free(); }
};

test('alone at the coin: it is yours, nothing to take back', () => { const r = run({ both: false }); assert.deepEqual(r.awards, ['Alice']); assert.deepEqual(r.coins, [1, 0]); assert.deepEqual(r.lost, [0, 0]); });
test('both at the coin in the same frame: the room gives it once, and the page it was not given to takes its count back', () => {
  const r = run({ both: true }); assert.equal(r.awards.length, 1, 'given once'); const winner = r.awards[0] === 'Alice' ? 0 : 1; assert.equal(r.coins[winner], 1); assert.equal(r.coins[1 - winner], 0, 'not counted twice'); assert.deepEqual(r.got, [1, 1], 'each page saw itself touch it'); assert.equal(r.lost[1 - winner], 1, 'and the one it was not given to is told'); assert.equal(r.lost[winner], 0);
  const s = run({ both: true, bobFirst: true }); assert.equal(s.awards.length, 1); const w2 = s.awards[0] === 'Alice' ? 0 : 1; assert.equal(s.coins[w2], 1); assert.equal(s.coins[1 - w2], 0, 'the other order the same');
});
test('the one who lost the coin comes back: the coin stays taken, nothing is counted for it', () => { const r = run({ both: true, rejoin: true }); assert.deepEqual(r.again, { coins: 0, alive: false }); });

/** Finer control: a client may lose its line (nothing in, nothing out) and come back; the room may think a client is elsewhere. */
const room2 = (win = 'none') => {
  const { scene } = normalize({ win, player: { at: [0, 0.05, 0] }, online: { players: 4 }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }, { id: 'coin', kind: 'coin', at: [0, 1, 0] }] });
  const world = createSim(RAPIER, scene), out = [], queue = [], awards = [], clients = [], room = createRoom({ scene, world, rules: { take(r, p) { awards.push(p.name); } }, tell: (p, m) => out.push([p, m]) });
  const drain = () => { while (out.length) { const [p, m] = out.shift(); const c = clients.find((x) => x.p === p); if (c && !c.off) c.receive(m); } };
  const join = (name) => { const sim = createSim(RAPIER, scene), c = { sim, name, off: false }; let receive; sim.net = createNet({ sim, scene: sim.scene, connect(cb) { receive = cb; return { send(m) { if (!c.off) queue.push([c, m]); }, close() {} }; }, clock: () => room.time, name }); c.receive = receive; c.p = room.join(name); clients.push(c); drain(); return c; };
  let f = 0; const frames = (n, who = clients) => { for (let i = 0; i < n; i++) { f++; for (const c of who) c.sim.step({}); for (const [c, m] of queue.splice(0)) room.receive(c.p, m); room.tick(f * 1000 / 60); drain(); } };
  const back = (c) => { room.leave(c.p); c.off = false; c.p = room.join(c.name); drain(); }; /* the room saw the line go; the same page joins again and hears hello */
  const count = (c, t) => c.sim.events.filter((e) => e.type === t).length;
  return { join, frames, back, drain, awards, count, done: () => { for (const c of clients) c.sim.world.free(); world.world.free(); } };
};

test('a coin counted on a broken line, given to another meanwhile: taken back when the line comes again; taken alone on a broken line, asked again and given', () => {
  let r = room2(); try { const a = r.join('Alice'), b = r.join('Bob'); a.p.place([0, 0.05, 0]); r.drain(); b.off = true; b.p.place([0, 0.05, 0]); b.sim.player.teleport([0, 0.05, 0]); r.frames(24);
    assert.deepEqual(r.awards, ['Alice']); assert.equal(b.sim.state.coins, 1, 'Bob counted it on his broken line'); r.back(b); r.frames(5); assert.equal(b.sim.state.coins, 0, 'and takes it back when he hears the room again'); assert.equal(r.count(b, 'coin-lost'), 1); assert.equal(a.sim.state.coins, 1);
  } finally { r.done(); }
  r = room2(); try { const a = r.join('Alice'), b = r.join('Bob'); a.p.place([8, 0.05, 0]); a.sim.player.teleport([8, 0.05, 0]); r.drain(); b.off = true; b.sim.player.teleport([0, 0.05, 0]); r.frames(24, [b]); assert.deepEqual(r.awards, [], 'the room heard nothing');
    r.back(b); r.frames(5); assert.deepEqual(r.awards, ['Bob'], 'asked again, given'); assert.equal(b.sim.state.coins, 1); assert.equal(r.count(b, 'coin-lost'), 0);
  } finally { r.done(); }
});

test('playing together with win all-coins: the page the coin was not given to does not stay won', () => {
  const r = room2('all-coins'); try { const a = r.join('Alice'), b = r.join('Bob'); for (const c of [a, b]) { c.p.place([0, 0.05, 0]); c.sim.player.teleport([0, 0.05, 0]); } r.drain(); r.frames(24);
    assert.equal(r.awards.length, 1); const [win, lose] = r.awards[0] === 'Alice' ? [a, b] : [b, a]; assert.equal(win.sim.state.status, 'won'); assert.equal(lose.sim.state.status, 'playing', 'its win is taken back with the coin'); assert.equal(r.count(lose, 'unwon'), 1);
  } finally { r.done(); }
});

test('the room thinks the page is too far for the coin it took: the count goes back and the coin is out there again', () => {
  const r = room2(); try { const a = r.join('Alice'), b = r.join('Bob'); b.p.place([12, 0.05, 0]); r.drain(); b.sim.player.teleport([0, 0.05, 0]); r.frames(1, [b]);
    assert.deepEqual(r.awards, [], 'not given: too far for the room'); assert.equal(b.sim.state.coins, 0); assert.deepEqual([r.count(b, 'coin'), r.count(b, 'coin-lost'), r.count(b, 'coin-back')], [1, 1, 1]); assert.equal(b.sim.things.get('coin').alive, true, 'the coin is back for everybody'); assert.equal(a.sim.things.get('coin').alive, true);
  } finally { r.done(); }
});

test('a coin put back (the room said too far) while the player still stands on it: taken again without stepping off', () => {
  const { scene } = normalize({ win: 'none', player: { at: [0, 0.05, 0] }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }, { id: 'coin', kind: 'coin', at: [0, 1, 0] }] });
  const sim = createSim(RAPIER, scene); try {
    for (let i = 0; i < 10; i++) sim.step({}); assert.equal(sim.state.coins, 1, 'taken by standing there');
    assert.equal(sim.untake('coin'), true); assert.equal(sim.restore('coin'), true); assert.equal(sim.state.coins, 0);
    for (let i = 0; i < 5; i++) sim.step({}); assert.equal(sim.state.coins, 1, 'standing on it, it is taken again'); assert.equal(sim.things.get('coin').alive, false);
  } finally { sim.world.free(); }
});
