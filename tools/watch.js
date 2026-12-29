// dango serve --watch: saving a file of the game shows it in the open page. A scene is put in live; rules, views and models load the page again; a file that is half written or wrong leaves the game as it was and says why, and the next good save goes on. Only serve uses this: a packed game knows nothing of it.
import { existsSync, readFileSync, watch as fsWatch } from 'node:fs'; import { basename, dirname, resolve } from 'node:path';
import { normalize } from '../engine/schema.js'; import { parseJson } from './json.js'; import { reach } from './pack.js';
/** What the page runs: it listens, puts a new scene in or loads again, and shows what is wrong. */
export const PAGE = `<script>(()=>{const s=new EventSource('/watch'),say=(t)=>{let e=document.getElementById('dango-watch');if(!e){e=document.createElement('div');e.id='dango-watch';e.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;padding:10px 14px;background:#7a1f1f;color:#fff;font:13px/1.4 monospace;white-space:pre-wrap;z-index:99;border-radius:8px';document.body.append(e)}e.textContent=t;e.hidden=!t};s.onmessage=async(m)=>{const o=JSON.parse(m.data);window.__dangoWatch=(window.__dangoWatch||0)+1;if(o.k==='bad')return say(o.text);say('');if(o.k==='scene'){const ok=await window.__dango?.apply?.(o.raw).catch((e)=>(say(String(e.message||e)),null));if(ok===false)location.reload()}else location.reload()}})();</script>`;

/** file: the first scene. send(message) reaches every open page. Returns { stop, own(file, text) }: own() tells it about a write of the debug mode itself, which the page has already. */
export function watcher(file, send, log = () => {}) {
  const first = resolve(file), seen = new Map(), mine = new Map(), dirs = new Map(); let timer = null, changed = new Set(), stopped = false;
  /** The files of the game now: levels, their files, rules and views with their imports. A level that does not read keeps its old list. */
  const files = () => { const out = new Set(); for (let f = first, n = 0; f && n < 50 && !out.has(f); n++) { out.add(f); let raw; try { raw = parseJson(readFileSync(f, 'utf8')); } catch { break; } const { scene } = normalize(raw); if (!scene) break; const d = dirname(f); for (const x of scene.files) out.add(resolve(d, x)); for (const k of ['logic', 'view']) if (scene[k]) for (const g of reach(resolve(d, scene[k]))) out.add(g); f = scene.next ? resolve(dirname(first), scene.next) : null; } return out; };
  let all = files(); for (const f of all) seen.set(f, existsSync(f) ? readFileSync(f, 'utf8') : null);
  const look = () => {
    const need = new Set([...all].map(dirname));
    for (const [d, w] of dirs) if (!need.has(d)) { w.close(); dirs.delete(d); }
    for (const f of [...seen.keys()]) if (!all.has(f)) seen.delete(f);
    for (const d of need) if (!dirs.has(d)) try { dirs.set(d, fsWatch(d, (ev, name) => { if (stopped) return; const f = name && resolve(d, String(name)); if (f && all.has(f)) { changed.add(f); clearTimeout(timer); timer = setTimeout(settle, 150); } })); } catch {}
  };
  const settle = () => { if (stopped) return; const now = [...changed]; changed = new Set(); const real = now.filter((f) => { const t = existsSync(f) ? readFileSync(f, 'utf8') : null; if (t === seen.get(f)) return false; seen.set(f, t); if (mine.get(f) === t) { mine.delete(f); return false; } return true; }); if (!real.length) return;
    const levels = real.filter((f) => /\.json$/i.test(f) && (f === first || all.has(f))), other = real.filter((f) => !levels.includes(f));
    for (const f of levels) { let raw; try { raw = parseJson(seen.get(f) ?? ''); } catch (e) { log(`watch: ${basename(f)} is not valid JSON yet (${e.message}); the game stays as it was`); return send({ k: 'bad', text: `${basename(f)} is not valid JSON: ${e.message}\nThe game goes on as it was; save it again when it is right.` }); } const { errors } = normalize(raw); if (errors.length) { log(`watch: ${basename(f)}: ${errors[0]}`); return send({ k: 'bad', text: `${basename(f)}:\n${errors.slice(0, 5).join('\n')}\nThe game goes on as it was.` }); } }
    all = files(); look(); for (const f of all) if (!seen.has(f)) seen.set(f, existsSync(f) ? readFileSync(f, 'utf8') : null);
    if (other.length || levels.some((f) => f !== first)) { log(`watch: ${real.map((f) => basename(f)).join(', ')} -> the page loads again`); return send({ k: 'reload', files: real.map((f) => basename(f)) }); }
    log(`watch: ${basename(first)} -> put in live`); send({ k: 'scene', raw: parseJson(seen.get(first)) });
  };
  look(); return { stop() { stopped = true; clearTimeout(timer); timer = null; changed.clear(); for (const w of dirs.values()) w.close(); dirs.clear(); seen.clear(); mine.clear(); }, own(f, text) { mine.set(resolve(f), text); } };
}
