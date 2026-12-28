// One run through the village; every few steps the world turns into another one. Nothing reloads, nobody stops. Keys 1 to 9 do it by hand.
const WAY = [[9, 'sunset', 1.8], [21, 'rain', 2], [36, 'snow', 2], [49, ['snow', 'ink'], 1.1], [59, 'pixel', 0.9], [68, 'comic', 0.9], [77, ['sunset', 'oil'], 1], [87, ['rain', 'noir'], 1], [98, 'day', 1.6]], BY_HAND = ['day', 'sunset', 'rain', 'snow', 'ink', 'pixel', 'comic', 'oil', 'sketch'];
export function start(sim) { sim.state.vars.next = 0; }
export function tick(sim) {
  const v = sim.state.vars, [x] = sim.player.feet, turn = WAY[v.next];
  if (turn && x > turn[0]) { v.next++; sim.mood(turn[1], turn[2]); }
  BY_HAND.forEach((name, i) => { if (sim.tapped(`k${i + 1}`)) { v.next = WAY.length; sim.mood(name); } });
}
