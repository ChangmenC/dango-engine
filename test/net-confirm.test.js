// A coin the room said was yours stays yours when your line breaks and comes back (C23). What the room did not say was yours goes back; whose it was is never guessed from a name.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { createNet } from '../engine/net.js'; import { createRoom } from '../engine/room.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;

/** Two coins, c1 at x 0 and c2 at x 6. Pages can lose their line in either direction; the server's room can be made again (emptied, or the server started anew). */
const world2 = (win = 'none') => {
  const { scene } = normalize({ win, player: { at: [0, 0.05, 0] }, online: { players: 4 }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [0, 1, 0] }, { id: 'c2', kind: 'coin', at: [6, 1, 0] }] });
  const worlds = [], awards = [], out = [], queue = [], clients = []; let room = null, f = 0;
  const make = () => { const w = createSim(RAPIER, scene); worlds.push(w); room = createRoom({ scene, world: w, rules: { take(r, p, id) { awards.push([p.name, id]); } }, tell: (p, m) => out.push([p, m]) }); };
  make();
  const drain = () => { while (out.length) { const [p, m] = out.shift(); const c = clients.find((x) => x.p === p); if (c && !c.deaf && !c.off) c.receive(m); } };
  const join = (name, key = null) => { const sim = createSim(RAPIER, scene), c = { sim, name, key, off: false, deaf: false }; let receive; sim.net = createNet({ sim, scene: sim.scene, connect(cb) { receive = cb; return { send(m) { if (!c.off) queue.push([c, m]); }, close() {} }; }, clock: () => room.time, name }); c.receive = receive; c.p = room.join(name, key); clients.push(c); drain(); return c; };
  const frames = (n, who = clients.filter((c) => !c.gone), reverse = false) => { for (let i = 0; i < n; i++) { f++; for (const c of who) c.sim.step({}); const q = queue.splice(0); for (const [c, m] of reverse ? q.reverse() : q) if (room.players.get(c.p?.id) === c.p) room.receive(c.p, m); room.tick(f * 1000 / 60); drain(); } };
  /** The room saw the line go; the same page joins again (same key) and hears hello. */
  const back = (c) => { if (room.players.get(c.p?.id) === c.p) room.leave(c.p); c.receive(JSON.stringify({ k: 'lost' })); c.off = false; c.deaf = false; c.p = room.join(c.name, c.key); drain(); };
  const count = (c, t) => c.sim.events.filter((e) => e.type === t).length;
  const goTo = (c, x) => { c.p.place([x, 0.05, 0]); drain(); };
  const view = (c) => ({ coins: c.sim.state.coins, got: c.sim.state.got, status: c.sim.state.status, c1: !!c.sim.things.get('c1').alive, c2: !!c.sim.things.get('c2').alive, lost: count(c, 'coin-lost'), back: count(c, 'coin-back'), unwon: count(c, 'unwon') });
  return { join, frames, back, drain, goTo, view, count, awards, get room() { return room; }, again() { for (const c of clients) if (!c.gone && room.players.get(c.p?.id) === c.p) room.leave(c.p); out.length = 0; make(); }, done: () => { for (const c of clients) c.sim.world.free(); for (const w of worlds) w.world.free(); } };
};

for (const key of [null, 'alice-key-0001']) test(`the room said yes, then the line broke: the same page comes back, twice, and keeps its coin; the other player online sees nothing change (${key ? 'with' : 'without'} a key)`, () => {
  const r = world2(); try {
    const a = r.join('Alice', key), b = r.join('Bob', key && 'bob-key-00002'); r.goTo(b, 14); r.frames(20);
    assert.deepEqual(r.awards, [['Alice', 'c1']]); assert.equal(r.view(a).coins, 1);
    r.back(a); r.frames(5); assert.deepEqual(r.view(a), { coins: 1, got: 1, status: 'playing', c1: false, c2: true, lost: 0, back: 0, unwon: 0 }, 'kept after one new line');
    r.back(a); r.frames(5); assert.deepEqual(r.view(a), { coins: 1, got: 1, status: 'playing', c1: false, c2: true, lost: 0, back: 0, unwon: 0 }, 'and after a second one');
    assert.deepEqual(r.view(b), { coins: 0, got: 0, status: 'playing', c1: false, c2: true, lost: 0, back: 0, unwon: 0 }, 'Bob was online all the time: the coin is gone for him, nothing counted, nothing taken back');
    r.goTo(a, 6); r.frames(10); assert.deepEqual(r.awards, [['Alice', 'c1'], ['Alice', 'c2']], 'after coming back the next coin is given as usual'); assert.equal(r.view(a).coins, 2); assert.equal(r.view(a).lost, 0);
  } finally { r.done(); }
});

test('both touch it in the same frame, either order: the winner keeps it over a new line, the loser stays without it over a new line', () => {
  for (const bobFirst of [false, true]) { const r = world2(); try {
    const a = r.join('Alice', 'alice-key-0001'), b = r.join('Bob', 'bob-key-00002');
    r.goTo(a, 0); r.goTo(b, 0); r.frames(20, [a, b], bobFirst); /* both stand on c1 from the start: they touch it in the same frame, the room hears them in this order */
    assert.deepEqual([r.count(a, 'coin'), r.count(b, 'coin')], [1, 1], 'each page saw itself touch it');
    const [win, lose] = r.awards[0][0] === 'Alice' ? [a, b] : [b, a]; assert.equal(r.awards.length, 1, 'given once');
    r.frames(3); assert.equal(r.view(win).coins, 1); assert.equal(r.view(lose).coins, 0);
    r.back(win); r.frames(3); assert.equal(r.view(win).coins, 1, `the winner keeps it (${bobFirst ? 'Bob' : 'Alice'} asked first)`); assert.equal(r.view(win).lost, 0);
    r.back(lose); r.frames(3); assert.equal(r.view(lose).coins, 0, 'the loser does not get it back on a new line'); assert.equal(r.view(lose).lost, 1, 'taken back once, not twice');
  } finally { r.done(); } }
});

test('the room gave the coin, its answer was lost with the line: with a key the room says so on the new line; without one nothing proves it, so the count goes back', () => {
  for (const key of ['bob-key-00002', null]) { const r = world2(); try {
    const a = r.join('Alice', 'alice-key-0001'), b = r.join('Bob', key); r.goTo(a, 14); r.goTo(b, 0);
    b.deaf = true; r.frames(20); assert.deepEqual(r.awards, [['Bob', 'c1']], 'the room gave it to Bob'); assert.equal(r.view(b).coins, 1, 'counted by touching it');
    r.back(b); r.frames(3);
    if (key) assert.deepEqual(r.view(b), { coins: 1, got: 1, status: 'playing', c1: false, c2: true, lost: 0, back: 0, unwon: 0 }, 'kept: the room said it was given to this key');
    else assert.deepEqual([r.view(b).coins, r.view(b).lost], [0, 1], 'no key: not kept on a guess');
    assert.deepEqual([r.view(a).coins, r.view(a).c1], [0, false], 'Alice: gone, not hers');
  } finally { r.done(); } }
});

test('the line broke before the room heard the take: asked again on the new line and given; a confirmed coin is not asked again', () => {
  const r = world2(); try {
    const a = r.join('Alice', 'alice-key-0001'); a.off = true; r.frames(20); assert.deepEqual(r.awards, [], 'the room heard nothing'); assert.equal(r.view(a).coins, 1);
    r.back(a); r.frames(3); assert.deepEqual(r.awards, [['Alice', 'c1']]); assert.equal(r.view(a).coins, 1);
    r.back(a); r.frames(3); assert.deepEqual(r.awards, [['Alice', 'c1']], 'not asked a second time'); assert.deepEqual([r.view(a).coins, r.view(a).lost], [1, 0]);
  } finally { r.done(); }
});

test('another page with the same name is not given the coins of the first: names are not proof', () => {
  for (const key2 of ['other-key-0003', null]) { const r = world2(); try {
    const a = r.join('Alice', 'alice-key-0001'); r.frames(20); assert.equal(r.view(a).coins, 1);
    r.room.leave(a.p); a.p = null; a.gone = true; r.drain();
    const a2 = r.join('Alice', key2); r.frames(3); assert.deepEqual(r.view(a2), { coins: 0, got: 0, status: 'playing', c1: false, c2: true, lost: 0, back: 0, unwon: 0 }, 'a new page called Alice: the coin is gone, none of it counted');
    a.gone = false; r.back(a); r.frames(3); assert.deepEqual([r.view(a).coins, r.view(a).lost], [1, 0], 'the first page, back with its key: still its coin'); assert.notEqual(a.p.name, a2.p.name, 'the room tells the two apart');
  } finally { r.done(); } }
});

test('the room is made again (server started anew, or it emptied): coins it gave to this page stay counted; coins it gave to others are out there again', () => {
  const r = world2(); try {
    const a = r.join('Alice', 'alice-key-0001'), b = r.join('Bob', 'bob-key-00002'); r.goTo(b, 6); r.frames(20);
    assert.deepEqual(r.awards.map(([n, id]) => `${n} ${id}`).sort(), ['Alice c1', 'Bob c2']); assert.deepEqual([r.view(a).c2, r.view(b).c1], [false, false]);
    r.again(); r.back(a); r.back(b); r.frames(3);
    assert.deepEqual(r.view(a), { coins: 1, got: 1, status: 'playing', c1: false, c2: true, lost: 0, back: 1, unwon: 0 }, 'Alice keeps c1; c2 is there again for her');
    assert.deepEqual(r.view(b), { coins: 1, got: 1, status: 'playing', c1: true, c2: false, lost: 0, back: 1, unwon: 0 }, 'Bob keeps c2; c1 is there again for him');
    r.goTo(b, 0); r.frames(20); assert.deepEqual(r.awards.at(-1), ['Bob', 'c1'], 'the new room gives c1 to Bob');
    assert.deepEqual([r.view(b).coins, r.view(a).coins, r.view(a).lost], [2, 1, 0], 'Bob counts it; Alice keeps what the old room gave her');
  } finally { r.done(); }
});

test('win all-coins: the winner whose line breaks after the room said yes stays won on the new line', () => {
  const { scene } = normalize({ win: 'all-coins', player: { at: [0, 0.05, 0] }, online: { players: 4 }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [0, 1, 0] }] });
  const w = createSim(RAPIER, scene), sim = createSim(RAPIER, scene), out = []; let receive, f = 0;
  const room = createRoom({ scene, world: w, tell: (p, m) => out.push(m) }), q = [];
  sim.net = createNet({ sim, scene: sim.scene, connect(cb) { receive = cb; return { send(m) { q.push(m); }, close() {} }; }, clock: () => room.time, name: 'Alice' });
  try { let p = room.join('Alice', 'alice-key-0001'); const drain = () => { while (out.length) receive(out.shift()); }; drain();
    for (let i = 0; i < 20; i++) { f++; sim.step({}); for (const m of q.splice(0)) room.receive(p, m); room.tick(f * 1000 / 60); drain(); }
    assert.equal(sim.state.status, 'won'); room.leave(p); receive('{"k":"lost"}'); p = room.join('Alice', 'alice-key-0001'); drain();
    for (let i = 0; i < 5; i++) { f++; sim.step({}); for (const m of q.splice(0)) room.receive(p, m); room.tick(f * 1000 / 60); drain(); }
    assert.equal(sim.state.status, 'won', 'still won'); assert.equal(sim.events.filter((e) => e.type === 'unwon' || e.type === 'coin-lost').length, 0);
  } finally { sim.world.free(); w.world.free(); }
});

test('the key of a page is not handed on: not in what the room tells others, not in JSON of the player', () => {
  const { scene } = normalize({ win: 'none', online: { players: 4 }, things: [{ id: 'floor', box: [10, 1, 10], at: [0, -0.5, 0] }] });
  const w = createSim(RAPIER, scene), said = []; try {
    const room = createRoom({ scene, world: w, tell: (p, m) => said.push(String(m)) }); const p = room.join('Alice', 'secret-key-0001'); room.join('Bob', 'bob-key-00002');
    assert.equal(p.key, 'secret-key-0001'); assert.ok(!JSON.stringify(p).includes('secret'), 'not in JSON of p'); assert.ok(!said.some((m) => m.includes('secret-key')), 'not in any message');
    for (const bad of ['short', 'has space in it', 'x'.repeat(65), 42]) assert.equal(room.join('Eve', bad)?.key ?? null, null, `not taken as a key: ${bad}`);
  } finally { w.world.free(); }
});
