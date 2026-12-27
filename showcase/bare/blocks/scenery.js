import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const FLOOR = { x: 7, w: 30, d: 12 }; // spans x -8..22, z -6..6, top at y = 0
export const SUN = new THREE.Vector3(-0.5, 1, 0.62).normalize();
const HORIZON = 0xd8effb;

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function skyDome(top = 0x3f9fe6, mid = 0x9ad7f7, low = HORIZON) {
  return new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
    uniforms: { top: { value: new THREE.Color(top) }, mid: { value: new THREE.Color(mid) }, low: { value: new THREE.Color(low) }, sun: { value: SUN } },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 top, mid, low, sun; varying vec3 d;
      void main(){ vec3 n = normalize(d); float h = n.y;
        vec3 c = mix(low, mid, smoothstep(-.12, .16, h)); c = mix(c, top, smoothstep(.1, .75, h));
        float s = max(dot(n, sun), 0.); c += vec3(1., .85, .6) * (pow(s, 12.) * .18 + pow(s, 900.) * 6.);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  }));
}

export function buildScenery(scene, renderer) {
  // Image-based light: a paler version of the sky so shadows stay neutral, with a warm ground bounce
  const envScene = new THREE.Scene(); envScene.add(skyDome(0xa3bfe0, 0xd3e2ee, 0xf6efe4));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 32), new THREE.MeshBasicMaterial({ color: 0xd9c9b0 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -12; envScene.add(ground);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0.02, 0.1, 400).texture; scene.environmentIntensity = 0.55;
  pmrem.dispose();

  const dome = skyDome(); dome.renderOrder = -1; scene.add(dome);
  scene.background = new THREE.Color(HORIZON);
  scene.fog = new THREE.Fog(HORIZON, 35, 130);

  const sun = new THREE.DirectionalLight(0xfff0d8, 2.7);
  sun.position.set(FLOOR.x, 0, 0).addScaledVector(SUN, 40); sun.target.position.set(FLOOR.x, 0, 0);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 1024);
  Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 11, bottom: -11, near: 5, far: 75 });
  sun.shadow.radius = 2; sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);

  // Play table: tiled top on a mint tray
  const px = 64;
  const tiles = canvasTexture(FLOOR.w * px, FLOOR.d * px, (g, w, h) => {
    for (let x = 0; x < FLOOR.w / 2; x++) for (let y = 0; y < FLOOR.d / 2; y++) {
      g.fillStyle = (x + y) % 2 ? '#f3e2c4' : '#ecd6b2'; g.fillRect(x * 2 * px, y * 2 * px, 2 * px, 2 * px);
    }
    g.strokeStyle = '#ffffff70'; g.lineWidth = 3;
    for (let x = 0; x <= w; x += 2 * px) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 2 * px) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.strokeStyle = '#4fb8a8'; g.lineWidth = 36; g.strokeRect(18, 18, w - 36, h - 36);
    const sx = (0 - FLOOR.x + FLOOR.w / 2) * px, sy = h / 2; // start mark
    g.strokeStyle = '#f0785f'; g.lineWidth = 9; g.beginPath(); g.arc(sx, sy, 62, 0, 7); g.stroke();
    g.fillStyle = '#f0785f'; for (const i of [0, 1, 2]) { const x = sx + 92 + i * 34; g.globalAlpha = 1 - i * .28; g.beginPath(); g.moveTo(x, sy - 20); g.lineTo(x + 20, sy); g.lineTo(x, sy + 20); g.fill(); }
    g.globalAlpha = 1;
  });
  const slab = new THREE.Mesh(new RoundedBoxGeometry(FLOOR.w, 0.9, FLOOR.d, 4, 0.1), new THREE.MeshStandardMaterial({ color: 0x4fb8a8, roughness: 0.6 }));
  slab.position.set(FLOOR.x, -0.455, 0); slab.receiveShadow = true;
  const top = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR.w - 0.16, FLOOR.d - 0.16), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.72 }));
  top.rotation.x = -Math.PI / 2; top.position.set(FLOOR.x, 0, 0); top.receiveShadow = true;
  const base = new THREE.Mesh(new RoundedBoxGeometry(FLOOR.w - 1.6, 1.4, FLOOR.d - 1.6, 4, 0.3), new THREE.MeshStandardMaterial({ color: 0x2f8583, roughness: 0.8 }));
  base.position.set(FLOOR.x, -1.5, 0);
  scene.add(slab, top, base);

  // Distant floating islands
  const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(77);
  const mat = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.95, flatShading: true });
  const grass = mat(0x8fcf74), rock = mat(0xb99a7c), leaf = mat(0x4fa56b), leaf2 = mat(0x74bb5f), trunk = mat(0x8a6246);
  for (const [x, y, z, r] of [[-20, -5, -34, 6], [8, -7, -46, 8], [33, -4, -38, 6.5], [56, -8, -52, 9], [-46, -7, -50, 8]]) {
    const isle = new THREE.Group(); isle.position.set(x, y, z);
    const a = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.92, 1.2, 11), grass);
    const b = new THREE.Mesh(new THREE.ConeGeometry(r * 0.92, r * 1.2, 11), rock); b.rotation.x = Math.PI; b.position.y = -0.6 - r * 0.6;
    isle.add(a, b);
    for (let i = 0; i < 7; i++) {
      const q = rnd() * 6.28, d = Math.sqrt(rnd()) * r * 0.75, s = 0.8 + rnd() * 0.8;
      const tree = new THREE.Group(); tree.position.set(Math.cos(q) * d, 0.6, Math.sin(q) * d); tree.scale.setScalar(s);
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1, 6), trunk); t.position.y = 0.5;
      const c1 = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2, 7), i % 2 ? leaf : leaf2); c1.position.y = 1.8;
      const c2 = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.6, 7), c1.material); c2.position.y = 2.9;
      tree.add(t, c1, c2); isle.add(tree);
    }
    scene.add(isle);
  }

  // Drifting clouds, one instanced draw
  const puffs = [];
  const cloud = (x, y, z, s) => { for (let i = 0; i < 6; i++) puffs.push([x + (i - 2.5) * s * 0.85, y + rnd() * s * 0.35, z + (rnd() - 0.5) * s, s * (1.05 - Math.abs(i - 2.5) * 0.24) * (0.85 + rnd() * 0.3)]); };
  for (let i = 0; i < 9; i++) cloud(-70 + i * 18 + rnd() * 8, 9 + rnd() * 12, -62 - rnd() * 22, 3 + rnd() * 2.2);
  for (let i = 0; i < 16; i++) cloud(-60 + i * 9 + rnd() * 6, -15 - rnd() * 5, -40 + rnd() * 48, 3.5 + rnd() * 2.5);
  const clouds = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 3), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xcfe6f5, emissiveIntensity: 0.35 }), puffs.length);
  const m = new THREE.Matrix4();
  puffs.forEach(([x, y, z, s], i) => clouds.setMatrixAt(i, m.makeScale(s, s * 0.72, s).setPosition(x, y, z)));
  clouds.frustumCulled = false; scene.add(clouds);
  return { update: t => { clouds.position.x = Math.sin(t * 0.03) * 8; } };
}

export function makeBlocks(n) {
  const face = canvasTexture(256, 256, (g, w) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, w);
    g.lineWidth = 7; g.strokeStyle = '#d2d2d2'; g.beginPath(); g.roundRect(42, 42, 172, 172, 26); g.stroke();
    g.fillStyle = '#f0f0f0'; g.fill();
  });
  const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 4, 0.07), new THREE.MeshPhysicalMaterial({ map: face, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 }), n);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  return mesh;
}

export function makePlayer() {
  const g = new THREE.Group(); // origin = capsule centre, faces +x
  const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
  const std = (color, roughness = 0.45) => new THREE.MeshStandardMaterial({ color, roughness });
  const body = add(new THREE.CapsuleGeometry(0.35, 0.8, 10, 28), std(0xffffff), 0, 0, 0); body.receiveShadow = true;
  const band = add(new THREE.CylinderGeometry(0.362, 0.362, 0.17, 28), std(0xf0614b, 0.7), 0, 0.02, 0); band.receiveShadow = true;
  add(new RoundedBoxGeometry(0.2, 0.46, 0.42, 3, 0.07), std(0x3b7fc4, 0.6), -0.38, -0.02, 0);
  const visor = add(new THREE.SphereGeometry(0.27, 24, 16), new THREE.MeshPhysicalMaterial({ color: 0x1d3550, roughness: 0.15, clearcoat: 1 }), 0.15, 0.38, 0);
  visor.scale.set(0.92, 0.62, 1.06);
  const eye = new THREE.MeshBasicMaterial({ color: 0x9ff2ff });
  for (const s of [-1, 1]) { const e = add(new THREE.SphereGeometry(0.045, 12, 10), eye, 0.375, 0.4, s * 0.1); e.scale.set(0.5, 1.4, 1); e.castShadow = false; }
  return g;
}

export function makeBall() {
  const m = new THREE.Mesh(makeBall.geo ??= new THREE.SphereGeometry(0.3, 28, 20),
    makeBall.mat ??= new THREE.MeshPhysicalMaterial({ roughness: 0.3, clearcoat: 0.7, map: canvasTexture(256, 128, (g, w, h) => { g.fillStyle = '#34495f'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffc247'; g.fillRect(0, h * 0.41, w, h * 0.18); }) }));
  m.castShadow = m.receiveShadow = true;
  return m;
}
