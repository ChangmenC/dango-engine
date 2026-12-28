// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Lamps, neon signs and running effects (fire, smoke, sparks, mist, portal, light shafts). Loaded only when a scene has one.
import * as THREE from 'three/webgpu';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { Fn, attribute, uniform, positionWorld, positionView, screenCoordinate, interleavedGradientNoise, texture, uv, vec2, vec3, vec4, float, color, time, hash, instanceIndex, fract, sin, cos, exp, pow, mix, smoothstep, normalize, cross, length, atan, positionGeometry, positionLocal, cameraPosition, mx_noise_float, varying, viewportLinearDepth, linearDepth, cameraNear, cameraFar, dot, normalView, positionViewDirection } from 'three/tsl';
import { common } from './still.js';
const FEW = 12;
const fx = (o) => { o.userData.fx = true; o.castShadow = o.receiveShadow = false; return o; };
/** 0 when something solid is right behind: hides the hard line where a soft card cuts through a wall. */
/** `deep` marks materials that read the depth picture: they stay out of the photograph shiny things mirror, which has a depth of another kind. */
const deep = (m) => { m.userData.deep = true; return m; }, soft = (d) => smoothstep(0, d, viewportLinearDepth.sub(linearDepth()).mul(cameraFar.sub(cameraNear)));

/** Data for each copy in one draw call. */
const each = (g, name, size, rows) => { g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(rows.flat()), size)); return attribute(name, size === 4 ? 'vec4' : 'vec3'); };
/** Rising cards. k = age 0..1 of a card. All places with the same effect are one draw call and one shader. */
function plume(stage, list, { n, life, rise, spread, size, tint, alpha, add, wobble = 0.25, tall = 0, shape }) {
  const cards = new THREE.PlaneGeometry(1, 1), here = each(cards, 'source', 4, list.flatMap((t) => Array(n).fill([...t.at, t.size]))), s = here.w, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }), id = instanceIndex.mod(n), r = vec4(hash(id), hash(id.add(70001)), hash(id.add(140009)), hash(id.add(210011)));
  const k = fract(time.div(life).mul(r.w.mul(0.5).add(0.75)).add(r.x)), a = r.y.mul(6.283), out = r.z.sqrt().mul(s.mul(spread)), sway = vec2(mx_noise_float(vec3(r.x.mul(90), time.mul(0.9), k.mul(2))), mx_noise_float(vec3(r.y.mul(90), time.mul(0.9), k.mul(2).add(9)))).mul(s.mul(wobble)).mul(k);
  const at = here.xyz.add(vec3(cos(a).mul(out).add(sway.x), k.mul(s.mul(rise)), sin(a).mul(out).add(sway.y))), f = normalize(cameraPosition.sub(at)), right = normalize(cross(vec3(0, 1, 0), f)), up = cross(f, right), turn = tall ? sway.x.mul(0.8) : r.z.mul(6.283).add(time.mul(r.x.sub(0.5))), w = size(k, r).mul(s), g = positionGeometry, q = vec2(g.x.mul(cos(turn)).sub(g.y.mul(sin(turn))), g.x.mul(sin(turn)).add(g.y.mul(cos(turn))));
  deep(m).positionNode = at.add(right.mul(q.x).mul(w)).add(up.mul(tall ? q.y.mul(tall) : q.y).mul(w)); const K = varying(k), R = varying(r.x), p = g.xy.mul(2); m.colorNode = tint(K, R); m.opacityNode = (shape ?? ((p) => pow(smoothstep(1, 0, length(p)), 1.5)))(p, K, R).mul(alpha(K, R)).mul(soft(varying(s.mul(0.3))));
  const mesh = fx(new THREE.Mesh(cards, m)); mesh.count = n * list.length; mesh.frustumCulled = false; mesh.renderOrder = 4; stage.add(mesh); return mesh;
}
const cloudy = (p, K, R) => smoothstep(1, 0.2, length(p)).mul(mx_noise_float(vec3(p.mul(1.6), R.mul(50).add(K.mul(2)))).mul(0.6).add(0.6));
/** Each gets the places that want the same effect in the same colour. */
const MAKE = {
  fire(stage, l, look) {
    // Tongues: noise eats each card away from the outside while it rises, so the edges are ragged and not foggy. By day it covers what is behind, or it would vanish against a bright background.
    const night = !!look.preset.night, hot = night ? 1 : 0.62;
    plume(stage, l, { n: 46, life: 0.85, rise: 1.15, spread: 0.24, wobble: 0.5, tall: 1.9, add: night, size: (k, r) => mix(0.62, 0.2, k).mul(r.w.mul(0.4).add(0.75)), tint: (k) => mix(mix(vec3(2.9, 2, 0.75), vec3(2.6, 0.75, 0.08), smoothstep(0, 0.35, k)), vec3(1.5, 0.16, 0.01), smoothstep(0.35, 1, k)).mul(hot),
      alpha: (k) => smoothstep(0, 0.06, k).mul(night ? 0.5 : 0.8), shape: (p, k, r) => { const body = length(vec2(p.x.mul(p.y.mul(0.35).add(1.15)), p.y.add(0.25).mul(0.9))).oneMinus(), n = mx_noise_float(vec3(p.x.mul(2.1), p.y.mul(1.3).sub(time.mul(2.2)), r.mul(60))).mul(0.45); return smoothstep(0.02, 0.3, body.add(n).sub(k.mul(0.62))); } });
    plume(stage, l, { n: 16, life: 1.7, rise: 2.8, spread: 0.2, wobble: 1.1, add: true, size: (k) => mix(0.05, 0.015, k), tint: () => vec3(5, 1.8, 0.4), alpha: (k) => k.oneMinus() });
  },
  smoke: (stage, l, look, [t] = l) => plume(stage, l, { n: 34, life: 5, rise: 4.2, spread: 0.15, wobble: 0.9, size: (k) => mix(0.35, 2, k), tint: () => color(t.color ?? '#6b6f78'), alpha: (k) => smoothstep(0, 0.12, k).mul(k.oneMinus()).mul(0.34), shape: cloudy }),
  steam: (stage, l, look, [t] = l) => plume(stage, l, { n: 24, life: 2.6, rise: 1.7, spread: 0.12, wobble: 0.5, size: (k) => mix(0.18, 0.85, k), tint: () => color(t.color ?? '#eef3f8'), alpha: (k) => smoothstep(0, 0.15, k).mul(k.oneMinus()).mul(0.24), shape: cloudy }),
  sparks: (stage, l, look, [t] = l) => plume(stage, l, { n: 60, life: 1.1, rise: 1.4, spread: 0.7, wobble: 1.6, add: true, size: (k) => mix(0.07, 0.01, k), tint: () => color(t.color ?? '#ffb43a').mul(5), alpha: (k) => k.oneMinus() }),
  mist: (stage, l, look, [t] = l) => plume(stage, l, { n: 26, life: 9, rise: 0.35, spread: 2.6, wobble: 1.4, size: (k) => mix(1.6, 3.2, k), tint: () => color(t.color ?? '#dfe9f2'), alpha: (k) => smoothstep(0, 0.25, k).mul(smoothstep(1, 0.7, k)).mul(0.13), shape: cloudy }),
  portal(stage, l, look, [t] = l) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false }), p = uv().sub(0.5).mul(2), d = length(p), a = atan(p.y, p.x), swirl = mx_noise_float(vec3(cos(a.add(d.mul(4)).sub(time.mul(1.6))).mul(1.6), sin(a.add(d.mul(4)).sub(time.mul(1.6))).mul(1.6), d.mul(3).add(time.mul(0.7)))).mul(0.5).add(0.5), rim = smoothstep(0.16, 0, d.sub(0.82).abs()), tone = color(t.color ?? '#7a5cff');
    m.colorNode = mix(tone.mul(0.35), tone.mul(1.6).add(0.15), swirl.pow(2)).add(tone.mul(rim).mul(4)); m.opacityNode = smoothstep(1, 0.86, d.add(swirl.mul(0.08)));
    for (const t of l) { const o = fx(new THREE.Mesh(new THREE.PlaneGeometry(2 * t.size, 2.6 * t.size), m)); o.position.fromArray(t.at); o.rotation.y = t.yaw * Math.PI / 180; stage.add(o); }
    plume(stage, l.map((t) => ({ ...t, at: [t.at[0], t.at[1] - 1.1 * t.size, t.at[2]] })), { n: 40, life: 2, rise: 2.2, spread: 0.9, wobble: 0.6, add: true, size: (k) => mix(0.08, 0.02, k), tint: () => tone.mul(3), alpha: (k) => k.oneMinus().mul(smoothstep(0, 0.2, k)) });
  },
  /** Sunlight through an opening of `box` [w, h, length]: a slanted box, filled by looking through it, so it has no visible cards. */
  shaft(stage, l, look) { for (const t of l) {
    const [w, h, len] = t.box ?? [1.4, 1.6, 6], a = t.yaw * Math.PI / 180, dir = look.sunDir.clone().multiplyScalar(-len), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, fog: false });
    const M = new THREE.Matrix4().set(Math.cos(a) * w, 0, dir.x, t.at[0], 0, h, dir.y, t.at[1], -Math.sin(a) * w, 0, dir.z, t.at[2], 0, 0, 0, 1), back = uniform(M.clone().invert()), g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5);
    m.outputNode = Fn(() => {
      const ray = positionWorld.sub(cameraPosition), full = ray.length(), d = ray.div(full), o = back.mul(vec4(cameraPosition, 1)).xyz, v = back.mul(vec4(d, 0)).xyz, A = vec3(-0.5, -0.5, 0).sub(o).div(v), B = vec3(0.5, 0.5, 1).sub(o).div(v), lo = A.min(B), hi = A.max(B);
      const wall = viewportLinearDepth.mul(cameraFar.sub(cameraNear)).add(cameraNear).div(positionView.z.negate()).mul(full), from = lo.x.max(lo.y).max(lo.z).max(0), to = hi.x.min(hi.y).min(hi.z).min(wall), sum = float(0).toVar(), step = to.sub(from).max(0).div(12), j = interleavedGradientNoise(screenCoordinate.xy);
      for (let i = 0; i < 12; i++) { const p = cameraPosition.add(d.mul(from.add(step.mul(j.add(i))))), q = o.add(v.mul(from.add(step.mul(j.add(i))))), rim = smoothstep(0.5, 0.36, q.x.abs()).mul(smoothstep(0.5, 0.36, q.y.abs())); sum.addAssign(rim.mul(q.z.oneMinus().max(0)).mul(mx_noise_float(vec3(p.x.mul(0.9), p.y.mul(0.9).sub(time.mul(0.08)), p.z.mul(0.9))).mul(0.4).add(0.8))); }
      return vec4((t.color ? color(t.color) : look.u.light).mul(sum.mul(step).mul(0.55 * t.size)), 1);
    })();
    const o = fx(new THREE.Mesh(g, deep(m))); o.matrixAutoUpdate = false; o.matrix.copy(M); o.renderOrder = 4; o.frustumCulled = false; stage.add(o);
  } },
};

let drawn = [];
function neonSign(stage, t, wave) {
  const S = 160, lines = t.down ? [...t.text] : t.text.split('\n'), c = document.createElement('canvas'), g = c.getContext('2d'), font = `900 ${S}px "Microsoft YaHei UI","PingFang SC","Noto Sans CJK SC","Arial Black",sans-serif`; g.font = font;
  const wide = Math.max(...lines.map((l) => g.measureText(l).width)), pad = 60, step = S * 1.12; c.width = Math.ceil(wide + pad * 2); c.height = Math.ceil(lines.length * step + pad * 2); g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter';
  lines.forEach((l, i) => { const x = c.width / 2, y = pad + (i + 0.54) * step; g.save(); g.shadowColor = '#0000ff'; g.shadowBlur = 46; g.fillStyle = '#0000ff'; g.fillText(l, x, y); g.restore(); g.strokeStyle = '#00ff00'; g.lineWidth = 13; g.strokeText(l, x, y); g.strokeStyle = '#ff0000'; g.lineWidth = 4; g.strokeText(l, x, y); }); // red: hot core, green: tube, blue: glow
  const map = new THREE.CanvasTexture(c); drawn.push(map); map.colorSpace = THREE.NoColorSpace; map.anisotropy = 8; const p = texture(map), tone = color(t.color), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false });
  m.colorNode = tone.mul(p.b.mul(0.55).add(p.g.mul(2.6))).add(mix(tone, vec3(1), 0.75).mul(p.r).mul(2.6)).mul(wave).mul(t.power); m.opacityNode = p.g.max(p.b.mul(0.6)).clamp(0, 1); const k = t.size / S, w = c.width * k, h = c.height * k, group = new THREE.Group();
  const face = fx(new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)); face.position.z = 0.09; group.add(face);
  if (t.board !== false) { const b = new THREE.Mesh(new THREE.BoxGeometry(w - pad * k * 0.9, h - pad * k * 0.9, 0.12), new THREE.MeshStandardMaterial({ color: '#14151c', roughness: 0.45, metalness: 0.3 })); b.castShadow = true; group.add(b); }
  group.position.fromArray(t.at); group.rotation.y = t.yaw * Math.PI / 180; stage.add(group);
}
/** A flat picture: poster, screen, sticker on a wall. Faces +z; `size` is its height. */
function poster(stage, t, map) {
  const h = t.size, w = h * map.image.width / map.image.height, m = new THREE.MeshStandardNodeMaterial({ map, transparent: true, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); if (t.glow) { m.emissiveMap = map; m.emissive.set('#ffffff'); m.emissiveIntensity = t.glow; }
  o.position.fromArray(t.at); o.rotation.set((t.pitch ?? 0) * Math.PI / 180, t.yaw * Math.PI / 180, 0, 'YXZ'); o.receiveShadow = true; stage.add(o);
}
/** Lamps that shine one way, are a glowing surface, or throw shadows. They are not part of the pool. */
function aimed(stage, l, wave) {
  let p; if (l.panel) { THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init()); p = new THREE.RectAreaLight(l.color, 0, ...l.panel); const face = fx(new THREE.Mesh(new THREE.PlaneGeometry(...l.panel), new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, fog: false }))); face.material.colorNode = color(l.color).mul(wave).mul(2.4 * l.power); face.position.fromArray(l.at); face.lookAt(...l.to); stage.add(face); }
  else if (l.to) { p = new THREE.SpotLight(l.color, 0, l.reach, Math.min(80, l.angle) * Math.PI / 180, 0.45, 1.4); p.target.position.fromArray(l.to); stage.add(p.target); } else p = new THREE.PointLight(l.color, 0, l.reach, 1.6);
  p.position.fromArray(l.at); if (l.panel) p.lookAt(...l.to); if (l.shadow && !l.panel) { p.castShadow = true; p.shadow.mapSize.set(1024, 1024); p.shadow.camera.near = 0.08; p.shadow.camera.far = l.reach; p.shadow.bias = -0.0006; p.shadow.normalBias = 0.03; p.shadow.radius = 3; } p.lamp = l; stage.add(p);
  if (l.beam && !l.panel) { // the air inside the cone
    const len = l.reach * 0.85, r = Math.tan(Math.min(80, l.angle) * Math.PI / 180) * len, m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), k = varying(positionGeometry.y.negate().div(len)); deep(m).colorNode = color(l.color).mul(wave); m.opacityNode = pow(dot(normalView, positionViewDirection).abs(), 2.2).mul(pow(k.oneMinus().max(0), 1.6)).mul(mx_noise_float(positionWorld.mul(1.3).add(vec3(0, time.mul(-0.12), 0))).mul(0.3).add(0.85)).mul(0.3 * l.beam).mul(soft(0.6));
    const o = fx(new THREE.Mesh(new THREE.ConeGeometry(r, len, 48, 1, true).translate(0, -len / 2, 0), m)); o.position.fromArray(l.at); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...l.to).sub(o.position).normalize()); o.renderOrder = 4; stage.add(o);
  } return p;
}
const wobble = (f, clock, i) => { if (!f) return 1; const n = Math.sin(clock * 11 + i * 9) * Math.sin(clock * 7.3 + i * 4) * Math.sin(clock * 3.1 + i), cut = Math.sin(clock * 1.3 + i * 5) > 0.93 && Math.sin(clock * 47) > 0 ? 0.75 : 0; return Math.max(0.08, 1 - f * (0.25 + 0.25 * n + cut)); };

export function createEffects({ scene, look, pics }) {
  const { stage, u, now } = look, waves = new Map(), list = scene.lights, haze = u.night.mul(0.154).add(0.126).add(u.fog.add(u.rain.mul(0.4)).min(1).mul(0.5));
  for (const l of list) waves.set(l, common(1));
  const sorts = new Map(); for (const t of scene.effects) if (t.kind === 'picture') poster(stage, t, pics.get(t.file)); else if (t.kind === 'neon') neonSign(stage, t, waves.get(list.find((l) => l.id === t.id)) ?? float(1)); else if (t.kind === 'effect') { const k = `${t.effect}|${t.color ?? ''}`; sorts.has(k) ? sorts.get(k).push(t) : sorts.set(k, [t]); }
  for (const l of sorts.values()) MAKE[l[0].effect](stage, l, look);
  // A soft glow around each lamp; it grows with fog and rain.
  const halos = list.filter((l) => l.halo && !l.panel); let shine = null; if (halos.length) { const card = new THREE.PlaneGeometry(1, 1), here = each(card, 'source', 4, halos.map((l) => [...l.at, l.reach * 0.42 * l.halo])), tone = each(card, 'tone', 3, halos.map(() => [0, 0, 0])), m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), c = here.xyz, f = normalize(cameraPosition.sub(c)), right = normalize(cross(vec3(0, 1, 0), f)), g = positionGeometry, s = here.w; deep(m).positionNode = c.add(right.mul(g.x).add(cross(f, right).mul(g.y)).mul(s)).add(f.mul(0.15)); m.colorNode = varying(tone); m.opacityNode = pow(smoothstep(1, 0, length(g.xy.mul(2))), 3).mul(haze).mul(soft(0.5)); const o = fx(new THREE.Mesh(card, m)); o.count = halos.length; o.frustumCulled = false; o.renderOrder = 3; stage.add(o);
    const own = halos.map((l) => new THREE.Color(l.color)), data = card.attributes.tone; data; shine = () => { halos.forEach((l, i) => { const w = waves.get(l).value, c = own[i]; data.setXYZ(i, c.r * w, c.g * w, c.b * w); }); data.needsUpdate = true; }; }
  // On phones real light sources cost too much time per pixel: a fixed number of them serves the lamps nearest to the player. Elsewhere every lamp is real (cells, see look.js).
  const special = list.filter((l) => l.to || l.shadow).slice(0, 8).map((l) => aimed(stage, l, waves.get(l))), many = list.filter((l) => !special.some((p) => p.lamp === l));
  const POOL = look.renderer.lighting.maxLights ? Infinity : FEW, pool = many.slice(0, POOL).map((l) => { const p = new THREE.PointLight(l.color, 0, l.reach, 1.6); fx(p); p.lamp = l; stage.add(p); return p; }), spot = new THREE.Vector3();
  const far = (l) => spot.fromArray(l.at).distanceTo(look.focus) - l.reach;
  const signs = drawn; drawn = []; return { free() { for (const t of signs) t.dispose(); }, tick(clock, dt) { const night = 1.5 + 1.5 * now.night;
    list.forEach((l, i) => { waves.get(l).value = wobble(l.flicker, clock, i); }); shine?.();
    for (const p of special) p.intensity = p.lamp.power * waves.get(p.lamp).value * night * (p.lamp.panel ? 3 : p.lamp.reach * (p.lamp.to ? 2 : 1));
    if (many.length > POOL) { const want = [...many].sort((a, b) => far(a) - far(b)).slice(0, POOL), free = want.filter((l) => !pool.some((p) => p.lamp === l)); for (const p of pool) if (!want.includes(p.lamp)) { p.fade = dt ? Math.max(0, (p.fade ?? 1) - dt * 3) : 0; if (!p.fade) { p.lamp = free.pop() ?? p.lamp; p.color.set(p.lamp.color); p.distance = p.lamp.reach; } } else p.fade = dt ? Math.min(1, (p.fade ?? 1) + dt * 3) : 1; }
    for (const p of pool) { p.position.fromArray(p.lamp.at); p.intensity = p.lamp.power * p.lamp.reach * night * waves.get(p.lamp).value * (p.fade ?? 1); }
  } };
}
