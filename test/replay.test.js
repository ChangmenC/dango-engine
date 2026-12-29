// What a run reports can be trusted: a condition that never came true fails in play, test and shot alike; won and lost are not the same game; a new game starts from the scene as written; tests do not lean on each other; what is touched in one step is settled in one order.
import test, { after } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim, parseInputs } from '../engine/sim.js'; import { readTests, runTests } from '../tools/test.js';
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'dango replay ')), run = (...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd: dir }, (e, out, err) => r({ code: e?.code ?? 0, out: `${out}${err}`.trim() })));
const ground = { id: 'ground', box: [40, 1, 10], at: [0, -0.5, 0] }, put = (name, v) => writeFileSync(join(dir, name), typeof v === 'string' ? v : JSON.stringify(v)), scene = (o) => ({ win: 'none', player: { at: [0, 0.1, 0] }, things: [ground], ...o });
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const made = (o, logic = null, save = {}) => { const { scene: s, errors } = normalize(scene(o)); assert.deepEqual(errors, []); return createSim(RAPIER, s, {}, logic, save); }, play = (sim, text) => { for (const i of parseInputs(text, sim.scene.keys)) sim.step(i); return sim; };
const drive = async (sim, steps) => { for (const i of parseInputs(steps, sim.scene.keys)) { if (i.restart) { const old = sim; sim = sim.again(); old.world.free(); } else sim.step(i); } return { sim }; };
after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }));

test('a condition that never came true fails in play, test and shot alike, with the value it had; one that came true passes', async () => {
  put('scene.json', scene({})); const steps = 'right until x > 100 max 2';
  const p = await run('play', 'scene.json', steps), t = await run('test', 'scene.json', `far: ${steps} => true`), s = await run('shot', 'scene.json', 'probe.png', steps);
  for (const [k, r] of Object.entries({ play: p, test: t, shot: s })) { assert.equal(r.code, 1, `${k}: ${r.out}`); assert.match(r.out, /never came true: x > 100 \(x = -?[\d.]+/i, k); }
  assert.ok(existsSync(join(dir, 'probe.png')), 'the picture of where it stood is still made'); assert.match(s.out, /in moment 1 "right until x > 100 max 2", frame 2/);
  const ok = await run('shot', 'scene.json', 'ok.png', 'right until x > 1 max 120'); assert.equal(ok.code, 0, ok.out);
});
test('an empty expectation is refused before anything runs; || and | in quotes stay; own keys with digits or _ work in play, test and shot', async () => {
  for (const line of ['empty: wait 1 =>', 'empty: wait 1 => x > 0 | wait 1 =>']) { const r = await run('test', 'scene.json', line); assert.equal(r.code, 1, line); assert.match(r.out, /nothing after "=>"/); }
  assert.throws(() => readTests('a: wait 1 =>'), /test line 1: nothing after "=>"/);
  for (const line of ['or: wait 1 => frame === 1 || frame === 2', "quoted: wait 1 => hud !== 'a|b' && 'x|y'.length === 3", 'two: right 10 => x > 0.1 | right 10 => x > 0.5 || deaths > 9']) { const r = await run('test', 'scene.json', line); assert.equal(r.code, 0, `${line}: ${r.out}`); }
  put('keys.json', scene({ keys: { dash2: 'KeyQ', dash_alt: 'KeyE' }, logic: 'keys.js' })); put('keys.js', "export function tick(sim, input) { if (input.dash2) sim.emit('two'); if (input.dash_alt) sim.emit('alt'); }\n");
  assert.equal((await run('check', 'keys.json')).code, 0); const p = await run('play', 'keys.json', 'dash2 1; dash_alt 1; dash2+dash_alt+right 1'); assert.equal(p.code, 0, p.out); assert.match(p.out, /^1 two$/m); assert.match(p.out, /^2 alt$/m); assert.match(p.out, /^3 two$/m);
  assert.equal((await run('test', 'keys.json', "keys: dash2 1; dash_alt 2 => count('two') === 1 && count('alt') === 2")).code, 0); const s = await run('shot', 'keys.json', 'keys.png', 'dash2 1 | dash_alt 1'); assert.equal(s.code, 0, s.out);
});
test('won and lost on the same frame are different games: the hash and the values say so', () => {
  const a = made({}, { tick(s) { s.win(); } }), b = made({}, { tick(s) { s.lose(); } }); try { a.step({}); b.step({}); assert.notEqual(a.hash(), b.hash()); assert.deepEqual(a.values().find(([k]) => k === 'status'), ['status', 'won']); assert.deepEqual(b.values().find(([k]) => k === 'status'), ['status', 'lost']); } finally { a.world.free(); b.world.free(); }
});
test('a new game starts from the scene as written: after a restart and in the next test; the save stays within a run, each test has its own', async () => {
  const rules = { start(s) { s.save.n = (s.save.n ?? 0) + 1; }, tick(s, i) { if (s.state.frame === 1) s.emit('speed', String(s.scene.player.speed)); if (i.sprint) s.scene.player.speed = 12; } };
  const sim = made({ keys: { sprint: 'ShiftLeft' } }, rules); const r = await drive(sim, 'sprint 1; restart; wait 1'), speeds = r.sim.events.filter((e) => e.type === 'speed'); assert.deepEqual(speeds.map((e) => e.id), ['6'], 'after the restart the first step runs at the written speed'); assert.equal(r.sim.scene.player.speed, 6); assert.equal(r.sim.save.n, 2, 'a restart keeps the save'); r.sim.world.free();
  const first = made({ keys: { sprint: 'ShiftLeft' } }, rules), tests = readTests('a sprint: sprint 1 => true\nb walk: right 60 => x < 6.5 && sim.save.n === 1'); const together = await runTests(first, tests, drive), alone = await runTests(first, [tests[1]], drive); assert.ok(together.ok, together.text); assert.ok(alone.ok, alone.text); first.world.free();
  put('sprint.json', scene({ keys: { sprint: 'ShiftLeft' }, logic: 'sprint.js' })); put('sprint.js', 'export function tick(s, i) { if (i.sprint) s.scene.player.speed = 12; }\n'); put('sprint.test.txt', 'a sprint: sprint 1 => true\nb walk: right 60 => x < 6.5\n'); const all = await run('test', 'sprint.json'); assert.equal(all.code, 0, all.out);
});
test('every world a test makes is freed: passed, failed, thrown, restarted', async () => {
  const first = made({}), alive = new Set(), watch = (s) => { const again = s.again.bind(s); s.again = (...a) => { const g = again(...a), w = g.world, free = w.free.bind(w); alive.add(w); w.free = () => { alive.delete(w); free(); }; watch(g); return g; }; return s; }; watch(first);
  const r = await runTests(first, readTests('pass: wait 1 => frame === 1\nfail: wait 1 => frame === 9\nthrows: wait 1 => nope.x\nrestarts: wait 2; restart; wait 1 => frame === 1'), drive); assert.match(r.text, /2 of 4 ok/); assert.equal(alive.size, 0, `${alive.size} worlds left`); first.world.free();
});
test('a coin and the goal on the same step: won in either order; a locked goal opens when the last coin comes while one stands in it; one short is not won', () => {
  const coin = { id: 'coin', kind: 'coin', at: [0, 1, 0] }, goal = { id: 'end', kind: 'goal', at: [0, 1, 0] };
  for (const things of [[ground, coin, goal], [ground, goal, coin]]) { const s = play(made({ win: 'goal+all-coins', things }), 'wait 30'); try { assert.equal(s.state.status, 'won', JSON.stringify(s.events)); } finally { s.world.free(); } }
  const late = play(made({ win: 'goal+all-coins', things: [ground, { ...goal, at: [0.5, 1, 0] }, { ...coin, at: [1.6, 1, 0] }] }), 'wait 10'); try { assert.equal(late.state.status, 'playing'); assert.equal(late.events.filter((e) => e.type === 'goal-locked').length, 1); play(late, 'right 30'); assert.equal(late.state.status, 'won', JSON.stringify(late.events.slice(-4))); assert.equal(late.events.filter((e) => e.type === 'goal-locked').length, 1, 'said once'); } finally { late.world.free(); }
  const short = play(made({ win: 'goal+all-coins', things: [ground, coin, { ...coin, id: 'far', at: [15, 1, 0] }, goal] }), 'wait 60'); try { assert.equal(short.state.status, 'playing'); } finally { short.world.free(); }
});
test('two that hurt at once are one death; back at the start without the old speed; the others keep going', () => {
  const foe = (id, x) => ({ id, kind: 'walker', at: [x, 0.1, 0], harm: true }), s = made({ player: { at: [-5, 0.1, 0] }, things: [ground, foe('a', -0.5), foe('b', 0.5), { id: 'walk', kind: 'walker', at: [10, 0.1, 3], path: [[16, 0, 3], [10, 0, 3]], speed: 3 }] });
  try { play(s, 'wait 30'); const was = s.position('walk'); s.player.teleport([0, 0.1, 0]); s.step({ x: 1 }); const now = s.position('walk');
    assert.equal(s.state.deaths, 1, JSON.stringify(s.events.slice(-3))); assert.deepEqual(s.events.filter((e) => e.type === 'died').length, 1); assert.ok(Math.abs(s.player.feet[0] + 5) < 0.2, `at the start: ${s.player.feet}`); assert.ok(Math.hypot(s.player.velocity[0], s.player.velocity[2]) < 0.01, 'no old speed'); assert.ok(Math.hypot(now[0] - was[0], now[2] - was[2]) > 0.01, 'the walker went on in that step'); } finally { s.world.free(); }
});
