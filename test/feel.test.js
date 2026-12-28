// How a hit feels: shaking, hit stop, slow motion, rumble. The steps of the simulation never change.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js'; import { start } from '../engine/load.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const game = (logic) => { const dir = mkdtempSync(join(tmpdir(), 'dango-feel-')); writeFileSync(join(dir, 'scene.json'), JSON.stringify({ win: 'none', seed: 'daily', logic: 'logic.js', things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, { id: 'ball', sphere: 0.5, at: [2, 3, 0], mass: 1 }] })); writeFileSync(join(dir, 'logic.js'), logic); return dir; };
const wipe = (...l) => l.forEach((d) => rmSync(d, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));

test('hits change nothing in the simulation, wrong numbers are named', async () => {
  const a = game('export function tick(sim) {}'), b = game(`export function tick(sim) { if (sim.state.frame === 20) { sim.freeze(); sim.shake(0.6); sim.shake(0.6, [20, 0, 0]); sim.slow(0.2, 1); sim.rumble(); } }`); try {
    const [x, y] = [await start(join(a, 'scene.json')), await start(join(b, 'scene.json'))]; for (let i = 0; i < 90; i++) { x.step({ x: 1 }); y.step({ x: 1 }); } assert.equal(x.hash(), y.hash()); const f = y.events.filter((e) => e.type === 'feel'); assert.equal(f.length, 5); assert.ok(f[2].shake < 0.2 && f[1].shake === 0.6);
    assert.throws(() => y.slow(0), /slow: rate.*freeze/); assert.throws(() => y.shake(NaN), /shake: strength/); assert.throws(() => y.freeze(9), /0 to 2, got 9/);
  } finally { wipe(a, b); }
});

test('the live game stands still, runs slowly, comes back, shakes and rumbles', { timeout: 90000 }, async () => {
  const dir = game('export function tick(sim) {}'), s = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', join(dir, 'scene.json'), '--port', '24476']), b = await chromium.launch({ executablePath: findChromium(), args: FLAGS }); try { await new Promise((r) => s.stdout.once('data', r)); const p = await b.newPage({ viewport: { width: 320, height: 180 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message));
    await p.addInitScript(() => { window.__felt = []; const g = { connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: [], vibrationActuator: { playEffect: (type, o) => { window.__felt.push([type, o.duration]); return Promise.resolve(); } } }; navigator.getGamepads = () => [g]; });
    await p.goto('http://127.0.0.1:24476/engine/view.html?scene=scene.json'); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 });
    assert.equal(await p.evaluate(() => window.__dango.sim.scene.seed), +new Date().toISOString().slice(0, 10).replaceAll('-', '')); assert.equal((await start(join(dir, 'scene.json'))).scene.seed, 0);
    const r = await p.evaluate(async () => { const G = window.__dango, wait = (ms) => new Promise((r) => setTimeout(r, ms)); dispatchEvent(new Event('gamepadconnected')); await wait(700);
      /** Steps per second of real time. */ const speed = async (ms) => { const f = G.sim.state.frame, t = performance.now(); await wait(ms); return (G.sim.state.frame - f) / (performance.now() - t) * 1000; }, out = {};
      out.normal = await speed(500); G.sim.freeze(0.6); await wait(150); out.frozen = await speed(300); G.sim.shake(1); G.sim.freeze(0.4); await wait(500);
      G.sim.slow(0.2, 1.2); await wait(100); out.slow = await speed(600); await wait(700); out.back = await speed(500); G.sim.rumble(0.8, 0.3); await wait(200); out.felt = window.__felt; return out; });
    assert.deepEqual(bad, []); assert.ok(r.normal > 40 && r.normal < 70, `normal ${r.normal}`); assert.ok(r.frozen < 5, `frozen ${r.frozen}`); assert.ok(r.slow > 6 && r.slow < 20, `slow ${r.slow}`); assert.ok(r.back > 40, `back ${r.back}`); assert.deepEqual(r.felt, [['dual-rumble', 300]]);
    const c = await p.evaluate(async () => { const G = window.__dango, far = () => { const m = G.camera.quaternion.toArray(); return m; }, a = far(); G.sim.shake(1); let most = 0; const t = performance.now(); while (performance.now() - t < 300) { await new Promise(requestAnimationFrame); most = Math.max(most, ...far().map((v, i) => Math.abs(v - a[i]))); } await new Promise((r) => setTimeout(r, 1500)); return [most, Math.max(...far().map((v, i) => Math.abs(v - a[i])))]; });
    assert.ok(c[0] > 0.003, `shook by ${c[0]}`); assert.ok(c[1] < 0.0005, `rest ${c[1]}`);
  } finally { s.kill(); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 3000))]); wipe(dir); }
});
