// JSON files as editors save them: Windows editors may put a byte order mark (BOM) in front. Reading ignores it; writing back keeps what the file had.
import { readFileSync } from 'node:fs';
export const BOM = '\uFEFF';
/** JSON.parse that does not stumble over a BOM. */
export const parseJson = (text) => JSON.parse(text.startsWith(BOM) ? text.slice(1) : text);
export const readJson = (file) => parseJson(readFileSync(file, 'utf8'));
/** New text for a file that had `old`: with the BOM again if it had one. */
export const sameBom = (old, text) => (old.startsWith(BOM) && !text.startsWith(BOM) ? BOM + text : text);
/** The span of one value inside JSON text, so an edit changes those characters and nothing else. */
export function span(text, path) {
  let i = 0; const ws = () => { while (/\s/.test(text[i])) i++; }, str = () => { const a = i++; while (text[i] !== '"') i += text[i] === '\\' ? 2 : 1; return JSON.parse(text.slice(a, ++i)); };
  const skip = () => { ws(); if (text[i] === '"') return str(); if (text[i] === '{' || text[i] === '[') { let d = 0; do { if (text[i] === '"') { str(); continue; } if ('{['.includes(text[i])) d++; if (']}'.includes(text[i])) d--; i++; } while (d); return; } while (i < text.length && !/[,\]}\s]/.test(text[i])) i++; };
  const find = (k) => { ws(); if (k === path.length) { const a = i; skip(); return { a, b: i }; } const open = i, obj = text[i] === '{'; if (!obj && text[i] !== '[') return null; i++; for (let n = 0, last = open + 1; ; n++) { ws(); if (text[i] === '}' || text[i] === ']') return obj ? { insert: last, empty: !n, key: path[k], rest: path.slice(k + 1) } : null; let key = n; if (obj) { key = str(); ws(); i++; } if (String(key) === String(path[k])) return find(k + 1); skip(); last = i; ws(); if (text[i] === ',') i++; } };
  return find(0); }
export const show = (v) => v && typeof v === 'object' && !Array.isArray(v) ? `{ ${Object.entries(v).map(([k, x]) => `"${k}": ${show(x)}`).join(', ')} }` : Array.isArray(v) ? `[${v.map(show).join(', ')}]` : typeof v === 'number' ? String(+v.toFixed(4)) : JSON.stringify(v);
export function patch(text, path, value) { const s = span(text, path); if (!s) throw Error(`no such place: ${path.join('.')}`); if (s.insert !== undefined) { if (s.rest.some((k) => typeof k === 'number')) throw Error(`no such place: ${path.join('.')}`); value = s.rest.reduceRight((v, k) => ({ [k]: v }), value); return `${text.slice(0, s.insert)}${s.empty ? '' : ','} "${s.key}": ${show(value)}${text.slice(s.insert)}`; } return text.slice(0, s.a) + show(value) + text.slice(s.b); }
