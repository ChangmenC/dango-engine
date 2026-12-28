// Single parts of the engine for a Three.js project that stays as it is: own scene, camera and render loop. import { surface, batch, mirror } from 'dango-engine/parts'
// This file loads nothing by itself; each part is fetched when it is first called.

const copies = 'It comes from another copy of Three.js than dango-engine. Keep one: `npm ls three` must show a single version (0.188 or newer), and an importmap must send "three" and "three/webgpu" to files of the same folder.';
const real = (renderer, part) => { if (!renderer?.isWebGLRenderer && !renderer?.isWebGPURenderer) throw new Error(`${part}: give it your renderer, e.g. { renderer }.`); return renderer; };
async function webgpu(renderer, part) {
  if (real(renderer, part).isWebGLRenderer) throw new Error(`${part} needs WebGPURenderer (its materials are written in TSL), and this project uses WebGLRenderer. Either: import * as THREE from 'three/webgpu'; const renderer = new THREE.WebGPURenderer({ antialias: true }); await renderer.init(); it also runs in browsers without WebGPU, but ShaderMaterial, onBeforeCompile and EffectComposer do not work there. Or keep WebGLRenderer and leave this part out: batch() and mirror() work with both.`);
  const THREE = await import('three/webgpu'); if (!(renderer instanceof THREE.WebGPURenderer)) throw new Error(`${part}: the renderer does not fit. ${copies}`); if (!renderer.hasInitialized()) await renderer.init(); return THREE;
}

const made = new WeakMap(); let grain = null;
/** A ready material: stone, cobble, brick, tiles, asphalt, wood, plaster, concrete, metal, roof, lawn, dirt, sand; or a finish: carpaint, gold, glass, marble, silk... (a wrong name lists all).
 *  color: its tint. world: the pattern goes on from mesh to mesh, for floors and walls that never move. No UVs needed, sizes are in metres. The same wish gives the same material: clone() it before changing it. */
export async function surface(kind, { renderer, color, world = false } = {}) {
  const THREE = await webgpu(renderer, `surface("${kind}")`), surfaces = await import('./surfaces.js'), { relief, RELIEF } = surfaces; grain = surfaces.grain ?? null; if (!made.has(renderer)) made.set(renderer, new Map());
  const mine = made.get(renderer), key = `${kind}|${color?.isColor ? `#${color.getHexString()}` : color ?? ''}|${!!world}`; if (mine.has(key)) return mine.get(key); let m;
  if (kind === 'lawn' || RELIEF.includes(kind)) m = relief(renderer, new THREE.MeshStandardNodeMaterial(), kind, color, !world);
  else { const { finish, FINISHES } = await import('./finish.js'); if (!FINISHES.includes(kind)) throw new Error(`surface("${kind}"): there is no such kind. Use lawn, ${[...RELIEF, ...FINISHES].join(', ')}.`); m = finish(kind, color?.isColor ? `#${color.getHexString()}` : color); }
  m.userData.dango = kind === 'wood' && !world ? 'grain' : 'surface'; mine.set(key, m); return m;
}

/** Draws equal meshes that stand still together; for both renderers. Returns { batched, groups, left, report, refresh(), undo() }. Options: least (4), skip(mesh). */
export async function batch(root, options) {
  const { Object3D } = await import('three'); if (!root?.isObject3D) throw new Error('batch(scene): give it the scene or any Object3D.'); if (!(root instanceof Object3D)) throw new Error(`batch(): this scene does not fit. ${copies}`);
  return (await import('./batch.js')).createBatch(root, { ...options, grain });
}

/** Shiny things mirror the real place around them: looks around once from the middle of `object` (or from `at`) and gives the picture to its materials. For both renderers. Returns { again(), undo() }. */
export async function mirror(object, { renderer, scene, at, size = 256, far = 150 } = {}) {
  const THREE = real(renderer, 'mirror()').isWebGPURenderer ? await webgpu(renderer, 'mirror()') : await import('three'); if (!(object instanceof THREE.Object3D) || !(scene instanceof THREE.Object3D)) throw new Error(`mirror(object, { renderer, scene }): object and scene are missing or do not fit. ${copies}`);
  const old = new Map(); object.traverse((o) => { for (const m of [o.material].flat()) if (m && 'envMap' in m && 'roughness' in m) old.set(m, m.envMap); }); if (!old.size) throw new Error('mirror(): nothing here can mirror. It needs MeshStandardMaterial or MeshPhysicalMaterial, with a low roughness.');
  const eye = new THREE.PMREMGenerator(renderer); let taken = null;
  const api = {
    /** After the surroundings have changed. */
    again() { const seen = object.visible, position = at ? new THREE.Vector3(...at) : new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3()); object.visible = false; try { taken = eye.fromScene(scene, 0, 0.05, far, { size, position, renderTarget: taken }); } finally { object.visible = seen; }
      for (const m of old.keys()) if (m.envMap !== taken.texture) { m.envMap = taken.texture; m.needsUpdate = true; } return api; },
    undo() { for (const [m, was] of old) { m.envMap = was; m.needsUpdate = true; } taken?.dispose(); taken = null; eye.dispose(); return api; },
  };
  return api.again();
}
