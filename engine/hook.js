// The rope that holds the player: grappling hook, swinging, pulling oneself up. The player is no rigid body, so no joint of the physics can hold them: this works on their speed.
import { turn, back } from './joints.js';
const DT = 1 / 60, FIELDS = ['length', 'pull', 'draw'], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], long = (a) => Math.sqrt(dot(a, a)), P3 = (v) => [v.x, v.y, v.z], place = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
export function createHook({ things, player, hand, emit }) {
  let h = null; const say = (m) => { throw new Error(`player.hook: ${m}`); };
  const api = {
    /** The rope there is now, or null. */ get now() { return h; },
    /** Let go on the last hook: the player flies on with their speed instead of stopping in the air, until they land. */ thrown: false,
    on(to, o = {}) {
      if (to === null || to === undefined) return false; // look() and ray() found nothing: nothing to hold on to
      for (const k of Object.keys(o)) if (!FIELDS.includes(k)) say(`unknown field "${k}". It knows ${FIELDS.join(', ')}.`); for (const k of ['length', 'pull']) if (o[k] !== undefined && !(Number.isFinite(o[k]) && o[k] > 0)) say(`"${k}" must be a number above 0.`); if (!player.walk) say('needs a player who walks ("walk": false is set).');
      const at = place(to) ? to : typeof to === 'object' && place(to.at) ? to.at : null, id = typeof to === 'string' ? to : Array.isArray(to) ? null : to.id, t = things.get(id); if (!at && !t?.alive) say(typeof to === 'string' ? `nothing is called "${to}".` : 'needs a place [x, y, z], an id, or what sim.look() or sim.ray() found.');
      const p = t && P3(t.body.translation()), c = at ? [...at] : p, tip = hand(), gap = Math.max(0.01, long(tip.map((v, i) => v - c[i]))), min = o.length ?? (o.pull ? Math.min(1.5, gap) : gap), again = h && h.id === (t?.id ?? null) && (t || String(h.place) === String(c));
      h = { how: 'rope', id: t?.id ?? null, body: t?.body, place: c, local: t ? turn(back(t.body.rotation()), c.map((v, i) => v - p[i])) : null, length: Math.max(min, gap), min, pull: o.pull ?? 10, rate: again ? h.rate : 0, was: c, n: again ? h.n : null, taut: !!again && h.taut, draw: o.draw ?? '#6b4f35' }; api.thrown = false; if (!again) emit('hook', h.id, { at: c.map((v) => +v.toFixed(3)) }); return true;
    },
    off(why = 'let go', fly = true) { api.thrown = fly && (!!h || api.thrown); if (!h) return false; const { id } = h; h = null; emit('unhook', id, { why }); return true; },
    /** Where it is tied. pose: of a body, for drawing between two steps. */
    spot(pose = (b) => [b.translation(), b.rotation()]) { if (!h.body) return h.place; const [p, q] = pose(h.body), v = turn(q, h.local); return [p.x + v[0], p.y + v[1], p.z + v[2]]; },
    /** First in a step: the rope has turned since the last one, and the speed turns with it. Only cutting off what points outwards would eat up a swing within a minute. */
    carry(vel) {
      if (!h) return; const t = h.id !== null && things.get(h.id); if (h.id !== null && (!t?.alive || t.body !== h.body)) { api.off('gone'); return; }
      const c = api.spot(), tip = hand(), r = tip.map((v, i) => v - c[i]), l = h.gap = long(r) || 1, n = r.map((v) => v / l); h.v = c.map((v, i) => (v - h.was[i]) / DT); h.was = c; h.dir = n; if (l > h.length + 3) { api.off('torn'); return; } // caught behind a wall, or the other end was moved away
      if (h.n) { const k = cross(h.n, n), s = dot(h.n, n); if (s > 0) { const u = vel.map((v, i) => v - h.v[i]), a = cross(k, u), b = cross(k, a); for (let i = 0; i < 3; i++) vel[i] = u[i] + a[i] + b[i] / (1 + s) + h.v[i]; } }
    },
    /** Takes from the speed what the rope does not allow; returns the way of this step. */
    hold(vel, grounded) {
      const way = () => vel.map((v) => v * DT); if (!h) return way(); const { dir: n, v } = h, old = h.length; if (old > h.min) { const soft = (old - h.min) * 6 + 1; h.rate = Math.min(h.pull, h.rate + h.pull * DT * 5, soft); if (soft < h.pull && !grounded) { const over = dot(v, n) - dot(vel, n) - soft; if (over > 0) for (let i = 0; i < 3; i++) vel[i] += n[i] * over; } /* the last stretch gently, or the player would fly past the end of the rope */ h.length = Math.max(h.min, Math.min(old - h.rate * DT, h.gap)); } /* slack is taken in at once */ else h.rate = 0;
      const tip = hand(), reel = Math.min(h.rate, (old - h.length) / DT), left = () => vel.map((x, i) => tip[i] + x * DT - h.was[i] - v[i] * DT), L = h.length; h.n = null; h.taut = false; if (long(left()) <= L) return way(); h.taut = true;
      const high = tip[1] - h.was[1]; if (grounded && !reel && v[1] <= 0 && Math.abs(high) < L) { // standing on the ground the rope is a leash: it stops, it does not lift
        const f = Math.sqrt(n[0] ** 2 + n[2] ** 2) || 1, x = n[0] / f, z = n[2] / f, out = (vel[0] - v[0]) * x + (vel[2] - v[2]) * z; if (out > 0) { vel[0] -= x * out; vel[2] -= z * out; } const d = left(), l = Math.sqrt(d[0] ** 2 + d[2] ** 2) || 1, over = Math.min(0.3, Math.max(0, l - Math.sqrt(L * L - high * high))); return [vel[0] * DT - d[0] / l * over, vel[1] * DT, vel[2] * DT - d[2] / l * over];
      }
      const out = dot(vel, n) - dot(v, n) + reel; if (out > 0) for (let i = 0; i < 3; i++) vel[i] -= n[i] * out; h.n = n; const d = left(), l = long(d) || 1, over = Math.min(0.3, Math.max(0, l - L)); return vel.map((x, i) => x * DT - d[i] / l * over);
    },
  };
  return api;
}
