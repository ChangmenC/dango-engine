// Round 11 H55 residual regression test:
// Ensures desktop keyboard & pointer input in engine/view.js clears held keys on visibilitychange
// (document.hidden) even when window blur never fires, preventing stuck movement/drift on tab switch.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromium as findBrowser, FLAGS } from '../tools/browser.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');

function freePort() {
  return new Promise((ok, no) => {
    const s = createServer();
    s.once('error', no);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
  });
}

function startServe(scenePath, port) {
  return new Promise((ok, no) => {
    const p = spawn(process.execPath, [DANGO, 'serve', scenePath, '--port', String(port), '--release'], {
      cwd: HOME,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let err = '';
    const t = setTimeout(() => { p.kill(); no(new Error(`serve timeout: ${err}`)); }, 20000);
    p.stdout.on('data', (d) => {
      if (d.toString().includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(p); }
    });
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.once('exit', (code) => { clearTimeout(t); no(new Error(`serve exited (${code}): ${err}`)); });
  });
}

test('H55 keyboard visibilitychange-only (without blur) clears held keys and stops player drift, then resumes cleanly on return', { timeout: 60000 }, async () => {
  const exe = findBrowser();
  if (!existsSync(exe)) throw new Error(`browser unavailable: ${exe}`);

  const dir = mkdtempSync(join(tmpdir(), 'dango-h55-key-'));
  const sceneFile = join(dir, 'scene.json');
  writeFileSync(sceneFile, JSON.stringify({
    name: 'h55-visibility-key',
    win: 'none',
    look: 'light',
    timer: false,
    player: { at: [0, 0.2, 0], speed: 6, figure: 'person' },
    things: [{ id: 'floor', box: [120, 1, 120], at: [0, -0.5, 0] }],
  }));

  const port = await freePort();
  const srv = await startServe(sceneFile, port);
  let browser = null;
  try {
    browser = await chromium.launch({
      executablePath: exe,
      args: [...FLAGS, '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
    });
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    await page.goto(`http://127.0.0.1:${port}/`);
    await page.waitForFunction(() => Boolean(window.__dango) && !window.__dango.error, null, { timeout: 45000 });

    // 1. Hold KeyD until player is clearly moving right
    await page.keyboard.down('KeyD');
    await page.waitForFunction(() => window.__dango.sim.player.velocity[0] > 2, null, { timeout: 5000 });

    // 2. Trigger ONLY visibilitychange with document.hidden=true (NO blur, NO keyup!)
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await pause(350);
    const afterVis = await page.evaluate(() => ({
      vx: window.__dango.sim.player.velocity[0],
      x1: window.__dango.sim.player.feet[0],
    }));
    await pause(250);
    const x2 = await page.evaluate(() => window.__dango.sim.player.feet[0]);
    assert.ok(Math.abs(afterVis.vx) < 0.2, `velocity must stop on visibilitychange hidden without blur, got vx=${afterVis.vx}`);
    assert.ok(Math.abs(x2 - afterVis.x1) < 0.1, `player must stop drifting after visibilitychange hidden, drifted ${(x2 - afterVis.x1).toFixed(2)}m`);
    await page.keyboard.up('KeyD');

    // 3. Return to visible and verify fresh keyboard input still works normally
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.keyboard.down('KeyA');
    await page.waitForFunction(() => window.__dango.sim.player.velocity[0] < -2, null, { timeout: 5000 });
    // 4. Blur also stops movement cleanly
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    await pause(350);
    const vxAfterBlur = await page.evaluate(() => window.__dango.sim.player.velocity[0]);
    assert.ok(Math.abs(vxAfterBlur) < 0.2, `velocity must stop on blur, got vx=${vxAfterBlur}`);
    await page.keyboard.up('KeyA');
    await page.close();
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    if (srv.exitCode === null) srv.kill();
    rmSync(dir, { recursive: true, force: true });
  }
});
