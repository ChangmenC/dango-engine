// Walkers, animated characters, own keys and rules, first person, levels, saves: without a browser, in the browser, and in the packed file.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs'; import { spawnSync, spawn } from 'node:child_process'; import { join, dirname } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js';
import { start } from '../engine/load.js'; import { parseInputs } from '../engine/sim.js'; import { normalize } from '../engine/schema.js';
const HERE = dirname(fileURLToPath(import.meta.url)), one = join(HERE, 'levels/one.json'), two = join(HERE, 'levels/two.json'), cli = join(dirname(HERE), 'dango.js'), tmp = mkdtempSync(join(tmpdir(), 'dango-hooks-'));
const run = (sim, text) => { for (const i of parseInputs(text, sim.scene.keys)) sim.step(i); return sim; }, make = async (things, extra = {}) => { const { createSim } = await import('../engine/sim.js'), R = (await import('@dimforge/rapier3d-deterministic-compat')).default, { scene, errors } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, ...things], ...extra }); assert.deepEqual(errors, []); return createSim(R, scene); };
let b; before(async () => { await start(one); b = await chromium.launch({ executablePath: findChromium(), headless: true, args: FLAGS }); }); after(async () => { await Promise.race([b?.close(), new Promise((r) => setTimeout(r, 4000))]); rmSync(tmp, { recursive: true, force: true }); });

test('a walker finds the way around a wall, never through it', async () => {
  const sim = await make([{ id: 'wall', box: [0.6, 3, 20], at: [5, 1.5, -6] }, { id: 'foe', kind: 'walker', at: [10, 0, -8], speed: 5 }]); sim.walk('foe', 'player'); let crossed = null, last = sim.position('foe');
  for (let i = 0; i < 700; i++) { sim.step(); const p = sim.position('foe'); if (last[0] >= 5 && p[0] < 5) crossed = p[2]; last = p; } assert.ok(crossed > 4, `crossed the wall line at z ${crossed}`); assert.ok(sim.events.some((e) => e.type === 'arrived' && e.id === 'foe')); assert.ok(Math.hypot(...last) < 1.5);
});
test('path() is null when a place is closed off, and opens when the wall goes', async () => {
  const w = (id, box, at) => ({ id, box, at }), sim = await make([w('n', [6, 3, 0.5], [10, 1.5, -3]), w('s', [6, 3, 0.5], [10, 1.5, 3]), w('e', [0.5, 3, 6.5], [13, 1.5, 0]), w('door', [0.5, 3, 6.5], [7, 1.5, 0])]);
  assert.equal(sim.path('player', [10, 0, 0]), null); sim.remove('door'); sim.step(); assert.ok(sim.path('player', [10, 0, 0]).length >= 1);
});
test('walkers climb steps, avoid hazards, walk their path, fall and are pushed', async () => {
  const sim = await make([{ id: 'deck', box: [4, 0.3, 4], at: [-8, 0.15, 0] }, { id: 'lava', kind: 'hazard', box: [2, 0.5, 6], at: [-3, 0.25, 0] }, { id: 'a', kind: 'walker', at: [0, 0, 1], path: [[-8, 0.3, 0]] }, { id: 'c', kind: 'walker', at: [18, 0, 18] }]); let hot = false;
  for (let i = 0; i < 400; i++) { sim.step(); const p = sim.position('a'); if (Math.abs(p[0] + 3) < 1 && Math.abs(p[2]) < 3) hot = true; } assert.equal(hot, false); assert.ok(Math.abs(sim.position('a')[1] - 0.32) < 0.05);
  sim.push('c', [30, 6, 0]); for (let i = 0; i < 300; i++) sim.step(); assert.ok(sim.events.some((e) => e.type === 'fell' && e.id === 'c')); assert.deepEqual(sim.near('player', 50, 'walker'), ['a']);
});
test('a harmful walker sends the player back; sixty of them stay apart and cheap', async () => {
  const sim = await make([{ id: 'foe', kind: 'walker', at: [4, 0, 0], harm: true }, { id: 'crowd', kind: 'walker', at: [-16, 0, -16], repeat: { count: [10, 1, 6], step: [1, 0, 1] } }]); sim.walk('foe', 'player', { stop: 0 }); for (const id of sim.ids('crowd')) sim.walk(id, [-10, 0, 10]);
  const t0 = performance.now(); for (let i = 0; i < 600; i++) sim.step(); assert.ok((performance.now() - t0) / 600 < 8 * (process.env.DANGO_LIGHT ? 5 : 1) /* a rented computer of unknown speed */); assert.ok(sim.state.deaths > 0);
  const all = sim.ids('crowd').map((id) => sim.position(id)); let close = 9; all.forEach((p, i) => all.forEach((q, j) => { if (i < j) close = Math.min(close, Math.hypot(p[0] - q[0], p[2] - q[2])); })); assert.ok(close > 0.35, `closest pair ${close}`);
});
test('own keys, before(), hash(), push, say, act, lose and first person aim', async () => {
  const sim = run(await start(one), 'right 20; dash 1; wait 5; call 1; wait 5'); assert.equal(sim.state.vars.dash, 1); assert.ok(sim.player.feet[0] > 2.4); assert.equal(sim.events.find((e) => e.type === 'say').text, '过来');
  const h = sim.hash(); sim.state.vars.dash = 9; assert.notEqual(sim.hash(), h); run(sim, 'wait 900'); assert.equal(sim.state.status, 'lost'); assert.ok(sim.events.some((e) => e.type === 'act'));
  const gun = run(await start(two), 'look foe.0; action 1; wait 3; look foe.2; action 1; forward 30'); assert.equal(gun.state.vars.hits, 2); assert.ok(gun.player.feet[2] < -2 && gun.player.feet[0] > 0.5);
});
test('mistakes in the new fields are explained', () => {
  const e = normalize({ keys: { jump: 'KeyJ', a: 'j' }, next: '../x.json', camera: { fov: 500, first: true, look: 3 }, view: 'x.txt', player: { model: 'a.fbx' }, things: [{ id: 'w', kind: 'walker', at: [0, 0, 0], sped: 3, height: 0.2, path: [1] }] }).errors.join('\n');
  for (const word of ['scene.keys.jump', 'scene.keys.a', 'scene.next', 'camera.fov', 'camera.look', 'scene.view', 'dango import', 'Did you mean "speed"', '2 x radius', '"path"']) assert.ok(e.includes(word), word);
});
test('packed: two levels, win, next, save and the characters are drawn', async () => {
  const out = join(tmp, 'game.html'), r = spawnSync(process.execPath, [cli, 'pack', one, out], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /2 levels/); assert.doesNotMatch(r.stderr, /Warning/);
  const c = await b.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(), errors = []; p.on('pageerror', (e) => errors.push(e.message)); await p.goto(pathToFileURL(out).href); const ready = () => p.waitForFunction(() => window.__dango, null, { timeout: 30000 }); await ready(); assert.equal(await p.evaluate(() => window.__dango.error ?? null), null);
  await p.keyboard.press('KeyC'); await p.waitForSelector('#tags p'); assert.equal(await p.textContent('#tags p'), '过来'); assert.match(await p.textContent('#bars'), /HP 80\/100/);
  await p.waitForTimeout(1500); await p.keyboard.press('KeyR'); await p.waitForTimeout(700); const [seen, real] = await p.evaluate(() => { const { x, z } = window.__dango.sim.things.get('folk').body.translation(); return [window.__dango.actors.drawnAt[0], [x, z]]; }); assert.ok(Math.hypot(seen[0] - real[0], seen[1] - real[1]) < 0.3, `drawn at ${seen}, is at ${real}`); // after a restart too
  await p.evaluate(() => window.__dango.sim.player.teleport([18, 0.2, 4])); await p.waitForFunction(() => window.__dango.sim.state.status === 'won'); assert.match(await p.textContent('#winKey'), /下一关/); await p.keyboard.press('Space'); await p.waitForFunction(() => document.title === 'Hooks 2'); await ready();
  assert.ok(await p.evaluate(() => window.__dango.sim.save.best > 0)); assert.equal(await p.isVisible('#dot'), true); assert.deepEqual(errors, []); await c.close();
});
test('touch: buttons for own keys, swipe turns the view', async () => {
  const port = 21000 + Math.floor(Math.random() * 9000), s = spawn(process.execPath, [cli, 'serve', one, '--port', port, '--release'], { stdio: 'ignore' }), c = await b.newContext({ viewport: { width: 800, height: 400 }, hasTouch: true, isMobile: true }), p = await c.newPage();
  try { for (let i = 0; ; i++) try { await p.goto(`http://127.0.0.1:${port}/`); break; } catch (e) { if (i > 40) throw e; await new Promise((r) => setTimeout(r, 150)); } await p.waitForFunction(() => window.__dango, null, { timeout: 30000 }); assert.deepEqual(await p.$$eval('#pad .own', (l) => l.map((e) => e.dataset.n)), ['dash', 'call']);
    const x = await p.locator('#pad .own[data-n=call]').boundingBox(); await p.touchscreen.tap(x.x + 20, x.y + 20); await p.waitForFunction(() => window.__dango.sim.events.some((e) => e.type === 'say')); const from = await p.evaluate(() => window.__dango.camera.position.toArray());
    await p.evaluate(() => { const t = (type, x) => document.getElementById('pad').dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: 60, bubbles: true })); Element.prototype.setPointerCapture = () => {}; t('pointerdown', 450); t('pointermove', 650); t('pointerup', 650); }); await p.waitForTimeout(200); const to = await p.evaluate(() => window.__dango.camera.position.toArray()); assert.ok(Math.hypot(to[0] - from[0], to[2] - from[2]) > 2);
  } finally { s.kill(); await c.close(); }
});
test('browser and Node agree on walkers and aim', () => { for (const [f, keys] of [[one, 'right 60; dash 1; wait 60'], [two, 'look foe.1; forward 40; action 1; wait 20']]) { const r = spawnSync(process.execPath, [cli, 'shot', f, join(tmp, 'x.png'), keys], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.match(r.stdout, /same/); assert.doesNotMatch(r.stdout, /browser errors/); } });
test('people surround their goal, and get past a prop that looks like a step', async () => {
  const sim = await make([{ id: 'foe', kind: 'walker', at: [-9, 0, 0], repeat: { count: [1, 1, 5], step: [0, 0, 1.1] } }, { id: 'foot', box: [0.75, 0.25, 0.75], at: [-4, 0.125, 1.1] }, { id: 'post', box: [0.2, 1.2, 0.2], at: [-4, 0.85, 1.1] }, { id: 'foot2', box: [0.75, 0.25, 0.75], at: [-4, 0.125, 0] }, { id: 'post2', box: [0.2, 1.2, 0.2], at: [-4, 0.85, 0] }]);
  for (const id of sim.ids('foe')) sim.walk(id, 'player', { stop: 1.45 }); for (let i = 0; i < 900; i++) sim.step(); const at = sim.ids('foe').map((id) => sim.position(id)); for (const p of at) assert.ok(Math.hypot(p[0], p[2]) < 1.62, `one waits at ${p.map((v) => v.toFixed(2))}`); for (const [i, a] of at.entries()) for (const b of at.slice(i + 1)) assert.ok(Math.hypot(a[0] - b[0], a[2] - b[2]) > 0.55);
});
test('spawn knows the figures of the scene', async () => { const sim = await make([], { figures: { ronin: { hair: 'none' } } }), id = sim.spawn({ kind: 'walker', figure: 'ronin', at: [2, 0, 2] }); assert.equal(sim.things.get(id).figure, 'ronin'); assert.throws(() => sim.spawn({ kind: 'walker', figure: 'ronni', at: [0, 0, 0] }), /Did you mean "ronin"/); });
