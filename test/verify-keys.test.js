// pack --verify says "takes keys" only when keys change the game: the same start with no input and with input, step for step, then by hand against standing still.
// A game that walks by itself, or wins by itself, does not vouch for its keys; a game of buttons only is shown by its button. Text and --json come from the same checks.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const DANGO = join(dirname(dirname(fileURLToPath(import.meta.url))), 'dango.js'), floor = { id: 'floor', box: [60, 1, 60], at: [0, -0.5, 0] };
const verify = (rules, tests, ...more) => verifyWith({}, rules, tests, ...more), verifyWith = (extra, rules, tests, ...more) => { const { env, ...scene } = extra, d = mkdtempSync(join(tmpdir(), 'dango-keys-')); try { writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', player: { at: [0, 0, 0] }, things: [floor], ...(rules ? { logic: 'rules.js' } : {}), ...scene })); if (rules) writeFileSync(join(d, 'rules.js'), rules); if (tests) writeFileSync(join(d, 'scene.test.txt'), tests); writeFileSync(join(d, 'game.html'), 'the game before');
  const r = spawnSync(process.execPath, [DANGO, 'pack', 'scene.json', 'game.html', '--verify', ...more], { cwd: d, encoding: 'utf8', timeout: 240000, env: { ...process.env, ...env } }); return { code: r.status, out: r.stdout + r.stderr, left: readdirSync(d).filter((f) => /\.tmp/.test(f)), json: more.includes('--json') ? JSON.parse(r.stdout.trim().split('\n').at(-1)) : null, replaced: readFileSync(join(d, 'game.html'), 'utf8') !== 'the game before' }; } finally { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } };
const SUM = /^verified(?: only that it|: it) .*$/m;

test('a game that walks: keys change it step for step and by hand', { timeout: 300000 }, () => {
  const r = verify(null, null); assert.equal(r.code, 0, r.out); assert.match(r.out, /^ok   keys: walked \d+\.\d m with W and D held; they change the game step for step and reach it in the page/m); assert.match(r.out.match(SUM)[0], /^verified only that it starts, takes keys and begins again on R; NOT verified: winning \(.+\)$/); assert.ok(r.replaced);
});
test('a game that walks right by itself, whatever is pressed: keys NOT verified, in the text and in --json alike', { timeout: 300000 }, () => {
  const rules = 'export function before() { return { x: 1, z: 0, jump: false, action: false }; }\n' /* reads no input at all */, r = verify(rules, null), j = verify(rules, null, '--json');
  assert.equal(r.code, 0, r.out); assert.match(r.out, /^note keys: NOT verified: no key changes this game \(W and D, Space, F: the same as no input for 60 steps\)/m); assert.doesNotMatch(r.out.match(SUM)[0], /takes keys/); assert.match(r.out.match(SUM)[0], /^verified only that it starts and begins again on R; NOT verified: keys, winning \(.+\)$/);
  assert.equal(j.json.verified.keys, false, j.out); assert.equal(j.json.level, 'started', j.out); assert.equal(j.json.verified.started, true, j.out);
});
test('a game that wins by itself at frame 130 and never moves: the win is verified, the keys are not', { timeout: 300000 }, () => {
  const r = verify('export function before(sim, input) { return { ...input, x: 0, z: 0, jump: false }; }\nexport function tick(sim) { if (sim.state.frame === 130) sim.win(); }\n', 'wins: wait 140 => frame > 100\n');
  assert.equal(r.code, 0, r.out); assert.match(r.out, /NOT verified: no key changes this game/); assert.equal(r.out.match(SUM)[0], 'verified only that it starts, begins again on R and wins in the page as headless; NOT verified: keys', 'a win does not vouch for the keys');
});
test('a game of buttons only: F changes it, so it takes keys; W and D do not', { timeout: 300000 }, () => {
  const r = verify("export function before(sim, input) { return { ...input, x: 0, z: 0, jump: false }; }\nexport function tick(sim, input) { if (input.action && !sim.state.vars.ball) { sim.state.vars.ball = 1; sim.spawn({ id: 'ball', sphere: 0.3, at: [2, 3, 0], mass: 1 }); } }\n", null);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /^ok   keys: F changes the game step for step \(W and D do not\), and pressed in the page it reaches it/m); assert.match(r.out.match(SUM)[0], /^verified only that it starts, takes keys and begins again on R/);
});
test('a game that counts its starts in the save and rides a moving platform, reading no key: keys NOT verified (each run begins from an empty save)', { timeout: 300000 }, () => {
  const r = verify("export function start(sim) { sim.save.round = (sim.save.round ?? 0) + 1; }\nexport function hash(sim, put) { put(sim.save.round); }\nexport function before() { return { x: 0, z: 0, jump: false, action: false }; }\nexport function tick(sim) { sim.player.teleport([Math.sin(sim.state.frame / 20) * 3, 0, 0]); }\n", null);
  assert.equal(r.code, 0, r.out); assert.match(r.out, /^note keys: NOT verified: no key changes this game/m); assert.match(r.out.match(SUM)[0], /NOT verified: keys/);
});
test('a game of buttons whose page swallows its keys: the step test sees F, the page does not, so NOT verified', { timeout: 300000 }, () => {
  const d = mkdtempSync(join(tmpdir(), 'dango-keys-')); try { writeFileSync(join(d, 'scene.json'), JSON.stringify({ win: 'none', logic: 'rules.js', view: 'look.js', player: { at: [0, 0, 0] }, things: [floor] }));
    writeFileSync(join(d, 'rules.js'), "export function before(sim, input) { return { ...input, x: 0, z: 0, jump: false }; }\nexport function tick(sim, input) { if (input.action && !sim.state.vars.ball) { sim.state.vars.ball = 1; sim.spawn({ id: 'ball', sphere: 0.3, at: [2, 3, 0], mass: 1 }); } }\n");
    writeFileSync(join(d, 'look.js'), "export function start() { addEventListener('keydown', (e) => { if (e.code !== 'KeyR') e.stopImmediatePropagation(); }, true); }\n");
    const r = spawnSync(process.execPath, [DANGO, 'pack', 'scene.json', 'game.html', '--verify'], { cwd: d, encoding: 'utf8', timeout: 240000 }), out = r.stdout + r.stderr; assert.equal(r.status, 0, out);
    assert.match(out, /^note keys: NOT verified by hand: F changes the game step for step, but pressed in the page it does not reach it/m); assert.match(out.match(SUM)[0], /NOT verified: keys/);
  } finally { rmSync(d, { recursive: true, force: true, maxRetries: 5 }); }
});

/** Reads only its own button, shoot: each press puts a small block somewhere. */
const SHOOT = "export function before(sim, input) { return { ...input, x: 0, z: 0, jump: false, action: false }; }\nexport function tick(sim) { if (sim.tapped('shoot')) sim.spawn({ id: `b${sim.state.frame}`, box: [0.2, 0.2, 0.2], at: [20, 1, 20], mass: 1 }); }\n"; /* a block that falls: the hash of a step test follows what moves */
test('a game of a key of its own (shoot on G): verify does not stop, and G is what takes it', { timeout: 300000 }, () => {
  const r = verifyWith({ keys: { shoot: 'KeyG' } }, SHOOT, null); assert.equal(r.code, 0, r.out); assert.match(r.out, /^ok   keys: KeyG \(shoot\) changes the game step for step \(W and D do not\), and pressed in the page it reaches it$/m); assert.match(r.out.match(SUM)[0], /takes keys/); assert.ok(r.replaced);
});
test('a game of a mouse button of its own (shoot on the right button): pressed in the page with the mouse', { timeout: 300000 }, () => {
  const r = verifyWith({ keys: { shoot: ['MouseR'] } }, SHOOT, null); assert.equal(r.code, 0, r.out); assert.match(r.out, /^ok   keys: MouseR \(shoot\) changes the game step for step \(W and D do not\), and pressed in the page it reaches it$/m); assert.ok(r.replaced);
});
test('when the check itself cannot run (no browser starts), it says so: not that the file could not be written; the old game stays, nothing half written is left', { timeout: 120000 }, () => {
  const r = verifyWith({ env: { CHROME_EXE: join(tmpdir(), 'no-such-browser', 'chrome.exe') } }, null, null); assert.equal(r.code, 1, r.out);
  assert.doesNotMatch(r.out, /could not be written|read-only or a folder/, r.out); assert.match(r.out, /--verify could not run: .*browser/i); assert.match(r.out, /nothing was handed over: game\.html is as it was/); assert.equal(r.replaced, false); assert.deepEqual(r.left, []);
});
test('a first-person game with its own key on the mouse: the mouse is taken first, as a player does, then the button reaches the game', { timeout: 300000 }, () => {
  const rules = SHOOT.replace("tapped('shoot')", "tapped('fire')"), r = verifyWith({ camera: { first: true }, keys: { fire: 'Mouse' } }, rules, null, '--json');
  assert.equal(r.code, 0, r.out); assert.equal(r.json.verified.keys, true, r.out); assert.equal(r.json.level, 'keys', r.out);
});
