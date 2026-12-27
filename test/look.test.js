// Surfaces, skies, clouds, leaf trees, joined walls: everything is drawn without browser errors, and what the rules remove also disappears.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { join, dirname } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { decode } from '../tools/png.js';
const cli = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), tmp = mkdtempSync(join(tmpdir(), 'dango-look-')); after(() => rmSync(tmp, { recursive: true, force: true }));
const shot = (scene, keys = 'wait 5') => { const f = join(tmp, 'scene.json'), out = join(tmp, 'x.png'); writeFileSync(f, JSON.stringify(scene)); const r = spawnSync(process.execPath, [cli, 'shot', f, out, keys, '--full'], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stdout + r.stderr); assert.doesNotMatch(r.stdout, /browser errors/); assert.match(r.stdout, /same/); return decode(readFileSync(out)); };
const spot = (p, x, y) => { const i = (Math.round(y) * p.w + Math.round(x)) * 4; return [...p.d.slice(i, i + 3)]; };
const SKINS = ['stone', 'cobble', 'brick', 'tiles', 'asphalt', 'wood', 'plaster', 'concrete', 'metal', 'roof', 'dirt', 'sand', 'tatami', 'snow', 'glass', 'building', 'crate', 'planks'];
const wall = SKINS.map((skin, i) => ({ id: skin, box: [2, 2, 1], at: [(i % 6) * 2.4 - 6, 1.1 + Math.floor(i / 6) * 2.3, -4], skin })), ground = { id: 'g', box: [40, 1, 40], at: [0, -0.5, 0], skin: 'concrete' };

test('every surface is drawn, still, turned, coloured and wet', () => {
  shot({ sky: 'overcast', backdrop: 'none', win: 'none', player: { at: [0, 0, 3] }, things: [ground, ...wall] });
  shot({ sky: 'night', backdrop: 'mountains', weather: 'storm', win: 'none', player: { at: [0, 0, 3] }, things: [ground, ...wall.map((t) => ({ ...t, yaw: 20, color: '#88aa66' })), { id: 'oak', kind: 'decor', model: 'oak', at: [8, 0, -6], color: '#c8502e' }] });
});
test('clouds and air in every sky', () => { for (const sky of ['day', 'dusk', 'storm', 'city', '#88aacc']) shot({ sky, backdrop: 'none', win: 'none', look: sky === 'day' ? { clouds: 1 } : {}, player: { at: [0, 0, 0] }, camera: { first: true, look: [0, 8, -10] }, things: [ground, { id: 'oak', kind: 'decor', model: 'oak', at: [2, 0, -8] }] }); });
test('a wall joined with others disappears when it is removed, and only that one', () => {
  writeFileSync(join(tmp, 'gone.js'), "export function tick(sim, input) { if (sim.pressed) sim.remove('b'); }\n");
  const box = (id, x) => ({ id, box: [3, 3, 1], at: [x, 1.5, -5], skin: 'brick' }), scene = { sky: 'overcast', backdrop: 'none', win: 'none', logic: 'gone.js', player: { at: [0, 0, 6] }, camera: { first: true, look: [0, 1.4, -5] }, things: [ground, box('a', -4), box('b', 0), box('c', 4)] };
  const p = shot(scene), q = shot(scene, 'action 1; wait 60'), w = p.w, h = p.h, far = (x, y) => { const a = spot(p, x, y), b = spot(q, x, y); return Math.max(...a.map((v, i) => Math.abs(v - b[i]))); };
  assert.ok(far(w * 0.5, h * 0.42) > 40, 'the middle wall is still there'); assert.ok(far(w * 0.24, h * 0.5) < 30, 'the left wall changed'); assert.ok(far(w * 0.76, h * 0.5) < 30, 'the right wall changed');
});
