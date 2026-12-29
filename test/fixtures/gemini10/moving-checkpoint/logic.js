// Tracks checkpoint activation count for verification assertions.
export function tick(sim) {
  const v = sim.state.vars;
  if (v.cpReached === undefined) v.cpReached = 0;
  if (!v.cpReached && sim.events.some((e) => e.type === 'checkpoint' && e.id === 'cp1')) {
    v.cpReached = 1;
  }
}

export function hash(sim, put) {
  put(sim.state.vars.cpReached ?? 0);
}
