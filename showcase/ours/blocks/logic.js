const TOTAL = 30, NEED = 20, MAX_BALLS = 12, COOLDOWN = 18, SPEED = 20;
const COLORS = ['#33415c', '#7a3b69', '#1f6f78'];

export function start(sim) {
  const v = sim.state.vars;
  v.down = {};
  v.count = 0;
  v.balls = [];
  v.thrown = 0;
  v.nextShot = 0;
  v.won = false;
  v.home = {};
  for (const id of sim.ids('wall')) v.home[id] = sim.position(id);
  sim.state.hud = `倒下 0/${TOTAL}`;
}

export function tick(sim) {
  const v = sim.state.vars, now = sim.state.frame;

  if (sim.pressed && now >= v.nextShot) {
    v.nextShot = now + COOLDOWN;
    const [fx, fz] = sim.state.facing, p = sim.player.feet;
    while (v.balls.length >= MAX_BALLS) sim.despawn(v.balls.shift());
    v.balls.push(sim.spawn({
      sphere: 0.3, mass: 10, color: COLORS[v.thrown++ % COLORS.length],
      at: [p[0] + fx * 0.8, p[1] + 1.1, p[2] + fz * 0.8],
      velocity: [fx * SPEED, 1.5, fz * SPEED],
    }));
  }

  // Once knocked down, a cube stays counted. A cube that fell off the floor counts too.
  for (const id in v.home) {
    if (v.down[id]) continue;
    const a = v.home[id], b = sim.position(id);
    if (!b || Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) > 1) { v.down[id] = true; v.count++; }
  }
  sim.state.hud = `倒下 ${v.count}/${TOTAL}`;
  if (!v.won && v.count >= NEED) { v.won = true; sim.win(); }
}
