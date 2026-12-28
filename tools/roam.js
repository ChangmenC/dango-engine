// A player who tries everything: walks to whatever can be reached, jumps over gaps, presses every key, bumps into corners. Finds what nobody thought of testing.
const r1 = (v) => Math.round(v), spot = (p) => `[${p.map(r1).join(', ')}]`;
const dice = (seed) => { let s = seed * 7919 + 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

export function roam(first, { minutes = 1, runs = 6 } = {}) {
  const frames = Math.round(minutes * 3600), things = [...first.things.values()], wanted = new Map(things.filter((t) => (!first.areas || t.kind === 'goal') && ['coin', 'goal', 'checkpoint', 'trigger'].includes(t.kind)).map((t) => [t.id, { kind: t.kind, times: 0 }])), falls = new Map(), traps = new Map(), errors = new Map(), notes = [], wins = [], keys = Object.keys(first.scene.keys ?? {});
  let slow = null, grown = null; const add = (map, key, by) => map.set(key, [...(map.get(key) ?? []), by]);
  for (let run = 0; run < runs; run++) {
    const sim = first.again(), rnd = dice(run + 1), tried = new Map(); let target = null, way = [], think = 0, seen = 0, from = [...sim.player.feet], since = 0, held = null, early = 0, late = 0, count0 = 0, asked = 0, quiet = 0;
    const choose = () => { const p = sim.player.feet, left = [...wanted.keys()].filter((id) => sim.things.get(id)?.alive && (tried.get(id) ?? 0) < 3 && !(run % 2 && sim.things.get(id).kind === 'goal' && tried.size < 4)); if (left.length && rnd() < 0.8) { left.sort((a, b) => Math.hypot(...sim.position(a).map((v, i) => v - p[i])) - Math.hypot(...sim.position(b).map((v, i) => v - p[i]))); target = left[Math.floor(rnd() * Math.min(3, left.length))]; tried.set(target, (tried.get(target) ?? 0) + 1); way = null; } else { target = null; const a = rnd() * 6.283; way = [[p[0] + Math.sin(a) * 12, p[1], p[2] + Math.cos(a) * 12]]; } think = 240 + Math.floor(rnd() * 240); };
    try {
      for (let f = 0; f < frames && sim.state.status === 'playing'; f++) {
        const w = sim.state.panel; if (w && !w.live) { const ok = w.options.map((o, i) => (o.off ? -1 : i + 1)).filter((n) => n > 0); if (w.close || !w.options.length) ok.push(0); asked++; if (asked > 100) { traps.set(`the window "${w.title ?? w.text[0]}" opens again and again`, [run]); break; } sim.step({ choose: w.close && asked > 12 ? 0 : ok[Math.floor(rnd() * ok.length)] }); if (!sim.state.panel) { quiet = f + 90; } continue; } if (f > quiet) asked = 0;
        const p = sim.player.feet; if (think-- <= 0 || target && !sim.things.get(target)?.alive) { choose(); held = null; }
        if (target && f % 60 === 0) { const at = sim.position(target); if (at) { let w = null; try { w = sim.path('player', [at[0], p[1], at[2]]); } catch { /* no ground to walk on here */ } way = w ?? [at]; } } while (way?.length > 1 && Math.hypot(way[0][0] - p[0], way[0][2] - p[2]) < 0.4) way.shift();
        const to = way?.[0] ?? p, dx = to[0] - p[0], dz = to[2] - p[2], l = Math.hypot(dx, dz) || 1, i = { x: dx / l, z: dz / l, jump: false, action: rnd() < 0.02 }; if (held) { i.x = held[0]; i.z = held[1]; }
        const gap = sim.player.grounded && !sim.ray([p[0] + i.x * 0.7, p[1] + 0.3, p[2] + i.z * 0.7], [0, -1, 0], 2.5), spikes = sim.player.grounded && [...sim.things.values()].some((t) => t.kind === 'hazard' && t.alive && t.box && (() => { const h = sim.position(t.id); return Math.abs(p[1] - h[1]) < t.box[1] / 2 + 0.8 && Math.abs(p[0] + i.x * 0.9 - h[0]) < t.box[0] / 2 + 0.4 && Math.abs(p[2] + i.z * 0.9 - h[2]) < t.box[2] / 2 + 0.4; })()), wall = sim.player.grounded && sim.ray([p[0], p[1] + 0.45, p[2]], [i.x, 0, i.z], 0.7); i.jump = !!gap || !!wall || spikes || !sim.player.grounded && (sim.player.velocity[1] > 0) || rnd() < 0.004; for (const k of keys) if (rnd() < 0.01) i[k] = true;
        if (sim.scene.camera.first) { i.aim = [i.x, 0, i.z]; }
        const t = performance.now(); sim.step(i); const ms = performance.now() - t; if (f > 60 && f < 660) early += ms; if (f >= frames - 600) late += ms; if (f === 600) count0 = sim.things.size;
        for (; seen < sim.events.length; seen++) { const e = sim.events[seen]; if (e.id && wanted.has(e.id)) wanted.get(e.id).times++; if (e.type === 'died' && !/^roam/.test(e.id ?? '')) add(falls, `${e.reason ?? e.id ?? 'died'} near ${spot((e.at ?? p).map((v) => Math.round(v / 2) * 2))}`, run); }
        if (Math.hypot(p[0] - from[0], sim.player.grounded ? p[1] - from[1] : 0 /* jumping on the spot leads nowhere */, p[2] - from[2]) > 1) { from = [...p]; since = f; } else if (f - since > 90 && (f - since) % 45 === 0) { const a = Math.floor(rnd() * 8) * Math.PI / 4; held = [Math.sin(a), Math.cos(a)]; if (f - since > 900 && !sim.driving) { add(traps, `near ${spot(from)}${sim.player.ground ? ` on ${sim.player.ground}` : ''}`, run); sim.player.die('roam: stuck'); since = f; } }
        for (const v of [...p, ...sim.player.velocity]) if (!Number.isFinite(v)) throw new Error('the player is nowhere (NaN)');
      }
      if (sim.state.status === 'won') wins.push(sim.state.frame / 60); else if (sim.state.frame >= frames - 1 && frames > 1800) { if (late > early * 2.5 && late / 600 > 1 && (!slow || late / early > slow)) slow = late / early; if (count0 && sim.things.size > count0 * 2 + 20) grown = `${count0} -> ${sim.things.size}`; }
    } catch (e) { errors.set(e.message, { e, run, frame: sim.state.frame }); }
    sim.world.free();
  }
  const list = (map) => [...map].sort((a, b) => b[1].length - a[1].length).slice(0, 6), out = [];
  for (const [m, { e, run, frame }] of errors) out.push({ bad: true, text: `ERROR ${m}`, e, more: `(run ${run + 1}, frame ${frame})` });
  for (const [k, l] of list(traps)) out.push({ bad: true, text: `STUCK ${k}: could not get out for 15 s (${l.length}x)` }); for (const [k, l] of list(falls)) out.push({ text: `died: ${k} (${l.length}x)` });
  const never = [...wanted].filter(([, w]) => !w.times), by = (k) => never.filter(([, w]) => w.kind === k).map(([id]) => id); for (const k of ['goal', 'coin', 'checkpoint', 'trigger']) { const l = by(k), all = [...wanted.values()].filter((w) => w.kind === k).length; if (l.length) out.push({ text: `never reached: ${l.length} of ${all} ${k}s: ${l.slice(0, 8).join(', ')}${l.length > 8 ? ' ...' : ''}` }); }
  if (slow) out.push({ bad: true, text: `SLOWER AND SLOWER: a step takes ${slow.toFixed(1)} times as long at the end as at the beginning` }); if (grown) out.push({ bad: true, text: `MORE AND MORE THINGS: ${grown}. Remove what is no longer needed (sim.remove, sim.despawn).` });
  out.push({ text: `${runs} runs of up to ${minutes} min: won ${wins.length}${wins.length ? ` (after ${wins.map((s) => `${s.toFixed(0)} s`).join(', ')})` : ''}. A simple player: what it does not reach may still be possible, what it finds broken is broken.` }); return out;
}
