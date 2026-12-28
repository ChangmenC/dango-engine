// Models from the web are often squeezed (Draco, meshopt, KTX2 pictures). dango import small.glb plain.glb writes the same model in the plain form that physics and every browser can read.
import { readFileSync } from 'node:fs'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { createRequire } from 'node:module'; import { crc32, deflateSync } from 'node:zlib';
const PACKED = ['EXT_meshopt_compression', 'KHR_meshopt_compression', 'KHR_draco_mesh_compression', 'KHR_texture_basisu'], WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT2: 4, MAT3: 9, MAT4: 16 }, TYPES = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

const chunk = (name, d) => { const b = Buffer.alloc(d.length + 12); b.writeUInt32BE(d.length); b.write(name, 4, 'latin1'); b.set(d, 8); b.writeUInt32BE(crc32(b.subarray(4, d.length + 8)), d.length + 8); return b; };
/** Four channels, because see-through parts live in the fourth. */
function png(w, h, rgba) {
  let see = false; for (let i = 3; i < rgba.length; i += 4) if (rgba[i] < 255) { see = true; break; } const n = see ? 4 : 3, row = w * n, raw = Buffer.alloc((row + 1) * h), px = (x, y, k) => rgba[(y * w + x) * 4 + k];
  for (let y = 0, q = 0; y < h; y++) { raw[q++] = y ? 2 : 0; for (let x = 0; x < w; x++) for (let k = 0; k < n; k++) raw[q++] = px(x, y, k) - (y ? px(x, y - 1, k) : 0); }
  const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head.set([8, see ? 6 : 2, 0, 0, 0], 8); return Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

/** three: the folder of the three package, which brings the decoders. Returns { glb, done: what was unpacked }. */
export async function unpack(bytes, three) {
  const b = Buffer.from(bytes); if (b.length < 20 || b.readUInt32LE(0) !== 0x46546c67) throw new Error('not a GLB file.');
  const jsonLen = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + jsonLen)), bin = b.subarray(28 + jsonLen), libs = join(three, 'examples/jsm/libs'), done = new Set(), used = new Set([...(j.extensionsUsed ?? []), ...(j.extensionsRequired ?? [])]);
  /** The decoders are old-style scripts inside a package of new-style ones. */
  const old = async (path, name, wasm) => new Function('require', '__dirname', '__filename', `${readFileSync(join(libs, path), 'utf8')};return ${name}`)(createRequire(import.meta.url), libs, path)(wasm ? { wasmBinary: readFileSync(join(libs, wasm)) } : {});
  const data = [];
  for (const [i, v] of (j.bufferViews ?? []).entries()) {
    const m = v.extensions?.EXT_meshopt_compression ?? v.extensions?.KHR_meshopt_compression;
    if (m) { const { MeshoptDecoder: D } = await import(pathToFileURL(join(libs, 'meshopt_decoder.module.js')).href); await D.ready; const out = new Uint8Array(m.count * m.byteStride); D.decodeGltfBuffer(out, m.count, m.byteStride, bin.subarray(m.byteOffset ?? 0, (m.byteOffset ?? 0) + m.byteLength), m.mode, m.filter ?? 'NONE'); data[i] = out; delete v.extensions; done.add('meshopt'); }
    else { if (v.buffer) throw new Error('keeps data in a second file; export it as one .glb.'); data[i] = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); }
  }
  const view = (bytes) => { j.bufferViews.push({}); return data.push(bytes) - 1; };

  let D = null; for (const mesh of j.meshes ?? []) for (const p of mesh.primitives) {
    const d = p.extensions?.KHR_draco_mesh_compression; if (!d) continue; D ??= await old('draco/gltf/draco_decoder.js', 'DracoDecoderModule'); done.add('Draco');
    const src = data[d.bufferView], buf = new D.DecoderBuffer(), dec = new D.Decoder(), g = new D.Mesh(); buf.Init(new Int8Array(src), src.length); const ok = dec.DecodeBufferToMesh(buf, g); if (!ok.ok()) throw new Error(`a mesh cannot be unpacked (${ok.error_msg()}).`);
    const put = (index, T, n, fill) => { const a = j.accessors[index], size = n * WIDTH[a.type] * T.BYTES_PER_ELEMENT, at = D._malloc(size); fill(at, size); a.bufferView = view(new Uint8Array(D.HEAPU8.buffer, at, size).slice()); a.byteOffset = 0; a.count = n; D._free(at); };
    if (p.indices !== undefined) { j.accessors[p.indices].componentType = 5125; put(p.indices, Uint32Array, g.num_faces() * 3, (at, size) => dec.GetTrianglesUInt32Array(g, size, at)); }
    for (const [name, id] of Object.entries(d.attributes)) { const a = j.accessors[p.attributes[name]], T = TYPES[a.componentType], kind = { 5120: D.DT_INT8, 5121: D.DT_UINT8, 5122: D.DT_INT16, 5123: D.DT_UINT16, 5125: D.DT_UINT32, 5126: D.DT_FLOAT32 }[a.componentType]; put(p.attributes[name], T, g.num_points(), (at, size) => dec.GetAttributeDataArrayForAllPoints(g, dec.GetAttributeByUniqueId(g, id), kind, size, at)); }
    delete p.extensions.KHR_draco_mesh_compression; if (!Object.keys(p.extensions).length) delete p.extensions; for (const o of [g, dec, buf]) D.destroy(o);
  }

  let B = null; for (const im of j.images ?? []) {
    if (im.mimeType !== 'image/ktx2' || im.bufferView === undefined) continue; if (!B) { B = await old('basis/basis_transcoder.js', 'BASIS', 'basis/basis_transcoder.wasm'); B.initializeBasis(); } done.add('KTX2');
    const f = new B.KTX2File(new Uint8Array(data[im.bufferView])); if (!f.isValid() || !f.startTranscoding()) throw new Error(`picture "${im.name ?? ''}" is a kind of KTX2 that cannot be unpacked.`);
    const w = f.getWidth(), h = f.getHeight(), RGBA = 13, px = new Uint8Array(f.getImageTranscodedSizeInBytes(0, 0, 0, RGBA)); if (!f.transcodeImage(px, 0, 0, 0, RGBA, 0, -1, -1)) throw new Error('a picture cannot be unpacked.'); f.close(); f.delete(); im.bufferView = view(png(w, h, px)); im.mimeType = 'image/png';
  }
  for (const t of j.textures ?? []) { const s = t.extensions?.KHR_texture_basisu; if (!s) continue; t.source = s.source; delete t.extensions.KHR_texture_basisu; if (!Object.keys(t.extensions).length) delete t.extensions; }

  // Only what is still used is written.
  const refs = [...(j.accessors ?? []).flatMap((a) => [a, a.sparse?.indices, a.sparse?.values]), ...(j.images ?? [])].filter((o) => o?.bufferView !== undefined), order = new Map(), views = [], out = []; let at = 0;
  for (const o of refs) { if (!order.has(o.bufferView)) { const d = data[o.bufferView], { byteStride, target, name } = j.bufferViews[o.bufferView]; order.set(o.bufferView, views.push({ buffer: 0, byteOffset: at, byteLength: d.length, ...(byteStride && { byteStride }), ...(target && { target }), ...(name && { name }) }) - 1); const gap = -d.length & 3; out.push(d, Buffer.alloc(gap)); at += d.length + gap; } o.bufferView = order.get(o.bufferView); }
  for (const k of ['extensionsUsed', 'extensionsRequired']) if (j[k]) { j[k] = j[k].filter((e) => !PACKED.includes(e)); if (!j[k].length) delete j[k]; }
  const left = [...used].filter((e) => /compress|basisu/i.test(e) && !PACKED.includes(e)); if (left.length) throw new Error(`uses ${left.join(', ')}, which cannot be unpacked.`);
  j.bufferViews = views; j.buffers = [{ byteLength: at }]; let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc(-text.length & 3, 32)]); const head = Buffer.alloc(20), mid = Buffer.alloc(8); head.writeUInt32LE(0x46546c67); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.writeUInt32LE(0x4e4f534a, 16); mid.writeUInt32LE(at); mid.writeUInt32LE(0x4e4942, 4);
  return { glb: Buffer.concat([head, text, mid, ...out]), done: [...done] };
}
