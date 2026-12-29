// The server of an online game: hands out the page and keeps the rooms. WebSocket in its plain form (RFC 6455), so nothing has to be installed.
import { createHash } from 'node:crypto'; import { createRoom, pace } from '../engine/room.js';
const MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11', LARGE = 65536;
function frame(data) { const text = typeof data === 'string', b = text ? Buffer.from(data) : Buffer.from(data.buffer, data.byteOffset, data.byteLength), n = b.length, h = n < 126 ? Buffer.from([0, n]) : n < 65536 ? Buffer.from([0, 126, n >> 8, n & 255]) : (() => { const x = Buffer.alloc(10); x[1] = 127; x.writeBigUInt64BE(BigInt(n), 2); return x; })(); h[0] = 0x80 | (text ? 1 : 2); return Buffer.concat([h, b]); }
/** One connection: on(message), send(message), end(). */
export function accept(req, socket, head, { message, gone }) {
  const key = req.headers['sec-websocket-key']; if (!key || !/websocket/i.test(req.headers.upgrade ?? '')) { socket.destroy(); return null; } socket.setNoDelay(true);
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + MAGIC).digest('base64')}\r\n\r\n`);
  let buf = head?.length ? Buffer.from(head) : Buffer.alloc(0), parts = [], kind = 0, over = false, alive = true, size = 0, pieces = 0;
  const end = (code = 1000) => { if (over) return; over = true; clearInterval(beat); try { socket.end(Buffer.from([0x88, 2, code >> 8, code & 255])); } catch {} setTimeout(() => socket.destroy(), 500).unref(); gone(); };
  const beat = setInterval(() => { if (!alive) { socket.destroy(); return; } alive = false; socket.write(Buffer.from([0x89, 0])); }, 15000); beat.unref();
  const read = () => {
    while (!over && buf.length >= 2) {
      const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (!(buf[1] & 128) || buf[0] & 112) return end(1002); if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) return end(1009); if (n + size > LARGE) return end(1009); if (buf.length < o + 4 + n) return;
      const mask = buf.subarray(o, o + 4), d = Buffer.from(buf.subarray(o + 4, o + 4 + n)); for (let i = 0; i < n; i++) d[i] ^= mask[i & 3]; buf = buf.subarray(o + 4 + n); alive = true;
      if (op === 8) return end(); if (op === 9) { if (n < 126) socket.write(Buffer.concat([Buffer.from([0x8a, n]), d])); continue; } if (op === 10) continue; if (op === 0 ? !kind : kind) return end(1002); if (++pieces > 64) return end(1009); if (op) kind = op; parts.push(d); size += n; if (!fin) continue; const all = Buffer.concat(parts), k = kind; parts = []; kind = 0; size = pieces = 0; if (message(k === 1 ? all.toString() : new Uint8Array(all)) === false) return end(1008);
    }
  };
  socket.on('data', (d) => { buf = buf.length ? Buffer.concat([buf, d]) : d; if (buf.length > LARGE * 4) return end(1009); read(); }); socket.on('error', () => {}); socket.on('close', () => { if (!over) { over = true; clearInterval(beat); gone(); } }); setImmediate(read);
  /** Places grow old: somebody whose line is full gets the next ones instead of all of them late. */
  return { end, send(m) { if (over) return 0; if (socket.writableLength > 4e6) { socket.destroy(); return 0; } if (typeof m !== 'string' && socket.writableLength > 60000) return 0; const f = frame(m); socket.write(f); return f.length; } };
}
/** server: http server of the page. world(): a sim of the scene without rules, for walls. Address: /play?room=name&name=player&key=secret of the page (what the room gave to that page is told again when it comes back). */
export function host({ server, scene, world, rules, log = () => {}, fixed = false }) {
  const rooms = new Map(), stats = { in: 0, out: 0, busy: 0, ticks: 0 }, lines = new Map(), active = new Set(), moves = scene.things.some((t) => t.move);
  const said = new Map(), fail = (e) => { const n = (said.get(e.message) ?? 0) + 1; if (said.size < 500 || n > 1) said.set(e.message, n); if (n === 1 || n === 1000) log(`ERROR ${e.message}${n > 1 ? ` (${n} times)` : ''}`); }, from = new Map();
  let stopped = false, timer = null;
  const drop = (name, r) => { if (r.freed) return; r.freed = true; rooms.delete(name); try { r.w.world.free(); } catch (e) { fail(e); } };
  const open = (name) => {
    let r = rooms.get(name);
    if (!r) {
      const w = world();
      r = { room: null, w, born: performance.now(), empty: 0, freed: false };
      rooms.set(name, r);
      try {
        r.room = createRoom({ scene, world: w, rules, wrong: fail, tell: (p, m) => { stats.out += lines.get(p)?.send(m) ?? 0; } });
      } catch (e) {
        drop(name, r);
        throw e;
      }
      if (stopped || r.freed) { drop(name, r); return null; }
    }
    return r;
  };
  const onUpgrade = (req, socket, head) => { if (stopped) return; socket.on('error', () => {}); try { enter(req, socket, head); } catch (e) { fail(e); socket.destroy(); } };
  server.on('upgrade', onUpgrade);
  const enter = (req, socket, head) => {
    const u = URL.canParse(req.url, 'http://x') ? new URL(req.url, 'http://x') : null, name = (u?.searchParams.get('room') ?? 'main').slice(0, 40), who = socket.remoteAddress; if (u?.pathname !== '/play' || !req.headers['sec-websocket-key'] || (!rooms.has(name) && rooms.size >= 200) || (from.get(who) ?? 0) >= scene.online.players * 2 + 20) return socket.destroy();
    from.set(who, (from.get(who) ?? 0) + 1); socket.once('close', () => { if (stopped) return; const n = (from.get(who) ?? 0) - 1; if (n > 0) from.set(who, n); else from.delete(who); }); let p = null, early = []; const r = open(name); if (!r || stopped || r.freed) return socket.destroy();
    const line = accept(req, socket, head, { message(m) { if (stopped || r.freed) return false; stats.in += m.length; try { return p ? r.room.receive(p, m) : (early.push(m), early.length < 50); } catch (e) { fail(e); return true; } }, gone() { active.delete(line); if (p) { lines.delete(p); if (!r.freed) try { r.room.leave(p); log(`- ${p.name} (${r.room.players.size})`); } catch (e) { fail(e); } } } }); if (!line) return;
    if (stopped || r.freed) return line.end(1001);
    active.add(line);
    const was = r.room.players.size; if (was >= scene.online.players) { line.send(JSON.stringify({ k: 'full' })); return line.end(1013); }
    // The greeting is sent while the player is made, so the line has to be known by then.
    const get = lines.get.bind(lines); lines.get = (q) => get(q) ?? line; try { p = r.room.join(u.searchParams.get('name'), u.searchParams.get('key')); if (p && !stopped && !r.freed) { lines.set(p, line); log(`+ ${p.name}${p.team ? ` ${p.team}` : ''} (${r.room.players.size})`); } } catch (e) { fail(e); line.end(1011); } finally { lines.get = get; }
    if (stopped || r.freed) { line.end(1001); early = []; return; }
    for (const m of early) if (p && !stopped && !r.freed) r.room.receive(p, m); early = [];
  };
  let due = performance.now(); const turn = () => { if (stopped) return; const t0 = performance.now(); let n = 0; while (!stopped && due <= t0 && n++ < 5) { due += 1000 / 60; for (const [name, r] of [...rooms]) { if (stopped) break; try { if (moves) { r.w.state.frame = Math.round((t0 - r.born) * 0.06); r.w.step(); r.w.state.status = 'playing'; } r.room.tick(t0 - r.born); } catch (e) { fail(e); } if (stopped || r.freed) continue; if (r.room.players.size) r.empty = 0; else if (++r.empty > 1800) drop(name, r); } stats.ticks++; } if (due < t0 - 250) due = t0; stats.busy += performance.now() - t0; if (!stopped) timer = setTimeout(turn, Math.max(0, due - performance.now())); }; timer = setTimeout(turn, 0);
  return { rooms, stats, stop() { if (stopped) return; stopped = true; clearTimeout(timer); timer = null; server.off('upgrade', onUpgrade); for (const l of [...active]) l.end(1001); for (const [name, r] of [...rooms]) { if (r.room) for (const pl of [...r.room.players.values()]) try { r.room.leave(pl); log(`- ${pl.name} (${r.room.players.size})`); } catch (e) { fail(e); } drop(name, r); } lines.clear(); active.clear(); from.clear(); } };
}
