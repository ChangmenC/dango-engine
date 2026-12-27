export function start(sim) { sim.state.vars.hits = 0; for (const id of sim.ids('foe')) sim.walk(id, 'player', { speed: 1 }); }
export function tick(sim) { if (sim.pressed) { const hit = sim.look(50); if (hit && hit.id.startsWith('foe')) { sim.remove(hit.id); sim.state.vars.hits++; } } sim.state.hud = `命中 ${sim.state.vars.hits}`; }
