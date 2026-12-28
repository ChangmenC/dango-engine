// Three times as many things must not cost more draw calls to set up or more shaders to build. Every kind, skin, prop, effect and finish the scene format knows is tried, so a new one is tested by itself.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, rmdirSync, unlinkSync, copyFileSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core'; import { chromium as exe, FLAGS } from '../tools/browser.js'; import { start } from '../showcase/serve.js'; import { KINDS, SKINS, DECOR, EFFECTS, FINISHES, BODY } from '../engine/schema.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), dir = join(HOME, 'showcase', 'ours', `_many${process.pid}`), rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return +(x - Math.floor(x)).toFixed(2); };
/** Kinds that may grow, and why. */
const MAY = { glass: 'see-through things are sorted one by one', frosted: 'see-through', crystal: 'see-through', ice: 'see-through', hologram: 'see-through', shield: 'see-through', neon: 'each sign is a picture of its own text', goal: 'a scene has one', portal: 'see-through', shaft: 'each looks through a box of its own', cabin: 'a big building' };
const size = (i) => [0.5 + rnd(i), 0.5 + rnd(i + 3), 0.5 + rnd(i + 7)].map((v) => +v.toFixed(2)), box = (o) => (i) => ({ box: size(i), ...o, ...(typeof o.color === 'function' ? { color: o.color(i) } : {}) }), hue = (i) => ['#cc5544', '#44cc88', '#4466cc'][i % 3];
const cases = {
  box: box({ color: hue }), fallingBox: box({ color: hue, mass: 4 }), turnedBox: (i) => ({ box: size(i), yaw: i * 17 % 90 }), glowBox: box({ color: hue, glow: 1 }), ball: (i) => ({ sphere: 0.2 + rnd(i) / 2, mass: 2, color: hue(i) }), mover: (i) => ({ box: size(i), move: { to: [0, 3, 0], seconds: 3 } }),
  ...Object.fromEntries(KINDS.filter((k) => !['solid', 'decor', 'effect', 'picture', 'neon', 'strip', 'land' /* one shape each, by design */].includes(k)).map((k) => [k, () => ({ kind: k, ...(k === 'trigger' || k === 'hazard' ? { box: [1, 1, 1] } : k === 'car' ? { color: '#c8202c' } /* one batch per colour */ : {}) })])), neon: () => ({ kind: 'neon', text: '酒', color: '#ff44aa' }),
  ...Object.fromEntries(SKINS.filter((k) => k !== 'plain').flatMap((k) => [[k, box({ skin: k })], [`falling ${k}`, box({ skin: k, mass: 4 })]])), spikes: (i) => ({ kind: 'hazard', skin: 'spikes', box: size(i) }),
  ...Object.fromEntries(DECOR.map((k) => [`decor ${k}`, (i) => ({ kind: 'decor', model: k, ...(i % 2 && BODY[k] ? { solid: true } : {}) })])), ...Object.fromEntries(EFFECTS.map((k) => [k, () => ({ kind: 'effect', effect: k })])), ...Object.fromEntries(FINISHES.map((k) => [`finish ${k}`, box({ finish: k })])),
};
const many = (names, n) => ({ name: 'many', sky: 'day', backdrop: 'none', player: { at: [0, 0.1, 9] }, camera: { offset: [0, 9, 14] }, things: [{ id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] }, ...names.flatMap((k, c) => Array.from({ length: n }, (_, i) => { const t = cases[k](i), y = (t.box?.[1] ?? 0) / 2 + 0.2, at = [+(-9 + rnd(i * 31 + c) * 18).toFixed(2), +y.toFixed(2), +(-9 + rnd(i * 17 + c * 5) * 18).toFixed(2)]; if (t.move) t.move = { ...t.move, to: [at[0], at[1] + 3, at[2]] }; return { id: `${k.replace(/\W/g, '_')}${i}`, at, ...t }; }))] });

let server, b; const made = [];
before(async () => { mkdirSync(dir, { recursive: true }); server = await start(20000 + process.pid % 20000); b = await chromium.launch({ executablePath: exe(), args: FLAGS }); });
after(async () => { await Promise.race([b.close(), new Promise((r) => setTimeout(r, 2000))]); server.close(); for (const f of made) unlinkSync(join(dir, f)); rmdirSync(dir); });
/** Opens a scene and runs `work(G, helpers, arg)` in the page. */
const inPage = async (scene, work, arg) => { const f = `s${made.length}.json`; made.push(f); writeFileSync(join(dir, f), JSON.stringify(scene));
  const p = await b.newPage({ viewport: { width: 480, height: 270 } }); await p.addInitScript(() => { window.__shaders = 0; const P = window.GPUDevice?.prototype; if (P) { const own = P.createShaderModule; P.createShaderModule = function (d) { window.__shaders++; return own.call(this, d); }; }
    window.__help = (G) => ({ count() { let meshes = 0; const see = (o) => { if (!o.visible) return; if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.layers.mask) meshes++; o.children.forEach(see); }; see(G.look.stage); const m = G.look.renderer.info.memory; return { meshes, shaders: window.__shaders, textures: m.textures, geometries: m.geometries }; }, async frames(n) { for (let i = 0; i < n; i++) { await new Promise(requestAnimationFrame); G.step({}); G.sync(1 / 60); G.render(); } return G.info().triangles; } }); });
  try { await p.goto(`http://127.0.0.1:${server.address().port}/engine/view.html?manual&scene=${dir.split(/[\\/]/).slice(-2).join('/')}/${f}`); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 });
    return await p.evaluate(([code, a]) => { const G = window.__dango; if (G.error) throw Error(G.error.slice(0, 400)); return new Function(`return (${code})`)()(G, window.__help(G), a); }, [work.toString(), arg]); } finally { await p.close(); } };

test('more of the same costs no more draws and no more shaders', { timeout: 170000 }, async () => {
  const look = (names, n) => /* above 12 lamps are lit in another way */ names.includes('light') && names.length === 1 ? inPage(many(names, n + 12), (G, H) => H.count()) : inPage(many(names, n), (G, H) => H.count());
  /** Splits a group that grows until the guilty kinds are alone. */
  const grows = async (names) => { const [a, c] = await Promise.all([look(names, 6), look(names, 18)]); if (c.meshes <= a.meshes + 1 && c.shaders <= a.shaders + 1) return []; if (names.length === 1) return [`${names[0]}: ${a.meshes} -> ${c.meshes} meshes, ${a.shaders} -> ${c.shaders} shaders`]; const h = names.length >> 1; return [...await grows(names.slice(0, h)), ...await grows(names.slice(h))]; };
  const names = Object.keys(cases).filter((k) => !Object.keys(MAY).some((m) => k.endsWith(m))), third = Math.ceil(names.length / 3), bad = []; for (let i = 0; i < 3; i++) bad.push(...await grows(names.slice(i * third, (i + 1) * third))); assert.deepEqual(bad, []);
});

test('things that come while playing are drawn, and may come and go without end', { timeout: 90000 }, async () => {
  const come = [{ kind: 'coin' }, { box: [1, 1, 1], skin: 'crate', mass: 1 }, { box: [1, 1, 1], mass: 1 }, { sphere: 0.3, mass: 1 }, { capsule: [0.2, 1], mass: 1 }, { box: [1, 1, 1], finish: 'gold' }, { box: [2, 1, 2], skin: 'grass' }, { box: [1, 1, 1], skin: 'brick' }, { kind: 'spring' }, { kind: 'checkpoint' }, { kind: 'hazard', box: [1, 0.4, 1] }, { box: [1, 0.3, 1], move: { to: [0, 1, 0], seconds: 2 } }, { kind: 'walker' }, { box: [1, 1, 1], glow: 1 }];
  made.push('rules.js'); writeFileSync(join(dir, 'rules.js'), 'export function tick() {}'); const r = await inPage({ ...many(['box'], 2), logic: 'rules.js', things: [...many(['box'], 2).things, { id: 'g', box: [1, 1, 1], at: [5, 1, 0], finish: 'gold' }] }, async (G, H, come) => { const unseen = [], ids = [];
    for (const t of come) { const a = await H.frames(2), id = G.sim.spawn({ ...t, at: [0, 2, 3], ...(t.move ? { move: { to: [0, 1, 0], seconds: 2 } } : {}) }); if (await H.frames(2) <= a) unseen.push(JSON.stringify(t)); G.sim.despawn(id); }
    const storm = async () => { for (let i = 0; i < 60; i++) { const t = come[i % come.length]; ids.push(G.sim.spawn({ ...t, ...(t.box ? { box: [t.box[0] + Math.random(), t.box[1], t.box[2]] } : {}), at: [(i % 9) - 4, 2, 4] })); if (ids.length > 30) G.sim.despawn(ids.shift()); await H.frames(1); } while (ids.length) G.sim.despawn(ids.pop()); await H.frames(1); return H.count(); };
    await storm(); const mixed = [await storm(), (await storm(), await storm())]; come.splice(0, 99, { kind: 'walker' }); await storm(); return { unseen, mixed, crowd: [await storm(), await storm()] }; }, come);
  assert.deepEqual(r.unseen, []); assert.deepEqual(r.mixed[1], r.mixed[0]); assert.deepEqual(r.crowd[1], r.crowd[0]);
});

test('a model file is read once, however often it stands in the scene; one copy can still be painted or moved alone', { timeout: 90000 }, async () => {
  for (const f of ['from_blend.glb', 'robot.glb']) { copyFileSync(join(HOME, 'test', 'assets', f), join(dir, f)); made.push(f); }
  const scene = (n) => ({ ...many(['box'], 2), logic: 'rules.js', assets: ['robot.glb'], models: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, file: 'from_blend.glb', at: [i % 6 * 3 - 8, 0, -(i / 6 | 0) * 3], scale: 0.2, yaw: i * 20, collider: 'none' })) });
  const [a, c] = await Promise.all([inPage(scene(6), (G, H) => H.count()), inPage(scene(24), async (G, H) => { const first = H.count(); await H.frames(3); const calls = G.info().calls; G.sim.paint('m3', '#ff0000'); await H.frames(3); const alone = G.info().calls - calls;
    const bots = async () => { const ids = Array.from({ length: 8 }, (_, i) => G.sim.spawn({ kind: 'walker', model: 'robot.glb', at: [i - 4, 0, 5] })); for (let i = 0; i < 20; i++) { await H.frames(1); await new Promise((r) => setTimeout(r, 5)); } for (const id of ids) G.sim.despawn(id); await H.frames(2); return H.count().textures; }; await bots(); return { first, alone, bots: [await bots(), await bots()] }; })]);
  assert.equal(c.first.meshes, a.meshes); assert.equal(c.first.shaders, a.shaders); assert.equal(c.first.geometries, a.geometries); assert.ok(c.alone > 0, 'a painted copy is drawn by itself'); assert.equal(c.bots[1], c.bots[0]);
});

test('starting again frees the old physics; leaving the page gives the graphics card back; a lost card is reported', { timeout: 60000 }, async () => {
  const r = await inPage(many(['box'], 3), async (G, H) => { const old = G.sim; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR' })); const again = G.sim !== old, freed = !old.world.bodies?.raw; await H.frames(2); const d = G.look.renderer.backend.device; dispatchEvent(new Event('pagehide')); const why = await Promise.race([d.lost.then((l) => l.reason), new Promise((k) => setTimeout(k, 5000))]); return { again, freed, why, error: G.error }; });
  assert.deepEqual(r, { again: true, freed: true, why: 'destroyed', error: undefined });
  const lost = await inPage(many(['box'], 3), async (G) => { G.look.renderer.backend.device.destroy(); await new Promise((k) => setTimeout(k, 300)); G.look.renderer.onDeviceLost({ message: 'test' }); return G.error; }); assert.match(lost, /device lost/);
});

test('a rainy scene can be changed again and again while it runs', { timeout: 90000 }, async () => {
  const scene = { ...many(['asphalt', 'finish marble', 'decor oak', 'decor lamp', 'coin', 'fire', 'neon'], 5), weather: 'rain', look: { mirror: [0, 1, 0] } };
  const r = await inPage(scene, async (G, H, raw) => { const l = []; for (let i = 0; i < 5; i++) { raw.things[1].at[1] += 0.01; if (!await G.apply(structuredClone(raw))) return 'refused'; await H.frames(2); const { shaders, ...c } = H.count(); l.push(c); } return l; }, scene);
  assert.deepEqual(r[4], r[1]);
});

test('without WebGPU: the same game, and shaders are built side by side instead of one after another', { timeout: 60000 }, async () => {
  const f = `s${made.length}.json`; made.push(f); writeFileSync(join(dir, f), JSON.stringify({ ...many(['box', 'coin', 'decor oak', 'finish gold', 'stone', 'wood'], 3), backdrop: 'islands' })); const p = await b.newPage({ viewport: { width: 480, height: 270 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message));
  await p.addInitScript(() => { delete Navigator.prototype.gpu; const P = WebGL2RenderingContext.prototype, own = P.getProgramParameter, ready = new WeakSet(), n = window.__links = { waited: 0, ready: 0 }; P.getProgramParameter = function (x, what) { const r = own.call(this, x, what); if (what === 0x91b1) { if (r) ready.add(x); } else if (what === this.LINK_STATUS) n[ready.has(x) ? 'ready' : 'waited']++; return r; }; });
  try { await p.goto(`http://127.0.0.1:${server.address().port}/engine/view.html?manual&scene=${dir.split(/[\\/]/).slice(-2).join('/')}/${f}`); await p.waitForFunction(() => window.__dango, null, { timeout: 50000 }); const r = await p.evaluate(() => ({ error: window.__dango.error, backend: window.__dango.info?.().backend, ...window.__links })); assert.equal(r.error, undefined); assert.equal(r.backend, 'WebGL2'); assert.ok(r.ready > r.waited * 2, JSON.stringify(r)); assert.deepEqual(bad, []); } finally { await p.close(); }
});
