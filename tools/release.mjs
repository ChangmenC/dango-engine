// Builds the two installable packages: lean (default) and with the debug mode. Same code; the second one has the debug/ folder too.
// node tools/release.mjs <output folder>      then: npm install -g dango-engine-0.1.0.tgz
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, copyFileSync, writeFileSync, rmSync, renameSync, statSync } from 'node:fs'; import { join, dirname, resolve } from 'node:path'; import { tmpdir } from 'node:os'; import { fileURLToPath } from 'node:url'; import { spawnSync } from 'node:child_process';
const home = dirname(dirname(fileURLToPath(import.meta.url))), out = resolve(process.argv[2] ?? 'release'), base = JSON.parse(readFileSync(join(home, 'package.json'), 'utf8')); mkdirSync(out, { recursive: true });
const copy = (a, b) => { if (statSync(a).isDirectory()) { mkdirSync(b, { recursive: true }); for (const f of readdirSync(a)) copy(join(a, f), join(b, f)); } else copyFileSync(a, b); };
for (const [name, extra] of [['dango-engine', []], ['dango-engine-debug', ['debug']]]) {
  const dir = mkdtempSync(join(tmpdir(), 'dango-release-')); for (const f of ['dango.js', 'AGENTS.md', 'MOOD.md', 'MORE.md', 'README.md', 'LICENSE', 'engine', 'attach', 'tools', ...extra]) copy(join(home, f), join(dir, f)); for (const f of ['release', 'upgrade']) rmSync(join(dir, `tools/${f}.mjs`));
  const { private: _, ...pkg } = base; writeFileSync(join(dir, 'package.json'), JSON.stringify({ ...pkg, name }, null, 1));
  const r = spawnSync('npm pack --silent', { cwd: dir, shell: true, encoding: 'utf8' }), file = r.stdout.trim().split('\n').at(-1); if (r.status || !file) throw Error(r.stderr); copyFileSync(join(dir, file), join(out, file)); console.log(`${join(out, file)}  ${(statSync(join(out, file)).size / 1024).toFixed(0)} KB`); rmSync(dir, { recursive: true, force: true });
}
