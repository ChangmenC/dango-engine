// Kept tests, the player who tries everything, and the manual by question.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), dir = mkdtempSync(join(tmpdir(), 'dango-roam-')); after(() => rmSync(dir, { recursive: true, force: true }));
const run = (...a) => { const r = spawnSync(process.execPath, [join(HOME, 'dango.js'), ...a], { encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; }, scene = (name, things, logic, more = {}) => { const f = join(dir, `${name}.json`); if (logic) writeFileSync(join(dir, `${name}.js`), logic); writeFileSync(f, JSON.stringify({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0] }, ...things], ...(logic ? { logic: `${name}.js` } : {}), ...more })); return f; };

test('a kept test passes, fails with the reason after a change, and is found by name', () => {
  const f = scene('kept', [{ id: 'c', kind: 'coin', at: [4, 1, 0] }]), none = run('test', f); assert.equal(none.code, 1); assert.match(none.out, /no tests yet.*--keep/s);
  const one = run('test', f, 'coin: right until coins == 1 max 200 => x > 3 && count("coin") == 1 | wait 5 => deaths == 0', '--keep'); assert.equal(one.code, 0, one.out); assert.match(readFileSync(join(dir, 'kept.test.txt'), 'utf8'), /^coin: right until/m);
  assert.equal(run('test', f, 'wrong: right 10 => coins == 7', '--keep').code, 1); assert.doesNotMatch(readFileSync(join(dir, 'kept.test.txt'), 'utf8'), /wrong/); assert.match(run('test', f).out, /^1 of 1 ok/m);
  scene('kept', [{ id: 'c', kind: 'coin', at: [4, 1, 0] }, { id: 'wall', box: [0.5, 3, 30], at: [2, 1.5, 0] }]); const bad = run('test', f, 'coin'); assert.equal(bad.code, 1); assert.match(bad.out, /FAIL coin: never came true: coins == 1 \(coins = 0\)/); assert.match(run('test', f, 'nobody').out, /There are: coin/);
  assert.match(run('test', f, 'x: wait 1 => dist("ghost") < 2').out, /no thing called "ghost"/); assert.match(run('test', f, 'x: wait 1 => coins ==').out, /Write JavaScript with/); assert.match(run('play', f, 'right until x > 9 max 60').out, /NEVER came true: x > 9/);
});
test('roam finds the pit without a way out, the broken rule with its line, what grows, and the unreachable coin', () => {
  const pit = [[-6, 0], [6, 0], [0, -6], [0, 6]].map(([x, z], i) => ({ id: `w${i}`, box: x ? [0.5, 6, 12.5] : [12.5, 6, 0.5], at: [x, 3, z] }));
  const r = run('roam', scene('coin', [...pit, { id: 'out', kind: 'coin', at: [12, 1, 0] }, { id: 'in', kind: 'coin', at: [3, 1, 3] }]), '--runs', '3'); assert.match(r.out, /not reached while roaming \(no proof that it cannot be: play a way there\): 1 of 2 coins: out/); assert.equal(r.code, 0, r.out);
  const hole = run('roam', scene('hole', [], null, { things: [{ id: 'floor', box: [1.1, 1, 1.1], at: [0, -0.5, 0] }, ...[[-0.85, 0], [0.85, 0], [0, -0.85], [0, 0.85]].map(([x, z], i) => ({ id: `w${i}`, box: x ? [0.6, 8, 2.3] : [2.3, 8, 0.6], at: [x, 4, z] }))] }), '--runs', '2'); assert.match(hole.out, /STUCK near \[0, 0, 0\]/); assert.equal(hole.code, 1);
  const rule = run('roam', scene('rule', [], 'let a;\nexport function tick(sim) {\n  if (sim.player.feet[0] > 4) a.b = 1;\n}\n'), '--runs', '3'); assert.match(rule.out, /ERROR .*rule\.js line 3.*frame/); assert.equal(rule.code, 1);
  const more = run('roam', scene('more', [], 'export function tick(sim) { if (sim.state.frame % 20 === 0) sim.spawn({ sphere: 0.1, at: [9, 1, 9], mass: 1 }); }\n'), '--runs', '1'); assert.match(more.out, /MORE AND MORE THINGS/);
});
test('how prints the few lines that matter', () => {
  const bar = run('how', 'health', 'bar').out; assert.match(bar, /sim\.bar\(id/); assert.ok(bar.length < 3500, `${bar.length} letters`); assert.match(run('how', 'random').out, /sim\.rnd|a\.rnd/); assert.match(run('how', 'zeppelin').out, /plain Three\.js/); assert.match(run('how', 'minimap').out, /map/); assert.match(run('how').out, /two words/);
});
