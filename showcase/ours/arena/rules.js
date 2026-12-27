// The rules of both levels. All state in sim.state.vars, so a restart resets it.
const SHOT = 12, REACH = 1.6, SECOND = 60, LIVES = 3;
export function make({ waves, spots, look, save }) {
  const total = waves.reduce((a, b) => a + b, 0);
  const clock = (f) => (f / 60).toFixed(1) + ' 秒';
  function hud(sim) {
    const v = sim.state.vars, best = sim.save[save];
    sim.state.bars = { '生命': [v.hp, 100] };
    sim.state.hud = `敌人 ${v.left} / ${total}　第 ${Math.max(1, v.wave)} / ${waves.length} 波　最佳 ${best ? clock(best) : '—'}`;
  }
  function start(sim) {
    Object.assign(sim.state.vars, { hp: 100, left: total, wave: 0, next: 60, cool: 0, t: 0, foes: {}, shots: 0, hits: 0, hurt: 0, last: null, over: '' });
    hud(sim);
  }
  // Who finds the place in front taken walks around to a free side instead of queueing.
  function surround(sim, v, id, f, p, q, near) {
    const x = q[0] - p[0], z = q[2] - p[2], d = Math.hypot(x, z); let goal = 'player';
    if (!near && d < 3.4) for (const o of Object.keys(v.foes)) {
      const b = o !== id && sim.position(o); if (!b || Math.hypot(b[0] - p[0], b[2] - p[2]) >= d || Math.hypot(b[0] - q[0], b[2] - q[2]) > 1.3) continue;
      const side = x * (b[2] - q[2]) - z * (b[0] - q[0]) > 0 ? -1 : 1, a = Math.atan2(z, x) + side * 0.9, r = Math.max(1.2, d - 0.5);
      goal = [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r]; break;
    }
    sim.walk(id, goal, { speed: f.speed, stop: goal === 'player' ? 1.3 : 0.15 });
  }
  function tick(sim, input) {
    const v = sim.state.vars;
    if (v.over) return;
    v.t++; if (v.cool > 0) v.cool--;
    const ids = Object.keys(v.foes);
    // waves: the next one comes when the last one is beaten
    if (!ids.length && v.wave < waves.length && --v.next <= 0) {
      for (let i = 0; i < waves[v.wave]; i++) {
        const kind = look[(i + v.wave) % look.length];
        const id = sim.spawn({ kind: 'walker', color: kind.color, height: 1.75 * kind.size, radius: 0.35, speed: kind.speed, at: spots[i % spots.length], yaw: 0 });
        sim.things.get(id).figure = kind.figure; // spawn() of this engine version refuses own figures
        v.foes[id] = { hp: LIVES, wait: 24, speed: kind.speed };
        sim.walk(id, 'player', { speed: kind.speed, stop: 1.3 }); sim.bar(id, 1);
      }
      v.wave++; v.next = 100; sim.emit('wave'); sim.say(`第 ${v.wave} 波`);
    }
    // the gun: instant, along the crosshair
    if (input.action && !v.cool) {
      v.cool = SHOT; v.shots++; sim.act('player', 'shoot'); sim.emit('shot');
      const e = sim.eye, a = sim.aim, seen = sim.look(70), foe = seen && v.foes[seen.id], d = seen ? seen.distance : 70;
      v.last = { at: [e[0] + a[0] * d, e[1] + a[1] * d, e[2] + a[2] * d], foe: !!foe, wall: !!seen && !foe, n: v.shots };
      if (foe) {
        v.hits++; foe.hp--; foe.wait = Math.max(foe.wait, 24); sim.emit('hit', seen.id);
        const l = Math.hypot(a[0], a[2]) || 1; sim.push(seen.id, [a[0] / l * 5, 1.5, a[2] / l * 5]);
        if (foe.hp > 0) sim.bar(seen.id, foe.hp / LIVES);
        else { sim.bar(seen.id, null); sim.remove(seen.id); delete v.foes[seen.id]; v.left--; sim.emit('down', seen.id); }
      }
    }
    // blows: once per second within reach
    const p = sim.player.feet;
    for (const id of Object.keys(v.foes)) {
      const f = v.foes[id], q = sim.position(id); if (!q) continue;
      const near = Math.hypot(q[0] - p[0], q[2] - p[2]) <= REACH && Math.abs(q[1] - p[1]) < 2.2;
      if ((v.t + Object.keys(v.foes).indexOf(id) * 5) % 20 === 0) surround(sim, v, id, f, p, q, near);
      if (v.t % 90 === 0) { // whoever hangs on a corner gets a push to the side
        const o = f.was, d = Math.hypot(q[0] - p[0], q[2] - p[2]); f.was = q;
        if (o && d > 2.6 && Math.hypot(q[0] - o[0], q[2] - o[2]) < 0.3) { v.freed = (v.freed ?? 0) + 1; const a = v.freed * 2.4; sim.push(id, [Math.cos(a) * 5, 2, Math.sin(a) * 5]); }
      }
      if (f.wait > 0 && (near || f.wait > 24)) f.wait--;
      if (near && f.wait === 16) sim.act(id, 'attack');
      if (near && f.wait <= 0) { f.wait = SECOND; v.hp = Math.max(0, v.hp - 10); v.hurt = v.t; sim.emit('hurt', id); }
    }
    hud(sim);
    if (v.hp <= 0) { v.over = 'lost'; for (const id of Object.keys(v.foes)) sim.bar(id, null); sim.lose(`庭院失守了——还剩 ${v.left} 个敌人`); return; }
    if (!v.left) {
      v.over = 'won'; const old = sim.save[save], best = !old || v.t < old;
      if (best) sim.save[save] = v.t;
      hud(sim); sim.win(`守住了！用时 ${clock(v.t)}　${best ? '新纪录！' : '最佳 ' + clock(old)}`);
    }
  }
  return { start, tick };
}
