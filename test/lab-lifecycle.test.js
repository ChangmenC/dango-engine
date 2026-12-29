// Tests for test/lab/lifecycle-check.mjs (Round 11 G06: H41-H48, tool in test/lab/).
// Headless Rapier + watcher/serve lifecycle tests run everywhere (including test:light); browser GPU tests skip cleanly in test:light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { chromium as checkBrowser } from '../tools/browser.js';
import { runBrowserChecks, runHeadlessChecks } from './lab/lifecycle-check.mjs';

test('G06 headless lifecycle (H41, H45, H46 hook/joint same-frame despawn, H48 watch/serve cleanup)', { timeout: 60000 }, async (t) => {
  const r = await runHeadlessChecks();
  t.diagnostic(JSON.stringify(r));
  assert.equal(r.H41_headless.ok, true, `H41_headless failed: ${JSON.stringify(r.H41_headless)}`);
  assert.equal(r.H45_headless.ok, true, `H45_headless failed: ${JSON.stringify(r.H45_headless)}`);
  assert.equal(r.H46.ok, true, `H46 hook/joint same-frame despawn failed: ${JSON.stringify(r.H46)}`);
  assert.equal(r.H48.ok, true, `H48 watch/serve cleanup failed: ${JSON.stringify(r.H48)}`);
});

test('G06 browser GPU lifecycle (H41 reload, H42 paint/textures, H43 weather, H44 level switch, H45 spawn/despawn, H47 multi-instance glb)', { timeout: 180000 }, async (t) => {
  const exe = checkBrowser();
  if (!existsSync(exe)) throw new Error(`browser unavailable: ${exe}`);

  const r = await runBrowserChecks();
  t.diagnostic(JSON.stringify(r));
  assert.deepEqual(r.errors, [], `browser lifecycle errors: ${r.errors.join(' | ')}`);
  assert.equal(r.H41_browser.ok, true, `H41_browser failed: ${JSON.stringify(r.H41_browser)}`);
  assert.equal(r.H42.ok, true, `H42 failed: ${JSON.stringify(r.H42)}`);
  assert.equal(r.H43.ok, true, `H43 failed: ${JSON.stringify(r.H43)}`);
  assert.equal(r.H44.ok, true, `H44 failed: ${JSON.stringify(r.H44)}`);
  assert.equal(r.H45_browser.ok, true, `H45_browser failed: ${JSON.stringify(r.H45_browser)}`);
  assert.equal(r.H47.ok, true, `H47 failed: ${JSON.stringify(r.H47)}`);
});
