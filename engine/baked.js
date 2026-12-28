// Light that Blender worked out beforehand (dango bake): soft shadows, light bouncing off walls. Costs one look into a picture.
import * as THREE from 'three/webgpu';
import { attribute, diffuseColor, lights, materialEmissive, texture } from 'three/tsl';

const made = new Set();
export async function bakedLight(root, parser, note) {
  const map = await parser.getDependency('texture', note.texture); map.colorSpace = THREE.NoColorSpace; map.generateMipmaps = false; map.minFilter = THREE.LinearFilter; map.needsUpdate = true; const twin = new Map();
  root.traverse((o) => {
    if (!o.isMesh || !(o.userData.lit ?? o.parent?.userData.lit) || !o.geometry.attributes.uv1) return;
    const own = (m) => { if (!twin.has(m)) { const c = m.clone(), s = texture(map, attribute('uv1', 'vec2')).rgb, light = s.mul(s).mul(note.top); c.emissiveNode = materialEmissive.add(diffuseColor.rgb.mul(light)); c.userData = { ...c.userData, baked: true }; twin.set(m, c); made.add(c); } return twin.get(m); };
    o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material);
  });
}
/** The lamps are already in the picture, so these surfaces listen to the sun and the sky only. */
export function withoutLamps(stage) { if (!made.size) return; const rest = []; stage.traverse((o) => { if (o.isLight && !o.lamp) rest.push(o); }); for (const m of made) m.lightsNode = lights(rest); made.clear(); }
