// Every switch of a rich scene can be turned off on its own and still gives a picture; every script file parses; the MCP server answers.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { readdirSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), node = (args, o = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', cwd: HOME, ...o });

test('every script parses', () => { for (const d of ['.', 'engine', 'attach', 'tools', 'debug']) for (const f of readdirSync(join(HOME, d))) if (/\.(m|c)?js$/.test(f)) { const r = node(['--check', join(d, f)]); assert.equal(r.status, 0, `${d}/${f}: ${r.stderr.slice(0, 300)}`); } });
test('the MCP server lists its seven tools', () => { const r = node(['attach/mcp.js'], { input: '{"jsonrpc":"2.0","id":1,"method":"tools/list"}\n', timeout: 15000 }); assert.equal(JSON.parse(r.stdout.split('\n')[0]).result.tools.length, 7); });
test('the cost report turns each switch of a rainy street off, one by one', { timeout: 240000 }, () => { const r = node(['dango.js', 'perf', 'showcase/ours/street/scene.json', '--why'], { env: { ...process.env, DANGO_FRAMES: '30' } }); assert.equal(r.status, 0, r.stdout + r.stderr); for (const k of ['weather rain', 'weather wet', 'look.ao', 'backdrop city', 'decor']) assert.ok(r.stdout.includes(k), `${k} missing in\n${r.stdout}`); });
test('"map": false is a scene without the small map', async () => { // E03
  const { normalize } = await import('../engine/schema.js'), s = (o) => normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [{ id: 'g', box: [9, 1, 9], at: [0, -0.5, 0] }], ...o });
  const off = s({ map: false }), none = s({}); assert.deepEqual(off.errors, []); assert.deepEqual(off.scene, none.scene); assert.deepEqual(s({ map: true }).errors, []); assert.deepEqual(s({ map: true }).scene.map, {}); assert.match(s({ map: 'yes' }).errors.join(), /scene\.map: must be true/); assert.match(s({ map: 0 }).errors.join(), /scene\.map: must be true/);
});
