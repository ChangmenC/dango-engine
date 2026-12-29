// Builds the two installable packages: lean (default) and with the debug mode. Same code; the second one has the debug/ folder too.
// node tools/release.mjs <output folder>      then: npm install -g dango-engine-<version>.tgz
// What goes in is the "files" list of package.json, the same as for npm pack: one list, so a new manual cannot be left out of one of the packages.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, copyFileSync, writeFileSync, rmdirSync, unlinkSync, renameSync, statSync } from 'node:fs'; import { join, dirname, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
const home = dirname(dirname(fileURLToPath(import.meta.url))), out = resolve(process.argv[2] ?? 'release'), base = JSON.parse(readFileSync(join(home, 'package.json'), 'utf8')); mkdirSync(out, { recursive: true });
/** rmSync of Node 24 on Windows removes nothing, without a word, when the path has letters beyond ASCII (a Chinese user name puts the temp folder there): one file at a time. */
const wipe = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) wipe(p); else unlinkSync(p); } rmdirSync(d); };
const copy = (a, b) => { if (statSync(a).isDirectory()) { mkdirSync(b, { recursive: true }); for (const f of readdirSync(a)) copy(join(a, f), join(b, f)); } else copyFileSync(a, b); };
for (const [name, debug] of [['dango-engine', false], ['dango-engine-debug', true]]) {
  const files = base.files.filter((f) => debug || f !== 'debug'), dir = mkdtempSync(join(tmpdir(), 'dango-release-')); for (const f of [...files, 'README.md', 'LICENSE']) copy(join(home, f), join(dir, f)); for (const f of ['release', 'upgrade']) unlinkSync(join(dir, `tools/${f}.mjs`)); /* they work on this checkout only */
  const { private: _, ...pkg } = base; writeFileSync(join(dir, 'package.json'), JSON.stringify({ ...pkg, name, files }, null, 1));
  const r = spawnSync('npm pack --silent', { cwd: dir, shell: true, encoding: 'utf8' }), file = r.stdout.trim().split('\n').at(-1); if (r.status || !file) throw Error(r.stderr); copyFileSync(join(dir, file), join(out, file)); console.log(`${join(out, file)}  ${(statSync(join(out, file)).size / 1024).toFixed(0)} KB`); wipe(dir);
}
