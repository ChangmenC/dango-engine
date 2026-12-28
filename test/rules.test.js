// What an agent met while it wrote a whole game by itself: the same numbers in Node and in the browser, mistakes that say where, bots, words of the screen, a player the rules move.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import { mkdirSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync, readdirSync, existsSync } from 'node:fs'; import { spawnSync } from 'node:child_process'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
import { SAME, NATIVE } from '../engine/same.js'; import { WORDS } from '../engine/words.js'; import { normalize } from '../engine/schema.js'; import { decode } from '../tools/png.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), dir = join(HOME, 'showcase', 'ours', `_rules${process.pid}`);
before(() => mkdirSync(dir, { recursive: true })); after(() => { for (const f of readdirSync(dir)) unlinkSync(join(dir, f)); rmdirSync(dir); });
const put = (f, x) => { writeFileSync(join(dir, f), typeof x === 'string' ? x : JSON.stringify({ name: 'rules', win: 'none', backdrop: 'none', timer: false, things: [{ id: 'floor', box: [40, 1, 40], at: [0, -0.5, 0] }], ...x })); return join(dir, f); };
const dango = (...a) => { const r = spawnSync(process.execPath, [join(HOME, 'dango.js'), ...a], { encoding: 'utf8', timeout: 60000 }); return r.stdout + r.stderr; };

test('the own mathematics is as exact as the built-in one', () => {
  const near = (a, b, f, x) => assert.ok(Object.is(a, b) || Math.abs(a - b) <= 2e-14 * Math.max(1, Math.abs(b)), `${f}(${x}) = ${a}, should be ${b}`);
  for (const f of Object.keys(SAME)) for (let i = 0; i < 4000; i++) { const x = (i - 2000) / 137.3, y = (i % 91) / 7 - 5; const a = /^(asin|acos|atanh)$/.test(f) ? [x / 15] : f === 'pow' ? [Math.abs(x), y] : /^(atan2|hypot)$/.test(f) ? [x, y] : [x]; const b = NATIVE[f](...a); if (Math.abs(b) < 1e6 || !Number.isFinite(b)) near(SAME[f](...a), b, f, a); }
  for (const f of Object.keys(SAME)) for (const x of [0, -0, 1, -1, Infinity, -Infinity, NaN]) near(SAME[f](x, 1), NATIVE[f](x, 1), f, x);
});
test('rules full of mathematics end with the same numbers in Node and in the browser', { timeout: 60000 }, () => {
  put('m.js', `export function start(s) { s.state.vars.c = Array.from({ length: 6 }, (_, i) => ({ x: i, z: -i, h: i * 0.7, v: 3 })); }
export function tick(s) { for (const c of s.state.vars.c) { c.h += Math.sin(c.x * 1.3) * 0.05 + Math.atan2(c.z, c.x) * 0.01; c.v = 3 + Math.exp(-Math.abs(c.x)) + Math.pow(Math.abs(c.z) + 0.1, 0.37) + Math.log(2 + Math.cos(c.h)); c.x += Math.cos(c.h) * c.v / 60; c.z += Math.sin(c.h) * c.v / 60; if (Math.hypot(c.x, c.z) > 15) c.h += Math.tan(0.8); } }
export function hash(s, put) { for (const c of s.state.vars.c) { put(c.x); put(c.z); put(c.h); } }`);
  assert.match(dango('shot', put('m.json', { logic: 'm.js' }), join(dir, 'm.png'), 'wait 3000'), /: same/);
});
test('different numbers are named', { timeout: 60000 }, () => {
  put('d.js', "export function tick(s) { s.state.vars.speed = typeof window === 'undefined' ? 1 : 2; } export function hash(s, put) { put(s.state.vars.speed); }"); const t = dango('shot', put('d.json', { logic: 'd.js' }), join(dir, 'd.png'), 'wait 5');
  assert.match(t, /DIFFERENT/); assert.match(t, /vars\.speed 1 here, 2 in the browser/);
});
test('numbers that are no numbers are caught where they arise', () => {
  put('n.js', 'export function tick(s, input) {\n  s.state.vars.z = -input.z;\n  if (s.state.frame === 30) s.state.vars.car = { v: 0 / 0 };\n  if (s.state.frame === 90) s.player.teleport([0, NaN, 0]);\n}'); const f = put('n.json', { logic: 'n.js' });
  assert.match(dango('play', f, 'wait 20', '--ask', 'vars'), /"z":-?0\}/); assert.match(dango('play', f, 'wait 60', '--ask', 'vars'), /ERROR sim\.state\.vars\.car\.v is NaN[^\n]* by frame 30[\s\S]*"v":"NaN"/); assert.match(dango('play', f, 'wait 100'), /player\.teleport: needs three numbers, got \[0, NaN, 0\]\. \(n\.js line 4\)/); assert.match(dango('check', f), /ERROR .*car\.v is NaN/);
  put('b.js', 'export const before = (s, i) => ({ ...i, x: i.nothing * 2 });'); assert.match(dango('play', put('b.json', { logic: 'b.js' }), 'wait 2'), /before\(\) of b\.js gave input x NaN/);
});
test('a bot plays, restart begins again, --full keeps every moment', { timeout: 60000 }, () => {
  const bot = put('bot.js', "export default (sim) => (sim.player.feet[0] < 3 ? 'right' : 'forward');"), f = put('p.json', {}); assert.match(dango('play', f, 'wait 200', '--bot', bot), /feet \[3\.\d+, [\d.]+, -1\d/);
  const t = dango('play', f, 'right 60; restart; wait 10'); assert.match(t, /restart/); assert.match(t, /frame 10 playing feet \[0, /); const s = dango('shot', f, join(dir, 'k.png'), 'wait 40 | restart; wait 30', '--full', '--bot', bot); assert.match(s, /: same/); assert.ok(existsSync(join(dir, 'k-1.png')) && existsSync(join(dir, 'k-2.png'))); assert.equal(decode(readFileSync(join(dir, 'k-1.png'))).w, 1280);
});
test('a player that only the rules move', () => {
  put('w.js', 'export function tick(s) { s.player.velocity = [2, 1, 0]; }'); const f = put('w.json', { logic: 'w.js', player: { at: [0, 5, 0], walk: false, hidden: true }, things: [{ id: 'wall', box: [1, 30, 30], at: [1, 0, 0] }] });
  assert.match(dango('play', f, 'jump+right 60'), /feet \[1\.9\d*, 5\.9\d*, 0\]|feet \[2, 6, 0\]/); assert.match(dango('check', put('v.json', { player: { at: [90, 5, 0], walk: false } })), /OK/); assert.match(dango('check', put('v.json', { player: { at: [90, 5, 0] } })), /ERROR spawn/);
});
test('the words on the screen: both languages are complete, own ones are possible', () => {
  assert.deepEqual(Object.keys(WORDS.en), Object.keys(WORDS.zh)); const e = (lang) => normalize({ name: 'x', lang, things: [] }).errors.join(); assert.equal(e('en'), ''); assert.equal(e({ code: 'ja', won: 'クリア' }), ''); assert.match(e('fr'), /give the words/); assert.match(e({ wonn: 'x' }), /won/);
  for (const f of ['view.js', 'view.html', 'touch.js', 'sound.js', 'gamepad.js']) for (const l of readFileSync(join(HOME, 'engine', f), 'utf8').split('\n')) assert.ok(!/[\u4e00-\u9fff]/.test(l), `${f}: put this text into words.js: ${l.slice(0, 120)}`);
});
test('"look": one word for weak machines, single values next to it win', () => {
  const look = (l) => normalize({ look: l, things: [] }).scene.look, plain = look(undefined); assert.equal(plain.ao, true); assert.deepEqual([look('light').ao, look('light').bloom], [false, 0]); assert.deepEqual([look({ light: true, bloom: 0.5 }).ao, look({ light: true, bloom: 0.5 }).bloom], [false, 0.5]); assert.equal(look('cinema').ao, true);
});
