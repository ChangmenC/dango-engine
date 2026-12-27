// Node side: read a scene file with its models and logic, ready for createSim().
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import RAPIER from '@dimforge/rapier3d-deterministic-compat';
import { normalize } from './schema.js';
import { createSim } from './sim.js';

export class SceneError extends Error {}
export async function loadScene(file) {
  let text; try { text = await readFile(file, 'utf8'); } catch { throw new SceneError(`cannot read ${file}`); }
  let raw; try { raw = JSON.parse(text); } catch (e) { throw new SceneError(`${file} is not valid JSON: ${e.message}`); }
  const { scene, errors } = normalize(raw);
  if (errors.length) throw new SceneError(errors.join('\n'));
  const dir = dirname(resolve(file)), files = {};
  for (const m of scene.models) try { files[m.file] = new Uint8Array(await readFile(resolve(dir, m.file))); } catch { throw new SceneError(`model "${m.id}": file not found: ${resolve(dir, m.file)}`); }
  return { scene, files, dir };
}
export async function start(file) {
  const warn = console.warn; console.warn = () => {}; await RAPIER.init(); console.warn = warn;
  const loaded = await loadScene(file);
  const logic = loaded.scene.logic ? await import(pathToFileURL(resolve(loaded.dir, loaded.scene.logic)).href) : null;
  try { return createSim(RAPIER, loaded.scene, loaded.files, logic); } catch (e) { throw new SceneError(e.message); }
}
