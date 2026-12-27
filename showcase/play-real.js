// Plays a scene in a real browser with real key presses, in real time, then presses R. node showcase/play-real.js <scene> "<winning play input>"
import { chromium } from 'playwright-core'; import { chromium as findChromium, FLAGS } from '../tools/browser.js'; import { start } from './serve.js';
const [, , k, text] = process.argv, KEY = { right: 'KeyD', left: 'KeyA', forward: 'KeyW', back: 'KeyS', jump: 'Space', action: 'KeyF' };
const s = await start(20000 + Math.floor(Math.random() * 20000)), own = await chromium.launchServer({ executablePath: findChromium(), headless: true, args: FLAGS });
const stop = async (c) => { await Promise.race([own.kill(), new Promise((r) => setTimeout(r, 4000))]); process.exit(c); }; setTimeout(() => { console.log(k, 'TIMEOUT'); stop(1); }, 80000);
const p = await (await chromium.connect(own.wsEndpoint())).newPage({ viewport: { width: 1280, height: 720 } }), errors = []; p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await p.goto(`http://127.0.0.1:${s.address().port}/engine/view.html?scene=ours/${k}/scene.json`); await p.waitForFunction(() => window.__dango?.sim); await p.waitForTimeout(1200); await p.keyboard.press('KeyR');
const st = () => p.evaluate(() => { const x = window.__dango.sim.state; return { status: x.status, frame: x.frame, coins: x.coins, deaths: x.deaths, hud: x.hud }; }); let at = (await st()).frame, down = new Set();
for (const part of text.split(';')) { const m = /^\s*(\S+)\s+(\d+)\s*$/.exec(part); if (!m) continue; const want = new Set(m[1].split('+').map((x) => KEY[x]).filter(Boolean));
  for (const c of down) if (!want.has(c)) await p.keyboard.up(c); for (const c of want) if (!down.has(c)) await p.keyboard.down(c); down = want; at += +m[2];
  await p.waitForFunction((f) => window.__dango.sim.state.frame >= f || window.__dango.sim.state.status === 'won', at, { polling: 'raf' }); }
for (const c of down) await p.keyboard.up(c); await p.waitForTimeout(500); const end = await st(); await p.screenshot({ path: `showcase/shots/${k}-ours-win.png` }); await p.keyboard.press('KeyR'); await p.waitForTimeout(150); const again = await st();
console.log(k, 'end', JSON.stringify(end), '| after R', JSON.stringify(again), '| errors', errors.length ? errors : 'none'); stop(end.status === 'won' && again.frame < 40 && again.status !== 'won' ? 0 : 1);
