// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Art styles: the finished picture is redrawn as a cartoon, ink painting, pixel art... Loaded only when a scene sets "style".
import { Fn, vec2, vec3, vec4, float, color, mix, smoothstep, floor, fract, dot, sin, cos, pow, step, length, screenUV, screenSize, time, hash, luminance, mx_noise_float, convertToTexture, renderOutput, perspectiveDepthToViewZ, cameraNear, cameraFar, Loop, float as f, mod } from 'three/tsl';

/** out: linear picture. pre: pass with depth and normals. Returns display-ready colours. */
export function restyle(name, out, pre, renderer) {
  const pic = convertToTexture(renderOutput(out, renderer.toneMapping, renderer.outputColorSpace)), at = (uv) => pic.sample(uv).rgb, px = vec2(1).div(screenSize), uv = screenUV, H = screenSize.y.div(720), n = pre.getTextureNode(), z = pre.getTextureNode('depth');
  const far = (p) => perspectiveDepthToViewZ(z.sample(p).r, cameraNear, cameraFar).negate();
  /** 1 on outlines and creases. w = line width in pixels of a 720p picture. */
  const edge = (p, w) => { const o = px.mul(H).mul(w), d = far(p), a = vec2(o.x, 0), b = vec2(0, o.y), bend = [a, b].map((v) => far(p.add(v)).add(far(p.sub(v))).sub(d.mul(2)).abs()).reduce((x, y) => x.add(y)), N = n.sample(p).rgb, turn = [a, b].map((v) => length(n.sample(p.add(v)).rgb.sub(N))).reduce((x, y) => x.add(y)); return smoothstep(0.035, 0.09, bend.div(d.max(1))).max(smoothstep(0.55, 1.1, turn).mul(0.8)).mul(smoothstep(140, 60, d)); };
  const bands = (c, k) => { const l = luminance(c).max(0.004), s = l.mul(k), q = floor(s).add(smoothstep(0.42, 0.58, fract(s))).div(k); return c.mul(q.max(0.06).div(l)); };
  const vivid = (c, k) => mix(vec3(luminance(c)), c, k), paper = (p) => mx_noise_float(p.mul(screenSize).div(H).mul(0.35)).mul(0.03).add(mx_noise_float(p.mul(screenSize).div(H).mul(0.02)).mul(0.03)).add(1);
  /** Kuwahara filter: every spot takes the calmest neighbourhood, which looks like brush strokes. */
  const paint = (p, R) => { const best = vec4(0, 0, 0, 1e3).toVar(); for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const m = vec3(0).toVar(), s = vec3(0).toVar(); for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) { const c = at(p.add(px.mul(H).mul(vec2(i * sx, j * sy)).mul(R / 3))).toVar(); m.addAssign(c); s.addAssign(c.mul(c)); } m.divAssign(16); const v = dot(s.div(16).sub(m.mul(m)).abs(), vec3(1)); best.assign(v.lessThan(best.w).select(vec4(m, v), best)); } return best.rgb; };
  const vignette = (k) => float(1).sub(pow(length(uv.sub(0.5)).mul(1.25), 3).mul(k)), noise = (p, t) => hash(floor(p.x).add(floor(p.y).mul(1973)).add(floor(t.mul(24)).mul(7919)));
  const spot = uv.mul(screenSize).div(H);
  const S = {
    toon: () => mix(vivid(bands(at(uv), 5), 1.25), vec3(0.07, 0.06, 0.12), edge(uv, 1.1)),
    ink: () => { // washes on rice paper; strong reds survive like a seal
      const q = uv.add(vec2(mx_noise_float(uv.mul(26)), mx_noise_float(uv.mul(26).add(50))).mul(0.0028)), c = paint(q, 5), l = pow(luminance(c), 0.8), wash = mix(l, floor(l.mul(5).add(0.5)).div(5), 0.55).add(mx_noise_float(uv.mul(9)).mul(0.05)), line = edge(q, 1.5).mul(mx_noise_float(uv.mul(40)).mul(0.35).add(0.8)), red = smoothstep(0.18, 0.4, c.r.sub(c.g.max(c.b))), sheet = vec3(0.95, 0.925, 0.86).mul(paper(uv));
      return mix(sheet.mul(mix(vec3(0.13, 0.14, 0.17), vec3(1), smoothstep(0.04, 0.72, wash))), vec3(0.72, 0.16, 0.12), red.mul(0.75)).mul(mix(1, 0.2, line.clamp(0, 1)));
    },
    oil: () => { const c = paint(uv, 7), l = luminance(c), l2 = luminance(paint(uv.add(px.mul(H).mul(1.6)), 7)); return vivid(c.add(l.sub(l2).mul(0.7)).mul(paper(uv)), 1.22); },
    pixel: () => { const cell = float(4), p = floor(spot.div(cell)), q = p.add(0.5).mul(cell).mul(H).div(screenSize), b = (a) => { const t = floor(a); return fract(t.x.div(2).add(t.y.mul(t.y).mul(0.75))); }, dither = b(p.mul(0.5)).mul(0.25).add(b(p)).sub(0.47), c = mix(at(q), vec3(0.06, 0.05, 0.13), edge(q, 3).mul(0.55)); return floor(vivid(c, 1.2).mul(9).add(dither.mul(0.8)).add(0.5)).div(9); },
    comic: () => { const c = at(uv), l = luminance(c), r = vec2(spot.x.add(spot.y), spot.x.sub(spot.y)).mul(0.13), dots = smoothstep(0.08, -0.08, length(fract(r).sub(0.5)).sub(smoothstep(0.62, 0.08, l).mul(0.72))), flat = vivid(bands(c, 4), 1.45); return mix(mix(flat, flat.mul(vec3(0.42, 0.36, 0.6)), dots.mul(0.75)), vec3(0.03), edge(uv, 1.5)); },
    sketch: () => { const l = luminance(at(uv)), j = mx_noise_float(spot.mul(0.02)).mul(4), hatch = (a, k) => smoothstep(0.25, 0.75, sin(spot.x.mul(Math.cos(a)).add(spot.y.mul(Math.sin(a))).add(j).mul(k)).mul(0.5).add(0.5)), g = mx_noise_float(spot.mul(0.6)).mul(0.25).add(0.85); let s = float(1); for (const [lim, a] of [[0.72, 0.8], [0.5, -0.75], [0.3, 0.1], [0.16, 1.5]]) s = s.sub(smoothstep(lim, lim - 0.22, l).mul(hatch(a, 1.25)).mul(0.27).mul(g)); return vec3(0.965, 0.95, 0.915).mul(paper(uv)).mul(s.max(0.1)).mul(mix(1, 0.22, edge(uv, 1.2).mul(g))); },
    crt: () => { const c0 = uv.sub(0.5), q = c0.mul(dot(c0, c0).mul(0.16).add(0.97)).add(0.5), inside = step(0, q.x).mul(step(q.x, 1)).mul(step(0, q.y)).mul(step(q.y, 1)), o = vec2(0.0016, 0), c = vec3(at(q.add(o)).r, at(q).g, at(q.sub(o)).b), line = sin(q.y.mul(360 * 6.283)).mul(0.13).add(0.9), grille = sin(q.x.mul(screenSize.x).div(H).mul(2.1)).mul(0.05).add(1); return c.mul(line).mul(grille).mul(1.16).add(noise(spot.div(2), time).sub(0.5).mul(0.05)).mul(vignette(0.75)).mul(inside); },
    film: () => { const c = at(uv), l = luminance(c), graded = mix(c, mix(vec3(0.02, 0.07, 0.1), vec3(1, 0.93, 0.8), smoothstep(0, 1, l)), 0.28), s = graded.mul(graded).mul(float(3).sub(graded.mul(2))); return mix(graded, s, 0.45).add(noise(spot, time).sub(0.5).mul(0.055)).mul(vignette(0.6)).mul(smoothstep(0.085, 0.088, uv.y)).mul(smoothstep(0.915, 0.912, uv.y)); },
    noir: () => { const l = luminance(at(uv)), s = smoothstep(0.06, 0.78, l); return vec3(s).add(noise(spot, time).sub(0.5).mul(0.07)).mul(vignette(0.95)); },
    dream: () => { let sum = vec3(0), w = 0; for (let i = 0; i < 12; i++) { const a = i * 2.4, r = Math.sqrt(i + 0.5) * 6; sum = sum.add(at(uv.add(px.mul(H).mul(vec2(Math.cos(a) * r, Math.sin(a) * r))))); w++; } const c = at(uv), b = sum.div(w), s = float(1).sub(float(1).sub(c).mul(float(1).sub(b.mul(0.55)))); return mix(vivid(s, 1.1), s.mul(vec3(1.03, 0.97, 1.06)).add(vec3(0.05, 0.03, 0.06)), 0.8); },
  };
  return Fn(() => vec4(S[name]().clamp(0, 1), 1))();
}
