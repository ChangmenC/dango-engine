// tiny bundler: every ES module becomes a function; everything goes inline into game.html
import fs from 'fs'; import path from 'path';
const root=import.meta.dirname, T=path.join(root,'node_modules/three');
const ids=new Map(), out=[];
const res=(s,from)=>s==='three'?path.join(T,'build/three.module.js'):s.startsWith('three/addons/')?path.join(T,'examples/jsm',s.slice(13)):path.resolve(path.dirname(from),s);
const names=s=>s.replace(/\/\*[\s\S]*?\*\//g,'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>{const [a,b]=x.split(/\s+as\s+/);return [a.trim(),(b||a).trim()]});
function mod(file){
  if(ids.has(file)) return ids.get(file);
  const id='m'+ids.size; ids.set(file,id);
  let s=fs.readFileSync(file,'utf8'), head='', ex='';
  s=s.replace(/^import\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/gm,(_,n,f)=>{const i=mod(res(f,file));head+=`const {${names(n).map(([a,b])=>a===b?a:a+':'+b)}}=${i};\n`;return ''});
  s=s.replace(/^import\s*\*\s*as\s+(\w+)\s+from\s*['"]([^'"]+)['"];?/gm,(_,n,f)=>{head+=`const ${n}=${mod(res(f,file))};\n`;return ''});
  s=s.replace(/^export\s*\{([^}]*)\}\s*from\s*['"]([^'"]+)['"];?/gm,(_,n,f)=>{const i=mod(res(f,file));ex+=names(n).map(([a,b])=>`${b}:${i}.${a},`).join('');return ''});
  s=s.replace(/^export\s*\{([^}]*)\};?/gm,(_,n)=>{ex+=names(n).map(([a,b])=>`${b}:${a},`).join('');return ''});
  s=s.replace(/^export\s+(const|let|function|class)\s+(\w+)/gm,(_,k,n)=>{ex+=n+',';return k+' '+n});
  if(/^(import|export)\s/m.test(s)) throw Error('unhandled import/export in '+file);
  out.push(`const ${id}=(()=>{\n${head}${s}\nreturn {${ex}};})();`); return id;
}
mod(path.join(root,'src/main.js'));
const js=('"use strict";(()=>{'+out.join('\n')+'})();').replace(/<\/script/gi,'<\\/script');
const html=fs.readFileSync(path.join(root,'src/index.html'),'utf8').replace('/*GAME*/',()=>js);
fs.writeFileSync(path.join(root,'game.html'),html);
console.log('game.html',(html.length/1e6).toFixed(2),'MB',ids.size,'modules');
