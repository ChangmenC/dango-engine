export function start(sim) { sim.walk('foe', 'player', { stop: 1.5 }); sim.state.bars = { HP: [80, 100] }; sim.state.vars.dash = 0; }
export function before(sim, input) { if (sim.tapped('dash')) { sim.state.vars.dash++; sim.push('player', [14 * sim.state.facing[0], 0, 14 * sim.state.facing[1]]); } return { ...input, z: 0 }; }
export function tick(sim) {
  if (sim.tapped('call')) sim.say('过来', 'player');
  for (const e of sim.events) if (e.frame === sim.state.frame && e.type === 'arrived' && e.id === 'foe') { sim.act('foe', 'attack'); sim.push('player', [-4, 5, 0]); sim.bar('foe', 0.5); }
  if (sim.state.frame === 900) sim.lose('time');
  if (sim.state.status === 'won') sim.save.best = Math.min(sim.save.best ?? 1e9, sim.state.frame);
}
export function hash(sim, put) { put(sim.state.vars.dash); }
