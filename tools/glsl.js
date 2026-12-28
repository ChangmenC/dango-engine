// Old shader code (GLSL, ShaderToy) -> TSL, the way the new renderer of Three.js writes shaders. Three.js does the translation; this makes the result ready to import. dango glsl fx.frag fx.js
import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
/** Names that everybody uses for the same thing -> what the engine has for it. */
const KNOWN = { vUv: 'uv()', vuv: 'uv()', v_uv: 'uv()', vNormal: 'normalView', vViewPosition: 'positionViewDirection', vPosition: 'positionLocal', vWorldPosition: 'positionWorld', vWorldNormal: 'normalWorld' };
const CLOCK = /^(u_?)?(time|itime|elapsed)$/i, SIZE = /^(u_?)?(resolution|screen_?size)$/i;

export async function translate(code, three) {
  if (/gl_Position/.test(code)) throw new Error('this is a vertex shader. Put only the movement of the points into material.positionNode (positionLocal.add(...)); the camera is applied by itself. Translate the fragment shader with this command.');
  if (/^\s*#include\s*<|onBeforeCompile/m.test(code)) throw new Error('it uses #include <...> pieces of the old renderer, which do not exist here. Set the nodes of a MeshStandardNodeMaterial instead (colorNode, normalNode, roughnessNode...): dango three.');
  const at = (f) => import(pathToFileURL(join(three, 'examples/jsm/transpiler', f)).href), toy = /void\s+mainImage\s*\(/.test(code), [{ default: T }, { default: D }, { default: E }] = await Promise.all([at('Transpiler.js'), at(toy ? 'ShaderToyDecoder.js' : 'GLSLDecoder.js'), at('TSLEncoder.js')]);
  const src = code.replace(/^\s*(precision\s+\w+\s+\w+\s*;|#version.*|#extension.*|#ifdef GL_ES|out\s+vec4\s+\w+\s*;)/gm, ''), out = /^\s*out\s+vec4\s+(\w+)\s*;/m.exec(code)?.[1]; let js;
  try { js = new T(new D(), new E()).parse(src); } catch (e) { throw new Error(`the translation by Three.js failed: ${e.message}. Usual causes: #define with arguments, structs, arrays of arrays. Write these out by hand first.`); }
  const need = new Set(), notes = [], set = [];
  js = js.replace(/^const (\w+) = varying\(.*?\);$/gm, (all, n) => { if (!KNOWN[n]) { notes.push(`${n}: was handed over by the vertex shader; put the right node here`); return `${all} // TODO`; } need.add(KNOWN[n].replace('()', '')); return `const ${n} = ${KNOWN[n]};`; })
    .replace(/^const (\w+) = uniform\(\s*'(\w+)'\s*\);$/gm, (all, n, type) => { if (CLOCK.test(n)) { need.add('time'); return n === 'time' ? '' : `const ${n} = time;`; } if (SIZE.test(n)) { need.add('screenSize'); return `const ${n} = ${type === 'vec3' ? 'vec3( screenSize, 1 )' : 'screenSize'};`; } set.push(`${n}.value`); return `export ${all}`; })
    .replace(/^const (\w+) = texture\(\s*\/\*.*?\*\/\s*\);$/gm, (all, n) => { set.push(`${n}.value = a THREE.Texture`); need.add('texture'); return `export const ${n} = texture( new Texture() );`; });
  // What is changed later has to be a variable; the translation forgets it when the change happens inside a loop or an if.
  js = js.replace(/^(\t+)const (\w+) = (.+);$/gm, (all, tab, n, v) => (new RegExp(`\\b${n}(\\.\\w+)?\\.(add|sub|mul|div|mod)?[aA]ssign\\(`).test(js) && !/\.toVar\(\)$|^property\(/.test(v) ? `${tab}const ${n} = ${/^-?[\d.]+$/.test(v) ? (need.add('float'), `float( ${v} )`) : v}.toVar();` : all));
  if (toy) js = js.replace(/export const mainImage/, 'const mainImage') + '\nexport const result = mainImage();\n';
  else { const name = out ?? 'gl_FragColor'; js = js.replace(/export const main = ([\s\S]*?)\n\}, \{ return: 'void' \} \);/, (all, body) => { need.add('property'); return `const main = ${body.replace(/Fn\( \(\) => \{\n/, `Fn( () => {\n\n\tconst ${name} = property( 'vec4' );`)}\n\treturn ${name};\n\n} );`; }) + '\nexport const result = main();\n'; if (!/const result/.test(js) || js.includes("return: 'void' } );\n\nexport const result")) throw new Error('no main() found.'); }
  js = js.replace(/import \{ (.*?) \} from 'three\/tsl';/, (all, l) => `import { ${[...new Set([...l.split(', '), ...need])].join(', ')} } from 'three/tsl';${js.includes('new Texture()') ? "\nimport { Texture } from 'three/webgpu';" : ''}`).replace(/^\/\/ Three\.js Transpiler.*\n/, '');
  const head = ['// Translated from GLSL by dango glsl. Colour of a material: material.colorNode = result; of the whole picture: post(() => result).', ...(set.length ? [`// Set from outside: ${set.join(', ')}`] : []), ...notes.map((n) => `// TODO ${n}`)];
  return { js: `${head.join('\n')}\n${js.trimStart()}`, notes, set };
}
