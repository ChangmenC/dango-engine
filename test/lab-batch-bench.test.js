// Tests for test/lab/batch-bench.mjs (Round 11 G05: H33-H40).
// Pure-Node CLI help/catalog test runs in test:light; browser benchmark verifies deterministic
// structural correctness invariants and structured performance reporting without machine-dependent timing thresholds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium as checkBrowser } from '../tools/browser.js';
import { ALL_CASES, runBatchBench } from './lab/batch-bench.mjs';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));

test('G05 pure-Node CLI help and case catalog check', () => {
  assert.deepEqual(ALL_CASES, ['H33', 'H34', 'H35', 'H36', 'H37', 'H38', 'H39', 'H40']);
  const r = spawnSync(process.execPath, [join(HOME, 'test', 'lab', 'batch-bench.mjs'), '--help'], { encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--cases/);
  assert.match(r.stdout, /test\/lab\/batch-bench\.mjs/);
});

test('G05 (H33-H40): real browser benchmark verifies correctness invariants and outputs structured performance report', { timeout: 180000 }, async (t) => {
  const exe = checkBrowser();
  if (!existsSync(exe)) throw new Error(`browser unavailable: ${exe}`);

  const rep = await runBatchBench({ cases: ALL_CASES, warmup: 10, frames: 24 });
  assert.deepEqual(rep.errors, [], `benchmark errors: ${rep.errors.join(' | ')}`);
  assert.equal(rep.results.length, 8);
  assert.ok(rep.backend === 'WebGPU' || rep.backend === 'WebGL2');

  const byId = Object.fromEntries(rep.results.map((r) => [r.id, r]));
  for (const r of rep.results) {
    t.diagnostic(`${r.id} [${r.verdict}] DC ${r.plain.calls}->${r.batched.calls}, tris ${r.plain.triangles}->${r.batched.triangles}, CPU P50/P95 ${r.plain.cpuP50}/${r.plain.cpuP95}->${r.batched.cpuP50}/${r.batched.cpuP95}ms (x${r.cpuRatio})`);
    for (const side of [r.plain, r.batched]) {
      assert.equal(side.samples, 24, `${r.id} sample count`);
      assert.ok(Number.isFinite(side.calls) && side.calls >= 0, `${r.id} finite calls`);
      assert.ok(Number.isFinite(side.triangles) && side.triangles >= 0, `${r.id} finite triangles`);
      assert.ok(Number.isFinite(side.cpuP50) && side.cpuP50 >= 0, `${r.id} finite cpuP50`);
      assert.ok(Number.isFinite(side.cpuP95) && side.cpuP95 >= side.cpuP50, `${r.id} monotonic cpuP95`);
      assert.ok(Number.isFinite(side.rafP50) && side.rafP50 >= 0, `${r.id} finite rafP50`);
    }
  }

  // Deterministic structural correctness invariants (machine-independent, no speedup/slowdown ms assertions):
  assert.ok(byId.H33.batched.calls <= 5 && byId.H33.plain.calls >= 90 && byId.H33.batchedCount === 100, 'H33 static drawCall collapse');
  assert.ok(byId.H34.batched.calls <= 5 && byId.H34.plain.calls >= 900 && byId.H34.batchedCount === 1000, 'H34 static drawCall collapse');
  assert.ok(byId.H35.batched.calls <= 5 && byId.H35.plain.calls >= 2000 && byId.H35.batchedCount === byId.H35.actualCount, 'H35 static drawCall collapse');

  // Dynamic scenes must evict moving meshes from batch while keeping static remainder batched
  assert.equal(byId.H36.batchedCount, 500 - byId.H36.moving, 'H36 moving 1% evicted');
  assert.equal(byId.H37.batchedCount, 500 - byId.H37.moving, 'H37 moving 10% evicted');

  // H38 continuous shared-geo rebuild completes cleanly with all 120 meshes re-batched and fewer draw calls
  assert.equal(byId.H38.batchedCount, 120);
  assert.equal(byId.H38.groups, 1);
  assert.ok(byId.H38.batched.calls < byId.H38.plain.calls);

  // H39 immediate vs coalesced refresh both run error-free on all 400 objects
  assert.equal(byId.H39.actualCount, 400);
  assert.equal(byId.H39.batchedCount, 400);

  // H40 off-camera frustum tradeoff: batched collapses drawCalls while submitting >= plain triangles
  assert.ok(byId.H40.batched.calls < byId.H40.plain.calls, 'H40 drawCalls collapse');
  assert.ok(byId.H40.batched.triangles >= byId.H40.plain.triangles, 'H40 merged batch submits off-camera triangles');
});
