// Shared-geometry updates under BatchedMesh (WebGPU NodeMaterial) and InstancedMesh (standard material):
// drawRange, position/index needsUpdate, attribute/index replacement, interleaved buffers, refresh, raycast and undo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three/webgpu';
import { color } from 'three/tsl';
import { createBatch } from '../engine/batch.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));

function nodeMat(hex = 0x228833) {
  const m = new THREE.MeshStandardNodeMaterial();
  m.colorNode = color(hex);
  m.userData.dango = 'surface';
  return m;
}

function visibleBatches(scene) {
  const out = [];
  scene.traverseVisible((o) => { if (o.isBatchedMesh || o.isInstancedMesh) out.push(o); });
  return out;
}

function verifyBatchedCopy(copy, g) {
  const r = copy.getGeometryRangeAt(0), idx = copy.geometry.index, pos = copy.geometry.attributes.position;
  const start = g.drawRange.start, count = Math.min(g.drawRange.count, (g.index?.count ?? g.attributes.position.count) - start);
  assert.equal(r.count, count, `range count ${r.count} !== ${count}`);
  for (let k = 0; k < count; k++) {
    const a = g.index ? g.index.getX(start + k) : start + k;
    const z = idx ? idx.getX(r.start + k) : r.start + k;
    for (const fn of ['getX', 'getY', 'getZ']) assert.equal(g.attributes.position[fn](a), pos[fn](z));
  }
}

test('shared NodeMaterial geometry: drawRange, position and index updates never render stale BatchedMesh copies', () => {
  for (const kind of ['range', 'range-zero-start', 'range-empty', 'position', 'index']) {
    const scene = new THREE.Scene(), g = new THREE.BoxGeometry(), m = nodeMat();
    const objs = Array.from({ length: 4 }, (_, i) => {
      const o = new THREE.Mesh(g, m);
      o.name = `m${i}`;
      o.position.x = i * 2;
      if (i === 1) o.frustumCulled = false;
      scene.add(o);
      return o;
    });
    const b = createBatch(scene);
    try {
      scene.updateMatrixWorld(true);
      assert.equal(b.batched, 4, `${kind}: initial static scene must batch`);
      assert.equal(visibleBatches(scene).filter((o) => o.isBatchedMesh).length, 1);

      if (kind === 'range') g.setDrawRange(6, 6);
      else if (kind === 'range-zero-start') g.setDrawRange(0, 6);
      else if (kind === 'range-empty') g.setDrawRange(0, 0);
      else if (kind === 'position') { const p = g.attributes.position; p.setX(0, p.getX(0) + 0.25); p.needsUpdate = true; }
      else if (kind === 'index') { g.index.setX(0, 10); g.index.needsUpdate = true; }

      // Next frame: affected meshes must unbatch immediately rather than draw stale BatchedMesh data
      scene.updateMatrixWorld(true);
      assert.equal(b.batched, 0, `${kind}: next frame must drop stale BatchedMesh copy`);
      assert.equal(visibleBatches(scene).length, 0);
      assert.ok(objs.every((o) => !Object.hasOwn(o, 'intersectsFrustum')));
      assert.equal(objs[1].frustumCulled, false, `${kind}: original frustumCulled restored on eviction`);

      // Refresh: partial drawRange must not be re-merged; mutated position/index must re-batch with updated buffers
      b.refresh();
      scene.updateMatrixWorld(true);
      if (kind.startsWith('range')) {
        assert.equal(b.batched, 0, `${kind}: refresh must not re-merge partial drawRange into BatchedMesh`);
        assert.equal(b.left['draw range'], 4);
        assert.equal(visibleBatches(scene).length, 0);
        // Restoring full drawRange allows re-batching again on refresh
        g.setDrawRange(0, Infinity);
        b.refresh();
        scene.updateMatrixWorld(true);
        assert.equal(b.batched, 4, `${kind}: restoring full drawRange re-batches`);
      } else {
        assert.equal(b.batched, 4, `${kind}: refresh re-batches updated geometry`);
        const copies = visibleBatches(scene).filter((o) => o.isBatchedMesh);
        assert.equal(copies.length, 1);
        verifyBatchedCopy(copies[0], g);
      }

      // Raycast still hits original mesh objects, never BatchedMesh
      const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
      cam.position.set(2, 0, 8); cam.lookAt(2, 0, 0); cam.updateMatrixWorld(true);
      const rc = new THREE.Raycaster();
      rc.setFromCamera(new THREE.Vector2(0, 0), cam);
      const hits = rc.intersectObjects(scene.children, true);
      assert.equal(hits[0]?.object, objs[1], `${kind}: raycast hits original mesh`);

      b.undo();
      assert.equal(b.batched, 0);
      assert.equal(scene.children.length, 4);
      assert.equal(objs[1].frustumCulled, false);
      assert.ok(objs.every((o) => o.parent === scene && o.geometry === g && !Object.hasOwn(o, 'intersectsFrustum')));
    } finally {
      b.undo(); g.dispose(); m.dispose();
    }
  }
});

test('shared NodeMaterial geometry: non-indexed drawRange, setAttribute/setIndex (version 0) and InterleavedBufferAttribute', () => {
  // 1. Non-indexed geometry partial drawRange
  const s1 = new THREE.Scene(), g1 = new THREE.BoxGeometry().toNonIndexed(), m1 = nodeMat();
  for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(g1, m1); o.position.x = i * 2; s1.add(o); }
  const b1 = createBatch(s1);
  try {
    assert.equal(b1.batched, 4);
    g1.setDrawRange(6, 6);
    s1.updateMatrixWorld(true);
    assert.equal(b1.batched, 0);
    b1.refresh();
    assert.equal(b1.batched, 0);
    assert.equal(b1.left['draw range'], 4);
  } finally { b1.undo(); g1.dispose(); m1.dispose(); }

  // 2. setAttribute / setIndex with fresh version=0 BufferAttribute + refresh cache invalidation
  const s2 = new THREE.Scene(), g2 = new THREE.BoxGeometry(), m2 = nodeMat();
  for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(g2, m2); o.position.x = i * 2; s2.add(o); }
  const b2 = createBatch(s2);
  try {
    assert.equal(b2.batched, 4);
    const arr = new Float32Array(g2.attributes.position.array);
    arr[0] += 0.5;
    g2.setAttribute('position', new THREE.BufferAttribute(arr, 3)); // version === 0
    s2.updateMatrixWorld(true);
    assert.equal(b2.batched, 0, 'setAttribute with version 0 must evict');
    b2.refresh();
    assert.equal(b2.batched, 4);
    verifyBatchedCopy(visibleBatches(s2)[0], g2);

    const idxArr = new Uint16Array(g2.index.array);
    idxArr[0] = 12;
    g2.setIndex(new THREE.BufferAttribute(idxArr, 1)); // version === 0
    s2.updateMatrixWorld(true);
    assert.equal(b2.batched, 0, 'setIndex with version 0 must evict');
    b2.refresh();
    assert.equal(b2.batched, 4);
    verifyBatchedCopy(visibleBatches(s2)[0], g2);
  } finally { b2.undo(); g2.dispose(); m2.dispose(); }

  // 3. InterleavedBufferAttribute update via data.needsUpdate
  const s3 = new THREE.Scene(), g3 = new THREE.BufferGeometry(), m3 = nodeMat();
  const ib = new THREE.InterleavedBuffer(new Float32Array([0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 1]), 6);
  g3.setAttribute('position', new THREE.InterleavedBufferAttribute(ib, 3, 0));
  g3.setAttribute('normal', new THREE.InterleavedBufferAttribute(ib, 3, 3));
  for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(g3, m3); o.position.x = i * 2; s3.add(o); }
  const b3 = createBatch(s3);
  try {
    assert.equal(b3.batched, 4);
    ib.array[0] = 0.5;
    ib.needsUpdate = true;
    s3.updateMatrixWorld(true);
    assert.equal(b3.batched, 0, 'interleaved data.needsUpdate must evict');
  } finally { b3.undo(); g3.dispose(); m3.dispose(); }
});

test('distinct NodeMaterial geometries evict only the mutated mesh; standard material InstancedMesh stays batched live', () => {
  // Distinct equal geometries + NodeMaterial (5 meshes: mutating 1 leaves 4 batched!)
  const s1 = new THREE.Scene(), m1 = nodeMat();
  const geos = Array.from({ length: 5 }, () => new THREE.BoxGeometry());
  const objs = geos.map((g, i) => { const o = new THREE.Mesh(g, m1); o.position.x = i * 2; s1.add(o); return o; });
  const b1 = createBatch(s1);
  try {
    assert.equal(b1.batched, 5);
    geos[0].setDrawRange(6, 6);
    s1.updateMatrixWorld(true);
    assert.equal(b1.batched, 4, 'only the mutated mesh drops out');
    assert.ok(!Object.hasOwn(objs[0], 'intersectsFrustum'));
    assert.ok(Object.hasOwn(objs[1], 'intersectsFrustum'));
    b1.refresh();
    assert.equal(b1.batched, 4, 'refresh keeps the 4 untouched meshes batched');
    assert.equal(b1.left['draw range'], 1);
  } finally { b1.undo(); geos.forEach((g) => g.dispose()); m1.dispose(); }

  // Shared geometry + MeshStandardMaterial (InstancedMesh references g directly, stays batched!)
  const s2 = new THREE.Scene(), g2 = new THREE.BoxGeometry(), m2 = new THREE.MeshStandardMaterial({ color: '#cc4422' });
  for (let i = 0; i < 4; i++) { const o = new THREE.Mesh(g2, m2); o.position.x = i * 2; s2.add(o); }
  const b2 = createBatch(s2);
  try {
    assert.equal(b2.batched, 4);
    g2.setDrawRange(6, 6);
    const p = g2.attributes.position; p.setX(0, p.getX(0) + 0.25); p.needsUpdate = true;
    g2.index.setX(0, 10); g2.index.needsUpdate = true;
    s2.updateMatrixWorld(true);
    const inst = visibleBatches(s2).filter((o) => o.isInstancedMesh);
    assert.equal(b2.batched, 4, 'InstancedMesh keeps shared geometry batched');
    assert.equal(inst.length, 1);
    assert.equal(inst[0].geometry, g2, 'InstancedMesh references live geometry');
    b2.refresh();
    assert.equal(b2.batched, 4);
  } finally { b2.undo(); g2.dispose(); m2.dispose(); }
});

test('browser visual parity: WebGPU surface("stone") and WebGL MeshStandardMaterial shared/distinct geometry updates', { timeout: 110000 }, async (t) => {
  const { chromium } = await import('playwright-core');
  const { chromium: exe, FLAGS } = await import('../tools/browser.js');
  const { start } = await import('../showcase/serve.js');
  const { decode } = await import('../tools/png.js');

  const dir = mkdtempSync(join(HOME, 'showcase', 'ours', '_parts_shared_'));
  let server, browser;
  try {
    server = await start(0);
    browser = await chromium.launch({ executablePath: exe(), args: FLAGS });
    const apart = (a, b) => {
      let n = 0, most = 0;
      for (let i = 0; i < a.d.length; i += 4) {
        const d = Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]);
        if (d > 12) n++;
        if (d > most) most = d;
      }
      return { share: +(n / (a.d.length / 4) * 100).toFixed(3), most };
    };

    for (const kind of ['WebGPURenderer', 'WebGLRenderer']) {
      const gpu = kind === 'WebGPURenderer', build = gpu ? 'three.webgpu.js' : 'three.module.js', tag = gpu ? 'gpu' : 'gl';
      writeFileSync(join(dir, `${tag}.html`), `<!doctype html><meta charset="utf-8"><style>body{margin:0}</style><body>
<script type="importmap">${JSON.stringify({ imports: { three: `/nm/three/build/${build}`, 'three/webgpu': '/nm/three/build/three.webgpu.js', 'three/tsl': '/nm/three/build/three.tsl.js', 'three/addons/': '/nm/three/examples/jsm/', 'dango-engine/parts': '/engine/parts.js' } })}</script>
<script type="module">
import * as THREE from '${gpu ? 'three/webgpu' : 'three'}';
import * as parts from 'dango-engine/parts';
const renderer = new THREE.${kind}({ antialias: false });
if (renderer.init) await renderer.init();
renderer.setSize(320, 240);
document.body.append(renderer.domElement);
const baseMat = ${gpu ? "await parts.surface('stone', { renderer, color: '#dd4433' })" : "new THREE.MeshStandardMaterial({ color: '#dd4433', roughness: 0.6 })"};
const cam = new THREE.PerspectiveCamera(45, 320 / 240, 0.1, 50);
cam.position.set(0, 0, 8); cam.lookAt(0, 0, 0);

window.runCase = async ({ shared, useBatch, action, doRefresh, doUndo }) => {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#102030');
  scene.add(new THREE.AmbientLight(0xffffff, 2.2));
  scene.add(new THREE.DirectionalLight(0xffffff, 1.8).translateX(3).translateY(5).translateZ(6));
  const sGeo = new THREE.BoxGeometry(2.0, 2.0, 0.5);
  const sMat = baseMat.clone();
  const pos = [[0, 0, 1], [-2.8, 1.5, 1], [2.8, 1.5, 1], [-2.8, -1.5, 1], [2.8, -1.5, 1]];
  const fronts = pos.map((p, i) => {
    const m = new THREE.Mesh(shared ? sGeo : new THREE.BoxGeometry(2.0, 2.0, 0.5), shared ? sMat : baseMat.clone());
    m.name = 'front_' + i; m.position.set(...p); scene.add(m); return m;
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.8, 0.4), new THREE.MeshBasicMaterial({ color: '#22ee22' }));
  back.name = 'back'; back.position.set(0, 0, -1); scene.add(back);

  const draw = () => { renderer.info.autoReset = false; renderer.info.reset(); renderer.render(scene, cam); return renderer.info.render.drawCalls ?? renderer.info.render.calls; };
  const callsPlain = draw();
  const b = useBatch ? await parts.batch(scene) : null;
  const callsBatched = draw();
  const batchedBefore = b?.batched ?? 0;

  if (action === 'range') fronts[0].geometry.setDrawRange(6, 6);
  else if (action === 'position') { const p = fronts[0].geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * 0.35 + 1.1); p.needsUpdate = true; }
  else if (action === 'index') { const idx = fronts[0].geometry.index; for (let k = 24; k < 30; k++) idx.setX(k, 0); idx.needsUpdate = true; }

  const callsAfter = draw();
  const batchedAfter = b?.batched ?? 0;
  let callsRefresh = callsAfter, batchedRefresh = batchedAfter;
  if (doRefresh && b) { b.refresh(); callsRefresh = draw(); batchedRefresh = b.batched; }
  const rc = new THREE.Raycaster();
  rc.setFromCamera(new THREE.Vector2(0, 0), cam);
  const pick = rc.intersectObjects(scene.children, true)[0]?.object?.name ?? 'NONE';
  let callsUndo = callsRefresh, batchedUndo = batchedRefresh;
  if (doUndo && b) { b.undo(); callsUndo = draw(); batchedUndo = b.batched; }
  await new Promise(requestAnimationFrame);
  const backend = renderer.backend ? (renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2') : 'WebGLRenderer';
  if (b && !doUndo) b.undo();
  return { backend, callsPlain, callsBatched, batchedBefore, callsAfter, batchedAfter, callsRefresh, batchedRefresh, callsUndo, batchedUndo, pick };
};
window.READY = true;
</script></body>`);

      const p = await browser.newPage({ viewport: { width: 320, height: 240 } });
      const logs = [];
      p.on('pageerror', (e) => logs.push(e.message));
      await p.goto(`http://127.0.0.1:${server.address().port}/game/ours/${basename(dir)}/${tag}.html`);
      await p.waitForFunction(() => window.READY, null, { timeout: 30000 });

      for (const shared of [true, false]) {
        for (const action of ['static', 'range', 'position', 'index']) {
          const refMeta = await p.evaluate((o) => window.runCase(o), { shared, useBatch: false, action, doRefresh: false, doUndo: false });
          const refIm = decode(await p.screenshot());
          // 1. Immediate next-frame visual parity (before refresh)
          const nextMeta = await p.evaluate((o) => window.runCase(o), { shared, useBatch: true, action, doRefresh: false, doUndo: false });
          const nextIm = decode(await p.screenshot());
          const diffNext = apart(refIm, nextIm);
          assert.equal(nextMeta.batchedBefore, 5, `${tag} shared=${shared} ${action}: initial static scene batched`);
          assert.ok(nextMeta.callsBatched < nextMeta.callsPlain, `${tag} shared=${shared} ${action}: draw calls must drop (${nextMeta.callsPlain}->${nextMeta.callsBatched})`);
          assert.ok(diffNext.share < 0.05, `${tag} shared=${shared} ${action} next-frame: visual mismatch ${diffNext.share}% (max ${diffNext.most})`);
          assert.equal(nextMeta.pick, refMeta.pick, `${tag} shared=${shared} ${action} next-frame: raycast pick matches unbatched`);
          // 2. Post-refresh visual parity (for mutated cases)
          let diffRef = diffNext, refCalls = nextMeta.callsAfter, refBatched = nextMeta.batchedAfter;
          if (action !== 'static') {
            const postMeta = await p.evaluate((o) => window.runCase(o), { shared, useBatch: true, action, doRefresh: true, doUndo: false });
            const postIm = decode(await p.screenshot());
            diffRef = apart(refIm, postIm);
            refCalls = postMeta.callsRefresh;
            refBatched = postMeta.batchedRefresh;
            assert.ok(diffRef.share < 0.05, `${tag} shared=${shared} ${action} refresh: visual mismatch ${diffRef.share}% (max ${diffRef.most})`);
            assert.equal(postMeta.pick, refMeta.pick, `${tag} shared=${shared} ${action} refresh: raycast pick matches unbatched`);
          }
          t.diagnostic(`${refMeta.backend} shared=${shared} ${action}: calls ${nextMeta.callsPlain}->${nextMeta.callsBatched}->${nextMeta.callsAfter}(ref=${refCalls}) batched ${nextMeta.batchedBefore}->${nextMeta.batchedAfter}->${refBatched} pick=${nextMeta.pick} diffNext=${diffNext.share}%(max ${diffNext.most}) diffRef=${diffRef.share}%(max ${diffRef.most})`);
        }
        // Also verify undo pixel parity & draw-call restoration
        const undoRef = await p.evaluate((o) => window.runCase(o), { shared, useBatch: false, action: 'static', doRefresh: false, doUndo: false });
        const undoRefIm = decode(await p.screenshot());
        const undoBat = await p.evaluate((o) => window.runCase(o), { shared, useBatch: true, action: 'static', doRefresh: false, doUndo: true });
        const undoBatIm = decode(await p.screenshot());
        assert.equal(undoBat.batchedUndo, 0);
        assert.equal(undoBat.callsUndo, undoRef.callsPlain);
        assert.equal(apart(undoRefIm, undoBatIm).most, 0, `${tag} shared=${shared}: undo must match unbatched pixel-for-pixel`);
      }
      assert.deepEqual(logs, []);
      await p.close();
    }
  } finally {
    try {
      if (browser) await browser.close();
    } finally {
      server?.close();
      server?.closeAllConnections();
      for (const f of readdirSync(dir)) unlinkSync(join(dir, f));
      rmdirSync(dir);
    }
  }
});

test('refresh keeps a renamed vertex attribute separate until the original layout is restored', () => {
  const scene = new THREE.Scene(), m = nodeMat();
  const meshes = Array.from({ length: 5 }, (_, i) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(), m);
    o.position.x = i * 2;
    scene.add(o);
    return o;
  });
  const b = createBatch(scene), changed = meshes[0], g = changed.geometry;
  try {
    assert.equal(b.batched, 5);
    const uv = g.getAttribute('uv');
    g.deleteAttribute('uv');
    g.setAttribute('uv1', uv); // same attribute instance, data and version, different shader input
    scene.updateMatrixWorld(true);
    assert.equal(b.batched, 4);
    b.refresh();
    scene.updateMatrixWorld(true);
    assert.equal(b.batched, 4, 'refresh must not reuse the shape key for uv when this mesh has uv1');
    assert.ok(!Object.hasOwn(changed, 'intersectsFrustum'));
    g.deleteAttribute('uv1');
    g.setAttribute('uv', uv);
    b.refresh();
    assert.equal(b.batched, 5);
  } finally {
    b.undo();
    for (const o of meshes) o.geometry.dispose();
    m.dispose();
  }
});
