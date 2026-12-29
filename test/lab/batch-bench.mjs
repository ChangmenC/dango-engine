#!/usr/bin/env node
// Reusable local benchmark for dango-engine parts.batch() cost and applicability boundaries (H33-H40).
// Stored under test/lab/ so it never ships inside npm release tarballs.
// Compares plain Three.js vs parts.batch() on the same device, resolution, backend, and warmup window,
// reporting BOTH speedups and slowdown/tradeoff boundaries without enforcing machine-dependent timing thresholds.
// Usage:
//   node test/lab/batch-bench.mjs [--cases all|H33,H34,...] [--warmup 12] [--frames 28] [--webgl] [--out report.json]
import { mkdirSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { chromium as exe, FLAGS } from '../../tools/browser.js';
import { start } from '../../showcase/serve.js';

const HOME = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const ALL_CASES = ['H33', 'H34', 'H35', 'H36', 'H37', 'H38', 'H39', 'H40'];

const BENCH_HTML = `<!DOCTYPE html><html><head><link rel="icon" href="data:,"></head><body style="margin:0;overflow:hidden">
<script type="importmap">
{
  "imports": {
    "three": "/nm/three/build/three.webgpu.js",
    "three/webgpu": "/nm/three/build/three.webgpu.js",
    "three/tsl": "/nm/three/build/three.tsl.js",
    "three/addons/": "/nm/three/examples/jsm/",
    "dango-engine/parts": "/engine/parts.js"
  }
}
</script>
<script type="module">
import * as THREE from 'three/webgpu';
import * as parts from 'dango-engine/parts';

const renderer = new THREE.WebGPURenderer({ antialias: false });
await renderer.init();
renderer.setSize(960, 540);
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(50, 960 / 540, 0.2, 400);
camera.position.set(0, 14, 28);
camera.lookAt(0, 0, 0);

function pct(sorted, p) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))];
}

function makeBaseScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#cadce8');
  const sun = new THREE.DirectionalLight('#fff2da', 2.4);
  sun.position.set(10, 20, 12);
  scene.add(sun, new THREE.HemisphereLight('#d6ecff', '#6a5d4f', 1.0));
  return scene;
}

async function timeLoop(scene, warmup, frames, onFrame) {
  renderer.info.autoReset = false;
  const cpu = [];
  const raf = [];
  let lastTs = 0;
  let lastCalls = 0;
  let lastTris = 0;
  for (let i = 0; i < warmup + frames; i++) {
    const ts = await new Promise(requestAnimationFrame);
    const dt = lastTs ? (ts - lastTs) : 0;
    lastTs = ts;
    renderer.info.reset();
    const t0 = performance.now();
    onFrame?.(i);
    renderer.render(scene, camera);
    const cpuMs = performance.now() - t0;
    lastCalls = renderer.info.render.drawCalls ?? renderer.info.render.calls ?? 0;
    lastTris = renderer.info.render.triangles ?? 0;
    if (i >= warmup) {
      cpu.push(cpuMs);
      if (dt > 0 && dt < 500) raf.push(dt);
    }
  }
  cpu.sort((a, b) => a - b);
  raf.sort((a, b) => a - b);
  return {
    calls: lastCalls,
    triangles: lastTris,
    samples: cpu.length,
    cpuP50: +pct(cpu, 0.5).toFixed(3),
    cpuP95: +pct(cpu, 0.95).toFixed(3),
    rafP50: +pct(raf, 0.5).toFixed(2),
    rafP95: +pct(raf, 0.95).toFixed(2),
  };
}

function buildGrid(scene, count, geo, mat, spread = 22) {
  const cols = Math.ceil(Math.sqrt(count));
  const step = spread / Math.max(cols, 1);
  const half = (cols * step) / 2;
  const meshes = [];
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set((i % cols) * step - half, 0.5, Math.floor(i / cols) * step - half);
    scene.add(m);
    meshes.push(m);
  }
  return meshes;
}

async function runCase(id, warmup, frames) {
  const geo = new THREE.BoxGeometry(0.45, 0.45, 0.45);
  const mat = new THREE.MeshStandardMaterial({ color: '#c85a42', roughness: 0.55 });
  let extraNote = '';
  let downgraded = false;

  const measureStatic = async (count) => {
    const s = makeBaseScene();
    buildGrid(s, count, geo, mat);
    renderer.render(s, camera);
    const tProbe0 = performance.now();
    renderer.render(s, camera);
    const probeMs = performance.now() - tProbe0;
    let actualCount = count;
    if (count >= 5000 && probeMs > 120) {
      downgraded = true;
      actualCount = 2500;
      extraNote = 'probe ' + probeMs.toFixed(1) + 'ms > 120ms, stepped down 5000->2500';
      s.clear();
      const s2 = makeBaseScene();
      buildGrid(s2, actualCount, geo, mat);
      const plain = await timeLoop(s2, warmup, frames);
      const b = await parts.batch(s2);
      const batched = await timeLoop(s2, warmup, frames);
      const rep = { batchedCount: b.batched, groups: b.groups };
      b.undo();
      return { actualCount, plain, batched, ...rep };
    }
    const plain = await timeLoop(s, warmup, frames);
    const b = await parts.batch(s);
    const batched = await timeLoop(s, warmup, frames);
    const rep = { batchedCount: b.batched, groups: b.groups };
    b.undo();
    return { actualCount, plain, batched, ...rep };
  };

  const measureDynamic = async (count, frac) => {
    const s = makeBaseScene();
    const ms = buildGrid(s, count, geo, mat);
    const moveN = Math.max(1, Math.round(count * frac));
    const anim = (f) => {
      for (let i = 0; i < moveN; i++) {
        ms[i].position.y = 0.5 + Math.sin(f * 0.2 + i) * 0.4;
      }
    };
    const plain = await timeLoop(s, warmup, frames, anim);
    const b = await parts.batch(s);
    const batched = await timeLoop(s, warmup, frames, anim);
    const rep = { batchedCount: b.batched, groups: b.groups, moving: moveN };
    b.undo();
    return { actualCount: count, plain, batched, ...rep };
  };

  try {
    if (id === 'H33') return { id, label: '100 static objects', ...(await measureStatic(100)), downgraded, note: extraNote };
    if (id === 'H34') return { id, label: '1000 static objects', ...(await measureStatic(1000)), downgraded, note: extraNote };
    if (id === 'H35') return { id, label: '5000 static objects (auto step-down)', ...(await measureStatic(5000)), downgraded, note: extraNote };
    if (id === 'H36') return { id, label: '500 objects, 1% mutating/frame', ...(await measureDynamic(500, 0.01)), downgraded, note: extraNote };
    if (id === 'H37') return { id, label: '500 objects, 10% mutating/frame', ...(await measureDynamic(500, 0.10)), downgraded, note: extraNote };

    if (id === 'H38') {
      const s = makeBaseScene();
      const nmat = await parts.surface('stone', { renderer });
      const sgeo = new THREE.BoxGeometry(0.6, 0.6, 0.6);
      buildGrid(s, 120, sgeo, nmat);
      const mutate = (f) => {
        const p = sgeo.attributes.position;
        p.setY(0, 0.3 + Math.sin(f * 0.25) * 0.2);
        p.needsUpdate = true;
      };
      const plain = await timeLoop(s, warmup, frames, mutate);
      const b = await parts.batch(s);
      const batched = await timeLoop(s, warmup, frames, (f) => { mutate(f); b.refresh(); });
      const rep = { batchedCount: b.batched, groups: b.groups };
      b.undo();
      sgeo.dispose();
      return { id, label: '120 shared-geo NodeMaterial mutated every frame (+refresh)', actualCount: 120, plain, batched, ...rep, downgraded, note: 'Continuous shared-geo mutation + refresh rebuilds BatchedMesh every frame' };
    }

    if (id === 'H39') {
      const s = makeBaseScene();
      const ms = buildGrid(s, 400, geo, mat);
      const b = await parts.batch(s);
      const immediate = await timeLoop(s, warmup, frames, (f) => {
        for (let k = 0; k < 5; k++) {
          ms[(f * 5 + k) % 40].visible = ((f + k) % 2) === 0;
          b.refresh();
        }
      });
      const coalesced = await timeLoop(s, warmup, frames, (f) => {
        for (let k = 0; k < 5; k++) {
          ms[(f * 5 + k) % 40].visible = ((f + k) % 2) === 0;
        }
        b.refresh();
      });
      const rep = { batchedCount: b.batched, groups: b.groups };
      b.undo();
      return { id, label: 'Immediate refresh (5x/frame) vs coalesced refresh (1x/frame)', actualCount: 400, plain: immediate, batched: coalesced, ...rep, downgraded, note: 'plain=immediate 5x refresh/frame; batched=coalesced 1x refresh/frame' };
    }

    if (id === 'H40') {
      const hiGeo = new THREE.SphereGeometry(0.55, 20, 14);
      const s = makeBaseScene();
      for (let i = 0; i < 800; i++) {
        const m = new THREE.Mesh(hiGeo, mat);
        const x = i < 60 ? ((i % 10) * 1.4 - 6.3) : ((i % 2 === 0 ? -1 : 1) * (55 + (i % 260)));
        const z = i < 60 ? (-Math.floor(i / 10) * 1.4) : (-20 + (i % 40));
        m.position.set(x, 0.6, z);
        s.add(m);
      }
      const plain = await timeLoop(s, warmup, frames);
      const b = await parts.batch(s);
      const batched = await timeLoop(s, warmup, frames);
      const rep = { batchedCount: b.batched, groups: b.groups };
      b.undo();
      hiGeo.dispose();
      return { id, label: '800 mostly off-camera spheres (~92% outside frustum)', actualCount: 800, plain, batched, ...rep, downgraded, note: 'Tests frustum-culling tradeoff: merged batch can submit more off-camera triangles' };
    }
    throw new Error('Unknown case: ' + id);
  } finally {
    geo.dispose();
    mat.dispose();
  }
}

window.BENCH = {
  ready: true,
  backend: renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
  resolution: '960x540',
  runCase,
};
</script>
</body></html>`;

export async function runBatchBench({ cases = ALL_CASES, warmup = 12, frames = 28, forceWebGL = false } = {}) {
  const dir = join(HOME, 'showcase', 'ours', `_bench_${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), BENCH_HTML);
  const server = await start(0);
  let browser = null;
  try {
    browser = await chromium.launch({ executablePath: exe(), args: FLAGS });
    const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text());
    });
    if (forceWebGL) {
      await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }));
    }
    await page.goto(`http://127.0.0.1:${server.address().port}/game/ours/_bench_${process.pid}/index.html`);
    await page.waitForFunction(() => window.BENCH?.ready === true, null, { timeout: 40000 });
    const env = await page.evaluate(() => ({ backend: window.BENCH.backend, resolution: window.BENCH.resolution }));
    const results = [];
    for (const id of cases) {
      const r = await page.evaluate(({ id, warmup, frames }) => window.BENCH.runCase(id, warmup, frames), { id, warmup, frames });
      const ratio = r.plain.cpuP50 > 0 ? +(r.batched.cpuP50 / r.plain.cpuP50).toFixed(2) : null;
      const verdict = id === 'H39'
        ? (r.batched.cpuP50 < r.plain.cpuP50 ? 'coalesced_faster' : 'comparable')
        : (r.batched.cpuP50 > r.plain.cpuP50 * 1.15 ? 'batched_slower' : r.batched.cpuP50 < r.plain.cpuP50 * 0.85 ? 'batched_faster' : 'comparable');
      results.push({ ...r, cpuRatio: ratio, verdict });
    }
    await page.close();
    return { timestamp: new Date().toISOString(), node: process.version, ...env, warmup, frames, errors, results };
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    server.close();
    try { unlinkSync(join(dir, 'index.html')); rmdirSync(dir); } catch {} /* local: rmSync of Node 24 on Windows removes nothing, without a word, when the path has Chinese letters */
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('Usage: node test/lab/batch-bench.mjs [--cases all|H33,H34,...] [--warmup 12] [--frames 28] [--webgl] [--out report.json]');
    process.exit(0);
  }
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : d; };
  const rawCases = arg('cases', 'all');
  const cases = rawCases === 'all' ? ALL_CASES : rawCases.split(',').map((s) => s.trim()).filter(Boolean);
  const report = await runBatchBench({
    cases,
    warmup: Number(arg('warmup', '12')),
    frames: Number(arg('frames', '28')),
    forceWebGL: process.argv.includes('--webgl'),
  });
  const out = arg('out', null);
  if (out) writeFileSync(resolve(out), JSON.stringify(report, null, 2));
  console.log(`Backend: ${report.backend} (${report.resolution}), warmup=${report.warmup}, frames=${report.frames}, errors=${report.errors.length}`);
  for (const r of report.results) {
    console.log(`${r.id} [${r.verdict}] ${r.label} | DC ${r.plain.calls}->${r.batched.calls} | tris ${r.plain.triangles}->${r.batched.triangles} | CPU P50 ${r.plain.cpuP50}->${r.batched.cpuP50}ms (x${r.cpuRatio}) | rAF P50/P95 ${r.batched.rafP50}/${r.batched.rafP95}ms`);
  }
  if (report.errors.length) process.exitCode = 1;
}
