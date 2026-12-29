// A window that stops the game (sim.ask), open on one of two real pages of `dango host`, each in a browser of its own. Only keys and clicks, as a player: the page's own loop does every step.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as find, FLAGS } from '../tools/browser.js';

test('a window open on one page stops that game only: the other player is seen walking, taking, winning, leaving and coming back; afterwards nothing jumps or counts twice, and only a shared result of the room is shared', { timeout: 240000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-window-')), port = 26100 + Math.floor(Math.random() * 800);
  // Own win: the goal, for whoever reaches it. Shared: the room counts the coins of everybody, and at two all have won.
  writeFileSync(join(dir, 'scene.json'), JSON.stringify({ win: 'goal', logic: 'logic.js', keys: { menu: 'KeyM' }, player: { at: [0, 0, 0], speed: 6, figure: 'person' }, online: { players: 4, figure: 'person', teams: { red: [-2, 0, 0], blue: [2, 0, -6] } },
    things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [5.5, 0.7, -6] }, { id: 'end', kind: 'goal', at: [9.5, 1, -6] }, { id: 'c2', kind: 'coin', at: [-0.5, 0.7, -6] }] }));
  writeFileSync(join(dir, 'logic.js'), `export const online = { join(room, p) { p.show = { hp: 100 }; }, take(room, p, id) { room.state.got = (room.state.got ?? 0) + 1; } };
export function tick(sim) { if (sim.tapped('menu')) sim.ask('Paused', ['Return'], () => {}); if ((sim.net.state.got ?? 0) >= 2) sim.win('together'); }\n`);
  const host = spawn(process.execPath, [fileURLToPath(new URL('../dango.js', import.meta.url)), 'host', join(dir, 'scene.json'), '--port', String(port)]), browsers = [], bad = []; let said = ''; host.stderr.on('data', (d) => (said += d));
  const open = async (browser, name) => { const p = await browser.newPage({ viewport: { width: 640, height: 360 } }); p.on('pageerror', (e) => bad.push(`${name}: ${e.message}`)); await p.goto(`http://127.0.0.1:${port}/?name=${name}`); await p.waitForFunction(() => window.__dango?.sim?.net?.online, null, { timeout: 60000, polling: 200 }); return p; };
  const look = (p) => p.evaluate(() => { const s = window.__dango.sim, o = s.net.others[0]; return { frame: s.state.frame, status: s.state.status, coins: s.state.coins, feet: [...s.player.feet], panel: !!s.state.panel, got: s.net.state.got ?? 0, other: o ? { name: o.name, feet: [...o.feet] } : null, others: s.net.others.length, c1: !!s.things.get('c1')?.alive, c2: !!s.things.get('c2')?.alive }; });
  const walk = async (p, key, past) => { await p.keyboard.down(key); try { await p.waitForFunction(past, null, { timeout: 15000, polling: 30 }); } finally { await p.keyboard.up(key); } await p.waitForTimeout(500); return (await look(p)).feet; };
  const far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), still = (x, y, what) => { assert.equal(y.frame, x.frame, `${what}: A's own game stood still`); assert.deepEqual(y.feet, x.feet, `${what}: A did not move`); };
  try {
    await new Promise((r) => { host.stdout.once('data', r); host.once('exit', r); }); assert.equal(host.exitCode, null, said);
    for (let i = 0; i < 2; i++) browsers.push(await chromium.launch({ executablePath: find(), args: FLAGS }));
    const a = await open(browsers[0], 'A'); let b = await open(browsers[1], 'B'); await a.waitForFunction(() => window.__dango.sim.net.others[0]?.ages?.length > 4, null, { polling: 100, timeout: 20000 });
    const sees = (where, what) => a.waitForFunction((w) => { const o = window.__dango.sim.net.others[0]; return o && Math.hypot(o.feet[0] - w[0], o.feet[2] - w[2]) < 0.3; }, where, { timeout: 10000, polling: 50 }).catch(async () => assert.fail(`never: ${what} (${JSON.stringify(await look(a))} / B at ${where})`));
    // without a window: A sees B walk (the control)
    const start = (await look(b)).feet; await sees(start, 'A sees B at its start'); const x1 = await walk(b, 'KeyD', () => window.__dango.sim.player.feet[0] > 3); await sees(x1, 'without a window A sees B walk');
    // A opens its window with a key of the game
    await a.keyboard.press('KeyM'); await a.waitForFunction(() => window.__dango.sim.state.panel && document.activeElement.closest('.ask'), null, { timeout: 5000 }); await a.waitForTimeout(300); const held = await look(a);
    const x2 = await walk(b, 'KeyD', () => window.__dango.sim.player.feet[0] > 5.6 && !window.__dango.sim.things.get('c1')?.alive); await sees(x2, 'with its window open, A sees B walk on'); let A = await look(a), B = await look(b);
    still(held, A, 'B walked'); assert.equal(B.coins, 1, 'B took the coin'); await a.waitForFunction(() => !window.__dango.sim.things.get('c1')?.alive && window.__dango.sim.net.state.got === 1, null, { timeout: 5000 }); A = await look(a); assert.equal(A.coins, 0, 'the coin B took is not counted for A');
    const x3 = await walk(b, 'KeyD', () => window.__dango.sim.state.status === 'won'); await sees(x3, 'A sees B reach the goal'); A = await look(a); assert.equal((await look(b)).status, 'won', 'B has won for itself'); assert.equal(A.status, 'playing', 'that is not A\'s win'); still(held, A, 'B won');
    await b.close(); await a.waitForFunction(() => window.__dango.sim.net.others.length === 0, null, { timeout: 10000 }); still(held, await look(a), 'B left');
    b = await open(browsers[1], 'B'); const back = (await look(b)).feet; await sees(back, 'A sees B come back'); A = await look(a); still(held, A, 'B came back'); assert.equal(A.panel, true, 'the window is still open'); assert.equal((await look(b)).c1, false, 'the coin stays taken for the new B');
    // A closes it with a click: its game goes on from where it was, B where it is
    await a.locator('.ask .list button').first().click({ timeout: 5000 }); await a.waitForFunction(() => !window.__dango.sim.state.panel, null, { timeout: 5000 }); await a.waitForTimeout(700); A = await look(a);
    assert.ok(A.frame > held.frame, 'A plays again'); assert.ok(far(A.feet, held.feet) < 0.01, `nothing of A jumped: ${A.feet} / ${held.feet}`); assert.ok(far(A.other.feet, back) < 0.3, `B is seen where it is: ${A.other.feet} / ${back}`); assert.deepEqual([A.coins, A.status, A.got], [0, 'playing', 1], 'nothing counted twice, nobody else\'s win');
    // a result the room shares: it comes while A's window is open, and counts for A once, when A goes on
    await a.keyboard.press('KeyM'); await a.waitForFunction(() => window.__dango.sim.state.panel, null, { timeout: 5000 }); await a.waitForTimeout(300); const held2 = await look(a);
    const x4 = await walk(b, 'KeyA', () => !window.__dango.sim.things.get('c2')?.alive); await b.waitForFunction(() => window.__dango.sim.state.status === 'won', null, { timeout: 5000 }); await sees(x4, 'A sees B take the second coin');
    await a.waitForFunction(() => window.__dango.sim.net.state.got === 2 && !window.__dango.sim.things.get('c2')?.alive, null, { timeout: 5000 }); A = await look(a); still(held2, A, 'the room settled'); assert.equal(A.status, 'playing', 'not while the window is open');
    await a.locator('.ask .list button').first().click({ timeout: 5000 }); await a.waitForFunction(() => window.__dango.sim.state.status === 'won', null, { timeout: 5000 }); A = await look(a); assert.deepEqual([A.coins, A.got], [0, 2], 'won together, counted once');
    assert.deepEqual(bad, []);
  } finally { for (const x of browsers) await x.close().catch(() => {}); if (host.exitCode === null) { const gone = new Promise((r) => host.once('exit', r)); host.kill(); await gone; } rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
});
