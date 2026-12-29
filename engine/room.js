// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// A room of players: who is there, where, what they share, who hit whom. No network and no clock of its own, so it runs in a server, in a test and, for one player, in the page.
// Everybody works out the own steps at home (nothing to wait for); the room checks speed, looks back in time for shots, and is the only one to change what is shared.
const DUEL = 16, KEEP = 1200 /* ms of the past */, NEAR = 64;
/** How often is told what: few players everything 60 times a second, many less, and the farther away the less. */
export const pace = (players) => (players <= DUEL ? { report: 1, send: 1, back: 500 } : { report: 4, send: 6, back: 1000 });

const MOVE = 21, HEAD = 19, EACH = 12, angle = (a) => Math.round(a / (2 * Math.PI) * 256) & 255;
/** The own place, from the page to the room. */
export function packMove({ epoch, time, at, yaw, pitch = 0, flags = 0 }) { const b = new DataView(new ArrayBuffer(MOVE)); b.setUint8(0, 1); b.setUint8(1, epoch); b.setUint32(2, time); at.forEach((v, i) => b.setFloat32(6 + i * 4, v)); b.setUint8(18, angle(yaw)); b.setInt8(19, Math.max(-127, Math.min(127, Math.round(pitch / Math.PI * 254)))); b.setUint8(20, flags); return new Uint8Array(b.buffer); }
/** What the others do, from the room to one page: places are told from the reader, so 6 bytes are enough. time: when somebody was there, by the own clock, not when the news came in. */
export function packOthers(time, base, list) { const b = new DataView(new ArrayBuffer(HEAD + list.length * EACH)); b.setUint8(0, 2); b.setUint32(1, time); base.forEach((v, i) => b.setFloat32(5 + i * 4, v)); b.setUint16(17, list.length); list.forEach((p, k) => { const o = HEAD + k * EACH; b.setUint16(o, p.id); p.at.forEach((v, i) => b.setInt16(o + 2 + i * 2, Math.max(-32767, Math.min(32767, Math.round((v - Math.fround(base[i])) * 64))))); b.setUint8(o + 8, angle(p.yaw)); b.setInt8(o + 9, Math.max(-127, Math.min(127, Math.round(p.pitch / Math.PI * 254)))); b.setUint8(o + 10, p.flags); b.setUint8(o + 11, Math.max(0, Math.min(255, Math.round((time - (p.time ?? time)) / 4)))); }); return new Uint8Array(b.buffer); }
/** Either of them back; null when it is neither, or not whole. */
export function unpack(bytes) {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), n = bytes.byteLength, turn = (v) => v / 256 * 2 * Math.PI, tilt = (v) => v / 254 * Math.PI; if (!n) return null;
  if (b.getUint8(0) === 1 && n === MOVE) { const at = [6, 10, 14].map((o) => b.getFloat32(o)); return at.every(Number.isFinite) ? { move: true, epoch: b.getUint8(1), time: b.getUint32(2), at, yaw: turn(b.getUint8(18)), pitch: tilt(b.getInt8(19)), flags: b.getUint8(20) } : null; }
  if (b.getUint8(0) !== 2 || n < HEAD || n !== HEAD + b.getUint16(17) * EACH) return null; const base = [5, 9, 13].map((o) => b.getFloat32(o)), list = []; for (let o = HEAD; o < n; o += EACH) list.push({ id: b.getUint16(o), at: [0, 1, 2].map((i) => base[i] + b.getInt16(o + 2 + i * 2) / 64), yaw: turn(b.getUint8(o + 8)), pitch: tilt(b.getInt8(o + 9)), flags: b.getUint8(o + 10), time: b.getUint32(1) - b.getUint8(o + 11) * 4 }); return { others: list, time: b.getUint32(1) };
}

/** Where a ray meets an upright capsule: distance or null. feet: its lowest point. */
export function strike(from, dir, feet, radius, height) {
  let best = null; const see = (t) => { if (t >= 0 && (best === null || t < best)) best = t; }, low = feet[1] + radius, high = feet[1] + height - radius, ox = from[0] - feet[0], oz = from[2] - feet[2], a = dir[0] ** 2 + dir[2] ** 2, b = ox * dir[0] + oz * dir[2], c = ox * ox + oz * oz - radius * radius;
  if (a > 1e-9) { const q = b * b - a * c; if (q >= 0) { const t = (-b - Math.sqrt(q)) / a, y = from[1] + dir[1] * t; if (y >= low && y <= high) see(t); } }
  for (const y of [low, high]) { const oy = from[1] - y, h = ox * dir[0] + oy * dir[1] + oz * dir[2], q = h * h - (ox * ox + oy * oy + oz * oz - radius * radius); if (q >= 0) see(-h - Math.sqrt(q)); } return best;
}

/** scene: normalized. world: a sim of the same scene, for walls. rules: `online` of logic.js. tell(p, message): string or bytes to one player. wrong(error): a server goes on after a mistake in the rules; without it the mistake is thrown. */
export function createRoom({ scene, world, rules = {}, tell, wrong = null }) {
  const O = scene.online, P = scene.player, players = new Map(), beat = pace(O.players), teams = Object.keys(O.teams ?? {}), taken = new Set(), owner = new Map() /* coin -> key of the page it was given to */, born = Math.random().toString(36).slice(2, 10) /* this room, not one made again under the same name */, safe = [...scene.things.filter((t) => t.kind === 'checkpoint').map((t) => [t.at[0], t.at[1] - (t.box?.[1] ?? 0) / 2, t.at[2]])], coins = new Set(scene.things.filter((t) => t.kind === 'coin').map((t) => t.id)), fast = O.speed ?? Math.max(12, P.speed * 2, ...scene.things.filter((t) => t.kind === 'car').map((t) => t.speed * 1.3));
  const rate = O.fire ?? 15; let ticks = 0, last = 0, told = '{}', next = 1; const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]), line = (o) => JSON.stringify(o), all = (o, but) => { const s = line(o); for (const p of players.values()) if (p !== but) tell(p, s); };
  const blame = (what, e) => { const x = e instanceof Error ? e : new Error(String(e)); x.message = `online.${what} in ${scene.logic}: ${x.message}`; if (!wrong) throw x; wrong(x); }, guard = (what, f) => { try { f()?.catch?.((e) => blame(what, e)); } catch (e) { blame(what, e); } };
  const card = (p) => ({ id: p.id, name: p.name, team: p.team, show: p.show, at: p.feet });
  const room = {
    players, /** Shared with everybody: change it, all get it. */ state: {}, time: 0, taken, beat,
    /** A message to one player (or everybody): there sim.net.read(type) gives it. */
    send(type, data, to) { const m = { k: 'say', type, data }; to ? tell(to, line(m)) : all(m); },
    get list() { return [...players.values()]; }, near: (at, radius) => [...players.values()].filter((p) => flat(p.feet, at) <= radius),
    /** key: a secret of the page, the same when it comes back over a new line; what was given to that key is told in hello (mine). Never the name: another page may have it. */
    join(name, key) {
      if (players.size >= O.players) return null; while (players.has(next)) next = next % 65000 + 1; const count = (t) => [...players.values()].filter((p) => p.team === t).length, team = teams.length ? teams.reduce((a, b) => (count(b) < count(a) ? b : a)) : null, base = O.teams?.[team] ?? P.at, turn = players.size * 2.4, r = teams.length || players.size ? 0.8 + 0.35 * Math.sqrt(count(team)) : 0;
      const said = String(name || `P${next}`).replace(/[\u0000-\u001f<>]/g, '').slice(0, 20).trim() || `P${next}`, used = new Set([...players.values()].map((q) => q.name.toLowerCase())); let own = said; for (let k = 2; used.has(own.toLowerCase()); k++) own = `${said.slice(0, 16)} ${k}`; /* two of the same name are told apart */
      const p = { id: next, name: own, team, feet: [base[0] + Math.cos(turn) * r, base[1], base[2] + Math.sin(turn) * r], yaw: 0, pitch: 0, flags: 1, epoch: 0, data: {}, show: {}, past: [], time: room.time, room: fast, seen: room.time, shown: '{}', heavy: 0, words: 80, shots: 5, rise: 8, jumped: -1e9, safe: [],
        /** Put somewhere else by the rules: start of a round, coming back to life. */
        place(at) { if (!(Array.isArray(at) && at.length === 3 && at.every(Number.isFinite))) throw new Error('p.place needs [x, y, z]'); p.feet = [...at]; p.home = [...at]; p.past = []; p.time++; p.epoch = (p.epoch + 1) & 255; tell(p, line({ k: 'place', at, epoch: p.epoch })); } };
      next = next % 65000 + 1; p.home = [...p.feet]; Object.defineProperty(p, 'key', { value: typeof key === 'string' && /^[\w-]{8,64}$/.test(key) ? key : null }) /* not in JSON of p: rules that pass p on do not give it away */; players.set(p.id, p); tell(p, line({ k: 'hello', id: p.id, room: born, time: room.time, state: room.state, taken: [...taken], mine: p.key ? [...taken].filter((c) => owner.get(c) === p.key) : [], players: [...players.values()].map(card), at: p.feet })); guard('join', () => rules.join?.(room, p)); p.shown = line(p.show); if (p.shown !== '{}') tell(p, line({ k: 'show', id: p.id, show: p.show })); all({ k: 'come', p: card(p) }, p); return p;
    },
    leave(p) { if (!players.delete(p.id)) return; guard('leave', () => rules.leave?.(room, p)); all({ k: 'go', id: p.id }); },
    /** Whatever a page sent. False: nonsense or far too much of it, the connection should be closed. */
    receive(p, m) {
      p.heavy += 1; if (p.heavy > 600) return false;
      if (typeof m !== 'string') { const u = unpack(m); if (!u?.move) return false; report(p, u); return true; }
      if (m.length > 4000) return true; let o; try { o = JSON.parse(m); } catch { return false; } if (!o || typeof o !== 'object') return false; if (o.k !== 'take' && --p.words < 0) { p.words = 0; if (!p.told) { p.told = true; wrong?.(new Error(`${p.name} sends more than 40 messages a second: the rest is dropped`)); } return true; }
      if (o.k === 'say') { if (typeof o.type !== 'string') return false; guard('message', () => rules.message?.(room, p, o.type, o.data)); }
      else if (o.k === 'shot') { const l = Array.isArray(o.dir) && o.dir.length === 3 && o.dir.every(Number.isFinite) ? Math.hypot(...o.dir) : 0; if (!l || p.shots < 1) return true; /* nonsense, or faster than any weapon here */ p.shots--; o.dir = o.dir.map((v) => v / l); const hit = shot(p, o); if (hit) guard('hit', () => rules.hit?.(room, p, hit.p, hit)); all({ k: 'shot', id: p.id, dir: o.dir }, p); }
      else if (o.k === 'take' && coins.has(o.id)) { /* the one who asked always hears the answer (took): a page that counted a coin it did not get takes it back */ if (taken.has(o.id)) tell(p, line({ k: 'took', id: o.id, ok: false })); else { const c = world?.position(o.id); if (c && flat(c, p.feet) < 3 && c[1] - p.feet[1] > -1.5 && c[1] - p.feet[1] < P.height + 2) { /* within reach in height too: not from the floor below */ taken.add(o.id); if (p.key) owner.set(o.id, p.key); all({ k: 'take', id: o.id, by: p.id }, p); tell(p, line({ k: 'took', id: o.id, ok: true })); guard('take', () => rules.take?.(room, p, o.id)); } else tell(p, line({ k: 'took', id: o.id, ok: false, far: true })); } }
      return true;
    },
    /** 60 times per second. now: milliseconds since the room began. */
    tick(now) {
      const dt = Math.min(0.25, Math.max(0, now - last) / 1000); last = room.time = Math.round(now); ticks++; for (const p of players.values()) { p.heavy = Math.max(0, p.heavy - 200 * dt); p.words = Math.min(80 + rate, p.words + (40 + rate) * dt) /* shots come on top */; p.shots = Math.min(Math.max(1, rate / 4), p.shots + rate * dt); p.rise = Math.min(8, p.rise + 24 * dt); } guard('tick', () => rules.tick?.(room, dt));
      const s = line(room.state); if (s !== told) { told = s; all({ k: 'state', state: room.state }); } for (const p of players.values()) { const c = line(p.show); if (c !== p.shown) { p.shown = c; all({ k: 'show', id: p.id, show: p.show }); } }
      for (const p of players.values()) { if ((ticks + p.id) % beat.send) continue; const l = chosen(p); if (l.length || (ticks + p.id) % 60 < beat.send) tell(p, packOthers(room.time, p.feet, l)); }
    },
    rewind, shot,
  };
  /** Who is told about whom this time: the nearest always, the next half as often, the rest now and then. Teams of two hundred would drown a phone otherwise. */
  const chosen = (p) => { const others = []; for (const o of players.values()) if (o !== p) others.push(o); const pick = (o) => ({ id: o.id, at: o.feet, yaw: o.yaw, pitch: o.pitch, flags: o.flags, time: o.time }); if (others.length <= NEAR) return others.map(pick); const turn = Math.floor(ticks / beat.send), d = new Map(others.map((o) => [o, flat(o.feet, p.feet)])); others.sort((a, b) => d.get(a) - d.get(b)); return others.filter((o, i) => i < NEAR || (i < NEAR * 2 ? (turn + o.id) % 2 === 0 : (turn + o.id) % 5 === 0)).map(pick); };
  /** Nobody moves faster than allowed. What was saved up covers a second of bad network, not a jump across the map. */
  function report(p, m) {
    if (m.epoch !== p.epoch) return; const dt = Math.max(0, room.time - p.seen) / 1000; p.seen = room.time; p.room = Math.min(fast * 1.2 + 1, p.room + fast * dt); const d = flat(m.at, p.feet), up = m.at[1] - p.feet[1], near = (s) => flat(s, m.at) < 3 && Math.abs(s[1] - m.at[1]) < 4, home = room.time - p.jumped > 1000 && [p.home, ...p.safe].some(near); /* back to the start or to a checkpoint already reached */
    const far = d > p.room || up > p.rise || up < -60 * Math.max(dt, 0.1) - 3; if (far && !home) { p.epoch = (p.epoch + 1) & 255; p.refused = (p.refused ?? 0) + 1; tell(p, line({ k: 'place', at: p.feet, epoch: p.epoch })); return; }
    if (far) p.jumped = room.time; else { p.room -= d; p.rise -= Math.max(0, up); const s = safe.find(near); if (s && !p.safe.includes(s)) p.safe.push(s); } p.time = Math.max(p.time + 1, Math.min(room.time, Math.max(m.time, room.time - 900))); Object.assign(p, { feet: m.at, yaw: m.yaw, pitch: m.pitch, flags: m.flags }); p.past.push([p.time, m.at]); while (p.past.length > 2 && p.past[0][0] < room.time - KEEP) p.past.shift();
  }
  /** Where somebody was at that time. */
  function rewind(p, time) { const l = p.past; if (!l.length || time >= l.at(-1)[0]) return p.feet; if (time <= l[0][0]) return l[0][1]; let i = l.length - 1; while (l[i][0] > time) i--; const [a, A] = l[i], [b, B] = l[i + 1], k = b > a ? (time - a) / (b - a) : 1; return A.map((v, n) => v + (B[n] - v) * k); }
  /** Is it true that this shot hit? Looked at with the eyes of the shooter: walls, and the other one where the shooter saw them (`seen`). */
  function shot(p, { victim, seen, from, dir, max = 100 }) {
    const o = players.get(victim), ok = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite); if (!o || o === p || !ok(from) || !ok(dir) || !Number.isFinite(seen) || !(max > 0)) return null; const l = Math.hypot(...dir); if (!l) return null; const way = dir.map((v) => v / l); max = Math.min(max, 1000);
    if (Math.hypot(from[0] - p.feet[0], from[1] - p.feet[1] - P.height * 0.88, from[2] - p.feet[2]) > 2) return null; const feet = rewind(o, Math.max(seen, room.time - beat.back)), d = strike(from, way, feet, P.radius + 0.12, P.height + 0.1); if (d === null || d > max) return null;
    const wall = world?.ray(from, way, d, true); if (wall && wall.distance < d - 0.3) return null; return { p: o, distance: d, head: from[1] + way[1] * d > feet[1] + P.height * 0.78 };
  }
  guard('start', () => rules.start?.(room)); return room;
}
