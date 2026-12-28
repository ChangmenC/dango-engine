// `dango how`: finds what was meant, says when it is only near, prints a chapter asked for by its name, and stays short.
import test from 'node:test'; import assert from 'node:assert/strict'; import { dirname } from 'node:path'; import { fileURLToPath } from 'node:url'; import * as THREE from 'three/webgpu'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { how } from '../tools/how.js'; import { grain } from '../engine/surfaces.js';
const home = dirname(dirname(fileURLToPath(import.meta.url))), ask = (s) => how(home, s.split(' '));

test('other words for the same thing', () => {
  for (const [q, answer] of [['chase', /sim\.walk\(/], ['enemy ai', /sim\.walk\(/], ['enemy follow player', /sim\.walk\(/], ['open door', /hinge/], ['lives', /player\.die/], ['countdown', /timer/], ['lobby', /"online"/], ['lake', /mirror\(/], ['pond', /mirror\(/], ['mist', /fog/i], ['sunset', /Evening/], ['lawn', /grass/], ['slow motion', /sim\.slow/]]) { const a = ask(q); assert.match(a, answer, q); assert.ok(a.length < 3500, `${q}: ${a.length} letters`); }
  assert.match(ask('constructor'), /^nothing about/);
});
test('no place has all words: the nearest, and it says so', () => { const a = ask('zeppelin sound'); assert.match(a, /^\(no place has all of: zeppelin, sound; nearest\)/); assert.match(a, /"sound"/); assert.ok(a.length < 2500); assert.match(ask('zeppelin'), /^nothing about/); });
test('the name of a chapter: the whole chapter', () => { for (const q of ['online', 'multiplayer']) { const a = ask(q); assert.match(a, /^\[Playing together/); assert.match(a, /const online = \{/); assert.equal(a.match(/^\[/gm).length, 1); assert.doesNotMatch(a, /more places/); } });
test('wood follows its pieces: merged, turned, side by side, round', () => {
  const box = (...a) => new THREE.BoxGeometry(...a), look = (g, i) => { const { grain: p, lie: l } = g.attributes; return { row: Math.floor(p.getY(i) * 20), along: new THREE.Vector3(1, 0, 0).applyQuaternion(new THREE.Quaternion(l.getX(i), l.getY(i), l.getZ(i), l.getW(i))) }; };
  const g = mergeGeometries([box(0.2, 0.05, 2), box(0.2, 0.05, 2).translate(0.2, 0, 0), box(1.7, 0.12, 0.1).rotateZ(1).translate(3, 0, 0), new THREE.CylinderGeometry(0.12, 0.12, 2.4, 20).translate(5, 0, 0)]); assert.ok(grain(g));
  for (const [from, to, axis] of [[0, 24, [0, 0, 1]], [24, 48, [0, 0, 1]], [48, 72, [Math.cos(1), Math.sin(1), 0]], [72, g.attributes.position.count, [0, 1, 0]]]) { const { row } = look(g, from); for (let i = from; i < to; i++) { const a = look(g, i); assert.equal(a.row, row, 'a joint on a single board'); assert.ok(Math.abs(a.along.dot(new THREE.Vector3(...axis))) > 0.99, `grain of ${from}: ${a.along.toArray()}`); } }
  assert.notEqual(g.attributes.grain.getX(0), g.attributes.grain.getX(24), 'two boards that touch are the same board'); const wide = box(1.4, 2, 0.08); grain(wide); assert.ok(new Set(Array.from({ length: 24 }, (_, i) => look(wide, i).row)).size > 1, 'a door has boards');
});
