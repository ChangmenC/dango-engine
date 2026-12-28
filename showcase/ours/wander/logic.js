// One square of the world. a.x, a.z: which one (0, 0 is the start); a.rnd(): the same numbers for the same square every time.
export function area(sim, a) {
  const wood = Math.sin(a.x * 0.9 + a.z * 0.35) + Math.cos(a.z * 0.7 - a.x * 0.2), far = Math.hypot(a.x, a.z), list = [
    { id: 'pine', kind: 'decor', model: 'pine', scatter: wood > 0.4 ? 34 : 4, solid: true }, { id: 'oak', kind: 'decor', model: 'oak', scatter: wood < -0.3 ? 9 : 2, solid: true },
    { id: 'bush', kind: 'decor', model: 'bush', scatter: 5 }, { id: 'rock', kind: 'decor', model: 'rock', scatter: 3 }, { id: 'flower', kind: 'decor', model: 'flower', scatter: wood < -0.3 ? 60 : 14, color: ['#ff8fb3', '#ffd34d', '#ffffff', '#9fb7ff'] }];
  if (far && a.rnd() < 0.14) { const x = a.rnd(-12, 12), z = a.rnd(-12, 12); list.push({ id: 'cabin', kind: 'decor', model: 'cabin', at: [x, z], yaw: a.rnd(0, 360), scale: 1.2 }, { id: 'lamp', kind: 'decor', model: 'lamp', at: [x + 5, z + 3] }, { id: 'crate', box: [0.9, 0.9, 0.9], skin: 'crate', mass: 15, at: [x - 5, z + 3] }, { id: 'keeper', kind: 'walker', at: [x + 4, z + 6], color: '#2f7fd6', speed: 1.6 }); }
  if (a.rnd() < 0.5) list.push({ id: 'coin', kind: 'coin', scatter: 1 });
  return list;
}
export function tick(sim) {
  const [x, , z] = sim.player.feet; sim.state.hud = `离家 ${Math.round(Math.hypot(x, z))} 米`;
  if (sim.state.frame % 30 === 0) for (const t of sim.walkers) if (Math.hypot(...[0, 2].map((i) => sim.position(t.id)[i] - sim.player.feet[i])) < 7) sim.walk(t.id, 'player', { stop: 2.5 });
}
