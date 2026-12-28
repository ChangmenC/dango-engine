// Written down once, checked after every change: "name: steps => what has to be true". One line per test, only failures are reported.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
const flat = (v) => (typeof v === 'number' ? String(+v.toFixed(2)) : Array.isArray(v) ? `[${v.map(flat).join(', ')}]` : JSON.stringify(v) ?? 'undefined');

/** What an expectation may use. */
export function facts(sim) {
  const s = sim.state, [x, y, z] = sim.player.feet, v = sim.player.velocity, place = (p) => (Array.isArray(p) ? p : p === 'player' ? sim.player.feet : sim.position(p));
  return { sim, state: s, vars: s.vars, won: s.status === 'won', lost: s.status === 'lost', coins: s.coins, deaths: s.deaths, frame: s.frame, hud: s.hud, x, y, z, speed: Math.hypot(v[0], v[2]), grounded: sim.player.grounded,
    /** How often something happened: count('coin'), count('arrived', 'guard'). */ count: (type, id) => sim.events.filter((e) => e.type === type && (id === undefined || e.id === id)).length,
    gone: (id) => !sim.things.get(id)?.alive, at: (id) => sim.position(id), dist: (a, b = 'player') => { const p = place(a), q = place(b); return p && q ? Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) : Infinity; } };
}
export function holds(sim, expr) {
  const f = facts(sim); let fn; try { fn = new Function(...Object.keys(f), `return (${expr});`); } catch (e) { throw new Error(`"${expr}": ${e.message}. Write JavaScript with: ${Object.keys(f).join(', ')}.`); }
  try { return fn(...Object.values(f)); } catch (e) { throw new Error(`"${expr}": ${e.message}. Known: ${Object.keys(f).join(', ')}.`); }
}
/** The values behind an expectation, to see at once why it does not hold. */
export function seen(sim, expr) {
  const f = facts(sim), text = expr.replace(/'[^']*'|"[^"]*"/g, (s) => s.replace(/[\w.]/g, (c) => c)), parts = new Set([...text.matchAll(/\b(?:count|dist|gone|at)\([^()]*\)|\b(?:vars|state)(?:\.\w+)+|\b[a-z]+\b(?!\s*[(.'"])/g)].map((m) => m[0]).filter((p) => /[(.]/.test(p) || (p in f && typeof f[p] !== 'object' && typeof f[p] !== 'function')));
  const lost = [...expr.matchAll(/\b(?:dist|at|gone)\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((id) => id !== 'player' && !sim.things.has(id)); return [...parts].map((p) => { try { return `${p} = ${flat(new Function(...Object.keys(f), `return (${p});`)(...Object.values(f)))}`; } catch { return `${p} ?`; } }).join(', ') + (lost.length ? `; there is no thing called ${lost.map((l) => `"${l}"`).join(', ')} now` : '');
}
export const testFile = (scene) => scene.replace(/\.json$/i, '') + '.test.txt';
export function readTests(text) {
  return text.split(/\r?\n/).map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && !l.startsWith('#')).map(([l, n]) => { const m = /^([^:=]+):\s*(.*)$/.exec(l); if (!m || !m[2].includes('=>')) throw new Error(`test line ${n}: write "name: steps => what has to be true", e.g. "bridge: right 120; right+jump 20 => x > 8 && deaths == 0".`);
    return { name: m[1].trim(), parts: m[2].split('|').map((p) => { const [steps, ...rest] = p.split('=>'); return { steps: steps.trim(), expect: rest.join('=>').trim() }; }), line: l }; });
}
/** drive(sim, steps) -> { sim } plays them. Returns the lines to print and whether all is well. */
export async function runTests(first, tests, drive) {
  const out = [], t0 = performance.now(); let good = 0;
  for (const t of tests) {
    let sim = first.again(), bad = null; try { for (const p of t.parts) { const r = await drive(sim, p.steps || 'wait 1'); sim = r.sim; if (r.never) { bad = `never came true: ${r.never} (${seen(sim, r.never)})`; break; } if (p.expect && !holds(sim, p.expect)) { bad = `${p.expect}  but ${seen(sim, p.expect)}`; break; } } } catch (e) { bad = e.message; }
    if (!bad) { good++; continue; } const last = sim.events.slice(-3).map((e) => `${e.frame} ${e.type}${e.id ? ` ${e.id}` : ''}`).join('; '); out.push(`FAIL ${t.name}: ${bad}\n     frame ${sim.state.frame}, ${sim.state.status}, feet ${flat(sim.player.feet)}${sim.state.panel ? `, waiting for an answer ("choose 1"): ${sim.state.panel.title ?? sim.state.panel.text[0]}` : ''}${last ? `, last: ${last}` : ''}`); if (sim !== first) sim.world.free();
  }
  out.push(`${good} of ${tests.length} ok (${((performance.now() - t0) / 1000).toFixed(1)} s)`); return { text: out.join('\n'), ok: good === tests.length };
}
export const keep = (file, line) => writeFileSync(file, (existsSync(file) ? readFileSync(file, 'utf8').replace(/\s*$/, '\n') : '# name: steps => what has to be true | more steps => ...   Run: dango test <scene>\n') + line + '\n');
