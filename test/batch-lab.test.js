// Regression tests for the local interactive batching showcase (showcase/ours/batch-lab).
// Pure-Node route/asset sanity runs everywhere (including npm run test:light); GPU browser verification is skipped cleanly in test:light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromium as exe, FLAGS } from '../tools/browser.js';
import { start } from '../showcase/serve.js';
import { decode } from '../tools/png.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const LAB_DIR = join(HOME, 'showcase', 'ours', 'batch-lab');

/** Same pixel-diff metric as test/parts.test.js: % pixels differing by > 12 of 765, plus max channel-sum delta. */
function apart(a, b) {
  assert.equal(a.w, b.w);
  assert.equal(a.h, b.h);
  let diff = 0;
  let most = 0;
  for (let i = 0; i < a.d.length; i += 4) {
    const d = Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]);
    if (d > 12) diff++;
    if (d > most) most = d;
  }
  return { share: (diff / (a.d.length / 4)) * 100, most };
}

test('batch-lab local files and showcase/serve.js route work without external assets', async () => {
  for (const name of ['index.html', 'scene.js', 'app.js']) {
    assert.ok(existsSync(join(LAB_DIR, name)), `missing ${name}`);
  }
  const html = readFileSync(join(LAB_DIR, 'index.html'), 'utf8');
  assert.ok(!/https?:\/\//i.test(html.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, '')), 'demo HTML must not reference external network URLs');
  assert.match(html, /InstancedMesh.*BatchedMesh/, 'must note Three.js native batching options');

  const server = await start(0);
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const rHtml = await fetch(`${base}/game/ours/batch-lab/index.html`);
    assert.equal(rHtml.status, 200);
    assert.match(rHtml.headers.get('content-type') ?? '', /text\/html/);
    const rApp = await fetch(`${base}/game/ours/batch-lab/app.js`);
    assert.equal(rApp.status, 200);
    assert.match(rApp.headers.get('content-type') ?? '', /text\/javascript/);
    const rScene = await fetch(`${base}/game/ours/batch-lab/scene.js`);
    assert.equal(rScene.status, 200);
  } finally {
    server.close();
  }
});

async function checkViewportLayout(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(180);
  return page.evaluate(() => {
    const top = document.getElementById('topbar').getBoundingClientRect();
    const panelEl = document.getElementById('panel');
    const panel = panelEl.getBoundingClientRect();
    const overlap = !(top.right <= panel.left + 1 || top.left >= panel.right - 1 || top.bottom <= panel.top + 1 || top.top >= panel.bottom - 1);
    const outOfView = (r) => r.left < -1 || r.top < -1 || r.right > window.innerWidth + 1 || r.bottom > window.innerHeight + 1;
    const buttons = ['#btn-plain', '#btn-batched', '#btn-recolor', '#btn-move', '#btn-undo', '#btn-reset', '#btn-k26-range', '#btn-k26-vertex', '#btn-k26-refresh', '#btn-k26-restore'];
    const readable = buttons.every((sel) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const st = getComputedStyle(el);
      return parseFloat(st.fontSize) >= 11 && el.getBoundingClientRect().height >= 26;
    });
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      overlap,
      topOut: outOfView(top),
      panelOut: outOfView(panel),
      readable,
    };
  });
}

test('batch-lab browser interaction, pixel parity, K26 shared-geometry flow, responsive layouts, and 20x toggle stability', { timeout: 120000 }, async (t) => {
  const server = await start(0);
  let browser = null;
  try {
    browser = await chromium.launch({ executablePath: exe(), args: FLAGS });
    const baseUrl = `http://127.0.0.1:${server.address().port}/game/ours/batch-lab/index.html`;

    // 1. Real WebGPU (or environment default) full interaction + pixel diff + K26 + 20x toggle + responsive check
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text());
    });

    await page.goto(`${baseUrl}?aa=0`);
    await page.waitForFunction(() => window.BATCH_LAB?.ready === true, null, { timeout: 40000 });
    const init = await page.evaluate(() => window.BATCH_LAB.getState());
    t.diagnostic(`Primary backend: ${await page.evaluate(() => window.BATCH_LAB.backendName)}, drawCalls ${init.plainCalls} -> ${init.batchedCalls}, batched=${init.batched}, groups=${init.groups}`);

    assert.ok(init.plainCalls > 150, `expected unbatched drawCalls > 150, got ${init.plainCalls}`);
    assert.ok(init.batchedCalls < init.plainCalls * 0.25, `expected strong drawCall reduction: ${init.plainCalls} -> ${init.batchedCalls}`);
    assert.ok(init.batched >= 200, `expected >= 200 batched meshes, got ${init.batched}`);
    assert.equal(init.k26Batched, 8);

    // Freeze frame and verify real screenshot pixel parity (< 0.05%) between plain and batched
    await page.click('#btn-freeze');
    await page.evaluate(() => {
      document.getElementById('topbar').style.visibility = 'hidden';
      document.getElementById('panel').style.visibility = 'hidden';
    });
    await page.click('#btn-plain', { force: true });
    await page.evaluate(async () => { window.BATCH_LAB.renderOnce(); await new Promise(requestAnimationFrame); });
    const shotPlain = decode(await page.screenshot());

    await page.click('#btn-batched', { force: true });
    await page.evaluate(async () => { window.BATCH_LAB.renderOnce(); await new Promise(requestAnimationFrame); });
    const shotBatched = decode(await page.screenshot());
    await page.evaluate(() => {
      document.getElementById('topbar').style.visibility = '';
      document.getElementById('panel').style.visibility = '';
    });

    const diff = apart(shotPlain, shotBatched);
    t.diagnostic(`Same-frame screenshot diff: ${diff.share.toFixed(4)}% (max ${diff.most}/765)`);
    assert.ok(diff.share < 0.05, `screenshot diff ${diff.share.toFixed(4)}% exceeds 0.05%`);

    // Verify in-page pixel-diff button works and stays below 0.05%
    await page.click('#btn-diff');
    await page.waitForFunction(() => /0\.\d+%/.test(document.getElementById('diff-out').textContent), null, { timeout: 15000 });
    const diffText = await page.textContent('#diff-out');
    t.diagnostic(`In-page RenderTarget diff: ${diffText}`);
    assert.match(diffText, /0\.0\d\d%/, `unexpected in-page diff readout: ${diffText}`);

    // Real pointer pick -> recolor single vessel (verify peer untouched!) -> move -> undo -> reset
    const pt = await page.evaluate(() => window.BATCH_LAB.projectMeshScreen('vessel-28'));
    assert.ok(pt, 'vessel-28 screen projection failed');
    await page.mouse.click(pt.x, pt.y);
    const afterPick = await page.evaluate(() => ({
      sel: window.BATCH_LAB.getState().selectedId,
      peerBefore: window.BATCH_LAB.inspectMesh('vessel-29'),
    }));
    assert.equal(afterPick.sel, 'vessel-28', 'raycast click must select exact mesh ID');

    await page.click('#btn-recolor');
    const afterRecolor = await page.evaluate(() => ({
      self: window.BATCH_LAB.inspectMesh('vessel-28'),
      peer: window.BATCH_LAB.inspectMesh('vessel-29'),
    }));
    assert.notEqual(afterRecolor.self.matUuid, afterRecolor.self.initMatUuid, 'recolored mesh must get its own material');
    assert.equal(afterRecolor.peer.matUuid, afterPick.peerBefore.matUuid, 'peer material reference must remain untouched');
    assert.equal(afterRecolor.peer.colorHex, afterPick.peerBefore.colorHex, 'peer shared material color must not be mutated');

    const posBeforeMove = afterRecolor.self.pos[1];
    await page.click('#btn-move');
    const afterMove = await page.evaluate(() => window.BATCH_LAB.inspectMesh('vessel-28'));
    assert.ok(afterMove.pos[1] > posBeforeMove + 0.5, 'selected mesh must move upward');

    await page.click('#btn-undo');
    const afterUndo1 = await page.evaluate(() => window.BATCH_LAB.inspectMesh('vessel-28'));
    assert.ok(Math.abs(afterUndo1.pos[1] - posBeforeMove) < 1e-4, 'undo must restore position');

    await page.click('#btn-undo');
    const afterUndo2 = await page.evaluate(() => window.BATCH_LAB.inspectMesh('vessel-28'));
    assert.equal(afterUndo2.matUuid, afterUndo2.initMatUuid, 'second undo must restore original material');

    // K26 shared-geometry flow via real controls: drawRange -> refresh -> vertex update -> restore
    await page.click('#btn-k26-range');
    const k26AfterRange = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(k26AfterRange.k26Batched, 0, 'drawRange change on shared geometry must evict all 8 K26 plinths on next frame');
    assert.ok(k26AfterRange.calls > init.batchedCalls, 'eviction must honestly increase drawCalls');

    await page.click('#btn-k26-refresh');
    const k26AfterRefresh = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(k26AfterRefresh.k26Batched, 0, 'partial drawRange on node material must stay unbatched across refresh()');

    await page.click('#btn-k26-restore');
    const k26Restored = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(k26Restored.k26Batched, 8, 'restoring full geometry + refresh must re-batch all 8 K26 plinths');

    await page.click('#btn-k26-vertex');
    const k26AfterVert = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(k26AfterVert.k26Batched, 0, 'shared-geometry vertex edit must evict all 8 K26 plinths on next frame');

    await page.click('#btn-k26-refresh');
    const k26AfterVertRefresh = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(k26AfterVertRefresh.k26Batched, 8, 'refresh() after full-range vertex update must re-batch all 8 K26 plinths');

    await page.click('#btn-reset');
    // resetScene() is async and the click does not wait for it: on a busy computer the state was read before it was done (full run R13: 0 !== 8). Wait for it, then the same checks.
    await page.waitForFunction(() => { const s = window.BATCH_LAB.getState(); return s.selectedId === null && s.k26Batched === 8 && s.clonedMatCount === 0; }, null, { timeout: 10000 }).catch(() => {});
    const afterReset = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(afterReset.selectedId, null);
    assert.equal(afterReset.k26Batched, 8);
    assert.equal(afterReset.clonedMatCount, 0);

    // 20x continuous mode toggle stress test: check listener count, render loops, memory stability, and picking afterward
    const beforeToggle = await page.evaluate(() => window.BATCH_LAB.getState());
    for (let i = 0; i < 20; i++) {
      await page.click(i % 2 === 0 ? '#btn-plain' : '#btn-batched');
    }
    const afterToggle = await page.evaluate(() => window.BATCH_LAB.getState());
    assert.equal(afterToggle.mode, 'batched');
    assert.equal(afterToggle.listenerCount, beforeToggle.listenerCount, 'DOM listener count must not grow on toggles');
    assert.equal(afterToggle.activeLoops, 1, 'must maintain exactly 1 rAF loop');
    assert.equal(afterToggle.batched, beforeToggle.batched, 'batched mesh count must stay stable');
    if (beforeToggle.geometries !== null && afterToggle.geometries !== null) {
      assert.ok(afterToggle.geometries <= beforeToggle.geometries + 2, `geometry count leaked: ${beforeToggle.geometries} -> ${afterToggle.geometries}`);
    }

    // Re-verify raycast pick works after 20 toggles
    const pt2 = await page.evaluate(() => window.BATCH_LAB.projectMeshScreen('k26-0'));
    await page.mouse.click(pt2.x, pt2.y);
    assert.equal(await page.evaluate(() => window.BATCH_LAB.getState().selectedId), 'k26-0', 'picking must work after 20 toggles');
    await page.click('#btn-reset');

    // Responsive layout checks: 1280x720, 360x640, 640x360
    for (const [w, h] of [[1280, 720], [360, 640], [640, 360]]) {
      const lay = await checkViewportLayout(page, w, h);
      assert.equal(lay.overlap, false, `${w}x${h} topbar and panel overlapped`);
      assert.equal(lay.topOut, false, `${w}x${h} topbar clipped outside viewport`);
      assert.equal(lay.panelOut, false, `${w}x${h} panel clipped outside viewport`);
      assert.equal(lay.readable, true, `${w}x${h} controls must remain readable and reachable`);
    }

    assert.deepEqual(errors, [], `unexpected console/page errors: ${errors.join(' | ')}`);
    await page.close();

    // 2. Real WebGL2 fallback check (forceWebGL via ?backend=webgl + navigator.gpu disabled)
    const glPage = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const glErrors = [];
    glPage.on('pageerror', (e) => glErrors.push(e.message));
    glPage.on('console', (m) => {
      if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) glErrors.push(m.text());
    });
    await glPage.addInitScript(() => {
      Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true });
    });
    await glPage.goto(`${baseUrl}?aa=0`);
    await glPage.waitForFunction(() => window.BATCH_LAB?.ready === true, null, { timeout: 40000 });
    const glInfo = await glPage.evaluate(() => ({
      backend: window.BATCH_LAB.backendName,
      isWebGPU: window.BATCH_LAB.isWebGPU,
      state: window.BATCH_LAB.getState(),
    }));
    t.diagnostic(`Fallback backend: ${glInfo.backend}, drawCalls ${glInfo.state.plainCalls} -> ${glInfo.state.batchedCalls}`);
    assert.equal(glInfo.isWebGPU, false, 'fallback page must run on WebGL2 backend');
    assert.ok(glInfo.state.batchedCalls < glInfo.state.plainCalls * 0.25, 'WebGL2 fallback must also reduce drawCalls');
    await glPage.click('#btn-freeze');
    await glPage.evaluate(() => {
      document.getElementById('topbar').style.visibility = 'hidden';
      document.getElementById('panel').style.visibility = 'hidden';
    });
    await glPage.click('#btn-plain', { force: true });
    await glPage.evaluate(async () => { window.BATCH_LAB.renderOnce(); await new Promise(requestAnimationFrame); });
    const glPlainShot = decode(await glPage.screenshot());
    await glPage.click('#btn-batched', { force: true });
    await glPage.evaluate(async () => { window.BATCH_LAB.renderOnce(); await new Promise(requestAnimationFrame); });
    const glBatchShot = decode(await glPage.screenshot());
    const glDiff = apart(glPlainShot, glBatchShot);
    t.diagnostic(`WebGL2 fallback same-frame diff: ${glDiff.share.toFixed(4)}% (max ${glDiff.most}/765)`);
    assert.ok(glDiff.share < 0.05, `WebGL2 diff ${glDiff.share.toFixed(4)}% exceeds 0.05%`);
    assert.deepEqual(glErrors, [], `WebGL2 fallback errors: ${glErrors.join(' | ')}`);
    await glPage.close();
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    server.close();
  }
});
