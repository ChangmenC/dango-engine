# dango three: ways out to plain Three.js and Rapier, ways in for code you already have

The main picture is to be built by hand? `dango own scene.json` is the shorter page for that.

Rule: what the engine has, say in one line of scene.json. What it does not have, write in plain Three.js here. Nothing is hidden; no fork, no wrapper.

| you want | you get it from |
|---|---|
| the scene, camera, renderer | `view.js`: `stage`, `camera`, `renderer` (a `WebGPURenderer`, r188; falls back to WebGL2 by itself) |
| to change the finished picture | `view.js`: `post((colour, { depth, scene }) => colour)` in TSL |
| sun, fog, exposure, quality | `view.js`: `look.sun`, `stage.fogNode`, `renderer.toneMappingExposure`, `look.save(0..2)` |
| a model of the scene | `view.js`: `model('id')` -> Object3D, yours to move or change |
| the engine's materials on your own shapes | `view.js`: `surface('stone', { color: '#aaa', world: true })`: lawn, the relief skins or any `finish`; needs no uv; world = the pattern lies in the world, for what stands still; without it wood follows each board (give sizes in the geometry, not by `scale`) |
| still water, a polished floor | `view.js`: `const m = await mirror(0.02, { size: 0.5, hide: [pond, grass] })` (height), then on a `MeshStandardNodeMaterial`: `emissiveNode = m.rgb.mul(0.6)`. Draws the scene once more: one per scene, and put the water itself and your own grass and plants into `hide` |
| a file (texture, .hdr, .json, font) | `"assets": ["x.png"]` in scene.json, then `view.js`: `asset('x.png')` -> URL for any loader; also works after `dango pack` |
| a picture from anywhere | `dango shot scene.json out.png --full --from 3,1.7,6 --to 0,1,0` (without texts) |
| ground for a landscape of your own | a mesh called `Ground-colonly` in a .glb of `models` (Blender): not drawn, but one walks on it |
| the camera | set `camera.position` and `camera.lookAt` in `tick`; it runs after the built-in camera |
| the physics world | `logic.js`: `sim.world`, `sim.RAPIER`, bodies: `sim.things.get(id).body` / `.collider`, the player: `sim.capsule` |
| your own player | `before(sim, input) { return {}; }` switches the built-in walking off, `hero: false` in view.js hides the figure |

The loop, the size of the window, restart and pausing stay with the engine: never call `setAnimationLoop`, `renderer.render` or `renderer.setSize`. Rules and physics belong in logic.js (repeatable, testable without a browser), pictures in view.js.

## Only single parts, in a project that stays as it is
`npm i dango-engine`; Three.js 0.188 or newer, one copy of it. Your scene, camera and loop stay yours. All three are async.
```js
import { surface, batch, mirror } from 'dango-engine/parts';
floor.material = await surface('stone', { renderer, color: '#aaa', world: true }); // needs WebGPURenderer; the same wish gives the same material: clone() before changing it
const b = await batch(scene);                      // equal meshes that stand still are drawn together, any renderer. b.report says what and why not; mesh.userData.batch = false leaves one out
b.refresh();                                       // after adding or removing some, once after a burst (it builds all again: never each frame); what moves or changes shape leaves by itself; b.undo() takes it back
const m = await mirror(car, { renderer, scene });  // shiny things mirror the real place around them; m.again() when it has changed
```

## Any Three.js code
Paste what builds objects into `start`, what moves them into `tick`; add to `stage` instead of `scene`.
```js
// view.js
export function start({ THREE, stage, camera }) {
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.7, 0.22, 128, 24), new THREE.MeshStandardMaterial({ color: '#e0563f', roughness: 0.3 }));
  knot.castShadow = true; knot.position.set(0, 2, -2); stage.add(knot);
  return { tick({ dt }) { knot.rotation.y += dt; camera.position.set(4, 3, 5); camera.lookAt(knot.position); } };
}
```

What stands still for a moment is recorded and replayed by itself, on WebGPU; moving it, or changing its material, shape or parent, is noticed. Two things to know: a uniform of your own that changes every frame costs least as `uniform(0).setGroup(renderGroup)` (from 'three/tsl'), and if a change is ever not seen, `material.userData.live = true` keeps that material out of the recording.

## Change the finished picture
```js
// view.js
import { screenUV, vec3, luminance, mix } from 'three/tsl';
export function start({ post }) {
  post((colour) => mix(colour.rgb, vec3(luminance(colour.rgb)), screenUV.x.step(0.5))); // half of it grey
}
```
Effects that look at neighbours (blur, outline) take `scene`: `import { gaussianBlur } from 'three/addons/tsl/display/GaussianBlurNode.js'; post((c, { scene }) => c.add(gaussianBlur(scene, null, 4).mul(0.3)))`. The other ones are in `three/addons/tsl/display/`.

## Physics the engine has no word for
Joints, motors, vehicles, forces: Rapier itself. A door on a hinge with a motor:
```js
// logic.js
export function start(sim) {
  const R = sim.RAPIER, post = sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0, 1, -3)), id = sim.spawn({ box: [1.6, 2, 0.15], at: [0.8, 1.1, -3], mass: 5, color: '#8a5a33' });
  const hinge = sim.world.createImpulseJoint(R.JointData.revolute({ x: 0, y: 0, z: 0 }, { x: -0.8, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }), post, sim.things.get(id).body, true);
  hinge.configureMotorVelocity(2, 5);
}
```
A car: `sim.world.createVehicleController(body)`, call `updateVehicle(1 / 60)` in `tick`. Chance is `sim.rnd(from, to)`; `Math.random` and `Date` make runs unrepeatable.

## Your own player
```js
// logic.js
export function start(sim) { sim.state.vars.v = 0; }
export function before(sim, input) { sim.state.vars.gas = -input.z; return {}; } // the built-in walking gets nothing
export function tick(sim) {
  const s = sim.state.vars, [x, y, z] = sim.player.feet; s.v += (s.gas * 12 - s.v) * 0.05;
  sim.player.teleport([x, y, z - s.v / 60]);
}
```

## Old shaders (GLSL, ShaderToy)
`dango glsl fx.frag fx.js` translates a fragment shader to TSL; `uTime`, resolution and `vUv` are connected by themselves, other uniforms are exported, `// TODO` marks what needs a look. Then `import { result } from './fx.js'` and `material.colorNode = result` (a `THREE.MeshBasicNodeMaterial` for exact colours) or `post(() => result)`.

| old | here |
|---|---|
| `ShaderMaterial`, `RawShaderMaterial` | `MeshBasicNodeMaterial` with `colorNode`, `positionNode`, `opacityNode` |
| `onBeforeCompile` | the node of that step: `colorNode`, `normalNode`, `roughnessNode`, `emissiveNode` |
| `EffectComposer`, `...Pass` | `post(...)` with the same effect from `three/addons/tsl/display/` |
| `new WebGLRenderer`, `OrbitControls` | leave out: `"camera": { "orbit": true }` |
| `cannon`, `ammo`, own raycasts for walking | `things` in scene.json, `sim.ray(from, dir, max)` |
| own `requestAnimationFrame` | `tick({ dt, clock })` |
| `setUsage(DynamicDrawUsage)` | leave out, set `needsUpdate = true` when something changed: otherwise the whole buffer is sent again in every pass of every frame |

## Who made the mistake
Errors name it: `(view.js line 12)` your file, `(view.js line 12, inside a call to a library)` you gave Three.js or Rapier something wrong, `(in the engine: ...)` a bug of ours: `dango check` first, then work around it here and report it.
