// The finished game as one HTML file: opens with a double click, needs no server and no network, holds no debug code.
import { readFileSync, existsSync, realpathSync, statSync } from 'node:fs';
import { dirname, join, resolve, basename, relative, isAbsolute } from 'node:path';
import { gzipSync } from 'node:zlib'; import { spawnSync } from 'node:child_process'; import { words } from '../engine/words.js'; import { needsOfAll, OPTIONAL } from '../engine/needs.js';
const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"'\n]+)\2/g;
const js = (o) => JSON.stringify(o).replace(/</g, '\\u003c');
/** Where a script has comments, strings, templates and regular expressions: a word there that looks like an import is not one. -> (index) => true inside such a place. For the game's own files; the engine's are known. */
export function quiet(code) {
  const spans = [], notes = []; let i = 0, depth = 0, last = ''; const holes = [];
  const template = (from) => { let j = from; while (j < code.length) { if (code[j] === '\\') { j += 2; continue; } if (code[j] === '`') { spans.push(from, j + 1); return j + 1; } if (code[j] === '$' && code[j + 1] === '{') { spans.push(from, j); holes.push(depth++); return j + 2; } j++; } spans.push(from, j); return j; };
  const regexHere = () => !last || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) || /(^|[^\w$])(return|typeof|case|do|else|in|of|new|delete|void|throw|yield|await)\s*$/.test(code.slice(Math.max(0, i - 12), i));
  while (i < code.length) { const c = code[i], d = code[i + 1];
    if (c === '/' && d === '/') { const e = code.indexOf('\n', i), end = e < 0 ? code.length : e; spans.push(i, end); notes.push(i, end); i = end; continue; }
    if (c === '/' && d === '*') { const e = code.indexOf('*/', i + 2), end = e < 0 ? code.length : e + 2; spans.push(i, end); notes.push(i, end); i = end; continue; }
    if (c === '"' || c === "'") { const a = i++; while (i < code.length && code[i] !== c && code[i] !== '\n') i += code[i] === '\\' ? 2 : 1; spans.push(a, ++i); last = c; continue; }
    if (c === '`') { i = template(i + 1); last = '`'; continue; }
    if (c === '/' && regexHere()) { const a = i++; let set = false; while (i < code.length && code[i] !== '\n') { if (code[i] === '\\') { i += 2; continue; } if (code[i] === '[') set = true; else if (code[i] === ']') set = false; else if (code[i] === '/' && !set) break; i++; } i++; while (/[a-z]/i.test(code[i] ?? '')) i++; spans.push(a, i); last = '/'; continue; }
    if (c === '{') depth++; else if (c === '}') { depth--; if (holes.length && holes.at(-1) === depth) { holes.pop(); i = template(i + 1); last = '`'; continue; } }
    if (!/\s/.test(c)) last = c; i++; }
  const hush = (at) => { let lo = 0, hi = spans.length / 2 - 1; while (lo <= hi) { const m = (lo + hi) >> 1, a = spans[2 * m], b = spans[2 * m + 1]; if (at < a) hi = m - 1; else if (at >= b) lo = m + 1; else return true; } return false; };
  /* the same code with every comment turned into spaces (line ends stay): positions do not move, and `import /* why *\/ "./x.js"` reads as an import */ let blank = '', k = 0; for (let n = 0; n < notes.length; n += 2) { blank += code.slice(k, notes[n]) + code.slice(notes[n], notes[n + 1]).replace(/[^\n]/g, ' '); k = notes[n + 1]; } hush.blank = blank + code.slice(k); return hush;
}
/** Every import of a script: [{ name, at, end }], at..end the quoted name. own: a file of the game, where a comment or a line end may stand between import (or from) and the name, and words in comments, strings, templates and regular expressions are no imports. The engine's and the libraries' files are read as they are. check, pack and host --lan ask this. */
export function importsOf(code, own = true) { const hush = own ? quiet(code) : null, text = hush ? hush.blank : code, out = []; for (const m of text.matchAll(IMPORT)) if (!hush?.(m.index)) out.push({ name: m[3], at: m.index + m[1].length, end: m.index + m[0].length }); return out; }
const bareOf = (home) => JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(readFileSync(join(home, 'engine/view.html'), 'utf8'))[1]).imports, inMap = (bare, name) => !!bare[name] || Object.keys(bare).some((k) => k.endsWith('/') && name.startsWith(k));
const lostFile = (from, name, page = true) => `${basename(from)} imports "${name}": there is no such file, so ${page ? "the packed game will not start. Three.js: 'three/webgpu', 'three/tsl', 'three/addons/...'; surfaces of the engine: ctx.surface(...) in view.js." : 'the rules cannot run. Put the file next to it, or correct the name (the path is relative to the file that imports it).'}`;
/** The local files a page script reaches through its imports, itself included (those that are there). */
export function reach(entry, seen = new Set()) { if (seen.has(entry) || !existsSync(entry)) return seen; seen.add(entry); for (const { name } of importsOf(readFileSync(entry, 'utf8'))) if (name.startsWith('.') && /\.m?js$/i.test(name)) reach(join(dirname(entry), name), seen); return seen; }
/** What others in the network may fetch of a game (host --lan): every level, the files they name, and the rules and views with what they import. Nothing else of its folder. */
export async function shared(first) { const { loadScene } = await import('../engine/load.js'), out = new Set(); for (let f = first, s; f && !out.has(resolve(f)); f = s.next && join(dirname(first), s.next)) { out.add(resolve(f)); ({ scene: s } = await loadScene(f)); const d = dirname(resolve(f)); for (const x of s.files) out.add(resolve(d, x)); for (const k of ['logic', 'view']) if (s[k]) reach(resolve(d, s[k]), out); } return out; }
/** Capitals do not count where the system ignores them; links and .. lead to the file itself; two names of one file (hard link) are one. */
const fold = (f) => (process.platform === 'win32' || process.platform === 'darwin' ? f.toLowerCase() : f), real = (f) => { try { return realpathSync.native(f); } catch { try { return join(realpathSync.native(dirname(f)), basename(f)); } catch { return resolve(f); } } }, inode = (f) => { try { const s = statSync(f, { bigint: true }); return s.ino ? `${s.dev}:${s.ino}` : null; } catch { return null; } };
export const sameFile = (a, b) => fold(real(a)) === fold(real(b)) || (!!inode(a) && inode(a) === inode(b));
/** p lies inside the folder d (by path, not by the start of its name: "dango-project" is not inside "dango"). */
export const within = (p, d) => { const r = relative(d, p); return !!r && !isAbsolute(r) && r.split(/[\\/]/)[0] !== '..'; };
/** The files of a game that no command may write over, each with what it is: every level, its rules and view and all they import, its pictures, sounds and models (also the unlit "from"), its kept tests. */
export async function gameFiles(first) {
  const { loadScene } = await import('../engine/load.js'), { testFile } = await import('./test.js'), { parseJson } = await import('./json.js'), { normalize } = await import('../engine/schema.js'), out = new Map(), put = (f, what) => { if (!out.has(resolve(f))) out.set(resolve(f), what); };
  for (let f = first, n = 1, next; f && !out.has(resolve(f)); f = next && join(dirname(first), next), n++) {
    const name = basename(f), d = dirname(resolve(f)); put(f, n === 1 ? `the scene (${name})` : `a later level (${name})`); put(testFile(f), `the kept tests of ${name}`); let s;
    try { ({ scene: s } = await loadScene(f)); } catch { try { s = normalize(parseJson(readFileSync(f, 'utf8'))).scene; } catch { break; } } /* a later level that does not load (a file missing, a mistake) still names its files: normalize reads them without opening them */
    for (const m of s.models ?? []) for (const x of [m.file, m.from]) if (typeof x === 'string') put(resolve(d, x), `a model of ${name} (${x})`); for (const x of s.files ?? []) put(resolve(d, x), `a file of ${name} (${x})`);
    for (const k of ['logic', 'view']) if (typeof s[k] === 'string') for (const g of reach(resolve(d, s[k]))) put(g, g === resolve(d, s[k]) ? `the ${k === 'logic' ? 'rules' : 'view'} of ${name} (${s[k]})` : `imported by the ${k === 'logic' ? 'rules' : 'view'} of ${name} (${relative(d, g).split('\\').join('/')})`);
    next = typeof s.next === 'string' ? s.next : null;
  }
  return out;
}
/** Before a command writes: none of `targets` may be a file of the game, a file of the engine, or another of the targets. Capitals do not count where the system ignores them, nor the way a path is written (.., links). Throws, and nothing is written. */
export async function guardOutputs(first, targets, home) {
  const keep = new Map(); for (const [f, what] of await gameFiles(first)) { keep.set(fold(real(f)), what); const i = inode(f); if (i) keep.set(i, what); }
  const wrong = [], seen = new Map(), engine = ['engine', 'tools', 'attach', 'debug', 'node_modules'].map((d) => join(home, d));
  for (const t of targets) { const k = fold(real(t)), i = inode(t), name = relative(process.cwd(), t) || t, what = keep.get(k) ?? (i && keep.get(i));
    if (what) wrong.push(`${name} is ${what}`); else if (engine.some((d) => within(real(t), real(d))) || [join(home, 'dango.js'), join(home, 'package.json')].some((f) => fold(real(f)) === k)) wrong.push(`${name} is a file of the engine`); else if (seen.has(k)) wrong.push(`${name} is written twice (also as ${seen.get(k)})`); seen.set(k, name); }
  if (wrong.length) throw Object.assign(new Error(`nothing was written: ${wrong.join('; ')}. Choose another name for the output (for example run.json, shot.png, game.html).`), { code: 'WOULD_OVERWRITE' });
}
/** Files of the game that do not parse, from an entry (view.js, rules.js) and what it imports: "look.js line 2: missing ) after argument list" and the line. Checked as the modules they are (node --check from stdin). */
export function syntaxErrors(entry, home = dirname(entry)) { const out = []; for (const f of reach(entry)) { const c = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(f, 'utf8'), encoding: 'utf8' }); if (!c.status) continue; const at = /:(\d+)\r?\n(.*)\r?\n/.exec(c.stderr ?? ''), why = /^(SyntaxError: .*)$/m.exec(c.stderr ?? '')?.[1].replace(/^SyntaxError: /, '') ?? 'does not parse'; out.push(`${relative(home, f).split('\\').join('/')}${at ? ` line ${at[1]}` : ''}: ${why}${at ? `\n  ${at[2].trim()}` : ''}`); } return out; }
/** What a page script imports that the browser will not find: local files that are not there (also further down), and names the page has no module for. pack and check ask the same. */
export function lostImports(home, entry, page = true) { /* page: false for code that runs in Node (the rules headless), where only missing files count */
  const bare = bareOf(home), out = [], seen = new Set(), walk = (f) => { if (seen.has(f)) return; seen.add(f); for (const { name } of importsOf(readFileSync(f, 'utf8'))) { if (name.startsWith('.')) { const g = join(dirname(f), name); if (!existsSync(g)) out.push(lostFile(f, name, page)); else if (/\.m?js$/i.test(g)) walk(g); } else if (page && !inMap(bare, name)) out.push(`${basename(f)} imports "${name}": a page has no such module. There are: ${Object.keys(bare).join(', ')}; anything else goes into the game folder and is imported with ./`); } };
  if (!existsSync(entry)) return [`there is no file ${entry}`]; walk(entry); return out; }

/** home: engine folder, nm: node_modules. levels: [{ file, scene (normalized), raw (its JSON) }], the first one starts. Returns { page, bytes, modules, lost }: the caller writes the page, and only when nothing is lost. */
export function pack(home, nm, levels) {
  const { file, scene } = levels[0], dir = dirname(resolve(file)), every = (f) => levels.every((l) => f(l.scene)), html = readFileSync(join(home, 'engine/view.html'), 'utf8'), bare = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(html)[1]).imports;
  const real = (url) => join(url.startsWith('/nm/') ? nm : home, url.startsWith('/nm/') ? url.slice(4) : url.slice(1));
  const need = needsOfAll(levels.map((l) => l.scene)), unused = Object.fromEntries(OPTIONAL.map((k) => [`./${k}.js`, !need.has(k)])), ids = new Map(), mods = [], lost = [];
  const find = (name, from) => { if (name.startsWith('.')) return join(dirname(from), name); if (bare[name]) return real(bare[name]); const p = Object.keys(bare).find((k) => k.endsWith('/') && name.startsWith(k)); return p ? join(real(bare[p]), name.slice(p.length)) : null; };
  /* Whose a module is, by the way it was reached and not by the name of its folder (a game may lie inside the engine's folder, or in one whose name begins the same):
     the game's are its rules and view and what they import by a relative path; the engine's and the libraries' come from engine/view.js or by a name of the import map. Only the game's are read with their comments taken out. */
  const core = join(home, 'engine'), library = (p) => within(p, nm), engine = (p) => within(p, core);
  const add = (path, game = false) => {
    if (ids.has(path)) return ids.get(path); const id = `m/${ids.size}`; ids.set(path, id); const slot = { id }; mods.push(slot);
    const text = readFileSync(path, 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, ''), own = game && !library(path) && !engine(path); let code = '', k = 0;
    for (const { name, at, end } of importsOf(text, own)) { if (!own && engine(path) && unused[name]) continue; const f = find(name, path); if (!f || !existsSync(f)) { if (!library(path) && name.startsWith('.')) lost.push(lostFile(path, name)); continue; } code += `${text.slice(k, at)}${text[at]}${add(f, own && name.startsWith('.'))}${text[at]}`; k = end; } slot.code = code + text.slice(k); return id;
  };
  const start = add(join(home, 'engine/view.js')), packed = Object.fromEntries(levels.map(({ file, scene, raw }) => [basename(file), { scene: raw, logic: scene.logic ? add(resolve(dir, scene.logic), true) : null, view: scene.view ? add(resolve(dir, scene.view), true) : null }])), files = Object.fromEntries([...new Set(levels.flatMap((l) => l.scene.files))].map((f) => [f, readFileSync(resolve(dir, f)).toString('base64')]));
  // One stream for all code: the parts resemble each other, so it gets smaller that way.
  const data = gzipSync(Buffer.from(JSON.stringify(mods.map((m) => [m.id, m.code]))), { level: 9 }).toString('base64');
  const boot = `const bin=(s)=>Uint8Array.from(atob(s),(c)=>c.charCodeAt(0)),D=document,G=${js({ name: scene.name, first: basename(file), levels: packed, files })};
window.__pack={...G,files:Object.fromEntries(Object.entries(G.files).map(([k,v])=>[k,bin(v)]))};
const raw=await new Response(new Blob([bin(D.getElementById('code').textContent)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const map=D.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports:Object.fromEntries(JSON.parse(raw).map(([k,v])=>[k,URL.createObjectURL(new Blob([v],{type:'text/javascript'}))]))});D.head.append(map);
const go=D.createElement('script');go.type='module';go.textContent='import "${start}"';D.body.append(go);`;
  const say = words(scene.lang), page = html.replace('<html>', `<html lang="${say.code}">`).replace('>…<', () => `>${say.loading.replace(/[<&]/g, '')}<`).replace(/<script type="importmap">.*?<\/script>\s*/s, '').replace(/<title>.*?<\/title>/, () => `<title>${scene.name.replace(/[<&]/g, '')}</title>`).replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script type="text/plain" id="code">${data}</script><script>(async()=>{${boot}})().catch((e)=>{document.getElementById('msg').textContent=${js(say.broken)}+': '+e.message})</script>`);
  return { page, bytes: Buffer.byteLength(page), modules: mods.length, lost };
}
