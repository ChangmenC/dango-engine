// The page for whoever builds the picture in own Three.js: what it says is true, and its example runs, is photographed from anywhere and packed.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { join, dirname } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url';
import { decode } from '../tools/png.js'; import { normalize } from '../engine/schema.js'; import { own } from '../tools/own.js';
const cli = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), tmp = mkdtempSync(join(tmpdir(), 'dango-own-')), run = (...a) => spawnSync(process.execPath, [cli, ...a], { encoding: 'utf8', cwd: tmp }); after(() => rmSync(tmp, { recursive: true, force: true }));
const base = { win: 'none', backdrop: 'none', sky: 'dusk', hint: false, view: 'view.js', camera: { first: true, dot: false }, player: { at: [0, 0, 6] }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0], skin: 'cobble' }, { id: 'step', box: [2, 0.3, 2], at: [0, 0.15, -8], hidden: true }] }, scene = join(tmp, 'scene.json');
const page = own(normalize(base).scene), code = /```js\n([\s\S]*?)```/.exec(page)[1]; writeFileSync(join(tmp, 'view.js'), code);
const shot = (name, s, ...more) => { writeFileSync(scene, JSON.stringify(s)); const r = run('shot', scene, join(tmp, name), 'wait 5', ...more); assert.equal(r.status, 0, r.stdout + r.stderr); return decode(readFileSync(join(tmp, name))); }, differ = (a, b) => { let n = 0; for (let i = 0; i < a.d.length; i += 4) if (Math.abs(a.d[i] - b.d[i]) + Math.abs(a.d[i + 1] - b.d[i + 1]) + Math.abs(a.d[i + 2] - b.d[i + 2]) > 40) n++; return n / (a.d.length / 4); };

test('the page is short and carries the light of the scene asked for', async () => {
  assert.ok(page.length < 5600, `${page.length} characters`); assert.match(page, /"sky": "dusk"/); assert.match(page, /tone film/); const night = own(normalize({ ...base, sky: 'night', look: { exposure: 2 } }).scene); assert.match(night, /exposure 2\.5, tone neutral/); writeFileSync(scene, JSON.stringify(base)); const r = run('own', scene); assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), (await import('../attach/cli.js')).runnable(page.trim())); /* the commands in it as they run on this computer */ assert.equal(run('own').status, 0);
});
test('its example runs; a picture from anywhere differs from what the player sees', () => {
  const a = shot('a.png', base), b = shot('b.png', base, '--from', '3,1.7,3', '--to', '0,1,-3'); assert.ok(differ(a, b) > 0.2, 'the free camera shows the same');
  const c = shot('c.png', { ...base, look: { sky: { horizon: '#20ff40', zenith: '#20ff40' } } }); assert.ok(differ(a, c) > 0.1, 'own colours of the sky are not seen');
});
test('surfaces and finishes on own shapes, without uv; a wrong word lists the right ones', () => {
  const view = (k) => `export function start({ THREE, stage, surface }) { const g = new THREE.SphereGeometry(1.5, 48, 32); g.deleteAttribute('uv'); const o = new THREE.Mesh(g, surface('${k}')); o.position.set(0, 1.5, 0); stage.add(o); }`, s = { ...base, view: 'ball.js' }, seen = [];
  for (const k of ['stone', 'gold']) { writeFileSync(join(tmp, 'ball.js'), view(k)); seen.push(shot(`${k}.png`, s)); } assert.ok(differ(...seen) > 0.03, 'stone and gold look the same');
  writeFileSync(join(tmp, 'ball.js'), view('stoen')); writeFileSync(scene, JSON.stringify(s)); const r = run('shot', scene, join(tmp, 'x.png')); assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /surface\("stoen"\): use lawn, stone/);
});
test('packed with what it imports; an import that does not exist is an error, not a broken game', () => {
  writeFileSync(scene, JSON.stringify(base)); const good = run('pack', scene, join(tmp, 'g.html')); assert.equal(good.status, 0, good.stdout + good.stderr); assert.ok(existsSync(join(tmp, 'g.html')));
  writeFileSync(join(tmp, 'bad.js'), "import { x } from './nowhere.js'; export function start() { x(); }"); writeFileSync(scene, JSON.stringify({ ...base, view: 'bad.js' })); const bad = run('pack', scene, join(tmp, 'b.html')); assert.equal(bad.status, 1); assert.match(bad.stdout + bad.stderr, /nowhere\.js/);
});
test('wrong values for the sky are explained', () => { const e = normalize({ ...base, look: { sky: { horizn: '#fff' }, tone: 'x' } }).errors.join('\n'); assert.match(e, /horiz/); assert.match(e, /tone/); });
