// Round 10 G02 (H09-H16): Original acceptance fixtures (dual-switch door & moving platform + checkpoint),
// fault injection / diagnosis / minimal fix, replay divergence verification, and offline pack --verify delivery.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium as checkBrowser } from '../tools/browser.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');
const FIX_A = join(HOME, 'test', 'fixtures', 'gemini10', 'dual-switch');
const FIX_B = join(HOME, 'test', 'fixtures', 'gemini10', 'moving-checkpoint');

function runDango(cwd, args, timeout = 120000) {
  const r = spawnSync(process.execPath, [DANGO, ...args], {
    cwd,
    encoding: 'utf8',
    timeout,
    windowsHide: true,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
}

function copyFixture(src, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  // file by file: a recursive cpSync from a path with letters outside ASCII ends the process on Windows with Node 24 (exit 127, nothing printed)
  const copy = (from, to) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) { const a = join(from, f), b = join(to, f); if (statSync(a).isDirectory()) copy(a, b); else copyFileSync(a, b); } };
  copy(src, dir);
  return dir;
}

test('G02 Scene A (H09-H11): dual-switch door passes win/blocked controls and diagnoses miswired switch', () => {
  const dir = copyFixture(FIX_A, 'dango-g02-a-');
  try {
    // H09 + H10: clean fixture check & both kept tests (win + missing-switch blocked)
    const chk = runDango(dir, ['check', 'scene.json']);
    assert.equal(chk.code, 0, chk.out);
    const ok = runDango(dir, ['test', 'scene.json']);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /2 of 2 ok/);

    // H11: intentionally miswire switch B (wrong switch id in logic.js) -> diagnose exact failure
    const logicPath = join(dir, 'logic.js');
    const origLogic = readFileSync(logicPath, 'utf8');
    const brokenLogic = origLogic.replace("near('swB')", "near('swB_miswired')");
    assert.notEqual(brokenLogic, origLogic);
    writeFileSync(logicPath, brokenLogic);

    const fail = runDango(dir, ['test', 'scene.json']);
    assert.equal(fail.code, 1, 'miswired switch B must fail tests');
    assert.match(fail.out, /FAIL both switches unlock door and win/);
    assert.match(fail.out, /won = false/);
    assert.match(fail.out, /vars\.swA = 1/);
    assert.match(fail.out, /vars\.swB = 0/);

    // Minimal 1-line fix restores 2/2 pass
    writeFileSync(logicPath, origLogic);
    const fixed = runDango(dir, ['test', 'scene.json']);
    assert.equal(fixed.code, 0, fixed.out);
    assert.match(fixed.out, /2 of 2 ok/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G02 Scene B (H13-H15): moving platform + checkpoint passes win/death controls and replay catches timing drift', () => {
  const dir = copyFixture(FIX_B, 'dango-g02-b-');
  try {
    // H13 + H14: clean fixture check & both kept tests (win + death returns to checkpoint)
    const chk = runDango(dir, ['check', 'scene.json']);
    assert.equal(chk.code, 0, chk.out);
    const ok = runDango(dir, ['test', 'scene.json']);
    assert.equal(ok.code, 0, ok.out);
    assert.match(ok.out, /2 of 2 ok/);

    // Record golden winning run
    const rec = runDango(dir, ['play', 'scene.json', 'right 68; wait 55; right 55; right+jump 24; right 55', '--record', 'golden.json']);
    assert.equal(rec.code, 0, rec.out);
    assert.match(rec.out, /won/);

    // H15: inject timing drift on moving shuttle (seconds 4.4 -> 1.4) -> replay pinpoints first divergence
    const scenePath = join(dir, 'scene.json');
    const origScene = readFileSync(scenePath, 'utf8');
    const drifted = origScene.replace('"seconds": 4.4', '"seconds": 1.4');
    assert.notEqual(drifted, origScene);
    writeFileSync(scenePath, drifted);

    const repFail = runDango(dir, ['replay', 'golden.json']);
    assert.equal(repFail.code, 1, 'timing drift must fail replay');
    assert.match(repFail.out, /first different: step \d+ of \d+/);

    // Restore exact shuttle period -> replay passes frame-for-frame
    writeFileSync(scenePath, origScene);
    const repOk = runDango(dir, ['replay', 'golden.json']);
    assert.equal(repOk.code, 0, repOk.out);
    assert.match(repOk.out, /the same: all \d+ steps, frame for frame/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G02 offline delivery (H12 & H16): Scene A and Scene B pass pack --verify (offline win + R restart)', { timeout: 180000 }, () => {
  // Ask tools/browser.js first so npm run test:light skips ONLY this GPU browser verification cleanly
  const exe = checkBrowser();
  if (!existsSync(exe)) throw new Error(`browser unavailable: ${exe}`);

  for (const [label, src] of [['sceneA', FIX_A], ['sceneB', FIX_B]]) {
    const dir = copyFixture(src, `dango-g02-pack-${label}-`);
    try {
      const outHtml = join(dir, `${label}.html`);
      const res = runDango(dir, ['pack', 'scene.json', outHtml, '--verify'], 120000);
      assert.equal(res.code, 0, `${label} pack --verify failed:\n${res.out}`);
      assert.ok(existsSync(outHtml), `${label} packed html not created`);
      assert.match(res.out, /ok\s+R begins again/);
      assert.match(res.out, /verified: it starts, takes keys, begins again on R and wins in the page as headless/);
      assert.match(res.out, /ok\s+no network/);
      assert.match(res.out, /ok\s+no errors in the page/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});
