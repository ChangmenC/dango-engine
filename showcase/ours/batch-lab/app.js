import * as THREE from 'three/webgpu';
import * as parts from 'dango-engine/parts';
import { ACCENT_COLORS, SEED, buildCourtyard } from './scene.js';

const $ = (id) => document.getElementById(id);
const WARMUP_FRAMES = 20;
const MAX_SAMPLES = 90;

const params = new URLSearchParams(location.search);
const forceWebGL = params.get('backend') === 'webgl';
const fixedAntialias = params.get('aa') !== '0';

const canvas = $('stage');
const errBanner = $('error-banner');
const statusMsg = $('status-msg');

function showError(msg) {
  errBanner.style.display = 'block';
  errBanner.textContent = `渲染初始化失败：${msg}`;
}

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
  return sorted[idx];
}

async function boot() {
  const renderer = new THREE.WebGPURenderer({
    canvas,
    antialias: fixedAntialias,
    forceWebGL,
  });
  await renderer.init();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const isWebGPU = Boolean(renderer.backend?.isWebGPUBackend);
  const backendName = isWebGPU ? 'WebGPU' : 'WebGL2 回退';
  $('badge-backend').textContent = backendName;
  $('badge-backend').className = `tag ${isWebGPU ? 'ok' : 'warn'}`;

  const world = await buildCourtyard(renderer, parts);
  const { scene, camera, selectables, byId, k26Geo, k26InitPos, k26InitCount, k26Meshes } = world;
  const totalStaticMeshes = world.countMeshes();

  // State
  let mode = 'batched'; // 'batched' | 'plain'
  let frozen = false;
  let simTime = 0;
  let lastRafTs = 0;
  let rafId = 0;
  let disposed = false;
  let batchApi = null;
  let selected = null;
  let undoStack = [];
  let clonedMats = new Set();
  let lastPlainCalls = null;
  let lastBatchedCalls = null;
  let lastStats = { calls: 0, triangles: 0, batched: 0, groups: 0 };

  // Timing window (cleared on every mode switch, warm up WARMUP_FRAMES first)
  let warmupLeft = WARMUP_FRAMES;
  let rafSamples = [];
  let cpuSamples = [];
  let uiFrameCounter = 0;

  // K26 state
  const k26State = {
    drawRangeCut: false,
    vertexDeformed: false,
    evictedOnChange: 0,
    lastAction: '初始完整几何（8/8 共同合批于 BatchedMesh）',
  };

  function setStatus(text) {
    statusMsg.textContent = text;
  }

  function resetTimingWindow() {
    warmupLeft = WARMUP_FRAMES;
    rafSamples = [];
    cpuSamples = [];
    lastRafTs = 0;
    $('m-raf').textContent = `预热中 (${WARMUP_FRAMES})`;
    $('m-cpu').textContent = '--';
    $('m-samples').textContent = '0';
  }

  function countActiveK26Batched() {
    if (!batchApi || mode !== 'batched') return 0;
    let n = 0;
    for (const m of k26Meshes) {
      if (Object.hasOwn(m, 'intersectsFrustum')) n++;
    }
    return n;
  }

  function updateK26UI() {
    const inBatch = countActiveK26Batched();
    const evicted = mode === 'batched' ? (k26Meshes.length - inBatch) : 0;
    const badge = $('k26-badge');
    if (mode !== 'batched') {
      badge.textContent = '当前未合批';
      badge.className = 'tag';
    } else if (inBatch === k26Meshes.length) {
      badge.textContent = `${inBatch}/${k26Meshes.length} 在批`;
      badge.className = 'tag ok';
    } else {
      badge.textContent = `${inBatch}/${k26Meshes.length} 在批 · 退批 ${evicted}`;
      badge.className = 'tag warn';
    }
    const rangeTxt = k26State.drawRangeCut ? `drawRange(${k26Geo.drawRange.start},${k26Geo.drawRange.count})` : `完整(${k26InitCount})`;
    const vertTxt = k26State.vertexDeformed ? '已抬高顶点' : '原始顶点';
    $('k26-info').textContent = `${k26State.lastAction}｜几何：${rangeTxt} / ${vertTxt}｜同组 8 块：在批 ${inBatch}、退批 ${evicted}（最近变更当帧退批 ${k26State.evictedOnChange}）｜当前调用 ${lastStats.calls}`;
  }

  function updateSelectionUI() {
    const hasSel = Boolean(selected);
    $('btn-recolor').disabled = !hasSel;
    $('btn-move').disabled = !hasSel;
    $('btn-undo').disabled = undoStack.length === 0;
    if (!hasSel) {
      $('sel-badge').textContent = '未选中';
      $('sel-badge').className = 'tag';
      $('sel-info').textContent = '点击或轻触场景中的柱子、金器、木箱、石板或前景石座';
      return;
    }
    $('sel-badge').textContent = selected.userData.labId;
    $('sel-badge').className = 'tag ok';
    const inBatch = Object.hasOwn(selected, 'intersectsFrustum') ? '在批中' : '独立绘制';
    const p = selected.position;
    $('sel-info').textContent = `${selected.userData.labLabel}（ID: ${selected.userData.labId} · ${inBatch}）位置 (${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)})`;
  }

  function updateMetricsUI() {
    const { calls, triangles, batched, groups } = lastStats;
    $('top-dc').textContent = String(calls);
    $('top-dc-pill').className = `hero-stat ${mode} num`;
    if (lastPlainCalls && lastBatchedCalls && mode === 'batched' && lastPlainCalls > lastBatchedCalls) {
      const pct = Math.round((1 - lastBatchedCalls / lastPlainCalls) * 100);
      $('top-delta').textContent = `较原生少 ${pct}%`;
    } else if (mode === 'plain') {
      $('top-delta').textContent = '未合批基线';
    } else {
      $('top-delta').textContent = '';
    }
    $('m-calls').textContent = String(calls);
    $('m-batched').textContent = `${batched}/${totalStaticMeshes} · ${groups}组`;
    $('m-tris').textContent = triangles.toLocaleString('zh-CN');
    $('m-res').textContent = `${canvas.width}×${canvas.height}`;
    $('m-samples').textContent = String(rafSamples.length);

    if (warmupLeft > 0) {
      $('m-raf').textContent = `预热中 (${warmupLeft})`;
      $('m-cpu').textContent = '--';
    } else if (rafSamples.length >= 3) {
      const sRaf = [...rafSamples].sort((a, b) => a - b);
      const sCpu = [...cpuSamples].sort((a, b) => a - b);
      $('m-raf').textContent = `${percentile(sRaf, 0.5).toFixed(1)} / ${percentile(sRaf, 0.95).toFixed(1)} ms`;
      $('m-cpu').textContent = `${percentile(sCpu, 0.5).toFixed(2)} ms`;
    }
    $('btn-plain').setAttribute('aria-pressed', String(mode === 'plain'));
    $('btn-batched').setAttribute('aria-pressed', String(mode === 'batched'));
    $('btn-freeze').setAttribute('aria-pressed', String(frozen));
    $('btn-freeze').className = frozen ? 'good' : '';
    updateSelectionUI();
    updateK26UI();
  }

  function renderOnce(recordSample = false, rafDt = null) {
    renderer.info.autoReset = false;
    renderer.info.reset();
    const t0 = performance.now();
    renderer.render(scene, camera);
    const cpuMs = performance.now() - t0;

    const info = renderer.info.render;
    const calls = info.drawCalls ?? info.calls ?? 0;
    const triangles = info.triangles ?? 0;
    const batched = mode === 'batched' && batchApi ? batchApi.batched : 0;
    const groups = mode === 'batched' && batchApi ? batchApi.groups : 0;
    lastStats = { calls, triangles, batched, groups };
    if (mode === 'plain') lastPlainCalls = calls;
    if (mode === 'batched' && !k26State.drawRangeCut && !k26State.vertexDeformed) lastBatchedCalls = calls;

    if (recordSample && rafDt !== null && rafDt > 0 && rafDt < 500) {
      if (warmupLeft > 0) {
        warmupLeft--;
      } else {
        rafSamples.push(rafDt);
        cpuSamples.push(cpuMs);
        if (rafSamples.length > MAX_SAMPLES) {
          rafSamples.shift();
          cpuSamples.shift();
        }
      }
    }
    return lastStats;
  }

  async function setMode(nextMode) {
    if (nextMode !== 'batched' && nextMode !== 'plain') return;
    if (nextMode === 'batched') {
      if (!batchApi) batchApi = await parts.batch(scene);
      else batchApi.refresh();
    } else {
      batchApi?.undo();
    }
    mode = nextMode;
    resetTimingWindow();
    renderOnce(false);
    updateMetricsUI();
    setStatus(mode === 'batched' ? `已切换：团子自动合批（${batchApi.report}）` : '已切换：原生未合批（逐 Mesh 绘制）');
  }

  function selectMesh(mesh) {
    selected = mesh && mesh.userData?.selectable ? mesh : null;
    world.updateHighlight(selected);
    updateSelectionUI();
    renderOnce(false);
  }

  async function recolorSelected() {
    if (!selected) return;
    const prevMat = selected.material;
    const prevIdx = selected.userData.colorIdx ?? -1;
    const nextIdx = (prevIdx + 1) % ACCENT_COLORS.length;
    const hex = ACCENT_COLORS[nextIdx];
    let nextMat;
    let ownsMat = false;

    // Never mutate shared material in place: either request distinct tinted surface or clone single mesh's material
    if (selected.userData.surfaceKind) {
      nextMat = await parts.surface(selected.userData.surfaceKind, { renderer, color: hex });
    } else {
      nextMat = prevMat.clone();
      nextMat.color.set(hex);
      clonedMats.add(nextMat);
      ownsMat = true;
    }

    selected.material = nextMat;
    selected.userData.colorIdx = nextIdx;
    undoStack.push({ type: 'recolor', mesh: selected, prevMat, prevIdx, createdMat: ownsMat ? nextMat : null });
    renderOnce(false);
    updateMetricsUI();
    setStatus(`已修改单体 ${selected.userData.labId} 颜色为 ${hex}（未改动同组共用材质）`);
  }

  function moveSelected() {
    if (!selected) return;
    const prevPos = selected.position.clone();
    selected.position.y += 0.72;
    selected.position.z += 0.24;
    world.updateHighlight(selected);
    undoStack.push({ type: 'move', mesh: selected, prevPos });
    renderOnce(false);
    updateMetricsUI();
    setStatus(`已移动单体 ${selected.userData.labId}（合批自动将其移出静态批以保持画面一致）`);
  }

  function undoLast() {
    const op = undoStack.pop();
    if (!op) return;
    if (op.type === 'recolor') {
      op.mesh.material = op.prevMat;
      op.mesh.userData.colorIdx = op.prevIdx;
      if (op.createdMat && clonedMats.has(op.createdMat)) {
        op.createdMat.dispose();
        clonedMats.delete(op.createdMat);
      }
    } else if (op.type === 'move') {
      op.mesh.position.copy(op.prevPos);
    }
    if (selected === op.mesh) world.updateHighlight(selected);
    if (mode === 'batched' && batchApi) batchApi.refresh();
    renderOnce(false);
    updateMetricsUI();
    setStatus(`已撤销 ${op.mesh.userData.labId} 的上一步操作`);
  }

  function restoreK26Geometry(andRefresh = false) {
    k26Geo.setDrawRange(0, Infinity);
    const pos = k26Geo.attributes.position;
    pos.array.set(k26InitPos);
    pos.needsUpdate = true;
    k26Geo.computeBoundingBox();
    k26Geo.computeBoundingSphere();
    k26State.drawRangeCut = false;
    k26State.vertexDeformed = false;
    k26State.evictedOnChange = 0;
    if (andRefresh && mode === 'batched' && batchApi) {
      batchApi.refresh();
      k26State.lastAction = '已恢复完整几何并执行 refresh()，8 块石座重新合批';
    } else {
      k26State.lastAction = '已恢复完整几何（点击 refresh() 可重新合批）';
    }
    if (selected) world.updateHighlight(selected);
    renderOnce(false);
    updateMetricsUI();
  }

  async function resetScene() {
    undoStack = [];
    for (const m of selectables) {
      m.position.copy(m.userData.initPos);
      m.rotation.copy(m.userData.initRot);
      m.scale.copy(m.userData.initScale);
      m.material = m.userData.initMat;
      m.userData.colorIdx = -1;
    }
    for (const m of clonedMats) m.dispose();
    clonedMats.clear();
    restoreK26Geometry(false);
    selectMesh(null);
    simTime = 0;
    world.updateMotion(0);
    // Recreate batch instance so restless set is cleared cleanly on reset
    batchApi?.undo();
    batchApi = null;
    if (mode === 'batched') batchApi = await parts.batch(scene);
    resetTimingWindow();
    renderOnce(false);
    updateMetricsUI();
    setStatus('场景已重置到种子 202607 初始状态');
  }

  function applyK26DrawRange() {
    const beforeIn = countActiveK26Batched();
    k26Geo.setDrawRange(6, 6);
    k26State.drawRangeCut = true;
    renderOnce(false);
    const afterIn = countActiveK26Batched();
    k26State.evictedOnChange = Math.max(0, beforeIn - afterIn);
    k26State.lastAction = '已修改共享几何 drawRange(6, 6)（当帧退批，露出内部翠绿核心）';
    updateMetricsUI();
    setStatus(`K26 drawRange(6, 6)：当帧退批 ${k26State.evictedOnChange} 块石座，当前调用 ${lastStats.calls}`);
  }

  function applyK26VertexUpdate() {
    const beforeIn = countActiveK26Batched();
    const pos = k26Geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) pos.setY(i, k26InitPos[i * 3 + 1] + 0.65);
    }
    pos.needsUpdate = true;
    k26Geo.computeBoundingBox();
    k26Geo.computeBoundingSphere();
    k26State.vertexDeformed = true;
    renderOnce(false);
    const afterIn = countActiveK26Batched();
    k26State.evictedOnChange = Math.max(0, beforeIn - afterIn);
    k26State.lastAction = '已原地修改共享几何顶点 Y (+0.65m)（当帧退批，保证 BatchedMesh 不留旧副本）';
    if (selected) world.updateHighlight(selected);
    updateMetricsUI();
    setStatus(`K26 顶点更新：当帧退批 ${k26State.evictedOnChange} 块石座，当前调用 ${lastStats.calls}`);
  }

  function runK26Refresh() {
    if (mode !== 'batched' || !batchApi) {
      setStatus('当前为原生未合批模式，请先切到「团子合批」再 refresh()');
      return;
    }
    batchApi.refresh();
    renderOnce(false);
    const inBatch = countActiveK26Batched();
    k26State.lastAction = k26State.drawRangeCut
      ? `refresh() 后因局部 drawRange 仍保持独立绘制（${inBatch}/8 在批，避免节点材质错误截断）`
      : `refresh() 已重新合批新几何（${inBatch}/8 在批）`;
    updateMetricsUI();
    setStatus(k26State.lastAction);
  }

  // Same-frame pixel diff via offscreen RenderTarget (excluded from timing window!)
  async function measurePixelDiff() {
    const prevFrozen = frozen;
    const prevMode = mode;
    const prevHighlight = world.highlight.visible;
    frozen = true;
    world.highlight.visible = false;
    const w = 320;
    const h = 180;
    const rt = new THREE.RenderTarget(w, h);
    const prevTarget = renderer.getRenderTarget();
    try {
      const snap = async (m) => {
        if (m === 'batched') {
          if (!batchApi) batchApi = await parts.batch(scene);
          else batchApi.refresh();
        } else {
          batchApi?.undo();
        }
        renderer.setRenderTarget(rt);
        renderer.render(scene, camera);
        const raw = await renderer.readRenderTargetPixelsAsync(rt, 0, 0, w, h);
        return new Uint8Array(raw.buffer ? raw : raw);
      };
      const pxPlain = await snap('plain');
      const pxBatched = await snap('batched');
      let diffCount = 0;
      let maxDiff = 0;
      const total = w * h;
      for (let i = 0; i < pxPlain.length; i += 4) {
        const d = Math.abs(pxPlain[i] - pxBatched[i])
          + Math.abs(pxPlain[i + 1] - pxBatched[i + 1])
          + Math.abs(pxPlain[i + 2] - pxBatched[i + 2]);
        if (d > 12) diffCount++;
        if (d > maxDiff) maxDiff = d;
      }
      const share = (diffCount / total) * 100;
      $('diff-out').textContent = `同帧像素差：${share.toFixed(3)}%（最大 ${maxDiff}/765，阈值 <0.05%，不计入帧耗时）`;
      return { share, maxDiff, width: w, height: h };
    } finally {
      renderer.setRenderTarget(prevTarget);
      rt.dispose();
      if (prevMode === 'plain') batchApi?.undo();
      else if (batchApi) batchApi.refresh();
      mode = prevMode;
      world.highlight.visible = prevHighlight;
      frozen = prevFrozen;
      resetTimingWindow();
      renderOnce(false);
      updateMetricsUI();
    }
  }

  // Pointer picking (supports mouse & touch, ignores UI clicks)
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const onPointerDown = (ev) => {
    if (ev.target !== canvas) return;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(scene.children, true);
    const hit = hits.find((h) => h.object.userData?.selectable);
    if (hit) {
      selectMesh(hit.object);
      setStatus(`已选中 ${hit.object.userData.labId}（${hit.object.userData.labLabel}）`);
    } else {
      selectMesh(null);
    }
  };

  const onResize = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    world.setCameraForViewport(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h, false);
    resetTimingWindow();
    renderOnce(false);
    updateMetricsUI();
  };

  // Wire real DOM buttons
  const bind = (el, type, fn) => {
    el.addEventListener(type, fn);
    listeners.push([el, type, fn]);
  };
  const listeners = [];
  bind(canvas, 'pointerdown', onPointerDown);
  bind(window, 'resize', onResize);
  bind($('btn-plain'), 'click', () => setMode('plain'));
  bind($('btn-batched'), 'click', () => setMode('batched'));
  bind($('btn-freeze'), 'click', () => {
    frozen = !frozen;
    updateMetricsUI();
    setStatus(frozen ? '已冻结当前帧时钟（画面静止，便于对照）' : '已恢复时钟动画');
  });
  bind($('btn-diff'), 'click', () => { measurePixelDiff(); });
  bind($('btn-recolor'), 'click', () => { recolorSelected(); });
  bind($('btn-move'), 'click', () => { moveSelected(); });
  bind($('btn-undo'), 'click', () => { undoLast(); });
  bind($('btn-reset'), 'click', () => { resetScene(); });
  bind($('btn-k26-range'), 'click', () => { applyK26DrawRange(); });
  bind($('btn-k26-vertex'), 'click', () => { applyK26VertexUpdate(); });
  bind($('btn-k26-refresh'), 'click', () => { runK26Refresh(); });
  bind($('btn-k26-restore'), 'click', () => { restoreK26Geometry(true); });
  bind($('btn-drawer'), 'click', () => {
    const collapsed = $('panel').classList.toggle('collapsed');
    $('btn-drawer').setAttribute('aria-expanded', String(!collapsed));
    $('btn-drawer').textContent = collapsed ? '展开面板' : '收起面板';
  });

  // Initial measurement: measure plain baseline once, then switch to batched so user sees immediate reduction
  await setMode('plain');
  await setMode('batched');

  // Single rAF loop
  let activeLoops = 1;
  function frame(ts) {
    if (disposed) return;
    rafId = requestAnimationFrame(frame);
    const dt = lastRafTs ? (ts - lastRafTs) : 0;
    lastRafTs = ts;
    if (!frozen && dt > 0 && dt < 200) {
      simTime += dt / 1000;
      world.updateMotion(simTime);
    }
    renderOnce(dt > 0, dt);
    uiFrameCounter++;
    if (uiFrameCounter % 6 === 0) updateMetricsUI();
  }
  rafId = requestAnimationFrame(frame);

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(rafId);
    activeLoops = 0;
    for (const [el, type, fn] of listeners) el.removeEventListener(type, fn);
    listeners.length = 0;
    batchApi?.undo();
    batchApi = null;
    for (const m of clonedMats) m.dispose();
    clonedMats.clear();
    world.disposeScene();
    renderer.dispose();
  }
  bind(window, 'beforeunload', dispose);

  // Helper for automated Playwright verification (real clicks project screen coords of any mesh by labId)
  function projectMeshScreen(id) {
    const m = byId.get(id);
    if (!m) return null;
    const v = new THREE.Vector3();
    m.updateWorldMatrix(true, false);
    v.setFromMatrixPosition(m.matrixWorld).project(camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  window.BATCH_LAB = {
    ready: true,
    seed: SEED,
    backendName,
    isWebGPU,
    getState: () => ({
      mode,
      frozen,
      simTime,
      selectedId: selected?.userData?.labId ?? null,
      undoDepth: undoStack.length,
      listenerCount: listeners.length,
      activeLoops,
      clonedMatCount: clonedMats.size,
      k26Batched: countActiveK26Batched(),
      k26DrawRange: { start: k26Geo.drawRange.start, count: k26Geo.drawRange.count },
      ...lastStats,
      plainCalls: lastPlainCalls,
      batchedCalls: lastBatchedCalls,
      report: batchApi?.report ?? '',
      samples: rafSamples.length,
      warmupLeft,
      canvasW: canvas.width,
      canvasH: canvas.height,
      geometries: renderer.info.memory?.geometries ?? null,
      textures: renderer.info.memory?.textures ?? null,
    }),
    projectMeshScreen,
    inspectMesh: (id) => {
      const m = byId.get(id);
      if (!m) return null;
      return {
        id,
        pos: m.position.toArray(),
        matUuid: m.material.uuid,
        initMatUuid: m.userData.initMat.uuid,
        colorHex: m.material.color ? `#${m.material.color.getHexString()}` : null,
        inBatch: Object.hasOwn(m, 'intersectsFrustum'),
      };
    },
    setMode,
    measurePixelDiff,
    renderOnce: () => renderOnce(false),
    dispose,
  };
}

boot().catch((e) => {
  showError(e?.message ?? String(e));
  console.error(e);
});
