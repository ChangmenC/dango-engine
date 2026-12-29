// The rooms of `dango host` under strain: a full room says so, garbage and an oversized message end only that line, a dropped player is let go, and another room plays on meanwhile.
import test, { after, before } from 'node:test'; import assert from 'node:assert/strict'; import { spawn } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url';
const X = fileURLToPath(new URL('../dango.js', import.meta.url)), dir = mkdtempSync(join(tmpdir(), 'dango rooms ')), port = 26000 + Math.floor(Math.random() * 900); let host, log = '';
before(async () => { writeFileSync(join(dir, 'scene.json'), JSON.stringify({ win: 'none', online: { players: 2 }, player: { at: [0, 0.1, 0] }, things: [{ id: 'g', box: [40, 1, 40], at: [0, -0.5, 0] }] })); host = spawn(process.execPath, [X, 'host', join(dir, 'scene.json'), '--port', String(port)]); host.stdout.on('data', (d) => (log += d)); host.stderr.on('data', (d) => (log += d)); await new Promise((r) => host.stdout.once('data', r)); });
after(() => { host?.kill(); rmSync(dir, { recursive: true, force: true, maxRetries: 9, retryDelay: 300 }); });
/** A player: its messages (JSON ones parsed) and how its line ended. */
const join_ = (room, name) => new Promise((done) => { const ws = new WebSocket(`ws://127.0.0.1:${port}/play?room=${room}&name=${name}`), p = { ws, got: [], closed: null }; ws.binaryType = 'arraybuffer'; ws.onmessage = (e) => p.got.push(typeof e.data === 'string' ? JSON.parse(e.data) : e.data); ws.onclose = (e) => { p.closed = e.code; done(p); }; ws.onopen = () => setTimeout(() => done(p), 400); ws.onerror = () => {}; });
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, ms = 8000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(50)) if (f()) return true; return false; };
const kinds = (p) => p.got.filter((m) => !(m instanceof ArrayBuffer)).map((m) => m.k);

test('a full room says so and lets nobody in; the others stay', async () => {
  const a = await join_('full', 'Anna'), b = await join_('full', 'Ben'), c = await join_('full', 'Cleo'); assert.ok(kinds(a).includes('hello'), JSON.stringify(kinds(a))); assert.ok(kinds(b).includes('hello'));
  assert.ok(await until(() => c.closed !== null)); assert.equal(c.closed, 1013); assert.ok(kinds(c).includes('full')); assert.equal(a.closed, null); assert.equal(b.closed, null); a.ws.close(); b.ws.close();
});
test('garbage and a message too large end that line only; another room plays on; a player who drops is let go', async () => {
  const keep = await join_('calm', 'Dora'), noisy = await join_('loud', 'Egon'), heard = () => keep.got.length;
  noisy.ws.send('}{ not json'); noisy.ws.send(new Uint8Array([255, 0, 7, 9]).buffer); assert.ok(await until(() => noisy.closed !== null), 'a line that talks garbage is closed'); assert.equal(noisy.closed, 1008);
  const big = await join_('loud', 'Hugo'), before = heard(); big.ws.send('x'.repeat(70000)); assert.ok(await until(() => big.closed !== null), 'the oversized line is closed'); assert.equal(big.closed, 1009);
  assert.ok(await until(() => heard() > before + 5), 'the other room still gets its updates'); assert.equal(keep.closed, null);
  const gone = await join_('calm', 'Finn'); assert.ok(kinds(gone).includes('hello')); gone.ws.close(); assert.ok(await until(() => /- Finn/.test(log)), 'the player who left is let go'); assert.equal(host.exitCode, null, 'the server is still there'); keep.ws.close();
  const again = await join_('loud', 'Gus'); assert.ok(kinds(again).includes('hello'), 'the room of the noisy one takes new players'); again.ws.close();
});
