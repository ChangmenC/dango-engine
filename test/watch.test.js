// dango serve --watch: a saved scene is put into the open page, a saved rule loads it again, a half written file leaves the game as it was and says why, and the debug mode's own saves do not come back.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { spawn, spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'; import { request } from 'node:http'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js';
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'dango watch ')), port = 27000 + Math.floor(Math.random() * 900), file = join(dir, 'scene.json');
const scene = (x) => JSON.stringify({ win: 'none', logic: 'logic.js', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [30, 1, 8], at: [5, -0.5, 0] }, { id: 'crate', box: [1, 1, 1], at: [x, 0.5, 0] }] }, null, 1);
let served, b, p; const said = [];
before(async () => { writeFileSync(file, scene(2)); writeFileSync(join(dir, 'logic.js'), 'export function tick() {}\n'); served = spawn(process.execPath, [X, 'serve', file, '--port', String(port), '--watch']); served.stdout.on('data', (d) => said.push(String(d))); await new Promise((r) => served.stdout.once('data', r));
  b = await chromium.launch({ executablePath: findChromium(), args: FLAGS }); p = await b.newPage(); await p.goto(`http://127.0.0.1:${port}/`); await p.waitForFunction(() => window.__dango?.sim, null, { timeout: 60000 }); await p.evaluate(() => { window.__keep = 1; }); });
after(async () => { served?.kill(); await Promise.race([b?.close(), new Promise((r) => setTimeout(r, 3000))]); rmSync(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }); });
const crate = () => p.evaluate(() => [...window.__dango.sim.things.values()].find((t) => t.id === 'crate')?.at?.[0] ?? null), heard = () => p.evaluate(() => window.__dangoWatch ?? 0), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(100)) if (await f()) return true; return false; };

test('a saved scene goes into the open page without loading it again; many quick saves are one', async () => {
  const n = await heard(); writeFileSync(file, scene(4)); assert.ok(await until(async () => (await crate()) === 4), 'put in'); assert.equal(await p.evaluate(() => window.__keep), 1, 'not loaded again');
  const m = await heard(); for (const x of [5, 6, 7, 8, 9]) { writeFileSync(file, scene(x)); await wait(15); } assert.ok(await until(async () => (await crate()) === 9)); await wait(600); assert.equal(await heard(), m + 1, 'one update for five saves'); assert.ok(m > n);
});
test('a half written or wrong scene leaves the game as it was and says why; the next good save goes on', async () => {
  const f0 = await p.evaluate(() => window.__dango.sim.state.frame); writeFileSync(file, '{ "win": "none", "things": [');
  assert.ok(await until(() => p.evaluate(() => /not valid JSON/.test(document.getElementById('dango-watch')?.textContent ?? ''))), 'it says why'); assert.equal(await crate(), 9, 'the game as it was'); assert.ok(await p.evaluate((f) => window.__dango.sim.state.frame > f, f0), 'still playing');
  writeFileSync(file, scene(3).replace('"box": [\n    1,', '"box": [\n    -1,')); assert.ok(await until(() => p.evaluate(() => /"box" must be/.test(document.getElementById('dango-watch')?.textContent ?? ''))), 'a wrong scene too');
  const tmp = join(dir, 'scene.json.swp'); writeFileSync(tmp, scene(3)); renameSync(tmp, file); /* the way many editors save */ assert.ok(await until(async () => (await crate()) === 3), 'recovered'); assert.equal(await p.evaluate(() => document.getElementById('dango-watch').hidden), true, 'the warning goes away'); assert.equal(await p.evaluate(() => window.__keep), 1);
});
test('what the debug mode saves itself does not come back; a saved rule loads the page again; a packed game knows nothing of it', async () => {
  const m = await heard(), text = readFileSync(file, 'utf8'); await new Promise((done) => { const q = request({ host: '127.0.0.1', port, method: 'POST', path: '/debug/save', headers: { 'x-dango': '1', 'content-type': 'application/json' } }, (r) => { r.resume(); r.on('end', done); }); q.end(JSON.stringify({ changes: [{ path: ['things', 1, 'at'], now: [3, 0.5, 0], was: [3, 0.5, 0], name: 'crate.at' }] })); });
  await wait(900); assert.notEqual(readFileSync(file, 'utf8'), text, 'the debug mode wrote'); assert.equal(await heard(), m, 'and nothing came back');
  writeFileSync(join(dir, 'logic.js'), 'export function tick(sim) { sim.state.hud = "new rules"; }\n'); assert.ok(await until(() => p.evaluate(() => window.__keep === undefined && window.__dango?.sim?.state.hud === 'new rules').catch(() => false), 15000), 'loaded again with the new rules');
  assert.match(said.join(''), /watch: logic\.js -> the page loads again/); const out = join(dir, 'game.html'); assert.equal(spawnSync(process.execPath, [X, 'pack', file, out]).status, 0); assert.doesNotMatch(readFileSync(out, 'utf8'), /\/watch|EventSource/);
});
