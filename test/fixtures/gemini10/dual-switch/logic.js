// Dual-switch door logic: BOTH swA and swB must be triggered to open the door.
export function tick(sim) {
  const v = sim.state.vars;
  if (v.swA === undefined) {
    v.swA = 0;
    v.swB = 0;
    v.doorOpen = 0;
  }
  const [fx, , fz] = sim.player.feet;
  const near = (id) => {
    const p = sim.position(id);
    return p && Math.hypot(fx - p[0], fz - p[2]) < 1.35;
  };
  if (!v.swA && near('swA')) {
    v.swA = 1;
    sim.paint('swA', '#43b56b');
    sim.say('switch-a-on', 'swA');
  }
  if (!v.swB && near('swB')) {
    v.swB = 1;
    sim.paint('swB', '#43b56b');
    sim.say('switch-b-on', 'swB');
  }
  if (!v.doorOpen && v.swA === 1 && v.swB === 1) {
    v.doorOpen = 1;
    sim.despawn('door');
    sim.say('door-opened', 'door');
  }
  sim.state.hud = `开关 ${v.swA + v.swB}/2`;
}

export function hash(sim, put) {
  const v = sim.state.vars;
  put(v.swA ?? 0);
  put(v.swB ?? 0);
  put(v.doorOpen ?? 0);
}
