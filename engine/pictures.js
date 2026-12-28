// Picture files of a scene: textures on things, posters, photographed skies. Loaded only when a scene names one.
import * as THREE from 'three/webgpu';
export const PICTURE = /\.(png|jpe?g|webp|avif)$/i, PANORAMA = /\.(hdr|exr|png|jpe?g|webp)$/i;
const DATA = new WeakSet();
export async function picture(bytes, { data = false } = {}) { const t = new THREE.Texture(await createImageBitmap(new Blob([bytes]), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }
/** All pictures that things and signs name: file -> texture. */
export async function pictures(scene, files) { const plain = new Set(scene.things.flatMap((t) => (t.picture && typeof t.picture === 'object' ? [t.picture.normal, t.picture.rough] : [])).filter(Boolean)), out = new Map(); await Promise.all(scene.files.filter((f) => PICTURE.test(f) && f !== scene.sky).map(async (f) => out.set(f, await picture(files[f], { data: plain.has(f) })))); return out; }
/** A photographed or rendered sky (2:1). Finds its sun by itself: the brightest place. */
export async function panorama(file, bytes) {
  let map, get; const ext = /\.(\w+)$/.exec(file)[1].toLowerCase(), buffer = bytes.slice().buffer;
  if (ext === 'hdr' || ext === 'exr') { const L = ext === 'hdr' ? (await import('three/addons/loaders/HDRLoader.js')).HDRLoader : (await import('three/addons/loaders/EXRLoader.js')).EXRLoader, l = new L().setDataType(THREE.FloatType), d = l.parse(buffer); map = new THREE.DataTexture(d.data, d.width, d.height, d.format ?? THREE.RGBAFormat, THREE.FloatType); map.colorSpace = d.colorSpace ?? THREE.LinearSRGBColorSpace; map.minFilter = map.magFilter = THREE.LinearFilter; map.flipY = ext === 'hdr'; const n = d.data.length / d.width / d.height; get = (x, y) => { const i = ((ext === 'hdr' ? y : d.height - 1 - y) * d.width + x) * n; return [d.data[i], d.data[i + 1], d.data[i + 2]]; }; map.w = d.width; map.h = d.height; }
  else { map = await picture(bytes); map.wrapT = THREE.ClampToEdgeWrapping; const c = new OffscreenCanvas(512, 256), g = c.getContext('2d'); g.drawImage(await createImageBitmap(new Blob([bytes])), 0, 0, 512, 256); const d = g.getImageData(0, 0, 512, 256).data; get = (x, y) => { const i = (y * 512 + x) * 4; return [0, 1, 2].map((k) => (d[i + k] / 255) ** 2.2); }; map.w = 512; map.h = 256; }
  map.mapping = THREE.EquirectangularReflectionMapping; map.wrapS = THREE.RepeatWrapping; map.needsUpdate = true;
  const W = map.w, H = map.h, sx = Math.max(1, Math.round(W / 512)), lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b; let best = [0, 0, -1], rim = [0, 0, 0], all = 0, n = 0, k = 0;
  for (let y = 0; y < H; y += sx) for (let x = 0; x < W; x += sx) { const c = get(x, y), l = lum(c), w = Math.sin((y + 0.5) / H * Math.PI); all += l * w; n += w; if (y < H * 0.5 && l > best[2]) best = [x, y, l]; if (y > H * 0.42 && y < H * 0.5) { rim = rim.map((v, i) => v + Math.min(c[i], 4)); k++; } }
  const mean = all / n, phi = (best[0] + 0.5) / W * 2 * Math.PI, th = (best[1] + 0.5) / H * Math.PI, sun = [-Math.cos(phi) * Math.sin(th), Math.max(0.12, Math.cos(th)), -Math.sin(phi) * Math.sin(th)], edge = new THREE.Color(...rim.map((v) => v / k)); const strong = best[2] / Math.max(mean, 1e-4);
  return { map, sun, mean, horizon: `#${edge.getHexString()}`, power: Math.min(4, 0.5 + strong * 0.12) };
}
