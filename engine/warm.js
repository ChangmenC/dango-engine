// WebGPU builds shaders one after another when they are first drawn: about two thirds of the loading time. Here the first frame is only a rehearsal:
// it notes which pipelines are needed, then all of them are built at the same time on all processor cores. Knows nothing about Three.js.
export async function rehearse(device, draw) {
  const D = window.GPUDevice?.prototype; if (!device || !D) return draw();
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
