// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Default picture quality: physical sky, sky light, cascaded shadows, ambient occlusion, bloom, water. All from Three.js, wired once.
import { costly as lensy } from './needs.js';
import * as THREE from 'three/webgpu';
import { still, common } from './still.js';
import { pass, mrt, normalView, screenUV, builtinAOContext, fog, rangeFogFactor, positionWorld, positionWorldDirection, positionLocal, positionView, cameraPosition, normalize, vec4, vec3, vec2, float, time, mx_noise_float, mx_worley_noise_vec2, viewportLinearDepth, linearDepth, cameraNear, cameraFar, color, mix, smoothstep, transformNormalToView, Fn, dot, exp, pow, uniform, interleavedGradientNoise, screenCoordinate, screenSize, rtt, uv, luminance, textureBicubicLevel, floor, hash, max, texture, equirectUV } from 'three/tsl';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { SunLightNode } from 'three/addons/lights/SunLightNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bilateralBlur } from 'three/addons/tsl/display/BilateralBlurNode.js';
import { clouds } from './clouds.js';
SunLight.registerNode(SunLightNode);

/** clouds: how much of the sky they cover. air: how fast things far away take on the colour of the air. */

/** Evening light, colours as light (they may be brighter than 1), towards the sun and away from it. Its mood: the sun 13 degrees high behind what one looks at, a sky far brighter than the ground, warm light against cool shadows. */
const EVENING = { horizon: [1.45, 0.6, 0.16], away: [0.42, 0.33, 0.42], mid: [0.72, 0.4, 0.27], midAway: [0.25, 0.27, 0.43], zenith: [0.12, 0.18, 0.33], zenithAway: [0.06, 0.125, 0.27], light: [1, 0.58, 0.27], power: 9.5, fill: [[0.6, 0.62, 0.85], [0.75, 0.45, 0.28], 0.35], floor: [0.2, 0.135, 0.095], env: 0.5, exposure: 0.95, tone: 'film', clouds: [[2.1, 0.82, 0.25], [0.6, 0.31, 0.27]], cloudsAway: [[0.7, 0.4, 0.37], [0.22, 0.21, 0.33]], air: 0.006, haze: [[1.25, 0.62, 0.27], [0.33, 0.29, 0.35]], contact: 1.25, eve: 1, soft: 0, mist: 0 };
/** Two kinds of evening on purpose, neither is the better one. EVENING: clear air, a sun with an edge, crisp shapes. LOW: the sun just over the hills: its light melts into the mist over ground and water, violet sky above, lamps begin to count. soft: how much the sun melts into the air; mist: how thick the air is near the ground. */
const LOW = { ...EVENING, horizon: [1.1, 0.43, 0.17], away: [0.25, 0.19, 0.3], mid: [0.52, 0.27, 0.33], midAway: [0.15, 0.145, 0.29], zenith: [0.04, 0.078, 0.19], zenithAway: [0.04, 0.078, 0.19], light: [1, 0.44, 0.2], power: 5, fill: [[0.5, 0.48, 0.8], [0.6, 0.38, 0.3], 0.35], floor: [0.12, 0.09, 0.085], env: 0.7, exposure: 1.08, clouds: [[1.75, 0.62, 0.27], [0.3, 0.16, 0.23]], cloudsAway: [[0.34, 0.22, 0.32], [0.1, 0.095, 0.18]], haze: [[0.72, 0.31, 0.15], [0.17, 0.13, 0.2]], soft: 1, mist: 1 };
const SKIES = {
  day: { sun: [-9, 15, 9], horizon: '#c4e8fa', zenith: '#1f7fd6', light: '#fff0d2', power: 3.1, fill: ['#cfeaff', '#7fb08a', 0.75], env: 0.55, exposure: 1, clouds: ['#ffffff', '#a9bfd6', 0.42], air: 0.0045 },
  sunset: { sun: [-12, 3.46, -8], ...EVENING, clouds: [...EVENING.clouds, 0.45] },
  overcast: { sun: [-6, 18, 8], horizon: '#dfe8ee', zenith: '#8fa9bd', light: '#f4f6ff', power: 1.5, fill: ['#eef4fa', '#6f7a72', 0.75], env: 0.5, exposure: 1, contrast: 1.5, contact: 1.8, clouds: ['#f4f7fa', '#9dacb9', 1], air: 0.009 },
  dawn: { sun: [12, 1.9, -7], ...EVENING, soft: 0.7, mist: 1.6, horizon: [1.25, 0.72, 0.42], away: [0.42, 0.42, 0.55], mid: [0.72, 0.55, 0.5], midAway: [0.3, 0.36, 0.55], zenith: [0.16, 0.26, 0.46], zenithAway: [0.1, 0.19, 0.38], light: [1, 0.7, 0.45], power: 8.5, fill: [[0.62, 0.7, 0.95], [0.7, 0.55, 0.45], 0.45], env: 0.62, clouds: [[1.8, 1.1, 0.7], [0.6, 0.45, 0.45], 0.45], cloudsAway: [[0.75, 0.6, 0.62], [0.3, 0.32, 0.45]], haze: [[1.1, 0.75, 0.5], [0.4, 0.42, 0.52]] },
  dusk: { sun: [-9.88, 1.2, -1.56], ...LOW, clouds: [...LOW.clouds, 0.42] },
  night: { sun: [-7, 11, -9], horizon: '#2a3a5e', zenith: '#0a0f20', light: '#c2d0ec', power: 1.6, fill: ['#8597c2', '#2e3344', 0.72], env: 0.75, exposure: 1.25, night: true, stars: 1, clouds: ['#6e7fa6', '#141a2c', 0.4], air: 0.006 },
  city: { sun: [-7, 14, 8], horizon: '#43356a', zenith: '#0d0f24', light: '#b4c0ff', power: 0.8, fill: ['#8f93d0', '#4a3c50', 1.15], env: 0.9, exposure: 1.25, night: true, stars: 0.15, moon: 0, clouds: ['#5a4a80', '#1a1732', 0.55], air: 0.004 },
  storm: { sun: [-6, 16, 8], horizon: '#8794a0', zenith: '#3c4753', light: '#d5e0f0', power: 0.9, fill: ['#b9c8d8', '#545c60', 0.7], env: 0.45, exposure: 1, contrast: 1.4, contact: 1.7, clouds: ['#98a5b2', '#39434e', 1], air: 0.01 },
  snow: { sun: [-11, 9, 7], horizon: '#c9d9ea', zenith: '#6f97c4', light: '#ffeacc', power: 2.5, fill: ['#cfe0f5', '#8fa3bd', 0.7], env: 0.6, exposure: 1, clouds: ['#fff6ea', '#a9b9cd', 0.45], air: 0.007 },
};
/** Everything about sky, light and weather as plain numbers, colours and directions, so that one state can turn into another while the game runs (moods). */
function weigh(scene, m, shot) {
  const flat = !shot && !SKIES[m.sky], named = SKIES[m.sky] ?? SKIES.day, own = m.sky === scene.sky && scene.look.sky, base = shot ? shot.mean < 0.09 ? SKIES.night : SKIES.day : own ? { ...named, ...(named.eve ? follow(named, own) : {}), ...(named.eve ? {} : { away: own.horizon ? undefined : named.away }), ...own, fill: own.up ? [own.up, ...named.fill.slice(1)] : named.fill, clouds: own.clouds ? [...own.clouds, named.clouds[2]] : named.clouds } : named, p = shot ? { ...base, sun: shot.sun, horizon: shot.horizon, power: shot.power, env: 1, fill: [shot.horizon, base.fill[1], 0.12], stars: 0, clouds: [0, 0, 0] } : base, { look } = scene, W = m.weather, C = (c) => Array.isArray(c) ? new THREE.Color(...c) : new THREE.Color(c), eve = !flat && !shot && p.eve ? 1 : 0, sea = ['islands', 'sea'].includes(scene.backdrop), night = p.night ? 1 : 0, plain = sea || flat;
  const cover = flat ? look.clouds ?? 0 : shot ? 0 : Math.max(look.clouds ?? (sea || scene.backdrop === 'clouds' ? 0 /* these have real ones */ : p.clouds[2]), look.clouds == null && W.rain ? 0.8 : 0);
  return { sun: new THREE.Vector3(...(m.sun ?? look.sun ?? p.sun)).normalize(), horizon: C(flat ? m.sky : p.horizon), away: C(flat ? m.sky : p.away ?? p.horizon) /* the horizon on the side without the sun */, zenith: flat ? C(m.sky).lerp(C('#1f6fc4'), 0.35) : C(p.zenith), light: C(p.light), power: p.power, up: C(p.fill[0]), down: sea || night || eve ? C(p.fill[1]) : C(p.fill[1]).lerp(C('#857867'), 0.7), fill: p.fill[2] * look.ambient, env: p.env * look.ambient, exposure: p.exposure * look.exposure * (m.exposure ?? 1), night, stars: p.stars ?? 0, moon: night && p.moon !== 0 ? 1 : 0, disc: cover > 0.7 ? 0 : 5, eve, contact: p.contact ?? 1, soft: p.soft ?? 0, mist: p.mist ?? 0, mid: C(p.mid ?? p.horizon), midAway: C(p.midAway ?? p.horizon), zenithAway: C(p.zenithAway ?? p.zenith), cloudLitAway: C(p.cloudsAway?.[0] ?? p.clouds[0]), cloudShadeAway: C(p.cloudsAway?.[1] ?? p.clouds[1]), hazeSun: C(p.haze?.[0] ?? p.horizon), hazeAway: C(p.haze?.[1] ?? p.horizon),
    cover, cloudLit: C(p.clouds[0]), cloudShade: C(p.clouds[1]), floor: eve && !sea ? C(p.floor) : night ? C('#0c1220') : sea ? C('#6fae9a') : C(p.horizon).lerp(C('#7d7264'), 0.65), air: p.air, flat: plain ? 1 : 0, airGain: night ? 0.5 : 1.15, airSide: plain ? 0 : night ? 0.15 : 0.6, haze: Math.min(1, (W.fog ?? 0) * 0.75), contrast: look.contrast * (p.contrast ?? 1) * (plain ? 0.35 : night ? 0.6 : 1),
    ...Object.fromEntries(['rain', 'snow', 'fog', 'petals', 'leaves', 'fireflies', 'dust', 'lightning', 'wet'].map((k) => [k, W[k] ?? 0])), wind: W.wind ?? 0.15, white: W.snow && W.cover !== 0 ? W.cover ?? Math.min(1, W.snow) : 0 };
}
/** An evening sky has many colours; whoever sets a few of them gets the others to match. */
function follow(named, own) {
  const c = (v) => (Array.isArray(v) ? new THREE.Color(...v) : new THREE.Color(v)), Z = c(own.zenith ?? named.zenith), H = c(own.horizon ?? named.horizon), A = own.away ? c(own.away) : own.horizon ? H.clone().lerp(Z, 0.5).multiplyScalar(0.6) : c(named.away), out = {};
  if (own.horizon) Object.assign(out, { away: A, mid: H.clone().lerp(Z, 0.5), haze: [H.clone().multiplyScalar(0.75), A.clone().multiplyScalar(0.65)] }); if (own.away) out.haze = [out.haze?.[0] ?? named.haze[0], A.clone().multiplyScalar(0.65)];
  if (own.horizon || own.away || own.zenith) out.midAway = A.clone().lerp(Z, 0.5); if (own.zenith) out.zenithAway = own.zenith;
  if (own.clouds) out.cloudsAway = [c(own.clouds[0]).lerp(A, 0.6), c(own.clouds[1]).multiplyScalar(0.6)]; return out;
}
/** The same for a page of facts, without a browser. */
export const light = (scene) => ({ ...weigh(scene, scene, null), tone: scene.look.tone ?? (scene.style ? 'neutral' : SKIES[scene.sky]?.tone ?? 'neutral') });
const TONE = { neutral: THREE.NeutralToneMapping, film: THREE.ACESFilmicToneMapping, soft: THREE.AgXToneMapping, plain: THREE.LinearToneMapping };
export async function createLook(scene, container, files) {
  const shot = /\.\w+$/.test(scene.sky) ? await (await import('./pictures.js')).panorama(scene.sky, files[scene.sky]) : null;
  const phone = matchMedia('(pointer: coarse)').matches; if (phone) scene.look = { ...scene.look, gi: 0, reflect: 0, motion: 0, blur: 0 };
  const look = scene.look, preset = shot ? shot.mean < 0.09 ? SKIES.night : SKIES.day : SKIES[scene.sky] ?? SKIES.day;
  // now: the state at this moment; u: the same as shader inputs. every: all states the scene can get into decide which parts the shaders need.
  const rest = { sky: scene.sky, weather: scene.weather, style: scene.style }, now = weigh(scene, rest, shot), every = [weigh(scene, rest, shot), ...Object.values(scene.moods).map((m) => weigh(scene, { ...rest, ...m }, shot))], any = (k) => every.some((s) => s[k] > 0), most = (k) => Math.max(...every.map((s) => s[k])), styles = [...new Set([scene.style, ...Object.values(scene.moods).map((m) => m.style ?? null)])], drawn = styles.some(Boolean);
  const u = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, common(v)])); if (!drawn && styles.length > 1) styles.length = 1;
  const renderer = new THREE.WebGPURenderer({ antialias: true, powerPreference: 'high-performance' });
  // More lamps than can be counted for every pixel: the picture is divided into cells, and each cell knows its own few lamps.
  if (scene.lights.length > 12 && !phone && look.ao) { const { ClusteredLighting } = await import('three/addons/lighting/ClusteredLighting.js'); renderer.lighting = new ClusteredLighting(scene.lights.length + 64, 40, 24, 48); }
  await renderer.init(); const calm = still(renderer);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = TONE[look.tone ?? (scene.style || shot ? 'neutral' : preset.tone ?? 'neutral')]; renderer.toneMappingExposure = now.exposure;
  container.appendChild(renderer.domElement);
  const costly = lensy(look);
  const stage = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, scene.camera.first ? 0.1 : Math.min(0.4, 0.1 * Math.max(1, scene.look.view / 260)) /* far sight needs a farther near end, or roads flicker through the ground */, Math.max(600, scene.look.view * 2.4)), sunDir = now.sun;

  /** Which way along the ground, as a unit vector; (0, 0) straight up or down. normalize() of (0, 0) is 0/0 = NaN, and a NaN or a
   *  base below 0 under a fractional pow() spreads through the reflections into black blocks (ENG-11; a sun straight overhead made the whole picture black). */
  const alongGround = (v) => v.xz.div(v.xz.length().max(1e-6));
  const west = (dir) => every.every((s) => s.away.equals(s.horizon)) ? u.horizon : mix(u.away, u.horizon, toSun(dir).pow(1.6)), bottom = u.horizon, top = u.zenith, flash = common(0);
  const toSun = (dir) => dot(alongGround(dir), alongGround(u.sun)).mul(0.5).add(0.5).clamp(0, 1), evening = Fn(([dir]) => { const y = dir.y.max(0), w = toSun(dir), s = dot(dir, u.sun).max(0); // warm far up on the side of the sun, blue only high above and behind
    return mix(mix(mix(u.away, u.horizon, w.pow(u.soft.mul(1.8).add(2.2))), mix(u.midAway, u.mid, w.pow(2)), smoothstep(0, 0.26, y)), mix(u.zenithAway, u.zenith, w), smoothstep(0.14, 0.85, y)).add(vec3(1, 0.5, 0.17).mul(pow(s, 5).mul(u.soft.mul(-0.42).add(0.42)))).add(mix(vec3(1, 0.62, 0.3).mul(pow(s, 90).mul(0.9).add(smoothstep(0.99965, 0.9998, s).mul(u.disc.mul(5.2)))), vec3(1.2, 0.5, 0.16).mul(pow(s, 30).mul(0.5)).add(vec3(2.4, 1.25, 0.5).mul(pow(s, 300)).add(vec3(3, 2, 1.1).mul(pow(s, 3500))).mul(u.disc.mul(0.2))), u.soft)); /* soft: no edge anywhere */ });
  const sunlit = Fn(([dir]) => { const h = dir.y.max(0), glow = dot(dir, u.sun).max(0); return mix(west(dir), top, float(1).sub(exp(h.mul(-4.2)))).add(vec3(1, 0.85, 0.6).mul(pow(glow, 40).mul(0.25).add(pow(glow, 6).mul(0.1)))).add(vec3(1, 0.9, 0.7).mul(pow(glow, 900).mul(u.disc))); });
  // Night: moon and stars instead of the sun's glow. Fog hides the sky near the horizon; lightning lights up all of it.
  const nightly = Fn(([dir]) => { const h = dir.y.max(0), m = dot(dir, u.sun).max(0), base = mix(bottom, top, float(1).sub(exp(h.mul(-4.2)))).toVar(); if (any('moon')) base.addAssign(vec3(0.6, 0.75, 1).mul(pow(m, 24).mul(0.16)).add(vec3(1, 0.97, 0.88).mul(smoothstep(0.99925, 0.99945, m)).mul(mx_noise_float(dir.mul(60)).mul(0.25).add(1.5))).mul(u.moon)); return base; });
  const starry = Fn(([dir]) => { const q = dir.mul(110), c = floor(q), k = hash(c.x.mul(157).add(c.y.mul(2713)).add(c.z.mul(41)).add(99999)), d = q.sub(c).sub(0.5).length(); return vec3(0.85, 0.92, 1).mul(smoothstep(0.988, 1, k)).mul(smoothstep(0.32, 0.05, d)).mul(time.mul(k.mul(9).add(1)).add(k.mul(900)).sin().mul(0.3).add(0.8)).mul(smoothstep(0.02, 0.35, dir.y)).mul(u.stars.mul(2.2)); });
  const skyIn = (dir, still) => { const day = (d) => !any('eve') ? sunlit(d) : every.every((s) => s.eve) ? evening(d) : mix(sunlit(d), evening(d), u.eve); let c = !any('night') ? day(dir) : every.every((s) => s.night) ? nightly(dir) : mix(day(dir), nightly(dir), u.night); if (any('stars') && !still) c = c.add(starry(dir)); if (any('haze')) c = mix(c, bottom, exp(dir.y.max(0).mul(-3.2)).mul(u.haze)); return any('lightning') && !still ? c.add(vec3(0.5, 0.56, 0.75).mul(flash)) : c; };
  const cloudy = any('cover') ? clouds(renderer, { cover: u.cover, sun: u.sun, light: any('eve') ? (d) => mix(u.cloudLitAway, u.cloudLit, toSun(d).pow(1.6)) : () => u.cloudLit, shade: any('eve') ? (d) => mix(u.cloudShadeAway, u.cloudShade, toSun(d).pow(2)) : () => u.cloudShade, night: u.night }) : (d, c) => c;
  const dome = new THREE.Scene(), shell = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide })), ground = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 12, 0, 6.3, Math.PI * 0.53, 1.5), new THREE.MeshBasicMaterial({ side: THREE.BackSide }));
  shell.material.colorNode = skyIn(normalize(positionLocal), true); ground.material.color = now.floor; dome.add(shell, ground);
  const lens0 = new THREE.PMREMGenerator(renderer), around = lens0[shot ? 'fromEquirectangular' : 'fromScene'](...(shot ? [shot.map] : [dome, 0.02])); stage.environment = around.texture; stage.environmentIntensity = now.env;
  stage.backgroundNode = shot ? texture(shot.map, equirectUV(positionWorldDirection)) : cloudy(positionWorldDirection, skyIn(positionWorldDirection));
  // Air: far things fade, and towards the sun the air itself shines.
  const ray = positionWorld.sub(cameraPosition), air = any('airSide') ? mix(west(ray.normalize()), u.light.mul(u.airGain), pow(dot(ray.normalize(), u.sun).max(0), 5).mul(u.airSide)) : bottom, sight = look.view / 260, /* 1: as far as one sees by default */ clear = () => rangeFogFactor(45 * sight, 190 * sight), deep = () => float(1).sub(exp(ray.length().sub(6).max(0).mul(u.air).mul(-0.62 / sight))).mul(0.92).max(rangeFogFactor(60 * sight, 260 * sight)), thick0 = !any('flat') ? deep() : every.every((s) => s.flat) ? clear() : mix(deep(), clear(), u.flat), near = dot(ray.normalize(), u.sun).max(0), late = any('eve') ? mix(u.hazeAway, u.hazeSun, pow(near, 4)).add(vec3(1.2, 0.5, 0.16).mul(pow(near, 30).mul(u.soft.mul(0.3)))) : null, // the mist lies low, and where the sun stands behind it, it shines
    far = ray.length().div(sight), thick1 = late ? mix(thick0, float(1).sub(exp(far.mul(0.0052).pow(2).negate())), u.eve) : thick0, thin = any('mist') ? float(1).sub(float(1).sub(thick1).mul(exp(far.sub(14).max(0).mul(-0.0032).mul(u.mist).mul(exp(positionWorld.y.max(0).mul(-0.2)))))) : thick1; stage.fogNode = fog(late ? mix(air, late, u.eve) : air, thin);
  const hemi = new THREE.HemisphereLight('#fff', '#fff', now.fill); hemi.color = now.up; hemi.groundColor = now.down; stage.add(hemi);

  const sun = new SunLight('#fff', now.power); sun.color = now.light; sun.position.copy(sunDir); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.camera.far = 70; sun.shadow.normalBias = 0.05; sun.shadow.bias = -0.0002; sun.shadow.radius = 2; stage.add(sun); if (renderer.backend.isWebGPUBackend && !phone && any('eve')) (await import('./shade.js')).softShadow(sun);

  const main = pass(stage, camera); let out = main;
  const film = costly ? await import('./lens.js') : null; let pre = null, optics = null; const corners = uniform(1); if (look.ao || drawn || costly) {
    pre = pass(stage, camera, { samples: 0 }); pre.transparent = false; pre.setResolutionScale(drawn || costly ? 1 : 0.5); pre.setMRT(film ? film.notes(look) : mrt({ output: normalView }));
    if (look.ao) {
    const n = pre.getTextureNode(), d = pre.getTextureNode('depth'), occ = ao(d, n, camera); occ.radius.value = 0.6; occ.samples.value = 10; const soft = bilateralBlur(occ.getTextureNode(), null, 3, 0.8);
    main.contextNode = builtinAOContext(mix(float(1), soft.getTextureNode().sample(screenUV).r.pow(u.contact), corners)); const others = drawn || costly; for (const n of [occ, soft]) { const own = n.setup.bind(n); let made = null; n.setup = (b) => made ??= own(b); } /* every new material asks for it again, and Three.js would build both shaders anew each time */ for (const n of [occ, soft, ...(others ? [] : [pre])]) { const own = n.updateBefore.bind(n); n.updateBefore = (f) => corners.value ? own(f) : undefined; } }
  }
  if (film) { optics = film.lens({ main, pre, look, camera, sunDir, tint: u.light }); out = optics.light(out); }
  const glow = look.bloom ? uniform(0.18 * look.bloom) : null; if (glow) out = out.add(softGlow(main.getTextureNode(), any('eve') ? u.eve.mul(2.4).add(1.01) : 1.01).mul(glow));
  if (optics) out = optics.camera(out);
  // One finished picture per art style the scene can have; only the one in use is drawn.
  const shows = new Map(); for (const style of styles) { const p = new THREE.RenderPipeline(renderer); let o = look.contrast && !style ? graded(out, u.contrast, any('eve') ? u.eve : null) : out; if (optics) o = optics.last(o); if (style) { p.outputColorTransform = false; o = (await import('./style.js')).restyle(style, o, pre, renderer); } p.outputNode = o; shows.set(style, p); }
  const pipeline = shows.get(scene.style);

  let quality = 1, seen = 0, work = 0, since = 0, thrift = 0;
  let lens = 50; let sharp = 0; const resize = () => { if (!innerWidth || !innerHeight) return; /* a hidden frame has no size, and the graphics card refuses pictures without one */ sharp = devicePixelRatio; renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.25 : 1.5) * look.resolution * quality); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.fov = camera.aspect < 1 ? Math.min(90, lens + 16) : lens; /* upright phone: show more to the sides */ camera.updateProjectionMatrix(); };
  addEventListener('resize', resize); resize();
  /** Looks around once from a point; everything shiny then mirrors the real place instead of only the sky. */
  const mirrorEye = new THREE.PMREMGenerator(renderer); let taken = null; const surroundings = (at, open = 1) => { view.open = open; view.mirror = at; const rain = []; stage.traverse((o) => { if (o.visible && (o.isPoints || o.isSprite || o.userData.fx && o.isInstancedMesh || renderer.samples && [o.material].flat().some((m) => m?.userData.deep))) { rain.push(o); o.visible = false; } }); stage.environment = around.texture; stage.environmentIntensity = now.env; const made = mirrorEye.fromScene(stage, 0, 0.25, 150, { size: 512, position: new THREE.Vector3(...at), renderTarget: taken }); taken = made; for (const o of rain) o.visible = true; stage.environment = made.texture; stage.environmentIntensity = 0.7 + 0.3 * look.ambient; hemi.intensity = now.fill * open; /* under a roof the sky gives no light */ };
  /** The numbers of `now` take effect. */
  const settle = () => { for (const k in now) if (typeof now[k] === 'number') u[k].value = now[k]; sun.position.copy(now.sun); sun.intensity = now.power; hemi.intensity = now.fill * view.open; if (!taken) stage.environmentIntensity = now.env; renderer.toneMappingExposure = now.exposure; };
  /** What shiny things mirror and the light of the sky follow. */
  const reflectNow = () => { if (taken) surroundings(view.mirror, view.open); else if (!shot) lens0.fromScene(dome, 0.02, 0.1, 100, { renderTarget: around }); };
  let turns = 0; const view = { shows, main, calm, glow, open: 1, surroundings, renderer, stage, camera, sun, pipeline, preset, now, u, any, most, sunDir, hemi, flash, ambient: look.ambient, fogColor: air, thin, focus: new THREE.Vector3(), optics, fov(degrees) { lens = degrees; resize(); }, render: () => { if (thrift) sun.shadow.needsUpdate = ++turns % 2 === 0; pipeline.render(); }, tick() {}, turn() {}, rehearse() {}, /** After changing `now` by hand. */ refresh() { settle(); reflectNow(); },
    /** Weak PC: after 1.5 seconds below 50 fps, save on what is slow. Processor (busy: milliseconds our own code took): shadows every other frame, then no contact shadows. Graphics card: lower the resolution one step, at most twice. */
    pace(dt, busy = 0) { if (sharp !== devicePixelRatio) resize(); /* moved to another screen: the window keeps its size, nobody else tells */ seen++; work += busy; since += dt; if (since < 1.5 || seen < 10) return; const rate = seen / since, own = work / seen > 9; /* our own code is what takes so long */ if (rate < (own ? 56 : 50) && document.hasFocus()) { if (own && thrift < 2) view.save(thrift + 1); else if (rate < 50 && quality > (phone ? 0.45 : 0.6)) { quality -= 0.2; resize(); } } seen = work = since = 0; },
    /** 0: everything. 1: shadows every other frame. 2: also no contact shadows, which leaves out a whole pass over the scene. */
    save(n) { thrift = n; sun.shadow.autoUpdate = !n; corners.value = n > 1 ? 0 : 1; }, get saving() { return thrift; }, backend: renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2',
    finish: () => renderer.backend.isWebGPUBackend ? renderer.backend.device.queue.onSubmittedWorkDone() : Promise.resolve(renderer.backend.gl.finish()) };
  if (Object.keys(scene.moods).length) Object.assign(view, (await import('./mood.js')).createMoods({ scene, rest, renderer, shows, now, settle, reflectNow, weigh: (m) => weigh(scene, m, shot), mirrored: () => !!taken })); return view;
}

/** The last touch of a photograph: deeper shadows, clear lights, a little darker towards the corners. */
function graded(c, k, eve) { const v = max(vec4(c).rgb, vec3(0)), l = luminance(v).max(0.0001), curved = l.div(0.2).pow((eve ? k.mul(0.22).mul(mix(1, k.sub(1).max(0), eve)) : k.mul(0.22)).add(1)).mul(0.2), q = screenUV.sub(0.5), split = eve ? mix(vec3(1), mix(vec3(0.95, 0.98, 1.08), vec3(1.05, 1, 0.93), smoothstep(0.03, 0.5, l)).mul(1.075), eve) : float(1); /* cool shadows against warm light */ return vec4(v.mul(curved.div(l)).mul(split).mul(float(1).sub(dot(q, q).mul(k.mul(0.62)))), 1); }

/** Same look as the Three.js bloom (threshold 1, radius 0.4) with one small pass instead of eleven: the bright parts go to a quarter-size picture, its mip levels are the blur. */
function softGlow(src, full) { // full: the brightness that glows entirely; close to 1 it draws a visible ring into the sky around an evening sun
  const bright = Fn(() => { const px = vec2(1).div(vec2(src.size(0))), sum = vec3(0).toVar(); for (const [x, y] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = src.sample(uv().add(px.mul(vec2(x, y)))).rgb.toVar(); sum.addAssign(c.mul(smoothstep(1, full, luminance(c))).min(20)); } return vec4(sum.mul(0.25), 1); });
  const small = rtt(bright(), null, null, { resolutionScale: 0.25, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
  return [0.68, 0.64, 0.6, 0.56, 0.52].map((k, i) => textureBicubicLevel(small, float(i)).rgb.mul(k)).reduce((a, b) => a.add(b));
}

/** Animated sea: ripples, sky reflection, drifting light lines. With `shore`, water gets clear and foamy where the ground is close below. */
export function waterMaterial(shore = true) {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.12, metalness: 0, envMapIntensity: 0.9, transparent: shore, depthWrite: !shore }); m.userData.sea = true;
  const p = positionWorld.xz, h = (q) => mx_noise_float(vec3(q.x.mul(0.55), q.y.mul(0.8), time.mul(0.45))).mul(0.6).add(mx_noise_float(vec3(q.x.mul(1.9).add(time.mul(0.3)), q.y.mul(2.3), time.mul(0.7))).mul(0.22));
  const e = 0.12, near = smoothstep(90, 15, positionWorld.sub(cameraPosition).length()), a = h(p);
  const slope = vec2(h(p.add(vec2(e, 0))).sub(a), h(p.add(vec2(0, e))).sub(a)).div(e).mul(near.mul(0.16).add(0.02));
  m.normalNode = transformNormalToView(normalize(vec3(slope.x.negate(), 1, slope.y.negate())));
  const cell = mx_worley_noise_vec2(vec3(p.x.mul(0.3), p.y.mul(0.3), time.mul(0.12))), line = smoothstep(0.09, 0.02, cell.y.sub(cell.x)).mul(near).mul(0.3);
  const lines = shore ? line.mul(0.35) : line, open = mix(mix(color('#0f74b8'), color('#35b4d6'), mx_noise_float(p.mul(0.09)).mul(0.5).add(0.4)), color('#d8f6ff'), lines);
  if (!shore) { m.colorNode = open; return m; } m.userData.deep = true;
  const gap = viewportLinearDepth.sub(linearDepth()).mul(cameraFar.sub(cameraNear)), thick = gap.lessThan(0).select(float(50), gap), /* below 0: edge pixel of something in front, not shallow water */ foam = smoothstep(0.34, 0.12, thick.add(a.mul(0.22)));
  m.colorNode = mix(mix(color('#4fd8cc'), open, smoothstep(0.3, 5, thick)), color('#ffffff'), foam.mul(0.9));
  m.opacityNode = mix(smoothstep(0, 5, thick).mul(0.56).add(0.4), float(0.9), foam);
  return m;
}

/** What hides the player opens a soft dithered hole. Solid things do it only while `open` says that something really is in the way; `loose` ones (leaves, decoration: physics cannot see them) by position alone. */
export const player = { screen: common(new THREE.Vector2(0.5, 0.5)), depth: common(10), feet: common(0), open: common(0) };
export function seeThrough(material, loose = false) {
  if (material.isMeshBasicMaterial || material.transparent || material.maskNode) return material;
  const d = screenUV.sub(player.screen).mul(vec2(screenSize.x.div(screenSize.y), 1)).length(), hole = smoothstep(0.2, 0.1, d).mul(loose ? 0.92 : player.open.mul(0.92));
  const front = positionView.z.negate().lessThan(player.depth.sub(1.1)).and(positionWorld.y.greaterThan(player.feet.add(0.25)));
  material.maskNode = front.not().or(interleavedGradientNoise(screenCoordinate.xy).greaterThan(hole)); return material;
}
