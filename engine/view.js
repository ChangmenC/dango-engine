// Browser side: draws the simulation. All rules live in sim.js, all picture settings in look.js.
import RAPIER from 'rapier';
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { normalize } from './schema.js';
import { createSim, DT, parseInputs } from './sim.js';
import { createLook, waterMaterial, seeThrough, player } from './look.js';
import { dress, DRESSED } from './kit.js';
import * as art from './art.js';
import { rehearse } from './warm.js';
import { createTags } from './tags.js';
import { hints } from './glb.js';
import { bakedLight, withoutLamps } from './baked.js';
const q = new URLSearchParams(location.search), manual = q.has('manual'), $ = (id) => document.getElementById(id), msg = $('msg'); document.body.classList.add('loading');
const fail = (e) => { document.body.classList.remove('loading'); msg.textContent = `${e.message ?? e}`; msg.style.fontSize = '18px'; window.__dango = { error: String(e.stack ?? e) }; throw e; };
const SEE = ['goal', 'checkpoint'], shown = (t) => !t.model && !t.hidden && t.kind !== 'walker' && !DRESSED(t);

async function main() {
  // ?style=ink tries an art style without touching the file
  const whole = window.__pack /* set in a packed game: everything is already in the page */, level = decodeURIComponent(location.hash.slice(1)), pack = whole && { files: whole.files, ...(whole.levels[level] ?? whole.levels[whole.first]) }, base = `/game/${q.get('scene') ?? 'scene.json'}`, { scene: first, errors } = normalize({ ...(pack?.scene ?? await (await fetch(base)).json()), ...(q.has('style') ? { style: q.get('style') || null } : {}) }); let scene = first;
  if (errors.length) throw new Error(errors.join('\n'));
  if (manual) document.head.append(Object.assign(document.createElement('style'), { textContent: '*{animation:none!important;transition:none!important}' })); // pictures must repeat exactly
  document.title = scene.name;
  const url = (f) => (pack ? '' : new URL(f, location.origin + base).href), files = { ...pack?.files };
  const fetchModels = () => Promise.all(scene.files.filter((f) => !files[f]).map(async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`missing ${f}`); files[f] = new Uint8Array(await r.arrayBuffer()); })); await fetchModels();
  const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
  const logic = scene.logic ? await import(pack?.logic ?? url(scene.logic)) : null;
  // What the game keeps (sim.save): survives restarts, levels and closing the page. Pictures always start with nothing kept.
  const shelf = `dango:${whole ? `${location.pathname}|${whole.name}` : q.get('game') ?? ''}`; let kept = '{}'; try { if (!manual) kept = localStorage.getItem(shelf) ?? '{}'; } catch {} const saved = JSON.parse(kept), keep = () => { const now = JSON.stringify(saved); if (manual || now === kept) return; kept = now; try { localStorage.setItem(shelf, now); } catch {} };
  let sim = createSim(RAPIER, scene, files, logic, saved);
  const look = await createLook(scene, document.body, files), { renderer, stage, camera } = look;
  // Extras are fetched only when the scene uses them; a plain scene never loads that code.
  const paint = scene.logic || /"(finish|picture)":/.test(JSON.stringify([scene.things, scene.models])) ? await import('./finish.js') : null; let pics = new Map(); const loadPictures = async () => { if (scene.files.some((f) => /\.(png|jpe?g|webp|avif)$/i.test(f))) pics = await (await import('./pictures.js')).pictures(scene, files); }; await loadPictures();
  let air = null, extras = null; const lively = [scene, ...Object.values(scene.moods)].some((m) => Object.values(m.weather ?? {}).some((v) => v > 0));

  // Positions between two 60 Hz steps, so motion is smooth on 120/144 Hz screens.
  const before = new Map(), pa = new THREE.Vector3(), pb = new THREE.Vector3(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
  const remember = () => { for (const t of sim.things.values()) if (t.mass > 0 || t.move || t.walk) before.set(t.id, [t.body.translation(), t.body.rotation()]); before.set('player', sim.player.feet); };
  const pose = (t, k) => { pb.copy(t.body.translation()); qb.copy(t.body.rotation()); const o = before.get(t.id); if (o && k < 1) { pa.copy(o[0]); if (pa.distanceTo(pb) < 2) { pb.lerpVectors(pa, pb, k); qa.copy(o[1]); qb.copy(qa.slerp(qb, k)); } } };

  // Automatic instancing: things with the same shape and size share one draw call, whatever their colour.
  let batches = [], drawn = null; const census = () => `${sim.state.painted}|${[...sim.things.keys()].join()}`; const geos = new Map(), dummy = new THREE.Object3D(), solid = new THREE.MeshStandardMaterial({ roughness: 0.62 }), metal = new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.9, emissive: '#7a4a00', emissiveIntensity: 0.35 });
  const glass = new THREE.MeshStandardMaterial({ roughness: 0.3, transparent: true, opacity: 0.4, depthWrite: false, emissive: '#ffffff', emissiveIntensity: 0.12 });
  let kit = null;
  const geometry = (t, key) => { if (!geos.has(key)) geos.set(key, t.kind === 'coin' && t.sphere ? new THREE.TorusGeometry(t.sphere * 0.8, t.sphere * 0.24, 12, 28) : t.box ? new RoundedBoxGeometry(...t.box, 2, Math.min(0.06, Math.min(...t.box) * 0.2)) : t.sphere ? new THREE.SphereGeometry(t.sphere, 28, 18) : new THREE.CapsuleGeometry(t.capsule[0], Math.max(0.01, t.capsule[1] - 2 * t.capsule[0]), 8, 20)); return geos.get(key); };
  const rebuild = () => {
    for (const { mesh } of batches) { stage.remove(mesh); mesh.dispose(); }
    const groups = new Map(); drawn = census();
    for (const t of sim.things.values()) if (shown(t)) { const key = [t.kind === 'coin' ? 'coin' : SEE.includes(t.kind) ? 'see' : 'solid', t.box, t.sphere, t.capsule, ...(t.glow || t.finish ? [t.glow, t.color, t.finish] : []), t.picture && JSON.stringify([t.picture, t.color, t.mass > 0 || t.move || t.yaw])].join('|'); groups.has(key) ? groups.get(key).push(t) : groups.set(key, [t]); }
    batches = [...groups].map(([key, list]) => {
      const see = key.startsWith('see'), one = list[0], own = one.finish ? paint.finish(one.finish, one.color) : one.picture ? paint.pictured(one.picture, one.color, pics, one.mass > 0 || !!one.move || !!one.yaw) : null, mesh = new THREE.InstancedMesh(geometry(list[0], key), own ?? (see ? glass : key.startsWith('coin') ? metal : list[0].glow ? new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: list[0].color, emissiveIntensity: list[0].glow }) : solid), list.length);
      mesh.castShadow = !see && !(own && (own.transmission || own.blending === THREE.AdditiveBlending)); mesh.receiveShadow = !see; mesh.frustumCulled = false; if (own) { if (air) air.cover(own); } else list.forEach((t, i) => mesh.setColorAt(i, new THREE.Color(t.color))); stage.add(mesh);
      return { mesh, ids: list.map((t) => t.id), live: list.some((t) => t.mass > 0 || t.move || t.kind === 'coin'), fresh: true };
    });
  };

  // Content: everything the scene file describes. It can be thrown away and built again while the page runs.
  const shows = new Map(), roots = new Map(); let follow = [], content = [], moving = []; const build = async () => {
    const kept = new Set(stage.children); art.reseed(); roots.clear(); kit = dress(stage, sim, scene, { ...look.preset, dark: look.u.night }, renderer);
    extras = scene.effects.length || scene.lights.length ? (await import('./effects.js')).createEffects({ scene, look, pics }) : null;
    air = lively ? (await import('./weather.js')).createWeather({ scene, sim, look }) : null;
  // Models: drawn as authored. Parts that move or disappear follow their physics body.
  for (const m of scene.models) {
    const loaded = await new GLTFLoader().parseAsync(files[m.file].slice().buffer, url('./')), { scene: root, animations: clips } = loaded, note = loaded.parser.json.extras?.dangoLight, parserLight = note && { parser: loaded.parser, note }, clean = THREE.PropertyBinding.sanitizeNodeName;
    if (m.play) { const mixer = new THREE.AnimationMixer(root), list = m.play === true ? clips : clips.filter((c) => c.name.toLowerCase() === String(m.play).toLowerCase()); if (!list.length) throw new Error(`model "${m.id}" has no clip "${m.play}". It has: ${clips.map((c) => c.name).join(', ') || 'none'}.`); for (const c of list) mixer.clipAction(c).play(); moving.push(mixer); } else if (clips.length) { const mixer = new THREE.AnimationMixer(root); moving.push(mixer); shows.set(m.id, { mixer, clips }); }
    if (m.finish) paint.refinish(root, m.finish, m.id); if (parserLight) await bakedLight(root, parserLight.parser, parserLight.note);
    root.position.fromArray(m.at); root.rotation.y = m.yaw * Math.PI / 180; root.scale.setScalar(m.scale); stage.add(root); root.updateMatrixWorld(true); roots.set(m.id, { root, wishes: {} });
    const parts = [...sim.things.values()].filter((t) => t.model === m.id), seen = new Set(), linked = [];
    root.traverse((o) => {
      const name = o.userData?.name ?? o.name, t = parts.find((p) => clean(p.part) === clean(name) && !seen.has(p.id));
      if (o.isMesh) { o.castShadow = o.receiveShadow = true; for (const mt of [o.material].flat()) seeThrough(mt, /[-_]nocol(\.?\d+)?$/i.test(name)); if (/[-_]water(\.?\d+)?$/i.test(name)) { o.material = waterMaterial(); o.castShadow = false; } }
      if (hints(name, o.userData).hidden) o.visible = false;
      if (t && (o.isMesh || o.isGroup) && (t.mass > 0 || t.kind !== 'solid')) { seen.add(t.id); linked.push([t.id, o]); }
    });
    for (const [id, o] of linked) { const pivot = new THREE.Group(); pivot.position.fromArray(sim.things.get(id).at); stage.add(pivot); pivot.updateMatrixWorld(); pivot.attach(o); follow.push([id, pivot]); }
  }

  withoutLamps(stage); content = stage.children.filter((o) => !kept.has(o)); if (air) { air.cover(solid); for (const c of content) c.traverse((o) => { if (o.isMesh && !o.userData.fx) air.lay(o); if (o.isMesh && !o.userData.fx) for (const m of [o.material].flat()) air.cover(m); }); }
  for (const loose of [true, false]) for (const c of content) if (!c.userData.fx && !!c.userData.loose === loose) c.traverse((o) => { if (o.isMesh && !o.userData.fx) for (const m of [o.material].flat()) seeThrough(m, loose); });
  }; await build();
  /** sim.paint on a model: everything painted so far, on top of how it was built; null takes the paint off. */
  const repaint = (id, parts) => {
    const r = roots.get(id); if (!parts && !Object.keys(r.wishes).length) return; r.root.traverse((o) => { if (o.isMesh) o.material = o.userData.own ??= o.material; }); r.wishes = parts ? { ...r.wishes } : {}; for (const [k, v] of Object.entries(parts ?? {})) { const old = r.wishes[k]; delete r.wishes[k]; r.wishes[k] = { ...old, ...v }; }
    if (parts) { paint.refinish(r.root, Object.fromEntries(Object.entries(r.wishes).reverse()), id); r.root.traverse((o) => { if (o.isMesh && o.material !== o.userData.own) for (const m of [o.material].flat()) { air?.cover(m); seeThrough(m); } }); }
  };
  let P = scene.player; const cast = scene.logic || P.model || P.figure || scene.things.some((t) => t.kind === 'walker') ? await import('./actors.js') : null, puffs = art.particles(stage), firstPerson = scene.camera.first;
  const hero = P.model ? await cast.character(stage, { file: P.model, bytes: files[P.model], height: P.height, turn: P.turn }) : P.figure ? (await import('./figure.js')).figure(stage, P.figure, scene.figures[P.figure], P.color) : art.hero(stage, P.color); hero.root.scale.setScalar(P.height / 1.5); if (firstPerson) hero.root.visible = false; const hand = firstPerson && P.hold ? (await import('./figure.js')).held(stage, camera, P.hold, P.color) : null;
  const feetOf = (t) => [pb.x, pb.y - t.capsule[1] / 2, pb.z], actors = await cast?.createActors({ stage, files, figures: scene.figures, pose, at: (t) => { pose(t, blend); return feetOf(t); }, puffs }); let blend = 1;
  /** The game's own drawing code. It may import 'three/webgpu', 'three/tsl' and Three.js add-ons. */
  const view = scene.view ? await import(pack?.view ?? url(scene.view)) : null, spot = new THREE.Vector3();
  let mine = null, barsNow = '{}', pad = null; const screen = (at) => { spot.fromArray(at).project(camera); return spot.z > 1 ? null : [(spot.x + 1) / 2 * innerWidth, (1 - spot.y) / 2 * innerHeight]; };
  const headOf = (id) => { if (id === 'player') return [at.x, at.y + P.height + 0.25, at.z]; const t = sim.things.get(id); if (!t?.alive) return null; pose(t, blend); return [pb.x, pb.y + (t.walk ? t.capsule[1] : (t.size ?? t.box)?.[1] ?? 1) / 2 + 0.25, pb.z]; }, tags = createTags(screen, headOf, (h) => { const c = camera.position, to = [h[0] - c.x, h[1] - 0.3 - c.y, h[2] - c.z], hit = sim.ray([c.x, c.y, c.z], to, 200, true); return !hit || hit.distance > Math.hypot(...to) - 0.4; }); const noise = scene.sound ? (await import('./sound.js')).createSound(scene, files) : null;
  let seenEvents = 0, frameEvents = []; const toast = (t) => { $('toast').textContent = t; $('toast').className = 'on'; toast.until = clock + 1.4; };
  $('dot').hidden = !firstPerson; $('keys').textContent = scene.hint || `WASD / 方向键 移动${firstPerson ? '　鼠标 看' : ''}　空格 跳跃${logic ? '　F / 鼠标 动作' : ''}　R 重来`;
  const effects = () => { frameEvents = sim.events.slice(seenEvents); seenEvents = sim.events.length; for (const e of frameEvents) { const f = sim.player.feet;
    if (e.type === 'landed') { hero.kick(-3); hand?.land(); puffs.burst(...f, 9, ['#fff8e6', '#e9e2d2'], { sp: 2, up: 1.4, size: 0.07 }); } else if (e.type === 'jump' || e.type === 'spring') { hero.kick(3); puffs.burst(...f, e.type === 'spring' ? 18 : 6, ['#ffffff', '#ffd0e6']); }
    else if (e.type === 'coin') { puffs.burst(...sim.position(e.id), 16, ['#ffd84f', '#fff0a8', '#ffb81f'], { up: 4 }); $('coins').className = 'pill'; void $('coins').offsetWidth; $('coins').className = 'pill pop'; } else if (e.type === 'checkpoint') { toast('存档点'); puffs.burst(...f, 24, ['#ff7a2f', '#ffd34d', '#ffffff'], { up: 5 }); }
    else if (e.type === 'died') { toast(e.id === 'fell' ? '掉下去了' : '碰到危险了'); puffs.burst(...f, 16, ['#ff6b5e', '#ffffff']); } else if (e.type === 'goal-locked') toast(`还差金币 ${e.coins}`); else if (e.type === 'say' && !e.id) toast(e.text); else if (e.type === 'mood') look.turn(e.names, e); else if (e.type === 'paint' && e.parts) repaint(e.id, e.parts); else if (e.type === 'act' && e.id === 'player') { hero.act(e.clip); hand?.act(e.clip); } else if (e.type === 'won') { const d = firstPerson ? sim.aim : [0, 0, 0], c = [f[0] + d[0] * 5, f[1] + 1.4, f[2] + d[2] * 5]; puffs.burst(...c, 90, ['#ff5fa2', '#ffd34d', '#5fe6ff', '#8fd957', '#ffffff'], { sp: 5, up: 8, life: 1.5, size: firstPerson ? 0.05 : 0.1 }); } } };

  const at = new THREE.Vector3(), aim = new THREE.Vector3().fromArray(sim.player.feet).add(new THREE.Vector3(0, 1, 0)), offset = new THREE.Vector3().fromArray(scene.camera.offset), arm = new THREE.Vector3(); let clock = 0, turn = 0, tilt = 0; if (scene.camera.fov) look.fov(scene.camera.fov);
  /** Camera offset after the player turned the view (camera.orbit). */
  const swing = () => { const c = Math.cos(turn), s = Math.sin(turn), l = offset.length(), up = Math.max(-0.1, Math.min(1.45, Math.asin(offset.y / l) + tilt)), flat = Math.hypot(offset.x, offset.z) || 1, w = Math.cos(up) * l / flat; return arm.set((offset.x * c + offset.z * s) * w, Math.sin(up) * l, (offset.z * c - offset.x * s) * w); };
  /** First person: turn and tilt follow from where the simulation says the player looks. */
  const face = () => { const [x, y, z] = sim.aim; turn = Math.atan2(-x, -z); tilt = Math.asin(Math.max(-1, Math.min(1, y))); }, gaze = () => [-Math.sin(turn) * Math.cos(tilt), Math.sin(tilt), -Math.cos(turn) * Math.cos(tilt)]; if (firstPerson) face();
  const sync = (dt, k = 1, snap = false) => {
    blend = k; clock += dt; look.tick(dt); if (toast.until && clock > toast.until) { toast.until = 0; $('toast').className = ''; } effects(); actors?.tick(sim, dt, clock, k, frameEvents); for (const e of frameEvents) if (e.type === 'act' && shows.has(e.id)) { const { mixer, clips } = shows.get(e.id), l = e.clip ? clips.filter((c) => c.name.toLowerCase() === e.clip.toLowerCase()) : clips; mixer.stopAllAction(); for (const c of l.length ? l : clips) { const a = mixer.clipAction(c); a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; a.reset().play(); } } for (const m of moving) m.update(dt); const f = sim.player.feet, v = sim.player.velocity, o = before.get('player'); at.fromArray(f); if (o && k < 1) { pa.fromArray(o); if (pa.distanceTo(at) < 2) at.lerpVectors(pa, at, k); } at.y -= 0.02; /* the controller keeps a 2 cm gap; do not show it */
    hero.root.position.copy(at); hero.update(Math.min(dt, 0.05), clock, { speed: Math.hypot(v[0], v[2]), face: Math.atan2(sim.state.facing[0], sim.state.facing[1]), grounded: sim.player.grounded, vy: v[1], won: sim.state.status === 'won' }); puffs.update(dt);
    const bus = { event: (type, id) => frameEvents.some((e) => e.type === type && e.id === id) }; kit.tick(clock);
    for (const [id, n] of kit.nodes) { const t = sim.things.get(id); n.group.visible = !!t?.alive; if (n.parts) for (const f of n.parts) f(!!t?.alive); if (!t?.alive) continue; if (t.mass > 0 || t.move) { pose(t, k); n.group.position.copy(pb); n.group.quaternion.copy(qb); } n.update?.(clock, bus, dt); }
    if (drawn !== census()) rebuild();
    for (const b of batches) { if (!b.live && !b.fresh) continue; b.fresh = false; b.ids.forEach((id, i) => { const t = sim.things.get(id); pose(t, k); dummy.position.copy(pb); dummy.quaternion.copy(qb); dummy.scale.setScalar(t.alive ? 1 : 0); if (t.kind === 'coin') { dummy.position.y += Math.sin(clock * 2.5 + i) * 0.07; dummy.rotation.set(0, clock * 2.2 + i * 0.4, 0); } dummy.updateMatrix(); b.mesh.setMatrixAt(i, dummy.matrix); }); b.mesh.instanceMatrix.needsUpdate = true; }
    follow.forEach(([id, g], i) => { const t = sim.things.get(id); pose(t, k); g.visible = t.alive; g.position.copy(pb); g.quaternion.copy(qb); if (t.kind === 'coin') { g.position.y += Math.sin(clock * 2.5 + i) * 0.07; g.rotation.y = clock * 2.2 + i * 0.4; } });
    if (firstPerson) { if (manual) face(); camera.position.set(at.x, at.y + P.height * 0.88, at.z); aim.fromArray(gaze()).add(camera.position); } else { aim.lerp(pa.set(at.x, at.y + 1, at.z), snap ? 1 : 1 - Math.exp(-7 * dt)); camera.position.copy(aim).add(swing()); } camera.lookAt(aim); hand?.update(snap ? 0 : dt, clock, Math.hypot(v[0], v[2]), sim.player.grounded); look.focus.copy(aim); extras?.tick(clock, snap ? 0 : dt); air?.tick(clock); camera.updateMatrixWorld(); tags.tick(sim, clock, frameEvents); mine?.tick?.({ dt: snap ? 0 : dt, clock, k, events: frameEvents }); noise?.(frameEvents, sim);
    player.screen.value.set(0.5, 0.5); pa.set(at.x, at.y + P.height * 0.5, at.z); camera.updateMatrixWorld(); player.depth.value = pa.distanceTo(camera.position); player.feet.value = at.y; look.optics?.tick(firstPerson ? sim.look(60)?.distance ?? 12 : player.depth.value);
    if (!firstPerson) { const c = camera.position, hid = [0.35, 0.95].some((h) => { const to = [at.x - c.x, at.y + P.height * h - c.y, at.z - c.z], hit = sim.ray([c.x, c.y, c.z], to, 60, true); return hit && hit.distance < Math.hypot(...to) - 1.1; }); player.open.value += ((hid ? 1 : 0) - player.open.value) * (snap ? 1 : 1 - Math.exp(-10 * dt)); }
    pa.project(camera); player.screen.value.set((pa.x + 1) / 2, (1 - pa.y) / 2);
    const st = sim.state, set = (id, text) => { if ($(id).textContent !== text) $(id).textContent = text; }; $('coins').hidden = !st.totalCoins; set('coinText', `金币 ${st.coins}/${st.totalCoins}`); const bars = JSON.stringify(st.bars); if (bars !== barsNow) { barsNow = bars; $('bars').replaceChildren(...Object.entries(st.bars).map(([name, v]) => { const [n, max] = Array.isArray(v) ? v : [v, 1], d = document.createElement('div'); d.textContent = Array.isArray(v) ? `${name} ${Math.ceil(n)}/${max}` : name; d.style.setProperty('--p', `${Math.max(0, Math.min(1, n / max)) * 100}%`); return d; })); } $('info').hidden = !st.hud; set('info', st.hud); if (scene.timer) set('time', `${(st.frame * DT).toFixed(1)} 秒`); $('time').hidden = !scene.timer; $('win').className = st.status === 'playing' ? '' : 'on'; if (st.status !== 'playing') { set('winTitle', st.status === 'won' ? '通关' : '落败'); set('winKey', st.status === 'won' && scene.next ? (pad ? '点一下去下一关' : '按 空格 去下一关') : pad ? '点一下再来一次' : '按 R 再来一次'); set('winText', st.note ?? [`用时 ${(st.frame * DT).toFixed(1)} 秒`, st.totalCoins ? `金币 ${st.coins}/${st.totalCoins}` : '', st.deaths ? `失误 ${st.deaths}` : ''].filter(Boolean).join('　')); }
  };
  /** How much of the sky is seen from a place: 1 in the open, 0 in a closed room. */
  const openSky = (p) => { let free = 0; for (let i = 0; i < 48; i++) { const y = 0.12 + 0.88 * (i + 0.5) / 48, a = i * 2.39996, s = Math.sqrt(1 - y * y); if (!sim.ray(p, [Math.cos(a) * s, y, Math.sin(a) * s], 60, true)) free += y; } return Math.min(1, free / 26.9); };
  const goNext = () => { keep(); if (whole) { location.hash = encodeURIComponent(scene.next); location.reload(); } else { q.set('scene', scene.next); location.search = q; } }, done = () => sim.state.status === 'won' && scene.next && !manual;
  const keys = new Set(), taps = new Set(), on = (...k) => k.some((x) => keys.has(x) || taps.has(x)); // taps: a quick press between two frames still counts
  const restart = () => { keep(); if (sim.state.mood) look.turn([], { seconds: 0 }); for (const id of roots.keys()) repaint(id, null); sim = api.sim = createSim(RAPIER, scene, files, logic, saved); before.clear(); tags.clear(); for (const s of shows.values()) s.mixer.stopAllAction(); if (firstPerson) face(); seenEvents = 0; drawn = null; mine?.restart?.(); sync(0, 1, true); }, own = new Set(Object.values(scene.keys).flat()), spin = scene.camera.orbit;
  addEventListener('keydown', (e) => { if (e.ctrlKey || e.altKey || e.metaKey) return; keys.add(e.code); if (!e.repeat) taps.add(e.code); if (e.code === 'Space' && !e.repeat && done()) return goNext(); if (e.code === 'KeyR' && !e.repeat && !own.has('KeyR')) restart(); if (/Arrow|Space|Tab/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());
  const button = (e) => ['Mouse', 'MouseM', 'MouseR'][e.button] ?? ''; if (firstPerson && !manual) { const cv = renderer.domElement; addEventListener('click', () => { if (!document.pointerLockElement) cv.requestPointerLock?.()?.catch?.(() => {}); }); addEventListener('mousemove', (e) => { if (document.pointerLockElement) rotate(e.movementX, e.movementY); }); }
  addEventListener('pointerdown', (e) => { if (firstPerson && !document.pointerLockElement && e.pointerType === 'mouse') return; /* this click only takes the mouse */ keys.add(button(e)); taps.add(button(e)); }); addEventListener('pointerup', (e) => keys.delete(button(e)));
  const rotate = (dx, dy) => { if (firstPerson) { turn -= dx * 0.0024; tilt = Math.max(-1.5, Math.min(1.5, tilt - dy * 0.0024)); return; } turn -= dx * 0.006; tilt = Math.max(-0.6, Math.min(0.9, tilt + dy * 0.004)); }; if (spin || own.has('MouseR')) addEventListener('contextmenu', (e) => e.preventDefault()); if (spin) addEventListener('pointermove', (e) => { if (e.buttons & 2) rotate(e.movementX, e.movementY); });
  /** Take over a changed scene file without reloading the page. False: sky or picture settings changed, which needs a reload. */
  const apply = async (raw) => {
    const n = normalize(raw); if (n.errors.length) throw new Error(n.errors.join('\n')); const look = (s) => JSON.stringify([s.moods, s.sky, s.look, s.backdrop, s.logic, s.weather, s.style, s.view, s.keys, s.sound, s.camera.orbit, s.camera.fov, s.camera.first, s.player.model, s.player.figure, s.player.hold, s.figures, s.player.color, s.next]); if (look(n.scene) !== look(scene)) return false;
    scene = n.scene; P = scene.player; hero.root.scale.setScalar(P.height / 1.5); await fetchModels(); await loadPictures(); sim.world?.free?.(); restart(); for (const o of content) { stage.remove(o); o.traverse((c) => { c.geometry?.dispose(); }); } follow = []; moving = []; shows.clear(); await build(); if (scene.look.mirror) look.surroundings(scene.look.mirror, openSky(scene.look.mirror)); offset.fromArray(scene.camera.offset); sync(0, 1, true); render(); return true;
  };
  pad = !manual && matchMedia('(pointer: coarse)').matches ? (await import('./touch.js')).touch(!!logic, Object.keys(scene.keys), scene.labels, spin ? rotate : firstPerson ? (dx, dy) => rotate(dx * 2, dy * 2) : null) : null; if (pad) addEventListener('pointerdown', () => { if (done()) goNext(); else if (sim.state.status !== 'playing') restart(); }, true);
  const touched = (name) => !!pad && (pad[name] || pad.taps.has(name));
  const read = () => ({ x: (on('KeyD', 'ArrowRight') ? 1 : 0) - (on('KeyA', 'ArrowLeft') ? 1 : 0) || (pad?.x ?? 0), z: (on('KeyS', 'ArrowDown') ? 1 : 0) - (on('KeyW', 'ArrowUp') ? 1 : 0) || (pad?.z ?? 0), jump: on('Space') || touched('jump'), action: on('KeyF') || (pad ? touched('action') : on('Mouse')) }), input = () => { const i = read(); for (const [name, codes] of Object.entries(scene.keys)) i[name] = on(...codes) || touched(name); if (turn) { const { x, z } = i, c = Math.cos(turn), s = Math.sin(turn); i.x = x * c + z * s; i.z = z * c - x * s; } if (firstPerson) i.aim = gaze(); return i; };
  const frameInfo = { calls: 0, triangles: 0 }; renderer.info.autoReset = false;
  const render = () => { renderer.info.reset(); if (manual) renderer._nodes.nodeFrame.time = clock; /* rain, fire and water follow the game's clock: the same picture every time */ look.render(); frameInfo.calls = renderer.info.render.drawCalls; frameInfo.triangles = renderer.info.render.triangles; };
  const step = (i) => { remember(); sim.step(i); };
  const api = { sim, look, actors, apply, step, sync, render, camera, info: () => ({ backend: look.backend, calls: frameInfo.calls, triangles: frameInfo.triangles }), hash: () => sim.hash(),
    async run(text) { for (const i of parseInputs(text, scene.keys)) { step(i); sync(DT); } for (let i = 0; i < 2; i++) { await new Promise(requestAnimationFrame); sync(0, 1, true); render(); await look.finish(); } return sim.hash(); },
    label() { const v = new THREE.Vector3(); for (const t of sim.things.values()) { if (!t.alive) continue; v.copy(t.body.translation()).project(camera); if (Math.abs(v.x) > 1 || Math.abs(v.y) > 1 || v.z > 1) continue; const d = document.createElement('div'); d.className = 'tag'; d.textContent = t.id; d.style.left = `${(v.x + 1) * innerWidth / 2}px`; d.style.top = `${(1 - v.y) * innerHeight / 2}px`; document.body.append(d); } },
    /** Real cost of a frame: waits for a new browser frame each time (Three.js skips its passes inside the same one), then times sim + draw + GPU. */
async bench(n, nonstop = false /* no pause for the screen: keeps the GPU at full speed, so small differences show */) { let total = 0, cpu = 0; const each = []; for (let i = 0; i < n; i++) { if (nonstop) { const f = renderer._nodes.nodeFrame; f.update(); renderer.info.frame = f.frameId; } else await new Promise(requestAnimationFrame); const t0 = performance.now(); step({ x: Math.floor(i / 60) % 2 ? 1 : -1 }); sync(DT); render(); cpu += performance.now() - t0; await look.finish(); each.push(performance.now() - t0); total += each.at(-1); } return { total: total / n, cpu: cpu / n, low: each.sort((a, b) => a - b)[Math.floor(n / 3)] }; } };
  mine = (await view?.start?.({ THREE, stage, camera, look, scene, art, hero, hand, puffs, toast, get sim() { return sim; }, get turn() { return turn; }, set turn(a) { turn = a; },
    /** Where a place in the world is on the screen, in pixels; null when it is behind the camera. */
    screen, actors })) ?? null; if (mine?.hero === false) hero.root.traverse((o) => { o.layers.disableAll(); });
  sync(0, 1, true); while (actors && !actors.ready) await new Promise((r) => setTimeout(r, 5)); sync(0, 1, true);
  { // Draw everything once, also what is hidden or out of view: shaders get built now and not as hitches while playing.
    const undo = [], cv = renderer.domElement, cool = actors?.warm(); cv.style.visibility = 'hidden';
    stage.traverse((o) => { undo.push([o, o.visible, o.frustumCulled, o.count]); o.visible = true; o.frustumCulled = false; if (o.isInstancedMesh && !o.count) o.count = 1; });
    look.warming = true; await rehearse(renderer.backend.device, () => { render(); look.rehearse(); });
    for (let i = 0; i < 3; i++) { await new Promise(requestAnimationFrame); render(); if (!i) look.rehearse(); await look.finish(); }
    if (scene.look.mirror) look.surroundings(scene.look.mirror, openSky(scene.look.mirror));
    for (const [o, v, f, c] of undo) { o.visible = v; o.frustumCulled = f; if (o.isInstancedMesh) o.count = c; } cool?.(); cv.style.visibility = ''; look.warming = false;
  }
  let last = 0, acc = 0, beat = 0; addEventListener('pagehide', keep); const loop = (now) => { const t0 = performance.now(); if (++beat % 120 === 0) keep(); const dt = Math.min((now - last) / 1000, 0.1); acc += dt; last = now; if (spin) turn += ((on('KeyE') && !own.has('KeyE') ? 1 : 0) - (on('KeyQ') && !own.has('KeyQ') ? 1 : 0)) * dt * 2.2; while (acc >= DT) { step(input()); taps.clear(); pad?.taps.clear(); acc -= DT; } sync(dt, acc / DT); render(); look.pace(dt, performance.now() - t0); };
  api.pause = (on) => { keys.clear(); taps.clear(); last = performance.now(); renderer.setAnimationLoop(on ? null : loop); }; if (!manual) api.pause(false);
  document.body.classList.remove('loading'); msg.textContent = ''; render(); window.__dango = api; // set last: "ready" means ready to play
}
main().catch(fail);
