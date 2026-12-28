// Laps on a looped strip, or the way along an open one: who is where, how far, in which order. Cutting corners does not count.
import { curveOf } from './curve.js';
const DT = 1 / 60;
export function createTrack({ scene, sim, runners }) {
  const { path, laps } = scene.track, c = curveOf(scene, path), all = c.length * (c.loop ? laps : 1), of = {};
  const begin = (p) => { const n = c.near(p); return { s: n.s, side: n.side, off: 0, progress: c.loop && n.s > c.length / 2 ? n.s - c.length : n.s, lap: 1, wrong: false, times: [], since: 0, done: 0, far: 0 }; };
  const goal = (r) => (r.done ? 1e9 - r.done : r.progress);
  return {
    of, order: [], length: c.length,
    step(frame) {
      const now = runners(); for (const [id, p, v, reach] of now) {
        const r = of[id] ??= begin(p); if (r.done) continue; const n = c.near(p, r.s, 18); let d = n.s - r.s; if (c.loop) d -= Math.round(d / c.length) * c.length;
        r.off = n.distance; r.side = n.side; if (n.distance > reach + 25) { r.wrong = true; continue; } /* far from the road: they have to come back to where they left it */ r.s = n.s; r.progress += d;
        const dir = c.at(n.s).dir, along = v[0] * dir[0] + v[2] * dir[2]; r.wrong = along < -1.5; const lap = c.loop ? Math.max(1, Math.min(laps, Math.floor(r.progress / c.length) + 1)) : 1;
        if (lap > r.lap || r.progress >= all) { const time = +((frame - r.since) * DT).toFixed(2); r.times.push(time); r.since = frame; r.lap = lap; if (r.progress >= all) r.done = frame; sim().emit(r.done ? 'finish' : 'lap', id, { lap: r.done ? laps : lap - 1, time }); }
      }
      this.order = Object.keys(of).filter((id) => now.some((x) => x[0] === id)).sort((a, b) => goal(of[b]) - goal(of[a])); for (const [k, id] of this.order.entries()) of[id].place = of[id].done ? of[id].place ?? k + 1 : k + 1;
    },
    /** The middle of the road where somebody was last: [place, yaw]. */
    back(id) { const p = c.at(of[id]?.s ?? 0, Math.max(-2, Math.min(2, of[id]?.side ?? 0))); return [p.at, p.yaw]; },
  };
}
