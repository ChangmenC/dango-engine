// What cannot be right is refused before physics or drawing sees it, in the scene and while playing alike, with the field named; the right form next to it passes, and nothing half made is left.
import test from 'node:test'; import assert from 'node:assert/strict'; import RAPIER from '@dimforge/rapier3d-deterministic-compat'; import { normalize } from '../engine/schema.js'; import { createSim } from '../engine/sim.js';
const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
const ground = { id: 'g', box: [80, 1, 30], at: [30, -0.5, 0] }, base = (o = {}) => ({ win: 'none', player: { at: [3, 0.1, 0] }, things: [ground], ...o }), errs = (o) => normalize(base(o)).errors, road = { id: 'road', kind: 'strip', path: [[0, 0, 0], [60, 0, 0]], width: 8, skin: 'asphalt' };
const pairs = [ // [what, wrong scene part, what the error says, the right one]
  ['ball radius', { things: [ground, { id: 's', sphere: -1, at: [0, 2, 0] }] }, /"sphere" is its radius/, { things: [ground, { id: 's', sphere: 0.5, at: [0, 2, 0] }] }],
  ['capsule shorter than round', { things: [ground, { id: 'c', capsule: [0.5, 0.4], at: [0, 2, 0] }] }, /"capsule" is \[radius, height\]/, { things: [ground, { id: 'c', capsule: [0.5, 1], at: [0, 2, 0] }] }],
  ['capsule radius', { things: [ground, { id: 'c', capsule: [-1, 2], at: [0, 2, 0] }] }, /"capsule"/, { things: [ground, { id: 'c', capsule: [0.3, 1.2], at: [0, 2, 0] }] }],
  ['mass a word', { things: [ground, { id: 'm', box: [1, 1, 1], at: [0, 2, 0], mass: 'heavy' }] }, /"mass" is a number of kilograms/, { things: [ground, { id: 'm', box: [1, 1, 1], at: [0, 2, 0], mass: 4 }] }],
  ['online with an endless land', { online: { players: 2 }, things: [{ id: 'land', kind: 'land', size: 'endless' }] }, /endless land is not shared over the network/, { online: { players: 2 }, things: [{ id: 'land', kind: 'land', size: [200, 200] }] }],
  ['hinge without direction', { things: [ground, { id: 'd', box: [1, 2, 0.1], at: [0, 1, 0], mass: 5, join: { how: 'hinge', axis: [0, 0, 0] } }] }, /"axis" must point somewhere/, { things: [ground, { id: 'd', box: [1, 2, 0.1], at: [0, 1, 0], mass: 5, join: { how: 'hinge', axis: [0, 0, 1] } }] }],
  ['motor on a weld', { things: [ground, { id: 'd', box: [1, 2, 0.1], at: [0, 1, 0], mass: 5, join: { how: 'weld', motor: 90 } }] }, /"motor" turns a hinge/, { things: [ground, { id: 'd', box: [1, 2, 0.1], at: [0, 1, 0], mass: 5, join: { how: 'hinge', motor: 90 } }] }],
  ['row backwards along a road', { things: [ground, road, { id: 'c', kind: 'car', along: 'road', from: 42, to: 28, every: 7 }] }, /"from" 42 comes after "to" 28: nothing would be made/, { things: [ground, road, { id: 'c', kind: 'car', along: 'road', from: 28, to: 42, every: 7 }] }],
  ['a place off the road', { things: [ground, road, { id: 'c', kind: 'car', along: 'road', at: 500 }] }, /"at" 500 is not on the strip "road": it is 60 m long/, { things: [ground, road, { id: 'c', kind: 'car', along: 'road', at: 30 }] }],
  ['a wave that is none', { sound: { hit: { wave: 'squarey' } } }, /"wave" is sine, square/, { sound: { hit: { wave: 'square' } } }],
  ['a pitch below zero', { sound: { hit: { from: -5, to: 200, time: 0.1 } } }, /"from" is a pitch in Hz/, { sound: { hit: { from: 500, to: 200, time: 0.1 } } }],
  ['too loud', { sound: { hit: { gain: 5 } } }, /"gain" is the loudness, 0 to 1/, { sound: { hit: { gain: 0.5 } } }],
  ['no notes', { sound: { hit: { notes: [] } } }, /"notes" is a list of pitches/, { sound: { hit: { notes: [523, 659], step: 0.1 } } }],
  ['sound a number', { sound: 5 }, /scene\.sound: is true/, { sound: true }],
  ['things an object', { things: {} }, /scene\.things: must be a list/, {}],
  ['models a word', { models: 'x' }, /scene\.models: must be a list/, { models: [] }],
  ['moods a list', { moods: [] }, /scene\.moods: must be an object of names/, { moods: { night: { sky: 'night' } } }],
  ['keys a word', { keys: 'KeyQ' }, /scene\.keys: must be an object of names/, { keys: { dash: 'KeyQ' } }],
];
test('each wrong input is named with its field; the right one beside it passes', () => {
  for (const [what, wrong, says, right] of pairs) { const e = errs(wrong); assert.ok(e.some((m) => says.test(m)), `${what}: ${JSON.stringify(e)}`); assert.ok(!e.some((m) => /is not a function|is not iterable|expected instance/.test(m)), `${what}: an inner error`); assert.deepEqual(errs(right), [], `${what}, the right form`); }
});
test('while playing: spawn and join refuse the same, and leave nothing half made', () => {
  const { scene } = normalize(base({ things: [ground, { id: 'door', box: [1, 2, 0.1], at: [0, 1, 0], mass: 5 }] })), sim = createSim(RAPIER, scene, {}, null, {});
  try { sim.step({}); const things = sim.things.size, bodies = sim.world.bodies.len(), joints = sim.world.impulseJoints.len();
    for (const o of [{ sphere: -1, at: [0, 2, 0] }, { box: [1, 1, 1], at: [0, 2, 0], mass: NaN }, { box: [1, 1, 1], at: [0, 2, 0], mass: Infinity }, { capsule: [0.5, 0.4], at: [0, 2, 0] }]) assert.throws(() => sim.spawn(o), /spawn: .*("sphere"|"mass"|"capsule")/, JSON.stringify(o));
    for (const j of [{ how: 'hinge', axis: [0, 0, 0] }, { how: 'weld', motor: 90 }, { how: 'rope' }]) assert.throws(() => sim.join('door', j), /axis|motor|needs "to"/, JSON.stringify(j));
    sim.step({}); assert.equal(sim.things.size, things); assert.equal(sim.world.bodies.len(), bodies); assert.equal(sim.world.impulseJoints.len(), joints);
    const ok = sim.spawn({ sphere: 0.4, at: [0, 3, 0], mass: 1 }); assert.ok(sim.position(ok)); sim.join('door', { how: 'hinge', axis: [0, 1, 0], at: [-0.5, 0, 0] }); assert.equal(sim.world.impulseJoints.len(), joints + 1);
  } finally { sim.world.free(); }
});
