// A record is checked before it is played: a damaged one is neither "the same" nor "different", and says what is wrong. A game whose start() writes the save replays as it was recorded.
// A failure after a restart reports the rules' own words, and a game that cannot begin frees what it made. Made-up games in temporary folders only.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js';
const DANGO = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const game = (rules) => { const d = mkdtempSync(join(tmpdir(), 'dango-record-')); writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', logic: 'rules.js', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }, { id: 'c', kind: 'coin', at: [1.5, 0.7, 0] }] })); writeFileSync(join(d, 'rules.js'), rules ?? 'export function tick() {}\n'); return d; };
const run = (d, ...a) => { const r = spawnSync(process.execPath, [DANGO, ...a], { cwd: d, encoding: 'utf8', timeout: 60000 }); return { code: r.status, out: r.stdout + r.stderr, json: (() => { try { return JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { return null; } })() }; };
const edit = (d, f) => { const r = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')); f(r); writeFileSync(join(d, 'bad.json'), JSON.stringify(r)); return run(d, 'replay', 'bad.json', '--json'); };

test('a damaged record is not played: missing inputs, cut or extra steps, events outside the steps or in the wrong game, not JSON; three different answers', () => {
  const d = game(); try {
    assert.equal(run(d, 'play', 'scene.json', 'right 8', '--record', 'run.json').code, 0); const good = run(d, 'replay', 'run.json', '--json'); assert.equal(good.code, 0, good.out); assert.equal(good.json.same, true); assert.match(good.json.text ?? run(d, 'replay', 'run.json').out, /the same: all 8 steps/);
    assert.match(run(d, 'replay', 'run.json').out, /compared each step: frame, status, coins/, 'it says what was compared');
    for (const [what, f, why] of [
      ['all inputs gone (A03)', (r) => { r.inputs = []; }, /0 inputs but 8 hashes/],
      ['the last three inputs cut', (r) => { r.inputs.length = 5; }, /5 inputs but 8 hashes/],
      ['one step too many', (r) => { r.inputs.push({ x: 1 }); }, /9 inputs but 8 hashes/],
      ['an event after the last step', (r) => { r.events.push({ step: 99, life: 0, frame: 99, type: 'coin', id: 'c' }); }, /event \d+ is at step 99, outside the 8 steps/],
      ['an event of another game', (r) => { r.events.push({ step: 8, life: 1, frame: 8, type: 'coin', id: 'c' }); }, /says game 2, but step 8 is in game 1/],
      ['games and restarts that disagree', (r) => { r.lives = 2; }, /2 games but 0 restarts/],
      ['a hash that is no hash', (r) => { r.hashes[3] = 'zz'; }, /hash 4 is not a hash/],
      ['no inputs at all', (r) => { delete r.inputs; }, /"inputs" is missing/],
    ]) { const r = edit(d, f); assert.equal(r.code, 2, `${what}: ${r.out}`); assert.equal(r.json?.code, 'RECORD_DAMAGED', what); assert.equal(r.json.same, false); assert.match(r.json.text ?? r.out, why, what); assert.doesNotMatch(r.json.text ?? r.out, /the same:|first different/, `${what}: not played`); }
    writeFileSync(join(d, 'bad.json'), '{ "dango": 2, "inputs": ['); const nj = run(d, 'replay', 'bad.json', '--json'); assert.equal(nj.code, 2); assert.match(nj.out, /is not JSON/);
    const fork = edit(d, (r) => { r.hashes[7] = 'deadbeef'; }); assert.equal(fork.code, 1, 'a game that comes out differently is exit 1'); assert.equal(fork.json.code, 'NOT_THE_SAME'); assert.match(fork.out, /first different: step 8 of 8/);
    const old = edit(d, (r) => { r.dango = 1; }); assert.equal(old.code, 1); assert.match(old.out, /older dango \(record format 1, now 2\): record it again/);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('legal edges: a record of no steps, and one over a restart, play back the same', () => {
  const d = game(); try {
    assert.equal(run(d, 'play', 'scene.json', 'wait 0', '--record', 'run.json').code, 0); const zero = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')); assert.equal(zero.inputs.length, 0); const z = run(d, 'replay', 'run.json', '--json'); assert.equal(z.code, 0, z.out); assert.match(run(d, 'replay', 'run.json').out, /the same: all 0 steps, frame for frame \(hash [0-9a-f]{8}\)/);
    assert.equal(run(d, 'play', 'scene.json', 'right 20; restart; right 5', '--record', 'run.json').code, 0); const r = run(d, 'replay', 'run.json', '--json'); assert.equal(r.code, 0, r.out); assert.equal(JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')).lives, 2);
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('start() that writes the save: recorded and replayed in another process the same, over restarts too (A04)', () => {
  const d = game("export function start(sim) { sim.save.round = (sim.save.round ?? 0) + 1; }\nexport function hash(sim, put) { put(sim.save.round); }\nexport function tick() {}\n"); try {
    for (const steps of ['right 8', 'right 4; restart; right 4']) { assert.equal(run(d, 'play', 'scene.json', steps, '--record', 'run.json').code, 0); const r = run(d, 'replay', 'run.json'); assert.equal(r.code, 0, `${steps}: ${r.out}`); assert.match(r.out, /the same/); }
    const rec = JSON.parse(readFileSync(join(d, 'run.json'), 'utf8')); assert.deepEqual(rec.save, {}, 'the save it began from: before start()');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a failure after a restart keeps the rules\' own words, in play and in test (A06)', () => {
  const d = game("export function start(sim) { sim.save.round = (sim.save.round ?? 0) + 1; }\nexport function tick(sim) { if (sim.save.round > 1) throw new Error('failure after restart'); }\n"); try {
    const p = run(d, 'play', 'scene.json', 'wait 1; restart; wait 1'); assert.equal(p.code, 1); assert.match(p.out, /failure after restart/); assert.doesNotMatch(p.out, /null pointer/);
    writeFileSync(join(d, 'scene.test.txt'), 'again: wait 1; restart; wait 1 => frame > 0\n'); const t = run(d, 'test', 'scene.json', '--json'); assert.equal(t.code, 1, t.out); assert.match(t.out, /failure after restart/); assert.doesNotMatch(t.out, /null pointer/); assert.equal(t.json?.failed?.[0]?.message, 'failure after restart');
  } finally { rmSync(d, { recursive: true, force: true }); }
});

test('a game whose start() throws frees its world; the first error is the one thrown (A06)', () => {
  let made = 0, freed = 0; class World extends RAPIER.World { constructor(...a) { super(...a); made++; } free() { freed++; super.free(); } }
  const R = { ...RAPIER, World }, { scene } = normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'floor', box: [10, 1, 10], at: [0, -0.5, 0] }] });
  assert.throws(() => createSim(R, scene, {}, { start() { throw new Error('rule failed'); } }), /^Error: rule failed$/); assert.deepEqual([made, freed], [1, 1], 'made one world, freed it once');
  const ok = createSim(R, scene, {}, { start(sim) { sim.save.n = 1; } }, {}); assert.deepEqual(ok.begun, {}, 'the save before start()'); assert.deepEqual(ok.save, { n: 1 }); ok.world.free(); assert.deepEqual([made, freed], [2, 2]);
});
