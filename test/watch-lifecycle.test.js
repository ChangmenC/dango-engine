// Round 10 G08 (H57-H64): Dev preview watcher stress, 2nd-level import directory watcher leak, and exit cleanup tests.
// Pure-Node offline tests; runs in both npm test and npm run test:light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { watcher } from '../tools/watch.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, timeout = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    if (fn()) return true;
    await wait(40);
  }
  return false;
}

function countFsWatchHandles() {
  return process.getActiveResourcesInfo().filter((name) => name === 'FSEventWrap' || name === 'FSWatcher').length;
}

function makeScene(x = 2, extra = {}) {
  return JSON.stringify({
    name: 'g08-watch',
    win: 'none',
    logic: 'logic.js',
    player: { at: [0, 0.2, 0] },
    things: [
      { id: 'ground', box: [20, 1, 8], at: [0, -0.5, 0] },
      { id: 'crate', box: [1, 1, 1], at: [x, 0.5, 0] },
    ],
    ...extra,
  }, null, 2);
}

test('G08 (H57-H60 & H62): atomic rename, identical save suppression, broken JSON recovery, imported module change, and F2 own() interleave', { timeout: 25000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-g08-core-'));
  const sceneFile = join(dir, 'scene.json');
  const logicFile = join(dir, 'logic.js');
  const sent = [];
  let w = null;
  try {
    writeFileSync(sceneFile, makeScene(2));
    writeFileSync(logicFile, 'export function tick() {}\n');
    w = watcher(sceneFile, (m) => sent.push(m));
    await wait(120);

    // H57: atomic editor temp-file rename triggers live scene update
    const tmpFile = join(dir, 'scene.json.tmp');
    writeFileSync(tmpFile, makeScene(4));
    renameSync(tmpFile, sceneFile);
    assert.ok(await until(() => sent.some((m) => m.k === 'scene' && m.raw?.things?.[1]?.at?.[0] === 4)), 'H57 atomic rename must emit scene update');

    // H58: identical-content repeat save emits ZERO new events
    const countAfterRename = sent.length;
    writeFileSync(sceneFile, makeScene(4));
    await wait(420);
    assert.equal(sent.length, countAfterRename, 'H58 identical-content save must not trigger duplicate update');

    // H59: broken JSON emits { k: 'bad' }, then valid JSON recovers with { k: 'scene' }
    writeFileSync(sceneFile, '{ "win": "none", "things": [');
    assert.ok(await until(() => sent.length > countAfterRename && sent.at(-1).k === 'bad'), 'H59 broken JSON must emit bad');
    const countAfterBad = sent.length;
    writeFileSync(sceneFile, makeScene(6));
    assert.ok(await until(() => sent.length > countAfterBad && sent.at(-1).k === 'scene' && sent.at(-1).raw.things[1].at[0] === 6), 'H59 valid JSON must recover');

    // H60: imported module (logic.js) change emits { k: 'reload' }
    const countBeforeLogic = sent.length;
    writeFileSync(logicFile, 'export function tick(sim) { sim.state.hud = "v2"; }\n');
    assert.ok(await until(() => sent.length > countBeforeLogic && sent.at(-1).k === 'reload'), 'H60 logic.js edit must emit reload');

    // H62: F2 own() save suppressed, interleaved external edit still fires
    const countBeforeOwn = sent.length;
    const ownText = makeScene(8);
    w.own(sceneFile, ownText);
    writeFileSync(sceneFile, ownText);
    await wait(420);
    assert.equal(sent.length, countBeforeOwn, 'H62 F2 own() save must be suppressed');
    writeFileSync(sceneFile, makeScene(9));
    assert.ok(await until(() => sent.length > countBeforeOwn && sent.at(-1).k === 'scene' && sent.at(-1).raw.things[1].at[0] === 9), 'H62 external edit after own() must fire');
  } finally {
    w?.stop();
    await wait(60);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G08 (H61): adding and removing a 2nd-level imported module in a subdirectory closes the stale directory watcher', { timeout: 25000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-g08-h61-'));
  const subDir = join(dir, 'sub');
  mkdirSync(subDir, { recursive: true });
  const sceneFile = join(dir, 'scene.json');
  const logicFile = join(dir, 'logic.js');
  const helperFile = join(subDir, 'helper.js');
  const sent = [];
  let w = null;

  try {
    writeFileSync(sceneFile, makeScene(2));
    writeFileSync(logicFile, 'export function tick() {}\n');
    writeFileSync(helperFile, 'export const TAG = "v1";\n');

    const baseHandles = countFsWatchHandles();
    w = watcher(sceneFile, (m) => sent.push(m));
    await wait(120);
    const rootHandles = countFsWatchHandles();
    assert.equal(rootHandles, baseHandles + 1, 'initially only project root directory should be watched');

    // Step 1: add 2nd-level import from ./sub/helper.js
    writeFileSync(logicFile, 'import { TAG } from "./sub/helper.js";\nexport function tick(sim) { sim.state.hud = TAG; }\n');
    assert.ok(await until(() => sent.some((m) => m.k === 'reload')), 'adding sub/helper.js import should trigger reload');
    const withSubHandles = countFsWatchHandles();
    assert.equal(withSubHandles, baseHandles + 2, 'adding 2nd-level import must start watching sub/ directory');

    // Verify editing sub/helper.js triggers reload
    const beforeHelperEdit = sent.length;
    writeFileSync(helperFile, 'export const TAG = "v2";\n');
    assert.ok(await until(() => sent.length > beforeHelperEdit && sent.at(-1).k === 'reload'), 'editing 2nd-level helper.js must trigger reload');

    // Step 2: remove the 2nd-level import -> sub/ directory watcher MUST be closed (no leaked FSEvent handle!)
    const beforeRemoveImport = sent.length;
    writeFileSync(logicFile, 'export function tick() {}\n');
    assert.ok(await until(() => sent.length > beforeRemoveImport && sent.at(-1).k === 'reload'), 'removing import should trigger reload');
    await wait(150);
    const afterRemoveHandles = countFsWatchHandles();
    assert.equal(afterRemoveHandles, rootHandles, `stale sub/ directory watcher leaked: expected ${rootHandles} handles, got ${afterRemoveHandles}`);

    // Verify further edits to now-unreferenced sub/helper.js emit ZERO reloads
    const countAfterUnref = sent.length;
    writeFileSync(helperFile, 'export const TAG = "v3-ignored";\n');
    await wait(400);
    assert.equal(sent.length, countAfterUnref, 'unreferenced sub/helper.js must no longer trigger reloads');
  } finally {
    w?.stop();
    await wait(60);
    rmSync(dir, { recursive: true, force: true });
  }
});

test('G08 (H63 & H64): 20x open/close watcher cycles leak zero handles/timers and serve --watch exit frees port cleanly', { timeout: 45000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dango-g08-h63-64-'));
  const sceneFile = join(dir, 'scene.json');
  writeFileSync(sceneFile, makeScene(2));
  writeFileSync(join(dir, 'logic.js'), 'export function tick() {}\n');

  try {
    // H63: 20x rapid watcher open -> trigger pending edit -> stop() cycles
    const handlesBefore = countFsWatchHandles();
    let lateCallbacks = 0;
    for (let i = 0; i < 20; i++) {
      let stopped = false;
      const w = watcher(sceneFile, () => { if (stopped) lateCallbacks++; });
      writeFileSync(sceneFile, makeScene(2 + (i % 5)));
      stopped = true;
      w.stop();
    }
    await wait(350);
    const handlesAfter = countFsWatchHandles();
    assert.equal(handlesAfter, handlesBefore, `H63 watcher handle leak across 20 cycles: ${handlesBefore} -> ${handlesAfter}`);
    assert.equal(lateCallbacks, 0, `H63 late watcher callbacks fired after stop(): ${lateCallbacks}`);

    // H64: real dango serve --watch child start + /watch SSE connect + kill -> port immediately reusable
    const port = await new Promise((ok, no) => {
      const s = createServer();
      s.once('error', no);
      s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
    });
    const child = spawn(process.execPath, [DANGO, 'serve', sceneFile, '--port', String(port), '--release', '--watch'], {
      cwd: HOME,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    await new Promise((ok, no) => {
      const t = setTimeout(() => { child.kill(); no(new Error('serve --watch start timeout')); }, 15000);
      child.stdout.on('data', (d) => { if (d.toString().includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(); } });
      child.once('exit', (c) => { clearTimeout(t); no(new Error(`serve --watch exited early: ${c}`)); });
    });
    const ac = new AbortController();
    const sse = await fetch(`http://127.0.0.1:${port}/watch`, { signal: ac.signal });
    assert.equal(sse.status, 200);
    ac.abort();
    child.kill();
    await new Promise((r) => child.once('exit', r));
    assert.ok(child.exitCode !== null || child.signalCode !== null, 'H64 child process must exit');

    // Verify port is immediately bindable after exit
    await new Promise((ok, no) => {
      const probe = createServer();
      probe.once('error', no);
      probe.listen(port, '127.0.0.1', () => probe.close(ok));
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
