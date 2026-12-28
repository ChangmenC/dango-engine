// Cars: physics, drivers, laps, getting in and out; the same race in Node and in the browser.
import test from 'node:test'; import assert from 'node:assert/strict'; import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'; import { execFileSync, spawn } from 'node:child_process'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core';
import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js'; import { chromium as find, FLAGS } from '../tools/browser.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), RACE = join(HOME, 'showcase/ours/race/scene.json'), race = () => JSON.parse(readFileSync(RACE, 'utf8')), dir = mkdtempSync(join(tmpdir(), 'dango-cars-'));
const make = (raw, logic) => { const { scene, errors } = normalize(raw); assert.deepEqual(errors, []); return createSim(RAPIER, scene, {}, logic); }, wrong = (...things) => normalize({ win: 'none', player: { at: [0, 0, 0] }, things }).errors, run = (sim, n, input = {}, each) => { for (let i = 0; i < n; i++) { sim.step(input); each?.(i); } };
const FLOOR = { id: 'floor', box: [400, 1, 400], at: [0, -0.5, 0] }, CAR = { id: 'me', kind: 'car', at: [0, 0, 0] }, flat = (car = {}, more = [], rest = {}) => make({ win: 'none', backdrop: 'none', player: { at: [9, 0, 9], drive: 'me' }, things: [FLOOR, { ...CAR, ...car }, ...more], ...rest });
await RAPIER.init();

test('standing still it stands still; full gas reaches the top speed and no more', () => {
  const sim = flat(); run(sim, 120); const a = sim.car('me').at ?? sim.things.get('me').body.translation(); run(sim, 240); const b = sim.car('me').at ?? sim.things.get('me').body.translation(); assert.ok(Math.hypot(...['x', 'y', 'z'].map((k, i) => (a[k] ?? a[i]) - (b[k] ?? b[i]))) < 0.02, 'it creeps');
  run(sim, 540, { z: -1 }); assert.ok(sim.car('me').speed > 26 && sim.car('me').speed < 31, `${sim.car('me').speed}`); assert.equal(sim.car('me').grounded > 0, true);
});

test('brakes, ice and tyres', () => {
  const way = (grip) => { const sim = flat({ grip }); run(sim, 200, { z: -1 }); const p = () => { const t = sim.things.get('me').body.translation(); return [t.x, t.z]; }, a = p(), v0 = sim.car('me').speed; let n = 0; while (sim.car('me').speed > 0.5 && n++ < 900) sim.step({ z: 1 }); const b = p(); return Math.hypot(a[0] - b[0], a[1] - b[1]) / v0 ** 2 * 400; /* metres from 72 km/h */ }, dry = way(1), ice = way(0.3);
  assert.ok(dry > 5 && dry < 45, `${dry}`); assert.ok(ice > dry * 1.5, `ice ${ice}, dry ${dry}`);
});

test('steering left and right, no rolling over in a hard bend', () => { for (const x of [-1, 1]) { const sim = flat(), yaw = sim.car('me').yaw; run(sim, 150, { z: -1 }); run(sim, 200, { z: -1, x }, () => { const q = sim.things.get('me').body.rotation(); assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > 0.8, 'it tips over'); }); assert.notEqual(sim.car('me').yaw, yaw); } });

test('on its roof it gets back on its wheels', () => { const sim = flat(); sim.things.get('me').body.setTranslation({ x: 0, y: 2, z: 0 }, true); sim.things.get('me').body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true); run(sim, 600); const q = sim.things.get('me').body.rotation(); assert.ok(1 - 2 * (q.x * q.x + q.z * q.z) > 0.9); });

test('in, out, a coin through the window, a walker in the way, a wall', () => {
  const sim = flat({}, [{ id: 'coin', kind: 'coin', at: [0, 1, 25] }, { id: 'coin2', kind: 'coin', at: [0, 1, -25] }, { id: 'wall', box: [60, 6, 1], at: [0, 3, 70] }, { id: 'wall2', box: [60, 6, 1], at: [0, 3, -70] }]), seen = []; const listen = () => { for (const e of sim.events.splice(0)) seen.push(e.type); };
  assert.equal(sim.driving, 'me'); run(sim, 400, { z: -1 }, listen); assert.equal(sim.state.coins, 1); assert.ok(seen.includes('crash'), `${[...new Set(seen)]}`);
  sim.drive(null); run(sim, 60); assert.equal(sim.driving, null); const f = sim.player.feet; run(sim, 60, { x: 1 }); assert.ok(Math.hypot(sim.player.feet[0] - f[0], sim.player.feet[2] - f[2]) > 2, 'on foot again'); sim.drive('me'); run(sim, 2); assert.equal(sim.driving, 'me'); assert.throws(() => sim.drive('floor'), /car/);
});

test('rivals drive the whole race by themselves, stay on the road and are counted', { timeout: 60000 }, () => {
  const sim = make(race()), rivals = sim.cars?.map?.((t) => t.id ?? t).filter((id) => id !== 'me') ?? []; let far = 0, laps = 0, out = 0, seen = 0; run(sim, 60 * 75, {}, (i) => { for (const e of sim.events.splice(0)) if (e.type === 'lap') laps++; if (i % 10 === 0) for (const id of rivals) { const off = Math.abs(sim.race.of[id].off); far = Math.max(far, off); seen++; if (off > 4) out++; } });
  assert.equal(rivals.length, 6); assert.ok(far < 9 && out / seen < 0.03, `up to ${far} m from the middle, ${out} of ${seen} times beside the road`); for (const id of rivals) assert.ok(sim.race.of[id].lap >= 2, `${id}: lap ${sim.race.of[id].lap}`); assert.ok(laps >= 6, `${laps} laps`); assert.equal(sim.race.order.length, 7); assert.equal(sim.race.of.player.place, 7);
});

test('the same race twice', () => { const a = make(race()), b = make(race()); run(a, 900, { z: -1 }); run(b, 900, { z: -1 }); assert.equal(a.hash(), b.hash()); });

test('mistakes name their remedy', () => {
  assert.match(wrong({ ...CAR, body: 'truck' })[0], /sport.*hatch.*suv.*pickup.*van/); assert.match(wrong({ ...CAR, follow: 'nowhere' })[0], /name a strip.*none yet/); assert.match(normalize({ win: 'none', player: { drive: 'x' }, things: [FLOOR] }).errors[0], /drive/); assert.match(normalize({ win: 'track', player: { at: [0, 0, 0] }, things: [FLOOR] }).errors[0], /track/);
});

test('in the browser: same race, a picture with road, car and map', { timeout: 90000 }, () => { const out = join(dir, 'race.png'), log = execFileSync(process.execPath, [join(HOME, 'dango.js'), 'shot', RACE, out, 'forward 60'], { encoding: 'utf8' }); assert.match(log, /: same/); assert.doesNotMatch(log, /browser errors|ERROR/); });

test('"light" with polished things and lamps: no errors; the first finger wakes the sound; F2 tunes the car', { timeout: 120000 }, async () => {
  const file = join(dir, 'scene.json'), raw = { name: 'l', look: 'light', win: 'none', backdrop: 'none', sound: true, player: { at: [6, 0, 0], drive: 'me' }, things: [{ ...FLOOR, box: [60, 1, 60] }, CAR, { id: 'gold', box: [1, 1, 1], at: [3, 0.5, 4], finish: 'gold' }, { id: 'lamp', kind: 'decor', model: 'lamp', at: [-4, 0, 0] }, { id: 'shield', box: [1, 1, 1], at: [-3, 0.5, 4], finish: 'shield' }] }; writeFileSync(file, JSON.stringify(raw));
  const srv = spawn(process.execPath, [join(HOME, 'dango.js'), 'serve', file, '--port', 24393]); await new Promise((r) => srv.stdout.once('data', r)); const b = await chromium.launch({ executablePath: find(), args: FLAGS }); try {
    const c = await b.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }), p = await c.newPage(), bad = []; p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => /error/.test(m.type()) && !/404/.test(m.text()) && bad.push(m.text().slice(0, 200)));
    await p.addInitScript(() => { const A = window.AudioContext; window.AudioContext = class extends A { constructor(...a) { super(...a); (window.__audio ??= []).push(this); } }; }); await p.goto('http://127.0.0.1:24393/'); await p.waitForFunction(() => window.__dango, null, { timeout: 40000 }); assert.match(await p.locator('#pad .jump').textContent(), /手刹/); await p.touchscreen.tap(700, 80); await p.waitForFunction(() => window.__audio?.some((a) => a.state === 'running'), null, { timeout: 5000 }); await p.waitForTimeout(700); assert.deepEqual(bad, []);
    const d = await b.newPage({ viewport: { width: 1000, height: 600 } }); await d.goto('http://127.0.0.1:24393/'); await d.waitForFunction(() => window.__dango, null, { timeout: 40000 }); await d.keyboard.press('F2'); await d.waitForFunction(() => document.body.lastElementChild.shadowRoot?.querySelector('h2')?.textContent); const at = await d.evaluate(() => { const g = window.__dango, t = g.sim.things.get('me').body.translation(), v = g.camera.position.clone().set(t.x, t.y, t.z).project(g.camera); return [(v.x + 1) * innerWidth / 2, (1 - v.y) * innerHeight / 2]; }); await d.mouse.click(...at);
    assert.equal(await d.locator('section h2').textContent(), 'me'); await d.locator('input[type=number][aria-label*="极速"]').fill('45'); await d.waitForFunction(() => window.__dango.sim.things.get('me').speed === 45, null, { timeout: 8000 }); await d.locator('#ok').click(); await d.waitForFunction(() => /已写进/.test(document.body.lastElementChild.shadowRoot.querySelector('.msg').textContent)); assert.equal(JSON.parse(readFileSync(file, 'utf8')).things[1].speed, 45);
  } finally { srv.kill(); await Promise.race([b.close(), new Promise((r) => setTimeout(r, 4000))]); }
});
test.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));
