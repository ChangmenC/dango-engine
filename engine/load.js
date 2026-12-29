// Node side: read a scene file with its models and logic, ready for createSim().
import { readFile } from 'node:fs/promises'; import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from './schema.js';
import { createSim } from './sim.js';
import { alone } from './net.js'; import { parseJson } from '../tools/json.js';
/** Node prints five lines about a missing "type": "module" for every logic.js. It says nothing about the game and costs an agent tokens. */
let hushed = false; const quiet = () => { if (hushed) return; hushed = true; const say = process.emitWarning; process.emitWarning = function (w, ...a) { if ((w?.code ?? a[0]?.code ?? a[1]) !== 'MODULE_TYPELESS_PACKAGE_JSON') return say.call(process, w, ...a); }; };

export class SceneError extends Error {}
/** A file of the game that does not parse: where and what, from node --check (an ES module's SyntaxError says neither), instead of "Unexpected token" alone. Other errors as they are. */
export async function syntax(e, file, name = file) { if (!(e instanceof SyntaxError)) return e; const { spawnSync } = await import('node:child_process'), { readFileSync } = await import('node:fs'), c = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: readFileSync(file, 'utf8'), encoding: 'utf8' }) /* as the module it is, from stdin: --check of a .js file alone does not read it as a module */, at = /:(\d+)\r?\n(.*)\r?\n/.exec(c.stderr ?? ''); return new SceneError(`${name}${at ? ` line ${at[1]}` : ''}: ${e.message}${at ? `\n  ${at[2].trim()}` : ''}`); }
export async function loadScene(file) {
  let text; try { text = await readFile(file, 'utf8'); } catch { throw new SceneError(`cannot read ${resolve(file)}. A game starts as such a file, for example { "player": { "at": [0, 0, 0] }, "things": [{ "id": "ground", "box": [20, 1, 6], "at": [0, -0.5, 0], "skin": "grass" }, { "id": "end", "kind": "goal", "at": [8, 0, 0] }] }. The manual: dango start.`); }
  let raw; try { raw = parseJson(text); } catch (e) { throw new SceneError(`${file} is not valid JSON: ${e.message}`); }
  const { scene, errors } = normalize(raw);
  if (errors.length) throw new SceneError(errors.join('\n'));
  const dir = dirname(resolve(file)), files = {};
  for (const f of scene.files) try { files[f] = new Uint8Array(await readFile(resolve(dir, f))); } catch { throw new SceneError(`file not found: ${resolve(dir, f)}`); }
  for (const k of ['next', 'logic', 'view']) if (scene[k] && !existsSync(resolve(dir, scene[k]))) throw new SceneError(`scene.${k}: file not found: ${resolve(dir, scene[k])}${k === 'next' ? '' : `. Write it, or take "${k}" out of ${file.replace(/^.*[\\/]/, '')}.`}`);
  return { scene, files, dir };
}
/** The scene as data only: no file of the game runs (check --data). */
export async function startData(file) { const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn; const loaded = await loadScene(file); return createSim(RAPIER, loaded.scene, loaded.files, null, {}, loaded.scene.online ? alone(loaded.scene, null) : null); }
export async function start(file) {
  const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
  const loaded = await loadScene(file);
  quiet();
  if (loaded.scene.logic) { const { lostImports } = await import('../tools/pack.js'), lost = lostImports(dirname(dirname(fileURLToPath(import.meta.url))), resolve(loaded.dir, loaded.scene.logic), false); if (lost.length) throw new SceneError(lost.join('\n')); } /* a missing file the rules import, named as check and pack name it, not as Node does */
  const logic = loaded.scene.logic ? await import(pathToFileURL(resolve(loaded.dir, loaded.scene.logic)).href).catch(async (e) => { throw await syntax(e, resolve(loaded.dir, loaded.scene.logic), loaded.scene.logic); }) : null;
  if (logic && !['start', 'tick', 'before', 'hash', 'area'].some((k) => typeof logic[k] === 'function') && !logic.online) throw new SceneError(`${loaded.scene.logic}: nothing in it runs. Write \`export function tick(sim, input) { }\` (60 times a second) and/or \`export function start(sim) { }\`.`);
  if (logic) for (const [i, l] of readFileSync(resolve(loaded.dir, loaded.scene.logic), 'utf8').split('\n').entries()) if (/\b(Math\.random|Date\.now|new Date|performance\.now)\b/.test(l.replace(/\/\/.*$/, ''))) { console.error(`WARN ${loaded.scene.logic}:${i + 1} uses ${RegExp.$1}: no run could be repeated. Chance: sim.rnd(from, to), sim.pick(list); time: sim.state.frame / 60.`); break; }
  if (!logic && existsSync(resolve(loaded.dir, 'logic.js'))) console.error('WARN logic.js lies next to the scene but is not used: add "logic": "logic.js" to the scene.');
  try { return createSim(RAPIER, loaded.scene, loaded.files, logic, {}, loaded.scene.online ? alone(loaded.scene, logic) : null); } catch (e) { throw Object.assign(new SceneError(e.message), { stack: e.stack }); /* the line of logic.js is in there */ }
}
