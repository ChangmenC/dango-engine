#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, normalize as clean, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { start } from './engine/load.js';
import { ask, check, describe } from './engine/inspect.js';
import { parseInputs } from './engine/sim.js';
import { chromium, FLAGS } from './tools/browser.js';
const HOME = dirname(fileURLToPath(import.meta.url)), [cmd, file, ...rest] = process.argv.slice(2);
if (/^(open|map|find|code|set|play|diff|close|install)$/.test(cmd ?? '') && !(cmd === 'play' && /\.json$/.test(file ?? ''))) { const { main } = await import('./attach/cli.js'); await main(process.argv.slice(2)); await new Promise((r) => setTimeout(r, 20)); process.exit(process.exitCode ?? 0); }
/** npm may put the libraries next to this package instead of inside it. */
const NM = [HOME, dirname(dirname(HOME)), dirname(HOME)].map((d) => join(d, 'node_modules')).find((d) => existsSync(join(d, 'three'))) ?? join(HOME, 'node_modules');
const opt = (n) => rest.flatMap((a, i) => (a === `--${n}` ? [rest[i + 1]] : [])), pos = rest.filter((a, i) => !a.startsWith('--') && (!rest[i - 1]?.startsWith('--') || rest[i - 1] === '--labels'));
const HELP = `NEW GAME (one scene.json)
  start                              the manual, one page: read this first. The engine's own files are never needed
dango <command> <scene.json>
  check    scene                     validate + find problems (exit 1 on errors)
  describe scene                     list everything with positions, sizes and jump range
  play     scene "right 60; right+jump 20" [--trace 30] [--ask "near player 5"] [--bot bot.js]   headless run: events, answers, state, hash
  test     scene ["name: steps => expectation" --keep]   plays the kept tests and reports only what fails; run it after every change
  roam     scene [--minutes 1] [--runs 6]   a player who tries everything: where one gets stuck or falls, what is never reached, what gets slower
  how      health bar                the lines of the manual about something, instead of the whole manual
  shot     scene out.png ["inputs | more | more"] [--labels] [--full]  picture 800 wide (--full 1280, one file per moment; --from x,y,z --to x,y,z from anywhere, without texts); each | adds a moment to one sheet
  perf     scene [--why]             draw calls, triangles, ms per frame; --why: what each feature costs and how to cut it
  serve    scene [--port 5180] [--release]   play it in a browser; F2 = debug mode, --release = without it
  mood                               how to add weather, lights, neon, effects, art styles
  more                               how to add enemies, animated characters, first person, keys, sound, levels, saves, own drawing
  land                               how to add hills, roads, rivers, fences, forests
  cars                               how to add cars to drive, rivals, laps, a chasing camera, a small map
  own      [scene]                   you build the main picture yourself in Three.js (finest look): all you need on one page, with this scene's light
  three                              ways out: renderer, post-processing, physics world, pasted Three.js code, old GLSL shaders
  host     scene [--port 5190] [--lan]   play it together: hands out the page and keeps the rooms ("online" in the scene); --lan: also for others in the same network
  bots     scene 50 [--seconds 20] [--delay 60 --jitter 30]   that many players who run about and shoot, against a server of its own: load, traffic, refused moves
  pack     scene game.html           the finished game as one file: double click to play, phones too
With Blender (free; BLENDER_EXE overrides the path):
  glsl     fx.frag fx.js             old shader code (GLSL, ShaderToy) -> TSL that can be imported
  import   model.blend|fbx|bvh|obj|stl|ply|usd|gltf|glb out.glb [--faces 20000] [--materials] [--sim 1-90]   convert; fewer triangles; node materials -> pictures; cloth and rigid bodies -> animation
  bake     scene [model id] [--size 2048]   soft shadows and bounced light of all lamps, worked out once, free while playing
  render   scene|model.blend|glb out.png|.mp4|sky.hdr [--from x,y,z --to x,y,z] [--size 1920x1080] [--sky] [--clear]   path traced picture, film or sky

EXISTING THREE.JS PROJECT
dango guide                            the manual for this, one page
${(await import('./attach/cli.js')).HELP}`;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
/** The debug mode is a folder of its own. Without it (lean install) nothing here changes. */
const DEBUG = join(HOME, 'debug', 'server.js'), debugMode = async () => (existsSync(DEBUG) ? import(pathToFileURL(DEBUG).href) : null);
function serve(scene, port, dbg = null, together = null /* { address } of an online game */) {
  const roots = { engine: join(HOME, 'engine'), nm: NM, game: dirname(resolve(scene)), ...(dbg ? { debug: join(HOME, 'debug') } : {}) };
  const server = createServer(async (req, res) => {
    let path; try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); return res.end(); } /* a scanner must not end the server */
    if (path === '/') { res.writeHead(302, { location: `/engine/view.html?scene=${encodeURIComponent(basename(scene))}&game=${encodeURIComponent(basename(dirname(resolve(scene))))}${together ? `&online=1${['room', 'name'].map((k) => new URL(req.url, 'http://x').searchParams.get(k)).map((v, i) => (v ? `&${['room', 'name'][i]}=${encodeURIComponent(v)}` : '')).join('')}` : ''}` }); return res.end(); }
    if (dbg && req.method === 'POST' && path.startsWith('/debug/')) return dbg.handle(req, res, path.slice(7));
    const [, root, ...tail] = path.split('/'), base = roots[root], full = base && clean(join(base, tail.join('/')));
    if (!full || !full.startsWith(base + sep) || (root === 'game' && /(^|[\\/])\./.test(full.slice(base.length)))) { res.writeHead(404); return res.end(); }
    try { let data = await readFile(full); if (dbg && path === '/engine/view.html') data = dbg.inject(data.toString()); res.writeHead(200, { 'content-type': MIME[extname(full)] ?? 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data); } catch { res.writeHead(404); res.end(); }
  });
  return new Promise((ok, no) => server.once('error', (e) => no(e.code === 'EADDRINUSE' ? new Error(`port ${port} is in use, perhaps by this game already. Another one: --port ${port + 1}`) : e)).listen(port, together?.address ?? '127.0.0.1', () => ok(server)));
}
/** Port 0 can land on one that Chrome refuses to open (6667, 6000...), so pick from a safe range. */
async function freePort(listen) { for (let i = 0; ; i++) try { return await listen(20000 + Math.floor(Math.random() * 20000)); } catch (e) { if (i > 20) throw e; } }
/** Runs in the page: describes the picture in words so nobody has to look at it to spot a black or washed-out frame. */
async function brightness([b64, styled, sky]) {
  const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob()), c = new OffscreenCanvas(320, 180), g = c.getContext('2d'); g.drawImage(img, 0, 0, 320, 180);
  const d = g.getImageData(0, 0, 320, 180).data, n = d.length / 4; let sum = 0, dark = 0, bright = 0; const tones = new Set(), low = [], late = ['dusk', 'sunset'].includes(sky), dim = late || ['night', 'city', 'storm'].includes(sky);
  for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; sum += l; if (l < 8) dark++; if (l > 250) bright++; if (i > d.length / 2 && i < d.length * 0.9) low.push(l); tones.add((d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | d[i + 2] >> 5); }
  const mean = Math.round(sum / n / 2.55), pd = Math.round(dark / n * 100), pb = Math.round(bright / n * 100), ground = Math.round(low.sort((a, b) => a - b)[low.length >> 1] / 2.55);
  return `picture: brightness ${mean}%${late ? `, ground ${ground}% (an evening: 20-35)` : ''}, black ${pd}%, burnt-out ${pb}%, ${tones.size} colour groups -> ${tones.size < 4 ? 'EMPTY PICTURE' : styled ? 'ok (art style on)' : pd > 40 || mean < (dim ? 7 : 15) ? 'TOO DARK (raise look.exposure)' : pb > 15 || mean > 85 ? 'TOO BRIGHT (lower look.exposure)' : late && ground > 40 ? 'FLAT: the ground is too bright for an evening. Leave look.sun, exposure and ambient out, or put the sun low and behind what one looks at; darker floors' : 'ok'}`;
}
async function withPage(scene, fn) {
  const { chromium: pw } = await import('playwright-core'), server = await freePort((port) => serve(scene, port));
  const own = await pw.launchServer({ executablePath: chromium(), headless: true, args: FLAGS }), browser = await pw.connect(own.wsEndpoint());
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } }), logs = [];
    page.on('pageerror', (e) => logs.push(e.message)); page.on('console', (m) => m.type() === 'error' && logs.push(m.text()));
    await page.goto(`http://127.0.0.1:${server.address().port}/engine/view.html?manual&scene=${encodeURIComponent(basename(scene))}`);
    await page.waitForFunction(() => window.__dango, null, { timeout: 30000 });
    const bad = await page.evaluate(() => window.__dango.error); if (bad) throw new Error(bad);
    const out = await fn(page); if (logs.length) console.log(`browser errors:\n${logs.join('\n')}`); return out;
  // A polite close takes 30+ s on this machine; kill() only ends the browser started above.
  } finally { await Promise.race([own.kill(), new Promise((r) => setTimeout(r, 5000))]); server.close(); server.closeAllConnections(); }
}
/** The first value among the rules' numbers that is not a number any more. */
const lostNumber = (o, name = 'sim.state.vars', deep = 0) => { if (typeof o === 'number') return Number.isNaN(o) ? name : null; if (o && typeof o === 'object' && deep < 6) for (const k in o) { const r = lostNumber(o[k], `${name}.${k}`, deep + 1); if (r) return r; } return null; };
/** Plays steps. --bot file.js: its function decides the keys of every frame, bot(sim) -> "forward+left" or an input. Returns the game and every input as played, so that a browser can repeat them. */
async function drive(sim, text, each) {
  const f = opt('bot')[0], played = []; let bot = null, nan = null; if (f) { const m = await import(pathToFileURL(resolve(f)).href); bot = m.default ?? m.bot; if (typeof bot !== 'function') throw new Error(`${f}: export default function (sim) { return 'forward+left'; }`); }
  let never = null, looked = false; const steps = function* () { // "right until x > 20 max 600": the last word is an expectation as in "dango test"
    if (!/\suntil\s/.test(text)) return yield* parseInputs(text, sim.scene.keys);
    for (const raw of text.split(/[;\n]/).map((s) => s.trim()).filter(Boolean)) { if (/^look\s/i.test(raw)) looked = true; const m = /^(\S+)\s+until\s+(.+?)(?:\s+max\s+(\d+))?$/.exec(raw), also = looked && !/^look\s/i.test(raw) ? { look: 'ahead' } : null; if (!m) { for (const i of parseInputs(raw, sim.scene.keys)) yield also && !i.restart ? { ...i, ...also } : i; continue; }
      const { holds } = await_; let n = Number(m[3] ?? 3600); for (; n > 0 && !holds(sim, m[2]) && sim.state.status === 'playing'; n--) yield { ...parseInputs(m[1], sim.scene.keys)[0], ...also }; if (!holds(sim, m[2])) { never = m[2]; return; } } }, await_ = await import('./tools/test.js');
  for (let i of steps()) {
    if (i.restart) sim = sim.again(); else { if (bot) { const k = bot(sim); i = { ...(typeof k === 'string' ? parseInputs(k || 'wait', sim.scene.keys)[0] : k), ...i }; } sim.step(i); }
    played.push(i); if (!nan && sim.state.frame % 10 === 0 && (nan = lostNumber(sim.state.vars))) console.log(`ERROR ${nan} is NaN (not a number) by frame ${sim.state.frame}`); if (each?.(sim) === false) break;
  }
  return { sim, played, never };
}
const line = (e) => `${e.frame} ${e.type}${e.id ? ` ${e.id}` : ''}${e.at ? ` at [${e.at.join(', ')}]` : ''}${e.coins ? ` ${e.coins}` : ''}${e.seconds ? ` ${e.seconds}s` : ''}${e.text ? ` "${e.text}"` : ''}${e.choices ? ` -> ${e.choices}` : ''}${e.clip ? ` ${e.clip}` : ''}`;
const commands = {
  async check() { const sim = await start(file), notes = check(sim, sim.scene.logic ? readFileSync(resolve(dirname(file), sim.scene.logic), 'utf8') : ''); try { const t = sim.again(); for (let i = 0; i < 60; i++) t.step({}); const nan = lostNumber(t.state.vars); if (nan) notes.push(`ERROR ${nan} is NaN (not a number) within the first second.`); } catch (e) { notes.push(`ERROR ${e.message}${whose(e)}`); } console.log(notes.join('\n') || 'OK: no problems found'); if (notes.some((n) => n.startsWith('ERROR'))) process.exitCode = 1; },
  async describe() { console.log(describe(await start(file))); },
  async play() {
    let sim = await start(file), shown = 0; const every = Number(opt('trace')[0] ?? 0);
    const flush = () => { while (shown < sim.events.length) console.log(line(sim.events[shown++])); };
    const text = pos[0] ?? (opt('bot').length ? 'wait 3600' : 'wait 60'), more = /restart/i.test(text), { never } = await drive(sim, text, (now) => { if (now !== sim) { sim = now; shown = 0; console.log('restart'); } flush(); if (every && sim.state.frame % every === 0) console.log(`  ${ask(sim, 'state')}`); return more || sim.state.status === 'playing'; });
    if (sim.state.panel?.idle) console.log(`WAITING for an answer since frame ${sim.state.frame} (${sim.state.panel.idle} steps did nothing). Steps: "choose 1", "choose" goes on reading, "choose 0" closes.`); if (never) { console.log(`NEVER came true: ${never}`); process.exitCode = 1; } for (const q of opt('ask')) console.log(`${q} -> ${ask(sim, q)}`);
    console.log(`${ask(sim, 'state')} hash ${sim.hash()}`);
  },
  async test() {
    const { readTests, runTests, testFile, keep } = await import('./tools/test.js'), f = testFile(file), one = pos[0]?.includes('=>') ? pos[0].replace(/^(?![^:=]+:)/, 'new: ') : null; if (!one && !existsSync(f)) throw new Error(`no tests yet. Try one: dango test ${basename(file)} "bridge: right 120; right+jump 20 => x > 8 && deaths == 0" --keep   (kept in ${basename(f)}; expectations are JavaScript with x y z speed coins deaths won lost vars hud count('event', 'id') gone('id') dist('id') sim; steps may say "right until x > 20")`);
    const all = readTests(one ?? await readFile(f, 'utf8')), list = one || !pos[0] ? all : all.filter((t) => t.name.includes(pos[0])); if (!list.length) throw new Error(`no test called "${pos[0]}". There are: ${all.map((t) => t.name).join(', ')}`);
    const { text, ok } = await runTests(await start(file), list, drive); console.log(text); if (!ok) process.exitCode = 1; else if (one && rest.includes('--keep')) { keep(f, list[0].line); console.log(`kept in ${basename(f)}`); }
  },
  async roam() { const { roam } = await import('./tools/roam.js'), n = (k, d) => Number(opt(k)[0] ?? d), out = roam(await start(file), { minutes: n('minutes', 1), runs: n('runs', 6) }); for (const o of out) console.log(`${o.text}${o.e ? `${whose(o.e)} ${o.more}` : ''}`); if (out.some((o) => o.bad)) process.exitCode = 1; },
  async shot() {
    const parts = (pos[1] ?? 'wait 1').split('|').map((s) => s.trim()).filter(Boolean).slice(0, 9), out = resolve(pos[0] ?? 'shot.png'), full = rest.includes('--full'), takes = []; let sim = await start(file); for (const p of parts) { const r = await drive(sim, p); sim = r.sim; takes.push(r.played); } let unlike = [];
    const spot = (k) => { const v = opt(k)[0]?.split(',').map(Number); if (v && !(v.length === 3 && v.every(Number.isFinite))) throw new Error(`--${k} x,y,z`); return v; }, from = spot('from'), to = spot('to'); if (!from !== !to) throw new Error('a free camera needs both: --from x,y,z --to x,y,z');
    const hash = await withPage(file, async (p) => { if (from) await p.evaluate(([a, b]) => window.__dango.see(a, b), [from, to]); const { decode, encode, sheet } = await import('./tools/png.js'), all = []; let h, png; for (const part of takes) { h = await p.evaluate((t) => { document.querySelectorAll('.tag').forEach((e) => e.remove()); return window.__dango.run(t); }, part); if (full && takes.length > 1) await writeFile(out.replace(/(\.\w+)?$/, (e) => `-${all.length + 1}${e || '.png'}`), await p.screenshot()); if (rest.includes('--labels')) await p.evaluate(() => window.__dango.label()); png = await p.screenshot(); all.push(png); } if (!full || takes.length < 2) await writeFile(out, full ? png : encode(sheet(all.map(decode)))); if (h !== sim.hash()) { const a = sim.values(), b = new Map(await p.evaluate(() => window.__dango.sim.values())); unlike = a.filter(([k, v]) => b.get(k) !== v).map(([k, v]) => `${k} ${v} here, ${b.get(k)} in the browser`); } console.log(await p.evaluate(brightness, [png.toString('base64'), !!sim.scene.style, sim.scene.sky])); return h; });
    console.log(`${full && takes.length > 1 ? `${takes.length} pictures: ${out.replace(/(\.\w+)?$/, (e) => `-1${e || '.png'}`)} ...` : out}\nbrowser hash ${hash}, headless hash ${sim.hash()}: ${hash === sim.hash() ? 'same' : `DIFFERENT, first in:\n  ${unlike.slice(0, 5).join('\n  ') || 'nothing that can be named'}\nRules must not use Math.random, Date or the page.`}`); if (hash !== sim.hash()) process.exitCode = 1;
  },
  async perf() { if (rest.includes('--why')) { const { why, report } = await import('./tools/perf.js'), { scene } = await start(file), raw = JSON.parse(await readFile(file, 'utf8')); return console.log(report(await withPage(file, async (page) => {
      const url = page.url(), browser = page.context().browser(); await page.goto('about:blank'); // every measurement in a page of its own: nothing piles up, and one that fails does not end the report
      return why(raw, scene, async (s) => { const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }), bad = []; p.on('pageerror', (e) => bad.push(e.message)); p.on('console', (m) => m.type() === 'error' && bad.push(m.text()));
        try { await p.route(`**/game/${encodeURIComponent(basename(file))}`, (r) => r.fulfill({ json: s })); await p.goto(url); await p.waitForFunction(() => window.__dango, null, { timeout: 60000 }); const r = await p.evaluate(async (most) => { const G = window.__dango; if (G.error) throw Error(G.error); const t = (await G.bench(8)).total, n = Math.max(30, Math.min(most, Math.round(2500 / t))); await G.bench(n / 3, true); const r = await G.bench(n, true); return { ...r, total: r.low, ...G.info() }; }, +process.env.DANGO_FRAMES || 360); return bad.length ? { error: bad[0] } : r; } catch (e) { return { error: bad[0] ?? e.message }; } finally { await p.close().catch(() => {}); } });
    }))); }
    const r = await withPage(file, (p) => p.evaluate(async () => { await window.__dango.bench(40); const t = await window.__dango.bench(240); return { ...t, ...window.__dango.info() }; })); console.log(`${r.backend}, draw calls ${r.calls}${r.recorded ? ` (what stands still is recorded: next to no work for the processor)` : ''}, triangles ${r.triangles}, ${r.total.toFixed(2)} ms per frame at 1280x720 (script ${r.cpu.toFixed(2)}, waiting for the GPU ${(r.total - r.cpu).toFixed(2)})`); },
  async serve() { await start(file); const s = await serve(file, Number(opt('port')[0] ?? 5180), rest.includes('--release') ? null : (await debugMode())?.debugServer(resolve(file))); console.log(`http://127.0.0.1:${s.address().port}/${existsSync(DEBUG) && !rest.includes('--release') ? '   (F2 in the game: debug mode)' : ''}`); },
  async host() {
    const sim = await start(file), { scene } = sim; if (!scene.online) throw new Error('the scene is for one player: add "online": { "players": 8 } to it (dango how online).'); const { host } = await import('./tools/host.js'), { default: R } = await import('@dimforge/rapier3d-deterministic-compat'), { createSim } = await import('./engine/sim.js'), { files } = await (await import('./engine/load.js')).loadScene(file);
    const rules = scene.logic ? (await import(pathToFileURL(resolve(dirname(resolve(file)), scene.logic)).href)).online : null, lan = rest.includes('--lan'), server = await serve(file, Number(opt('port')[0] ?? 5190), null, { address: lan ? '0.0.0.0' : '127.0.0.1' }); host({ server, scene, rules: rules ?? {}, world: () => createSim(R, scene, files), log: (t) => console.log(t) });
    const port = server.address().port; console.log(`http://127.0.0.1:${port}/?name=me   up to ${scene.online.players} players; other rooms: ?room=name`); if (lan) { const { networkInterfaces } = await import('node:os'); for (const a of Object.values(networkInterfaces()).flat()) if (a.family === 'IPv4' && !a.internal) console.log(`http://${a.address}:${port}/   in the same network`); }
  },
  async bots() { const { bots } = await import('./tools/bots.js'), n = (k, v) => Number(opt(k)[0] ?? v); console.log(await bots({ file, count: Number(pos[0] ?? 20), seconds: n('seconds', 20), delay: n('delay', 0), jitter: n('jitter', 0) })); },
  async pack() {
    const { scene } = await start(file), out = resolve(pos[0] ?? file.replace(/\.json$/, '.html')); if (!/\.html$/i.test(out)) throw new Error('the output must end in .html'); const { pack } = await import('./tools/pack.js'), levels = []; for (let f = file, s = scene; f && !levels.some((l) => resolve(l.file) === resolve(f)); f = s.next && join(dirname(file), s.next)) { if (levels.length) s = (await start(f)).scene; levels.push({ file: f, scene: s, raw: JSON.parse(await readFile(f, 'utf8')) }); } const r = pack(HOME, NM, levels, out); for (const l of new Set(r.lost)) { console.error(`ERROR ${l}`); process.exitCode = 1; }
    console.log(`${out}  ${(r.bytes / 1e6).toFixed(1)} MB, ${r.modules} modules, ${levels.length > 1 ? `${levels.length} levels, ` : ''}no debug code`);
  },
  async knobs() { const d = await debugMode(); if (!d) throw new Error('the debug mode is not installed'); console.log(d.knobs(file, pos)); },
  async notes() { const d = await debugMode(); if (!d) throw new Error('the debug mode is not installed'); console.log(d.notes(file)); },
  async bake() { const n = (k, d) => { const i = rest.indexOf(k); return i < 0 ? d : Number(rest[i + 1]); }, { bake } = await import('./tools/bake.js'), out = await bake(file, { size: n('--size', 2048), samples: n('--samples', 256), only: pos[0] && !/^\d+$/.test(pos[0]) ? pos[0] : null }); for (const o of out) console.log(`${o.id}: ${o.file}  ${o.objects} objects lit in ${o.seconds} s (${o.device}). scene.json now uses it; "from" keeps the unlit file for the next bake.`); },
  async render() {
    const n = (k, d) => (opt(k)[0] === undefined ? d : opt(k)[0].split(/[x,-]/).map(Number)), place = (k) => (opt(k)[0] === undefined ? undefined : opt(k)[0].split(',').map(Number)), out = pos[0] ?? file.replace(/\.\w+$/, '.png'), sky = rest.includes('--sky'), { render } = await import('./tools/bake.js');
    const r = await render(file, out, { size: n('size', sky ? [2048, 1024] : [1920, 1080]), samples: n('samples', [sky ? 256 : 192])[0], from: place('from'), to: place('to'), fov: n('fov', [undefined])[0], sky, clear: rest.includes('--clear'), frames: n('frames') }); console.log(`${resolve(out)}  ${r.seconds} s (${r.device})${sky ? `\nuse it: "sky": "${basename(out)}" (copy it next to scene.json)` : ''}`);
  },
  async glsl() {
    const { translate } = await import('./tools/glsl.js'), out = resolve(pos[0] ?? file.replace(/\.\w+$/, '.tsl.js')); if (resolve(file) === out) throw new Error('output would overwrite the input; choose another name.');
    const { js, set, notes } = await translate(await readFile(file, 'utf8'), join(NM, 'three')); await writeFile(out, js); console.log(`${out}  import { result } from it${set.length ? `; set from outside: ${set.join(', ')}` : ''}`); for (const n of notes) console.log(`TODO ${n}`);
  },
  async import() {
    const out = resolve(pos[0] ?? file.replace(/\.\w+$/, '.glb')); if (!existsSync(file)) throw new Error(`cannot read ${file}`); if (resolve(file) === out) throw new Error('output would overwrite the input; choose another name.');
    if (/\.glb$/i.test(file) && !rest.some((a) => a.startsWith('--'))) { const { unpack } = await import('./tools/unpack.js'), { glb, done } = await unpack(await readFile(file), join(NM, 'three')); (await import('node:fs')).writeFileSync(out, glb); return console.log(`${out}  ${(glb.length / 1e6).toFixed(1)} MB  ${done.length ? `unpacked: ${done.join(', ')}` : 'was not compressed, copied as it is'}`); }
    const has = (k) => rest.includes(`--${k}`), num = (k, d) => (has(k) ? (Number.isFinite(+opt(k)[0]) ? +opt(k)[0] : d) : undefined), sim = has('sim') ? (/^\d+-\d+$/.test(opt('sim')[0] ?? '') ? opt('sim')[0].split('-').map(Number) : [1, 90]) : undefined;
    const { inBlender } = await import('./tools/bake.js'), { parts, notes } = await inBlender('blender_to_glb.py', [resolve(file), out, JSON.stringify({ faces: num('faces', 20000), materials: num('materials', 1024), sim })]);
    console.log(`${out}  ${(statSync(out).size / 1e6).toFixed(1)} MB`); for (const x of notes) console.log(x); for (const o of parts) console.log(`${o.name} size ${JSON.stringify(o.size)} collider ${o.collider ?? 'by name/auto'}${o.kind ? ` kind ${o.kind}` : ''}${o.mass ? ` mass ${o.mass}` : ''}`);
  },
};
/** The line of the game's own file that took part in the mistake. */
function whose(e) { for (const l of String(e.stack ?? '').split('\n')) { const m = /file:\/\/\/(.+?\.m?js)[^:]*:(\d+)/.exec(l); if (m && !/\/(node_modules|engine|tools|attach|debug)\/|\/dango\.js/.test(m[1])) return ` (${basename(decodeURI(m[1]))} line ${m[2]})`; } return ''; }
if (cmd === 'how') { const { how } = await import('./tools/how.js'); console.log(file ? how(HOME, [file, ...rest]) : 'dango how <one or two words>'); }
else if (cmd === 'mood') console.log(await readFile(join(HOME, 'MOOD.md'), 'utf8'));
else if (cmd === 'land') console.log(await readFile(join(HOME, 'LAND.md'), 'utf8'));
else if (cmd === 'cars') console.log(await readFile(join(HOME, 'CARS.md'), 'utf8'));
else if (cmd === 'own') { const { own } = await import('./tools/own.js'); console.log(own(file ? (await (await import('./engine/load.js')).loadScene(file)).scene : (await import('./engine/schema.js')).normalize({ win: 'none', player: { at: [0, 0, 0] }, things: [] }).scene)); }
else if (cmd === 'three') console.log(await readFile(join(HOME, 'THREE.md'), 'utf8'));
else if (cmd === 'more') console.log(await readFile(join(HOME, 'MORE.md'), 'utf8'));
else if (/^(start|manual|new|init|game)$/.test(cmd ?? '')) { const { call } = await import('./attach/cli.js'); console.log((await readFile(join(HOME, 'AGENTS.md'), 'utf8')).replace(/^Run from this folder: .*$/m, () => `Run in the folder of the game: \`${call()} <command> <scene.json>\``)); }
else if (cmd === 'guide') console.log((await readFile(join(HOME, 'attach', 'SKILL.md'), 'utf8')).replace(/^---[^]*?---\s*/, ''));
else if (!cmd || /^(-*help|-h)$/.test(cmd)) console.log(HELP);
else if (!commands[cmd]) { // a slip costs one line, not the whole help
  const pairs = (w) => new Set([...w].map((c, i) => c + (w[i + 1] ?? ''))), mine = pairs(cmd), like = (w) => { const p = pairs(w); return [...p].filter((x) => mine.has(x)).length / Math.max(p.size, mine.size); }, best = [...HELP.matchAll(/^(?:dango| ) +([a-z]+) /gm)].map((m) => m[1]).sort((a, b) => like(b) - like(a))[0];
  console.error(`${/\.json$/.test(cmd) ? `which command? For example: dango check ${cmd}.` : `no command "${cmd}"${like(best) >= 0.4 ? `, did you mean "${best}"?` : '.'}`} "dango start" prints the manual, "dango how <word>" finds something in it, "dango help" lists all commands.`); process.exitCode = 1; }
else if (!file) { console.error(`which scene? ${HELP.split('\n').find((l) => l.startsWith(`  ${cmd} `))?.trim().replace(/ +/g, ' ') ?? `dango ${cmd} scene.json`}`); process.exitCode = 1; }
else try { await commands[cmd](); } catch (e) { console.error(`ERROR ${e.message}${whose(e)}`); process.exitCode = 1; } finally { if (/^(shot|perf)$/.test(cmd)) setTimeout(() => process.exit(), 50); /* the browser connection would keep Node alive, and without a browser the server */ }
