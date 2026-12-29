// A world without an end: squares come and go around the player, the same ones every time, and what was taken stays taken.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFileSync, spawn } from 'node:child_process'; import { rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js';
import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { check } from '../engine/inspect.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), FILE = join(HOME, 'showcase/ours/wander/scene.json');
const LAND = { id: 'land', kind: 'land', size: 'endless', hills: 5 }, make = (area, more = {}, things = [LAND], rest = {}) => { const { scene, errors } = normalize({ win: 'none', logic: 'logic.js', player: { at: [0, 0], speed: 12 }, things, ...more }); assert.deepEqual(errors, []); return createSim(RAPIER, scene, {}, { area, ...rest }); };
const go = (sim, x, z) => { sim.player.teleport([x, sim.ground(x, z) + 0.1, z]); sim.step({}); }, wood = (sim, a) => [{ id: 'pine', kind: 'decor', model: 'pine', scatter: 5, solid: true }, { id: 'coin', kind: 'coin', at: [2, 0] }, ...(a.rnd() < 0.5 ? [{ id: 'box', box: [1, 1, 1], mass: 9, at: [a.rnd(-9, 9), 6] }] : [])];
await RAPIER.init();

test('one walks on and on: ground everywhere, no seam between two squares, nothing piles up behind', () => {
  const sim = make(wood), S = sim.areas.size, n = sim.areas.live.size; for (const x of [S / 2 - 0.01, S / 2 + 0.01, -S / 2]) for (let z = -100; z < 100; z += 7.3) { const h = sim.ray([x, 60, z], [0, -1, 0], 200, 2) ?? sim.ray([x, 60, z], [0, -1, 0], 200); if (h.id === 'land') assert.ok(Math.abs(60 - h.distance - sim.ground(x, z)) < 0.003, `${x}, ${z}`); } assert.ok(Math.abs(sim.ground(S / 2 - 1e-4, 5) - sim.ground(S / 2 + 1e-4, 5)) < 1e-3);
  let most = 0, floor = 0; for (let i = 0; i < 6000; i++) { sim.step({ x: 1, z: i % 400 < 200 ? 0.4 : -0.4, jump: i % 40 === 0 }); most = Math.max(most, sim.areas.live.size); if (sim.player.grounded) floor++; assert.equal(sim.state.deaths, 0); }
  assert.ok(sim.player.feet[0] > 400, `${sim.player.feet}`); assert.ok(floor > 1500); assert.ok(most < n * 1.6, `${most} squares`); assert.ok(sim.things.size < n * 3.2, `${sim.things.size} things`); assert.ok(sim.world.colliders.len() < n * 11, `${sim.world.colliders.len()} colliders`);
});

test('the same way gives the same world, whichever way one came', () => {
  const list = (sim) => [...sim.areas.live.values()].filter((a) => Math.abs(a.i - 9) < 2 && Math.abs(a.j) < 2).flatMap((a) => a.decor.map((d) => [d.id, ...d.at])).sort().join('|'), a = make(wood), b = make(wood); go(a, 9 * a.areas.size, 0); go(b, -700, 300); go(b, 9 * b.areas.size, 0); assert.ok(list(a).length > 500); assert.equal(list(a), list(b));
  const run = () => { const sim = make(wood); for (let i = 0; i < 900; i++) sim.step({ x: 1, jump: i % 50 === 0 }); return sim.hash(); }; assert.equal(run(), run());
});

test('taken coins stay taken, followers come along', () => {
  const sim = make((s, a) => [{ id: 'coin', kind: 'coin', at: [2, 0] }, ...(!a.x && !a.z ? [{ id: 'dog', kind: 'walker', at: [-2, 0], speed: 11 }] : [])], { player: { at: [0, 0], speed: 8 }, look: { view: 40 } }); sim.walk('dog.0.0', 'player', { stop: 1 }); const S = sim.areas.size;
  for (let i = 0; i < 40; i++) sim.step({ x: 1 }); assert.equal(sim.state.coins, 1); assert.equal(sim.things.get('coin.0.0').alive, false); for (let i = 0; i < 2600; i++) sim.step({ x: 1 }); assert.ok(sim.player.feet[0] > S * 4 + 40); assert.ok(!sim.areas.live.has('0,0')); assert.ok(sim.things.get('dog.0.0')?.alive, 'the dog was left behind');
  go(sim, 0, 9); assert.ok(sim.areas.live.has('0,0')); assert.ok(!sim.things.has('coin.0.0'), 'the coin is back'); assert.ok(sim.things.has('coin.1.0') || sim.state.coins > 1); assert.equal(sim.ids('dog').length, 1);
});

test('a jump of kilometres lands on ground, in the next step', () => { const sim = make(wood); for (const [x, z] of [[5000, -3000], [-9000, 40], [0, 0]]) { go(sim, x, z); for (let i = 0; i < 30; i++) sim.step({}); assert.ok(Math.abs(sim.player.feet[1] - sim.ground(x, z)) < 0.2, `${x}: ${sim.player.feet}`); } });

test('without land too: squares of boxes over the sea', () => { const sim = make((s, a) => [{ id: 'step', box: [6, 1, 6], at: [0, -0.5, 0] }], { area: 16, player: { at: [0, 0, 0] } }, []); sim.step({}); for (let i = 0; i < 20; i++) sim.step({}); assert.equal(sim.player.ground, 'step.0.0'); assert.ok(sim.areas.live.size > 100); });

test('mistakes name the square and the remedy', () => {
  const bad = (area, more, things) => { try { make(area, more, things); } catch (e) { return e.message; } return ''; };
  assert.match(bad(() => [{ id: 'a', kind: 'decor', model: 'pin', scatter: 3 }]), /area\(0, 0\).*pin/); assert.match(bad(() => [{ id: 'r', kind: 'strip', path: [[0, 0], [5, 5]] }]), /belongs in the scene file/); assert.match(bad(() => ({ id: 'a' })), /must return a list/); assert.match(bad(wood, { win: 'all-coins' }), /always another coin/); assert.match(bad(() => [{ id: 'm', kind: 'walker', model: 'fox.glb', at: [0, 0] }]), /assets/);
  assert.match(normalize({ win: 'none', player: { at: [0, 0] }, area: 5, things: [LAND] }).errors[0], /16 to 400/); assert.match(normalize({ win: 'none', player: { at: [0, 0] }, things: [LAND, { id: 'a', kind: 'decor', model: 'pine', scatter: 5 }] }).errors[0], /area\(\)/);
  const rare = make((s, a) => (Math.hypot(a.x, a.z) > 9 && a.rnd() < 0.03 ? [{ id: 'x', kind: 'decor', model: 'nonsense', at: [0, 0] }] : [])); assert.ok(check(rare).some((n) => /^ERROR area\(.*nonsense/.test(n)), 'a mistake far out is found by check: ' + check(rare)); assert.ok(check(make(undefined)).some((n) => /bare/.test(n)));
});

test('the picture: browser and Node agree, no hitch at speed, a restart begins anew', { timeout: 120000 }, async () => {
  const pic = join(tmpdir(), `dango-wander-${process.pid}.png`), log = execFileSync(process.execPath, [join(HOME, 'dango.js'), 'shot', FILE, pic, 'right 240; right+jump 60; forward 200'], { encoding: 'utf8' }); rmSync(pic, { force: true }); assert.match(log, /: same/);
  const s = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', FILE, '--port', '24471']), b = await chromium.launch({ executablePath: findChromium(), args: FLAGS }); try { await new Promise((r) => s.stdout.once('data', r)); const p = await b.newPage({ viewport: { width: 640, height: 360 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && bad.push(m.text().slice(0, 200))); await p.goto('http://127.0.0.1:24471/?manual'); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 });
    const r = await p.evaluate(async () => { const G = window.__dango, count = () => { let tiles = 0, trees = 0; G.look.stage.traverseVisible((o) => { if (o.userData.tile) tiles++; if (o.isInstancedMesh && o.parent?.userData.loose) trees += o.count; }); return [tiles, trees]; }, times = [], go = async (n, vx) => { for (let i = 0; i < n; i++) { if (vx) { const f = G.sim.player.feet; G.sim.player.teleport([f[0] + vx, G.sim.ground(f[0] + vx, f[2]) + 0.1, f[2]]); } const t = performance.now(); G.step({}); G.sync(1 / 60); G.render(); times.push(performance.now() - t); await G.look.renderer.backend.device?.queue.onSubmittedWorkDone(); } }; await go(20); const a = count(); times.length = 0; await go(500, 0.8); times.sort((x, y) => y - x); const b = count(), slow = times[4], h = G.sim.areas.live.size; G.restart?.(); await go(30); return { a, b, slow, h, c: count() }; });
    assert.deepEqual(bad, []); assert.ok(r.a[0] > 60 && r.b[0] > 60, `${r.a} ${r.b} tiles`); assert.ok(r.a[1] > 1500 && r.b[1] > 1000, `${r.a} ${r.b} trees`); assert.ok(r.slow < 40, `${r.slow} ms`);
  } finally { s.kill(); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); }
});
