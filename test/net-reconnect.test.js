// Two real pages of `dango host`, each in a browser of its own, as players: keys only. Between the pages and the server a plain TCP relay, so that one page's line can really be cut (C23): the server sees it close, the page dials again by itself.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { createServer, connect } from 'node:net'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as find, FLAGS } from '../tools/browser.js';

/** The host, the relay and two browsers. cut(name): its lines end, as when the network goes; block(name, true): new lines of that page are refused until block(name, false). */
const rig = async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-reconnect-')), port = 27100 + Math.floor(Math.random() * 800);
  writeFileSync(join(dir, 'scene.json'), JSON.stringify({ win: 'all-coins', logic: 'logic.js', player: { at: [0, 0, 0], speed: 6, figure: 'person' }, online: { players: 4, figure: 'person' },
    things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [3, 0.7, 0] }, { id: 'c2', kind: 'coin', at: [12, 0.7, 0], sphere: 1.2 } /* big: after a new line the room puts A at another place of the start; far from c1, so that A running on past c1 on a slow machine does not take it too */] }));
  writeFileSync(join(dir, 'logic.js'), 'export function tick(sim) { sim.save.coins = sim.state.coins; sim.save.won = sim.state.status === \'won\'; }\n');
  const host = spawn(process.execPath, [fileURLToPath(new URL('../dango.js', import.meta.url)), 'host', join(dir, 'scene.json'), '--port', String(port)]), browsers = [], bad = [], lines = new Set(), blocked = new Set(), keys = []; let said = '';
  host.stderr.on('data', (d) => (said += d));
  // the relay: every connection of the pages goes through it; a line of the game is known by its first bytes
  const relay = createServer((c) => { const u = connect(port, '127.0.0.1'), l = { c, u, name: null, key: null }; lines.add(l); const end = () => { c.destroy(); u.destroy(); lines.delete(l); };
    c.once('data', (d) => { const s = d.toString('latin1'), m = /^GET \/play\?(\S*)/.exec(s); if (m) { const q = new URLSearchParams(m[1]); l.name = q.get('name'); l.key = q.get('key'); if (blocked.has(l.name)) return end(); } u.write(d); c.pipe(u); }); u.pipe(c); for (const x of [c, u]) { x.on('error', end); x.on('close', end); } });
  await new Promise((r) => relay.listen(0, '127.0.0.1', r)); const via = relay.address().port;
  const r = {
    bad, keys, via,
    cut: (name) => { let n = 0; for (const l of [...lines]) if (l.name === name) { keys.push(l.key); l.c.destroy(); l.u.destroy(); n++; } return n; },
    block: (name, on) => (on ? blocked.add(name) : blocked.delete(name)), live: (name) => [...lines].filter((l) => l.name === name).length,
    open: async (i, name) => { browsers[i] ??= await chromium.launch({ executablePath: find(), args: FLAGS }); const p = await browsers[i].newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => bad.push(`${name}: ${e.message}`)); await p.goto(`http://127.0.0.1:${via}/?name=${name}`); await p.waitForFunction(() => window.__dango?.sim?.net?.online, null, { timeout: 60000, polling: 200 }); return p; },
    look: (p) => p.evaluate(() => { const s = window.__dango.sim, n = (t) => s.events.filter((e) => e.type === t).length; return { coins: s.state.coins, got: s.state.got, status: s.state.status, hud: document.getElementById('coinText')?.textContent ?? '', c1: !!s.things.get('c1')?.alive, c2: !!s.things.get('c2')?.alive, lost: n('coin-lost'), unwon: n('unwon'), took: n('coin'), online: s.net.online, others: s.net.others.map((o) => o.name), feet: s.player.feet.map((v) => +v.toFixed(2)), frame: s.state.frame }; }),
    walk: async (p, key, past) => { const was = await r.look(p); await p.keyboard.down(key); try { await p.waitForFunction(past, null, { timeout: 15000, polling: 30 }); } catch { assert.fail(`never got there with ${key}: from ${JSON.stringify(was)} to ${JSON.stringify(await r.look(p))}`); } finally { await p.keyboard.up(key); } await p.waitForTimeout(400); },
    again: async (p, other) => { await p.waitForFunction(() => !window.__dango.sim.net.online, null, { timeout: 15000, polling: 20 }); await p.waitForFunction(() => window.__dango.sim.net.online && window.__dango.sim.net.others.length === 1, null, { timeout: 20000, polling: 50 }); await other.waitForFunction(() => window.__dango.sim.net.others.length === 1, null, { timeout: 10000, polling: 50 }); await p.waitForTimeout(800); },
    ready: async () => { await new Promise((ok) => { host.stdout.once('data', ok); host.once('exit', ok); }); assert.equal(host.exitCode, null, said); },
    done: async () => { for (const x of browsers) await x?.close().catch(() => {}); relay.close(); for (const l of lines) { l.c.destroy(); l.u.destroy(); } if (host.exitCode === null) { const gone = new Promise((ok) => host.once('exit', ok)); host.kill(); await gone; } rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); },
  };
  return r;
};

test('a coin the room gave stays counted when the line is cut and comes back, twice: on the page, in its own win, its events and its save; the other player sees nothing counted twice', { timeout: 240000 }, async () => {
  const r = await rig(); try {
    await r.ready(); const a = await r.open(0, 'A'), b = await r.open(1, 'B'); await a.waitForFunction(() => window.__dango.sim.net.others.length === 1, null, { timeout: 20000 });
    await r.walk(b, 'KeyA', () => window.__dango.sim.player.feet[0] < -3); /* B out of the way, online all the time */
    await r.walk(a, 'KeyD', () => !window.__dango.sim.things.get('c1')?.alive); await a.waitForTimeout(600);
    let A = await r.look(a); assert.deepEqual([A.coins, A.status, A.lost], [1, 'playing', 0], 'A took c1 and the room said yes');
    for (const time of ['first', 'second']) {
      assert.equal(r.cut('A'), 1, 'one line of A to cut'); await r.again(a, b); A = await r.look(a);
      assert.deepEqual({ coins: A.coins, got: A.got, status: A.status, c1: A.c1, lost: A.lost, unwon: A.unwon }, { coins: 1, got: 1, status: 'playing', c1: false, lost: 0, unwon: 0 }, `after the ${time} cut A keeps c1`); assert.match(A.hud, /1\/2/, `the page shows it: ${A.hud}`);
    }
    assert.equal(r.keys.length, 2); assert.match(r.keys[0], /^[0-9a-f]{24}$/, 'the page sent a key'); assert.equal(r.keys[1], r.keys[0], 'the same key on the new line: the same page');
    let B = await r.look(b); assert.deepEqual({ coins: B.coins, c1: B.c1, lost: B.lost, status: B.status }, { coins: 0, c1: false, lost: 0, status: 'playing' }, 'B: c1 gone, nothing counted, nothing taken back');
    await r.walk(a, 'KeyD', () => !window.__dango.sim.things.get('c2')?.alive); await a.waitForFunction(() => window.__dango.sim.state.status === 'won', null, { timeout: 15000 }); A = await r.look(a);
    assert.deepEqual([A.coins, A.got, A.status, A.lost, A.unwon], [2, 2, 'won', 0, 0], 'after coming back A takes the last coin and wins: its own win'); assert.match(A.hud, /2\/2/);
    await b.waitForFunction(() => !window.__dango.sim.things.get('c2')?.alive, null, { timeout: 15000 }); B = await r.look(b); assert.deepEqual([B.coins, B.status, B.lost], [0, 'playing', 0], 'not B\'s win, nothing counted for B');
    // the save: written when the page goes
    await a.goto('about:blank'); const saved = (await a.context().storageState()).origins.flatMap((o) => o.localStorage).filter(({ name }) => name.startsWith('dango:') && !name.includes('|')).map(({ value }) => JSON.parse(value));
    assert.deepEqual(saved, [{ coins: 2, won: true }], 'saved as it was played');
    assert.deepEqual(r.bad, []);
  } finally { await r.done(); }
});

test('R pressed while the line is down and the page waits to dial again: the same game goes back to its start; one line, one player, no page error once the line is back', { timeout: 240000 }, async () => {
  const r = await rig(); try {
    await r.ready(); const a = await r.open(0, 'A'), b = await r.open(1, 'B'); await a.waitForFunction(() => window.__dango.sim.net.others.length === 1, null, { timeout: 20000 });
    await r.walk(a, 'KeyD', () => !window.__dango.sim.things.get('c1')?.alive); await a.waitForTimeout(600); const before = await r.look(a); assert.equal(before.coins, 1, `A took c1 only: ${JSON.stringify(before)}`);
    r.block('A', true); assert.equal(r.cut('A'), 1, 'one line of A to cut'); await a.waitForFunction(() => !window.__dango.sim.net.online, null, { timeout: 15000, polling: 20 });
    await a.evaluate(() => { window.__was = window.__dango.sim; }); await a.keyboard.press('KeyR'); await a.waitForTimeout(2500); /* it tries to dial meanwhile, and is refused */
    const same = await a.evaluate(() => window.__was === window.__dango.sim); const held = await r.look(a);
    assert.equal(same, true, 'the game is not made anew while it belongs to a room'); assert.deepEqual([held.coins, held.online], [1, false], 'its coin stays, still offline');
    r.block('A', false); await a.waitForFunction(() => window.__dango.sim.net.online && window.__dango.sim.net.others.length === 1, null, { timeout: 30000, polling: 50 }); await a.waitForTimeout(6000); /* longer than the wait of a line that kept dialing in the background: a second line would be there by now */
    const A = await r.look(a), B = await r.look(b);
    assert.equal(r.live('A'), 1, 'one line of A at the server'); assert.deepEqual(B.others, ['A'], 'B sees one A, no "A 2"'); assert.deepEqual(A.others, ['B']); assert.deepEqual([A.coins, A.lost], [1, 0], 'A keeps its coin');
    assert.ok(A.frame > held.frame, 'A plays on'); assert.deepEqual(r.bad, []);
  } finally { await r.done(); }
});
