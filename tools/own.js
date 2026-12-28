// One page for whoever builds the main picture in own Three.js: everything needed from the engine, with the real values of this scene. Made from the code, so it is never out of date.
import { SKINS, FINISHES, EFFECTS, WEATHER, SKIES } from '../engine/schema.js'; import { RELIEF } from '../engine/surfaces.js'; import { light } from '../engine/look.js';
const hex = (c) => `#${c.getHexString()}`, r = (n) => +n.toFixed(2);
export function own(scene) {
  const n = light(scene), { look } = scene;
  return `# Own picture: you build what is seen in plain Three.js, the engine does walking, collision, light, sky, shadows, test and pack.
No need to read the manual or the engine's sources; for one more thing: \`dango how <words>\`.

scene.json: "view": "view.js", "backdrop": "none", "win": "none", "hint": false (no line of keys), "timer": false, "camera": { "first": true, "dot": false }. Collision: things with "hidden": true (box, sphere, capsule; "yaw" turns them), one floor box at least. The player is ${scene.player.height} m tall, climbs steps up to 0.3 m and slopes up to 50 degrees; stairs: one hidden box per step. Uneven ground: a mesh named \`Ground-colonly\` in a .glb of "models" is walked on, not drawn.

## view.js
\`\`\`js
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'; import { color, time, vec2, vec3, positionWorld, mx_noise_float } from 'three/tsl';
export async function start({ THREE, stage, camera, renderer, look, surface, mirror, post, asset, model, scene }) {
  const add = (parts, material) => { const o = new THREE.Mesh(mergeGeometries(parts), material); o.castShadow = o.receiveShadow = true; stage.add(o); return o; }; // same attributes in all parts
  add([new THREE.BoxGeometry(4, 3, 0.3).translate(0, 1.5, -4), new THREE.BoxGeometry(0.3, 3, 4).translate(2, 1.5, -2)], surface('plaster', { color: '#e8e2d4', world: true }));
  const water = new THREE.MeshStandardNodeMaterial({ roughness: 0.1 }), pond = add([new THREE.CircleGeometry(3, 48).rotateX(-Math.PI / 2).translate(0, 0.02, 1)], water), m = await mirror(0.02, { hide: [pond] });
  m.uvNode = m.uvNode.add(vec2(mx_noise_float(vec3(positionWorld.xz.mul(2), time.mul(0.4)))).mul(0.01)); water.colorNode = color('#0a1a18'); water.emissiveNode = m.rgb.mul(0.6);
  return { tick({ dt, clock }) {} }; // every picture; dt is 0 when the same moment is drawn again, animate with clock
}
\`\`\`
- \`surface(kind, { color, world })\`: a material with real depth and fine detail: lawn, ${RELIEF.join(', ')}; or a finish: ${FINISHES.join(', ')}. No uv needed. world: the pattern lies in the world (for what stands still); without it wood follows each board. Build on it: \`m.colorNode = m.colorNode.mul(...)\`.
- \`mirror(height, { size: 0.5, hide: [meshes] })\`: a flat mirror (still water, polished floor); one is affordable, size 0.3 is cheaper. Own grass and plants belong in hide.
- \`asset('x.png')\`: address of a file listed in "assets"; \`model('id')\`: Object3D of a model of the scene; \`post((colour, { depth, scene }) => colour)\`: the finished picture, in TSL.
- Materials: any Node material of Three.js (MeshStandardNodeMaterial, MeshPhysicalNodeMaterial), TSL; no ShaderMaterial. Light, fog, shadows, shading in corners, glow (from emissive above 1) apply to your meshes by themselves. Far hills and trees: dark colour, fog left on; the air colours them.
- Never call setAnimationLoop, renderer.render, renderer.setSize.

## Light of this scene ("sky": "${scene.sky}")
sun from [${n.sun.toArray().map(r)}] ${hex(n.light)} x ${r(n.power)}; from above ${hex(n.up)}, from below ${hex(n.down)} x ${r(n.fill)}; mirrored sky x ${r(n.env)}; horizon ${hex(n.horizon)}, away from the sun ${hex(n.away)}, top ${hex(n.zenith)}; exposure ${r(n.exposure)}, tone ${n.tone}, stars ${n.stars}.
Change it in scene.json: "sky": ${SKIES.join(' | ')}; "look": { "sun": [x, y, z], "exposure", "ambient" (light without direction), "contrast", "tone": "neutral" | "film" | "soft", "view" (how far one sees, now ${look.view} m), "sky": { "horizon", "away", "zenith", "light", "up", "power", "clouds": [lit, shade], "soft" (sunset, dusk, dawn: 0 crisp sun, 1 it melts into the air), "mist" (0 to 5, low over ground and water) } }. Lens: "look": "cinema", or rays, blur, flare, grain, vivid, warm: 0 to 3.
Every frame in view.js: \`look.now\` holds these values; after changing them call \`look.refresh()\`. \`look.sun\` is the light itself.

## Still one line in scene.json
Lamps { "kind": "light", "at", "color", "power", "reach", "shadow": true }, lanterns { "kind": "decor", "model": "lantern" }, real trees { "kind": "decor", "model": "oak", "scale", "color" }, { "kind": "effect", "effect": ${EFFECTS.join(' | ')} }, "weather": { ${WEATHER.join(', ')}: 0 to 1 }, skins of boxes: ${SKINS.join(', ')}.

## Fast and finished
One mesh per material (merge, or InstancedMesh for more than 20 of a kind): hundreds of single meshes cost more than millions of triangles. Round edges catch light: RoundedBoxGeometry from three/addons. Leaves, grass: InstancedMesh with alphaTest, not transparent.
\`dango shot scene.json out.png --full --from 3,1.7,6 --to 0,1,0\`: a picture from anywhere, without texts; without --from what the player sees. \`dango check\`, \`dango perf\`, \`dango pack scene.json game.html\` (view.js and what it imports go along).`;
}
