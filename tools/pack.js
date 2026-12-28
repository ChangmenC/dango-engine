// The finished game as one HTML file: opens with a double click, needs no server and no network, holds no debug code.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { gzipSync } from 'node:zlib'; import { words } from '../engine/words.js';
const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"'\n]+)\2/g;
const js = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

/** home: engine folder, nm: node_modules. levels: [{ file, scene (normalized), raw (its JSON) }], the first one starts. Returns { bytes, modules }. */
export function pack(home, nm, levels, out) {
  const { file, scene } = levels[0], dir = dirname(resolve(file)), every = (f) => levels.every((l) => f(l.scene)), html = readFileSync(join(home, 'engine/view.html'), 'utf8'), bare = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(html)[1]).imports;
  const real = (url) => join(url.startsWith('/nm/') ? nm : home, url.startsWith('/nm/') ? url.slice(4) : url.slice(1));
  const unused = { './net.js': every((s) => !s.online), './style.js': every((s) => ![s, ...Object.values(s.moods)].some((m) => m.style)), './weather.js': every((s) => ![s, ...Object.values(s.moods)].some((m) => Object.values(m.weather ?? {}).some((v) => v > 0))), './mood.js': every((s) => !Object.keys(s.moods).length), './effects.js': every((s) => !s.effects.length && !s.lights.length), './lens.js': every(({ look: l }) => !(l.gi || l.reflect || l.rays || l.blur || l.motion || l.flare || l.fringe || l.grain || l.warm || l.vivid !== 1)), './finish.js': every((s) => !s.logic && ![...s.things, ...s.models, ...s.strips].some((t) => t.finish || t.picture)), './carbody.js': every((s) => !s.logic && !s.things.some((t) => t.kind === 'car')), './map.js': every((s) => !s.map), './pictures.js': every((s) => !s.files.some((f) => /\.(png|jpe?g|webp|avif|hdr|exr)$/i.test(f))), './sound.js': every((s) => !s.sound), './actors.js': every((s) => !s.logic && !s.player.model && !s.player.figure && !s.things.some((t) => t.kind === 'walker')), './puppet.js': every((s) => !s.logic && !s.player.model && !s.things.some((t) => t.kind === 'walker')), './figure.js': every((s) => !s.logic && !s.player.figure && !s.player.model && !s.player.hold && !s.things.some((t) => t.kind === 'walker')) }, ids = new Map(), mods = [], lost = [];
  const find = (name, from) => { if (name.startsWith('.')) return join(dirname(from), name); if (bare[name]) return real(bare[name]); const p = Object.keys(bare).find((k) => k.endsWith('/') && name.startsWith(k)); return p ? join(real(bare[p]), name.slice(p.length)) : null; };
  const add = (path) => {
    if (ids.has(path)) return ids.get(path); const id = `m/${ids.size}`; ids.set(path, id); const slot = { id }; mods.push(slot);
    slot.code = readFileSync(path, 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '').replace(IMPORT, (all, head, q, name) => { if (path.startsWith(join(home, 'engine')) && unused[name]) return all; const f = find(name, path); if (!f || !existsSync(f)) { if (!path.startsWith(nm) && name.startsWith('.')) lost.push(`${basename(path)} imports "${name}": there is no such file, so the packed game will not start. Three.js: 'three/webgpu', 'three/tsl', 'three/addons/...'; surfaces of the engine: ctx.surface(...) in view.js.`); return all; } return `${head}${q}${add(f)}${q}`; }); return id;
  };
  const start = add(join(home, 'engine/view.js')), packed = Object.fromEntries(levels.map(({ file, scene, raw }) => [basename(file), { scene: raw, logic: scene.logic ? add(resolve(dir, scene.logic)) : null, view: scene.view ? add(resolve(dir, scene.view)) : null }])), files = Object.fromEntries([...new Set(levels.flatMap((l) => l.scene.files))].map((f) => [f, readFileSync(resolve(dir, f)).toString('base64')]));
  // One stream for all code: the parts resemble each other, so it gets smaller that way.
  const data = gzipSync(Buffer.from(JSON.stringify(mods.map((m) => [m.id, m.code]))), { level: 9 }).toString('base64');
  const boot = `const bin=(s)=>Uint8Array.from(atob(s),(c)=>c.charCodeAt(0)),D=document,G=${js({ name: scene.name, first: basename(file), levels: packed, files })};
window.__pack={...G,files:Object.fromEntries(Object.entries(G.files).map(([k,v])=>[k,bin(v)]))};
const raw=await new Response(new Blob([bin(D.getElementById('code').textContent)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const map=D.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports:Object.fromEntries(JSON.parse(raw).map(([k,v])=>[k,URL.createObjectURL(new Blob([v],{type:'text/javascript'}))]))});D.head.append(map);
const go=D.createElement('script');go.type='module';go.textContent='import "${start}"';D.body.append(go);`;
  const say = words(scene.lang), page = html.replace('<html>', `<html lang="${say.code}">`).replace('>…<', () => `>${say.loading.replace(/[<&]/g, '')}<`).replace(/<script type="importmap">.*?<\/script>\s*/s, '').replace(/<title>.*?<\/title>/, () => `<title>${scene.name.replace(/[<&]/g, '')}</title>`).replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script type="text/plain" id="code">${data}</script><script>(async()=>{${boot}})().catch((e)=>{document.getElementById('msg').textContent=${js(say.broken)}+': '+e.message})</script>`);
  writeFileSync(out, page); return { bytes: Buffer.byteLength(page), modules: mods.length, lost, name: basename(out) };
}
