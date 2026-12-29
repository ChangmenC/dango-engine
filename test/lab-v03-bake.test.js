// Round 11 V03 (P0): Independent verification & adversarial counterexamples for V01/V02 static lightmap baking.
// Part 1 (pure Node, runs in test:light too): shared-source isolation, 2nd-item failure atomicity,
// foreign/source/swap-time conflict preservation, missing Blender, concurrent scene edit, --only isolation, double-bake guard.
// Part 2 (real Blender + real Chromium WebGPU): dual-instance micro-scene with 1 offset lamp,
// real lightmap brightness delta, instance reposition flip, page reload, offline `dango pack --verify`, and source SHA-256 integrity.
import test from 'node:test';
import assert from 'node:assert/strict';
import child, { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, openSync, closeSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { blender as findBlender, chromium as findBrowser, FLAGS } from '../tools/browser.js';
import { decode } from '../tools/png.js';

const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
const DANGO = join(HOME, 'dango.js');

const sha256 = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');

/** Builds a valid deterministic 1.6m matte-white glTF 2.0 binary cube (.glb) with POSITION, NORMAL, TEXCOORD_0, and indices. */
export function buildMatteCubeGlb(size = 1.6) {
  const h = size / 2;
  const faces = [
    { n: [0, 0, 1], v: [[-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]] },
    { n: [0, 0, -1], v: [[h, -h, -h], [-h, -h, -h], [-h, h, -h], [h, h, -h]] },
    { n: [1, 0, 0], v: [[h, -h, h], [h, -h, -h], [h, h, -h], [h, h, h]] },
    { n: [-1, 0, 0], v: [[-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]] },
    { n: [0, 1, 0], v: [[-h, h, h], [h, h, h], [h, h, -h], [-h, h, -h]] },
    { n: [0, -1, 0], v: [[-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]] },
  ];
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const uvs = [[0, 0], [1, 0], [1, 1], [0, 1]];
  faces.forEach((f, fi) => {
    const base = fi * 4;
    for (let i = 0; i < 4; i++) {
      pos.push(...f.v[i]);
      nor.push(...f.n);
      uv.push(...uvs[i]);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });

  const posBuf = Buffer.from(new Float32Array(pos).buffer);
  const norBuf = Buffer.from(new Float32Array(nor).buffer);
  const uvBuf = Buffer.from(new Float32Array(uv).buffer);
  const idxBuf = Buffer.from(new Uint16Array(idx).buffer);
  const pad4 = (b, fill = 0) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), fill)]) : b);

  const b0 = posBuf;
  const b1 = norBuf;
  const b2 = uvBuf;
  const b3 = pad4(idxBuf, 0);
  const off0 = 0;
  const off1 = b0.length;
  const off2 = off1 + b1.length;
  const off3 = off2 + b2.length;
  const bin = Buffer.concat([b0, b1, b2, b3]);

  const gltf = {
    asset: { version: '2.0', generator: 'dango-v03-test' },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'Pedestal' }],
    materials: [{
      name: 'PlasterMat',
      pbrMetallicRoughness: {
        baseColorFactor: [0.85, 0.85, 0.85, 1.0],
        metallicFactor: 0.0,
        roughnessFactor: 0.9,
      },
    }],
    meshes: [{
      name: 'PedestalMesh',
      primitives: [{
        attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 },
        indices: 3,
        material: 0,
      }],
    }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: off0, byteLength: b0.length, target: 34962 },
      { buffer: 0, byteOffset: off1, byteLength: b1.length, target: 34962 },
      { buffer: 0, byteOffset: off2, byteLength: b2.length, target: 34962 },
      { buffer: 0, byteOffset: off3, byteLength: idxBuf.length, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 24, type: 'VEC3', min: [-h, -h, -h], max: [h, h, h] },
      { bufferView: 1, componentType: 5126, count: 24, type: 'VEC3' },
      { bufferView: 2, componentType: 5126, count: 24, type: 'VEC2' },
      { bufferView: 3, componentType: 5123, count: 36, type: 'SCALAR' },
    ],
  };

  const jsonBuf = pad4(Buffer.from(JSON.stringify(gltf)), 0x20);
  const head = Buffer.alloc(12);
  head.write('glTF', 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + jsonBuf.length + 8 + bin.length, 8);
  const c0 = Buffer.alloc(8); c0.writeUInt32LE(jsonBuf.length, 0); c0.writeUInt32LE(0x4e4f534a, 4);
  const c1 = Buffer.alloc(8); c1.writeUInt32LE(bin.length, 0); c1.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, c0, jsonBuf, c1, bin]);
}

function freePort() {
  return new Promise((ok, no) => {
    const s = createServer();
    s.once('error', no);
    s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => ok(p)); });
  });
}

function startServe(scenePath, port) {
  return new Promise((ok, no) => {
    const p = spawn(process.execPath, [DANGO, 'serve', scenePath, '--port', String(port), '--release'], {
      cwd: HOME,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });
    let err = '';
    const t = setTimeout(() => { p.kill(); no(new Error(`serve timeout: ${err}`)); }, 20000);
    p.stdout.on('data', (d) => {
      if (d.toString().includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(p); }
    });
    p.stderr.on('data', (d) => { err += d.toString(); });
    p.once('exit', (code) => { clearTimeout(t); no(new Error(`serve exited (${code}): ${err}`)); });
  });
}

function readGlbExtras(file) {
  const b = readFileSync(file);
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8')).extras ?? {};
}

test('V03 Part 1 (pure Node): V01/V02 adversarial counterexamples — shared-source isolation, 2nd-item fail rollback, foreign/source/concurrent/missing-Blender guards, --only isolation, double-bake protection', async () => {
  // When running under `npm run test:light`, test/light.js intercepts tools/browser.js blender() before BLENDER_EXE is checked.
  // Run Part 1 in a clean child Node process with mocked Blender so pure-Node V01/V02 safety invariants still run and pass in test:light!
  if (process.env.DANGO_LIGHT) {
    const env = { ...process.env };
    delete env.NODE_OPTIONS;
    delete env.DANGO_LIGHT;
    delete env.NODE_TEST_CONTEXT;
    const r = spawnSync(process.execPath, [
      '--test', '--test-concurrency=1', '--test-name-pattern', '^V03 Part 1',
      fileURLToPath(import.meta.url),
    ], { cwd: HOME, encoding: 'utf8', windowsHide: true, env });
    assert.equal(r.status, 0, `Part 1 pure-Node subrun failed:\n${r.stdout}\n${r.stderr}`);
    return;
  }
  const origSpawn = child.spawn;
  const origBlender = process.env.BLENDER_EXE;
  const temp = mkdtempSync(join(tmpdir(), 'dango-v03-node-'));
  const cubeGlb = buildMatteCubeGlb(1.6);

  let calls = 0;
  let onBlenderJob = null;

  try {
    process.env.BLENDER_EXE = 'v03-mock-blender';
    child.spawn = (bin, args) => {
      if (bin !== 'v03-mock-blender') return origSpawn(bin, args);
      const job = JSON.parse(readFileSync(args.at(-1), 'utf8'));
      const proc = Object.assign(new EventEmitter(), { stdout: new EventEmitter(), stderr: new EventEmitter() });
      calls++;
      queueMicrotask(() => {
        const action = onBlenderJob ? onBlenderJob(calls, job) : { code: 0 };
        if (action.error) {
          proc.emit('error', action.error);
          return;
        }
        if (action.code === 0) {
          writeFileSync(job.out, cubeGlb);
          // Encode light position / call index in synthetic picture bytes so distinct instances have distinct outputs
          const sig = Buffer.from(JSON.stringify({ call: calls, l0: job.lights?.[0]?.at ?? [] }));
          writeFileSync(job.picture, sig);
          writeFileSync(job.picture + '.json', JSON.stringify({ top: 1 + calls * 0.5, mean: 0.2 * calls }));
        }
        proc.emit('close', action.code);
      });
      return proc;
    };
    syncBuiltinESMExports();

    const { bake } = await import('../tools/bake.js');

    // 1. Shared-source dual instances get distinct .lit.glb files; original source GLB stays byte-identical
    {
      const dir = join(temp, 'c1-shared');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      const srcGlb = join(dir, 'pedestal.glb');
      writeFileSync(srcGlb, cubeGlb);
      const srcHash = sha256(srcGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [
          { id: 'west', file: 'pedestal.glb', at: [-3, 0, 0] },
          { id: 'east', file: 'pedestal.glb', at: [5, 0, 0] },
        ],
        things: [{ id: 'lamp', kind: 'light', at: [-4, 3, 0], power: 4 }],
      }));
      calls = 0; onBlenderJob = null;
      const res = await bake(sceneFile, { size: 128, samples: 1 });
      assert.equal(calls, 2);
      assert.equal(res.length, 2);
      const after = JSON.parse(readFileSync(sceneFile, 'utf8'));
      assert.deepEqual(after.models.map((m) => m.file), ['pedestal.west.lit.glb', 'pedestal.east.lit.glb']);
      assert.deepEqual(after.models.map((m) => m.from), ['pedestal.glb', 'pedestal.glb']);
      assert.equal(sha256(srcGlb), srcHash, 'original pedestal.glb must stay byte-identical');
      assert.notEqual(sha256(join(dir, 'pedestal.west.lit.glb')), sha256(join(dir, 'pedestal.east.lit.glb')));
      assert.equal(readGlbExtras(join(dir, 'pedestal.west.lit.glb')).dangoLight.model, 'west');
      assert.equal(readGlbExtras(join(dir, 'pedestal.east.lit.glb')).dangoLight.model, 'east');
    }

    // 2. Second item fails AFTER first item already had a valid earlier bake -> BOTH scene.json AND 1st .lit.glb byte-identical
    {
      const dir = join(temp, 'c2-second-fails');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'west.glb'), cubeGlb);
      writeFileSync(join(dir, 'east.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [
          { id: 'west', file: 'west.glb', at: [-2, 0, 0] },
          { id: 'east', file: 'east.glb', at: [4, 0, 0] },
        ],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      // Initial clean bake so both west.lit.glb and east.lit.glb are owned by this scene
      calls = 0; onBlenderJob = null;
      await bake(sceneFile, { size: 128, samples: 1 });
      const sceneHashBefore = sha256(sceneFile);
      const westLitBefore = sha256(join(dir, 'west.lit.glb'));
      const eastLitBefore = sha256(join(dir, 'east.lit.glb'));

      // Re-bake where call 1 succeeds and call 2 fails -> atomic rollback / no partial commit
      calls = 0;
      onBlenderJob = (n) => ({ code: n === 2 ? 1 : 0 });
      await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /Nothing was changed|Blender failed/);
      assert.equal(calls, 2, 'must actually reach call 2 before failing');
      assert.equal(sha256(sceneFile), sceneHashBefore, 'scene.json must be byte-identical after 2nd failure');
      assert.equal(sha256(join(dir, 'west.lit.glb')), westLitBefore, 'existing west.lit.glb must be byte-identical');
      assert.equal(sha256(join(dir, 'east.lit.glb')), eastLitBefore, 'existing east.lit.glb must be byte-identical');
      assert.equal(readdirSync(dir).some((f) => f.endsWith('.tmp')), false, 'no .tmp debris left behind');
    }

    // 3. Foreign pre-existing target file OR conflict with another model's file -> stopped BEFORE Blender starts (calls === 0)
    {
      const dir = join(temp, 'c3-foreign');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      const foreign = join(dir, 'room.lit.glb');
      writeFileSync(join(dir, 'room.glb'), cubeGlb);
      writeFileSync(foreign, Buffer.from('user-handcrafted-asset-do-not-clobber'));
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [{ id: 'room', file: 'room.glb', at: [0, 0, 0] }],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      const foreignHash = sha256(foreign);
      const sceneHash = sha256(sceneFile);
      calls = 0; onBlenderJob = null;
      await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /nothing was baked|already there/);
      assert.equal(calls, 0, 'Blender must NOT even start when foreign output exists');
      assert.equal(sha256(foreign), foreignHash);
      assert.equal(sha256(sceneFile), sceneHash);
    }

    // 4. Target file locked/occupied during swap (simulated with directory at target path after pre-check? No: locked open file or read-only/unwritable target; on Windows, unlink/rename over a directory fails!)
    {
      const dir = join(temp, 'c4-concurrent');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'a.glb'), cubeGlb);
      writeFileSync(join(dir, 'b.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        name: 'before-edit',
        win: 'none',
        models: [
          { id: 'a', file: 'a.glb', at: [0, 0, 0] },
          { id: 'b', file: 'b.glb', at: [3, 0, 0] },
        ],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      calls = 0;
      onBlenderJob = (n) => {
        if (n === 1) {
          // Concurrent external edit while Blender is running
          const edited = readFileSync(sceneFile, 'utf8').replace('before-edit', 'user-edited-meanwhile');
          writeFileSync(sceneFile, edited);
        }
        return { code: 0 };
      };
      await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /changed while baking/);
      assert.match(readFileSync(sceneFile, 'utf8'), /user-edited-meanwhile/, 'concurrent user edit must be preserved');
      assert.equal(existsSync(join(dir, 'a.lit.glb')), false, 'no output file written on concurrent edit');
      assert.equal(existsSync(join(dir, 'b.lit.glb')), false);
    }

    // 5. Missing Blender binary -> fails cleanly, zero files touched
    {
      const dir = join(temp, 'c5-noblender');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'a.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [{ id: 'a', file: 'a.glb', at: [0, 0, 0] }],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      const sceneHash = sha256(sceneFile);
      const srcHash = sha256(join(dir, 'a.glb'));
      calls = 0;
      onBlenderJob = () => ({ error: Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }) });
      await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /Blender did not start|ENOENT/);
      assert.equal(sha256(sceneFile), sceneHash);
      assert.equal(sha256(join(dir, 'a.glb')), srcHash);
      assert.equal(existsSync(join(dir, 'a.lit.glb')), false);
    }

    // 6. --only isolation: baking only `west` leaves `east` and `east`'s existing .lit.glb byte-identical
    {
      const dir = join(temp, 'c6-only');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'ped.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [
          { id: 'west', file: 'ped.glb', at: [-2, 0, 0] },
          { id: 'east', file: 'ped.glb', at: [4, 0, 0] },
        ],
        things: [{ id: 'lamp', kind: 'light', at: [-3, 3, 0], power: 3 }],
      }));
      calls = 0; onBlenderJob = null;
      await bake(sceneFile, { size: 128, samples: 1 });
      const eastBefore = sha256(join(dir, 'ped.east.lit.glb'));
      const westBefore = sha256(join(dir, 'ped.west.lit.glb'));

      calls = 10; onBlenderJob = null; // shifts synthetic signature for new bake
      await bake(sceneFile, { size: 128, samples: 1, only: 'west' });
      assert.equal(sha256(join(dir, 'ped.east.lit.glb')), eastBefore, '--only west must not touch east.lit.glb');
      assert.notEqual(sha256(join(dir, 'ped.west.lit.glb')), westBefore, '--only west must update west.lit.glb');
    }

    // 7. Double-bake guard: already-baked .lit.glb without `from` is refused cleanly
    {
      const dir = join(temp, 'c7-double');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'a.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [{ id: 'a', file: 'a.glb', at: [0, 0, 0] }],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      calls = 0; onBlenderJob = null;
      await bake(sceneFile, { size: 128, samples: 1 });
      // Remove `from` so model points directly to already-baked `a.lit.glb`
      const raw = JSON.parse(readFileSync(sceneFile, 'utf8'));
      delete raw.models[0].from;
      writeFileSync(sceneFile, JSON.stringify(raw));
      calls = 0;
      await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /already has baked light/);
      assert.equal(calls, 0);
    }

    // 8. Swap-time failure rollback (locked target on Windows / directory obstruction): item 1 rolled back cleanly
    {
      const dir = join(temp, 'c8-lock-rollback');
      mkdirSync(dir);
      const sceneFile = join(dir, 'scene.json');
      writeFileSync(join(dir, 'a.glb'), cubeGlb);
      writeFileSync(join(dir, 'b.glb'), cubeGlb);
      writeFileSync(sceneFile, JSON.stringify({
        win: 'none',
        models: [
          { id: 'a', file: 'a.glb', at: [0, 0, 0] },
          { id: 'b', file: 'b.glb', at: [4, 0, 0] },
        ],
        things: [{ id: 'lamp', kind: 'light', at: [0, 3, 0], power: 2 }],
      }));
      // Initial bake so a.lit.glb and b.lit.glb exist and are owned
      calls = 0; onBlenderJob = null;
      await bake(sceneFile, { size: 128, samples: 1 });
      const aBefore = sha256(join(dir, 'a.lit.glb'));
      const bBefore = sha256(join(dir, 'b.lit.glb'));
      const sceneBefore = sha256(sceneFile);

      // Hold an open handle / replace b.lit.glb check? On Windows an open fd on b.lit.glb blocks renameSync!
      let fd = null;
      calls = 5;
      onBlenderJob = (n) => {
        if (n === 7) {
          // Open b.lit.glb right after Blender finishes 2nd job (same bytes, so print(j.to) === j.was passes, then renameSync fails!)
          try { fd = openSync(join(dir, 'b.lit.glb'), 'r'); } catch {}
        }
        return { code: 0 };
      };
      try {
        if (process.platform === 'win32') {
          await assert.rejects(() => bake(sceneFile, { size: 128, samples: 1 }), /could not be written|Nothing was changed|EPERM|EBUSY/);
          assert.equal(sha256(join(dir, 'a.lit.glb')), aBefore, 'item 1 must be rolled back byte-for-byte when item 2 target is locked');
          assert.equal(sha256(join(dir, 'b.lit.glb')), bBefore, 'locked item 2 must remain byte-for-byte intact');
          assert.equal(sha256(sceneFile), sceneBefore, 'scene.json must remain byte-for-byte intact');
        }
      } finally {
        if (fd !== null) closeSync(fd);
      }
    }
  } finally {
    child.spawn = origSpawn;
    syncBuiltinESMExports();
    if (origBlender === undefined) delete process.env.BLENDER_EXE;
    else process.env.BLENDER_EXE = origBlender;
    rmSync(temp, { recursive: true, force: true });
  }
});

test('V03 Part 2 (real Blender + real Chromium): dual-instance micro-scene shading delta, reposition flip, reload, offline pack --verify, and source SHA-256', { timeout: 240000 }, async (t) => {
  const blenderBin = findBlender();
  const browserBin = findBrowser();
  if (!existsSync(blenderBin)) throw new Error(`Blender unavailable: ${blenderBin}`);
  if (!existsSync(browserBin)) throw new Error(`Browser unavailable: ${browserBin}`);

  const { bake } = await import('../tools/bake.js');
  const dir = mkdtempSync(join(tmpdir(), 'dango-v03-real-'));
  const srcGlb = join(dir, 'pedestal.glb');
  const sceneFile = join(dir, 'scene.json');
  writeFileSync(srcGlb, buildMatteCubeGlb(1.6));
  const srcHash0 = sha256(srcGlb);

  const makeScene = (westAt, eastAt) => ({
    name: 'v03-dual-bake',
    win: 'none',
    sky: 'night',
    backdrop: 'none',
    timer: false,
    camera: { offset: [0, 1.8, 8.8] },
    player: { at: [0, 0.1, 4.5], hidden: true },
    models: [
      { id: 'west', file: 'pedestal.glb', at: westAt, collider: 'box' },
      { id: 'east', file: 'pedestal.glb', at: eastAt, collider: 'box' },
    ],
    things: [
      { id: 'floor', box: [30, 1, 30], at: [0, -0.5, 0], color: '#2a2d34' },
      // Single offset warm lamp positioned right beside x = -3.4
      { id: 'offsetLamp', kind: 'light', at: [-3.4, 2.0, 1.6], color: '#fff0d4', power: 8, reach: 14, halo: 0 },
    ],
  });

  let browser = null;
  const measureLuma = async (page, boxRect) => {
    const png = decode(await page.screenshot());
    let sum = 0;
    let count = 0;
    const x0 = Math.max(0, Math.floor(boxRect.x));
    const x1 = Math.min(png.w - 1, Math.ceil(boxRect.x + boxRect.w));
    const y0 = Math.max(0, Math.floor(boxRect.y));
    const y1 = Math.min(png.h - 1, Math.ceil(boxRect.y + boxRect.h));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const i = (y * png.w + x) * 4;
        sum += 0.2126 * png.d[i] + 0.7152 * png.d[i + 1] + 0.0722 * png.d[i + 2];
        count++;
      }
    }
    return count ? +(sum / count).toFixed(2) : 0;
  };

  try {
    // Phase 1: west near offset lamp [-2.6, 0.8, 0], east far [3.2, 0.8, 0]
    writeFileSync(sceneFile, JSON.stringify(makeScene([-2.6, 0.8, 0], [3.2, 0.8, 0]), null, 2));
    const res1 = await bake(sceneFile, { size: 256, samples: 16 });
    t.diagnostic(`Phase 1 bake: ${JSON.stringify(res1)}`);
    assert.equal(res1.length, 2);
    const west1 = res1.find((r) => r.id === 'west');
    const east1 = res1.find((r) => r.id === 'east');
    assert.equal(west1.file, 'pedestal.west.lit.glb');
    assert.equal(east1.file, 'pedestal.east.lit.glb');
    assert.ok(west1.mean > east1.mean * 1.4, `Phase 1 baked lightmap: west (${west1.mean}) must be brighter than east (${east1.mean})`);
    assert.equal(sha256(srcGlb), srcHash0, 'source pedestal.glb must stay byte-identical after Phase 1 bake');

    // Render Phase 1 in real Chromium and measure rendered pixel luminance of west vs east + reload check
    const port1 = await freePort();
    const srv1 = await startServe(sceneFile, port1);
    const errors = [];
    browser = await chromium.launch({ executablePath: browserBin, args: FLAGS });
    try {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port1}/`);
      await page.waitForFunction(() => Boolean(window.__dango) && !window.__dango.error, null, { timeout: 45000 });
      await page.evaluate(() => { window.__dango.see([0.3, 1.9, 8.6], [0.3, 0.8, 0]); });
      await page.waitForTimeout(350);

      const rects1 = await page.evaluate(() => {
        const d = window.__dango;
        const proj = (p) => {
          const v = d.camera.position.clone().set(p[0], p[1], p[2]).project(d.camera);
          return { x: (v.x + 1) * innerWidth / 2 - 28, y: (1 - v.y) * innerHeight / 2 - 28, w: 56, h: 56 };
        };
        return { west: proj([-2.6, 0.8, 0]), east: proj([3.2, 0.8, 0]) };
      });
      const lumaW1 = await measureLuma(page, rects1.west);
      const lumaE1 = await measureLuma(page, rects1.east);
      t.diagnostic(`Phase 1 rendered luma: west=${lumaW1}, east=${lumaE1}`);
      assert.ok(lumaW1 > lumaE1 + 12, `Phase 1 rendered pixels: west (${lumaW1}) must be visibly brighter than east (${lumaE1})`);

      // Reload check: must stay error-free and preserve brightness order
      await page.reload();
      await page.waitForFunction(() => Boolean(window.__dango) && !window.__dango.error, null, { timeout: 45000 });
      await page.evaluate(() => { window.__dango.see([0.3, 1.9, 8.6], [0.3, 0.8, 0]); });
      await page.waitForTimeout(350);
      const lumaW1Reload = await measureLuma(page, rects1.west);
      const lumaE1Reload = await measureLuma(page, rects1.east);
      t.diagnostic(`Phase 1 reload luma: west=${lumaW1Reload}, east=${lumaE1Reload}`);
      assert.ok(lumaW1Reload > lumaE1Reload + 12, 'reload must preserve baked lighting difference');
      await page.close();
    } finally {
      if (srv1.exitCode === null) srv1.kill();
    }

    // Phase 2: Move instances (swap west -> far [3.2, 0.8, 0], east -> near [-2.6, 0.8, 0]) and re-bake!
    const movedScene = JSON.parse(readFileSync(sceneFile, 'utf8'));
    movedScene.models.find((m) => m.id === 'west').at = [3.2, 0.8, 0];
    movedScene.models.find((m) => m.id === 'east').at = [-2.6, 0.8, 0];
    writeFileSync(sceneFile, JSON.stringify(movedScene, null, 2));

    const res2 = await bake(sceneFile, { size: 256, samples: 16 });
    t.diagnostic(`Phase 2 bake (repositioned): ${JSON.stringify(res2)}`);
    const west2 = res2.find((r) => r.id === 'west');
    const east2 = res2.find((r) => r.id === 'east');
    assert.ok(east2.mean > west2.mean * 1.4, `Phase 2 repositioned lightmap: east (${east2.mean}) must now be brighter than west (${west2.mean})`);
    assert.equal(sha256(srcGlb), srcHash0, 'source pedestal.glb must STILL stay byte-identical after Phase 2 re-bake');

    // Render Phase 2 and verify pixel brightness flipped cleanly
    const port2 = await freePort();
    const srv2 = await startServe(sceneFile, port2);
    try {
      const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
      page.on('pageerror', (e) => errors.push(e.message));
      page.on('console', (m) => { if (m.type() === 'error' && !/ReadPixels|powerPreference/.test(m.text())) errors.push(m.text()); });
      await page.goto(`http://127.0.0.1:${port2}/`);
      await page.waitForFunction(() => Boolean(window.__dango) && !window.__dango.error, null, { timeout: 45000 });
      await page.evaluate(() => { window.__dango.see([0.3, 1.9, 8.6], [0.3, 0.8, 0]); });
      await page.waitForTimeout(350);
      const rects2 = await page.evaluate(() => {
        const d = window.__dango;
        const proj = (p) => {
          const v = d.camera.position.clone().set(p[0], p[1], p[2]).project(d.camera);
          return { x: (v.x + 1) * innerWidth / 2 - 28, y: (1 - v.y) * innerHeight / 2 - 28, w: 56, h: 56 };
        };
        return { east: proj([-2.6, 0.8, 0]), west: proj([3.2, 0.8, 0]) };
      });
      const lumaE2 = await measureLuma(page, rects2.east);
      const lumaW2 = await measureLuma(page, rects2.west);
      t.diagnostic(`Phase 2 rendered luma (swapped): east=${lumaE2}, west=${lumaW2}`);
      assert.ok(lumaE2 > lumaW2 + 12, `Phase 2 rendered pixels: east (${lumaE2}) must now be brighter than west (${lumaW2})`);
      await page.close();
    } finally {
      if (srv2.exitCode === null) srv2.kill();
    }

    // Phase 3: Offline `dango pack scene.json baked.html --verify`
    const packedHtml = join(dir, 'baked.html');
    const pack = spawnSync(process.execPath, [DANGO, 'pack', sceneFile, packedHtml, '--verify'], {
      cwd: dir,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 120000,
    });
    assert.equal(pack.status, 0, `dango pack --verify failed:\n${pack.stdout}\n${pack.stderr}`);
    assert.equal(existsSync(packedHtml), true);
    const htmlContent = readFileSync(packedHtml, 'utf8');
    assert.match(htmlContent, /pedestal\.west\.lit\.glb/);
    assert.match(htmlContent, /pedestal\.east\.lit\.glb/);
    assert.equal(sha256(srcGlb), srcHash0, 'source pedestal.glb byte-identical after pack --verify');
    assert.deepEqual(errors, [], `unexpected browser errors: ${errors.join(' | ')}`);
  } finally {
    if (browser) await Promise.race([browser.close(), new Promise((r) => setTimeout(r, 3000))]);
    rmSync(dir, { recursive: true, force: true });
  }
});
