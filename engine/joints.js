// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// What hangs, swings, slides or is tied together: "join" on a thing, sim.join() while playing. Doors, pendulums, rope bridges, chains, springs, trailers.
export const HOWS = ['hinge', 'ball', 'rope', 'spring', 'slide', 'weld'], JOIN = ['how', 'to', 'at', 'toAt', 'axis', 'limits', 'motor', 'back', 'length', 'stiff', 'damp', 'draw', 'ends', 'touch'];
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite), A = (v) => [v.x, v.y, v.z], O = (a) => ({ x: a[0], y: a[1], z: a[2] }), RAD = Math.PI / 180;
/** One sentence about what is wrong, or null. */
export const wrongJoin = (j) => {
  if (!j || typeof j !== 'object') return `must be an object such as { "how": "hinge", "at": [-0.5, 0, 0] }.`; for (const k of Object.keys(j)) if (!JOIN.includes(k)) return `unknown field "${k}". It knows ${JOIN.join(', ')}.`;
  if (!HOWS.includes(j.how)) return `needs "how": ${HOWS.join(', ')}.`; for (const k of ['at', 'toAt', 'axis']) if (j[k] !== undefined && !vec(j[k])) return `"${k}" must be [x, y, z]${k === 'axis' ? '' : ', metres from the centre of the thing'}.`;
  if (j.axis && Math.hypot(...j.axis) < 1e-6) return '"axis" must point somewhere: [0, 1, 0] is up; [0, 0, 0] has no direction.'; if (j.motor !== undefined && !(['hinge', 'slide'].includes(j.how) && Number.isFinite(j.motor))) return '"motor" turns a hinge (degrees per second) or moves a slide (metres per second), a number.';
  if (j.to !== undefined && typeof j.to !== 'string' && !vec(j.to)) return '"to" is the id of another thing, "before" (the one before in a repeat) or a place [x, y, z].'; if ((j.how === 'rope' || j.how === 'spring') && j.to === undefined) return `a ${j.how} needs "to": an id or a place [x, y, z].`;
  if (j.limits !== undefined && !(Array.isArray(j.limits) && j.limits.length === 2 && j.limits[0] <= j.limits[1] && ['hinge', 'slide'].includes(j.how))) return '"limits" is [from, to] for a hinge (degrees) or a slide (metres), 0 = as it stands now.'; for (const k of ['length', 'stiff', 'damp', 'back']) if (j[k] !== undefined && !(j[k] >= 0)) return `"${k}" must be a number, 0 or more.`; return null;
};

export const turn = (q, v) => { const { x, y, z, w } = q, t = [2 * (y * v[2] - z * v[1]), 2 * (z * v[0] - x * v[2]), 2 * (x * v[1] - y * v[0])]; return [v[0] + w * t[0] + y * t[2] - z * t[1], v[1] + w * t[1] + z * t[0] - x * t[2], v[2] + w * t[2] + x * t[1] - y * t[0]]; };
export const back = (q) => ({ x: -q.x, y: -q.y, z: -q.z, w: q.w }); const mul = (a, b) => ({ w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z, x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w });

export function createJoints({ world, RAPIER, things }) {
  const list = []; const J = RAPIER.JointData;
  const cut = (j) => { list.splice(list.indexOf(j), 1); if (j.joint.isValid()) world.removeImpulseJoint(j.joint, true); if (j.fixed) world.removeRigidBody(j.fixed); };
  const api = {
    list,
    /** Joins a thing to another one, to a place or to the world where it is now. The same two again: replaced. */
    join(id, o) {
      const t = things.get(id), bad = wrongJoin(o), say = (m) => { throw new Error(`join "${id}": ${m}`); }; if (!t?.alive) say('there is no such thing.'); if (bad) say(bad); if (!(t.mass > 0)) say('needs "mass", or it cannot move.'); const place = Array.isArray(o.to), to = place || o.to === undefined ? null : things.get(o.to); if (typeof o.to === 'string' && !to?.alive) say(`"to" names "${o.to}", which is not there.`); if (to === t) say('cannot be joined to itself.');
      const old = list.filter((j) => j.id === id && j.to === (to?.id ?? null) && (to || String(j.place) === String(place && o.to))); /* the same two again: replaced, but only once the new one is sure to be made */
      const { how, axis = [0, 1, 0] } = o, loose = how === 'rope' || how === 'spring', b = t.body, qb = b.rotation(), pb = A(b.translation()), at = o.at ?? [0, 0, 0], W = turn(qb, at).map((v, i) => v + pb[i]); let a = to?.body, fixed = null;
      if (!a) { const p = loose ? o.to : W; a = fixed = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(...p).setRotation(qb)); } const qa = a.rotation(), pa = A(a.translation()), la = loose ? (to ? o.toAt ?? [0, 0, 0] : [0, 0, 0]) : turn(back(qa), W.map((v, i) => v - pa[i])), far = turn(qa, la).map((v, i) => v + pa[i]), gap = Math.hypot(...far.map((v, i) => v - W[i])), rel = mul(back(qa), qb);
      if (Math.abs(rel.w) < 0.9999 && (how === 'slide' || how === 'hinge' && (o.limits || o.back !== undefined))) { if (fixed) world.removeRigidBody(fixed); say(`a ${how} ${how === 'hinge' ? 'with "limits" or "back" ' : ''}needs both things turned the same way.`); }
      for (const x of old) cut(x);
      const l = Math.hypot(...axis) || 1, u = axis.map((v) => v / l), length = o.length ?? gap, data = how === 'hinge' ? J.revoluteWithAxes(O(la), O(at), O(turn(rel, u)), O(u)) : how === 'ball' ? J.spherical(O(la), O(at)) : how === 'slide' ? J.prismatic(O(la), O(at), O(u)) : how === 'weld' ? J.fixed(O(la), rel, O(at), { x: 0, y: 0, z: 0, w: 1 }) : how === 'rope' ? J.rope(Math.max(0.01, length), O(la), O(at)) : J.spring(length, (o.stiff ?? 40) * t.mass, (o.damp ?? 2) * t.mass, O(la), O(at));
      const joint = world.createImpulseJoint(data, a, b, true); joint.setContactsEnabled(o.touch ?? loose); const k = how === 'hinge' ? RAD : 1;
      if (o.limits) joint.setLimits(o.limits[0] * k, o.limits[1] * k); if (o.motor !== undefined || o.back !== undefined) { joint.configureMotorModel(RAPIER.MotorModel.AccelerationBased); if (o.motor !== undefined) joint.configureMotorVelocity(o.motor * k, how === 'slide' ? 200 : 40); else joint.configureMotorPosition(0, o.back, 1.8 * Math.sqrt(o.back)); }
      const one = { id, to: to?.id ?? null, place: place && o.to, how, joint, fixed, a, b, la, lb: at, length, axis: u, was: rel, back: how === 'hinge' && !!o.back, draw: o.draw ?? (loose ? (how === 'rope' ? '#6b4f35' : '#9aa3ad') : null) }; list.push(one); b.wakeUp(); return one;
    },
    /** Lets go: everything the thing is joined with, or only `to`. */
    unjoin(id, to) { const l = list.filter((j) => (j.id === id && (to === undefined || j.to === to)) || (j.to === id && (to === undefined || j.id === to))); for (const j of l) cut(j); return l.length; },
    /** What a joint does now: { how, to, length, angle }. */
    joint(id, to) { const j = list.find((x) => x.id === id && (to === undefined || x.to === to)); if (!j) return null; const [p, q] = api.ends(j), r = mul(back(j.was), mul(back(j.a.rotation()), j.b.rotation())), s = r.x * j.axis[0] + r.y * j.axis[1] + r.z * j.axis[2]; let d = 2 * Math.atan2(s, r.w) / RAD; d = d > 180 ? d - 360 : d < -180 ? d + 360 : d; return { how: j.how, to: j.to, length: Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), angle: d }; },
    /** Both ends in the world, for drawing. */
    ends(j, pose = (b) => [b.translation(), b.rotation()]) { return [[j.a, j.la], [j.b, j.lb]].map(([b, l]) => { const [p, q] = pose(b), v = turn(q, l); return [p.x + v[0], p.y + v[1], p.z + v[2]]; }); },
    /** Before every step. Who is gone takes the joints along; what still has to come back is kept awake. */
    tidy() { for (let i = list.length - 1; i >= 0; i--) { const j = list[i]; if (things.get(j.id)?.body !== j.b || !things.get(j.id).alive || j.to && (things.get(j.to)?.body !== j.a || !things.get(j.to).alive)) cut(j); else if (j.back && j.b.isSleeping() && Math.abs(api.joint(j.id, j.to).angle) > 0.4) j.b.wakeUp(); } },
  };
  return api;
}
