// Default picture quality: physical sky, sky light, cascaded shadows, ambient occlusion, bloom, water. All from Three.js, wired once.
import * as THREE from 'three/webgpu';
import { pass, mrt, normalView, screenUV, builtinAOContext, fog, rangeFogFactor, positionWorld, positionWorldDirection, positionLocal, positionView, cameraPosition, normalize, vec4, vec3, vec2, float, time, mx_noise_float, mx_worley_noise_vec2, viewportLinearDepth, linearDepth, cameraNear, cameraFar, color, mix, smoothstep, transformNormalToView, Fn, dot, exp, pow, uniform, interleavedGradientNoise, screenCoordinate, screenSize, rtt, uv, luminance, textureBicubicLevel, floor, hash, max, texture, equirectUV } from 'three/tsl';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { clouds } from './clouds.js';
SunLight.registerNode(SunLightNode);

/** clouds: how much of the sky they cover. air: how fast things far away take on the colour of the air. */

const SKIES = {
  day: { sun: [-9, 15, 9], horizon: '#c4e8fa', zenith: '#1f7fd6', light: '#fff0d2', power: 3.1, fill: ['#cfeaff', '#7fb08a', 0.75], env: 0.55, exposure: 1, clouds: ['#ffffff', '#a9bfd6', 0.42], air: 0.0045 },
  sunset: { sun: [-12, 5.6, -8], horizon: '#ffc79a', zenith: '#5a64b4', light: '#ffb070', power: 4.4, fill: ['#e6c6cc', '#7a6a90', 0.72], env: 0.6, exposure: 1, clouds: ['#ffd2ac', '#a988b8', 0.45], air: 0.008 },
  overcast: { sun: [-6, 18, 8], horizon: '#dfe8ee', zenith: '#8fa9bd', light: '#f4f6ff', power: 1.5, fill: ['#eef4fa', '#8f9c90', 1.3], env: 0.75, exposure: 1, clouds: ['#f4f7fa', '#9dacb9', 1], air: 0.009 },
  dawn: { sun: [12, 5, 6], horizon: '#ffdcc8', zenith: '#7da7dc', light: '#ffd0a6', power: 2.6, fill: ['#ffe6e0', '#8790a8', 0.85], env: 0.6, exposure: 1, clouds: ['#fff0e2', '#b9b4cc', 0.45], air: 0.008 },
  dusk: { sun: [-11, 4.6, -9], horizon: '#f2a184', zenith: '#33396f', light: '#ffb488', power: 4.6, fill: ['#a9a6d2', '#5d5266', 0.8], env: 0.62, exposure: 1.12, stars: 0.25, clouds: ['#ffb690', '#6a5a86', 0.5], air: 0.009 },
  night: { sun: [-7, 11, -9], horizon: '#2c4379', zenith: '#0a1128', light: '#b4ccff', power: 1.5, fill: ['#7d9be0', '#2a3350', 0.85], env: 0.75, exposure: 1.25, night: true, stars: 1, clouds: ['#6f87bd', '#141c36', 0.4], air: 0.006 },
  city: { sun: [-7, 14, 8], horizon: '#43356a', zenith: '#0d0f24', light: '#b4c0ff', power: 0.8, fill: ['#8f93d0', '#4a3c50', 1.15], env: 0.9, exposure: 1.25, night: true, stars: 0.15, moon: 0, clouds: ['#5a4a80', '#1a1732', 0.55], air: 0.004 },
  storm: { sun: [-6, 16, 8], horizon: '#8794a0', zenith: '#3c4753', light: '#d5e0f0', power: 0.9, fill: ['#b9c8d8', '#545c60', 1], env: 0.6, exposure: 1, clouds: ['#98a5b2', '#39434e', 1], air: 0.01 },
  snow: { sun: [-11, 9, 7], horizon: '#c9d9ea', zenith: '#6f97c4', light: '#ffeacc', power: 2.5, fill: ['#cfe0f5', '#8fa3bd', 0.7], env: 0.6, exposure: 1, clouds: ['#fff6ea', '#a9b9cd', 0.45], air: 0.007 },
};
const TONE = { neutral: THREE.NeutralToneMapping, film: THREE.ACESFilmicToneMapping, soft: THREE.AgXToneMapping, plain: THREE.LinearToneMapping };
export async function createLook(scene, container, files) {
  const shot = /\.\w+$/.test(scene.sky) ? await (await import('./pictures.js')).panorama(scene.sky, files[scene.sky]) : null, base = shot && (shot.mean < 0.09 ? SKIES.night : SKIES.day);
  const phone = matchMedia('(pointer: coarse)').matches; if (phone) scene.look = { ...scene.look, gi: 0, reflect: 0, motion: 0, blur: 0 };
  const look = scene.look, preset = shot ? { ...base, sun: shot.sun, horizon: shot.horizon, power: shot.power, env: 1, fill: [shot.horizon, base.fill[1], 0.12], stars: 0, clouds: [0, 0, 0] } : SKIES[scene.sky] ?? SKIES.day, plain = !shot && !SKIES[scene.sky], sea = ['islands', 'sea'].includes(scene.backdrop);
  const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
  await renderer.init();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = TONE[look.tone]; renderer.toneMappingExposure = preset.exposure * look.exposure;
  container.appendChild(renderer.domElement);
  const costly = look.gi || look.reflect || look.rays || look.blur || look.motion || look.flare || look.fringe || look.grain || look.warm || look.vivid !== 1;
  const stage = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.1, 600), sunDir = new THREE.Vector3(...(look.sun ?? preset.sun)).normalize();

  const bottom = color(plain ? scene.sky : preset.horizon), top = plain ? mix(bottom, color('#1f6fc4'), 0.35) : color(preset.zenith);
  const flash = uniform(0), extras = preset.night || preset.stars || scene.weather.fog || scene.weather.lightning, haze = Math.min(1, (scene.weather.fog ?? 0) * 0.75);
  const cover = plain ? look.clouds ?? 0 : shot ? 0 : Math.max(look.clouds ?? (sea || scene.backdrop === 'clouds' ? 0 /* these have real ones */ : preset.clouds[2]), look.clouds == null && scene.weather.rain ? 0.8 : 0);
  const sunlit = Fn(([dir]) => { const h = dir.y.max(0), glow = dot(dir, uniform(sunDir)).max(0); return mix(bottom, top, float(1).sub(exp(h.mul(-4.2)))).add(vec3(1, 0.85, 0.6).mul(pow(glow, 40).mul(0.25).add(pow(glow, 6).mul(0.1)))).add(vec3(1, 0.9, 0.7).mul(pow(glow, 900).mul(cover > 0.7 ? 0 : 5))); });
  // Night: moon and stars instead of the sun's glow. Fog hides the sky near the horizon; lightning lights up all of it.
  const nightly = Fn(([dir]) => { const h = dir.y.max(0), m = dot(dir, uniform(sunDir)).max(0), base = mix(bottom, top, float(1).sub(exp(h.mul(-4.2)))).toVar(); if (preset.moon !== 0) base.addAssign(vec3(0.6, 0.75, 1).mul(pow(m, 24).mul(0.16)).add(vec3(1, 0.97, 0.88).mul(smoothstep(0.99925, 0.99945, m)).mul(mx_noise_float(dir.mul(60)).mul(0.25).add(1.5)))); return base; });
  const starry = Fn(([dir]) => { const q = dir.mul(110), c = floor(q), k = hash(c.x.mul(157).add(c.y.mul(2713)).add(c.z.mul(41)).add(99999)), d = q.sub(c).sub(0.5).length(); return vec3(0.85, 0.92, 1).mul(smoothstep(0.988, 1, k)).mul(smoothstep(0.32, 0.05, d)).mul(time.mul(k.mul(9).add(1)).add(k.mul(900)).sin().mul(0.3).add(0.8)).mul(smoothstep(0.02, 0.35, dir.y)).mul(2.2 * (preset.stars ?? 0)); });
  const skyIn = extras ? (dir, still) => { let c = preset.night ? nightly(dir) : sunlit(dir); if (preset.stars && !still) c = c.add(starry(dir)); if (haze) c = mix(c, bottom, exp(dir.y.max(0).mul(-3.2)).mul(haze)); return scene.weather.lightning && !still ? c.add(vec3(0.5, 0.56, 0.75).mul(flash)) : c; } : sunlit;
  const [lit, shade] = preset.clouds, cloudy = cover ? clouds(renderer, { cover, sunDir, light: lit, shade, night: preset.night }) : (d, c) => c;
  const dome = new THREE.Scene(), shell = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide })), ground = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, 6.3, Math.PI * 0.53, 1.5), new THREE.MeshBasicMaterial({ color: preset.night ? '#0c1220' : sea ? '#6fae9a' : new THREE.Color(preset.horizon).lerp(new THREE.Color('#7d7264'), 0.65), side: THREE.BackSide }));
  shell.material.colorNode = skyIn(normalize(positionLocal), true); dome.add(shell, ground);
  stage.environment = new THREE.PMREMGenerator(renderer)[shot ? 'fromEquirectangular' : 'fromScene'](...(shot ? [shot.map] : [dome, 0.02])).texture; stage.environmentIntensity = preset.env * look.ambient;
  stage.backgroundNode = shot ? texture(shot.map, equirectUV(positionWorldDirection)) : cloudy(positionWorldDirection, skyIn(positionWorldDirection));
  // Air: far things fade, and towards the sun the air itself shines.
  const ray = positionWorld.sub(cameraPosition), air = sea || plain ? bottom : mix(bottom, color(preset.light).mul(preset.night ? 0.5 : 1.15), pow(dot(ray.normalize(), uniform(sunDir)).max(0), 5).mul(preset.night ? 0.15 : 0.6)), thin = sea || plain ? rangeFogFactor(45, 190) : float(1).sub(exp(ray.length().sub(6).max(0).mul(-0.62 * preset.air))).mul(0.92).max(rangeFogFactor(60, 260)); stage.fogNode = fog(air, thin);
  const hemi = new THREE.HemisphereLight(preset.fill[0], sea || preset.night ? preset.fill[1] : new THREE.Color(preset.fill[1]).lerp(new THREE.Color('#857867'), 0.7), preset.fill[2] * look.ambient); stage.add(hemi);

  const sun = new SunLight(preset.light, preset.power); sun.position.copy(sunDir); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.far = 70; sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; sun.shadow.radius = 2; stage.add(sun);

  const pipeline = new THREE.RenderPipeline(renderer), main = pass(stage, camera); let out = main;
  const film = costly ? await import('./lens.js') : null; let pre = null, optics = null; if (look.ao || scene.style || costly) {
    pre = pass(stage, camera, { samples: 0 }); pre.transparent = false; pre.setResolutionScale(scene.style || costly ? 1 : 0.5); pre.setMRT(film ? film.notes(look) : mrt({ output: normalView }));
    if (look.ao) {
    const n = pre.getTextureNode(), d = pre.getTextureNode('depth'), occ = ao(d, n, camera); occ.radius.value = 0.6; occ.samples.value = 10; const soft = bilateralBlur(occ.getTextureNode(), null, 3, 0.25);
    main.contextNode = builtinAOContext(soft.getTextureNode().sample(screenUV).r); }
  }
  if (film) { optics = film.lens({ main, pre, look, camera, sunDir, tint: new THREE.Color(preset.light) }); out = optics.light(out); }
  if (look.bloom) out = out.add(softGlow(main.getTextureNode()).mul(0.18 * look.bloom));
  if (optics) out = optics.camera(out);
  if (look.contrast && !scene.style) out = graded(out, look.contrast * (sea || plain ? 0.35 : preset.night ? 0.6 : 1));
  if (optics) out = optics.last(out);
  if (scene.style) { pipeline.outputColorTransform = false; out = (await import('./style.js')).restyle(scene.style, out, pre, renderer); }
  pipeline.outputNode = out;

  let quality = 1, slow = 0, seen = 0;
  let lens = 50; const resize = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.25 : 1.5) * look.resolution * quality); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? Math.min(90, lens + 16) : lens; /* upright phone: show more to the sides */ camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  /** Looks around once from a point; everything shiny then mirrors the real place instead of only the sky. */
  const surroundings = (at, open = 1) => { view.open = open; const old = stage.environment, rain = []; stage.traverse((o) => { if (o.visible && (o.isPoints || o.isSprite || o.userData.fx && o.isInstancedMesh)) { rain.push(o); o.visible = false; } }); const made = new THREE.PMREMGenerator(renderer).fromScene(stage, 0, 0.25, 150, { size: 512, position: new THREE.Vector3(...at) }); for (const o of rain) o.visible = true; stage.environment = made.texture; stage.environmentIntensity = 0.7 + 0.3 * look.ambient; hemi.intensity = preset.fill[2] * look.ambient * open; /* under a roof the sky gives no light */ old?.dispose?.(); };
  const view = { open: 1, surroundings, renderer, stage, camera, sun, pipeline, preset, sunDir, hemi, flash, ambient: look.ambient, horizon: plain ? scene.sky : preset.horizon, fogColor: air, thin, focus: new THREE.Vector3(), optics, fov(degrees) { lens = degrees; resize(); }, render: () => pipeline.render(),
    /** Weak PC: after two seconds below 50 fps, lower the resolution one step (at most twice). */
    pace(dt) { seen++; if (dt > 0.02) slow++; if (seen === 120) { if (slow > 80 && quality > (phone ? 0.45 : 0.6) && document.hasFocus()) { quality -= 0.2; resize(); } seen = slow = 0; } }, backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
    finish: () => renderer.backend.isWebGPUBackend ? renderer.backend.device.queue.onSubmittedWorkDone() : Promise.resolve(renderer.backend.gl.finish()) }; return view;
}

/** The last touch of a photograph: deeper shadows, clear lights, a little darker towards the corners. */
function graded(c, k) { const v = max(vec4(c).rgb, vec3(0)), l = luminance(v).max(0.0001), curved = l.div(0.2).pow(1 + 0.22 * k).mul(0.2), q = screenUV.sub(0.5); return vec4(v.mul(curved.div(l)).mul(float(1).sub(dot(q, q).mul(0.62 * k))), 1); }

/** Same look as the Three.js bloom (threshold 1, radius 0.4) with one small pass instead of eleven: the bright parts go to a quarter-size picture, its mip levels are the blur. */
function softGlow(src) {
  const bright = Fn(() => { const px = vec2(1).div(vec2(src.size(0))), sum = vec3(0).toVar(); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = src.sample(uv().add(px.mul(vec2(x, y)))).rgb.toVar(); sum.addAssign(c.mul(smoothstep(1, 1.01, luminance(c))).min(20)); } return vec4(sum.mul(0.25), 1); });
  const small = rtt(bright(), null, null, { resolutionScale: 0.25, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  return [0.68, 0.64, 0.6, 0.56, 0.52].map((k, i) => textureBicubicLevel(small, float(i)).rgb.mul(k)).reduce((a, b) => a.add(b));
}

/** Animated sea: ripples, sky reflection, drifting light lines. With `shore`, water gets clear and foamy where the ground is close below. */
export function waterMaterial(shore = true) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.12, metalness: 0, envMapIntensity: 0.9, transparent: shore, depthWrite: !shore });
  const p = positionWorld.xz, h = (q) => mx_noise_float(vec3(q.x.mul(0.55), q.y.mul(0.8), time.mul(0.45))).mul(0.6).add(mx_noise_float(vec3(q.x.mul(1.9).add(time.mul(0.3)), q.y.mul(2.3), time.mul(0.7))).mul(0.22));
  const e = 0.12, near = smoothstep(90, 15, positionWorld.sub(cameraPosition).length()), a = h(p);
  const slope = vec2(h(p.add(vec2(e, 0))).sub(a), h(p.add(vec2(0, e))).sub(a)).div(e).mul(near.mul(0.16).add(0.02));
  m.normalNode = transformNormalToView(normalize(vec3(slope.x.negate(), 1, slope.y.negate())));
  const cell = mx_worley_noise_vec2(vec3(p.x.mul(0.3), p.y.mul(0.3), time.mul(0.12))), line = smoothstep(0.09, 0.02, cell.y.sub(cell.x)).mul(near).mul(0.3);
  const lines = shore ? line.mul(0.35) : line, open = mix(mix(color('#0f74b8'), color('#35b4d6'), mx_noise_float(p.mul(0.09)).mul(0.5).add(0.4)), color('#d8f6ff'), lines);
  if (!shore) { m.colorNode = open; return m; }
  const gap = viewportLinearDepth.sub(linearDepth()).mul(cameraFar.sub(cameraNear)), thick = gap.lessThan(0).select(float(50), gap), /* below 0: edge pixel of something in front, not shallow water */ foam = smoothstep(0.34, 0.12, thick.add(a.mul(0.22)));
  m.colorNode = mix(mix(color('#4fd8cc'), open, smoothstep(0.3, 5, thick)), color('#ffffff'), foam.mul(0.9));
  m.opacityNode = mix(smoothstep(0, 5, thick).mul(0.56).add(0.4), float(0.9), foam);
  return m;
}

/** What hides the player opens a soft dithered hole. Solid things do it only while `open` says that something really is in the way; `loose` ones (leaves, decoration: physics cannot see them) by position alone. */
export const player = { screen: uniform(new THREE.Vector2(0.5, 0.5)), depth: uniform(10), feet: uniform(0), open: uniform(0) };
export function seeThrough(material, loose = false) {
  if (material.isMeshBasicMaterial || material.transparent || material.maskNode) return material;
  const d = screenUV.sub(player.screen).mul(vec2(screenSize.x.div(screenSize.y), 1)).length(), hole = smoothstep(0.2, 0.1, d).mul(loose ? 0.92 : player.open.mul(0.92));
  const front = positionView.z.negate().lessThan(player.depth.sub(1.1)).and(positionWorld.y.greaterThan(player.feet.add(0.25)));
  material.maskNode = front.not().or(interleavedGradientNoise(screenCoordinate.xy).greaterThan(hole)); return material;
}
