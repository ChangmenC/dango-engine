// Original deterministic scene: "陶坊庭院 (Sunlit Courtyard)"
// Uses one Three.js Scene, one Camera, deterministic PRNG seed 202607, and real dango-engine/parts surfaces + plain Three.js materials.
import * as THREE from 'three/webgpu';

export const SEED = 202607;
export const ACCENT_COLORS = ['#d94b68', '#2a8f7b', '#3b73c8', '#d48628'];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export async function buildCourtyard(renderer, parts) {
  const rand = mulberry32(SEED);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#d7e6f2');
  scene.fog = new THREE.Fog('#d7e6f2', 26, 62);

  const camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.2, 120);
  // Slightly offset look target toward +X so desktop right-hand panel never covers the focal courtyard dais
  const setCameraForViewport = (w, h) => {
    camera.aspect = w / Math.max(h, 1);
    if (w >= 760 && h >= 480) {
      camera.fov = 44;
      camera.position.set(-1.1, 7.6, 15.8);
      camera.lookAt(1.35, 1.35, 0.8);
    } else if (w < 760) {
      camera.fov = 52;
      camera.position.set(0, 9.6, 20.6);
      camera.lookAt(0, -1.6, 2.2);
    } else {
      camera.fov = 48;
      camera.position.set(-0.9, 7.8, 16.4);
      camera.lookAt(1.6, 1.1, 1.0);
    }
    camera.updateProjectionMatrix();
  };
  setCameraForViewport(window.innerWidth, window.innerHeight);

  // Sunlit afternoon three-point courtyard lighting
  const sun = new THREE.DirectionalLight('#fff1d8', 2.85);
  sun.position.set(11.5, 18.5, 10.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 2, far: 54 });
  sun.shadow.normalBias = 0.045;
  sun.shadow.bias = -0.0003;
  scene.add(sun);

  const hemi = new THREE.HemisphereLight('#d2e8ff', '#8b6d54', 1.1);
  scene.add(hemi);

  const rim = new THREE.DirectionalLight('#b7d5f6', 0.45);
  rim.position.set(-11, 7.5, -13);
  scene.add(rim);

  // Shared materials: both procedural TSL surfaces (BatchedMesh path) and standard Three.js materials (InstancedMesh path)
  const [floorMat, plasterMat, brickMat, woodMat, stoneMat, goldMat] = await Promise.all([
    parts.surface('tiles', { renderer, world: true }),
    parts.surface('plaster', { renderer, world: true }),
    parts.surface('brick', { renderer }),
    parts.surface('wood', { renderer }),
    parts.surface('stone', { renderer }),
    parts.surface('gold', { renderer }),
  ]);
  const paverMat = new THREE.MeshStandardMaterial({ color: '#4d5f6e', roughness: 0.66, metalness: 0.08 });
  const coreMat = new THREE.MeshStandardMaterial({ color: '#1ea97c', roughness: 0.24, metalness: 0.16, emissive: '#083a2a', emissiveIntensity: 0.45 });
  const lanternMat = new THREE.MeshStandardMaterial({ color: '#ffe5a8', emissive: '#ff9e42', emissiveIntensity: 1.1, roughness: 0.35 });
  const ownedGeos = [];
  const ownedMats = [paverMat, coreMat, lanternMat];
  const trackGeo = (g) => { ownedGeos.push(g); return g; };

  // Architectural courtyard base (depth anchors: floor, foreground dais, rear garden wall)
  const arch = new THREE.Group();
  arch.name = 'courtyard-architecture';
  scene.add(arch);

  const addArch = (geo, mat, x, y, z) => {
    const m = new THREE.Mesh(trackGeo(geo), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    m.userData.selectable = false;
    arch.add(m);
    return m;
  };
  const floor = addArch(new THREE.BoxGeometry(36, 0.8, 32), floorMat, 0, -0.4, -2);
  floor.castShadow = false;
  addArch(new THREE.BoxGeometry(12.2, 0.36, 4.6), plasterMat, 0, 0.18, 5.5);
  addArch(new THREE.BoxGeometry(28, 3.6, 0.7), plasterMat, 0, 1.8, -11.8);
  addArch(new THREE.BoxGeometry(0.7, 2.8, 20), plasterMat, -13.6, 1.4, -1.8);
  addArch(new THREE.BoxGeometry(0.7, 2.8, 20), plasterMat, 13.6, 1.4, -1.8);

  const selectables = [];
  const byId = new Map();
  const register = (mesh, id, label, group, surfaceKind = null) => {
    mesh.name = id;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.userData.labId = id;
    mesh.userData.labLabel = label;
    mesh.userData.labGroup = group;
    mesh.userData.surfaceKind = surfaceKind;
    mesh.userData.selectable = true;
    mesh.userData.initPos = mesh.position.clone();
    mesh.userData.initRot = mesh.rotation.clone();
    mesh.userData.initScale = mesh.scale.clone();
    mesh.userData.initMat = mesh.material;
    mesh.userData.colorIdx = -1;
    selectables.push(mesh);
    byId.set(id, mesh);
    return mesh;
  };

  // Group 1: 48 brick courtyard colonnade pillars (midground & background depth) -> BatchedMesh
  const pillarGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.34, 3.1, 14));
  const pillars = [];
  for (let i = 0; i < 48; i++) {
    const mesh = new THREE.Mesh(pillarGeo, brickMat);
    if (i < 16) {
      const col = i % 2 === 0 ? -9.6 - (i % 4 === 0 ? 0 : 1.8) : 9.6 + (i % 4 === 1 ? 0 : 1.8);
      const row = Math.floor(i / 2);
      mesh.position.set(col, 1.55, -8.8 + row * 2.25);
    } else if (i < 32) {
      const k = i - 16;
      mesh.position.set(-10.5 + k * 1.4, 1.55, -9.6);
    } else {
      const k = i - 32;
      const side = k < 8 ? -1 : 1;
      const idx = k % 8;
      mesh.position.set(side * (6.2 + (idx % 2) * 1.6), 1.55, -6.2 + Math.floor(idx / 2) * 3.1);
    }
    mesh.scale.set(1, 0.85 + (rand() * 0.3), 1);
    mesh.position.y = 1.55 * mesh.scale.y;
    scene.add(mesh);
    pillars.push(register(mesh, `pillar-${i}`, `红砖廊柱 #${i + 1}`, 'brick-pillars', 'brick'));
  }

  // Group 2: 64 ceramic gold kiln vessels (midground terraced gallery) -> InstancedMesh
  const vesselGeo = trackGeo(new THREE.SphereGeometry(0.32, 16, 12));
  const vessels = [];
  for (let i = 0; i < 64; i++) {
    const mesh = new THREE.Mesh(vesselGeo, goldMat);
    const col = i % 8;
    const row = Math.floor(i / 8);
    const x = -5.4 + col * 1.54 + (rand() - 0.5) * 0.16;
    const z = -6.8 + row * 1.32 + (rand() - 0.5) * 0.14;
    const s = 0.82 + rand() * 0.36;
    mesh.scale.set(s, s * (0.9 + rand() * 0.25), s);
    mesh.position.set(x, 0.32 * mesh.scale.y, z);
    scene.add(mesh);
    vessels.push(register(mesh, `vessel-${i}`, `金釉陶球 #${i + 1}`, 'gold-vessels', null));
  }

  // Group 3: 56 cedar workshop crates (wood grain surface -> BatchedMesh)
  const crateGeo = trackGeo(new THREE.BoxGeometry(0.74, 0.56, 0.74));
  const crates = [];
  for (let i = 0; i < 56; i++) {
    const mesh = new THREE.Mesh(crateGeo, woodMat);
    const side = i < 28 ? -1 : 1;
    const local = i % 28;
    const layer = local >= 18 ? 1 : 0;
    const idx = layer === 0 ? local : local - 18;
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const x = side * (6.6 + col * 0.92 + (rand() - 0.5) * 0.08);
    const z = -3.8 + row * 1.05 + (rand() - 0.5) * 0.08;
    mesh.position.set(x, 0.28 + layer * 0.565, z);
    mesh.rotation.y = (rand() - 0.5) * 0.28;
    scene.add(mesh);
    crates.push(register(mesh, `crate-${i}`, `杉木陶箱 #${i + 1}`, 'wood-crates', 'wood'));
  }

  // Group 4: 48 slate stepping pavers (plain Three.js MeshStandardMaterial -> InstancedMesh)
  const paverGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.12, 0.92));
  const pavers = [];
  for (let i = 0; i < 48; i++) {
    const mesh = new THREE.Mesh(paverGeo, paverMat);
    const col = i % 6;
    const row = Math.floor(i / 6);
    mesh.position.set(-4.2 + col * 1.68, 0.06, -5.8 + row * 1.38);
    scene.add(mesh);
    pavers.push(register(mesh, `paver-${i}`, `青石步道 #${i + 1}`, 'slate-pavers', null));
  }

  // Group 5 (K26 Showcase): 8 foreground stone plinths sharing ONE BoxGeometry + stone NodeMaterial (BatchedMesh)
  const k26Geo = trackGeo(new THREE.BoxGeometry(1.06, 0.98, 1.06, 1, 1, 1));
  const k26InitPos = new Float32Array(k26Geo.attributes.position.array);
  const k26InitCount = k26Geo.index ? k26Geo.index.count : k26Geo.attributes.position.count;
  const k26Meshes = [];
  const k26Cores = [];
  for (let i = 0; i < 8; i++) {
    const x = -4.55 + i * 1.30;
    const z = 5.45 + Math.cos((i - 3.5) * 0.32) * 0.45;
    const mesh = new THREE.Mesh(k26Geo, stoneMat);
    mesh.position.set(x, 0.36 + 0.49, z);
    scene.add(mesh);
    k26Meshes.push(register(mesh, `k26-${i}`, `K26 共享石座 #${i + 1}`, 'k26-stone', 'stone'));

    // Hidden emerald core inside/behind the plinth: revealed when drawRange trims faces or vertices deform
    if (i < 3) {
      const core = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.28, 14, 12)), coreMat);
      core.position.set(x, 0.85, z);
      core.userData.batch = false;
      core.userData.selectable = false;
      scene.add(core);
      k26Cores.push(core);
    }
  }

  // Dynamic moving accent lanterns (explicitly unbatched, deterministic animation driven by simTime)
  const lanternGeo = trackGeo(new THREE.OctahedronGeometry(0.32, 1));
  const lanterns = [-3.6, 3.6].map((x, idx) => {
    const m = new THREE.Mesh(lanternGeo, lanternMat);
    m.position.set(x, 3.6, 2.2);
    m.castShadow = false;
    m.userData.batch = false;
    m.userData.selectable = false;
    m.userData.baseX = x;
    m.userData.phase = idx * Math.PI;
    scene.add(m);
    return m;
  });

  // Selection wireframe highlight (never batched, never intercepts raycasts)
  const highlightGeo = trackGeo(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)));
  const highlightMat = new THREE.LineBasicMaterial({ color: '#ff527a', depthTest: true });
  ownedMats.push(highlightMat);
  const highlight = new THREE.LineSegments(highlightGeo, highlightMat);
  highlight.visible = false;
  highlight.renderOrder = 999;
  highlight.userData.batch = false;
  highlight.userData.selectable = false;
  highlight.raycast = () => {};
  scene.add(highlight);

  const tmpBox = new THREE.Box3();
  const tmpSize = new THREE.Vector3();
  const tmpCenter = new THREE.Vector3();
  function updateHighlight(target) {
    if (!target) {
      highlight.visible = false;
      return;
    }
    target.updateWorldMatrix(true, false);
    tmpBox.setFromObject(target);
    tmpBox.getSize(tmpSize);
    tmpBox.getCenter(tmpCenter);
    highlight.position.copy(tmpCenter);
    highlight.scale.set(
      Math.max(tmpSize.x + 0.08, 0.2),
      Math.max(tmpSize.y + 0.08, 0.2),
      Math.max(tmpSize.z + 0.08, 0.2),
    );
    highlight.visible = true;
  }

  function updateMotion(simTime) {
    for (const l of lanterns) {
      l.position.y = 3.55 + Math.sin(simTime * 1.5 + l.userData.phase) * 0.26;
      l.rotation.y = simTime * 0.7 + l.userData.phase;
    }
  }
  updateMotion(0);

  function countMeshes() {
    let n = 0;
    scene.traverse((o) => {
      if (o.isMesh && !o.userData.dangoBatch && !o.parent?.userData?.dangoBatch) n++;
    });
    return n;
  }

  function disposeScene() {
    for (const g of ownedGeos) g.dispose();
    for (const m of ownedMats) m.dispose();
  }

  return {
    scene,
    camera,
    setCameraForViewport,
    selectables,
    byId,
    groups: { pillars, vessels, crates, pavers, k26Meshes },
    k26Geo,
    k26InitPos,
    k26InitCount,
    k26Meshes,
    k26Cores,
    lanterns,
    highlight,
    updateHighlight,
    updateMotion,
    countMeshes,
    disposeScene,
  };
}
