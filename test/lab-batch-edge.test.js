// Round 11 G04 (H25-H32): Batching correctness & edge cases on R-A4.
// Pure-Node behavioral counterexamples run directly against engine/batch.js (also in test:light);
// Full browser suite verifies same-frame pixel parity (< 0.05%), picking, refresh, undo, and 100x dispose on WebGPU & WebGL2.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmdirSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { chromium } from 'playwright-core';
import { createBatch } from '../engine/batch.js';
import { chromium as exe, FLAGS } from '../tools/browser.js';
import { start } from '../showcase/serve.js';
import { decode } from '../tools/png.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));

function makeInterleavedBoxNode(w = 1, h = 1, d = 1) {
  const src = new THREE.BoxGeometry(w, h, d);
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const n = pos.count;
  const data = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    data[i * 6 + 0] = pos.getX(i);
    data[i * 6 + 1] = pos.getY(i);
    data[i * 6 + 2] = pos.getZ(i);
    data[i * 6 + 3] = nor.getX(i);
    data[i * 6 + 4] = nor.getY(i);
    data[i * 6 + 5] = nor.getZ(i);
  }
  const ib = new THREE.InterleavedBuffer(data, 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.setIndex(src.index.clone());
  src.dispose();
  return { g, ib };
}

function makeFakeDangoNodeMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: '#8899aa', roughness: 0.6 });
  mat.isNodeMaterial = true;
  mat.colorNode = { isNode: true, uuid: 'fake-color-node-1' };
  mat.userData.dango = true;
  return mat;
}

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

const HARNESS_HTML = `<!DOCTYPE html><html><head><link rel="icon" href="data:,"></head><body style="margin:0;overflow:hidden">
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
renderer.setSize(480, 270);
renderer.shadowMap.enabled = false;
document.body.appendChild(renderer.domElement);

const camera = new THREE.PerspectiveCamera(48, 480 / 270, 0.1, 120);
camera.position.set(0, 4.5, 11.5);
camera.lookAt(0, 0.5, 0);

function makeScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#c8dced');
  const sun = new THREE.DirectionalLight('#fff4e0', 2.4);
  sun.position.set(6, 10, 8);
  scene.add(sun, new THREE.HemisphereLight('#d6ecff', '#786858', 1.1));
  return scene;
}

function makeInterleavedBox(w = 1, h = 1, d = 1) {
  const src = new THREE.BoxGeometry(w, h, d);
  const pos = src.attributes.position;
  const nor = src.attributes.normal;
  const n = pos.count;
  const data = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) {
    data[i * 6 + 0] = pos.getX(i);
    data[i * 6 + 1] = pos.getY(i);
    data[i * 6 + 2] = pos.getZ(i);
    data[i * 6 + 3] = nor.getX(i);
    data[i * 6 + 4] = nor.getY(i);
    data[i * 6 + 5] = nor.getZ(i);
  }
  const ib = new THREE.InterleavedBuffer(data, 6);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  g.setIndex(src.index.clone());
  src.dispose();
  return { g, ib };
}

function renderStats(scene) {
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, camera);
  return renderer.info.render.drawCalls ?? renderer.info.render.calls ?? 0;
}

function pickAt(scene, target) {
  target.updateWorldMatrix(true, false);
  const p = target.getWorldPosition(new THREE.Vector3()).project(camera);
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(p.x, p.y), camera);
  const hits = ray.intersectObjects(scene.children, true);
  return hits.find((h) => h.object.isMesh)?.object?.name ?? null;
}

function countBatchResidue(scene) {
  let n = 0;
  scene.traverse((o) => {
    if (o.userData?.dangoBatch || o.name === 'dango batch' || Object.hasOwn(o, 'intersectsFrustum')) n++;
  });
  return n;
}

window.G04 = {
  ready: true,
  backend: renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
  THREE,
  parts,
  renderer,
  camera,
  makeScene,
  makeInterleavedBox,
  renderStats,
  pickAt,
  countBatchResidue,
};
</script>
</body></html>`;

test('G04 pure-Node behavioral counterexamples: shared-geo eviction (uv rename, index replace, drawRange, vertex, interleaved), single-object swap/mirror/move/parent-remove, layout split, and 50x dispose', () => {
  // 1. Shared-geometry mutations on BatchedMesh (NodeMaterial) MUST evict on next updateMatrixWorld()
  {
    const makeGroup = () => {
      const scene = new THREE.Scene();
      const mat = makeFakeDangoNodeMaterial();
      const geo = new THREE.BoxGeometry(1, 1, 1);
      const meshes = [];
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(i * 1.5, 0, 0);
        scene.add(m);
        meshes.push(m);
      }
      const batch = createBatch(scene);
      assert.equal(batch.batched, 6);
      assert.equal(batch.groups, 1);
      assert.equal(Object.hasOwn(meshes[0], 'intersectsFrustum'), true);
      return { scene, mat, geo, meshes, batch };
    };

    // 1a. UV attribute rename (same BufferAttribute object & version)
    {
      const { scene, mat, geo, meshes, batch } = makeGroup();
      const uv = geo.getAttribute('uv');
      geo.setAttribute('uv1', uv);
      geo.deleteAttribute('uv');
      scene.updateMatrixWorld(true);
      assert.equal(batch.batched, 0, 'renamed attribute on shared geo must evict immediately on next updateMatrixWorld');
      assert.equal(Object.hasOwn(meshes[0], 'intersectsFrustum'), false, 'evicted mesh must restore normal frustum drawing');
      geo.setAttribute('uv', uv);
      geo.deleteAttribute('uv1');
      batch.refresh();
      assert.equal(batch.batched, 6, 'refresh() after restoring uv must re-batch all 6');
      batch.undo();
      geo.dispose();
      mat.dispose();
    }

    // 1b. Shared index replacement
    {
      const { scene, mat, geo, batch } = makeGroup();
      const half = [...geo.index.array.slice(0, 18)];
      geo.setIndex(half);
      scene.updateMatrixWorld(true);
      assert.equal(batch.batched, 0, 'replacing shared index must evict BatchedMesh group');
      batch.refresh();
      assert.equal(batch.batched, 6, 'refresh() must re-batch new index geometry');
      batch.undo();
      geo.dispose();
      mat.dispose();
    }

    // 1c. Shared drawRange shrink
    {
      const { scene, mat, geo, batch } = makeGroup();
      geo.setDrawRange(0, 18);
      scene.updateMatrixWorld(true);
      assert.equal(batch.batched, 0, 'shrinking drawRange on shared geo must evict BatchedMesh group');
      batch.refresh();
      assert.equal(batch.batched, 0, 'partial drawRange NodeMaterial must remain unbatched on refresh');
      assert.equal(batch.left['draw range'], 6);
      batch.undo();
      geo.dispose();
      mat.dispose();
    }

    // 1d. Shared vertex position mutation (version bump)
    {
      const { scene, mat, geo, batch } = makeGroup();
      geo.attributes.position.setY(0, 2.5);
      geo.attributes.position.needsUpdate = true;
      scene.updateMatrixWorld(true);
      assert.equal(batch.batched, 0, 'mutating shared position buffer must evict BatchedMesh group');
      batch.refresh();
      assert.equal(batch.batched, 6, 'refresh() must re-batch mutated geometry');
      batch.undo();
      geo.dispose();
      mat.dispose();
    }

    // 1e. InterleavedBuffer mutation on NodeMaterial
    {
      const scene = new THREE.Scene();
      const mat = makeFakeDangoNodeMaterial();
      const { g, ib } = makeInterleavedBoxNode(1, 1, 1);
      for (let i = 0; i < 5; i++) {
        const m = new THREE.Mesh(g, mat);
        m.position.set(i * 1.4, 0, 0);
        scene.add(m);
      }
      const batch = createBatch(scene);
      assert.equal(batch.batched, 5);
      ib.array[1] += 0.5;
      ib.needsUpdate = true;
      scene.updateMatrixWorld(true);
      assert.equal(batch.batched, 0, 'mutating InterleavedBuffer on NodeMaterial BatchedMesh must evict');
      batch.undo();
      g.dispose();
      mat.dispose();
    }
  }

  // 2. Single-object material swap, dynamic mirror, movement->restless, parent hide vs remove, layout split, and 50x dispose
  {
    const scene = new THREE.Scene();
    const grp = new THREE.Group();
    scene.add(grp);
    const matA = new THREE.MeshStandardMaterial({ color: '#4d7c5a', roughness: 0.5 });
    const matB = new THREE.MeshStandardMaterial({ color: '#e05060', roughness: 0.3 });
    const gIndexed = new THREE.BoxGeometry(1, 1, 1);
    const gNonIndexed = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
    const indexedMeshes = [];
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(gIndexed, matA);
      m.position.set(i * 1.4, 0, 0);
      grp.add(m);
      indexedMeshes.push(m);
    }
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(gNonIndexed, matA);
      m.position.set(i * 1.4, 0, 3);
      scene.add(m);
    }

    const preMirrored = new THREE.Mesh(gIndexed, matA);
    preMirrored.position.set(-3, 0, 0);
    preMirrored.scale.set(-1, 1, 1);
    scene.add(preMirrored);

    const batch = createBatch(scene);
    assert.equal(batch.groups, 2, 'indexed vs non-indexed layouts must split into 2 distinct groups');
    assert.equal(batch.batched, 13);
    assert.equal(batch.left.mirrored, 1, 'pre-mirrored object must be reported in left.mirrored');

    // Swap material on 1 object -> only that 1 object evicted
    indexedMeshes[2].material = matB;
    scene.updateMatrixWorld(true);
    assert.equal(batch.batched, 12);
    assert.equal(Object.hasOwn(indexedMeshes[2], 'intersectsFrustum'), false);
    assert.equal(Object.hasOwn(indexedMeshes[0], 'intersectsFrustum'), true);

    // Dynamic mirror on 1 object -> evicted immediately on next updateMatrixWorld
    indexedMeshes[3].scale.set(-1, 1, 1);
    scene.updateMatrixWorld(true);
    assert.equal(batch.batched, 11);

    // Dynamic movement on 1 object -> evicted & remembered as restless on refresh()
    indexedMeshes[4].position.x += 2;
    scene.updateMatrixWorld(true);
    assert.equal(batch.batched, 10);

    batch.refresh();
    assert.equal(batch.left.mirrored, 1, 'pre-mirrored object stays reported in left.mirrored');
    assert.equal(batch.left.moves, 2, 'dynamically transformed objects stay unbatched as restless (left.moves)');
    assert.equal(batch.batched, 10);

    // Hiding parent group keeps slots registered; removing parent group evicts all its children
    grp.visible = false;
    scene.updateMatrixWorld(true);
    assert.equal(batch.batched, 10, 'hiding parent must not evict children');
    grp.removeFromParent();
    scene.updateMatrixWorld(true);
    assert.equal(batch.batched, 5, 'removing parent must evict all 5 remaining children in grp while keeping the 5 non-indexed meshes');

    // 50x refresh + undo dispose discipline and zero residue
    batch.undo();
    let instDisposes = 0;
    const origDispose = THREE.InstancedMesh.prototype.dispose;
    THREE.InstancedMesh.prototype.dispose = function () { instDisposes++; return origDispose.call(this); };
    try {
      for (let i = 0; i < 50; i++) {
        batch.refresh();
        batch.undo();
      }
    } finally {
      THREE.InstancedMesh.prototype.dispose = origDispose;
    }
    assert.equal(instDisposes, 50, 'every refresh/undo cycle must dispose its InstancedMesh');
    let residue = 0;
    scene.traverse((o) => {
      if (o.userData?.dangoBatch || o.name === 'dango batch' || Object.hasOwn(o, 'intersectsFrustum')) residue++;
    });
    assert.equal(residue, 0, 'undo() must leave zero batch residue on scene or meshes');

    gIndexed.dispose();
    gNonIndexed.dispose();
    matA.dispose();
    matB.dispose();
  }
});

test('G04 (H25-H32): extreme batching edge cases on R-A4 with real same-frame pixel parity, picking, refresh, undo, and 100x dispose', { timeout: 180000 }, async (t) => {
  const dir = join(HOME, 'showcase', 'ours', `_g04_${process.pid}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.html'), HARNESS_HTML);
  const server = await start(0);
  let browser = null;

  try {
    browser = await chromium.launch({ executablePath: exe(), args: FLAGS });
    const url = `http://127.0.0.1:${server.address().port}/game/ours/_g04_${process.pid}/index.html`;

    async function runSuite(disableGpu) {
      const page = await browser.newPage({ viewport: { width: 480, height: 270 } });
      const errors = [];
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => {
        if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text());
      });
      if (disableGpu) {
        await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: undefined, configurable: true }));
      }
      await page.goto(url);
      await page.waitForFunction(() => window.G04?.ready === true, null, { timeout: 40000 });
      const backend = await page.evaluate(() => window.G04.backend);

      const comparePair = async (name, fnStr) => {
        const res = await page.evaluate(async (code) => {
          const fn = new Function('G', `return (async () => { ${code} })()`);
          window.__g04Res = await fn(window.G04);
          return window.__g04Res.meta;
        }, fnStr);
        await page.evaluate(async () => {
          window.G04.renderStats(window.__g04Res.plainScene);
          await new Promise(requestAnimationFrame);
        });
        const imPlain = decode(await page.screenshot());
        await page.evaluate(async () => {
          window.G04.renderStats(window.__g04Res.batchScene);
          await new Promise(requestAnimationFrame);
        });
        const imBatch = decode(await page.screenshot());
        await page.evaluate(() => {
          window.__g04Res.cleanup?.();
          window.__g04Res = null;
        });
        const diff = apart(imPlain, imBatch);
        t.diagnostic(`[${backend}] ${name}: diff=${diff.share.toFixed(4)}% (max ${diff.most}/765) meta=${JSON.stringify(res)}`);
        assert.ok(diff.share < 0.05, `[${backend}] ${name} pixel diff ${diff.share.toFixed(4)}% >= 0.05%`);
        return { diff, meta: res };
      };

      await comparePair('H25-uv-rename', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = await G.parts.surface('stone', { renderer: G.renderer });
          const geo = new G.THREE.BoxGeometry(1, 1, 1);
          const ms = [];
          for (let i = 0; i < 6; i++) {
            const m = new G.THREE.Mesh(geo, mat);
            m.name = 'm' + i;
            m.position.set(-3.75 + i * 1.5, 0.5, 0);
            s.add(m);
            ms.push(m);
          }
          let b = null, c0 = 0, c1 = 0, bAfterRename = 0, bAfterRefresh1 = 0, bAfterRestore = 0, pickOk = false;
          if (doBatch) {
            c0 = G.renderStats(s);
            b = await G.parts.batch(s);
            c1 = G.renderStats(s);
          }
          const uv = geo.getAttribute('uv');
          geo.setAttribute('uv1', uv);
          geo.deleteAttribute('uv');
          G.renderStats(s);
          if (doBatch) {
            bAfterRename = b.batched;
            b.refresh();
            G.renderStats(s);
            bAfterRefresh1 = b.batched;
            geo.setAttribute('uv', uv);
            geo.deleteAttribute('uv1');
            b.refresh();
            G.renderStats(s);
            bAfterRestore = b.batched;
            pickOk = G.pickAt(s, ms[2]) === 'm2';
          } else {
            geo.setAttribute('uv', uv);
            geo.deleteAttribute('uv1');
            G.renderStats(s);
          }
          return { s, b, c0, c1, bAfterRename, bAfterRefresh1, bAfterRestore, pickOk, cleanup: () => { b?.undo(); geo.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { c0: B.c0, c1: B.c1, bAfterRename: B.bAfterRename, bAfterRefresh1: B.bAfterRefresh1, bAfterRestore: B.bAfterRestore, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.ok(meta.c1 < meta.c0);
        assert.equal(meta.bAfterRename, 0);
        assert.equal(meta.bAfterRestore, 6);
        assert.equal(meta.pickOk, true);
      });

      await comparePair('H26-index-replace', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = await G.parts.surface('brick', { renderer: G.renderer });
          const geo = new G.THREE.BoxGeometry(1, 1, 1);
          const ms = [];
          for (let i = 0; i < 6; i++) {
            const m = new G.THREE.Mesh(geo, mat);
            m.name = 'b' + i;
            m.position.set(-3.75 + i * 1.5, 0.5, 0);
            s.add(m);
            ms.push(m);
          }
          let b = null, bEvict = -1, bRef = -1, pickOk = false;
          if (doBatch) { b = await G.parts.batch(s); G.renderStats(s); }
          const raw = geo.index.array;
          const half = [...raw.slice(0, 6), ...raw.slice(12, 18), ...raw.slice(24, 30)];
          geo.setIndex(half);
          G.renderStats(s);
          if (doBatch) {
            bEvict = b.batched;
            b.refresh();
            G.renderStats(s);
            bRef = b.batched;
            pickOk = G.pickAt(s, ms[3]) === 'b3';
          }
          return { s, b, bEvict, bRef, pickOk, cleanup: () => { b?.undo(); geo.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { bEvict: B.bEvict, bRef: B.bRef, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.bEvict, 0);
        assert.equal(meta.bRef, 6);
        assert.equal(meta.pickOk, true);
      });

      await comparePair('H27-interleaved-update', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = new G.THREE.MeshStandardMaterial({ color: '#c8553d', roughness: 0.55 });
          const { g, ib } = G.makeInterleavedBox(1, 1, 1);
          const ms = [];
          for (let i = 0; i < 6; i++) {
            const m = new G.THREE.Mesh(g, mat);
            m.name = 'iv' + i;
            m.position.set(-3.75 + i * 1.5, 0.5, 0);
            s.add(m);
            ms.push(m);
          }
          let b = null, bInit = 0, bAfter = 0, pickOk = false;
          if (doBatch) { b = await G.parts.batch(s); G.renderStats(s); bInit = b.batched; }
          for (let i = 0; i < g.attributes.position.count; i++) {
            if (ib.array[i * 6 + 1] > 0) ib.array[i * 6 + 1] += 0.6;
          }
          ib.needsUpdate = true;
          G.renderStats(s);
          if (doBatch) { bAfter = b.batched; pickOk = G.pickAt(s, ms[1]) === 'iv1'; }
          return { s, b, bInit, bAfter, pickOk, cleanup: () => { b?.undo(); g.dispose(); mat.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        let nodeProbe = 'ok';
        try {
          const ns = G.makeScene();
          const nmat = await G.parts.surface('stone', { renderer: G.renderer });
          const { g: ng, ib: nib } = G.makeInterleavedBox(1, 1, 1);
          for (let i = 0; i < 5; i++) { const m = new G.THREE.Mesh(ng, nmat); m.position.set(i * 1.4, 0, 0); ns.add(m); }
          const nb = await G.parts.batch(ns);
          G.renderStats(ns);
          nib.array[1] += 0.5; nib.needsUpdate = true;
          G.renderStats(ns);
          nodeProbe = 'batched_then_evicted:' + nb.batched;
          nb.undo(); ng.dispose();
        } catch (e) {
          nodeProbe = 'ERR:' + e.message;
        }
        return { plainScene: P.s, batchScene: B.s, meta: { bInit: B.bInit, bAfter: B.bAfter, pickOk: B.pickOk, nodeProbe }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.bInit, 6);
        assert.equal(meta.bAfter, 6);
        assert.equal(meta.pickOk, true);
        t.diagnostic(`[${backend}] H27 NodeMaterial+Interleaved probe: ${meta.nodeProbe}`);
      });

      await comparePair('H28-diff-attr-layout', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = new G.THREE.MeshStandardMaterial({ color: '#3b73c8', roughness: 0.5 });
          const gA = new G.THREE.BoxGeometry(0.9, 0.9, 0.9);
          const gB = new G.THREE.BoxGeometry(0.9, 0.9, 0.9).toNonIndexed();
          const ms = [];
          for (let i = 0; i < 5; i++) {
            const a = new G.THREE.Mesh(gA, mat); a.name = 'la' + i; a.position.set(-3 + i * 1.5, 0.5, -1); s.add(a); ms.push(a);
            const b = new G.THREE.Mesh(gB, mat); b.name = 'lb' + i; b.position.set(-3 + i * 1.5, 0.5, 1.4); s.add(b); ms.push(b);
          }
          let batch = null, groups = 0, batched = 0, pickOk = false;
          if (doBatch) {
            batch = await G.parts.batch(s);
            G.renderStats(s);
            groups = batch.groups;
            batched = batch.batched;
            pickOk = G.pickAt(s, ms[0]) === 'la0' && G.pickAt(s, ms[1]) === 'lb0';
          }
          return { s, batch, groups, batched, pickOk, cleanup: () => { batch?.undo(); gA.dispose(); gB.dispose(); mat.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { groups: B.groups, batched: B.batched, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.groups, 2);
        assert.equal(meta.batched, 10);
        assert.equal(meta.pickOk, true);
      });

      await comparePair('H29-single-mat-swap', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = new G.THREE.MeshStandardMaterial({ color: '#4d7c5a', roughness: 0.6 });
          const alt = new G.THREE.MeshStandardMaterial({ color: '#e05060', roughness: 0.3 });
          const geo = new G.THREE.BoxGeometry(0.9, 1.1, 0.9);
          const ms = [];
          for (let i = 0; i < 8; i++) {
            const m = new G.THREE.Mesh(geo, mat); m.name = 'sm' + i; m.position.set(-4.2 + i * 1.2, 0.55, 0); s.add(m); ms.push(m);
          }
          let b = null, bBefore = 0, bAfter = 0, bRef = 0, pickOk = false;
          if (doBatch) { b = await G.parts.batch(s); G.renderStats(s); bBefore = b.batched; }
          ms[3].material = alt;
          G.renderStats(s);
          if (doBatch) {
            bAfter = b.batched;
            b.refresh();
            G.renderStats(s);
            bRef = b.batched;
            pickOk = G.pickAt(s, ms[3]) === 'sm3' && G.pickAt(s, ms[4]) === 'sm4';
          }
          return { s, b, bBefore, bAfter, bRef, pickOk, cleanup: () => { b?.undo(); geo.dispose(); mat.dispose(); alt.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { bBefore: B.bBefore, bAfter: B.bAfter, bRef: B.bRef, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.bBefore, 8);
        assert.equal(meta.bAfter, 7);
        assert.equal(meta.bRef, 7);
        assert.equal(meta.pickOk, true);
      });

      await comparePair('H30-hide-remove-readd', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const grp = new G.THREE.Group(); s.add(grp);
          const mat = new G.THREE.MeshStandardMaterial({ color: '#c89b3c', roughness: 0.4 });
          const geo = new G.THREE.BoxGeometry(0.9, 0.9, 0.9);
          const ms = [];
          for (let i = 0; i < 6; i++) {
            const m = new G.THREE.Mesh(geo, mat); m.name = 'hr' + i; m.position.set(-3.5 + i * 1.4, 0.5, 0); grp.add(m); ms.push(m);
          }
          let b = null, bHidden = 0, bRemoved = 0, bReadded = 0, pickOk = false;
          if (doBatch) { b = await G.parts.batch(s); G.renderStats(s); }
          grp.visible = false;
          G.renderStats(s);
          if (doBatch) bHidden = b.batched;
          grp.removeFromParent();
          G.renderStats(s);
          if (doBatch) bRemoved = b.batched;
          s.add(grp);
          grp.visible = true;
          if (doBatch) {
            b.refresh();
            G.renderStats(s);
            bReadded = b.batched;
            pickOk = G.pickAt(s, ms[2]) === 'hr2';
          } else {
            G.renderStats(s);
          }
          return { s, b, bHidden, bRemoved, bReadded, pickOk, cleanup: () => { b?.undo(); geo.dispose(); mat.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { bHidden: B.bHidden, bRemoved: B.bRemoved, bReadded: B.bReadded, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.bHidden, 6);
        assert.equal(meta.bRemoved, 0);
        assert.equal(meta.bReadded, 6);
        assert.equal(meta.pickOk, true);
      });

      await comparePair('H31-scale-mirror-toggle', `
        const build = async (doBatch) => {
          const s = G.makeScene();
          const mat = new G.THREE.MeshStandardMaterial({ color: '#7a58a8', roughness: 0.5 });
          const geo = new G.THREE.ConeGeometry(0.55, 1.3, 12);
          const ms = [];
          for (let i = 0; i < 6; i++) {
            const m = new G.THREE.Mesh(geo, mat); m.name = 'sc' + i; m.position.set(-3.5 + i * 1.4, 0.7, 0);
            m.scale.set(1.2, 0.8 + (i % 2) * 0.4, 1.0);
            s.add(m); ms.push(m);
          }
          const mir = new G.THREE.Mesh(geo, mat); mir.name = 'mir0'; mir.position.set(0, 0.7, 2.2); mir.scale.set(-1, 1, 1); s.add(mir);
          let b = null, bInit = 0, bAfterMir = 0, leftMir = 0, pickOk = false;
          if (doBatch) { b = await G.parts.batch(s); G.renderStats(s); bInit = b.batched; leftMir = b.left.mirrored ?? 0; }
          ms[2].scale.set(-1.2, 1.1, 1.0);
          G.renderStats(s);
          if (doBatch) {
            bAfterMir = b.batched;
            pickOk = G.pickAt(s, ms[2]) === 'sc2' && G.pickAt(s, mir) === 'mir0';
          }
          return { s, b, bInit, bAfterMir, leftMir, pickOk, cleanup: () => { b?.undo(); geo.dispose(); mat.dispose(); } };
        };
        const P = await build(false), B = await build(true);
        return { plainScene: P.s, batchScene: B.s, meta: { bInit: B.bInit, bAfterMir: B.bAfterMir, leftMir: B.leftMir, pickOk: B.pickOk }, cleanup: () => { P.cleanup(); B.cleanup(); } };
      `).then(({ meta }) => {
        assert.equal(meta.bInit, 6);
        assert.equal(meta.leftMir, 1);
        assert.equal(meta.bAfterMir, 5);
        assert.equal(meta.pickOk, true);
      });

      const h32 = await page.evaluate(async () => {
        const G = window.G04;
        const s = G.makeScene();
        const mat = new G.THREE.MeshStandardMaterial({ color: '#448866', roughness: 0.5 });
        const nmat = await G.parts.surface('stone', { renderer: G.renderer });
        const geo = new G.THREE.BoxGeometry(0.8, 0.8, 0.8);
        const ms = [];
        for (let i = 0; i < 6; i++) {
          const a = new G.THREE.Mesh(geo, mat); a.name = 'c' + i; a.position.set(-3 + i * 1.2, 0.5, -1); s.add(a); ms.push(a);
          const b = new G.THREE.Mesh(geo, nmat); b.name = 'n' + i; b.position.set(-3 + i * 1.2, 0.5, 1.2); s.add(b); ms.push(b);
        }
        G.renderStats(s);
        const mem0 = { ...(G.renderer.info.memory ?? {}) };
        let instDisposes = 0;
        let batchDisposes = 0;
        const origInst = G.THREE.InstancedMesh.prototype.dispose;
        const origBatch = G.THREE.BatchedMesh.prototype.dispose;
        G.THREE.InstancedMesh.prototype.dispose = function () { instDisposes++; return origInst.call(this); };
        G.THREE.BatchedMesh.prototype.dispose = function () { batchDisposes++; return origBatch.call(this); };
        try {
          for (let i = 0; i < 100; i++) {
            const api = await G.parts.batch(s);
            G.renderStats(s);
            api.refresh();
            G.renderStats(s);
            api.undo();
          }
        } finally {
          G.THREE.InstancedMesh.prototype.dispose = origInst;
          G.THREE.BatchedMesh.prototype.dispose = origBatch;
        }
        G.renderStats(s);
        const mem1 = { ...(G.renderer.info.memory ?? {}) };
        const residue = G.countBatchResidue(s);
        const pickOk = G.pickAt(s, ms[0]) === 'c0' && G.pickAt(s, ms[1]) === 'n0';
        geo.dispose();
        mat.dispose();
        return { mem0, mem1, instDisposes, batchDisposes, residue, pickOk };
      });
      t.diagnostic(`[${backend}] H32 100x cycle: ${JSON.stringify(h32)}`);
      assert.equal(h32.residue, 0);
      assert.equal(h32.instDisposes, 200);
      assert.equal(h32.batchDisposes, 200);
      assert.equal(h32.pickOk, true);
      if (typeof h32.mem0.geometries === 'number' && typeof h32.mem1.geometries === 'number') {
        assert.ok(h32.mem1.geometries <= h32.mem0.geometries + 4, `H32 geometry leak: ${h32.mem0.geometries} -> ${h32.mem1.geometries}`);
      }

      assert.deepEqual(errors, [], `[${backend}] unexpected console/page errors: ${errors.join(' | ')}`);
      await page.close();
    }

    await runSuite(false);
    await runSuite(true);
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    server.close();
    try { unlinkSync(join(dir, 'index.html')); rmdirSync(dir); } catch {} /* local: rmSync of Node 24 on Windows removes nothing, without a word, when the path has Chinese letters */
  }
});
