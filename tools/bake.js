// dango bake: Blender works out how the lamps and glowing things of a level light its models. The result is one picture inside the .glb.
import { spawn } from 'node:child_process'; import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join, resolve } from 'node:path'; import { fileURLToPath } from 'node:url';
import { blender } from './browser.js'; import { normalize } from '../engine/schema.js';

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
    const { scene, errors } = normalize(JSON.parse(readFileSync(file, 'utf8'))); if (errors.length) throw new Error(errors.join('\n')); const night = dark(scene), P = scene.player, first = scene.camera.first, eye = first ? [P.at[0], P.at[1] + P.height * 0.88, P.at[2]] : P.at.map((v, i) => v + (i === 1 ? 1 : 0) + scene.camera.offset[i]);
    Object.assign(job, { night, lights: lamps(scene, night), models: scene.models.map((m) => ({ ...m, file: resolve(dirname(file), m.from ?? m.file) })), boxes: scene.things.filter((t) => t.box && !t.hidden && t.kind === 'solid').map((t) => ({ box: t.box, at: t.at, yaw: t.yaw, color: rgb(t.color && t.color !== '#8fa3b8' ? t.color : '#a8a49c'), rough: { chrome: 0.03, marble: 0.16, gold: 0.18, tiles: 0.35, asphalt: 0.8 }[t.finish ?? t.skin] ?? 0.7 })), from: o.from ?? eye, to: o.to ?? (first ? scene.camera.look ?? [P.at[0], eye[1], P.at[2] - 5] : [P.at[0], P.at[1] + 1, P.at[2]]), fov: o.fov ?? scene.camera.fov ?? 50 });
  } else job.models = [{ file: resolve(file) }];
  for (const m of job.models) if (!existsSync(m.file)) throw new Error(`file not found: ${m.file}`); if (!/\.(png|jpg|webp|hdr|exr|mp4)$/i.test(out)) throw new Error('the output must end in .png, .jpg, .webp, .mp4 or, for a sky, .hdr or .exr'); if (!/\.(blend|glb|gltf|json)$/i.test(file)) throw new Error('render takes a .blend, a .glb or a scene.json');
  const tmp = mkdtempSync(join(tmpdir(), 'dango-render-')), note = join(tmp, 'job.json'); writeFileSync(note, JSON.stringify(job)); try { return await inBlender('render.py', [note]); } finally { rmSync(tmp, { recursive: true, force: true }); }
}
const rgb = (hex) => [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
export async function bake(file, { size = 2048, samples = 256, only = null } = {}) {
  const raw = JSON.parse(readFileSync(file, 'utf8')), { scene, errors } = normalize(raw); if (errors.length) throw new Error(errors.join('\n')); const list = scene.models.filter((m) => !only || m.id === only); if (!list.length) throw new Error(only ? `no model "${only}"` : 'the scene has no "models" to bake');
  const night = dark(scene), out = [];
  for (const m of list) {
    const src = resolve(dirname(file), m.from ?? m.file), name = (m.from ?? m.file).replace(/\.glb$/i, '.lit.glb'), to = resolve(dirname(file), name); if (!existsSync(src)) throw new Error(`model file not found: ${src}`);
    const a = -m.yaw * Math.PI / 180, back = (p) => { const [x, y, z] = p.map((v, i) => (v - m.at[i]) / m.scale); return [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)]; };
    const tmp = mkdtempSync(join(tmpdir(), 'dango-bake-')), job = join(tmp, 'job.json'), picture = join(tmp, 'light.webp'); writeFileSync(job, JSON.stringify({ glb: src, out: join(tmp, 'out.glb'), picture, size, samples, lights: lamps(scene, night, m.scale, back) }));
    let log = ''; const p = spawn(blender(), ['-b', '--factory-startup', '--disable-autoexec', '--python-exit-code', '3', '-P', join(dirname(fileURLToPath(import.meta.url)), 'bake_light.py'), '--', job]); p.stdout.on('data', (d) => (log += d)); p.stderr.on('data', (d) => (log += d)); const code = await new Promise((ok, no) => { p.on('close', ok); p.on('error', no); });
    if (code || !existsSync(picture + '.json')) throw new Error(/DANGO_ERROR (.*)/.exec(log)?.[1] ?? `Blender failed (${code}):\n${log.slice(-900)}`); if (process.env.DANGO_LOG) console.log(log.match(/>> .*|not smoothed.*/g)?.join('\n'));
    const note = JSON.parse(readFileSync(picture + '.json')); writeFileSync(to, withPicture(readFileSync(join(tmp, 'out.glb')), readFileSync(picture), { top: note.top })); rmSync(tmp, { recursive: true, force: true });
    const own = raw.models.find((x) => x.id === m.id); own.from = m.from ?? m.file; own.file = name; out.push({ id: m.id, file: name, ...note });
  }
  writeFileSync(file, JSON.stringify(raw, null, 1)); return out;
}
