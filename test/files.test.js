// A scene file as people save it: with a byte order mark (Windows editors), an upper-case suffix, in a folder with Chinese and spaces. Every entry reads it the same way, and writing back keeps what the file had.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), BOM = '\uFEFF', base = mkdtempSync(join(tmpdir(), 'dango-files-')), dir = join(base, '中文 目录'); mkdirSync(dir);
/** Not rmSync: with recursive it leaves a folder with Chinese characters in place on Windows (Node 24), without a word. */
const remove = (p) => { if (statSync(p).isDirectory()) { for (const f of readdirSync(p)) remove(join(p, f)); rmdirSync(p); } else unlinkSync(p); };
after(() => remove(base));
const run = (...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd: dir }, (e, out, err) => r({ code: e?.code ?? 0, out: out.trim(), err: err.trim() })));
const TEXT = JSON.stringify({ name: 'files', win: 'goal', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [30, 1, 6], at: [5, -0.5, 0] }, { id: 'coin', kind: 'coin', at: [3, 1, 0] }, { id: 'end', kind: 'goal', at: [12, 1, 0] }] }, null, 1);
const FILES = { plain: '场景 一.json', bom: '带 BOM.json', upper: '大写 后缀.JSON' }; writeFileSync(join(dir, FILES.plain), TEXT); writeFileSync(join(dir, FILES.bom), BOM + TEXT); writeFileSync(join(dir, FILES.upper), BOM + TEXT);

test('check, describe, play, test and pack give the same answers for all three files', async () => {
  const seen = {}; for (const [k, f] of Object.entries(FILES)) {
    const [check, describe, play] = await Promise.all([run('check', f), run('describe', f), run('play', f, 'right 200')]); assert.equal(check.code, 0, `${k}: ${check.out}${check.err}`); assert.match(check.out, /^OK/, k);
    const tests = await run('test', f, 'reach: right until won max 400 => coins == 1', '--keep'); assert.equal(tests.code, 0, `${k}: ${tests.out}${tests.err}`);
    const pack = await run('pack', f, `${k}.html`); assert.equal(pack.code, 0, `${k}: ${pack.err}`); assert.ok(readFileSync(join(dir, `${k}.html`), 'utf8').includes('<title>files</title>'));
    seen[k] = { describe: describe.out, play: play.out.split('\n').at(-1), kept: (await run('test', f)).out.split('\n')[0].replace(/\([\d.]+ s\)/, '') }; /* the time it took differs from run to run */ assert.match(play.out, /won/, k);
  }
  assert.deepEqual(seen.bom, seen.plain); assert.deepEqual(seen.upper, seen.plain);
});
test('the debug mode (F2) opens, saves and takes back a file with a BOM, and the BOM stays', async () => {
  const { debugServer } = await import('../debug/server.js'), file = join(dir, FILES.bom), d = debugServer(file);
  const call = (name, body, server = d) => new Promise((done) => { const req = { method: 'POST', headers: { 'x-dango': '1', host: '127.0.0.1:5180' }, async *[Symbol.asyncIterator]() { yield JSON.stringify(body); } }; let code; server.handle(req, { writeHead: (c) => (code = c), end: (t) => done({ code, json: JSON.parse(t) }) }, name); });
  const open = await call('open', {}); assert.equal(open.code, 200, JSON.stringify(open.json)); assert.equal(open.json.raw.things[2].at[0], 12);
  const saved = await call('save', { changes: [{ path: ['things', 2, 'at'], now: [14, 1, 0], name: 'end.at', was: [12, 1, 0] }] }); assert.equal(saved.code, 200, JSON.stringify(saved.json));
  const now = readFileSync(file, 'utf8'); assert.ok(now.startsWith(BOM), 'the BOM is kept'); assert.equal(JSON.parse(now.slice(1)).things[2].at[0], 14); const want = JSON.parse(TEXT); want.things[2].at = [14, 1, 0]; assert.deepEqual(JSON.parse(now.slice(1)), want); const cut = TEXT.indexOf('"id": "end"'); assert.equal(now.slice(1, 1 + cut), TEXT.slice(0, cut), 'nothing before that value moved'); assert.ok(now.trimEnd().endsWith(TEXT.slice(TEXT.lastIndexOf(']')).trimEnd()), 'nor after it');
  assert.equal((await call('undo', {})).code, 200); assert.equal(readFileSync(file, 'utf8'), BOM + TEXT);
  writeFileSync(file, BOM + TEXT.replace('12,', '13,')); const clash = await call('save', { changes: [{ path: ['things', 2, 'at'], now: [15, 1, 0], name: 'end.at', was: [12, 1, 0] }] }); assert.equal(clash.code, 400); assert.match(clash.json.error, /end\.at .*没有保存/); assert.equal(readFileSync(file, 'utf8'), BOM + TEXT.replace('12,', '13,'), 'their value stays'); writeFileSync(file, BOM + TEXT);
  const upper = debugServer(join(dir, FILES.upper)); assert.equal((await call('save', { changes: [{ path: ['name'], now: 'big', name: 'name', was: 'files' }] }, upper)).code, 200); assert.ok(readdirSync(join(dir, '.dango')).includes('大写 后缀.debug.json'), 'notes of LEVEL.JSON go to LEVEL.debug.json');
});
test('install and an existing Three.js project keep working with BOM files of the person', async () => {
  const proj = join(dir, 'proj'); mkdirSync(proj); writeFileSync(join(proj, '.mcp.json'), BOM + JSON.stringify({ mcpServers: { mine: { command: 'other' } } })); writeFileSync(join(proj, 'package.json'), BOM + '{ "name": "p", "scripts": {} }'); writeFileSync(join(proj, 'index.html'), '<!doctype html>');
  const r = await new Promise((done) => execFile(process.execPath, [X, 'install'], { cwd: proj }, (e, out, err) => done({ code: e?.code ?? 0, err }))); assert.equal(r.code, 0, r.err);
  assert.equal(JSON.parse(readFileSync(join(proj, '.mcp.json'), 'utf8')).mcpServers.mine.command, 'other');
  const { setup } = await import('../attach/cli.js'); setup(proj); assert.equal(JSON.parse(readFileSync(join(proj, '.dango', 'config.json'), 'utf8')).open, 'index.html');
});
test('a missing file is named with its field; check covers every level and the imports of view.js, and says what it did not run', async () => {
  const at = (name, o) => writeFileSync(join(dir, name), JSON.stringify({ win: 'none', player: { at: [0, 0.1, 0] }, things: [{ id: 'ground', box: [20, 1, 6], at: [0, -0.5, 0] }], ...o }));
  at('nologic.json', { logic: 'absent.js' }); let r = await run('check', 'nologic.json'); assert.equal(r.code, 1); assert.match(r.err, /^ERROR scene\.logic: file not found: .*absent\.js\. Write it, or take "logic" out of nologic\.json\.$/); assert.doesNotMatch(r.err, /engine/);
  at('noview.json', { view: 'absent.js' }); r = await run('check', 'noview.json'); assert.equal(r.code, 1); assert.match(r.err, /scene\.view: file not found/);
  writeFileSync(join(dir, 'v.js'), "import { util } from './gone.js';\nimport * as THREE from 'three/webgpu';\nexport function start(ctx) { util(ctx); }\n"); writeFileSync(join(dir, 'w.js'), "import { a } from './v2.js'; import pad from 'left-pad';\nexport function start() {}\n"); writeFileSync(join(dir, 'v2.js'), 'export const a = 1;\n');
  at('one.json', { view: 'w.js', next: 'two.json' }); at('two.json', { view: 'v.js' }); r = await run('check', 'one.json'); assert.equal(r.code, 1);
  assert.match(r.out, /^ERROR one\.json: w\.js imports "left-pad": a page has no such module/m); assert.match(r.out, /^ERROR two\.json: v\.js imports "\.\/gone\.js": there is no such file/m); assert.doesNotMatch(r.out, /imports "three\/webgpu"|imports "\.\/v2\.js"/);
  writeFileSync(join(dir, 'gone.js'), 'export const util = () => {};\n'); writeFileSync(join(dir, 'w.js'), "import { a } from './v2.js';\nexport function start() {}\n"); r = await run('check', 'one.json'); assert.equal(r.code, 0, r.out + r.err);
  assert.equal(r.out, 'OK: no problems found in 2 levels (one.json, two.json)\nthe view.js files: there, with all their imports; it draws in a browser only, so it did not run here (dango shot runs it)'.replace('dango shot', r.out.match(/\((.+) shot runs it\)/)[1] + ' shot'));
  const own = await run('own', 'absent.json'); assert.equal(own.code, 1); assert.match(own.err, /^ERROR cannot read .*absent\.json\./); assert.doesNotMatch(own.err, /\n\s+at /, 'no stack');
  const none = await run('test', 'absent.json'); assert.equal(none.code, 1); assert.match(none.err, /^ERROR cannot read .*absent\.json/, 'a missing scene before missing tests');
});
