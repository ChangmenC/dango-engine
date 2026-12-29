// dango patch: one value of a scene.json changed in place, found by the id of a thing and a field. The rest of the file stays as it was written; an old value that is not there any more, or a scene that would not be right, changes nothing.
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'; import { basename, dirname, join } from 'node:path';
import { normalize } from '../engine/schema.js'; import { parseJson, patch as put } from './json.js';
const value = (t) => { try { return JSON.parse(t); } catch { return t; } }, same = (a, b) => JSON.stringify(a) === JSON.stringify(b), show = (v) => (v === undefined ? 'nothing' : JSON.stringify(v));
/** "crate.at.1" -> ['things', 3, 'at', 1]; "player.speed" -> ['player', 'speed']. */
export function where(raw, address) {
  const parts = String(address).split('.'), num = (k) => (/^\d+$/.test(k) ? +k : k), things = Array.isArray(raw.things) ? raw.things : [], models = Array.isArray(raw.models) ? raw.models : [];
  /* the longest id that is there, of a thing or of a model: ids may have dots (pillar.1), and a thing post must not hide a model post.1 */ const longest = (list) => { for (let n = parts.length; n >= 1; n--) { const at = list.findIndex((x) => x?.id === parts.slice(0, n).join('.')); if (at >= 0) return [n, at]; } return [0, -1]; }, [kt] = longest(things), [km, mi] = longest(models);
  if (km > kt) return ['models', mi, ...parts.slice(km).map(num)]; const k = kt || 1;
  const head = parts.slice(0, k).join('.'), rest = parts.slice(k), i = things.findIndex((t) => t?.id === head);
  const made = i >= 0 && things[i].repeat && /^\d+$/.test(rest[0] ?? '') ? things[i] : null; if (made) throw new Error(`"${head}.${rest[0]}" is made by "repeat" of "${made.id}": change ${made.id} (all copies), or give that one its own thing`);
  if (i >= 0) return ['things', i, ...rest.map(num)];
  if (Object.hasOwn(raw, head) || ['player', 'camera', 'look', 'weather', 'online'].includes(head)) return [head, ...rest.map(num)];
  const near = [...things, ...models].map((t) => t?.id).filter(Boolean).filter((id) => id.toLowerCase().startsWith(head.slice(0, 2).toLowerCase())).slice(0, 6); throw new Error(`no thing called "${head}" and no field "${head}" of the scene${near.length ? `; things: ${near.join(', ')}` : ''}`);
}
const at = (o, path) => path.reduce((v, k) => (v == null ? undefined : v[k]), o), lines = (s) => s.split('\n'), store = (file) => join(dirname(file), '.dango', 'patches', `${basename(file).replace(/\.json$/i, '')}.json`);
/** Written beside it, then swapped in: a file is either as it was or as it should be, never half written. */
const swap = (f, text) => { const t = join(dirname(f), `.${basename(f)}.${process.pid}.tmp`); try { writeFileSync(t, text); renameSync(t, f); } catch (e) { try { unlinkSync(t); } catch {} throw e; } };
/** The undo record of a scene, or a mistake that says nothing was done. */
const records = (s, nothing) => { if (!existsSync(s)) return []; let l; try { l = parseJson(readFileSync(s, 'utf8')); } catch (e) { throw new Error(`the undo record ${s} is not valid JSON (${String(e.message).split('\n')[0]}): ${nothing}. Repair it, or move it away (what it holds can then not be taken back)`); } if (!Array.isArray(l) || l.some((x) => typeof x?.before !== 'string' || typeof x?.after !== 'string')) throw new Error(`${s} is not an undo record of dango patch: ${nothing}. Repair it or move it away`); return l; };
/** { text } of what would change or changed. o: { was (JSON text of the old value), dry } */
export function patchScene(file, address, valueText, o = {}) {
  const text = readFileSync(file, 'utf8'), raw = parseJson(text), path = where(raw, address), old = at(raw, path), now = value(valueText);
  if (o.was !== undefined && !same(old, value(o.was))) throw new Error(`${address} is ${show(old)} now, not ${o.was}: nothing was changed (someone else changed it, or it was looked up from another file)`);
  if (same(old, now)) return { text: `${address} is ${show(old)} already: nothing to change`, fields: { address, before: old, after: now, written: false } };
  const next = put(text, path, now), { errors } = normalize(parseJson(next)); if (errors.length) throw new Error(`with ${address} = ${show(now)} the scene would not be right, so nothing was changed:\n${errors.slice(0, 4).join('\n')}`);
  const a = lines(text), b = lines(next); let k = 0; while (k < a.length && a[k] === b[k]) k++; let e = 0; while (e < a.length - k && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
  const diff = [...a.slice(k, a.length - e).map((l, n) => `- ${k + 1 + n}: ${l.trim().slice(0, 160)}`), ...b.slice(k, b.length - e).map((l, n) => `+ ${k + 1 + n}: ${l.trim().slice(0, 160)}`)].join('\n'), say = `${basename(file)}:${k + 1}  ${address}: ${show(old)} -> ${show(now)}`;
  const fields = { address, line: k + 1, before: old ?? null, after: now, diff: diff.split('\n') };
  if (o.dry) return { text: `${say}   (not written: --dry)\n${diff}`, fields: { ...fields, written: false } };
  // the undo record first (a change that cannot be taken back is not made), then the scene; when the scene cannot be written the record goes back to what it was
  const s = store(file), list = records(s, 'nothing was changed'), was = existsSync(s) ? readFileSync(s, 'utf8') : null; list.push({ address, before: text, after: next });
  try { mkdirSync(dirname(s), { recursive: true }); swap(s, JSON.stringify(list.slice(-20))); } catch (e) { throw new Error(`the undo record ${s} could not be written (${e.code ?? e.message}): nothing was changed`); }
  try { if (readFileSync(file, 'utf8') !== text) throw Object.assign(new Error('changed meanwhile'), { code: 'CHANGED MEANWHILE' }); swap(file, next); } catch (e) { try { if (was === null) unlinkSync(s); else swap(s, was); } catch {} throw new Error(`${file} could not be written (${e.code ?? e.message}): it is as it was, and so is the undo record`); }
  return { text: `${say}\n${diff}\n(undo: dango patch ${basename(file)} --undo; the old text is kept in .dango/patches)`, fields: { ...fields, written: true, undo: `dango patch ${basename(file)} --undo` } };
}
/** The last patch taken back, if the file is still as that patch left it. */
export function undoPatch(file) {
  const s = store(file), list = records(s, 'nothing was taken back'), last = list.at(-1); if (!last) throw new Error(`no patch of ${basename(file)} to take back`);
  if (readFileSync(file, 'utf8') !== last.after) throw new Error(`${basename(file)} was changed after the patch of ${last.address}: nothing was taken back, so that change stays. Patch the value again instead.`);
  // the scene first, then the record; when the record cannot be written the scene goes back to the patched text, so that the two stay in step
  try { swap(file, last.before); } catch (e) { throw new Error(`${file} could not be written (${e.code ?? e.message}): nothing was taken back`); }
  list.pop(); try { swap(s, JSON.stringify(list)); } catch (e) { try { swap(file, last.after); } catch {} throw new Error(`the undo record ${s} could not be written (${e.code ?? e.message}): nothing was taken back, ${basename(file)} is as it was`); } return { text: `${basename(file)}: the patch of ${last.address} is taken back${list.length ? ` (${list.length} more can be)` : ''}`, fields: { undone: last.address, left: list.length } };
}
