// Small edges found while crossing round 13: an id with dots in it can be patched, a test file of only comments says so, a record whose parts are of the wrong kind is called damaged.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const DANGO = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), floor = { id: 'floor', box: [20, 1, 20], at: [0, -0.5, 0] };
const game = () => { const d = mkdtempSync(join(tmpdir(), 'dango-edges-')); writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', player: { at: [0, 0, 0] }, things: [floor, { id: 'pillar', box: [1, 3, 1], at: [3, 1.5, 0] }, { id: 'pillar.1', box: [1, 3, 1], at: [-3, 1.5, 0] }] }, null, 1)); return d; };
const run = (d, ...a) => { const r = spawnSync(process.execPath, [DANGO, ...a], { cwd: d, encoding: 'utf8', timeout: 60000 }); return { code: r.status, out: r.stdout + r.stderr }; };

test('patch: an id with a dot in it, next to one without', () => {
  const d = game(); try { const r = run(d, 'patch', 'scene.json', 'pillar.1.at.1', '3'); assert.equal(r.code, 0, r.out); const s = JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')); assert.deepEqual(s.things[2].at, [-3, 3, 0], 'pillar.1 moved'); assert.deepEqual(s.things[1].at, [3, 1.5, 0], 'pillar did not');
    assert.equal(run(d, 'patch', 'scene.json', 'pillar.at.1', '2').code, 0); assert.deepEqual(JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')).things[1].at, [3, 2, 0]); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('patch: a model of the scene by its id, and undo', () => {
  const d = game(); try { const s = JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')); s.models = [{ id: 'house', file: 'house.glb', at: [0, 0, -8] }]; writeFileSync(join(d, 'scene.json'), JSON.stringify(s, null, 1));
    const r = run(d, 'patch', 'scene.json', 'house.at.0', '3', '--was', '0'); assert.equal(r.code, 0, r.out); assert.deepEqual(JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')).models[0].at, [3, 0, -8]);
    assert.equal(run(d, 'patch', 'scene.json', '--undo').code, 0); assert.deepEqual(JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')).models[0].at, [0, 0, -8]); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('patch: a model whose id begins like a thing (thing post, model post.1): the longest id wins, both ways', async () => {
  const { where } = await import('../tools/patch.js'), raw = { things: [{ id: 'post', box: [1, 1, 1], at: [0, 0, 0] }], models: [{ id: 'post.1', file: 'post.glb', at: [0, 0, 4] }] };
  assert.deepEqual(where(raw, 'post.1.at.1'), ['models', 0, 'at', 1], 'the model post.1, not the thing post'); assert.deepEqual(where(raw, 'post.at.1'), ['things', 0, 'at', 1], 'the thing post');
  const both = { things: [{ id: 'post.1', box: [1, 1, 1] }], models: [{ id: 'post', file: 'post.glb' }] }; assert.deepEqual(where(both, 'post.1.at.0'), ['things', 0, 'at', 0], 'and the other way round'); assert.deepEqual(where(both, 'post.at.0'), ['models', 0, 'at', 0]);
});
test('a test file with several lines written wrong names all of them at once', () => {
  const d = game(); try { writeFileSync(join(d, 'scene.test.txt'), 'ok: wait 2 => frame >= 2\nno arrow here\nempty: wait 2 =>\n'); const r = run(d, 'test', 'scene.json'); assert.equal(r.code, 1); assert.match(r.out, /test line 2: write "name: steps => what has to be true"/); assert.match(r.out, /test line 3: nothing after "=>"/); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a file of the game that does not parse is named with its line: the rules at once, a view and what it imports in check, and pack keeps the old game', () => {
  const d = game(); try { const s = JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8'));
    writeFileSync(join(d, 'rules.js'), 'export function tick(sim) {\n  sim.state.x = ;\n}\n'); writeFileSync(join(d, 'scene.json'), JSON.stringify({ ...s, logic: 'rules.js' })); const r = run(d, 'check', 'scene.json'); assert.equal(r.code, 1); assert.match(r.out, /ERROR rules\.js line 2: Unexpected token ';'\n  sim\.state\.x = ;/); assert.doesNotMatch(r.out, /--stack/);
    writeFileSync(join(d, 'look.js'), 'import { k } from "./lib.js";\nexport function start({ post }) { post((c) => c.mul(k)); }\n'); writeFileSync(join(d, 'lib.js'), 'export const k = (1.1;\n'); writeFileSync(join(d, 'scene.json'), JSON.stringify({ ...s, view: 'look.js' })); writeFileSync(join(d, 'game.html'), 'the game before');
    const c = run(d, 'check', 'scene.json'); assert.equal(c.code, 1, 'it never runs here, yet it must parse'); assert.match(c.out, /ERROR lib\.js line 1: Unexpected token ';'/);
    const p = run(d, 'pack', 'scene.json', 'game.html', '--json'); assert.equal(p.code, 1); const j = JSON.parse(p.out.trim().split('\n').at(-1)); assert.equal(j.code, 'SYNTAX_ERROR'); assert.match(j.broken[0], /^lib\.js line 1/); assert.equal(readFileSync(join(d, 'game.html'), 'utf8'), 'the game before');
    writeFileSync(join(d, 'lib.js'), 'export const k = 1.1;\n'); assert.equal(run(d, 'check', 'scene.json').code, 0); assert.equal(run(d, 'pack', 'scene.json', 'game.html').code, 0); assert.notEqual(readFileSync(join(d, 'game.html'), 'utf8'), 'the game before');
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a test file of only comments says that it holds no test', () => {
  const d = game(); try { writeFileSync(join(d, 'scene.test.txt'), '# a note\n\n# another\n'); const r = run(d, 'test', 'scene.json'); assert.equal(r.code, 1); assert.match(r.out, /scene\.test\.txt holds no test, only comments or empty lines\. A test is one line: name: steps => expectation/); assert.doesNotMatch(r.out, /undefined/); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('the hint after a record runs as printed, also without a global command', () => {
  const d = game(); try { const help = run(d).out, prefix = /One thing: (.+?) how </.exec(help)?.[1]; assert.ok(prefix, help.slice(0, 300)); const r = run(d, 'play', 'scene.json', 'right 5', '--record', 'run.json'), hint = /\((.+? replay run\.json) plays them again/.exec(r.out)?.[1];
    assert.equal(hint, `${prefix} replay run.json`, 'the same way in as the help shows'); const again = spawnSync(hint, { cwd: d, shell: true, encoding: 'utf8' }); assert.equal(again.status, 0, again.stdout + again.stderr); assert.match(again.stdout, /the same: all 5 steps/); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a failing test comes with the command that plays it alone, in the text and in --json; that command runs it and only it', () => {
  const d = game(); try { writeFileSync(join(d, 'scene.test.txt'), 'stands: wait 5 => frame >= 5\nfar walk: right 30 => x > 50\nfar walk home: wait 5 => frame >= 5\n'); const r = run(d, 'test', 'scene.json'), j = JSON.parse(run(d, 'test', 'scene.json', '--json').out.trim().split('\n').at(-1));
    assert.equal(r.code, 1); const hint = /again, only this: (.+)$/m.exec(r.out)?.[1]; assert.ok(hint?.endsWith('test scene.json "far walk"'), r.out); assert.equal(j.failed.length, 1); assert.equal(j.failed[0].rerun, hint, 'the same command in --json');
    const again = spawnSync(hint, { cwd: d, shell: true, encoding: 'utf8' }); assert.equal(again.status, 1); assert.match(again.stdout, /FAIL far walk/); assert.match(again.stdout, /0 of 1 ok/, 'only the failing one'); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('the debug mode does not save a change that breaks the scene; knobs take ids with dots', async () => {
  const { debugServer, knobs } = await import('../debug/server.js'), d = game(), f = join(d, 'scene.json'), before = readFileSync(f, 'utf8'); try { const { api } = debugServer(f);
    assert.throws(() => api.save({ changes: [{ path: ['things', 1, 'box'], now: [-1, 3, 1], name: 'pillar.box' }] }), /这样改后场景有错，没有保存/); assert.equal(readFileSync(f, 'utf8'), before, 'the scene as it was');
    api.save({ changes: [{ path: ['things', 1, 'box'], now: [1, 4, 1], name: 'pillar.box' }] }); assert.deepEqual(JSON.parse(readFileSync(f, 'utf8')).things[1].box, [1, 4, 1]); api.undo(); assert.equal(readFileSync(f, 'utf8'), before);
    assert.match(knobs(f, ['pillar.1.at', 'pillar.box']), /handed over: pillar\.1\.at, pillar\.box/); assert.throws(() => knobs(f, ['nobody.at']), /use <id>\.<field>/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});
test('knobs without names says so and how, instead of an empty list', () => {
  const d = game(); try { const r = run(d, 'knobs', 'scene.json'); assert.equal(r.code, 0, r.out); assert.match(r.out, /no sliders handed over \(those of before are taken back\)\. Name them: .*knobs scene\.json crate\.box/); assert.doesNotMatch(r.out, /handed over: \./); } finally { rmSync(d, { recursive: true, force: true }); }
});
test('a record with parts of the wrong kind is damaged, not a crash', () => {
  const d = game(); try { for (const [rec, why] of [[{ dango: 2, inputs: 'oops' }, /"inputs" is not a list/], [{ dango: 2 }, /"scene" is missing/], [[1, 2], /no "dango" format number/]]) { writeFileSync(join(d, 'bad.json'), JSON.stringify(rec)); const r = run(d, 'replay', 'bad.json'); assert.equal(r.code, 2, r.out); assert.match(r.out, why); assert.doesNotMatch(r.out, /Cannot convert|TypeError/); } } finally { rmSync(d, { recursive: true, force: true }); }
});
test('MCP game with its args missing or misnamed: a short error that says how, not the whole help as a success', async () => {
  const { spawn } = await import('node:child_process'), { createInterface } = await import('node:readline'), d = game(), p = spawn(process.execPath, [join(dirname(dirname(fileURLToPath(import.meta.url))), 'attach/mcp.js')], { cwd: d }), wait = new Map(); let id = 0;
  createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); wait.get(m.id)?.(m.result); }); const ask = (method, params) => new Promise((r) => { wait.set(++id, r); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
  try { await ask('initialize', {});
    for (const a of [{}, { command: 'check scene.json' }, { args: '' }, { args: 42 }]) { const r = await ask('tools/call', { name: 'game', arguments: a }); assert.equal(r.isError, true, JSON.stringify(a)); assert.match(r.content[0].text, /^game needs "args"/, JSON.stringify(a)); assert.ok(r.content[0].text.length < 400, `${JSON.stringify(a)}: ${r.content[0].text.length} letters`); }
    const h = await ask('tools/call', { name: 'game', arguments: { args: 'help' } }); assert.equal(h.isError, false, 'help asked for by name still works'); assert.ok(h.content[0].text.length > 1000);
  } finally { const gone = new Promise((r) => p.once('exit', r)); p.stdin.end(); p.kill(); await gone; rmSync(d, { recursive: true, force: true, maxRetries: 5 }); }
});
