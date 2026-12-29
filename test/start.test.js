// The first minutes of an AI that has just installed the engine and knows nothing.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFile, spawn, spawnSync } from 'node:child_process'; import { mkdtempSync, mkdirSync, readFileSync, rmSync, readdirSync, writeFileSync, copyFileSync, statSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createInterface } from 'node:readline';
/* As on a computer without a global dango command: only node itself on the PATH. */
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'path')); ENV.PATH = dirname(process.execPath);
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), FULL = `node "${X.replaceAll('\\', '/')}"`, run = (cwd, ...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd, env: ENV }, (e, out, err) => r({ code: e?.code ?? 0, out: out.trim(), err: err.trim() })));
/** "dango <command>" that cannot run here as it is written. */
const BARE = /(?<![\w./\\-])dango (?=(?:start|guide|how|more|mood|land|cars|three|own|check|play|test|shot|pack|serve|host|help|open|map|find|set|diff|close|install)\b)/;
/** Not cpSync: it ends Node 24 on Windows, without a word, when the path has Chinese characters. */
const copy = (a, b) => { if (!statSync(a).isDirectory()) return copyFileSync(a, b); mkdirSync(b, { recursive: true }); for (const f of readdirSync(a)) copy(join(a, f), join(b, f)); };
/** A printed command, run in a shell exactly as it was printed. */
const shell = (cwd, line) => { const r = spawnSync(line, { cwd, shell: true, env: ENV, encoding: 'utf8', timeout: 120000 }); return { code: r.status, out: `${r.stdout}${r.stderr}`.trim() }; };
const inside = async (f) => { const d = mkdtempSync(join(tmpdir(), 'dango start ')); try { await f(d); } finally { rmSync(d, { recursive: true, force: true, maxRetries: 20, retryDelay: 300 }); /* a closed browser lets go of its profile a moment later */ } };
test('the manual, a slip and a missing file: each answer says what to do next', () => inside(async (d) => {
  const [manual, guide, slip, none, noScene, help] = await Promise.all([run(d, 'start'), run(d, 'guide'), run(d, 'chek', 'a.json'), run(d, 'shot'), run(d, 'check', 'scene.json'), run(d)]);
  assert.match(manual.out, /^# dango/); assert.doesNotMatch(manual.out, /Run from this folder/); assert.ok(guide.out.includes(`${FULL} map`)); assert.match(help.out, /start .*manual/);
  assert.equal(slip.code, 1); assert.match(slip.err, /did you mean "check"/); assert.ok(slip.err.length < 250, slip.err); assert.match(none.err, /^which scene\? shot scene/); assert.ok(noScene.err.includes(`${FULL} start`), noScene.err);
  assert.ok(help.out.length < 900, `the first page is short: ${help.out.length}`); assert.ok(help.out.includes(`${FULL} start`)); const all = await run(d, 'help'); assert.match(all.out, /EXISTING THREE\.JS PROJECT/); assert.ok(all.out.length > 3 * help.out.length);
  for (const [name, r] of Object.entries({ manual, guide, slip, noScene, help })) assert.doesNotMatch(r.out + r.err, BARE, `${name} names a command that does not run without a global install`);
  const example = JSON.parse(/for example (\{.*\})\. The manual/.exec(noScene.err)[1]), { normalize } = await import('../engine/schema.js'); assert.ok(normalize(example).scene.things.length === 2);
}));
test('without a global command, the next step that is printed runs when copied as it is', () => inside(async (d) => {
  const noScene = await run(d, 'check', 'scene.json'); writeFileSync(join(d, 'scene.json'), /for example (\{.*\})\. The manual/.exec(noScene.err)[1]);
  const none = await run(d, 'test', 'scene.json'), next = /Try one: (.+?) {3}\(kept in/.exec(none.err)?.[1]; assert.equal(none.code, 1); assert.ok(next?.startsWith(FULL), none.err);
  const r = shell(d, next); assert.match(r.out, /FAIL bridge|of 1 ok/, r.out); assert.doesNotMatch(r.out, /not recognized|not found|No such file/);
  const pub = await run(d, 'how', 'publish'), pack = /`([^`]+ pack scene\.json game\.html)`/.exec(pub.out)?.[1]; assert.ok(pack?.startsWith(FULL), pub.out); assert.equal(shell(d, pack).code, 0); assert.ok(readFileSync(join(d, 'game.html'), 'utf8').length > 1e6);
}));
test('without a global command, in a folder with spaces: the conversion example of the manual and the form in help run when copied as they are', () => inside(async (d) => {
  const game = join(d, 'my new game'); mkdirSync(game); const start = await run(game, 'start'); assert.doesNotMatch(start.out, /node dango\.js/, 'no command that only runs in the engine folder'); assert.doesNotMatch(start.out, BARE);
  const conv = /`([^`]+ import model\.blend out\.glb)`/.exec(start.out)?.[1]; assert.ok(conv?.startsWith(FULL), conv); const r = shell(game, conv); assert.notEqual(r.code, 0, 'there is no model.blend here'); assert.doesNotMatch(r.out, /Cannot find module|not recognized|No such file or directory/, r.out); assert.match(r.out, /model\.blend/, 'dango itself says what is missing');
  const help = (await run(game, 'help')).out.split('\n')[2]; assert.ok(help.startsWith(`${FULL} <command> <scene.json>`), help); const land = (await run(game, 'land')).out; assert.doesNotMatch(land, /node dango\.js/); assert.ok(land.includes(`${FULL} check`));
}));
test('without a global command, the hint for an existing Three.js project runs as printed', () => inside(async (d) => {
  for (const f of ['index.html', 'main.js']) copyFileSync(fileURLToPath(new URL(`./fixture/${f}`, import.meta.url)), join(d, f)); copy(fileURLToPath(new URL('../node_modules/three/build', import.meta.url)), join(d, 'node_modules/three/build'));
  const map = await run(d, 'map'), next = /Run: (.+ open)$/m.exec(map.out)?.[1]; assert.equal(map.code, 1); assert.ok(next?.startsWith(FULL), map.out); assert.doesNotMatch(map.out, BARE);
  try { const r = shell(d, next); assert.equal(r.code, 0, r.out); assert.match(r.out, /^open: Three\.js r\d+/); } finally { await run(d, 'close'); }
}));
test('over MCP: when the client goes, the page session the server started goes too', () => inside(async (d) => {
  for (const f of ['index.html', 'main.js']) copyFileSync(fileURLToPath(new URL(`./fixture/${f}`, import.meta.url)), join(d, f)); copy(fileURLToPath(new URL('../node_modules/three/build', import.meta.url)), join(d, 'node_modules/three/build'));
  const p = spawn(process.execPath, [fileURLToPath(new URL('../attach/mcp.js', import.meta.url)), '--root', d], { env: ENV }), said = new Promise((r) => createInterface({ input: p.stdout }).once('line', (l) => r(JSON.parse(l).result)));
  p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'map', arguments: {} } })}\n`); const map = await said; assert.equal(map.isError, false, map.content[0].text);
  const session = JSON.parse(readFileSync(join(d, '.dango', 'session.json'), 'utf8')).pid, alive = (n) => { try { process.kill(n, 0); return true; } catch { return false; } }; assert.ok(alive(session));
  const ended = new Promise((r) => p.once('exit', r)); p.stdin.end(); await ended; for (let i = 0; i < 50 && alive(session); i++) await new Promise((r) => setTimeout(r, 100)); assert.ok(!alive(session), 'the session is still running');
}));
test('a page whose Three.js never comes fails open at once with what the page said; fixed, the next open works', () => inside(async (d) => {
  for (const f of ['index.html', 'main.js']) copyFileSync(fileURLToPath(new URL(`./fixture/${f}`, import.meta.url)), join(d, f));
  try { const t0 = Date.now(), bad = await run(d, 'open'); assert.equal(bad.code, 1, bad.out); assert.match(bad.out, /^no Three\.js came up in index\.html within \d+ s\. The page said:/); assert.ok(Date.now() - t0 < 40000, `took ${Date.now() - t0} ms`);
    copy(fileURLToPath(new URL('../node_modules/three/build', import.meta.url)), join(d, 'node_modules/three/build')); const good = await run(d, 'open'); assert.equal(good.code, 0, good.out); assert.match(good.out, /^open: Three\.js r\d+/); } finally { await run(d, 'close'); }
}));
test('the same cause gives the same answer and the same failure on the command line and over MCP', () => inside(async (d) => {
  const at = (name, o) => writeFileSync(join(d, name), JSON.stringify({ player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [20, 1, 6], at: [0, -0.5, 0] }], ...o }));
  at('good.json', { win: 'none' }); at('nogoal.json', {}); writeFileSync(join(d, 'good.test.txt'), 'far: right 30 => x > 50\n'); writeFileSync(join(d, 'v.js'), "import x from './gone.js';\nexport function start() {}\n"); at('lost.json', { win: 'none', view: 'v.js' });
  const cases = [['check good.json', 0], ['check nogoal.json', 1], ['test good.json', 1], ['play good.json "right until x > 99 max 5"', 1], ['chek good.json', 1], ['play good.json "wait 1" --trace x', 1], ['check lost.json', 1], ['how publish', 0], ['check absent.json', 1]];
  const asks = cases.map(([c], i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name: 'game', arguments: { args: c } } })).join('\n') + '\n', r = spawnSync(process.execPath, [fileURLToPath(new URL('../attach/mcp.js', import.meta.url)), '--root', d], { input: asks, encoding: 'utf8', env: ENV, timeout: 120000 }), mcp = new Map(r.stdout.trim().split(/\r?\n/).map((l) => { const m = JSON.parse(l); return [m.id, m.result]; }));
  const same = (t) => t.replaceAll(FULL, 'dango').replace(/\([\d.]+ s\)/g, '(time)').trim(); /* how long a run took differs every time */
  for (const [i, [c, code]] of cases.entries()) { const cli = await run(d, ...[...c.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2])), m = mcp.get(i + 1); assert.equal(cli.code, code, `${c}: ${cli.out}${cli.err}`); assert.equal(m.isError, code === 1, `MCP ${c}`); assert.equal(same(m.content[0].text), same([cli.out, cli.err].filter(Boolean).join('\n')), c); }
}));
test('a game folder and a Three.js project: the other kind of command names the right one, and nothing is written', () => inside(async (d) => {
  const game = join(d, 'game'), page = join(d, 'page'); mkdirSync(game); mkdirSync(page); writeFileSync(join(game, 'scene.json'), JSON.stringify({ win: 'none', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [20, 1, 6], at: [0, -0.5, 0] }] })); writeFileSync(join(game, 'game.html'), '<!doctype html>');
  for (const cmd of [['map'], ['open'], ['find', 'box']]) { const r = await run(game, ...cmd); assert.equal(r.code, 1, cmd[0]); assert.match(r.out, /dango game \(scene\.json\)/); assert.ok(r.out.includes(`${FULL} check scene.json`), r.out); }
  assert.deepEqual(readdirSync(game).sort(), ['game.html', 'scene.json'], 'no .dango folder in a game');
  copyFileSync(join(game, 'scene.json'), join(game, 'LOUD.JSON')); const loud = await run(game, 'play', 'LOUD.JSON', 'wait 2'); assert.match(loud.out, /^frame 2 playing/m, loud.out + loud.err); assert.match((await run(game, 'check', 'scene.json')).out, /^OK/);
  writeFileSync(join(page, 'index.html'), '<!doctype html>'); mkdirSync(join(page, '.dango')); writeFileSync(join(page, '.dango', 'config.json'), '{ "open": "index.html" }');
  const html = await run(page, 'check', 'index.html'); assert.equal(html.code, 1); assert.ok(html.err.includes(`${FULL} open index.html`), html.err); assert.doesNotMatch(html.err, /valid JSON/);
  const none = await run(page, 'test'); assert.equal(none.code, 1); assert.match(none.err, /existing Three\.js project/); assert.ok(none.err.includes(`${FULL} play "<steps>" --keep`), none.err);
}));
test('which project: a subfolder belongs to its project, a nested one of its own wins, MCP keeps to the root that install wrote', () => inside(async (d) => {
  const { findRoot } = await import('../attach/cli.js'), proj = join(d, 'proj'), sub = join(proj, 'sub'), nested = join(proj, 'nested'), game = join(d, 'game');
  for (const p of [sub, join(proj, '.dango'), join(nested, '.dango'), game]) mkdirSync(p, { recursive: true }); for (const p of [proj, nested]) { writeFileSync(join(p, 'index.html'), '<!doctype html>'); writeFileSync(join(p, '.dango', 'config.json'), '{ "open": "index.html" }'); }
  assert.equal(findRoot(sub), proj); assert.equal(findRoot(nested), nested); assert.equal(findRoot(d), null);
  assert.equal((await run(sub, 'close')).out, 'was not open'); const outside = await run(d, 'close'); assert.equal(outside.code, 1); assert.match(outside.out, /no project open here/);
  writeFileSync(join(game, 'scene.json'), JSON.stringify({ win: 'none', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [20, 1, 6], at: [0, -0.5, 0] }] })); await run(game, 'install');
  const entry = JSON.parse(readFileSync(join(game, '.mcp.json'), 'utf8')).mcpServers.dango; assert.deepEqual(entry.args.slice(1), ['--root', game]);
  const mcp = (cwd, args, calls) => { const asks = calls.map(([name, a], i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, method: 'tools/call', params: { name, arguments: a } })).join('\n') + '\n', r = spawnSync(process.execPath, args, { cwd, input: asks, encoding: 'utf8', env: ENV, timeout: 60000 }); return r.stdout.trim().split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l).result); };
  const [fromParent] = mcp(d, entry.args, [['game', { args: 'check scene.json' }]]); assert.equal(fromParent.isError, false, fromParent.content[0].text); assert.match(fromParent.content[0].text, /^OK/);
  const [noRoot] = mcp(d, [entry.args[0]], [['game', { args: 'check scene.json' }]]); assert.equal(noRoot.isError, true); assert.ok(noRoot.content[0].text.includes(join(d, 'scene.json')), 'says in which folder it looked');
  const [moved] = mcp(d, [entry.args[0], '--root', join(d, 'gone')], [['game', { args: 'start' }]]); assert.equal(moved.isError, true); assert.match(moved.content[0].text, /not there any more.*install/s);
  const [page] = mcp(game, [entry.args[0]], [['map', {}]]); assert.equal(page.isError, true); assert.match(page.content[0].text, /holds a dango game.*tool game/s);
  const [none] = mcp(d, [entry.args[0]], [['map', {}]]); assert.equal(none.isError, true); assert.match(none.content[0].text, /what should be opened/);
  assert.ok(!readdirSync(game).includes('.dango') && !readdirSync(d).includes('.dango'), 'nothing is set up where no page was named');
}));
test('install: skills for new games and for existing projects, a note for other agents that works without a global install', () => inside(async (d) => {
  writeFileSync(join(d, '.mcp.json'), JSON.stringify({ mcpServers: { mine: { command: 'other' } } })); writeFileSync(join(d, 'AGENTS.md'), 'My own notes.\n'); await run(d, 'install'); await run(d, 'install'); assert.equal(JSON.parse(readFileSync(join(d, '.mcp.json'), 'utf8')).mcpServers.mine.command, 'other'); assert.match(readFileSync(join(d, 'AGENTS.md'), 'utf8'), /^My own notes\.\n/); assert.deepEqual(readdirSync(join(d, '.claude/skills')).sort(), ['dango-game', 'dango-threejs']); const note = readFileSync(join(d, 'AGENTS.md'), 'utf8'); assert.equal(note.split('<!-- dango -->').length, 2); assert.match(note, /start` prints the manual/); assert.match(note, /Never read the engine's own files/);
}));
test('over MCP: a new game from the manual to the check', () => inside(async (d) => {
  const p = spawn(process.execPath, [fileURLToPath(new URL('../attach/mcp.js', import.meta.url))], { cwd: d }), wait = new Map(); let id = 0; createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); wait.get(m.id)(m.result); }); const ask = (method, params) => new Promise((r) => { wait.set(++id, r); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); }), game = async (args) => (await ask('tools/call', { name: 'game', arguments: { args } })).content[0].text;
  try { assert.match((await ask('initialize', {})).instructions, /start/); assert.ok(JSON.stringify(await ask('tools/list')).length < 3600, 'paid for in every conversation'); assert.match(await game('start'), /^# dango/); assert.match(await game('how publish'), /dango pack/); assert.match(await game('serve scene.json'), /in a terminal/);
    const serve = await game('dango serve scene.json'); assert.ok(serve.endsWith(`${FULL} serve scene.json`), serve); /* one launcher, the word "dango" once */ assert.match(await game(`${FULL} check missing.json`), /cannot read/); assert.match(await game('dango check missing.json'), /cannot read/); } finally { const gone = new Promise((r) => p.once('exit', r)); p.kill(); await gone; }
}));
test('everyday questions find an answer, in few words', async () => { const { how } = await import('../tools/how.js'), home = fileURLToPath(new URL('..', import.meta.url)); for (const [q, has] of [['deploy', /dango pack/], ['port', /--port/], ['black screen', /shot/], ['chromium', /playwright-core install/], ['sprint', /player\.speed/], ['ladder', /velocity/], ['boss', /walker/]]) { const a = how(home, q.split(' ')); assert.match(a, has, q); assert.ok(a.length < 1500, `${q}: ${a.length}`); } });
