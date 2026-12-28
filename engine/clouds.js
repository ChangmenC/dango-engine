// Clouds of the sky: thickness computed once into a picture, then two look-ups per pixel; lit from the side of the sun, drifting.
import * as THREE from 'three/webgpu';
import { Fn, uv, vec2, vec3, vec4, float, mix, smoothstep, texture, time, dot, pow } from 'three/tsl';
import { fbm } from './surfaces.js';

let sheet = null;
function bake(renderer) {
  if (sheet) return sheet;
  const t = new THREE.RenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping }), m = new THREE.NodeMaterial(), keep = renderer.getRenderTarget(), mapping = renderer.toneMapping;
  m.fragmentNode = Fn(() => { const q = uv(), bend = vec2(fbm(q, 4, 31, 4), fbm(q, 4, 37, 4)).sub(0.5).mul(0.06), p = q.add(bend); return vec4(fbm(p, 5, 3, 7, 0.52), fbm(p, 3, 57, 3), fbm(p.mul(vec2(1, 1)), 14, 71, 4), 1); })(); m.toneMapped = false;
  renderer.toneMapping = THREE.NoToneMapping; renderer.setRenderTarget(t); const quad = new THREE.QuadMesh(m); quad.render(renderer); renderer.setRenderTarget(keep); renderer.toneMapping = mapping; m.dispose(); return sheet = t.texture;
}

/** cover 0..1; all of them shader inputs, so they may change at any time. Returns (dir, sky) => sky with clouds. */
export function clouds(renderer, { cover, sun, light, shade, night }) {
  const map = bake(renderer), low = cover.mul(-0.165).add(0.525), soft = cover.mul(0.03).add(0.09);
  return (dir, sky) => { const bright = light(dir), dark = shade(dir);
    const p = dir.xz.div(dir.y.max(0).add(0.22)).mul(0.21).add(vec2(time.mul(0.0011), time.mul(0.0005))).toVar(), thick = (at) => { const a = texture(map, at); return smoothstep(low, low.add(soft), a.r.mul(0.6).add(a.g.mul(0.22)).add(a.b.mul(0.18))); };
    const d = thick(p).toVar(), side = thick(p.add(sun.xz.mul(0.022))), glow = dot(dir, sun).max(0), lit = float(1).sub(side.mul(0.62)).sub(d.mul(0.12)).add(texture(map, p.mul(1.7)).b.sub(0.5).mul(1.1)).clamp(0, 1);
    const c = mix(dark, bright, lit).add(bright.mul(pow(glow, 12).mul(d.oneMinus().mul(mix(1.1, 0.6, night)).add(0.12)))), seen = d.mul(smoothstep(0.03, 0.3, dir.y)).mul(mix(0.92, 0.75, night)).mul(cover.mul(8).min(1));
    return mix(sky, c, seen);
  };
}
