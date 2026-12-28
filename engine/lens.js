// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// What a ray tracer and a film camera add to the picture: bounced light, reflections, sun rays, depth of field, motion blur, flare, grain, colour. Loaded only when scene.look asks for one of them.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, uniform, mix, dot, pow, max, luminance, smoothstep, screenUV, screenCoordinate, interleavedGradientNoise, normalView, metalness, roughness, diffuseColor, velocity, mrt, convertToTexture, rtt, hash, time, floor, getViewPosition } from 'three/tsl';
import { ssgi } from 'three/addons/tsl/display/SSGINode.js';
import { ssr } from 'three/addons/tsl/display/SSRNode.js';
import { denoise } from 'three/addons/tsl/display/DenoiseNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { motionBlur } from 'three/addons/tsl/display/MotionBlur.js';
import { lensflare } from 'three/addons/tsl/display/LensflareNode.js';

/** What the pass before the picture must note for every point. */
export const notes = (look) => mrt({ output: normalView, ...(look.reflect ? { surface: vec4(metalness, roughness, 0, 1) } : {}), ...(look.gi || look.reflect ? { tone: diffuseColor } : {}), ...(look.motion ? { velocity } : {}) });

/** main: the drawn scene. pre: pass with normals, depth and the notes above. light -> bloom -> camera -> grading -> last. */
export function lens({ main, pre, look, camera, sunDir, tint }) {
  const seen = main.getTextureNode(), n = pre.getTextureNode(), z = pre.getTextureNode('depth'), sharp = uniform(10), sun = uniform(new THREE.Vector2()), facing = uniform(0), spot = new THREE.Vector3();
  const light = (c) => {
    if (look.gi) { // light that bounces from lit and glowing surfaces onto their neighbours
      const g = ssgi(seen, z, n, camera); g.sliceCount.value = 3; g.stepCount.value = 8; g.radius.value = 8; g.giIntensity.value = 6 * look.gi; g.useTemporalFiltering = false; g.resolutionScale = 0.5;
      c = c.add(vec4(pre.getTextureNode('tone').rgb.mul(denoise(g.getGINode(), { depth: z, normal: n, camera, quality: 'quality' }).rgb), 0));
    }
    if (look.reflect) { // shiny things mirror what else is on the screen; the sky they mirrored before gives way
      const s = pre.getTextureNode('surface'), tone = pre.getTextureNode('tone'), r = ssr(seen, z, n, { camera, metalnessNode: s.r, roughnessNode: s.g, reflectNonMetals: true, binaryRefine: true }); r.maxDistance.value = 14; r.thickness.value = 0.2; r.quality.value = 0.5;
      const hit = r.getBlurredTextureNode(s.g), eye = getViewPosition(screenUV, z.r, uniform(camera.projectionMatrixInverse)).normalize().negate(), slope = pow(float(1).sub(dot(eye, n.rgb.normalize()).clamp(0, 1)), 5), F0 = mix(vec3(0.04), tone.rgb, s.r), F = F0.add(vec3(1).sub(F0).mul(slope)).mul(smoothstep(0.65, 0.25, s.g)).mul(look.reflect).clamp(0, 1);
      c = vec4(c.rgb.mul(vec3(1).sub(F.mul(hit.a))).add(hit.rgb.min(12).mul(F)), 1);
    }
    if (look.rays) { // where the sky near the sun is free, the air between shines
      const beams = rtt(Fn(() => { const p = screenUV, to = sun.sub(p).toVar(), sum = float(0).toVar(), j = interleavedGradientNoise(screenCoordinate.xy); for (let i = 0; i < 28; i++) { const q = p.add(to.mul(j.add(i).div(28))); sum.addAssign(z.sample(q).r.greaterThanEqual(0.99995).select(float(1), float(0)).mul(1 - i / 40)); } const d = to.mul(vec2(camera.aspect, 1)).length(); return vec4(vec3(sum.div(18).mul(pow(smoothstep(1.3, 0, d), 2)).mul(facing)), 1); })(), null, null, { resolutionScale: 0.5, depthBuffer: false });
      c = c.add(vec4(vec3(tint).mul(beams.r).mul(0.55 * look.rays), 0));
    }
    return c;
  };
  const cameraWork = (c) => {
    if (look.blur) c = dof(convertToTexture(c), pre.getViewZNode(), look.focus ?? sharp, uniform((look.focus ?? 9) * 0.75 / look.blur), 2.2 * Math.min(2, look.blur));
    if (look.motion) c = motionBlur(convertToTexture(c), pre.getTextureNode('velocity').xy.mul(0.7 * look.motion).clamp(-0.06, 0.06), 12);
    if (look.flare) { const hot = rtt(Fn(() => { const v = seen.rgb; return vec4(v.mul(smoothstep(1.6, 3, luminance(v))).min(9), 1); })(), null, null, { resolutionScale: 0.25, depthBuffer: false }), f = lensflare(hot, { threshold: float(0.2), ghostSamples: float(4), ghostSpacing: float(0.28), ghostAttenuationFactor: float(22), downSampleRatio: 1 }); c = c.add(vec4(f.rgb.mul(0.35 * look.flare), 0)); }
    if (look.fringe) { const t = convertToTexture(c), o = screenUV.sub(0.5).mul(0.006 * look.fringe); c = vec4(t.sample(screenUV.add(o)).r, t.sample(screenUV).g, t.sample(screenUV.sub(o)).b, 1); }
    return c;
  };
  const last = (c) => {
    let v = max(vec4(c).rgb, vec3(0)); if (look.warm) v = v.mul(vec3(1 + 0.16 * look.warm, 1, 1 - 0.2 * look.warm)); if (look.vivid !== 1) v = max(mix(vec3(luminance(v)), v, look.vivid), vec3(0));
    if (look.grain) { const p = floor(screenCoordinate.xy), g = hash(p.x.add(p.y.mul(1973)).add(floor(time.mul(24)).mul(7919))).sub(0.5); v = max(v.add(g.mul(0.09 * look.grain).mul(luminance(v).sqrt().mul(0.6).add(0.05))), vec3(0)); } return vec4(v, 1);
  };
  return { light, camera: cameraWork, last,
    /** distance: from the camera to what must be sharp. */
    tick(distance) { sharp.value = distance; if (look.rays) { spot.copy(sunDir).multiplyScalar(300).add(camera.position); const front = camera.getWorldDirection(new THREE.Vector3()).dot(sunDir); spot.project(camera); sun.value.set((spot.x + 1) / 2, (1 - spot.y) / 2); facing.value = THREE.MathUtils.smoothstep(front, 0.15, 0.6); } } };
}
