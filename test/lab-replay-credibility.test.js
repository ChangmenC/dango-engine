// Round 10 G03 (H17-H24): Black-box credibility suite for dango replay, test, and pack --verify.
// Uses only public CLI contracts against isolated temporary scenes; runs in both npm test and npm run test:light.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');

function runDango(cwd, args, timeout = 60000) {
  const r = spawnSync(process.execPath, [DANGO, ...args], {
    cwd,
    encoding: 'utf8',
    timeout,
    windowsHide: true,
    env: { ...process.env, NO_COLOR: '1' },
  });
  return { code: r.status, out: (r.stdout ?? '') + (r.stderr ?? '') };
}

function makeTemp(prefix) {
  return mkdtempSync(join(tmpdir(), prefix));
}

function baseScene(extra = {}) {
  return {
    name: 'g03-credibility',
    seed: 101,
    win: 'goal',
    player: { at: [0, 0.2, 0], speed: 6, jump: 8 },
    things: [
      { id: 'floor', box: [26, 1, 6], at: [8, -0.5, 0], color: '#708068' },
      { id: 'cp1', kind: 'checkpoint', box: [1.4, 1.4, 4], at: [5, 0.7, 0], color: '#3ba375' },
      { id: 'flag', kind: 'goal', box: [1.4, 2.2, 1.4], at: [10, 1.1, 0], color: '#e8b338' },
    ],
    ...extra,
  };
}

test('H17: same input and same seed across separate Node processes yield identical hash and replay pass', () => {
  const dir = makeTemp('dango-g03-h17-');
  try {
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ logic: 'logic.js' }), null, 2));
    writeFileSync(join(dir, 'logic.js'), `
export function tick(sim) {
  if (sim.state.frame === 10) sim.state.vars.roll = Math.floor(sim.rnd(0, 10000));
}
export function hash(sim, put) { put(sim.state.vars.roll ?? -1); }
`);
    const p1 = runDango(dir, ['play', 'scene.json', 'right 110', '--record', 'run1.json']);
    const p2 = runDango(dir, ['play', 'scene.json', 'right 110', '--record', 'run2.json']);
    assert.equal(p1.code, 0, p1.out);
    assert.equal(p2.code, 0, p2.out);
    const r1 = JSON.parse(readFileSync(join(dir, 'run1.json'), 'utf8'));
    const r2 = JSON.parse(readFileSync(join(dir, 'run2.json'), 'utf8'));
    assert.deepEqual(r1.hashes, r2.hashes, 'frame-by-frame hashes must match across processes');
    assert.deepEqual(r1.events, r2.events, 'events must match across processes');
    const rep = runDango(dir, ['replay', 'run1.json']);
    assert.equal(rep.code, 0, rep.out);
    assert.match(rep.out, /the same: all \d+ steps, frame for frame/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H18: changing seed while keeping rest fixed diverges when sim.rnd() affects state (and documents unused-seed behavior)', (t) => {
  const dir = makeTemp('dango-g03-h18-');
  try {
    // Part A: scene using sim.rnd() on frame 12 -> changing seed MUST fail replay at exact step 12
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ seed: 101, logic: 'logic.js' }), null, 2));
    writeFileSync(join(dir, 'logic.js'), `
export function tick(sim) {
  if (sim.state.frame === 12) sim.state.vars.pick = Math.floor(sim.rnd(1, 100000));
}
export function hash(sim, put) { put(sim.state.vars.pick ?? 0); }
`);
    assert.equal(runDango(dir, ['play', 'scene.json', 'right 30', '--record', 'run.json']).code, 0);
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ seed: 202, logic: 'logic.js' }), null, 2));
    const rep = runDango(dir, ['replay', 'run.json']);
    assert.equal(rep.code, 1, 'seed change affecting RNG state must fail replay');
    assert.match(rep.out, /first different: step 12 of 30 \(frame 12\)/);

    // Part B: scene with NO sim.rnd() call -> verify whether replay flags seed mismatch or treats hashes as equal
    writeFileSync(join(dir, 'plain.json'), JSON.stringify(baseScene({ seed: 101 }), null, 2));
    assert.equal(runDango(dir, ['play', 'plain.json', 'right 20', '--record', 'plain.json.run']).code, 0);
    writeFileSync(join(dir, 'plain.json'), JSON.stringify(baseScene({ seed: 999 }), null, 2));
    const repPlain = runDango(dir, ['replay', 'plain.json.run']);
    t.diagnostic(`H18 unused-seed replay exit=${repPlain.code}: ${repPlain.out.trim().replace(/\r?\n/g, ' | ')}`);
    assert.match(repPlain.out, /changed since the record: plain\.json/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H19: same-frame different event with identical physics/hashes is caught by replay', () => {
  const dir = makeTemp('dango-g03-h19-');
  try {
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ logic: 'logic.js' }), null, 2));
    writeFileSync(join(dir, 'logic.js'), `export function tick(sim) { if (sim.state.frame === 15) sim.say('alpha', 'npc'); }`);
    assert.equal(runDango(dir, ['play', 'scene.json', 'right 25', '--record', 'run.json']).code, 0);

    // Change only the event text/id on exact same frame 15 (physics & state hashes stay 100% identical)
    writeFileSync(join(dir, 'logic.js'), `export function tick(sim) { if (sim.state.frame === 15) sim.say('beta', 'npc'); }`);
    const rep = runDango(dir, ['replay', 'run.json']);
    assert.equal(rep.code, 1, 'same-frame different event must fail replay');
    assert.match(rep.out, /every step came out the same.*not the events/);
    assert.match(rep.out, /step 15 .*frame 15.*say npc/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H20 & H21: trailing added event and trailing removed event are both caught by replay', () => {
  const dir = makeTemp('dango-g03-h20-21-');
  try {
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ logic: 'logic.js' }), null, 2));
    writeFileSync(join(dir, 'logic.js'), `export function tick(sim) { if (sim.state.frame === 10) sim.say('first', 'ev1'); }`);
    assert.equal(runDango(dir, ['play', 'scene.json', 'right 20', '--record', 'run.json']).code, 0);

    // H20: trailing 1 extra event added at final step 20
    writeFileSync(join(dir, 'logic.js'), `export function tick(sim) { if (sim.state.frame === 10) sim.say('first', 'ev1'); if (sim.state.frame === 20) sim.say('extra', 'ev2'); }`);
    const added = runDango(dir, ['replay', 'run.json']);
    assert.equal(added.code, 1, 'trailing added event must fail replay');
    assert.match(added.out, /1 more now/);
    assert.match(added.out, /step 20 .*say ev2/);

    // H21: record with 2 events, then remove the trailing event at step 20
    assert.equal(runDango(dir, ['play', 'scene.json', 'right 20', '--record', 'run2.json']).code, 0);
    writeFileSync(join(dir, 'logic.js'), `export function tick(sim) { if (sim.state.frame === 10) sim.say('first', 'ev1'); }`);
    const removed = runDango(dir, ['replay', 'run2.json']);
    assert.equal(removed.code, 1, 'trailing removed event must fail replay');
    assert.match(removed.out, /1 fewer now/);
    assert.match(removed.out, /step 20 .*say ev2/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H22: divergences on both sides of a checkpoint report earliest first, then post-checkpoint once fixed', () => {
  const dir = makeTemp('dango-g03-h22-');
  try {
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene({ logic: 'logic.js' }), null, 2));
    // Player crosses cp1 (x=5) around frame ~48
    writeFileSync(join(dir, 'logic.js'), `
export function tick(sim) {
  const v = sim.state.vars;
  if (sim.state.frame === 20) v.beforeCp = 1;
  if (sim.state.frame === 80) v.afterCp = 1;
}
export function hash(sim, put) { put(sim.state.vars.beforeCp ?? 0); put(sim.state.vars.afterCp ?? 0); }
`);
    const rec = runDango(dir, ['play', 'scene.json', 'right 110', '--record', 'run.json']);
    assert.equal(rec.code, 0, rec.out);
    assert.match(rec.out, /checkpoint cp1/);

    // Inject BOTH pre-checkpoint (frame 20) and post-checkpoint (frame 80) divergences
    writeFileSync(join(dir, 'logic.js'), `
export function tick(sim) {
  const v = sim.state.vars;
  if (sim.state.frame === 20) v.beforeCp = 99;
  if (sim.state.frame === 80) v.afterCp = 99;
}
export function hash(sim, put) { put(sim.state.vars.beforeCp ?? 0); put(sim.state.vars.afterCp ?? 0); }
`);
    const both = runDango(dir, ['replay', 'run.json']);
    assert.equal(both.code, 1);
    assert.match(both.out, /first different: step 20 of \d+ \(frame 20\)/, 'must report pre-checkpoint divergence first');

    // Fix pre-checkpoint divergence, keep post-checkpoint divergence -> must now report step 80
    writeFileSync(join(dir, 'logic.js'), `
export function tick(sim) {
  const v = sim.state.vars;
  if (sim.state.frame === 20) v.beforeCp = 1;
  if (sim.state.frame === 80) v.afterCp = 99;
}
export function hash(sim, put) { put(sim.state.vars.beforeCp ?? 0); put(sim.state.vars.afterCp ?? 0); }
`);
    const second = runDango(dir, ['replay', 'run.json']);
    assert.equal(second.code, 1);
    assert.match(second.out, /first different: step 80 of \d+ \(frame 80\)/, 'must report post-checkpoint divergence after fixing first');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H23: first kept test failing while a later test wins must fail dango test AND block pack --verify', () => {
  const dir = makeTemp('dango-g03-h23-');
  try {
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(baseScene(), null, 2));
    writeFileSync(join(dir, 'scene.test.txt'), [
      'first fails: right 10 => x > 50',
      'later wins: right 110 => won',
    ].join('\n') + '\n');

    const tRes = runDango(dir, ['test', 'scene.json']);
    assert.equal(tRes.code, 1, 'failing first test must fail suite even when later test wins');
    assert.match(tRes.out, /FAIL first fails/);
    assert.match(tRes.out, /1 of 2 ok/);

    // pack --verify must refuse delivery before even launching browser (works in test:light too!)
    const outHtml = join(dir, 'blocked.html');
    const pRes = runDango(dir, ['pack', 'scene.json', outHtml, '--verify', '--json']);
    assert.equal(pRes.code, 1, 'pack --verify must reject when any kept test fails');
    assert.equal(existsSync(outHtml), false, 'rejected pack --verify must not hand over output html');
    assert.match(pRes.out, /VERIFY_FAILED/);
    assert.match(pRes.out, /first fails/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('H24 (negative control): reaching same coordinates with unmet win condition fails won expectation', () => {
  const dir = makeTemp('dango-g03-h24-');
  try {
    // goal+all-coins requires collecting coin before goal unlocks
    const scene = baseScene({ win: 'goal+all-coins' });
    scene.things.push({ id: 'unreachableCoin', kind: 'coin', at: [-8, 1.0, 0] });
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(scene, null, 2));
    writeFileSync(join(dir, 'scene.test.txt'), [
      'reaches flag coordinates without coin: right 110 => x > 8 && !won',
      'wrongly claims won without coin: right 110 => won',
    ].join('\n') + '\n');

    const res = runDango(dir, ['test', 'scene.json']);
    assert.equal(res.code, 1, 'unmet win condition must fail won test even at goal coordinates');
    assert.match(res.out, /FAIL wrongly claims won without coin: won\s+but won = false/);
    assert.match(res.out, /coins 0\/1, not taken: unreachableCoin/);
    assert.match(res.out, /1 of 2 ok/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
