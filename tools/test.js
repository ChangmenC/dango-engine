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
/** The names an expectation looks at: x, coins, count('coin'), vars.hits... */
const used = (f, expr) => { const text = expr.replace(/'[^']*'|"[^"]*"/g, (s) => s.replace(/[\w.]/g, (c) => c)); return new Set([...text.matchAll(/\b(?:count|dist|gone|at)\([^()]*\)|\b(?:vars|state)(?:\.\w+)+|\b[a-z]+\b(?!\s*[(.'"])/g)].map((m) => m[0]).filter((p) => /[(.]/.test(p) || (p in f && typeof f[p] !== 'object' && typeof f[p] !== 'function'))); };
const value = (f, p) => new Function(...Object.keys(f), `return (${p});`)(...Object.values(f));
/** The values behind an expectation, to see at once why it does not hold. */
export function seen(sim, expr) {
  const f = facts(sim), lost = [...expr.matchAll(/\b(?:dist|at|gone)\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]).filter((id) => id !== 'player' && !sim.things.has(id)); return [...used(f, expr)].map((p) => { try { return `${p} = ${flat(value(f, p))}`; } catch { return `${p} ?`; } }).join(', ') + (lost.length ? `; there is no thing called ${lost.map((l) => `"${l}"`).join(', ')} now` : '');
}
/** The same as an object, for --json: { x: -2.99, coins: 1 }. */
export function actual(sim, expr) { const f = facts(sim), round = (v) => (typeof v === 'number' ? +v.toFixed(3) : Array.isArray(v) ? v.map(round) : v ?? null); return Object.fromEntries([...used(f, expr)].map((p) => { try { return [p, round(value(f, p))]; } catch { return [p, null]; } })); }

/** "a | b" -> ['a', 'b']: one | parts the steps; || (JavaScript's or), and | inside quotes or brackets, stay. */
export function parts(text) { const out = []; let cur = '', q = '', d = 0; for (let i = 0; i < text.length; i++) { const c = text[i]; if (q) { if (c === '\\') { cur += c + (text[++i] ?? ''); continue; } if (c === q) q = ''; } else if (c === '"' || c === "'" || c === '`') q = c; else if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d = Math.max(0, d - 1); else if (c === '|' && !d) { if (text[i + 1] === '|') { cur += '||'; i++; continue; } out.push(cur); cur = ''; continue; } cur += c; } out.push(cur); return out; }
/** The coins still out when a test fails short of them: which ones, and where. */
const left = (sim) => (sim.state.totalCoins && (sim.state.got ?? sim.state.coins) < sim.state.totalCoins ? [...sim.things.values()].filter((t) => t.kind === 'coin' && t.alive && !t.spawned) /* the coins of the level, not a bonus */.map((t) => { const at = sim.position(t.id).map((v) => +v.toFixed(2)), P = sim.scene.player, under = sim.ray([at[0], at[1] - 0.5, at[2]], [0, -1, 0], 60), floor = under ? at[1] - 0.5 - under.distance : null, top = floor === null ? null : floor + P.jump * P.jump / (2 * Math.abs(sim.scene.gravity)) + P.height + 0.3; return { id: t.id, at, ...(top !== null && at[1] > top ? { outOfReach: `the floor under it is at y ${+floor.toFixed(2)}, a jump reaches about y ${+top.toFixed(2)}` } : {}) }; }) : []), out_ = (sim) => { const l = left(sim); return l.length ? `\n     coins ${sim.state.coins}/${sim.state.totalCoins}, not taken: ${l.slice(0, 5).map((c) => `${c.id} at [${c.at.join(', ')}]${c.outOfReach ? ` (out of reach: ${c.outOfReach})` : ''}`).join(', ')}${l.length > 5 ? ` and ${l.length - 5} more` : ''}` : ''; };
export const testFile = (scene) => scene.replace(/\.json$/i, '') + '.test.txt';
export function readTests(text) {
  const wrong = [], out = text.split(/\r?\n/).map((l, i) => [l.trim(), i + 1]).filter(([l]) => l && !l.startsWith('#')).map(([l, n]) => { try { return one(l, n); } catch (e) { wrong.push(e.message); return null; } }); if (wrong.length) throw new Error(wrong.join('\n')); return out; /* every line that is written wrong, at once */
}
function one(l, n) {
  { const m = /^([^:=]+):\s*(.*)$/.exec(l); if (!m || !m[2].includes('=>')) throw new Error(`test line ${n}: write "name: steps => what has to be true", e.g. "bridge: right 120; right+jump 20 => x > 8 && deaths == 0".`);
    return { name: m[1].trim(), parts: parts(m[2]).map((p) => { const [steps, ...rest] = p.split('=>'); if (rest.length && !rest.join('=>').trim()) throw new Error(`test line ${n}: nothing after "=>" in "${p.trim()}"; write what has to be true, e.g. "x > 8 && deaths == 0", or leave the => out.`); return { steps: steps.trim(), expect: rest.join('=>').trim() }; }), line: l }; }
}
/** drive(sim, steps) -> { sim } plays them. Returns the lines to print and whether all is well. */
export async function runTests(first, tests, drive) {
  const out = [], results = [], t0 = performance.now(); let good = 0;
  for (const t of tests) {
    let sim = first.again({ save: {} }), bad = null, why = null; /* each test from a fresh save; within it a restart keeps it */ try { for (const p of t.parts) { const r = await drive(sim, p.steps || 'wait 1'); sim = r.sim; if (r.never) { bad = `never came true: ${r.never} (${seen(sim, r.never)})`; why = { code: 'UNTIL_NOT_MET', expected: r.never, actual: actual(sim, r.never) }; break; } if (p.expect && !holds(sim, p.expect)) { bad = `${p.expect}  but ${seen(sim, p.expect)}`; why = { code: 'EXPECTED', expected: p.expect, actual: actual(sim, p.expect) }; break; } } } catch (e) { if (e?.sim) sim = e.sim; /* after a restart the game is another one */ bad = e.message; why = { code: 'ERROR', message: e.message }; }
    results.push({ name: t.name, ok: !bad, ...(bad ? { ...why, frame: sim.state.frame, status: sim.state.status, feet: sim.player.feet.map((v) => +v.toFixed(2)), ...(left(sim).length ? { notTaken: left(sim) } : {}) } : {}) });
    try { if (!bad) { good++; continue; } const last = sim.events.slice(-3).map((e) => `${e.frame} ${e.type}${e.id ? ` ${e.id}` : ''}`).join('; '); out.push(`FAIL ${t.name}: ${bad}\n     frame ${sim.state.frame}, ${sim.state.status}, feet ${flat(sim.player.feet)}${sim.state.panel ? `, waiting for an answer ("choose 1"): ${sim.state.panel.title ?? sim.state.panel.text[0]}` : ''}${last ? `, last: ${last}` : ''}${out_(sim)}`);
    } finally { if (sim !== first) sim.world.free(); }
  }
  out.push(`${good} of ${tests.length} ok (${((performance.now() - t0) / 1000).toFixed(1)} s)`); return { text: out.join('\n'), ok: good === tests.length, results };
}
export const keep = (file, line) => writeFileSync(file, (existsSync(file) ? readFileSync(file, 'utf8').replace(/\s*$/, '\n') : '# name: steps => what has to be true | more steps => ...   Run: dango test <scene>\n') + line + '\n');
