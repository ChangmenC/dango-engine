// dango perf scene.json --why: switches the features of a scene off one at a time and measures what each really costs.
/** The switches this scene uses: [name, the scene without it, what to do if it is too slow]. */
export function switches(raw, scene) {
  const out = [], cut = (name, tip, change) => { const c = structuredClone(raw); change(c); out.push([name, c, tip]); }, look = (k, v) => (c) => { c.look = { ...(typeof c.look === 'string' ? { [c.look]: true } : c.look), [k]: v }; };
  for (const [k, v] of Object.entries(scene.weather)) if (v > 0 && k !== 'wind') cut(`weather ${k}`, k === 'wet' ? 'wet ground mirrors the scene: a smaller ground box, or "wet": 0' : `a smaller amount, e.g. ${+(v / 2).toFixed(2)}`, (c) => { c.weather = { ...scene.weather, [k]: 0 }; });
  if (scene.style) cut(`style ${scene.style}`, 'another style, or none', (c) => { delete c.style; });
  if (scene.backdrop !== 'none') cut(`backdrop ${scene.backdrop}`, '"backdrop": "none" when it is never in view', (c) => { c.backdrop = 'none'; });
  if (scene.look.ao) cut('look.ao (soft contact shadows)', '"look": {"ao": false}', look('ao', false)); if (scene.look.bloom) cut('look.bloom (glow)', '"look": {"bloom": 0}', look('bloom', 0));
  for (const [k, tip] of [['gi', 'a smaller value does not help; bake the light with Blender instead: dango bake'], ['reflect', 'look.mirror gives reflections for nothing'], ['rays', '0 where the sun is never in view'], ['blur', '0, or only for pictures'], ['motion', '0'], ['flare', '0'], ['fringe', '0'], ['grain', '0']]) if (scene.look[k]) cut(`look.${k}`, tip, look(k, 0));
  const kinds = new Map(); for (const t of raw.things ?? []) if (['light', 'neon', 'effect', 'decor'].includes(t.kind)) { const k = t.kind === 'effect' ? `effect ${t.type ?? t.effect ?? t.model ?? ''}`.trim() : t.kind; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
  for (const [k, n] of kinds) cut(`${k} x${n}`, k === 'decor' ? 'fewer, or only near the player' : 'fewer of them, or smaller', (c) => { c.things = c.things.filter((t) => (t.kind === 'effect' ? `effect ${t.type ?? t.effect ?? t.model ?? ''}`.trim() : t.kind) !== k); });
  return out;
}
/** measure(scene) -> { total, cpu, calls, triangles }, total being the time that the quickest third of the frames stays under: other programs only ever make a frame slower. The full scene is measured before, between and after, so other programs using the GPU show up as noise. */
export async function why(raw, scene, measure) {
  const list = switches(raw, scene), base = [], cost = [], failed = [], said = (r) => String(r.error).split('\n').find((l) => l.trim())?.trim().slice(0, 160); const whole = async () => { let r = await measure(raw); if (r.error) r = await measure(raw); if (r.error) throw new Error(`the scene itself does not run cleanly: ${said(r)}`); return r; }; await measure(raw); base.push(await whole()); // the first one only wakes the GPU
  for (const [i, [name, without, tip]] of list.entries()) { const r = await measure(without); r.error ? failed.push(`${name} (${said(r)})`) : cost.push([name, r, tip, base.length]); if (i % 3 === 2 || i === list.length - 1) base.push(await whole()); }
  // Each switch is compared with the full scene measured just before and just after it, so a slow drift cancels out.
  const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1], full = mid(base.map((b) => b.total)), noise = Math.max(0.1, mid(base.slice(1).map((b, i) => Math.abs(b.total - base[i].total))));
  const rows = cost.map(([n, r, tip, k]) => ({ name: n, ms: (base[k - 1].total + base[k].total) / 2 - r.total, calls: base[0].calls - r.calls, tip })).sort((a, b) => b.ms - a.ms);
  return { full, noise, calls: base[0].calls, triangles: base[0].triangles, rows, failed };
}
export const report = (r) => [`${r.full.toFixed(2)} ms per frame at 1280x720 (60 fps allows 16.7), ${r.calls} draw calls, ${r.triangles} triangles; noise +-${r.noise.toFixed(2)} ms`, 'cost of each switch, measured by turning it off:', ...r.rows.map((x) => (x.ms > r.noise ? `${x.ms.toFixed(2).padStart(6)} ms  ${x.name}${x.calls > 0 ? `, ${x.calls} draws` : ''}  -> ${x.tip}` : null)).filter(Boolean), ...(r.rows.some((x) => x.ms <= r.noise) ? [`too small to measure: ${r.rows.filter((x) => x.ms <= r.noise).map((x) => x.name).join(', ')}`] : []), ...(r.failed?.length ? [`does not run without: ${r.failed.join('; ')}`] : [])].join('\n');
