// The whole loop a new AI goes through on a made-up level, with public commands only: make it, keep a test that wins, break it, read the evidence, patch the one value, take the patch back once, patch again, every test passes, a record plays back the same. Command line and MCP give the same answers.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawn, spawnSync } from 'node:child_process'; import { createInterface } from 'node:readline'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), DANGO = join(HOME, 'dango.js');
const run = (d, ...a) => { const r = spawnSync(process.execPath, [DANGO, ...a], { cwd: d, encoding: 'utf8', timeout: 60000 }); return { code: r.status, out: r.stdout + r.stderr, json: a.includes('--json') ? JSON.parse(r.stdout.trim().split('\n').at(-1)) : null }; };

test('make, keep, break, find, patch, take back, patch, pass, record: the loop of a new AI, the same over MCP', { timeout: 180000 }, async () => {
  const d = mkdtempSync(join(tmpdir(), 'dango-flow-')), level = { win: 'goal+all-coins', sky: 'night', logic: 'rules.js', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [40, 1, 12], at: [12, -0.5, 0] }, { id: 'c1', kind: 'coin', at: [4, 0.7, 0] }, { id: 'c2', kind: 'coin', at: [9, 0.7, 0] }, { id: 'end', kind: 'goal', at: [16, 1, 0] }] };
  writeFileSync(join(d, 'scene.json'), JSON.stringify(level, null, 1)); writeFileSync(join(d, 'rules.js'), 'export function tick(sim) { sim.state.hud = `${sim.state.got}/${sim.state.totalCoins}`; }\n');
  try {
    assert.equal(run(d, 'check', 'scene.json').code, 0); const kept = run(d, 'test', 'scene.json', 'run: right 200 => won', '--keep'); assert.equal(kept.code, 0, kept.out); assert.match(kept.out, /kept in scene\.test\.txt/);
    // break it: the second coin out of reach
    const broken = JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')); broken.things[2].at = [9, 6, 0]; writeFileSync(join(d, 'scene.json'), JSON.stringify(broken, null, 1));
    const fail = run(d, 'test', 'scene.json', '--json'); assert.equal(fail.code, 1); const f = fail.json.failed[0]; assert.equal(f.name, 'run'); assert.deepEqual(f.notTaken.map((c) => [c.id, c.at]), [['c2', [9, 6, 0]]]); assert.match(f.notTaken[0].outOfReach, /jump reaches about y/); assert.match(f.rerun, /test scene\.json "run"$/);
    const text = run(d, 'test', 'scene.json'); assert.match(text.out, /not taken: c2 at \[9, 6, 0\] \(out of reach/); const sum = run(d, 'summary', 'scene.json'); assert.match(sum.out, /rules: rules\.js/); assert.match(sum.out, /tests: 1 kept in scene\.test\.txt: run/);
    // the one value, back once, again
    assert.equal(run(d, 'patch', 'scene.json', 'c2.at.1', '0.7', '--was', '6').code, 0); assert.equal(run(d, 'test', 'scene.json').code, 0, 'fixed');
    assert.equal(run(d, 'patch', 'scene.json', '--undo').code, 0); assert.equal(run(d, 'test', 'scene.json').code, 1, 'taken back: broken again');
    assert.equal(run(d, 'patch', 'scene.json', 'c2.at.1', '0.7', '--was', '6').code, 0); const pass = run(d, 'test', 'scene.json', '--json'); assert.equal(pass.code, 0); assert.equal(pass.json.passed, 1);
    assert.deepEqual(JSON.parse(readFileSync(join(d, 'scene.json'), 'utf8')), level, 'the scene is the good one again, nothing else changed');
    const rec = run(d, 'play', 'scene.json', 'right 200', '--record', 'run.json'); assert.equal(rec.code, 0); const rp = run(d, 'replay', 'run.json', '--json'); assert.equal(rp.code, 0); assert.equal(rp.json.same, true);
    // the same over MCP
    const p = spawn(process.execPath, [join(HOME, 'attach/mcp.js')], { cwd: d }), wait = new Map(); let id = 0; createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); wait.get(m.id)?.(m.result); });
    const ask = (method, params) => new Promise((r) => { wait.set(++id, r); p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); }), game = (args) => ask('tools/call', { name: 'game', arguments: { args } });
    try { await ask('initialize', {}); const t = await game('test scene.json'); assert.ok(!t.isError, t.content[0].text); assert.match(t.content[0].text, /1 of 1 ok/);
      const wrong = await game('patch scene.json c2.at.1 3 --was 9'); assert.equal(wrong.isError, true); assert.equal(wrong.content[0].text.trim(), run(d, 'patch', 'scene.json', 'c2.at.1', '3', '--was', '9').out.trim(), 'the same words on both ways in');
    } finally { const gone = new Promise((r) => (p.exitCode !== null ? r() : p.once('exit', r))); p.stdin.end(); await gone; }
  } finally { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); }
});
