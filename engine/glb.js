// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Small GLB reader for physics and checks (positions, indices, node tree, extras). No DOM, no Three.js.
const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const WIDTH = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const compose = (t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) => {
  const [x, y, z, w] = q;
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0,
    2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0,
    2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, t[0], t[1], t[2], 1];
};
export const yawQuat = (deg) => [0, Math.sin(deg * Math.PI / 360), 0, Math.cos(deg * Math.PI / 360)];

// Collider hints. 1) custom property "collider"/"kind"/... on the object (glTF extras: Blender, Maya, Houdini...)
// 2) name suffix, for software that cannot export custom properties: -col -hull -box -colonly -nocol -water (sea surface) -rigid (movable) -coin -goal -hazard -spring -checkpoint
const SUFFIX = { col: { collider: 'mesh' }, hull: { collider: 'hull' }, box: { collider: 'box' }, colonly: { collider: 'mesh', hidden: true }, convcolonly: { collider: 'hull', hidden: true }, nocol: { collider: 'none' }, water: { collider: 'none' }, rigid: { collider: 'hull', mass: 2 }, coin: { kind: 'coin' }, goal: { kind: 'goal' }, hazard: { kind: 'hazard' }, spring: { kind: 'spring' }, checkpoint: { kind: 'checkpoint' } };
export function hints(name = '', extras = {}) {
  const m = /[-_](col|hull|box|colonly|convcolonly|nocol|water|rigid|coin|goal|hazard|spring|checkpoint)(?:\.?\d+)?$/i.exec(name);
  const out = m ? { ...SUFFIX[m[1].toLowerCase()] } : {};
  if (/^(COL|UCX|UBX|USP|UCP)_/.test(name)) Object.assign(out, { collider: name.startsWith('UBX') ? 'box' : 'hull', hidden: true }); // the way Unity and Unreal projects name them
  for (const k of ['collider', 'kind', 'mass', 'power', 'hidden']) if (extras?.[k] !== undefined) out[k] = extras[k];
  return out;
}

/** Returns { parts: [{ name, positions, indices, hint }], stats } with every transform applied. */
export function readGlb(buffer, root = compose()) {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.byteLength < 20 || dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB file (export as "glTF Binary (.glb)").');
  const jsonLen = dv.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(u8.subarray(20, 20 + jsonLen)));
  const bin = u8.subarray(20 + jsonLen + 8);
  const packed = (json.extensionsRequired ?? []).filter((e) => /draco|meshopt|basisu/i.test(e));
  if (packed.length) throw new Error(`uses ${packed.join(', ')} compression. Unpack it once: dango import small.glb plain.glb, then use plain.glb.`);
  const read = (i) => {
    const a = json.accessors[i], T = COMP[a.componentType], n = WIDTH[a.type], out = new Float64Array(a.count * n);
    if (a.sparse) throw new Error('uses sparse accessors; re-export without them.');
    if (a.bufferView === undefined) return out;
    const v = json.bufferViews[a.bufferView], size = T.BYTES_PER_ELEMENT, stride = v.byteStride ?? size * n;
    const base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), d = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    const norm = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
    for (let e = 0; e < a.count; e++) for (let c = 0; c < n; c++) out[e * n + c] = d[get](base + e * stride + c * size, true) / norm;
    return out;
  };
  const parts = [], stats = { meshes: 0, triangles: 0, materials: json.materials?.length ?? 0, textures: json.images?.length ?? 0, animations: json.animations?.length ?? 0, bytes: u8.byteLength };
  const walk = (idx, parent, inherited) => {
    const node = json.nodes[idx], m = mul(parent, node.matrix ?? compose(node.translation, node.rotation, node.scale));
    const hint = { ...inherited, ...hints(node.name, node.extras) };
    if (node.mesh !== undefined) {
      const mesh = json.meshes[node.mesh], pos = [], idxs = [];
      for (const p of mesh.primitives) {
        if ((p.mode ?? 4) !== 4) continue;
        const local = read(p.attributes.POSITION), start = pos.length / 3;
        for (let i = 0; i < local.length; i += 3) {
          const [x, y, z] = [local[i], local[i + 1], local[i + 2]];
          pos.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        }
        const ids = p.indices !== undefined ? read(p.indices) : Array.from({ length: local.length / 3 }, (_, i) => i);
        for (const i of ids) idxs.push(start + i);
        stats.meshes++; stats.triangles += ids.length / 3;
      }
      parts.push({ name: node.name ?? `node${idx}`, positions: new Float32Array(pos), indices: new Uint32Array(idxs), hint });
    }
    for (const c of node.children ?? []) walk(c, m, hint);
  };
  for (const n of json.scenes?.[json.scene ?? 0]?.nodes ?? []) walk(n, root, {});
  return { parts, stats };
}
export function bounds(positions) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i++) { const a = i % 3; if (positions[i] < min[a]) min[a] = positions[i]; if (positions[i] > max[a]) max[a] = positions[i]; }
  return { min, max, size: max.map((v, i) => v - min[i]), center: max.map((v, i) => (v + min[i]) / 2) };
}
