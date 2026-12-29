// A project inside another: which one a folder belongs to, for the command line, MCP and saving into the source. Nothing of a parent is read or changed from a project of its own.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { execFile, spawn } from 'node:child_process'; import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { findRoot, send } from '../attach/cli.js'; import { Sources } from '../attach/source.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), X = join(HOME, 'dango.js'), base = mkdtempSync(join(tmpdir(), 'dango nested ')), open = [];
const copy = (a, b) => { mkdirSync(b, { recursive: true }); for (const f of readdirSync(a)) copyFileSync(join(a, f), join(b, f)); }; // fs.cpSync crashes Node 24 on Windows when the path has Chinese characters
const put = (f, text) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); return f; };
after(async () => { for (const r of open) await send(r, 'close').catch(() => {}); rmSync(base, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }); });

test('findRoot: a subfolder belongs to the project above, a project inside it to nobody until it is opened', () => {
  const d = join(base, 'roots'), cfg = (p, o) => put(join(p, '.dango', 'config.json'), JSON.stringify({ open: o }));
  const parent = join(d, 'parent'); put(join(parent, 'index.html'), '<p>'); cfg(parent, 'index.html');
  for (const f of ['src/a', 'assets']) mkdirSync(join(parent, f), { recursive: true });
  put(join(parent, 'child/package.json'), '{}'); mkdirSync(join(parent, 'child/src'), { recursive: true }); put(join(parent, 'page/index.html'), '<p>'); put(join(parent, 'repo/.git/HEAD'), 'x'); put(join(parent, 'ai/.mcp.json'), '{}');
  put(join(parent, 'game/scene.json'), '{"things":[]}'); put(join(parent, 'levels/one.json'), '{"player":{"at":[0,0,0]}}'); put(join(parent, 'opened/index.html'), '<p>'); cfg(join(parent, 'opened'), 'index.html'); mkdirSync(join(parent, 'opened/src'));
  const built = join(d, 'built'); put(join(built, 'package.json'), '{}'); cfg(built, 'dist/index.html'); put(join(built, 'dist/index.html'), '<p>'); mkdirSync(join(built, 'dist/assets')); put(join(built, 'public/index.html'), '<p>');
  for (const [at, want] of [['parent', parent], ['parent/src/a', parent], ['parent/assets', parent], ['parent/child', null], ['parent/child/src', null], ['parent/page', null], ['parent/repo', null], ['parent/ai', null], ['parent/game', null], ['parent/levels', null], ['parent/opened', join(parent, 'opened')], ['parent/opened/src', join(parent, 'opened')],
    ['built/dist', built], ['built/dist/assets', built], ['built/public', null], ['..', null]]) assert.equal(findRoot(join(d, at)), want, at);
});

test('the source files of a page: its own first, never one of a project opened inside it, and main.js is not domain.js', () => {
  const r = join(base, 'sources'); put(join(r, 'index.html'), '<script type="module" src="main.js"></script>'); put(join(r, 'domain.js'), 'export const domain = 1;\n'); put(join(r, 'main.js'), 'const crate = { roughness: 0.71 };\n');
  put(join(r, 'child/package.json'), '{}'); put(join(r, 'child/main.js'), 'const crate = { roughness: 0.33 };\nball.position.set(1.25, 2.5, -3);\n'); put(join(r, 'opened/index.html'), '<p>'); put(join(r, 'opened/.dango/config.json'), '{"open":"index.html"}'); put(join(r, 'opened/main.js'), 'const crate = { roughness: 0.99 };\n');
  const s = new Sources(r), rel = s.files.map((f) => s.rel(f)); assert.deepEqual(s.tuples([1.25, 2.5, -3]), [], 'three numbers only the project inside has are never a place to save into'); assert.ok(!rel.some((f) => f.startsWith('opened/')), rel.join()); assert.ok(rel.indexOf('main.js') < rel.indexOf('child/main.js'), rel.join());
  assert.equal(s.rel(s.file('main.js')), 'main.js', 'the exact name, not "ambiguous"'); assert.equal(s.rel(s.file('child/main.js')), 'child/main.js'); assert.throws(() => s.file('ain.js'), /no file/);
  s.serve('http://127.0.0.1:1/main.js', readFileSync(join(r, 'main.js'), 'utf8')); const at = s.place('http://127.0.0.1:1/main.js', 1, 7); assert.equal(s.rel(at.file), 'main.js'); assert.equal(readFileSync(at.file, 'utf8').slice(at.pos, at.pos + 5), 'crate');
  s.serve('http://127.0.0.1:1/child/main.js', readFileSync(join(r, 'child/main.js'), 'utf8')); assert.equal(s.rel(s.place('http://127.0.0.1:1/child/main.js', 1, 7).file), 'child/main.js');
});

// The same three projects for the command line and MCP: a parent page, a project of its own inside it, a dango game inside it.
const page = (d, rough, more = {}) => { copy(join(HOME, 'test/fixture'), d); copy(join(HOME, 'node_modules/three/build'), join(d, 'node_modules/three/build')); const f = join(d, 'main.js'); writeFileSync(f, readFileSync(f, 'utf8').replace('roughness: 0.71', `roughness: ${rough}`)); for (const [k, v] of Object.entries(more)) writeFileSync(join(d, k), v); return d; };
const run = (cwd, ...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd, timeout: 120000 }, (e, out, err) => r({ code: e?.code ?? 0, out: `${out}${err}`.trim() })));
const P = join(base, 'parent'), CHILD = join(P, 'child-proj'), GAME = join(P, 'child-game'), MCP = join(P, 'child-mcp'), SRC = join(P, 'src'), text = (f) => readFileSync(f, 'utf8'), alive = (r) => { try { const { pid } = JSON.parse(text(join(r, '.dango', 'session.json'))); process.kill(pid, 0); return pid; } catch { return 0; } };
let crate = 0, parentPid = 0;

test('command line: the subfolder uses the parent; a project inside it reads and changes nothing of the parent', { timeout: 240000 }, async () => {
  page(P, 0.71, { 'domain.js': 'export const domain = 1;\n' }); mkdirSync(SRC); page(CHILD, 0.33, { 'package.json': '{"name":"child"}' }); put(join(GAME, 'scene.json'), JSON.stringify({ player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [9, 1, 9], at: [0, -0.5, 0] }] })); page(MCP, 0.55);
  const o = await run(P, 'open', '--start', 'click Start'); open.push(P); assert.equal(o.code, 0, o.out); assert.match(o.out, /6 objects/); parentPid = alive(P); assert.ok(parentPid, 'the parent session runs');
  const f = await run(P, 'find', 'crate'); assert.equal(f.code, 0, f.out); assert.match(f.out, /(^|[\s(])main\.js:6:/m, 'the parent page has its own main.js'); crate = +/#(\d+) crate/.exec(f.out)[1]; const [mine, others = ''] = f.out.split('in projects of their own inside this folder'); assert.doesNotMatch(mine, /child-|domain\.js/, 'the object and the page\'s code are the parent\'s'); assert.match(others, /^, not this page \((?:dango|node "[^"]+dango\.js") open there to change them\): \d+ places\nchild-/, 'the copies in the projects inside are named as theirs');
  const c = await run(P, 'code', 'main.js:6'); assert.equal(c.code, 0, c.out); assert.match(c.out, /roughness: 0\.71/, 'main.js is the parent\'s, not "ambiguous" with child-proj/main.js');
  const s = await run(SRC, 'find', 'crate'); assert.equal(s.code, 0, s.out); assert.match(s.out, /main\.js:6:/, 'a plain subfolder belongs to the project');
  const before = text(join(P, 'main.js'));
  for (const [cwd, args, says] of [[CHILD, ['map'], /no project open here \(.*parent is open, but this folder is a project of its own/], [CHILD, ['set', String(crate), 'material.roughness', '0.19', '--save'], /no project open here/], [CHILD, ['close'], /no project open here/], [GAME, ['map'], /holds a dango game/], [GAME, ['set', String(crate), 'material.roughness', '0.19', '--save'], /holds a dango game/]]) {
    const r = await run(cwd, ...args); assert.equal(r.code, 1, `${args[0]} in ${cwd}: ${r.out}`); assert.match(r.out, says); }
  assert.equal(text(join(P, 'main.js')), before, 'the parent\'s source as it was'); assert.equal(alive(P), parentPid, 'close in the child did not close the parent'); for (const d of [CHILD, GAME]) assert.ok(!existsSync(join(d, '.dango')), `nothing written into ${d}`);
});

test('command line: open in the project inside opens that one beside the parent; each saves into its own files', { timeout: 240000 }, async () => {
  const o = await run(CHILD, 'open', '--start', 'click Start'); open.push(CHILD); assert.equal(o.code, 0, o.out); assert.ok(existsSync(join(CHILD, '.dango', 'config.json')), 'the child is a project now'); assert.equal(alive(P), parentPid, 'the parent session still runs');
  const n = +/#(\d+) crate/.exec((await run(CHILD, 'find', 'crate')).out)[1], s = await run(CHILD, 'set', String(n), 'material.roughness', '0.19', '--save'); assert.equal(s.code, 0, s.out); assert.match(s.out, /saved main\.js:6:\d+ +0\.33 -> 0\.19/);
  assert.match(text(join(CHILD, 'main.js')), /roughness: 0\.19/); assert.match(text(join(P, 'main.js')), /roughness: 0\.71/, 'the parent\'s file is as it was');
  const p = await run(P, 'set', String(crate), 'material.roughness', '0.6', '--save'); assert.equal(p.code, 0, p.out); assert.match(p.out, /saved main\.js:6:\d+ +0\.71 -> 0\.6/); assert.match(text(join(P, 'main.js')), /roughness: 0\.6/); assert.match(text(join(CHILD, 'main.js')), /roughness: 0\.19/, 'and the child\'s as the child left it');
});

/** An MCP client of its own, started in a folder like a client does. */
const client = (cwd) => { const env = { ...process.env }; delete env.DANGO_ROOT; const p = spawn(process.execPath, [join(HOME, 'attach', 'mcp.js')], { cwd, env }), wait = new Map(); let buf = '', id = 0;
  p.stdout.setEncoding('utf8').on('data', (d) => { buf += d; for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) { try { const m = JSON.parse(buf.slice(0, i)); wait.get(m.id)?.(m); } catch {} } });
  const ask = (method, params) => new Promise((r) => { const n = ++id; wait.set(n, r); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: n, method, params })}\n`); });
  return { tool: async (name, args = {}) => { const m = await ask('tools/call', { name, arguments: args }); return { ok: !m.result.isError, text: m.result.content[0].text }; }, ask, end: () => new Promise((r) => { p.on('exit', r); p.stdin.end(); }) }; };

test('MCP: started in the project inside, it opens that one; in the game folder it refuses; in a subfolder it uses the parent', { timeout: 240000 }, async () => {
  const before = text(join(P, 'main.js')), m = client(MCP); await m.ask('initialize', {});
  try { const map = await m.tool('map'); assert.ok(map.ok, map.text); assert.ok(existsSync(join(MCP, '.dango', 'config.json')), 'set up in child-mcp, where the client started'); assert.equal(alive(P), parentPid, 'the parent session still runs');
    const n = +/#(\d+) crate/.exec((await m.tool('find', { q: 'crate' })).text)[1], s = await m.tool('set', { n, path: 'material.roughness', value: '0.44', save: true }); assert.ok(s.ok, s.text); assert.match(s.text, /0\.55 -> 0\.44/);
    assert.match(text(join(MCP, 'main.js')), /roughness: 0\.44/); assert.equal(text(join(P, 'main.js')), before, 'the parent\'s file is as it was'); } finally { await m.end(); }
  assert.ok(!alive(MCP), 'the session the client started went with it'); assert.equal(alive(P), parentPid);
  const g = client(GAME); await g.ask('initialize', {}); try { const r = await g.tool('map'); assert.equal(r.ok, false); assert.match(r.text, /holds a dango game/); const c = await g.tool('close'); assert.match(c.text, /nothing to close/); } finally { await g.end(); } assert.ok(!existsSync(join(GAME, '.dango')), 'nothing written into the game folder');
  const s = client(SRC); await s.ask('initialize', {}); try { const r = await s.tool('find', { q: 'crate' }); assert.ok(r.ok, r.text); assert.match(r.text, /main\.js:6:/); } finally { await s.end(); } assert.equal(alive(P), parentPid, 'a client in the subfolder used the parent\'s session and left it open'); assert.ok(!existsSync(join(SRC, '.dango')));
});

test('open again from a subfolder reopens the project in its own folder, not a new one in the subfolder', { timeout: 240000 }, async () => {
  const r = await run(SRC, 'open', '../index.html', '--start', 'click Start'); assert.equal(r.code, 0, r.out); assert.ok(!existsSync(join(SRC, '.dango')), 'no project made in src'); assert.equal(JSON.parse(text(join(P, '.dango', 'config.json'))).open, 'index.html'); assert.ok(alive(P), 'the parent runs again'); assert.ok(alive(CHILD), 'the child was not touched');
});
