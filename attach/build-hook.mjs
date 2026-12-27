// Loaded with NODE_OPTIONS=--import into the project's own build. Its output stays byte for byte the same;
// a second esbuild run with a source map goes to DANGO_MAPS, so clicked objects can be traced to source lines.
import Module from 'node:module'; import { writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path'; import { createHash } from 'node:crypto';
const dir = process.env.DANGO_MAPS, load = Module._load, done = new WeakMap();
const keep = (out) => { for (const f of out.outputFiles ?? []) if (f.path.endsWith('.map')) { const js = out.outputFiles.find((x) => x.path === f.path.slice(0, -4)); if (js) { mkdirSync(dir, { recursive: true }); const h = createHash('sha1').update(js.contents).digest('hex').slice(0, 12); writeFileSync(join(dir, h + '.js'), js.contents); writeFileSync(join(dir, h + '.js.map'), f.contents); } } };
const more = (o) => ({ ...o, sourcemap: 'external', write: false, metafile: false, sourcesContent: true, outfile: o.outfile ?? (o.outdir ? undefined : join(process.cwd(), 'out.js')) });
/** esbuild with the second run added; everything else is passed through. */
const wrap = (m) => { if (!done.has(m)) done.set(m, { ...m, build: async (o) => { const r = await m.build(o); try { if (o?.bundle || o?.entryPoints) keep(await m.build(more(o))); } catch {} return r; }, buildSync: (o) => { const r = m.buildSync(o); try { keep(m.buildSync(more(o))); } catch {} return r; } }); return done.get(m); };
if (dir && Module.registerHooks) { // covers both `import` and `require`
  globalThis.__dangoWrap = wrap; const own = new URL('./esbuild-wrap.cjs', import.meta.url).href;
  Module.registerHooks({ resolve(name, ctx, next) { if (name !== 'esbuild' || ctx.parentURL === own) return next(name, ctx); const real = next(name, ctx); globalThis.__dangoReal = real.url; return { ...real, url: own, format: 'commonjs', shortCircuit: true }; } });
} else if (dir) Module._load = function (name, ...a) { const m = load.call(this, name, ...a); return /(^|[\\/])esbuild([\\/]lib[\\/]main\.js)?$/.test(name) && m?.build ? wrap(m) : m; };
