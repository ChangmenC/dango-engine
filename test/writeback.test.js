// set --save writes one value back into the source of an existing Three.js project: only where it is certain, all parts of it at once, and a refusal is a failure that leaves the files as they were.
import test, { before, after } from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url';
const HOME = dirname(dirname(fileURLToPath(import.meta.url))), X = join(HOME, 'dango.js'), dir = mkdtempSync(join(tmpdir(), 'dango writeback ')), run = (...a) => new Promise((r) => execFile(process.execPath, [X, ...a], { cwd: dir }, (e, out, err) => r({ code: e?.code ?? 0, out: `${out}${err}`.trim() })));
/** Not cpSync: it ends Node 24 on Windows, without a word, when the path has Chinese characters. */
const copy = (a, b) => { if (!statSync(a).isDirectory()) return copyFileSync(a, b); mkdirSync(b, { recursive: true }); for (const f of readdirSync(a)) copy(join(a, f), join(b, f)); };
const MAIN = [
  "import * as THREE from 'three';", "import { twin } from './other.js';",
  'const renderer = new THREE.WebGLRenderer(); renderer.setSize(innerWidth, innerHeight); document.body.append(renderer.domElement);',
  'const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100); camera.position.set(0, 3, 8); camera.lookAt(0, 0.5, 0);',
  'scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 2));', 'const box = new THREE.BoxGeometry(1, 1, 1);',
  "const neg = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0x777777 })); neg.name = 'neg'; neg.position.set(-2.5, 0.5, 0); scene.add(neg);",
  "const scal = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: 0x557755 })); scal.name = 'scal'; scal.scale.setScalar(1.5); scene.add(scal);",
  "const short = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ color: '#f80', metalness: 0.42 })); short.name = 'short'; short.position.x = 2.5; scene.add(short);",
  "const noted = new THREE.Mesh(box, new THREE.MeshStandardMaterial({ roughness: 0.42 /* was 0.42 before */, metalness: 0.42 })); noted.name = 'noted'; noted.position.set(0, 0.5, -2); scene.add(noted);",
  "const left = new THREE.Mesh(box, new THREE.MeshStandardMaterial()); left.name = 'left'; left.position.set(0.3, 0.6, -1.2); scene.add(left);",
  'scene.add(twin(THREE));', '(function loop() { requestAnimationFrame(loop); renderer.render(scene, camera); })();', ''].join('\n');
const OTHER = "export function twin(THREE) { const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial()); m.name = 'right'; m.position.set(0.3, 0.6, -1.2); return m; }\n";
const read = (f) => readFileSync(join(dir, f), 'utf8'), reset = () => { writeFileSync(join(dir, 'main.js'), MAIN); writeFileSync(join(dir, 'other.js'), OTHER); }, id = async (name) => +/^#(\d+)/m.exec((await run('find', name)).out)[1], param = async (n, k) => new RegExp(`${k.replace('.', '\\.')}=([^ ]+)`).exec((await run('find', `#${n}`)).out)?.[1];
before(async () => { copy(join(HOME, 'node_modules/three/build'), join(dir, 'node_modules/three/build')); writeFileSync(join(dir, 'index.html'), '<!doctype html><meta charset="utf-8"><style>body{margin:0;overflow:hidden}</style>\n<script type="importmap">{"imports":{"three":"./node_modules/three/build/three.module.js"}}</script><script type="module" src="./main.js"></script>\n'); reset(); const o = await run('open', 'index.html'); assert.equal(o.code, 0, o.out); });
after(async () => { await run('close'); rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 300 }); });

test('only the value asked for changes: a negative coordinate, a short colour, a number that also stands in a comment and in another field', async () => {
  reset(); await run('play', '--fresh', 'wait 1'); const neg = await id('neg'), short = await id('short'), noted = await id('noted');
  let r = await run('set', `#${neg}`, 'position', '-1,0.5,0', '--save'); assert.equal(r.code, 0, r.out); assert.equal(read('main.js'), MAIN.replace('neg.position.set(-2.5, 0.5, 0)', 'neg.position.set(-1, 0.5, 0)'));
  r = await run('set', `#${short}`, 'material.color', '#00ff88', '--save'); assert.equal(r.code, 0, r.out); r = await run('set', `#${noted}`, 'material.roughness', '0.7', '--save'); assert.equal(r.code, 0, r.out);
  assert.equal(read('main.js'), MAIN.replace('neg.position.set(-2.5, 0.5, 0)', 'neg.position.set(-1, 0.5, 0)').replace("color: '#f80'", "color: '#00ff88'").replace('roughness: 0.42 /*', 'roughness: 0.7 /*'), 'nothing else in the file moved');
  await run('play', '--fresh', 'wait 1'); assert.equal(await param(noted, 'material.roughness'), '0.7', 'loaded again, it is what was saved'); assert.equal(await param(await id('short'), 'material.color'), '#00ff88');
});
test('where it is not certain, nothing is written and the command fails: the same place twice, a computed value, a wrong value, a file edited after loading', async () => {
  reset(); await run('play', '--fresh', 'wait 1'); const left = await id('left'), scal = await id('scal'), noted = await id('noted');
  let r = await run('set', `#${left}`, 'position', '0.3,0.9,-1.2', '--save'); assert.equal(r.code, 1); assert.match(r.out, /not saved: 2 places say 0\.3,0\.6,-1\.2: main\.js:11:\d+, other\.js:1:\d+/);
  r = await run('set', `#${scal}`, 'scale', '2', '--save'); assert.equal(r.code, 1); assert.match(r.out, /\(live\)\nnot saved: 1\.5,1\.5,1\.5 is computed or a default/);
  r = await run('set', `#${noted}`, 'material.roughness', 'abc', '--save'); assert.equal(r.code, 1); assert.match(r.out, /"abc" cannot be material\.roughness.*Nothing was changed/); assert.equal(await param(noted, 'material.roughness'), '0.42', 'not changed live either');
  assert.equal(read('main.js'), MAIN); assert.equal(read('other.js'), OTHER);
  /* the same number one line above the right one: after a line is added on top, the old place points at the wrong object */
  reset(); await run('play', '--fresh', 'wait 1'); const n = await id('noted'), edited = `// a line written by hand while the page was open\n${MAIN}`; writeFileSync(join(dir, 'main.js'), edited);
  r = await run('set', `#${n}`, 'material.metalness', '0.9', '--save'); assert.equal(r.code, 0, r.out); assert.equal(read('main.js'), edited.replace('roughness: 0.42 /* was 0.42 before */, metalness: 0.42', 'roughness: 0.42 /* was 0.42 before */, metalness: 0.9'), 'found again by the words around it, the right object');
  const rewritten = edited.replace(/\n/g, '\r\n'); await run('play', '--fresh', 'wait 1'); const m = await id('noted'); writeFileSync(join(dir, 'main.js'), rewritten.replaceAll('metalness: 0.42 })); noted', 'metalness: 0.9 })); noted'));
  r = await run('set', `#${m}`, 'material.roughness', '0.3', '--save'); assert.equal(r.code, 1); assert.match(r.out, /main\.js was changed on disk after the page was loaded/); assert.equal(read('main.js'), rewritten.replaceAll('metalness: 0.42 })); noted', 'metalness: 0.9 })); noted'), 'every line changed: nothing is written');
});
