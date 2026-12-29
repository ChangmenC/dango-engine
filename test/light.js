// The tests for a computer without a graphics card (GitHub's runners):  npm run test:light
// No list of files: this is loaded before every test and stands in the way whenever one asks for a browser or Blender. A test that did ask and then failed is reported
// as skipped with the reason. One that never asked, or got on without, counts as always. So a new test is sorted by itself, and a real mistake cannot hide.
import { registerHooks } from 'node:module'; import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { subscribe } from 'node:diagnostics_channel';
if (/\.test\.js$/.test(process.argv[1] ?? '')) { const d = mkdtempSync(join(tmpdir(), 'dango-light-')); process.env.DANGO_LIGHT = join(d, 'asked'); writeFileSync(process.env.DANGO_LIGHT, ''); process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ''} --import=${import.meta.url}`; process.on('exit', () => { try { rmSync(d, { recursive: true, force: true }); } catch {} });
  /* A test that asked for a browser stops at once and never reaches its own clean-up: the folders this process made with mkdtempSync go when it ends (file by file: a recursive rmSync fails on some paths on Windows). Only its own. */
  { const fs = await import('node:fs'), real = fs.default.mkdtempSync, made = []; fs.default.mkdtempSync = (...a) => { const d = real(...a); made.push(d); return d; }; (await import('node:module')).syncBuiltinESMExports();
    const wipe = (p) => { try { if (fs.statSync(p).isDirectory()) { for (const f of fs.readdirSync(p)) wipe(join(p, f)); fs.rmdirSync(p); } else fs.unlinkSync(p); } catch {} }; process.on('exit', () => { for (const d of made) wipe(d); }); }
  /* A test whose browser did not start leaves its server running, which would keep this file from ever ending. */ const started = []; subscribe('child_process', (m) => started.push(m.process)); (await import('node:test')).after(() => { for (const p of started) if (p.exitCode === null) p.kill(); for (const h of process._getActiveHandles()) h.unref?.(); }); }
const LOG = process.env.DANGO_LIGHT, NONE = 'no-browser-in-test-light', asked = () => readFileSync(LOG, 'utf8').split('\n').filter(Boolean);
/** Stand for chromium() and blender() of tools/browser.js, also in the programs a test starts. */
export const chromium = () => { if (LOG) appendFileSync(LOG, 'a browser with a graphics card\n'); return NONE; }, blender = () => { if (LOG) appendFileSync(LOG, 'Blender\n'); throw new Error('Blender not found (test:light)'); };
/** node:test, except that a failure after asking is a skip. */
export function wrap(own) {
  let lost = null; /* a preparation for the whole file failed: what needs it cannot work either */ const why = (n, e) => { const l = asked().slice(n); if (String(e?.message).includes(NONE)) l.push('a browser with a graphics card'); return l.length ? `needs ${[...new Set(l)].join(' and ')}` : lost; };
  const test = (name, ...rest) => { const fn = rest.pop(), options = rest[0] ?? {}; if (typeof fn !== 'function') return own(name, fn, ...rest); return own(name, options, async (t) => { const n = asked().length; try { await fn(t); } catch (e) { const w = why(n, e); if (!w) throw e; t.skip(w); } }); };
  const before = (fn, o) => own.before(async () => { const n = asked().length; try { await fn(); } catch (e) { lost = why(n, e); if (!lost) throw e; } }, o), after = (fn, o) => own.after(async () => { try { await fn(); } catch (e) { if (!asked().length) throw e; } }, o);
  return Object.assign(test, own, { test, before, after });
}
const HERE = JSON.stringify(import.meta.url), js = (source) => ({ format: 'module', source, shortCircuit: true });
registerHooks({
  resolve: (s, c, next) => (s === 'node:test' && c.parentURL !== 'dango:test' && /\.test\.js$/.test(c.parentURL ?? '') ? { url: 'dango:test', shortCircuit: true } : next(s, c)),
  load: (u, c, next) => (u === 'dango:test' ? js(`import own from 'node:test'; import { wrap } from ${HERE}; const t = wrap(own); export default t; export const { test, before, after } = t;`)
    : u.endsWith('/tools/browser.js') ? js(`${readFileSync(new URL(u), 'utf8').replace(/export function (chromium|blender)\(/g, 'function $1Here(')}\nexport { chromium, blender } from ${HERE};`) : next(u, c)),
});
