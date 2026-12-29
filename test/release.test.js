// What an AI gets from the two packages of tools/release.mjs (and from plain npm pack): installed on their own, every manual is there and every first command works.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { createRequire } from 'node:module'; import { fileURLToPath, pathToFileURL } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), PKG = JSON.parse(readFileSync(join(HOME, 'package.json'), 'utf8')), work = mkdtempSync(join(tmpdir(), 'dango-release-test-'));
const { BOOKS } = await import('../tools/how.js');
/** npm itself, without a shell: the paths have spaces. */
const npm = [process.env.npm_execpath, join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), join(dirname(process.execPath), '../lib/node_modules/npm/bin/npm-cli.js')].find((f) => f && /npm-cli\.js$/.test(f) && existsSync(f));
/* As on a computer without a global dango command, so that what is printed is the same everywhere. */
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'path')); ENV.PATH = dirname(process.execPath);
const run = (cwd, file, args, input) => { const r = spawnSync(process.execPath, [file, ...args], { cwd, input, env: ENV, encoding: 'utf8', timeout: 120000, windowsHide: true }); return { code: r.status, out: (r.stdout ?? '').trim(), err: (r.stderr ?? '').trim() }; };
const kinds = {}; let cannot = null;
before(() => {
  if (!npm) { cannot = 'npm-cli.js not found next to node'; return; }
  const out = join(work, 'out'), r = run(HOME, join(HOME, 'tools/release.mjs'), [out]); assert.equal(r.code, 0, r.err);
  mkdirSync(join(work, 'plain')); const p = spawnSync(process.execPath, [npm, 'pack', '--silent', '--pack-destination', join(work, 'plain')], { cwd: HOME, encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr);
  const tgz = { lean: join(out, `dango-engine-${PKG.version}.tgz`), debug: join(out, `dango-engine-debug-${PKG.version}.tgz`), plain: join(work, 'plain', readdirSync(join(work, 'plain'))[0]) };
  for (const [kind, file] of Object.entries(tgz)) {
    assert.ok(existsSync(file), `${kind}: ${file} was not made`); const proj = join(work, `${kind} project`); mkdirSync(proj); writeFileSync(join(proj, 'package.json'), '{ "private": true }');
    const i = spawnSync(process.execPath, [npm, 'install', '--offline', '--no-audit', '--no-fund', '--ignore-scripts', file], { cwd: proj, encoding: 'utf8', timeout: 180000 });
    if (i.status) { if (/ENOTCACHED|offline/i.test(i.stderr)) { cannot = 'the npm cache of this computer lacks the dependencies (installs here are offline only)'; return; } assert.fail(`${kind}: npm install: ${i.stderr.slice(-400)}`); }
    const game = join(work, `${kind} game`); mkdirSync(game); kinds[kind] = { root: join(proj, 'node_modules', kind === 'debug' ? 'dango-engine-debug' : 'dango-engine'), game, proj };
  }
});
after(() => rmSync(work, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));
for (const kind of ['lean', 'debug', 'plain']) test(`${kind} package: every manual, the first commands, a game and MCP, with nothing borrowed from this checkout`, async (t) => {
  if (cannot) return t.skip(cannot); const { root, game, proj } = kinds[kind], cli = join(root, 'dango.js'), dango = (...a) => run(game, cli, a), { runnable } = await import(pathToFileURL(join(root, 'attach/cli.js')).href), here = `node "${cli.replaceAll('\\', '/')}"`;
  for (const book of Object.keys(BOOKS)) assert.ok(existsSync(join(root, book)), `${book} is not in the ${kind} package`);
  assert.ok(createRequire(join(root, 'package.json')).resolve('three').startsWith(proj), 'three must come from the installed project');
  assert.equal(existsSync(join(root, 'debug')), kind !== 'lean', 'only the lean package is without the debug mode');
  for (const [cmd, mark] of [['start', /^# dango/], ['guide', /\bmap\b/]]) { const r = dango(cmd); assert.equal(r.code, 0, `${cmd}: ${r.err}`); assert.match(r.out, mark, `${cmd} printed: ${r.out.slice(0, 80)}`); }
  for (const cmd of ['land', 'cars', 'three', 'mood', 'more']) { const r = dango(cmd); assert.equal(r.code, 0, `${cmd}: ${r.err}`); assert.equal(r.out, runnable(readFileSync(join(root, `${cmd.toUpperCase()}.md`), 'utf8').trim(), here), `${cmd} must print the package's own ${cmd.toUpperCase()}.md, its commands as they run here`); }
  for (const [words, mark] of [['publish', /pack/], ['land', /./], ['cars', /./]]) { const r = dango('how', words); assert.equal(r.code, 0, `how ${words}: ${r.err}`); assert.doesNotMatch(r.out, /nothing about|ENOENT/, `how ${words}: ${r.out.slice(0, 120)}`); assert.match(r.out, mark); }
  writeFileSync(join(game, 'scene.json'), JSON.stringify({ name: 'mini', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [20, 1, 6], at: [0, -0.5, 0] }, { id: 'end', kind: 'goal', at: [6, 1, 0] }] }));
  assert.match(dango('check', 'scene.json').out, /^OK/); const play = dango('play', 'scene.json', 'right 120'); assert.equal(play.code, 0, play.err); assert.match(play.out, /won/);
  const pack = dango('pack', 'scene.json', 'game.html'); assert.equal(pack.code, 0, pack.err); assert.ok(readFileSync(join(game, 'game.html'), 'utf8').length > 1e6);
  const asks = [{ method: 'initialize', params: {} }, { method: 'tools/call', params: { name: 'game', arguments: { args: 'how publish' } } }, { method: 'tools/call', params: { name: 'game', arguments: { args: 'check scene.json' } } }];
  const mcp = run(game, join(root, 'attach/mcp.js'), [], asks.map((m, i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, ...m })).join('\n') + '\n'), said = new Map(mcp.out.split(/\r?\n/).filter(Boolean).map((l) => { const m = JSON.parse(l); return [m.id, m.result]; }));
  assert.equal(said.get(1)?.serverInfo.version, PKG.version, 'MCP must give the version of its package'); for (const id of [2, 3]) assert.equal(said.get(id)?.isError, false, said.get(id)?.content[0].text);
  assert.match(said.get(2).content[0].text, /pack/); assert.match(said.get(3).content[0].text, /^OK/);
});
