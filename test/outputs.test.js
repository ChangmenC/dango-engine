// No command writes over a file of the game: record, shot (also the pictures of --full) and pack check every target first, over the command line, --json and MCP alike.
// And pack knows the game's own code by how it is reached, not by the name of its folder: a game inside the engine's folder, or in one whose name begins the same, is read like any other.
// Only made-up games in temporary folders: none of these may ever point at a real file.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn, spawnSync } from 'node:child_process'; import { createInterface } from 'node:readline';
import { copyFileSync, existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join, relative, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), DANGO = join(HOME, 'dango.js'), CAPS = process.platform === 'win32' || process.platform === 'darwin';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'), floor = { id: 'floor', box: [20, 1, 20], at: [0, -0.5, 0] };
/** A game of two levels with rules, a view, an import, pictures and kept tests. */
/** A game in a folder of its own inside a private one: what lands "outside" it can only be this test's. */
const game = () => { const d = join(mkdtempSync(join(tmpdir(), 'dango-outputs-')), 'game'), put = (f, t) => { mkdirSync(dirname(join(d, f)), { recursive: true }); writeFileSync(join(d, f), t); };
  mkdirSync(d); put('scene.json', JSON.stringify({ win: 'none', logic: 'rules.js', view: 'look.js', next: 'two.json', player: { at: [0, 0, 0] }, things: [floor, { id: 'wall', box: [2, 2, 0.2], at: [0, 1, -4], picture: 'wall.png' }, { id: 'sign', box: [1, 1, 0.1], at: [2, 1, -4], picture: 'pic-2.png' }] }));
  put('rules.js', "import { k } from './lib/k.js';\nexport function tick(sim) { sim.state.vars.k = k; }\n"); put('lib/k.js', 'export const k = 1;\n'); put('look.js', 'export function start() {}\n');
  put('two.json', JSON.stringify({ win: 'none', logic: 'two.js', things: [floor] })); put('two.js', 'export function tick() {}\n'); put('wall.png', PNG); put('pic-2.png', PNG); put('scene.test.txt', 'stand: wait 2 => frame >= 2\n'); mkdirSync(join(d, 'sub')); return d; };
const snapshot = (d) => { const out = {}; const walk = (x) => { for (const f of readdirSync(x)) { const p = join(x, f); if (statSync(p).isDirectory()) walk(p); else out[relative(d, p)] = readFileSync(p).toString('base64'); } }; walk(d); return out; };
const run = (d, ...a) => { const r = spawnSync(process.execPath, [DANGO, ...a], { cwd: d, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: r.stdout + r.stderr, json: (() => { try { return JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { return null; } })() }; };

test('record never writes over a file of the game: the scene, a later level, rules, view, what they import, pictures, kept tests; capitals and other spellings of the same file too', { timeout: 240000 }, () => {
  const d = game(); try {
    let linked = true; try { linkSync(join(d, 'scene.json'), join(d, 'alias.json')); } catch { linked = false; /* no hard links on this disk */ } const before = snapshot(d);
    const targets = [['scene.json', /scene\.json is the scene \(scene\.json\)/], ['rules.js', /the rules of scene\.json/], ['lib/k.js', /imported by the rules of scene\.json \(lib\/k\.js\)/], ['look.js', /the view of scene\.json/], ['two.json', /a later level \(two\.json\)/], ['two.js', /the rules of two\.json/], ['wall.png', /a file of scene\.json \(wall\.png\)/], ['scene.test.txt', /the kept tests of scene\.json/], ['two.test.txt', /the kept tests of two\.json/], ['sub/../scene.json', /is the scene/], ...(linked ? [['alias.json', /is the scene/]] : []), ...(CAPS ? [['SCENE.JSON', /is the scene/]] : [])];
    for (const [t, what] of targets) { const r = run(d, 'play', 'scene.json', 'wait 2', '--record', t, '--json'); assert.equal(r.code, 1, `${t}: ${r.out}`); assert.equal(r.json?.ok, false, t); assert.equal(r.json?.code, 'WOULD_OVERWRITE', `${t}: ${r.out}`); assert.match(r.json.message, what, t); assert.match(r.json.message, /^nothing was written/); assert.deepEqual(snapshot(d), before, `${t}: every file of the game byte for byte as before`); }
    const plain = run(d, 'play', 'scene.json', 'wait 2', '--record', 'rules.js'); assert.equal(plain.code, 1, 'and without --json the same refusal'); assert.match(plain.out, /ERROR nothing was written: rules\.js is the rules of scene\.json/);
    const ok = run(d, 'play', 'scene.json', 'wait 2', '--record', 'run.json'); assert.equal(ok.code, 0, ok.out); assert.equal(JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')).dango, 2, 'a record where nothing is in the way'); const after = snapshot(d); delete after['run.json']; assert.deepEqual(after, before);
    const again = run(d, 'play', 'scene.json', 'wait 2', '--record', 'run.json'); assert.equal(again.code, 0, 'a record may replace an earlier record');
  } finally { rmSync(dirname(d), { recursive: true, force: true }); }
});

test('shot checks its picture, and every picture of --full, before the browser starts', { timeout: 120000 }, () => {
  const d = game(); try { const before = snapshot(d);
    const one = run(d, 'shot', 'scene.json', 'wall.png', 'wait 1', '--json'); assert.equal(one.json?.code, 'WOULD_OVERWRITE', one.out); assert.match(one.json.message, /wall\.png is a file of scene\.json/);
    const many = run(d, 'shot', 'scene.json', 'pic.png', 'wait 1 | wait 2', '--full', '--json'); assert.equal(many.json?.code, 'WOULD_OVERWRITE', many.out); assert.match(many.json.message, /pic-2\.png is a file of scene\.json \(pic-2\.png\)/, 'the second picture of --full has the name of a picture of the game');
    const scene = run(d, 'shot', 'scene.json', 'scene.json', '--json'); assert.equal(scene.json?.code, 'WOULD_OVERWRITE'); assert.deepEqual(snapshot(d), before);
  } finally { rmSync(dirname(d), { recursive: true, force: true }); }
});

test('over MCP the same refusal is an error, and the files stay as they were', { timeout: 120000 }, async () => {
  const d = game(), p = spawn(process.execPath, [join(HOME, 'attach/mcp.js')], { cwd: d }), wait = new Map(); let id = 0; createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); wait.get(m.id)?.(m.result); });
  const ask = (method, params) => new Promise((r) => { wait.set(++id, r); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); }), call = (args) => ask('tools/call', { name: 'game', arguments: { args } });
  try { await ask('initialize', {}); const before = snapshot(d);
    for (const t of ['scene.json', 'rules.js', 'scene.test.txt']) { const r = await call(`play scene.json "wait 2" --record ${t}`); assert.equal(r.isError, true, `${t}: ${r.content[0].text}`); assert.match(r.content[0].text, /nothing was written/); assert.deepEqual(snapshot(d), before, t); }
    const j = await call('play scene.json "wait 2" --record rules.js --json'); assert.equal(j.isError, true); assert.equal(JSON.parse(j.content[0].text.trim().split('\n').at(-1)).code, 'WOULD_OVERWRITE');
    for (const t of ['../escaped.dat', '--record=../escaped2.dat']) { const r = await call(t.startsWith('--') ? `play scene.json "wait 2" ${t}` : `play scene.json "wait 2" --record ${t}`); assert.equal(r.isError, true, `${t}: ${r.content[0].text}`); assert.match(r.content[0].text, /lies outside the project/); } assert.ok(!existsSync(join(dirname(d), 'escaped.dat')) && !existsSync(join(dirname(d), 'escaped2.dat')), 'nothing was written outside, whatever the ending');
    for (const t of ['install ../escaped_install_dir', 'install ..\\escaped_install2', 'init ../escaped_init']) { const r = await call(t); assert.equal(r.isError, true, `${t}: ${r.content[0].text}`); } assert.ok(!['escaped_install_dir', 'escaped_install2', 'escaped_init'].some((x) => existsSync(join(dirname(d), x))), 'no folder made outside by install or init');
    if (process.platform === 'win32') { /* another drive's own folder (D:file), and a folder of the project that is a junction to elsewhere */ mkdirSync(join(dirname(d), 'elsewhere')); symlinkSync(join(dirname(d), 'elsewhere'), join(d, 'junc'), 'junction'); const drive = `${tmpdir()[0]}:dango-escape-${process.pid}.dat`;
      for (const t of [drive, 'junc/via.dat']) { const r = await call(`play scene.json "wait 2" --record ${t}`); assert.equal(r.isError, true, `${t}: ${r.content[0].text}`); assert.match(r.content[0].text, /lies outside the project/); }
      assert.ok(!existsSync(join(dirname(d), 'elsewhere', 'via.dat')), 'nothing written through the junction'); assert.ok(!existsSync(resolve(drive)), 'nothing written on the other drive\'s folder'); }
    const ok = await call('play scene.json "wait 2" --record run.json'); assert.ok(!ok.isError, ok.content[0].text); assert.ok(existsSync(join(d, 'run.json')));
  } finally { const gone = new Promise((r) => (p.exitCode !== null ? r() : p.once('exit', r))); p.stdin.end(); await gone; rmSync(dirname(d), { recursive: true, force: true, maxRetries: 5 }); }
});

test('glsl and import do not write over their input in other capitals or through a link', { skip: !CAPS && 'capitals count on this system' }, () => {
  const d = game(); try { writeFileSync(join(d, 'fx.frag'), 'void main() { gl_FragColor = vec4(1.0); }\n'); const before = readFileSync(join(d, 'fx.frag'), 'utf8'); const r = run(d, 'glsl', 'fx.frag', 'FX.FRAG'); assert.equal(r.code, 1, r.out); assert.match(r.out, /would overwrite the input/); assert.equal(readFileSync(join(d, 'fx.frag'), 'utf8'), before);
    const m = run(d, 'import', 'wall.png', 'WALL.PNG'); assert.equal(m.code, 1); assert.match(m.out, /would overwrite the input/); } finally { rmSync(dirname(d), { recursive: true, force: true }); }
});
test('the guard: models and their unlit files, the engine, the same name twice; nothing is written by the check itself', async () => {
  const { guardOutputs } = await import('../tools/pack.js'), d = game(), home = join(d, 'engine-home'); mkdirSync(join(home, 'engine'), { recursive: true });
  try { const s = JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')); s.models = [{ id: 'room', file: 'room.lit.glb', from: 'room.glb' }]; writeFileSync(join(d, 'scene.json'), JSON.stringify(s)); for (const f of ['room.glb', 'room.lit.glb']) writeFileSync(join(d, f), 'glb');
    const no = async (targets, what) => { const before = snapshot(d); await assert.rejects(guardOutputs(join(d, 'scene.json'), targets.map((t) => join(d, t)), home), (e) => e.code === 'WOULD_OVERWRITE' && what.test(e.message)); assert.deepEqual(snapshot(d), before); };
    await no(['room.lit.glb'], /room\.lit\.glb is a model of scene\.json/); await no(['room.glb'], /room\.glb is a model of scene\.json \(room\.glb\)/, 'the unlit file bake starts from'); await no(['engine-home/engine/view.js'], /is a file of the engine/); await no(['a.png', 'a.png'], /a\.png is written twice/);
    await guardOutputs(join(d, 'scene.json'), [join(d, 'run.json'), join(d, 'shot.png')], home);
    writeFileSync(join(d, 'two.json'), '{ broken'); await no(['two.json'], /two\.json is a later level \(two\.json\)/, 'a later level that does not read is still kept');
    writeFileSync(join(d, 'two.json'), JSON.stringify({ win: 'none', logic: 'two.js', sky: 'sky2.png', things: [floor, { id: 'p', box: [1, 1, 0.1], at: [0, 1, -3], picture: 'keep2.png' }, { id: 'q', box: [1, 1, 0.1], at: [2, 1, -3], picture: 'gone.png' }] })); writeFileSync(join(d, 'keep2.png'), PNG); writeFileSync(join(d, 'sky2.png'), PNG);
    await no(['keep2.png'], /keep2\.png is a file of two\.json/, 'a later level with a missing picture (gone.png) still keeps the ones that are there'); await no(['sky2.png'], /sky2\.png is a file of two\.json/, 'and its sky');
  } finally { rmSync(dirname(d), { recursive: true, force: true }); }
});

/** The engine's page and modules, file by file (a recursive copy stumbles over some paths on Windows). */
/** Takes a folder away file by file: a recursive rmSync silently fails on some paths on Windows (with letters outside ASCII). */
const wipe = (dir) => { if (!existsSync(dir)) return; for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) wipe(p); else unlinkSync(p); } rmdirSync(dir); };
const copyTree = (from, to) => { mkdirSync(to, { recursive: true }); for (const f of readdirSync(from)) { const a = join(from, f), b = join(to, f); if (statSync(a).isDirectory()) copyTree(a, b); else copyFileSync(a, b); } };
test('pack reads the game\'s own code the same in any folder: beside the engine, inside the engine\'s folder, in a folder whose name begins the same', async () => {
  const { pack } = await import('../tools/pack.js'), { normalize } = await import('../engine/schema.js'), base = mkdtempSync(join(tmpdir(), 'dango-pack-owner-')), home = join(base, 'dango'), nm = join(HOME, 'node_modules');
  try { copyTree(join(HOME, 'engine'), join(home, 'engine'));
    for (const folder of ['separate', 'dango/game', 'dango-project']) {
      const dir = join(base, folder), file = join(dir, 'scene.json'), raw = { win: 'none', view: 'look.js', next: 'two.json', things: [floor] }, two = { win: 'none', view: 'two.js', things: [floor] }; mkdirSync(dir, { recursive: true });
      writeFileSync(file, JSON.stringify(raw)); writeFileSync(join(dir, 'two.json'), JSON.stringify(two)); writeFileSync(join(dir, 'two.js'), 'export function start() {}\n');
      const levels = () => [{ file, scene: normalize(raw).scene, raw }, { file: join(dir, 'two.json'), scene: normalize(two).scene, raw: two }], lost = () => pack(home, nm, levels()).lost.map((l) => /"\.\/(\w+)\.js"/.exec(l)?.[1]);
      writeFileSync(join(dir, 'look.js'), 'import /* real */ "./must.js";\nexport function start() {}\n'); assert.deepEqual(lost(), ['must'], `${folder}: a real import with a comment inside is followed, and its file is missing`);
      writeFileSync(join(dir, 'look.js'), '// import "./ghost.js";\n/* import "./ghost2.js" */\nconst s = "import \'./ghost3.js\'";\nexport function start() {}\n'); assert.deepEqual(lost(), [], `${folder}: imports in comments and strings are not imports`);
      writeFileSync(join(dir, 'look.js'), 'import /* real */ "./must.js";\nexport function start() { return import(/* later */ "./dyn.js"); }\n'); writeFileSync(join(dir, 'must.js'), 'export {} from /* again */ "./deep.js";\n'); writeFileSync(join(dir, 'deep.js'), 'export const d = 1;\n'); writeFileSync(join(dir, 'dyn.js'), 'export const y = 2;\n');
      const full = pack(home, nm, levels()); assert.deepEqual(full.lost, [], folder); const plain = (() => { writeFileSync(join(dir, 'look.js'), 'export function start() {}\n'); return pack(home, nm, levels()); })(); assert.equal(full.modules - plain.modules, 3, `${folder}: must.js, deep.js and dyn.js are packed`);
      writeFileSync(join(dir, 'two.js'), 'import /* next level */ "./lost2.js";\nexport function start() {}\n'); assert.deepEqual(lost(), ['lost2'], `${folder}: the view of the next level too`); writeFileSync(join(dir, 'two.js'), 'export function start() {}\n');
    }
  } finally { rmSync(base, { recursive: true, force: true, maxRetries: 3 }); }
});

test('a game inside the engine\'s own folder: pack stops at the missing import and keeps the old game, over the command line and --json', { timeout: 120000 }, () => {
  const d = join(HOME, 'showcase', 'ours', `_outputs${process.pid}`, 'game'); mkdirSync(d, { recursive: true });
  try { writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', view: 'look.js', things: [floor] })); writeFileSync(join(d, 'look.js'), 'import /* human */ "./lost.js";\nexport function start() {}\n'); writeFileSync(join(d, 'prior.html'), 'the game as it was');
    const c = run(d, 'check', 'scene.json'); assert.equal(c.code, 1); assert.match(c.out, /lost\.js/); const p = run(d, 'pack', 'scene.json', 'prior.html', '--json'); assert.equal(p.code, 1, p.out); assert.equal(p.json?.code, 'MISSING_IMPORT'); assert.match(JSON.stringify(p.json.lost), /lost\.js/); assert.equal(readFileSync(join(d, 'prior.html'), 'utf8'), 'the game as it was');
    writeFileSync(join(d, 'look.js'), '// import "./ghost.js";\nexport function start() {}\n'); assert.equal(run(d, 'check', 'scene.json').code, 0, 'a commented import is no import'); const ok = run(d, 'pack', 'scene.json', 'prior.html'); assert.equal(ok.code, 0, ok.out); assert.ok(readFileSync(join(d, 'prior.html'), 'utf8').length > 100000);
  } finally { wipe(dirname(d)); assert.ok(!existsSync(dirname(d)), 'nothing of the test stays in the engine folder'); }
});
