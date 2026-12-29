// dango bake: Blender works out how the lamps and glowing things of a level light its models. The result is one picture inside the .glb.
import { spawn } from 'node:child_process'; import { createHash } from 'node:crypto'; import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { blender } from './browser.js'; import { normalize } from '../engine/schema.js'; import { parseJson, sameBom } from './json.js';

/** Puts a picture into a .glb and notes it in the file's extras. */
export function withPicture(glb, picture, note) {
  const len = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + len).toString()), at = 20 + len, bin = glb.subarray(at + 8, at + 8 + glb.readUInt32LE(at)), pad = (b, c) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4), c)]) : b), first = pad(bin, 0);
  (json.bufferViews ??= []).push({ buffer: 0, byteOffset: first.length, byteLength: picture.length }); (json.images ??= []).push({ bufferView: json.bufferViews.length - 1, mimeType: 'image/webp', name: 'light' }); (json.textures ??= []).push({ source: json.images.length - 1 });
  json.extras = { ...json.extras, dangoLight: { texture: json.textures.length - 1, ...note } }; const body = pad(Buffer.concat([first, picture]), 0); json.buffers[0].byteLength = body.length; const head = pad(Buffer.from(JSON.stringify(json)), 0x20), chunk = (type, b) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(type, 4); return [h, b]; };
  const top = Buffer.alloc(12); top.write('glTF', 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(12 + 16 + head.length + body.length, 8); return Buffer.concat([top, ...chunk(0x4e4f534a, head), ...chunk(0x004e4942, body)]);
}
/** Starts Blender with one of the scripts next to this file and waits for its answer. */
export async function inBlender(script, args) {
  let log = ''; const p = spawn(blender(), ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '3', '-P', join(dirname(fileURLToPath(import.meta.url)), script), '--', ...args]); p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
  const code = await new Promise((ok, no) => { p.on('close', ok); p.on('error', no); }), done = /DANGO_RESULT (.*)/.exec(log); if (process.env.DANGO_LOG) console.log(log); if (code || !done) throw new Error(/DANGO_ERROR (.*)/.exec(log)?.[1] ?? `Blender failed (${code}):\n${log.slice(-900)}`); return JSON.parse(done[1]);
}
/** Lamps of a level as Blender needs them. back: moves a place into the space of the model. */
const lamps = (scene, night, scale = 1, back = (p) => p) => scene.lights.map((l) => ({ at: back(l.at), ...(l.to ? { to: back(l.to), angle: l.angle } : {}), ...(l.panel ? { panel: l.panel.map((n) => n / scale) } : {}), color: rgb(l.color), power: l.power * (l.panel ? l.panel[0] * l.panel[1] * 0.75 : l.reach * (l.to ? 2 : 1)) * (night ? 3 : 1.5) / scale ** 2 }));
const dark = (scene) => /night|city/.test(scene.sky);
/** dango render: a path traced picture (.png .jpg .webp), film (.mp4) or sky (.hdr .exr .jpg with --sky) of a .blend, .glb or level. */
export async function render(file, out, o) {
  const job = { models: [], ...o, out: resolve(out) }; if (/\.json$/i.test(file)) {
    const { scene, errors } = normalize(parseJson(readFileSync(file, 'utf8'))); if (errors.length) throw new Error(errors.join('\n')); const night = dark(scene), P = scene.player, first = scene.camera.first, eye = first ? [P.at[0], P.at[1] + P.height * 0.88, P.at[2]] : P.at.map((v, i) => v + (i === 1 ? 1 : 0) + scene.camera.offset[i]);
    Object.assign(job, { night, lights: lamps(scene, night), models: scene.models.map((m) => ({ ...m, file: resolve(dirname(file), m.from ?? m.file) })), boxes: scene.things.filter((t) => t.box && !t.hidden && t.kind === 'solid').map((t) => ({ box: t.box, at: t.at, yaw: t.yaw, color: rgb(t.color && t.color !== '#8fa3b8' ? t.color : '#a8a49c'), rough: { chrome: 0.03, marble: 0.16, gold: 0.18, tiles: 0.35, asphalt: 0.8 }[t.finish ?? t.skin] ?? 0.7 })), from: o.from ?? eye, to: o.to ?? (first ? scene.camera.look ?? [P.at[0], eye[1], P.at[2] - 5] : [P.at[0], P.at[1] + 1, P.at[2]]), fov: o.fov ?? scene.camera.fov ?? 50 });
  } else job.models = [{ file: resolve(file) }];
  for (const m of job.models) if (!existsSync(m.file)) throw new Error(`file not found: ${m.file}`); if (!/\.(png|jpg|webp|hdr|exr|mp4)$/i.test(out)) throw new Error('the output must end in .png, .jpg, .webp, .mp4 or, for a sky, .hdr or .exr'); if (!/\.(blend|glb|gltf|json)$/i.test(file)) throw new Error('render takes a .blend, a .glb or a scene.json');
  const tmp = mkdtempSync(join(tmpdir(), 'dango-render-')), note = join(tmp, 'job.json'); writeFileSync(note, JSON.stringify(job)); try { return await inBlender('render.py', [note]); } finally { wipe(tmp); }
}
const rgb = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
/** The JSON part of a .glb, or null when the bytes are not a whole .glb. */
const glbJson = (b) => { try { if (b.length < 28 || b.toString('latin1', 0, 4) !== 'glTF' || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length || b.readUInt32LE(16) !== 0x4e4f534a) return null; return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()); } catch { return null; } };
const print = (f) => (existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : null), same = (f) => (process.platform === 'win32' ? resolve(f).toLowerCase() : resolve(f));
/** Copied beside it, then swapped in: the file is either as it was or as it should be. */
/** A work folder away, one file at a time: rmSync with recursive leaves it, without a word, when its path has letters beyond ASCII (Node 24 on Windows; a Chinese user name puts the temp folder there). */
const wipe = (dir) => { let list; try { list = readdirSync(dir, { withFileTypes: true }); } catch { return; } for (const e of list) { const p = join(dir, e.name); if (e.isDirectory()) wipe(p); else try { unlinkSync(p); } catch {} } try { rmdirSync(dir); } catch {} };
const put = (from, to) => { const t = join(dirname(to), `.${basename(to)}.${process.pid}.tmp`); try { if (Buffer.isBuffer(from) || typeof from !== 'string') writeFileSync(t, from); else copyFileSync(from, t); renameSync(t, to); } catch (e) { try { unlinkSync(t); } catch {} throw e; } };
/**
 * Bakes the models of a level in three steps, so that a failure leaves everything as it was:
 * 1. every model's source, output and owner are worked out, and any clash stops it before Blender starts;
 * 2. Blender bakes all of them into a folder of its own, and each result is checked;
 * 3. only then are the files and scene.json swapped in, after checking that nobody changed them meanwhile. If one write fails, the others are put back.
 * Copies of one model in different places get one file each (room.west.lit.glb), because their light differs.
 */
export async function bake(file, { size = 2048, samples = 256, only = null } = {}) {
  const home = dirname(resolve(file)), old = readFileSync(file, 'utf8'), raw = parseJson(old), { scene, errors } = normalize(raw); if (errors.length) throw new Error(errors.join('\n')); const all = scene.models, list = all.filter((m) => !only || m.id === only); if (!list.length) throw new Error(only ? `no model "${only}"` : 'the scene has no "models" to bake');
  const outside = (f) => { const r = relative(home, f); return !r || r.startsWith('..') || isAbsolute(r); }, source = (m) => resolve(home, m.from ?? m.file), who = (m, i) => (m.id ? `"${m.id}"` : `models[${i}]`);
  const uses = new Map(), files = new Map(); for (const [i, m] of all.entries()) { uses.set(same(source(m)), (uses.get(same(source(m))) ?? 0) + 1); files.set(same(resolve(home, m.file)), [...(files.get(same(resolve(home, m.file))) ?? []), i]); }
  const sources = new Set([...uses.keys(), same(file)]), jobs = [], wrong = [];
  for (const m of list) {
    const i = all.indexOf(m), name0 = m.from ?? m.file, src = source(m), tag = m.id /* letters, digits, _ . - (schema) */, name = name0.replace(/\.glb$/i, uses.get(same(src)) > 1 ? `.${tag}.lit.glb` : '.lit.glb'), to = resolve(home, name), w = who(m, i);
    if (outside(src) || outside(to)) { wrong.push(`${w}: "${name0}" is outside the game folder; bake reads and writes only inside it.`); continue; }
    if (!existsSync(src)) { wrong.push(`${w}: model file not found: ${name0}`); continue; }
    const json = glbJson(readFileSync(src)); if (!json) { wrong.push(`${w}: ${name0} is not a whole .glb file.`); continue; }
    if (json.extras?.dangoLight) { wrong.push(`${w}: ${name0} already has baked light in it (it came out of a bake). Set "from" to the unlit file it was made from, so the light is not baked in twice.`); continue; }
    const others = (files.get(same(to)) ?? []).filter((x) => x !== i), note = existsSync(to) ? glbJson(readFileSync(to))?.extras?.dangoLight : null;
    const mine = !others.length && ((m.from && same(resolve(home, m.file)) === same(to)) || (note?.scene === basename(file) && note?.model === tag && note?.source === name0));
    const elsewhere = !others.length && same(resolve(home, m.file)) !== same(to) && scene.files.some((f) => same(resolve(home, f)) === same(to)); /* a walker, the player, clips or a picture of this level */
    if (others.length) wrong.push(`${w}: the result would be ${name}, which ${others.map((x) => who(all[x], x)).join(' and ')} use${others.length > 1 ? '' : 's'}; it was kept.`);
    else if (elsewhere) wrong.push(`${w}: the result would be ${name}, which ${basename(file)} uses for something else (a walker, the player, clips); it was kept.`);
    else if (sources.has(same(to))) wrong.push(`${w}: the result would be ${name}, which is a source file of this level; it was kept.`);
    else if (existsSync(to) && !mine) wrong.push(`${w}: ${name} is already there and is not an earlier bake of this model (another level, a copy or a file of your own); it was kept. Move or rename it, then bake again.`);
    const twin = jobs.find((j) => same(j.to) === same(to)); if (twin) wrong.push(`${w}: the result would be ${name}, the same file as for ${twin.w} (ids that differ only in capitals); give one of them another id.`);
    jobs.push({ m, i, w, tag, name0, name, src, to, at: print(src), was: print(to) });
  }
  if (wrong.length) throw new Error(`nothing was baked, no file was changed:\n${wrong.join('\n')}`);
  const bin = process.env.BLENDER_EXE || blender() /* the same as blender() does; read here so that the file checks run in test:light too */, night = dark(scene), tmp = mkdtempSync(join(tmpdir(), 'dango-bake-')), placed = [], out = [];
  try {
    for (const [n, j] of jobs.entries()) {
      const m = j.m, a = -m.yaw * Math.PI / 180, back = (p) => { const [x, y, z] = p.map((v, i) => (v - m.at[i]) / m.scale); return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]; };
      const dir = join(tmp, String(n)), job = join(dir, 'job.json'), picture = join(dir, 'light.webp'), made = join(dir, 'out.glb'); mkdirSync(dir); writeFileSync(job, JSON.stringify({ glb: j.src, out: made, picture, size, samples, lights: lamps(scene, night, m.scale, back) }));
      let log = ''; const p = spawn(bin, ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '3', '-P', join(dirname(fileURLToPath(import.meta.url)), 'bake_light.py'), '--', job]); p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d));
      const code = await new Promise((ok, no) => { p.on('close', ok); p.on('error', (e) => no(new Error(`Blender did not start (${bin}): ${e.code ?? e.message}. Install it, or set BLENDER_EXE to its program file.`))); });
      if (code || !existsSync(picture + '.json') || !existsSync(made)) throw new Error(`${j.w}: ${/DANGO_ERROR (.*)/.exec(log)?.[1] ?? `Blender failed (${code}):\n${log.slice(-900)}`}`); if (process.env.DANGO_LOG) console.log(log.match(/>> .*|not smoothed.*/g)?.join('\n'));
      const note = JSON.parse(readFileSync(picture + '.json')), glb = withPicture(readFileSync(made), readFileSync(picture), { top: note.top, scene: basename(file), model: j.tag, source: j.name0 }), got = glbJson(glb);
      if (!got?.extras?.dangoLight || !got.textures?.[got.extras.dangoLight.texture]) throw new Error(`${j.w}: what Blender made is not a whole .glb with its light picture`);
      writeFileSync((j.ready = join(dir, 'lit.glb')), glb); j.note = note;
    }
    const meanwhile = (what) => { throw new Error(`${what} was changed while baking (by an editor or another program); bake again`); };
    if (readFileSync(file, 'utf8') !== old) meanwhile(basename(file)); for (const j of jobs) { if (print(j.src) !== j.at) meanwhile(j.name0); if (print(j.to) !== j.was) meanwhile(j.name); }
    for (const [n, j] of jobs.entries()) {
      const back = j.was === null ? null : join(tmp, `${n}.was.glb`); if (back) copyFileSync(j.to, back);
      try { put(j.ready, j.to); } catch (e) { throw new Error(`${j.name} could not be written (${e.code ?? e.message})`); } placed.push({ to: j.to, back });
      const own = raw.models[j.i]; own.from = j.name0; own.file = j.name; out.push({ id: j.m.id ?? `models[${j.i}]`, file: j.name, ...j.note });
    }
    if (readFileSync(file, 'utf8') !== old) meanwhile(basename(file));
    try { put(Buffer.from(sameBom(old, JSON.stringify(raw, null, 1))), file); } catch (e) { throw new Error(`${basename(file)} could not be written (${e.code ?? e.message})`); }
  } catch (e) {
    const stuck = []; for (const p of placed.reverse()) try { if (p.back) put(p.back, p.to); else unlinkSync(p.to); } catch (x) { stuck.push(`${relative(home, p.to)} (${x.code ?? x.message})`); }
    throw new Error(`${e.message}\n${stuck.length ? `These could not be put back and are now the new bake: ${stuck.join(', ')}. ${basename(file)} is as it was.` : `Nothing was changed: ${basename(file)} and the model files are as they were.`}`);
  } finally { wipe(tmp); }
  return out;
}
