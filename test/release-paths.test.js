// tools/release.mjs where the temp folder has Chinese letters and spaces in its path (a Chinese user name puts it there): the two tools that work on this checkout only stay out of the packages, and nothing is left behind.
import test from 'node:test'; import assert from 'node:assert/strict'; import { spawnSync } from 'node:child_process'; import { mkdirSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'; import { rm } from 'node:fs/promises'; import { tmpdir } from 'node:os'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { gunzipSync } from 'node:zlib';
const HOME = dirname(dirname(fileURLToPath(import.meta.url)));
/** The names in a .tgz: tar headers of 512 bytes, the size in octal at 124. */
const names = (file) => { const b = gunzipSync(readFileSync(file)), out = []; for (let o = 0; o + 512 <= b.length;) { const name = b.subarray(o, o + 100).toString('utf8').replace(/\0.*$/s, ''); if (!name) break; const prefix = b.subarray(o + 345, o + 500).toString('utf8').replace(/\0.*$/s, ''); out.push(prefix ? `${prefix}/${name}` : name); o += 512 + Math.ceil(parseInt(b.subarray(o + 124, o + 136).toString('utf8').trim() || '0', 8) / 512) * 512; } return out; };
test('release.mjs with a temp folder under a Chinese path: no release or upgrade tool in either package, no work folder left', { timeout: 180000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), 'dango-release-paths-')), temp = join(work, '用户 临时'), out = join(work, 'out'); mkdirSync(temp);
  try {
    const r = spawnSync(process.execPath, [join(HOME, 'tools/release.mjs'), out], { cwd: HOME, env: { ...process.env, TEMP: temp, TMP: temp, TMPDIR: temp }, encoding: 'utf8', timeout: 150000, windowsHide: true }); assert.equal(r.status, 0, r.stderr);
    const packs = readdirSync(out).filter((f) => f.endsWith('.tgz')); assert.equal(packs.length, 2, packs.join(', '));
    for (const p of packs) { const l = names(join(out, p)); assert.ok(l.includes('package/dango.js'), `${p} is a package`); assert.deepEqual(l.filter((n) => /tools\/(release|upgrade)\.mjs$/.test(n)), [], `${p}: the tools for this checkout stay out`); }
    assert.deepEqual(readdirSync(temp).filter((f) => f.startsWith('dango-')), [], 'no work folder of ours left (npm keeps its own compile cache there)');
  } finally { await rm(work, { recursive: true, force: true, maxRetries: 5 }); }
});
