// dango doctor: is everything there that the engine needs, here, now? Looks and starts things, installs nothing. One line per part, each with what to do when it is missing.
import { existsSync, readFileSync, readdirSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { createRequire } from 'node:module'; import { spawnSync } from 'node:child_process';
import { parseJson } from './json.js';
const HOME = dirname(dirname(fileURLToPath(import.meta.url)));

/** [{ part, ok, says, next? }] for the folder `here`. browser: false skips starting one (a computer without a graphics card, or in a hurry). */
export async function doctor(here, { browser = true } = {}) {
  const out = [], add = (part, ok, says, next, always = false) => out.push({ part, ok, says, ...(next && (!ok || always) ? { next } : {}) }), pkg = parseJson(readFileSync(join(HOME, 'package.json'), 'utf8'));
  const [maj, min] = process.versions.node.split('.').map(Number), need = (pkg.engines?.node ?? '>=22.15').replace(/[^\d.]/g, '').split('.').map(Number);
  add('node', maj > need[0] || (maj === need[0] && min >= (need[1] ?? 0)), `${process.versions.node} (needs ${pkg.engines?.node ?? '>=22.15'})`, 'install a newer Node from nodejs.org');
  const req = createRequire(join(HOME, 'package.json')), dep = (n) => { try { return parseJson(readFileSync(req.resolve(`${n}/package.json`), 'utf8')).version; } catch { try { let d = dirname(req.resolve(n)); while (!existsSync(join(d, 'package.json'))) d = dirname(d); return parseJson(readFileSync(join(d, 'package.json'), 'utf8')).version; } catch { return null; } } };
  const deps = Object.keys(pkg.dependencies ?? {}).map((n) => [n, dep(n)]), lost = deps.filter(([, v]) => !v).map(([n]) => n);
  add('engine', !lost.length, `dango-engine ${pkg.version} in ${HOME}; ${deps.map(([n, v]) => `${n.replace(/^@[^/]+\//, '')} ${v ?? 'MISSING'}`).join(', ')}`, lost.length ? `npm install in ${HOME} (missing: ${lost.join(', ')})` : undefined);
  const { browsers } = await import('./browser.js'), found = browsers();
  if (!found.length) add('browser', false, 'none found: play, test, check and pack work without one; shot, perf and existing pages need one', 'npx playwright-core install chromium   (or set CHROME_EXE to a Chrome or Edge)');
  else if (!browser) add('browser', true, `${found[0].kind}: ${found[0].path} (not started: --quick)`);
  else { const { chromium } = req('playwright-core'), { FLAGS } = await import('./browser.js'); let said = null;
    const { createServer } = await import('node:http'), page = createServer((q, r) => { r.writeHead(200, { 'content-type': 'text/html' }); r.end('<!doctype html><title>dango doctor</title>'); }); await new Promise((r) => page.listen(0, '127.0.0.1', r)); /* WebGPU is there only for a page from a secure place: 127.0.0.1 is one, about:blank is not */
    for (const b of found) { let w; try { w = await chromium.launch({ executablePath: b.path, headless: true, args: FLAGS, timeout: 30000 }); const p = await w.newPage(); await p.goto(`http://127.0.0.1:${page.address().port}/`); const g = await p.evaluate(async () => { const a = await navigator.gpu?.requestAdapter?.().catch(() => null), i = a?.info ?? {}, c = document.createElement('canvas'), gl = c.getContext('webgl2'), r = gl?.getExtension('WEBGL_debug_renderer_info'); return { webgpu: !!a, gpu: [i.vendor, i.architecture, i.device].filter(Boolean).join(' '), webgl: gl ? (r ? gl.getParameter(r.UNMASKED_RENDERER_WEBGL) : 'yes') : null }; });
        said = `${b.kind} ${w.version()} (${b.path}): ${g.webgpu ? `WebGPU${g.gpu ? ` on ${g.gpu}` : ''}` : g.webgl ? `no WebGPU, WebGL 2 on ${g.webgl}: pictures are slower to start` : 'no WebGPU and no WebGL: the pictures will not draw'}`; add('browser', !!(g.webgpu || g.webgl), said, g.webgpu || g.webgl ? undefined : 'start the browser with a graphics card, or update the graphics driver'); break; }
      catch (e) { if (b === found.at(-1)) add('browser', false, `${b.kind} at ${b.path} did not start: ${e.message.split('\n')[0]}`, 'npx playwright-core install chromium   (or CHROME_EXE)'); } finally { await w?.close().catch(() => {}); } } page.close(); }
  // Blender: only import, bake and render need it. Found by looking (blenders), not by blender(), which test:light stands in for; --version takes a moment, so it is started even with --quick.
  const { blenders } = await import('./browser.js'), set = process.env.BLENDER_EXE, exe = set || blenders()[0];
  if (!exe) add('blender', true, 'none found (optional: only import, bake and render need it)', 'install Blender from blender.org, or set BLENDER_EXE to its program file', true);
  else { const v = spawnSync(exe, ['--version'], { encoding: 'utf8', timeout: 20000, windowsHide: true }), ver = v.status === 0 && /Blender (\d[\w.]*)/.exec(v.stdout ?? '')?.[1];
    add('blender', !!ver, ver ? `${ver} (${exe}${set ? ', from BLENDER_EXE' : ''})` : `${exe}${set ? ' (BLENDER_EXE)' : ''} did not start: ${v.error?.code ?? `exit ${v.status}`}`, `set BLENDER_EXE to a blender${process.platform === 'win32' ? '.exe' : ''} that starts, or remove it`); }
  // the folder: a game, a page, or nothing yet
  const { sceneIn, findRoot } = await import('../attach/cli.js'), scene = sceneIn(here), root = findRoot(here);
  if (scene) { const r = spawnSync(process.execPath, [join(HOME, 'dango.js'), 'check', scene, '--data', '--json'], { cwd: here, encoding: 'utf8', env: { ...process.env, DANGO_VIA: 'mcp' } }); let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch {}
    add('this folder', !!j?.ok, `a dango game: ${scene}${j ? `, ${j.ok ? 'its data is right' : `${j.errors?.length ?? 0} errors`} (check --data: nothing of the game ran)` : ''}`, j?.ok ? `dango check ${scene} runs the rules too; dango test ${scene}` : `dango check ${scene}`, true); }
  else if (root) add('this folder', true, `an existing Three.js project (${join(root, '.dango')}: opens ${parseJson(readFileSync(join(root, '.dango', 'config.json'), 'utf8')).open})`, 'dango map', true);
  else add('this folder', true, readdirSync(here).some((f) => /\.html?$/i.test(f)) ? 'a page, not opened by dango yet' : 'nothing of a game yet', readdirSync(here).some((f) => /\.html?$/i.test(f)) ? 'dango open <file.html>' : 'dango start (the manual), then write scene.json', true);
  // the help for AI clients: what install wrote here, and whether it still points to this engine
  const mcp = join(root ?? here, '.mcp.json'), entry = existsSync(mcp) ? (() => { try { return parseJson(readFileSync(mcp, 'utf8')).mcpServers?.dango; } catch { return 'unreadable'; } })() : null;
  if (!entry) add('AI clients', true, 'nothing installed here (optional)', 'dango init (MCP for Claude Code and others, two skills, a note in AGENTS.md; dango init --undo takes it back)', true);
  else if (entry === 'unreadable') add('AI clients', false, `${mcp} is not valid JSON`, 'fix it, then dango install');
  else { const server = entry.args?.[0], at = entry.args?.[entry.args.indexOf('--root') + 1], good = server && existsSync(server) && (!at || existsSync(at)); let shake = null;
    if (good) { const r = spawnSync(entry.command === 'node' ? process.execPath : entry.command, entry.args, { input: `${JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} })}\n${JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' })}\n`, encoding: 'utf8', timeout: 20000 }); try { const [a, b] = r.stdout.trim().split('\n').map((l) => JSON.parse(l)); shake = `MCP answers (${a.result.serverInfo.name} ${a.result.serverInfo.version}, ${b.result.tools.length} tools)`; } catch { shake = null; } }
    add('AI clients', good && !!shake, good ? `${shake ?? 'MCP does not answer'}; skills ${['dango-game', 'dango-threejs'].filter((n) => existsSync(join(root ?? here, '.claude', 'skills', n))).join(', ') || 'none'}` : `.mcp.json points to ${!existsSync(server ?? '') ? server : at}, which is not there any more`, good && shake ? 'a client asks once before it uses a project MCP server: say yes' : 'dango init, here, again', true); }
  return out;
}
export const report = (rows) => rows.map((r) => `${r.ok ? 'ok  ' : 'NO  '} ${r.part.padEnd(11)} ${r.says}${r.next ? `\n      next: ${r.next}` : ''}`).join('\n');
