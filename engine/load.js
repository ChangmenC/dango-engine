// Node side: read a scene file with its models and logic, ready for createSim().
import { readFile } from 'node:fs/promises'; import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from './schema.js';
import { createSim } from './sim.js';
import { alone } from './net.js';
/** Node prints five lines about a missing "type": "module" for every logic.js. It says nothing about the game and costs an agent tokens. */
let hushed = false; const quiet = () => { if (hushed) return; hushed = true; const say = process.emitWarning; process.emitWarning = function (w, ...a) { if ((w?.code ?? a[0]?.code ?? a[1]) !== 'MODULE_TYPELESS_PACKAGE_JSON') return say.call(process, w, ...a); }; };

export class SceneError extends Error {}
export async function loadScene(file) {
  let text; try { text = await readFile(file, 'utf8'); } catch { throw new SceneError(`cannot read ${file}. A game starts as such a file, for example { "player": { "at": [0, 0, 0] }, "things": [{ "id": "ground", "box": [20, 1, 6], "at": [0, -0.5, 0], "skin": "grass" }, { "id": "end", "kind": "goal", "at": [8, 0, 0] }] }. The manual: dango start.`); }
  let raw; try { raw = JSON.parse(text); } catch (e) { throw new SceneError(`${file} is not valid JSON: ${e.message}`); }
  const { scene, errors } = normalize(raw);
  if (errors.length) throw new SceneError(errors.join('\n'));
  const dir = dirname(resolve(file)), files = {};
  for (const f of scene.files) try { files[f] = new Uint8Array(await readFile(resolve(dir, f))); } catch { throw new SceneError(`file not found: ${resolve(dir, f)}`); }
  if (scene.next && !existsSync(resolve(dir, scene.next))) throw new SceneError(`scene.next: file not found: ${resolve(dir, scene.next)}`);
  return { scene, files, dir };
}
export async function start(file) {
  const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
  const loaded = await loadScene(file);
  quiet();
  const logic = loaded.scene.logic ? await import(pathToFileURL(resolve(loaded.dir, loaded.scene.logic)).href) : null;
  if (logic && !['start', 'tick', 'before', 'hash', 'area'].some((k) => typeof logic[k] === 'function') && !logic.online) throw new SceneError(`${loaded.scene.logic}: nothing in it runs. Write \`export function tick(sim, input) { }\` (60 times a second) and/or \`export function start(sim) { }\`.`);
  if (logic) for (const [i, l] of readFileSync(resolve(loaded.dir, loaded.scene.logic), 'utf8').split('\n').entries()) if (/\b(Math\.random|Date\.now|new Date|performance\.now)\b/.test(l.replace(/\/\/.*$/, ''))) { console.error(`WARN ${loaded.scene.logic}:${i + 1} uses ${RegExp.$1}: no run could be repeated. Chance: sim.rnd(from, to), sim.pick(list); time: sim.state.frame / 60.`); break; }
  if (!logic && existsSync(resolve(loaded.dir, 'logic.js'))) console.error('WARN logic.js lies next to the scene but is not used: add "logic": "logic.js" to the scene.');
  try { return createSim(RAPIER, loaded.scene, loaded.files, logic, {}, loaded.scene.online ? alone(loaded.scene, logic) : null); } catch (e) { throw Object.assign(new SceneError(e.message), { stack: e.stack }); /* the line of logic.js is in there */ }
}
