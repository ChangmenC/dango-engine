// Shadows of the sun as they are outside: sharp where a thing touches the ground, softer with every metre away from it.
import { Fn, If, float, vec2, ivec2, int, uniform, texture, textureLoad, textureSize, step, max, mix, clamp, screenCoordinate, interleavedGradientNoise, vogelDiskSample, renderGroup, Loop } from 'three/tsl';
/** sun: a SunLight (two depth pictures side by side, near and far). wide: metres of softness per metre of distance; the real sun has 0.01, an evening looks better with more. */
export function softShadow(sun, wide = 0.011) {
  const s = sun.shadow, of = (i, f) => uniform(0).setGroup(renderGroup).onRenderUpdate(() => f(s.getCamera(i))), half = [0, 1].map((i) => of(i, (c) => c.right)), deep = [0, 1].map((i) => of(i, (c) => c.far - c.near)), soft = uniform(wide);
  s.filterNode = Fn(({ depthTexture, shadowCoord }) => {
    const far = shadowCoord.x.greaterThan(0.5), metre = float(0.5).div(far.select(half[1], half[0])), range = far.select(deep[1], deep[0]), size = vec2(textureSize(textureLoad(depthTexture, ivec2(0)), int(0))), texel = float(1).div(size.y);
    const edge = texel.mul(3), lo = vec2(far.select(float(0.5), float(0)).add(edge.mul(0.5)), edge), hi = vec2(far.select(float(1), float(0.5)).sub(edge.mul(0.5)), float(1).sub(edge)), at = (off) => clamp(shadowCoord.xy.add(off.mul(vec2(0.5, 1))), lo, hi) /* never into the other picture */;
    const turn = interleavedGradientNoise(screenCoordinate.xy).mul(6.28318), look = metre.mul(0.16).max(texel.mul(2)), sum = float(0).toVar(), n = float(0).toVar();
    Loop(8, ({ i }) => { const z = textureLoad(depthTexture, ivec2(at(vogelDiskSample(i, int(8), turn).mul(look)).mul(size))).x, hit = step(z, shadowCoord.z.sub(float(0.06).div(range))); sum.addAssign(z.mul(hit)); n.addAssign(hit); });
    const out = float(1).toVar(); If(n.greaterThan(0), () => { // nothing between here and the sun: no more work
      const gap = max(shadowCoord.z.sub(sum.div(n)).mul(range), 0), r = gap.mul(soft).clamp(0.012, 0.16).add(0.012).mul(metre).max(texel.mul(1.2)), lit = float(0).toVar(); Loop(12, ({ i }) => { lit.addAssign(texture(depthTexture, at(vogelDiskSample(i, int(12), turn).mul(r))).level(0).compare(shadowCoord.z)); }); out.assign(lit.div(12)); });
    return out;
  }); return soft;
}
