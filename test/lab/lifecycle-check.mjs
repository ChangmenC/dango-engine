#!/usr/bin/env node
// Reusable local resource lifecycle checker for dango-engine (G06: H41-H48, test-only under test/lab/).
// Covers headless Rapier lifecycle (H41, H45, H46, H48) and real Chromium WebGPU/WebGL lifecycle (H41-H45, H47).
// Zero new runtime dependencies.
// Usage:
//   node test/lab/lifecycle-check.mjs [--headless-only] [--out report.json]
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from '../../engine/schema.js';
import { createSim } from '../../engine/sim.js';
import { watcher } from '../../tools/watch.js';

const HOME = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
let rapierReady = false;
async function ensureRapier() {
  if (!rapierReady) {
    await RAPIER.init();
    rapierReady = true;
  }
}

function freePort() {
  return new Promise((ok, no) => {
    const s = createServer();
    s.once('error', no);
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => ok(p));
    });
  });
}

function startServe(scenePath, port, extraArgs = []) {
  return new Promise((ok, no) => {
    const child = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', scenePath, '--port', String(port), '--release', ...extraArgs], {
      cwd: HOME,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let err = '';
    const t = setTimeout(() => { child.kill(); no(new Error(`serve timeout: ${err}`)); }, 20000);
    child.stdout.on('data', (d) => {
      if (d.toString().includes(`127.0.0.1:${port}`)) {
        clearTimeout(t);
        ok(child);
      }
    });
    child.stderr.on('data', (d) => { err += d.toString(); });
    child.once('exit', (code) => { clearTimeout(t); no(new Error(`serve exited (${code}): ${err}`)); });
  });
}

/** Pure-Node headless lifecycle checks: H41 (Rapier), H45 (200x spawn/despawn), H46 (same-frame hook+joint target despawn), H48 (watch/serve close cycles). */
export async function runHeadlessChecks() {
  await ensureRapier();
  const out = {};

  {
    const raw = normalize({
      name: 'h41-headless',
      win: 'none',
      player: { at: [0, 0.2, 0] },
      things: [
        { id: 'floor', box: [20, 1, 20], at: [0, -0.5, 0] },
        { id: 'crate', box: [1, 1, 1], at: [3, 1, 0], mass: 10 },
      ],
    }).scene;
    let bodiesEnd = 0;
    let collidersEnd = 0;
    for (let i = 0; i < 25; i++) {
      const sim = createSim(RAPIER, raw, {});
      for (let f = 0; f < 5; f++) sim.step({ x: 1 });
      bodiesEnd = sim.world.bodies.len();
      collidersEnd = sim.world.colliders.len();
      sim.world.free();
    }
    out.H41_headless = { ok: bodiesEnd === 3 && collidersEnd === 3, cycles: 25, bodiesEnd, collidersEnd };
  }

  {
    const raw = normalize({
      name: 'h45-headless',
      win: 'none',
      player: { at: [0, 0.2, 0] },
      things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }],
    }).scene;
    const sim = createSim(RAPIER, raw, {});
    sim.step({});
    const base = { bodies: sim.world.bodies.len(), colliders: sim.world.colliders.len(), things: sim.things.size };
    let peakBodies = base.bodies;
    for (let i = 0; i < 200; i++) {
      const id = sim.spawn({ sphere: 0.35, at: [(i % 5) - 2, 2.5, -2], mass: 4 });
      sim.step({});
      peakBodies = Math.max(peakBodies, sim.world.bodies.len());
      sim.despawn(id);
      sim.step({});
    }
    const end = { bodies: sim.world.bodies.len(), colliders: sim.world.colliders.len(), things: sim.things.size };
    sim.world.free();
    out.H45_headless = {
      ok: end.bodies === base.bodies && end.colliders === base.colliders && end.things === base.things && peakBodies > base.bodies,
      base,
      peakBodies,
      end,
    };
  }

  {
    const raw = normalize({
      name: 'h46-hook-joint',
      win: 'none',
      player: { at: [0, 0.2, 0] },
      things: [
        { id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] },
        { id: 'anchor', box: [1, 1, 1], at: [3, 4, 0] },
        { id: 'pendulum', box: [0.8, 0.8, 0.8], at: [3, 2, 0], mass: 5 },
      ],
    }).scene;
    const sim = createSim(RAPIER, raw, {});
    sim.step({});
    const baseBodies = sim.world.bodies.len();
    sim.player.hook('anchor', { length: 4 });
    sim.join('pendulum', { how: 'rope', to: 'anchor', length: 2 });
    const joinedCount = sim.joints.list.length;
    const hookedBefore = Boolean(sim.player.hooked);
    sim.despawn('anchor');
    let crashed = null;
    try {
      for (let f = 0; f < 10; f++) sim.step({ x: 0.5 });
    } catch (e) {
      crashed = e.message;
    }
    const hookedAfter = Boolean(sim.player.hooked);
    const jointsAfter = sim.joints.list.length;
    const bodiesAfter = sim.world.bodies.len();
    sim.world.free();
    out.H46 = {
      ok: !crashed && hookedBefore && !hookedAfter && joinedCount === 1 && jointsAfter === 0 && bodiesAfter === baseBodies - 1,
      hookedBefore,
      hookedAfter,
      joinedCount,
      jointsAfter,
      baseBodies,
      bodiesAfter,
      crashed,
    };
  }

  {
    const dir = join(tmpdir(), `dango-g06-h48-${process.pid}`);
    mkdirSync(dir, { recursive: true });
    const scenePath = join(dir, 'scene.json');
    writeFileSync(scenePath, JSON.stringify({
      name: 'h48-watch',
      win: 'none',
      player: { at: [0, 0.2, 0] },
      things: [{ id: 'floor', box: [10, 1, 10], at: [0, -0.5, 0] }],
    }));
    let watcherErrors = 0;
    let portsBound = 0;
    try {
      for (let i = 0; i < 10; i++) {
        const w = watcher(scenePath, () => {});
        w.stop();
      }
      for (let i = 0; i < 3; i++) {
        const port = await freePort();
        const child = await startServe(scenePath, port, ['--watch']);
        const res = await fetch(`http://127.0.0.1:${port}/`);
        if (res.status !== 200) watcherErrors++;
        child.kill();
        await new Promise((r) => child.once('exit', r));
        const s = createServer();
        await new Promise((ok, no) => { s.once('error', no); s.listen(port, '127.0.0.1', () => s.close(ok)); });
        portsBound++;
      }
    } catch {
      watcherErrors++;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    out.H48 = { ok: watcherErrors === 0 && portsBound === 3, watcherCycles: 10, serveCycles: portsBound, watcherErrors };
  }

  return out;
}

/** Browser GPU lifecycle checks: H41 (reload), H42 (paint/texture swap), H43 (weather switch/restore), H44 (level switch/return), H45 (browser spawn/despawn), H47 (multi-instance .glb unload). */
export async function runBrowserChecks() {
  const { chromium } = await import('playwright-core');
  const { chromium: exe, FLAGS } = await import('../../tools/browser.js');
  const dir = join(tmpdir(), `dango-g06-web-${process.pid}`);
  mkdirSync(dir, { recursive: true });

  const islandGlb = join(HOME, 'showcase', 'shared', 'island.glb');
  const hasGlb = existsSync(islandGlb);
  if (hasGlb) copyFileSync(islandGlb, join(dir, 'prop.glb'));

  const level1 = {
    name: 'g06-l1',
    next: 'level2.json',
    logic: 'logic.js',
    win: 'none',
    sky: 'day',
    timer: false,
    moods: {
      rain: { sky: 'night', weather: { rain: 1.0, lightning: 0 } },
      snow: { sky: 'snow', weather: { snow: 1.0 } },
      petals: { sky: 'sunset', weather: 'petals' },
      clear: { sky: 'day' },
    },
    player: { at: [0, 0.2, 0] },
    keys: { burst: 'KeyB', dye: 'KeyC', wRain: 'Digit1', wSnow: 'Digit2', wClear: 'Digit3', dropModel: 'KeyX', warp: 'KeyG' },
    things: [
      { id: 'floor', box: [28, 1, 28], at: [0, -0.5, 0], skin: 'stone' },
      { id: 'target', box: [1.4, 1.4, 1.4], at: [3, 0.7, -3], color: '#3b73c8' },
      ...(hasGlb ? [
        { id: 'inst0', model: 'prop.glb', box: [1.8, 1.4, 1.8], at: [-5, 0.7, -5], scale: 0.25 },
        { id: 'inst1', model: 'prop.glb', box: [1.8, 1.4, 1.8], at: [-2, 0.7, -5], scale: 0.25 },
        { id: 'inst2', model: 'prop.glb', box: [1.8, 1.4, 1.8], at: [1, 0.7, -5], scale: 0.25 },
        { id: 'inst3', model: 'prop.glb', box: [1.8, 1.4, 1.8], at: [4, 0.7, -5], scale: 0.25 },
      ] : []),
    ],
  };
  const level1Logic = `
let active = [];
let dyeIdx = 0;
const dyes = ['#3b73c8', 'gold', 'copper', 'porcelain', '#d94b68'];
const models = ['inst0', 'inst1', 'inst2', 'inst3'];
export function tick(sim) {
  if (sim.tapped('burst')) {
    for (const id of active) sim.despawn(id);
    active = [];
    for (let i = 0; i < 6; i++) {
      active.push(sim.spawn({ sphere: 0.3, at: [-3 + i, 2.2, -1], mass: 3, color: '#e6a030' }));
    }
  }
  if (sim.tapped('dye')) {
    dyeIdx = (dyeIdx + 1) % dyes.length;
    sim.paint('target', dyes[dyeIdx]);
  }
  if (sim.tapped('wRain')) sim.mood('rain', 0.1);
  if (sim.tapped('wSnow')) sim.mood('snow', 0.1);
  if (sim.tapped('wClear')) sim.mood('clear', 0.1);
  if (sim.tapped('dropModel')) {
    const next = models.shift();
    if (next) sim.despawn(next);
  }
  if (sim.tapped('warp')) {
    for (const id of active) sim.despawn(id);
    active = [];
    sim.win();
  }
}
`;
  const level2 = {
    name: 'g06-l2',
    next: 'level1.json',
    logic: 'level2.js',
    win: 'none',
    sky: 'sunset',
    timer: false,
    player: { at: [0, 0.2, 0] },
    keys: { warp: 'KeyG' },
    things: [{ id: 'pad', box: [16, 1, 16], at: [0, -0.5, 0], skin: 'plaster' }],
  };
  writeFileSync(join(dir, 'level1.json'), JSON.stringify(level1, null, 2));
  writeFileSync(join(dir, 'logic.js'), level1Logic);
  writeFileSync(join(dir, 'level2.json'), JSON.stringify(level2, null, 2));
  writeFileSync(join(dir, 'level2.js'), `export function tick(sim){ if (sim.tapped('warp')) sim.win(); }`);

  const port = await freePort();
  const server = await startServe(join(dir, 'level1.json'), port);
  let browser = null;
  const errors = [];

  try {
    browser = await chromium.launch({ executablePath: exe(), args: FLAGS });
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Performance.enable');
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text().slice(0, 200));
    });

    const waitReady = () => page.waitForFunction(() => Boolean(window.__dango) && !window.__dango.error, null, { timeout: 45000 });
    const snap = async () => {
      await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
      const { metrics } = await cdp.send('Performance.getMetrics');
      const heapMB = +(((metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / 1048576).toFixed(2));
      const d = await page.evaluate(() => {
        const g = window.__dango;
        const mem = g.look?.renderer?.info?.memory ?? {};
        return {
          backend: g.info().backend,
          calls: g.info().calls,
          bodies: g.sim.world.bodies.len(),
          colliders: g.sim.world.colliders.len(),
          things: g.sim.things.size,
          geometries: mem.geometries ?? null,
          textures: mem.textures ?? null,
        };
      });
      return { heapMB, ...d };
    };

    const url = `http://127.0.0.1:${port}/`;
    await page.goto(url);
    await waitReady();
    await page.waitForTimeout(400);
    const s0 = await snap();

    const reloadSnaps = [s0];
    for (let i = 0; i < 4; i++) {
      await page.reload();
      await waitReady();
      await page.waitForTimeout(300);
      reloadSnaps.push(await snap());
    }
    const sLastReload = reloadSnaps.at(-1);
    const H41_browser = {
      ok: sLastReload.bodies === s0.bodies && sLastReload.colliders === s0.colliders && sLastReload.geometries === s0.geometries && sLastReload.textures === s0.textures,
      backend: s0.backend,
      first: s0,
      last: sLastReload,
    };

    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('KeyC');
      await page.waitForTimeout(60);
    }
    const b42 = await snap();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('KeyC');
      await page.waitForTimeout(50);
    }
    const a42 = await snap();
    const H42 = {
      ok: a42.textures === b42.textures && a42.geometries === b42.geometries,
      coldStartTextures: s0.textures,
      afterWarmup: b42,
      after15Swaps: a42,
    };

    const b43 = await snap();
    for (let i = 0; i < 3; i++) {
      await page.keyboard.press('Digit1');
      await page.waitForTimeout(220);
      await page.keyboard.press('Digit2');
      await page.waitForTimeout(220);
      await page.keyboard.press('Digit3');
      await page.waitForTimeout(260);
    }
    const a43 = await snap();
    const H43 = {
      ok: a43.bodies === b43.bodies && a43.geometries <= b43.geometries + 6 && a43.textures <= b43.textures + 4,
      before: b43,
      after: a43,
    };

    const b45 = await snap();
    for (let i = 0; i < 15; i++) {
      await page.keyboard.press('KeyB');
      await page.waitForTimeout(60);
    }
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(300);
    const a45 = await snap();
    const H45_browser = {
      ok: a45.bodies === b45.bodies && a45.colliders === b45.colliders && a45.things === b45.things,
      before: b45,
      after: a45,
    };

    const h47Steps = [];
    if (hasGlb) {
      h47Steps.push({ left: 4, ...(await snap()) });
      for (let left = 3; left >= 0; left--) {
        await page.keyboard.press('KeyX');
        await page.waitForTimeout(160);
        h47Steps.push({ left, ...(await snap()) });
      }
    }
    const H47 = hasGlb ? {
      ok: h47Steps[0].things - h47Steps[4].things === 4 && h47Steps[1].calls > 0 && h47Steps[3].calls > 0 && errors.length === 0,
      hasGlb,
      steps: h47Steps.map((x) => ({ left: x.left, things: x.things, bodies: x.bodies, calls: x.calls, geometries: x.geometries, textures: x.textures })),
    } : { ok: false, hasGlb: false };

    await page.keyboard.press('KeyR');
    await page.waitForTimeout(300);
    const b44 = await snap();
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(150);
      await page.keyboard.press('Space');
      await page.waitForURL(/level2\.json/, { timeout: 25000 });
      await waitReady();
      await page.waitForTimeout(200);
      await page.keyboard.press('KeyG');
      await page.waitForTimeout(150);
      await page.keyboard.press('Space');
      await page.waitForURL(/level1\.json/, { timeout: 25000 });
      await waitReady();
      await page.waitForTimeout(250);
    }
    const a44 = await snap();
    const H44 = {
      ok: a44.bodies === s0.bodies && a44.colliders === s0.colliders && a44.geometries === s0.geometries && a44.textures === s0.textures,
      cleanBaseline: s0,
      beforeSwitch: b44,
      afterReturn: a44,
    };

    await page.close();
    return { errors, H41_browser, H42, H43, H44, H45_browser, H47 };
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    if (server.exitCode === null) server.kill();
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('Usage: node test/lab/lifecycle-check.mjs [--headless-only] [--out report.json]');
    process.exit(0);
  }
  const headlessOnly = process.argv.includes('--headless-only');
  const headless = await runHeadlessChecks();
  const browser = headlessOnly ? null : await runBrowserChecks();
  const report = { timestamp: new Date().toISOString(), node: process.version, headless, browser };
  const outIdx = process.argv.indexOf('--out');
  if (outIdx >= 0 && process.argv[outIdx + 1]) writeFileSync(resolve(process.argv[outIdx + 1]), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}
