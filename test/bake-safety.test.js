// dango bake must never leave a level half baked: a stand-in for the Blender child process, everything else (files, checks, scene.json) is the real bake().
import { test } from 'node:test'; import assert from 'node:assert/strict'; import child from 'node:child_process'; import { EventEmitter } from 'node:events'; import { syncBuiltinESMExports } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';

// Blender is the only thing replaced. It answers like bake_light.py: the model again in job.out, a light picture and its note.
const real = child.spawn, TEMP = mkdtempSync(join(tmpdir(), 'dango-bake-safety-')); let blender = () => {}, calls = 0;
child.spawn = (bin, args) => {
  if (bin === 'missing-blender') return real(join(TEMP, 'no-such-blender.exe'), []);
  const job = JSON.parse(readFileSync(args.at(-1), 'utf8')), p = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() }); calls++;
  const code = blender(job, calls) ?? 0; if (!code) { writeFileSync(job.out, readFileSync(job.glb)); writeFileSync(job.picture, JSON.stringify(job.lights)); writeFileSync(job.picture + '.json', JSON.stringify({ top: 2, objects: 1, seconds: 0, device: 'stand-in' })); }
  setImmediate(() => p.emit('close', code)); return p;
};
syncBuiltinESMExports(); process.env.BLENDER_EXE = 'stand-in-blender'; for (const k of ['TEMP', 'TMP', 'TMPDIR']) process.env[k] = TEMP;
const { bake } = await import('../tools/bake.js'), { normalize } = await import('../engine/schema.js');
process.on('exit', () => rmSync(TEMP, { recursive: true, force: true }));

/** A small but whole .glb; `tag` makes each file different. */
const glb = (tag, extras = {}) => { const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: 0 }], extras: { tag, ...extras } }).padEnd(Math.ceil((JSON.stringify({ asset: { version: '2.0' }, buffers: [{ byteLength: 0 }], extras: { tag, ...extras } }).length + 1) / 4) * 4, ' ')); const top = Buffer.alloc(20); top.write('glTF', 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(20 + json.length + 8, 8); top.writeUInt32LE(json.length, 12); top.writeUInt32LE(0x4e4f534a, 16); const bin = Buffer.alloc(8); bin.writeUInt32LE(0x004e4942, 4); return Buffer.concat([top, json, bin]); };
/** The light picture baked into a .glb, and the note next to it. */
const light = (file) => { const b = readFileSync(file), len = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + len)), note = j.extras.dangoLight, v = j.bufferViews[j.images[j.textures[note.texture].source].bufferView], at = 20 + len + 8; return { picture: JSON.parse(b.subarray(at + v.byteOffset, at + v.byteOffset + v.byteLength)), note, tag: j.extras.tag }; };
let n = 0; const level = (scene, files = {}) => { const dir = join(TEMP, `level${n++}`); mkdirSync(dir); writeFileSync(join(dir, 'scene.json'), typeof scene === 'string' ? scene : JSON.stringify(scene, null, 1)); for (const [f, b] of Object.entries(files)) writeFileSync(join(dir, f), b); return dir; };
const snapshot = (dir) => Object.fromEntries(readdirSync(dir).sort().filter((f) => statSync(join(dir, f)).isFile()).map((f) => [f, readFileSync(join(dir, f)).toString('base64')]));
const leftovers = () => readdirSync(TEMP).filter((f) => f.startsWith('dango-bake-'));
const lamp = { kind: 'light', id: 'lamp', at: [0, 3, 0], power: 1 }, two = (extra = {}) => ({ win: 'none', models: [{ id: 'west', file: 'room.glb', at: [-4, 0, 0] }, { id: 'east', file: 'room.glb', at: [4, 0, 0], yaw: 90 }], things: [lamp], ...extra });
const fails = async (dir, o, why) => { const before = snapshot(dir), was = calls; await assert.rejects(bake(join(dir, 'scene.json'), { size: 16, samples: 1, ...o }), why); assert.deepEqual(snapshot(dir), before, 'scene.json and every model file byte for byte as before, nothing new in the folder'); assert.deepEqual(leftovers(), [], 'its own temporary folder is gone'); return calls - was; };

test('two copies of one model in different places get their own light, from their own place', async () => {
  blender = () => {}; const dir = level(two(), { 'room.glb': glb('room') }), src = readFileSync(join(dir, 'room.glb'));
  const out = await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }), s = JSON.parse(readFileSync(join(dir, 'scene.json')));
  assert.deepEqual(s.models.map((m) => [m.file, m.from]), [['room.west.lit.glb', 'room.glb'], ['room.east.lit.glb', 'room.glb']]); assert.deepEqual(out.map((o) => o.file), ['room.west.lit.glb', 'room.east.lit.glb']);
  const w = light(join(dir, 'room.west.lit.glb')), e = light(join(dir, 'room.east.lit.glb'));
  assert.deepEqual(w.picture[0].at, [4, 3, 0], 'west at x -4: the lamp is 4 m to its right'); assert.deepEqual(e.picture[0].at.map((v) => +v.toFixed(6) + 0), [0, 3, -4], 'east at x 4, turned 90°: the lamp is 4 m along its own -z');
  assert.notDeepEqual(w.picture, e.picture); assert.deepEqual([w.note.model, e.note.model, w.note.source, w.note.scene], ['west', 'east', 'room.glb', 'scene.json']);
  assert.ok(readFileSync(join(dir, 'room.glb')).equals(src), 'the unlit file is not touched'); assert.deepEqual(normalize(s).errors, [], 'the baked level still reads'); assert.deepEqual(leftovers(), []);
});

test('two copies whose ids differ only in capitals cannot share one file where the system ignores capitals', async () => {
  blender = () => {}; const dir = level({ win: 'none', models: [{ id: 'West', file: 'room.glb', at: [-4, 0, 0] }, { id: 'west', file: 'room.glb', at: [4, 0, 0] }], things: [lamp] }, { 'room.glb': glb('room') });
  if (process.platform !== 'win32' && process.platform !== 'darwin') { await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }); assert.deepEqual(JSON.parse(readFileSync(join(dir, 'scene.json'))).models.map((m) => m.file), ['room.West.lit.glb', 'room.west.lit.glb']); return; }
  assert.equal(await fails(dir, {}, /"west": the result would be room\.west\.lit\.glb, the same file as for "West"/), 0);
});

test('when the second model fails, the first one baked earlier and scene.json stay as they were', async () => {
  blender = () => {}; const dir = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }, { id: 'east', file: 'east.glb', at: [5, 0, 0] }], things: [lamp] }, { 'room.glb': glb('room'), 'east.glb': glb('east') });
  await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }); assert.ok(existsSync(join(dir, 'room.lit.glb')) && existsSync(join(dir, 'east.lit.glb')));
  writeFileSync(join(dir, 'scene.json'), readFileSync(join(dir, 'scene.json'), 'utf8').replace('"power": 1', '"power": 3'));
  blender = (job, k) => (job.glb.endsWith('east.glb') ? 1 : 0); assert.equal(await fails(dir, {}, /"east": Blender failed \(1\)[^]*Nothing was changed/), 2, 'both were tried');
  blender = () => {}; await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }); assert.equal(light(join(dir, 'room.lit.glb')).picture[0].power > 0, true, 'an earlier bake of the same model may be baked again');
});

test('a file in the way that this model did not make is kept, and nothing starts', async () => {
  blender = () => {}; const theirs = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }], things: [lamp] }, { 'room.glb': glb('room'), 'room.lit.glb': 'my own lit file' });
  assert.equal(await fails(theirs, {}, /nothing was baked, no file was changed:\n"west": room\.lit\.glb is already there and is not an earlier bake of this model/), 0, 'Blender never started');
  const other = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }], things: [lamp] }, { 'room.glb': glb('room'), 'room.lit.glb': glb('room', { dangoLight: { texture: 0, scene: 'level2.json', model: 'west', source: 'room.glb' } }) });
  assert.equal(await fails(other, {}, /not an earlier bake of this model \(another level/), 0, 'the bake of another level with the same model is not ours');
  const used = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }, { id: 'sign', file: 'room.lit.glb' }], things: [lamp] }, { 'room.glb': glb('room'), 'room.lit.glb': glb('sign') });
  assert.equal(await fails(used, {}, /"west": the result would be room\.lit\.glb, which "sign" uses; it was kept/), 0);
  const walker = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }], things: [lamp, { id: 'bob', kind: 'walker', at: [3, 0, 0], model: 'room.lit.glb' }] }, { 'room.glb': glb('room'), 'room.lit.glb': glb('bob') });
  assert.equal(await fails(walker, {}, /"west": the result would be room\.lit\.glb, which scene\.json uses for something else \(a walker, the player, clips\); it was kept/), 0, 'the model of a walker is not the unlit file of a model');
  const source = level({ win: 'none', models: [{ id: 'a', file: 'a.glb' }, { id: 'x', file: 'x.lit.glb', from: 'a.lit.glb' }], things: [lamp] }, { 'a.glb': glb('a'), 'a.lit.glb': glb('unlit, named oddly'), 'x.lit.glb': glb('x') });
  assert.equal(await fails(source, { only: 'a' }, /"a": the result would be a\.lit\.glb, which is a source file of this level; it was kept/), 0);
});

test('a missing Blender, or a level changed while baking, changes nothing', async () => {
  const dir = level(two(), { 'room.glb': glb('room') });
  process.env.BLENDER_EXE = 'missing-blender'; try { await fails(dir, {}, /Blender did not start \(missing-blender\): ENOENT[^]*Nothing was changed/); } finally { process.env.BLENDER_EXE = 'stand-in-blender'; }
  const edited = '{"win":"none","models":[{"id":"west","file":"room.glb","at":[-4,0,0]},{"id":"east","file":"room.glb","at":[4,0,0],"yaw":90}],"things":[{"kind":"light","id":"lamp","at":[0,3,0],"power":2}]}';
  blender = (job, k) => { if (k === calls && job.glb) writeFileSync(join(dir, 'scene.json'), edited); }; const before = snapshot(dir);
  await assert.rejects(bake(join(dir, 'scene.json'), { size: 16, samples: 1 }), /scene\.json was changed while baking \(by an editor or another program\); bake again\nNothing was changed/);
  assert.equal(readFileSync(join(dir, 'scene.json'), 'utf8'), edited, 'the edit made meanwhile is kept, not overwritten by the old scene'); assert.deepEqual(Object.keys(snapshot(dir)), Object.keys(before), 'no baked file came in');
  const src = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }], things: [lamp] }, { 'room.glb': glb('room') });
  blender = () => writeFileSync(join(src, 'room.glb'), glb('room, edited')); await assert.rejects(bake(join(src, 'scene.json'), { size: 16, samples: 1 }), /room\.glb was changed while baking/);
  assert.deepEqual(readdirSync(src).sort(), ['room.glb', 'scene.json']); assert.equal(JSON.parse(readFileSync(join(src, 'scene.json'))).models[0].file, 'room.glb');
});

test('when a file cannot be written, the ones written before it are put back', async () => {
  blender = () => {}; const dir = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }, { id: 'east', file: 'east.glb', at: [5, 0, 0] }], things: [lamp] }, { 'room.glb': glb('room'), 'east.glb': glb('east') });
  await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }); writeFileSync(join(dir, 'scene.json'), readFileSync(join(dir, 'scene.json'), 'utf8').replace('"power": 1', '"power": 4'));
  const stuck = join(dir, `.east.lit.glb.${process.pid}.tmp`); mkdirSync(stuck); writeFileSync(join(stuck, 'x'), 'in the way');
  const before = snapshot(dir); await assert.rejects(bake(join(dir, 'scene.json'), { size: 16, samples: 1 }), /east\.lit\.glb could not be written \(E\w+\)\nNothing was changed/); assert.deepEqual(snapshot(dir), before, 'west.lit.glb written first was put back');
  rmSync(stuck, { recursive: true }); assert.deepEqual(leftovers(), []);
});

test('baking one model leaves the other copy of the same file alone', async () => {
  blender = () => {}; const dir = level(two(), { 'room.glb': glb('room') }); await bake(join(dir, 'scene.json'), { size: 16, samples: 1 });
  const east = readFileSync(join(dir, 'room.east.lit.glb')), west = readFileSync(join(dir, 'room.west.lit.glb'));
  const s = JSON.parse(readFileSync(join(dir, 'scene.json'))); s.models[0].at = [-8, 0, 0]; writeFileSync(join(dir, 'scene.json'), JSON.stringify(s, null, 1));
  const out = await bake(join(dir, 'scene.json'), { size: 16, samples: 1, only: 'west' }); assert.deepEqual(out.map((o) => o.file), ['room.west.lit.glb']);
  assert.ok(readFileSync(join(dir, 'room.east.lit.glb')).equals(east), 'east untouched'); assert.ok(!readFileSync(join(dir, 'room.west.lit.glb')).equals(west)); assert.deepEqual(light(join(dir, 'room.west.lit.glb')).picture[0].at, [8, 3, 0]);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'scene.json'))).models.map((m) => m.file), ['room.west.lit.glb', 'room.east.lit.glb']);
});

test('bake reads and writes only inside the game folder and never bakes a baked file again', async () => {
  blender = () => {}; const out = level({ win: 'none', models: [{ id: 'west', file: 'room.glb', from: '../room.glb' }], things: [lamp] }, { 'room.glb': glb('room') }); writeFileSync(join(out, '..', 'room.glb'), glb('outside'));
  assert.match(normalize(JSON.parse(readFileSync(join(out, 'scene.json')))).errors.join('\n'), /models\[0\] "west" "from": \(the unlit file bake starts from\) "\.\.\/room\.glb" is outside the game folder/);
  await fails(out, {}, /outside the game folder/); assert.ok(!existsSync(join(out, '..', 'room.lit.glb')), 'nothing written next to the outside file');
  const twice = level({ win: 'none', models: [{ id: 'west', file: 'room.lit.glb' }], things: [lamp] }, { 'room.lit.glb': glb('room', { dangoLight: { texture: 0 } }) });
  assert.equal(await fails(twice, {}, /"west": room\.lit\.glb already has baked light in it[^]*Set "from" to the unlit file/), 0);
  const odd = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }], things: [lamp] }, { 'room.glb': 'not a glb' }); assert.equal(await fails(odd, {}, /room\.glb is not a whole \.glb file/), 0);
  const gone = level({ win: 'none', models: [{ id: 'west', file: 'room.glb' }, { id: 'east', file: 'east.glb' }], things: [lamp] }, { 'room.glb': glb('room') }); assert.equal(await fails(gone, {}, /"east": model file not found: east\.glb/), 0, 'a missing second source stops it before the first is baked');
});

test('a level baked by the old bake still opens and bakes again into its own file', async () => {
  blender = () => {}; const old = glb('room', { dangoLight: { texture: 0, top: 2 } });
  const dir = level('\uFEFF' + JSON.stringify({ win: 'none', models: [{ id: 'west', file: 'room.lit.glb', from: 'room.glb' }], things: [lamp] }, null, 1), { 'room.glb': glb('room'), 'room.lit.glb': old });
  assert.deepEqual(normalize(JSON.parse(readFileSync(join(dir, 'scene.json'), 'utf8').slice(1))).errors, []);
  await bake(join(dir, 'scene.json'), { size: 16, samples: 1 }); const text = readFileSync(join(dir, 'scene.json'), 'utf8'); assert.ok(text.startsWith('\uFEFF'), 'the byte order mark stays');
  assert.deepEqual(JSON.parse(text.slice(1)).models[0], { id: 'west', file: 'room.lit.glb', from: 'room.glb' }); assert.equal(light(join(dir, 'room.lit.glb')).note.model, 'west');
});

test('the work folder goes away also when the temp folder has Chinese letters and spaces in its path (a Chinese user name puts it there)', async () => {
  const home = join(TEMP, '用户 临时'); mkdirSync(home, { recursive: true }); const was = Object.fromEntries(['TEMP', 'TMP', 'TMPDIR'].map((k) => [k, process.env[k]])); for (const k in was) process.env[k] = home;
  try {
    const ok = level(two(), { 'room.glb': glb('room') }); blender = () => {}; await bake(join(ok, 'scene.json'), { size: 16, samples: 1 });
    assert.deepEqual(readdirSync(home), [], 'after a bake that worked');
    const bad = level(two(), { 'room.glb': glb('room') }); blender = (job, n) => (n % 2 ? 0 : 1); await assert.rejects(bake(join(bad, 'scene.json'), { size: 16, samples: 1 }));
    assert.deepEqual(readdirSync(home), [], 'after a bake that failed half way');
  } finally { for (const [k, v] of Object.entries(was)) process.env[k] = v; }
});
