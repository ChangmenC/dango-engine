// Surfaces, skies, clouds, leaf trees, joined walls: everything is drawn without browser errors, and what the rules remove also disappears.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { join, dirname } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { decode } from '../tools/png.js';
const cli = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), tmp = mkdtempSync(join(tmpdir(), 'dango-look-')); after(() => rmSync(tmp, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));
const shot = (scene, keys = 'wait 5') => { const f = join(tmp, 'scene.json'), out = join(tmp, 'x.png'); writeFileSync(f, JSON.stringify(scene)); const r = spawnSync(process.execPath, [cli, 'shot', f, out, keys, '--full'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.doesNotMatch(r.stdout, /browser errors/); assert.match(r.stdout, /same/); return decode(readFileSync(out)); };
const spot = (p, x, y) => { const i = (Math.round(y) * p.w + Math.round(x)) * 4; return [...p.d.slice(i, i + 3)]; };
const SKINS = ['stone', 'cobble', 'brick', 'tiles', 'asphalt', 'wood', 'plaster', 'concrete', 'metal', 'roof', 'dirt', 'sand', 'tatami', 'snow', 'glass', 'building', 'crate', 'planks'];
const wall = SKINS.map((skin, i) => ({ id: skin, box: [2, 2, 1], at: [(i % 6) * 2.4 - 6, 1.1 + Math.floor(i / 6) * 2.3, -4], skin })), ground = { id: 'g', box: [40, 1, 40], at: [0, -0.5, 0], skin: 'concrete' };

test('every surface is drawn, still, turned, coloured and wet', () => {
  shot({ sky: 'overcast', backdrop: 'none', win: 'none', player: { at: [0, 0, 3] }, things: [ground, ...wall] });
  shot({ sky: 'night', backdrop: 'mountains', weather: 'storm', win: 'none', player: { at: [0, 0, 3] }, things: [ground, ...wall.map((t) => ({ ...t, yaw: 20, color: '#88aa66' })), { id: 'oak', kind: 'decor', model: 'oak', at: [8, 0, -6], color: '#c8502e' }] });
});
test('wet ground made of grass next to stone', () => shot({ sky: 'night', backdrop: 'none', weather: 'rain', win: 'none', player: { at: [0, 0, 3] }, things: [{ id: 'g', box: [12, 1, 12], at: [0, -0.5, 0], skin: 'grass' }, { id: 's', box: [12, 1, 12], at: [12, -0.5, 0], skin: 'stone' }, { id: 'p', box: [12, 1, 12], at: [-12, -0.5, 0] }] }));
test('clouds and air in every sky', () => { for (const sky of ['day', 'dusk', 'storm', 'city', '#88aacc']) shot({ sky, backdrop: 'none', win: 'none', look: sky === 'day' ? { clouds: 1 } : {}, player: { at: [0, 0, 0] }, camera: { first: true, look: [0, 8, -10] }, things: [ground, { id: 'oak', kind: 'decor', model: 'oak', at: [2, 0, -8] }] }); });
test('a wall joined with others disappears when it is removed, and only that one', () => {
  writeFileSync(join(tmp, 'gone.js'), "export function tick(sim, input) { if (sim.pressed) sim.remove('b'); }\n");
  const box = (id, x) => ({ id, box: [3, 3, 1], at: [x, 1.5, -5], skin: 'brick' }), scene = { sky: 'overcast', backdrop: 'none', win: 'none', logic: 'gone.js', player: { at: [0, 0, 6] }, camera: { first: true, look: [0, 1.4, -5] }, things: [ground, box('a', -4), box('b', 0), box('c', 4)] };
  const p = shot(scene), q = shot(scene, 'action 1; wait 60'), w = p.w, h = p.h, far = (x, y) => { const a = spot(p, x, y), b = spot(q, x, y); return Math.max(...a.map((v, i) => Math.abs(v - b[i]))); };
  assert.ok(far(w * 0.5, h * 0.42) > 40, 'the middle wall is still there'); assert.ok(far(w * 0.24, h * 0.5) < 30, 'the left wall changed'); assert.ok(far(w * 0.76, h * 0.5) < 30, 'the right wall changed');
});
test('people made of parts: drawn, coloured, play their moves; mistakes are explained', async () => {
  const { normalize } = await import('../engine/schema.js'), base = { sky: 'overcast', backdrop: 'none', win: 'none', player: { at: [0, 0, 4], figure: 'person' }, things: [ground, { id: 'a', kind: 'walker', figure: 'knight', at: [-1.5, 0, 0], height: 1.75, color: '#ff0000' }, { id: 'b', kind: 'walker', figure: 'knight', at: [1.5, 0, 0], height: 1.75, color: '#0000ff' }], figures: { knight: { stance: 'ready', parts: [{ on: 'handR', box: [0.04, 0.04, 1], at: [-0.25, 0.8, 0.5], metal: true }, { on: 'torso', box: [0.7, 0.7, 0.5], at: [0, 1.25, 0] }] } } };
  writeFileSync(join(tmp, 'act.js'), "export function tick(sim) { if (sim.state.frame === 5) { sim.act('a', 'attack'); sim.act('player', 'cast'); } }\n");
  const p = shot({ ...base, logic: 'act.js', camera: { offset: [0, 1.5, 6] } }, 'wait 20'); let red = 0, blue = 0; for (let i = 0; i < p.d.length; i += 4) { if (p.d[i] > 110 && p.d[i + 1] < 70 && p.d[i + 2] < 70) red++; if (p.d[i + 2] > 110 && p.d[i] < 70 && p.d[i + 1] < 80) blue++; } assert.ok(red > 800 && blue > 800, `red ${red}, blue ${blue}`);
  shot({ ...base, player: { at: [0, 0, 4], hold: [{ box: [0.06, 0.1, 0.5], at: [0.2, -0.2, -0.6], metal: true }] }, camera: { first: true, look: [0, 1, 0] } });
  const wrong = normalize({ ...base, player: { at: [0, 0, 4], figure: 'persn' }, figures: { knight: { parts: [{ on: 'hand', box: [1, 1] }] } } }).errors.join('\n'); assert.match(wrong, /persn.*Did you mean "person"/); assert.match(wrong, /needs "on"/); assert.match(wrong, /\[width, height, depth\]/);
});
