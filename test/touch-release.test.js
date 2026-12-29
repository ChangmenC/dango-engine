// Fingers on a phone: turning the screen, another app or a hidden tab while the stick or a button is held must not leave the player walking or a button pressed. Simulated touch on a desktop Chromium (CDP touch events); a real phone is not tested here.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as find, FLAGS } from '../tools/browser.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url)));

test('a turned screen, a lost focus or a hidden page lets go of the stick and the buttons; a new touch works again', { timeout: 180000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'dango-touch-')), port = 27900 + Math.floor(Math.random() * 500); writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', player: { at: [0, 0, 0], speed: 6 }, things: [{ id: 'floor', box: [400, 1, 400], at: [0, -0.5, 0] }] }));
  const server = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', join(d, 'scene.json'), '--port', String(port)]), bad = []; let b;
  try { b = await chromium.launch({ executablePath: find(), args: FLAGS }); await new Promise((r) => { server.stdout.once('data', r); server.once('exit', r); }); assert.equal(server.exitCode, null, 'the server runs');
    const c = await b.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }), p = await c.newPage(); p.on('pageerror', (e) => bad.push(e.message)); await p.goto(`http://127.0.0.1:${port}/engine/view.html?scene=scene.json`);
    await p.waitForFunction(() => document.querySelector('#pad .ring') && window.__dango?.sim, null, { timeout: 90000 }); await p.waitForTimeout(500); const cdp = await c.newCDPSession(p);
    const touch = (type, at, id = 1) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ x: at[0], y: at[1], id }] : [] }), middle = (q) => p.locator(q).evaluate((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const feet = () => p.evaluate(() => [...window.__dango.sim.player.feet]), knob = () => p.locator('#pad .knob').evaluate((e) => e.style.transform), far = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
    const walking = async (what) => { const a = await feet(); await p.waitForTimeout(400); assert.ok(far(a, await feet()) > 0.8, `${what}: the player walks`); };
    const standing = async (what) => { await p.waitForTimeout(350); const a = await feet(); await p.waitForTimeout(600); const m = far(a, await feet()); assert.ok(m < 0.03, `${what}: the player still walks ${m.toFixed(2)} m in 0.6 s`); assert.equal(await knob(), '', `${what}: the stick is back in the middle`); };
    const push = async (id = 1) => { const [x, y] = await middle('#pad .ring'); await touch('touchStart', [x, y], id); await touch('touchMove', [x + 14, y - 44], id); return [x, y]; };
    // the screen turns while the thumb is on the stick; the thumb then moves to where the stick is now
    await push(); await walking('thumb on the stick'); await p.setViewportSize({ width: 640, height: 360 }); await p.waitForTimeout(400); const turned = await middle('#pad .ring'); await touch('touchMove', turned); await standing('screen turned');
    await touch('touchMove', [turned[0], turned[1] - 44]); await standing('the same thumb pushes again before it was lifted'); await touch('touchEnd');
    await push(); await walking('a new touch after turning'); await touch('touchEnd'); await standing('lifted');
    // another app takes the focus, or the tab is hidden, while walking
    await push(); await walking('before the focus goes'); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await standing('focus lost'); await touch('touchMove', [turned[0] + 10, turned[1] - 50]); await standing('moves of that finger afterwards'); await touch('touchEnd');
    await push(); await walking('before the page is hidden'); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await standing('page hidden');
    await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await touch('touchEnd'); await push(); await walking('back on the page, a new touch'); await touch('touchEnd');
    // a held button is let go too, and the keyboard (another way in) stops as well
    const [jx, jy] = await middle('#pad .jump'); await touch('touchStart', [jx, jy], 2); await p.waitForFunction(() => document.querySelector('#pad .jump').classList.contains('on')); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); assert.equal(await p.locator('#pad .jump').evaluate((e) => e.classList.contains('on')), false, 'the jump button is up'); await touch('touchEnd', null, 2);
    await p.keyboard.down('KeyD'); await walking('a key held'); await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await standing('focus lost with a key held'); await p.keyboard.up('KeyD');
    await p.keyboard.down('KeyD'); await walking('a key held again'); await p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await standing('page hidden with a key held, without losing the focus first'); await p.evaluate(() => { delete document.hidden; }); await p.keyboard.up('KeyD');
    assert.deepEqual(bad, []);
  } finally { await b?.close(); if (server.exitCode === null) { const gone = new Promise((r) => server.once('exit', r)); server.kill(); await gone; } rmSync(d, { recursive: true, force: true, maxRetries: 5 }); }
});
