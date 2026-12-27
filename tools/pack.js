// The finished game as one HTML file: opens with a double click, needs no server and no network, holds no debug code.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve, basename } from 'node:path';
import { gzipSync } from 'node:zlib';
const IMPORT = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s*)(["'])([^"'\n]+)\2/g;
const js = (o) => JSON.stringify(o).replace(/</g, '\\u003c');

/** home: engine folder, nm: node_modules. scene: normalized scene, raw: its JSON. Returns { bytes, modules }. */
export function pack(home, nm, file, scene, raw, out) {
  const dir = dirname(resolve(file)), html = readFileSync(join(home, 'engine/view.html'), 'utf8'), bare = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(html)[1]).imports;
  const real = (url) => join(url.startsWith('/nm/') ? nm : home, url.startsWith('/nm/') ? url.slice(4) : url.slice(1)), lively = Object.values(scene.weather).some((v) => v > 0);
  const unused = { './style.js': !scene.style, './weather.js': !lively, './effects.js': !scene.effects.length && !scene.lights.length, './sound.js': !scene.sound }, ids = new Map(), mods = [];
  const find = (name, from) => { if (name.startsWith('.')) return join(dirname(from), name); if (bare[name]) return real(bare[name]); const p = Object.keys(bare).find((k) => k.endsWith('/') && name.startsWith(k)); return p ? join(real(bare[p]), name.slice(p.length)) : null; };
  const add = (path) => {
    if (ids.has(path)) return ids.get(path); const id = `m/${ids.size}`; ids.set(path, id); const slot = { id }; mods.push(slot);
    slot.code = readFileSync(path, 'utf8').replace(/^\/\/# sourceMappingURL=.*$/gm, '').replace(IMPORT, (all, head, q, name) => { if (path.startsWith(join(home, 'engine')) && unused[name]) return all; const f = find(name, path); return f && existsSync(f) ? `${head}${q}${add(f)}${q}` : all; }); return id;
  };
  const start = add(join(home, 'engine/view.js')), logic = scene.logic ? add(resolve(dir, scene.logic)) : null, view = scene.view ? add(resolve(dir, scene.view)) : null, files = Object.fromEntries(scene.models.map((m) => [m.file, readFileSync(resolve(dir, m.file)).toString('base64')]));
  // One stream for all code: the parts resemble each other, so it gets smaller that way.
  const data = gzipSync(Buffer.from(JSON.stringify(mods.map((m) => [m.id, m.code]))), { level: 9 }).toString('base64');
  const boot = `const bin=(s)=>Uint8Array.from(atob(s),(c)=>c.charCodeAt(0)),D=document,G=${js({ scene: raw, logic, view, files })};
window.__pack={scene:G.scene,logic:G.logic,view:G.view,files:Object.fromEntries(Object.entries(G.files).map(([k,v])=>[k,bin(v)]))};
const raw=await new Response(new Blob([bin(D.getElementById('code').textContent)]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
const map=D.createElement('script');map.type='importmap';map.textContent=JSON.stringify({imports:Object.fromEntries(JSON.parse(raw).map(([k,v])=>[k,URL.createObjectURL(new Blob([v],{type:'text/javascript'}))]))});D.head.append(map);
const go=D.createElement('script');go.type='module';go.textContent='import "${start}"';D.body.append(go);`;
  const page = html.replace(/<script type="importmap">.*?<\/script>\s*/s, '').replace(/<title>.*?<\/title>/, () => `<title>${scene.name.replace(/[<&]/g, '')}</title>`).replace(/<script type="module" src="[^"]*"><\/script>/, () => `<script type="text/plain" id="code">${data}</script><script>(async()=>{${boot}})().catch((e)=>{document.getElementById('msg').textContent='打不开：'+e.message})</script>`);
  writeFileSync(out, page); return { bytes: Buffer.byteLength(page), modules: mods.length, name: basename(out) };
}
