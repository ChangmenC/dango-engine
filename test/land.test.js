// Hills, roads, rivers, rows and forests: physics, rules and picture stand on the same ground.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'; import { execFileSync, spawn } from 'node:child_process'; import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { check } from '../engine/inspect.js'; import { curve } from '../engine/curve.js'; import { createGround } from '../engine/walk.js'; import { decode } from '../tools/png.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), FILE = join(HOME, 'showcase/ours/valley/scene.json'), valley = () => JSON.parse(readFileSync(FILE, 'utf8')), make = (raw) => { const { scene, errors } = normalize(raw); assert.deepEqual(errors, []); return { scene, sim: createSim(RAPIER, scene) }; }, wrong = (...things) => normalize({ win: 'none', player: { at: [0, 0, 0] }, things }).errors;
const LAND = { id: 'ground', kind: 'land', size: [120, 90], hills: 4 }, ROAD = { id: 'road', kind: 'strip', path: [[-40, 0], [0, 10], [40, 0]], width: 6 };
await RAPIER.init();

test('the ground physics feels is the ground of the formula, on round numbers too', () => {
  const { sim } = make({ win: 'none', player: { at: [0, 0] }, things: [LAND] }); sim.step({}); let n = 0;
  for (let x = -58; x <= 58; x += 2) for (let z = -43.5; z <= 43.5; z += 1.5) { const h = sim.ray([x, 50, z], [0, -1, 0], 200); assert.ok(h, `no ground under ${x}, ${z}`); assert.ok(Math.abs(50 - h.distance - sim.ground(x, z)) < 0.002, `${x}, ${z}`); n++; }
  assert.ok(n > 3000); assert.equal(sim.ground(500, 0), null);
});

test('a path: there and back, and the radius of its tightest bend', () => {
  const c = curve([...Array(12)].map((_, i) => [Math.cos(i * Math.PI / 6) * 30, 0, Math.sin(i * Math.PI / 6) * 30]), true); assert.ok(Math.abs(c.length - 2 * Math.PI * 30) < 1, `${c.length}`); assert.ok(c.bend()[0] > 20 && c.bend()[0] < 35, `${c.bend()[0]}`);
  for (let s = 1; s < c.length; s += 3) for (const side of [-4, 0, 4]) { const n = c.near(c.at(s, side).at); assert.ok(Math.abs(n.side - side) < 0.1 && Math.abs(n.s - s) < 0.3, `${s} ${side}: ${n.s} ${n.side}`); }
});

test('roads lie on the land, rows stand beside them, forests keep away, both in the same places every time', () => {
  const a = make(valley()), b = make(valley()), things = [...a.scene.things, ...a.scene.decor]; assert.deepEqual(things, [...b.scene.things, ...b.scene.decor]); a.sim.step({}); const road = a.sim.strip('road');
  for (let s = 0; s < road.length; s += 5) { const p = road.at(s).at, h = a.sim.ray([p[0], p[1] + 3, p[2]], [0, -1, 0], 10); assert.equal(h?.id, 'road', `the land covers the road at ${s} m`); assert.ok(p[1] - a.sim.ground(p[0], p[2]) < 0.6, 'the road floats'); }
  const near = (id) => things.filter((t) => t.id.startsWith(`${id}.`)).map((t) => road.near(t.at).distance); assert.equal(near('forest').length, 260); assert.ok(Math.min(...near('forest')) > 3.5); assert.ok(near('lamp').length > 5 && near('lamp').every((d) => d > 4 && d < 6), String(near('lamp')));
});

test('who walks finds the way over hills', () => { const { sim } = make({ win: 'none', player: { at: [0, 0] }, things: [LAND] }); sim.step({}); const g = createGround(sim.world, RAPIER, sim.things), at = (x, z) => [x, sim.ground(x, z), z]; for (const [a, b] of [[at(-50, -40), at(50, 40)], [at(0, 40), at(12, -36)]]) assert.ok(g.path(a, b).whole); });

test('solid decor stops the player, the rest does not', () => { for (const solid of [true, false]) { const { sim } = make({ win: 'none', player: { at: [0, 0] }, things: [{ ...LAND, hills: 0 }, { id: 'tree', kind: 'decor', model: 'pine', at: [3, 0], solid }] }); for (let i = 0; i < 90; i++) sim.step({ x: 1 }); assert.equal(sim.player.feet[0] > 4, !solid, `${solid}: ${sim.player.feet}`); } assert.match(wrong({ id: 'c', kind: 'decor', model: 'cabin', at: [0, 0, 0], solid: true })[0], /hidden/); });

test('mistakes name their remedy, once each', () => {
  assert.match(wrong({ ...ROAD, along: 'x', path: undefined })[0], /"along" must name a strip/); assert.match(wrong({ ...LAND, size: 5 })[0], /"size": \[metres/); assert.match(wrong(LAND, { ...LAND, id: 'b' })[0], /only one "land"/); assert.match(wrong({ id: 'a', box: [1, 1, 1], at: [3, 4] })[0], /land|\[x, y, z\]/); assert.match(wrong({ id: 'a', kind: 'decor', model: 'pine', scatter: 5 })[0], /"in" must be/);
  assert.equal(wrong(LAND, { id: 'wood', kind: 'tree', scatter: 3000 }).length, 1, 'one mistake in a row of 3000 is told once');
  const { scene, sim } = make({ win: 'none', player: { at: [0, 0] }, things: [LAND, { ...ROAD, path: [[-20, 0], [0, 0], [-18, 4]], width: 9 }] }); assert.match(JSON.stringify(check(sim)), /WARN road: the bend at .* radius/);
});

test('the picture: grass, road and river; browser and Node agree', { timeout: 90000 }, () => {
  const out = join(tmpdir(), `dango-land-${process.pid}.png`); try { const log = execFileSync(process.execPath, [join(HOME, 'dango.js'), 'shot', FILE, out, 'right 40'], { encoding: 'utf8' }); assert.match(log, /: same/); const im = decode(readFileSync(out)); let green = 0, dark = 0; for (let i = 0; i < im.d.length; i += 4) { const [r, g, b] = [im.d[i], im.d[i + 1], im.d[i + 2]]; if (g > r + 25 && g > b + 25) green++; if (Math.max(r, g, b) < 75 && Math.abs(r - g) < 25) dark++; }
  const all = im.d.length / 4; assert.ok(green / all > 0.25, `green ${green / all}`); assert.ok(dark / all > 0.1, `road ${dark / all}`); } finally { rmSync(out, { force: true }); }
});

test('a wide world: only what is in sight is drawn, however large it is; "view" says how far that is', { timeout: 120000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-far-')), b = await chromium.launch({ executablePath: findChromium(), args: FLAGS }); let port = 24396; try {
    const at = async (view) => { const file = join(dir, 'scene.json'); writeFileSync(file, JSON.stringify({ win: 'none', sky: 'day', look: view ? { view } : {}, player: { at: [0, 0] }, things: [{ ...LAND, size: [1400, 1400] }, { id: 'pine', kind: 'decor', model: 'pine', scatter: 4000, solid: true }, { id: 'oak', kind: 'decor', model: 'oak', scatter: 300 }, ...Array.from({ length: 400 }, (_, i) => ({ id: `b${i}`, box: [3, 3, 3], at: [(i % 20) * 60 - 600, Math.floor(i / 20) * 60 - 595] }))] }));
      const s = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', file, '--port', ++port]); try { await new Promise((r) => s.stdout.once('data', r)); const p = await b.newPage({ viewport: { width: 640, height: 360 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); await p.goto(`http://127.0.0.1:${port}/?manual`); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 });
        const r = await p.evaluate(async () => { const G = window.__dango, count = () => { let n = 0, boxes = 0; G.look.stage.traverse((o) => { if (o.isInstancedMesh && o.visible && o.userData.loose) n += o.count; if (o.isMesh && o.visible && o.geometry.isInstancedBufferGeometry) boxes += o.geometry.instanceCount; }); return [n, boxes]; }, go = async (n) => { for (let i = 0; i < n; i++) { G.step({}); G.sync(1 / 60); G.render(); await new Promise(requestAnimationFrame); } }; await go(3); const a = count(); G.sim.player.teleport([400, G.sim.ground(400, 300) + 0.1, 300]); await go(20); return { a, b: count(), step: (() => { const t = performance.now(); for (let i = 0; i < 100; i++) G.sim.step({}); return (performance.now() - t) / 100; })() }; }); await p.close(); assert.deepEqual(bad, []); return r; } finally { s.kill(); } };
    const near = await at(), far = await at(900); assert.ok(near.a[0] > 300 && near.a[0] < 2500, `${near.a}`); assert.ok(near.b[0] > 300 && near.b[0] < 2500, `${near.b}`); assert.ok(far.a[0] > near.a[0] * 3, `${far.a}`); assert.ok(near.a[1] < 250 && far.a[1] > 380, `boxes ${near.a} ${far.a}`); assert.ok(near.step < 0.8, `${near.step} ms per step: thousands of trees must not cost physics anything`);
  } finally { await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); rmSync(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }); }
});
