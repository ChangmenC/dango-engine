// T31 / 09B-r2 host.stop() resource cleanup:
// Covers normal stop, repeat stop, empty/active/multi/timed-out rooms, HTTP server reuse,
// AND re-entrant stop() triggered synchronously inside rules.start(), rules.join(), rules.leave(), and rules.tick().
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from '../engine/schema.js';
import { createSim } from '../engine/sim.js';
import { host } from '../tools/host.js';

const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;

function makeScene(extra = {}) {
  const { scene, errors } = normalize({
    win: 'none',
    online: { players: 4 },
    player: { at: [0, 0.1, 0] },
    things: [
      { id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] },
      { id: 'c1', kind: 'coin', at: [1, 1, 0] },
    ],
    ...extra,
  });
  assert.deepEqual(errors, []);
  return scene;
}

function trackedWorldFactory(scene) {
  const records = [];
  const postFreeAccess = [];
  const create = () => {
    const sim = createSim(RAPIER, scene, {});
    const rec = { id: records.length + 1, frees: 0, sim };
    records.push(rec);
    const origFree = sim.world.free.bind(sim.world);
    const origRay = sim.ray.bind(sim);
    const origPos = sim.position.bind(sim);
    sim.world.free = () => {
      rec.frees++;
      if (rec.frees === 1) return origFree();
    };
    sim.ray = (...a) => {
      if (rec.frees > 0) { postFreeAccess.push({ id: rec.id, op: 'ray' }); throw new Error('use-after-free ray'); }
      return origRay(...a);
    };
    sim.position = (...a) => {
      if (rec.frees > 0) { postFreeAccess.push({ id: rec.id, op: 'position' }); throw new Error('use-after-free position'); }
      return origPos(...a);
    };
    return sim;
  };
  return { create, records, postFreeAccess };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => {
  for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(20)) if (fn()) return true;
  return false;
};

function connect(port, room, name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/play?room=${room}&name=${name}`);
    const p = { ws, msgs: [], closed: null };
    ws.binaryType = 'arraybuffer';
    ws.onmessage = (e) => {
      if (typeof e.data === 'string') {
        const m = JSON.parse(e.data);
        p.msgs.push(m);
        if (m.k === 'hello') resolve(p);
      }
    };
    ws.onclose = (e) => { p.closed = e.code; };
    ws.onerror = () => reject(new Error(`ws error for ${room}/${name}`));
    setTimeout(() => reject(new Error(`hello timeout for ${room}/${name}`)), 4000);
  });
}

test('empty host stop and repeat stop leave caller HTTP server open and remove upgrade listener', async () => {
  const scene = makeScene();
  const factory = trackedWorldFactory(scene);
  const server = createServer((q, r) => r.end('alive'));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  try {
    const h = host({ server, scene, world: factory.create, rules: {} });
    assert.equal(server.listenerCount('upgrade'), 1);
    h.stop();
    h.stop();
    assert.equal(server.listenerCount('upgrade'), 0);
    assert.equal(factory.records.length, 0);
    assert.equal(h.rooms.size, 0);
    const res = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(await res.text(), 'alive');
  } finally {
    server.closeAllConnections();
    server.close();
  }
});

test('stop frees active, empty-not-timed-out and multiple room worlds exactly once without post-free access', async () => {
  const scene = makeScene();
  const factory = trackedWorldFactory(scene);
  const errors = [];
  const leaves = [];
  const server = createServer((q, r) => r.end('ok'));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  try {
    const h = host({
      server, scene, world: factory.create,
      rules: { leave: (room, p) => { leaves.push(p.name); } },
      log: (t) => { if (t.startsWith('ERROR')) errors.push(t); },
    });

    const a1 = await connect(port, 'active', 'A1');
    const a2 = await connect(port, 'active', 'A2');
    const e1 = await connect(port, 'emptyWait', 'E1');
    e1.ws.close();
    assert.ok(await until(() => h.rooms.get('emptyWait')?.room.players.size === 0));
    const m1 = await connect(port, 'multi', 'M1');

    assert.equal(factory.records.length, 3);
    assert.equal(h.rooms.size, 3);

    a1.ws.send(JSON.stringify({ k: 'shot', from: [0, 1.4, 0], dir: [1, 0, 0], victim: 2, seen: 0 }));
    a2.ws.send(JSON.stringify({ k: 'take', id: 'c1' }));
    h.stop();
    h.stop();

    assert.ok(await until(() => a1.closed !== null && a2.closed !== null && m1.closed !== null));
    await wait(60);

    assert.equal(h.rooms.size, 0);
    assert.equal(server.listenerCount('upgrade'), 0);
    assert.deepEqual(factory.records.map((r) => r.frees), [1, 1, 1]);
    assert.deepEqual(factory.postFreeAccess, []);
    assert.deepEqual(errors, []);
    assert.ok(leaves.includes('A1') && leaves.includes('A2') && leaves.includes('M1'));
    assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'ok');
  } finally {
    for (const r of factory.records) if (r.frees === 0) r.sim.world.free();
    server.closeAllConnections();
    server.close();
  }
});

test('natural empty-room timeout followed by stop frees world once; rebuilding host on same HTTP server works cleanly', async () => {
  const scene = makeScene();
  const factory1 = trackedWorldFactory(scene);
  const factory2 = trackedWorldFactory(scene);
  const server = createServer((q, r) => r.end('reused'));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const port = server.address().port;
  try {
    const h1 = host({ server, scene, world: factory1.create, rules: {} });
    const g = await connect(port, 'gone', 'G1');
    const s = await connect(port, 'stay', 'S1');
    g.ws.close();
    assert.ok(await until(() => h1.rooms.get('gone')?.room.players.size === 0));
    h1.rooms.get('gone').empty = 1800;
    assert.ok(await until(() => !h1.rooms.has('gone')));
    assert.equal(factory1.records[0].frees, 1);
    assert.equal(factory1.records[1].frees, 0);

    h1.stop();
    h1.stop();
    assert.ok(await until(() => s.closed !== null));
    assert.deepEqual(factory1.records.map((r) => r.frees), [1, 1]);
    assert.equal(server.listenerCount('upgrade'), 0);

    const h2 = host({ server, scene, world: factory2.create, rules: {} });
    assert.equal(server.listenerCount('upgrade'), 1);
    const c2 = await connect(port, 'fresh', 'P2');
    assert.equal(c2.msgs[0].k, 'hello');
    assert.equal(h2.rooms.size, 1);

    h2.stop();
    assert.ok(await until(() => c2.closed !== null));
    const ticksAfterStop = h2.stats.ticks;
    await wait(80);
    assert.equal(h2.stats.ticks, ticksAfterStop);
    assert.deepEqual(factory2.records.map((r) => r.frees), [1]);
    assert.equal(h2.rooms.size, 0);
    assert.equal(server.listenerCount('upgrade'), 0);
  } finally {
    for (const r of [...factory1.records, ...factory2.records]) if (r.frees === 0) r.sim.world.free();
    server.closeAllConnections();
    server.close();
  }
});

test('re-entrant stop() inside rules.start(), rules.join(), rules.tick(), and rules.leave() frees world once and leaves zero rooms/listeners', async () => {
  const scene = makeScene();

  for (const stage of ['start', 'join', 'tick']) {
    const factory = trackedWorldFactory(scene);
    const server = createServer((q, r) => r.end('http-still-alive'));
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    const port = server.address().port;
    let calls = 0;
    let leaves = 0;
    let h;
    const ws = new WebSocket(`ws://127.0.0.1:${port}/play?room=re_${stage}&name=P1`);
    ws.onerror = () => {};
    try {
      h = host({
        server, scene, world: factory.create,
        rules: {
          [stage]() { calls++; h.stop(); },
          leave() { leaves++; },
        },
      });
      assert.ok(await until(() => calls >= 1 && ws.readyState === 3, 4000), `${stage}: callback ran and ws closed`);
      h.stop(); // repeat stop safe
      await wait(60);
      assert.equal(calls, 1, `${stage}: hook called once`);
      assert.equal(h.rooms.size, 0, `${stage}: 0 rooms remaining`);
      assert.equal(server.listenerCount('upgrade'), 0, `${stage}: 0 upgrade listeners remaining`);
      assert.equal(ws.readyState, 3, `${stage}: client closed`);
      assert.deepEqual(factory.records.map((r) => r.frees), [1], `${stage}: world freed exactly once`);
      assert.deepEqual(factory.postFreeAccess, [], `${stage}: no post-free world access`);
      if (stage === 'join' || stage === 'tick') {
        assert.equal(leaves, 1, `${stage}: joined player leave hook invoked exactly once before world free`);
      } else {
        assert.equal(leaves, 0, 'start: no player joined so leave not invoked');
      }
      assert.equal(await (await fetch(`http://127.0.0.1:${port}/`)).text(), 'http-still-alive', `${stage}: HTTP server reusable`);
    } finally {
      try { ws.close(); } catch {}
      h?.stop();
      for (const r of factory.records) if (r.frees === 0) r.sim.world.free();
      server.closeAllConnections();
      server.close();
    }
  }

  // Re-entrant stop() inside rules.leave() must not double-leave or double-free
  {
    const factory = trackedWorldFactory(scene);
    const server = createServer((q, r) => r.end('ok'));
    await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
    const port = server.address().port;
    let leaves = 0;
    let h;
    try {
      h = host({
        server, scene, world: factory.create,
        rules: { leave() { leaves++; h.stop(); } },
      });
      const c = await connect(port, 'onleave', 'L1');
      c.ws.close();
      assert.ok(await until(() => leaves === 1 && h.rooms.size === 0, 4000));
      await wait(60);
      assert.equal(leaves, 1, 'leave hook ran exactly once without recursion');
      assert.deepEqual(factory.records.map((r) => r.frees), [1], 'world freed exactly once');
      assert.equal(server.listenerCount('upgrade'), 0);
    } finally {
      h?.stop();
      for (const r of factory.records) if (r.frees === 0) r.sim.world.free();
      server.closeAllConnections();
      server.close();
    }
  }
});
