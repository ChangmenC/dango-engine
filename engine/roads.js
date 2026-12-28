// Roads, rails and rivers without an end ("endless": true on a strip): only the pieces around the player are there, for physics and for the picture. A piece ends exactly where
// the next one begins, and always after whole dashes and whole colours, so nobody can tell where that is. Which pieces there are depends only on where the player is.
import { curveOf, sweep } from './curve.js';
import { bounds } from './glb.js';
const PIECE = 60, NEAR = 80;
export function createRoads({ scene, world, RAPIER, byCollider, part }) {
  const all = scene.strips.filter((s) => !s.hidden && curveOf(scene, s.id).endless); if (!all.length) return null; const view = scene.look.view, live = new Map(), here = new Map(); let version = 0;
  const list = all.map((s) => { const c = curveOf(scene, s.id), beat = s.dash ? s.dash[0] + s.dash[1] : s.every ? s.every * s.color.length : PIECE; return { s, c, path: s.along ?? s.id, long: beat * Math.ceil(PIECE / beat - 1e-9), reach: (view + PIECE) * c.winding }; });
  const make = (l, m) => {
    const { s, c, long } = l, g = sweep(c, { ...s, from: m * long, to: (m + 1) * long }), b = bounds(g.positions), a = { s, m, l, at: b.center, positions: new Float32Array(g.positions.map((v, i) => v - b.center[i % 3])), normals: g.normals, indices: g.indices, tones: g.tones, collider: null }; live.set(`${s.id}|${m}`, a); version++;
    if (s.solid) { a.collider = world.createCollider(RAPIER.ColliderDesc.trimesh(a.positions, new Uint32Array(a.indices)).setTranslation(...b.center).setFriction(s.friction).setRestitution(s.bounce).setActiveCollisionTypes(RAPIER.ActiveCollisionTypes.ALL)); byCollider.set(a.collider.handle, s.id); a.box = [b.center[0] - b.size[0] / 2, b.center[2] - b.size[2] / 2, b.center[0] + b.size[0] / 2, b.center[2] + b.size[2] / 2]; part(a.box); }
  };
  const clear = (key, a) => { live.delete(key); version++; if (a.collider) { byCollider.delete(a.collider.handle); world.removeCollider(a.collider, false); part(a.box); } };
  const off = (l, m, s) => Math.max(0, m * l.long - s, s - (m + 1) * l.long); // metres of road between a piece and the player
  return { live, get version() { return version; },
    /** One new piece in a step, but never without road close by; `whole`: all of them, at the start. */
    step(feet, whole = false) {
      for (const { path, c } of list) { const old = here.get(path); if (old?.at === feet) continue; let n = old && c.near(feet, old.s, 20); if (!n || n.distance > old.distance + 20) n = c.near(feet); n.at = feet; here.set(path, n); }
      let best = null, far = Infinity; for (const l of list) { const { s } = here.get(l.path); for (let m = Math.floor((s - l.reach) / l.long); m * l.long <= s + l.reach; m++) { if (live.has(`${l.s.id}|${m}`)) continue; const d = off(l, m, s); if (whole || d < NEAR) make(l, m); else if (d < far) { far = d; best = [l, m]; } } } if (best) return make(...best);
      for (const [key, a] of live) if (off(a.l, a.m, here.get(a.l.path).s) > a.l.reach + a.l.long * 1.5) return clear(key, a);
    } };
}
