// A thing that goes while something still holds it: the car one drives, what the rope hangs on, the other end of a joint. The next steps go on without it.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const ground = { id: 'g', box: [80, 1, 30], at: [0, -0.5, 0] }, made = (o, logic = null) => { const { scene, errors } = normalize({ win: 'none', player: { at: [0, 0.1, 4] }, things: [ground], ...o }); assert.deepEqual(errors, []); return createSim(RAPIER, scene, {}, logic, {}); };
const steps = (s, n, i = {}) => { for (let k = 0; k < n; k++) s.step(i); };

for (const how of ['despawn', 'remove']) test(`the car one sits in is taken away (${how}): one is out of it, beside where it stood, and the game goes on`, () => {
  const s = made({ player: { at: [0, 0.1, 4], drive: 'van' }, things: [ground, { id: 'van', kind: 'car', at: [0, 0, 0] }] });
  try { steps(s, 10, { z: -1 }); assert.equal(s.driving, 'van'); const at = s.position('van'); s[how]('van'); steps(s, 2); assert.equal(s.driving, null); assert.equal(s.state.driving, null);
    assert.ok(Math.hypot(s.player.feet[0] - at[0], s.player.feet[2] - at[2]) < 4, `beside it: ${s.player.feet} / ${at}`); steps(s, 180, { z: -1 }); assert.ok(s.events.some((e) => e.type === 'out' || e.type === 'gone'), JSON.stringify(s.events.slice(-4))); steps(s, 30, { x: 1 }); assert.equal(s.state.status, 'playing'); } finally { s.world.free(); }
});
test('the rope hangs on a thing that goes: let go, with "gone"', () => {
  const s = made({ things: [ground, { id: 'post', box: [0.4, 0.4, 0.4], at: [0, 4, 4] }] });
  try { steps(s, 5); assert.notEqual(s.player.hook('post', { length: 3 }), false); steps(s, 5); s.despawn('post'); steps(s, 5); assert.equal(s.player.hooked, null); assert.ok(s.events.some((e) => e.type === 'unhook' && e.why === 'gone'), JSON.stringify(s.events.slice(-3))); } finally { s.world.free(); }
});
test('the other end of a joint goes: the joint goes with it, the rest falls freely', () => {
  const s = made({ things: [ground, { id: 'beam', box: [2, 0.2, 0.2], at: [0, 4, 0] }, { id: 'lamp', box: [0.3, 0.3, 0.3], at: [0, 2.5, 0], mass: 2, join: { how: 'rope', to: 'beam', length: 1.5 } }] });
  try { steps(s, 30); const y = s.position('lamp')[1]; s.despawn('beam'); steps(s, 60); assert.ok(s.position('lamp')[1] < y - 0.5, 'it falls'); assert.equal(s.joint('lamp'), null); } finally { s.world.free(); }
});
for (const how of ['despawn', 'remove']) test(`the same frame a thing goes (${how}): player.hooked, joint() and what the picture reads say so at once, never a freed body; one unhook; the next steps go on`, () => {
  const s = made({ things: [ground, { id: 'post', box: [0.4, 0.4, 0.4], at: [0, 4, 4] }, { id: 'beam', box: [2, 0.2, 0.2], at: [0, 4, 0] }, { id: 'lamp', box: [0.3, 0.3, 0.3], at: [0, 2.5, 0], mass: 2, join: { how: 'rope', to: 'beam', length: 1.5 } }] });
  const drawn = () => ({ rope: s.hook.now && s.hook.spot(), joints: s.joints.list.map((j) => s.joints.ends(j)) }); /* what view.js and ropes.js read after a step */
  try { steps(s, 5); assert.notEqual(s.player.hook('post', { length: 3 }), false); steps(s, 5); assert.equal(s.player.hooked.to, 'post'); assert.ok(s.joint('lamp'));
    s[how]('post'); assert.equal(s.player.hooked, null, 'let go in the same frame'); assert.equal(drawn().rope, null);
    s[how]('beam'); assert.equal(s.joint('lamp'), null, 'the joint went in the same frame'); assert.equal(drawn().joints.length, 0);
    const unhooks = () => s.events.filter((e) => e.type === 'unhook').length; assert.equal(unhooks(), 1); steps(s, 1); assert.equal(s.player.hooked, null); assert.equal(unhooks(), 1, 'one unhook, also after the next step');
    steps(s, 60); assert.equal(unhooks(), 1); assert.ok(s.events.some((e) => e.type === 'unhook' && e.id === 'post' && e.why === 'gone')); assert.equal(s.state.status, 'playing'); } finally { s.world.free(); }
});
test('letting go by hand is one unhook, and leaving a car still works beside a rope that went', () => {
  const s = made({ things: [ground, { id: 'post', box: [0.4, 0.4, 0.4], at: [0, 4, 4] }] });
  try { steps(s, 5); s.player.hook('post', { length: 3 }); steps(s, 3); assert.equal(s.player.unhook(), true); assert.equal(s.player.unhook(), false); s.despawn('post'); steps(s, 3); assert.equal(s.events.filter((e) => e.type === 'unhook').length, 1); } finally { s.world.free(); }
});
