// Game controllers. Loaded when the first one is touched. Left stick or cross: walk, A: jump, X or right trigger: action, Start: pause, right stick: turn the view, the other buttons: the game's own keys in their order.
const OWN = [1, 3, 5, 4, 6, 10, 11, 8], dead = (v) => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82);
export function gamepad(names, rotate, onPause) {
  const s = { x: 0, z: 0, jump: false, action: false, taps: new Set() }, was = {};
  const held = () => { const l = navigator.getGamepads(); return l.find((p) => p?.connected && p.mapping === 'standard') ?? l.find((p) => p?.connected); };
  s.rumble = (k, seconds) => { held()?.vibrationActuator?.playEffect?.('dual-rumble', { duration: seconds * 1000, strongMagnitude: k * k, weakMagnitude: k })?.catch?.(() => {}); };
  /** dt: seconds since the last look. */
  s.look = (dt) => {
    const g = held(); if (!g) { s.x = s.z = 0; s.jump = s.action = false; for (const n of names) s[n] = false; return; }
    const down = (i) => !!g.buttons[i]?.pressed, set = (n, on) => { if (on && !was[n]) s.taps.add(n); was[n] = s[n] = on; };
    s.x = dead(g.axes[0] ?? 0) || (down(15) ? 1 : 0) - (down(14) ? 1 : 0); s.z = dead(g.axes[1] ?? 0) || (down(13) ? 1 : 0) - (down(12) ? 1 : 0);
    set('jump', down(0)); set('action', down(2) || down(7)); names.forEach((n, i) => { if (OWN[i] !== undefined) set(n, down(OWN[i])); });
    const rx = dead(g.axes[2] ?? 0), ry = dead(g.axes[3] ?? 0); if (rotate && (rx || ry)) rotate(rx * Math.abs(rx) * dt * 460, ry * Math.abs(ry) * dt * 340);
    const p = down(9); if (p && !was.pause) onPause(); was.pause = p;
  };
  return s;
}
