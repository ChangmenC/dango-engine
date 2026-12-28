// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// WebGPU builds shaders one after another when they are first drawn: about two thirds of the loading time. Here the first frame is only a rehearsal:
// it notes which pipelines are needed, then all of them are built at the same time on all processor cores. Knows nothing about Three.js.
export async function rehearse(backend, draw) {
  const { device } = backend, D = window.GPUDevice?.prototype; if (!device || !D) return linked(backend, draw);
  const Pass = GPURenderPassEncoder.prototype, Bundle = GPURenderBundleEncoder.prototype, Enc = GPUCommandEncoder.prototype, Q = GPUQueue.prototype, jobs = [], dry = new WeakSet(), owner = new WeakMap(), kept = [];
  const patch = (P, k, make) => { const own = P[k]; P[k] = make(own); kept.push(() => { P[k] = own; }); };
  // A stand-in takes the place of each pipeline until the real one is ready. This one patch stays, because Three.js keeps the stand-ins.
  if (!Pass.dango) { Pass.dango = true; for (const P of [Pass, Bundle]) { const own = P.setPipeline; P.setPipeline = function (p) { if (p.standIn) { if (!p.real) { this.dry?.(); return; } p = p.real; } return own.call(this, p); }; } }
  patch(D, 'createRenderPipeline', (own) => function (d) { if (this !== device || d.layout === 'auto') return own.call(this, d); /* 'auto' ones are asked for their layout at once */ const s = { standIn: true, real: null, label: d.label }; jobs.push(device.createRenderPipelineAsync(d).then((p) => { s.real = p; })); return s; });
  patch(Enc, 'beginRenderPass', (own) => function (d) { const p = own.call(this, d); p.dry = () => dry.add(this); return p; });
  patch(Enc, 'finish', (own) => function (d) { if (dry.has(this)) { const b = {}; owner.set(b, true); return b; } return own.call(this, d); });
  patch(Q, 'submit', (own) => function (l) { const real = [...l].filter((b) => !owner.has(b)); return real.length ? own.call(this, real) : undefined; });
  try { draw(); } finally { for (const undo of kept.reverse()) undo(); }
  await Promise.all(jobs); return jobs.length;
}
/** The same without WebGPU: every program is handed to the driver at once and only then waited for. One after another a street took minutes. */
async function linked(backend, draw) {
  const own = backend.createRenderPipeline, jobs = []; backend.createRenderPipeline = function (r) { return own.call(this, r, jobs); }; try { draw(); } finally { backend.createRenderPipeline = own; } await Promise.all(jobs); return jobs.length;
}
/**
 * While playing: what is drawn for the first time gets its pipelines built in the background and appears when they are ready, a few frames late, instead of stopping the
 * game for them (50 to 400 ms). What was already to be seen is never left out: if its material changes, the picture waits. `userData.now`: this one replaces another, wait too.
 */
export function patient(renderer, on) {
  const { backend } = renderer, build = backend.createRenderPipeline, seen = new WeakMap();
  backend.createRenderPipeline = function (r, promises) {
    const { object: o, context } = r; let known = seen.get(o); if (!known) seen.set(o, known = new Set()); const fresh = !known.has(context.id) && o.isMesh && !o.isQuadMesh && !o.userData.now && r.scene?.isScene; known.add(context.id);
    return build.call(this, r, promises ?? (on() && fresh ? [] : null));
  };
}

/** Three.js throws a shader away with the last thing that used it, so whatever was drawn once for practice would be built again when it is really needed. Keep them. */
export function hoard(renderer) {
  const { _nodes: n, _pipelines: p } = renderer, all = [...(n?.nodeBuilderCache?.values() ?? []), ...(p?.caches?.values() ?? []), ...Object.values(p?.programs ?? {}).flatMap((m) => [...m.values()])]; for (const x of all) if (x.usedTimes < 1e6) x.usedTimes += 1e6;
}

const FIELDS = ['kind', 'box', 'sphere', 'capsule', 'skin', 'finish', 'color', 'glow', 'picture', 'body', 'yaw', 'file', 'mass', 'bounce'];
/** Reads in the text of the rules what they will bring into the game: every { ... } that looks like a thing. Nobody has to list it, and what is overlooked only appears a moment later. */
export function foresee(text) {
  const list = new Map(); text = text.replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, ' ');
  for (const [whole] of text.matchAll(/\{[^{}]*\}/g)) {
    const t = {}; for (const [, key, value] of whole.matchAll(/([a-z]+)['"]?\s*:\s*('[^']*'|"[^"]*"|-?[\d.]+(?![\w.])|\[[^\][{}]*\])/g)) if (FIELDS.includes(key)) try { t[key] = JSON.parse(value.replace(/'/g, '"')); } catch { /* worked out by the rules: unknown here */ }
    for (const k of ['color']) if (Array.isArray(t[k])) t[k] = t[k][0]; if (Array.isArray(t.box) && t.box.length !== 3) delete t.box; if (t.kind === 'decor' || !(t.kind || t.box || t.sphere || t.capsule || t.skin || t.finish || /\b(box|sphere)\s*:/.test(whole))) continue;
    if (!t.kind && !t.box && !t.sphere && !t.capsule || t.kind === 'hazard' && !t.box) if (/\bsphere\s*:/.test(whole)) t.sphere = 0.5; else t.box = [1, 1, 1]; if (/\bmass\s*:/.test(whole)) t.mass ??= 1; if (/\bglow\s*:/.test(whole)) t.glow ??= 2;
    list.set(JSON.stringify(t), t); if (list.size >= 40) break;
  }
  return [...list.values()];
}
