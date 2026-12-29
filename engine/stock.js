// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Draws every thing without a skin or model: boxes, balls, capsules, and what has a "finish" or "picture". Each kind has a shelf with places; things that come and go only take and free places.
import * as THREE from 'three/webgpu';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { boxMaterial, boxRow } from './boxes.js';
import { pile, row, shelfLife } from './crowd.js';

const CELLS = [24, 48, 96], MANY = 150;
/** env: { stage, paint(): finish.js, once a scene needs it, pics(): file -> texture, cover(material): weather on it, shown(thing) } */
export function createStock({ stage, paint, pics, cover, shown }) {
  const solid = new THREE.MeshStandardMaterial({ roughness: 0.62 }), slab = boxMaterial(), geos = new Map(), shelves = new Map(), all = new Map(), o = new THREE.Object3D(), col = new THREE.Color(); let lit = null, was = null, seen = -1, framed = new Map(), hung = null;
  /** Balls of all sizes share one shape, except where a pattern is measured on it. */
  const round = (t) => t.sphere && !t.finish && !t.picture;
  const shape = (t) => [t.box, round(t) ? 'ball' : t.sphere, t.capsule].join('|'), geometry = (t) => { const key = shape(t); if (!geos.has(key)) geos.set(key, t.box ? new RoundedBoxGeometry(...t.box, 2, Math.min(0.06, Math.min(...t.box) * 0.2)) : t.sphere ? new THREE.SphereGeometry(round(t) ? 1 : t.sphere, 28, 18) : new THREE.CapsuleGeometry(t.capsule[0], Math.max(0.01, t.capsule[1] - 2 * t.capsule[0]), 8, 20)); return geos.get(key); };
  /** The material of its own that a thing asks for with "finish" or "picture"; the same one for the same wish. */
  const own = (t) => { if (t.finish) { if (paint()) return paint().finish(t.finish, t.color); if (!own.told) { own.told = true; console.warn(`"${t.id}": "finish" needs the part for materials, which this page did not load (nothing in the scene or its rules uses one): drawn plain. Give the scene rules (logic) or a thing with a finish.`); } return null; } /* a call from outside (MCP, the console) must not stop the page */ if (!t.picture) return null; if (hung !== pics()) { framed = new Map(); hung = pics(); } const free = t.mass > 0 || !!t.move || !!t.yaw, key = JSON.stringify([t.picture, t.color, free]); if (!framed.has(key)) framed.set(key, paint().pictured(t.picture, t.color, pics(), free)); return framed.get(key); };
  const live = (t) => t.mass > 0 || !!t.move, seeThrough = (m) => m.transparent || m.transmission;
  /** One draw call holds shapes alike only: all with an index or none, the same attributes (a rounded box has no index, a ball has one). */
  const form = (g) => `${!!g.index}|${Object.keys(g.attributes).sort()}`;
  /** Which shelf a thing belongs on, and how to make it. */
  const shelfOf = (t, cell) => {
    const m = own(t); if (!m && t.box) return [`box|${!!t.glow}|${cell}`, () => { const { room, bounds } = plan.get(cell) ?? {}; return boxRow(t.glow ? (lit ??= boxMaterial(true)) : slab, room, bounds); }];
    if (m) return [`own|${m.uuid}|${seeThrough(m) ? [t.box, t.sphere, t.capsule].join('|') : form(geometry(t))}`, () => { cover(m); const p = pile([geometry(t)], m); p.drop(p.slot[0]); p.mesh.castShadow = !(m.transmission || m.blending === THREE.AdditiveBlending); p.mesh.receiveShadow = true; return p; }];
    return [['row', round(t) ? 'ball' : [t.sphere, t.capsule].join('|'), t.glow && [t.glow, t.color]].join('|'), () => { const r = row(geometry(t), t.glow ? new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: t.color, emissiveIntensity: t.glow }) : solid); r.mesh.castShadow = r.mesh.receiveShadow = true; return r; }];
  };
  const plan = new Map();
  /** Still boxes of the first scene, by area: a shelf out of view costs nothing. */
  const survey = (list) => { plan.clear(); const still = list.filter((t) => t.box && !live(t) && !t.finish && !t.picture), cells = new Map(); if (still.length <= MANY && still.length) { for (const t of still) cells.set(t, 'all'); } else { const at = (t, c) => `${Math.round(t.at[0] / c)},${Math.round(t.at[2] / c)}`, cell = CELLS.find((c) => still.length / new Set(still.map((t) => at(t, c))).size > 24) ?? CELLS.at(-1); /* thinly spread: larger areas */ for (const t of still) cells.set(t, Math.max(...t.box) < cell * 2 ? at(t, cell) : 'big'); }
    const lots = new Map(); for (const [t, k] of cells) { const key = `${k}|${!!t.glow}`; cells.set(t, key); lots.has(key) ? lots.get(key).push(t) : lots.set(key, [t]); }
    for (const [key, l] of lots) { const b = new THREE.Box3(), p = new THREE.Vector3(); for (const t of l) { const r = Math.hypot(...t.box) / 2; b.expandByPoint(p.set(t.at[0] - r, t.at[1] - r, t.at[2] - r)).expandByPoint(p.set(t.at[0] + r, t.at[1] + r, t.at[2] + r)); } plan.set(key, { room: l.length, bounds: b.getBoundingSphere(new THREE.Sphere()) }); } return cells; };
  /** Sizes and shelves that nobody uses any more are cleared away, the oldest first. */
  const sizes = shelfLife(24, (k) => { geos.get(k)?.dispose(); geos.delete(k); }), used = shelfLife(12, (k) => { shelves.get(k)?.free(); shelves.delete(k); });
  const take = (t, cell = '') => { const [key, make] = shelfOf(t, cell); if (!shelves.has(key)) { const s = make(); shelves.set(key, s); stage.add(s.mesh); } const s = shelves.get(key), m = own(t), box = t.box && !m, i = s.add(box ? t : m ? geometry(t) : undefined); if (s.tint) s.tint(i, col.set(t.color)); used.take(key); const size = box ? null : shape(t); if (size) sizes.take(size); all.set(t.id, { t, s, i, key, size, box, cell, color: t.color, finish: t.finish, alive: true, fresh: true }); };
  const give = (id) => { const e = all.get(id); e.s.drop(e.i); all.delete(id); used.give(e.key); if (e.size) sizes.give(e.size); };
  /** The same thing as before a restart? Then it keeps its place. */
  const same = (e, t) => e.color === t.color && e.finish === t.finish && (e.t === t || e.t.box === t.box && e.t.sphere === t.sphere && e.t.capsule === t.capsule && e.t.at === t.at && e.t.glow === t.glow && e.t.picture === t.picture && e.t.mass === t.mass && e.t.move === t.move && e.t.yaw === t.yaw);
  const refresh = (sim) => { const list = [], cells = shelves.size ? null : survey([...sim.things.values()].filter(shown));
    for (const t of sim.things.values()) if (shown(t)) { const e = all.get(t.id); if (e && same(e, t)) { if (e.t !== t) { e.t = t; e.fresh = true; } } else list.push(t); }
    for (const t of list) if (all.has(t.id)) give(t.id); for (const id of [...all.keys()]) { const t = sim.things.get(id); if (!t || !shown(t)) give(id); }
    for (const t of list) take(t, cells?.get(t)); };
  return { solid, slab,
    /** place(thing) -> [position, turn] of this moment. */
    tick(sim, place) {
      if (sim !== was || sim.changes !== seen) { refresh(sim); was = sim; seen = sim.changes; } const touched = new Set();
      for (const e of all.values()) { const { t, s, i } = e; if (!e.fresh && e.alive === t.alive && !live(t)) continue; const [p, q] = place(t); e.fresh = false; e.alive = t.alive; if (e.box) s.put(i, p, q, t.alive); else { o.position.copy(p); o.quaternion.copy(q); o.scale.setScalar(!t.alive ? 0 : round(t) ? t.sphere : 1); o.updateMatrix(); s.put(i, o.matrix); } touched.add(s); }
      for (const s of touched) s.done(); },
    /** Areas that lie wholly in the haze are left out. */
    near(eye, reach) { for (const [key, s] of shelves) { const b = key.startsWith('box|') && s.mesh.geometry.boundingSphere; if (b && b.radius > 0) s.mesh.visible = b.center.distanceTo(eye) - b.radius < reach; } },
    clear() { for (const s of shelves.values()) s.free(); shelves.clear(); all.clear(); used.clear(); sizes.clear(); was = null; },
  };
}
