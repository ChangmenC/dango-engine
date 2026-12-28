// Moods: sky, light, weather and art style turn into another while the game runs. The world blends; a new art style comes in with a wipe. Loaded only when a scene has "moods".
import * as THREE from 'three/webgpu';
import { vec2, vec4, float, uniform, texture, mix, smoothstep, screenUV, screenSize, length, mx_noise_float } from 'three/tsl';
import { player } from './look.js';
import { WAYS } from './schema.js';

export function createMoods({ scene, rest, renderer, shows, now, settle, reflectNow, weigh, mirrored }) {
  const shot = () => { const t = new THREE.RenderTarget(4, 4, { depthBuffer: false }); t.texture.generateMipmaps = false; return t; }, A = shot(), B = shot(), size = new THREE.Vector2(), ways = [0, 0, 0, 0].map((n) => uniform(n)), k = uniform(1);
  // How far each point of the picture is behind: 0 changes first, 1 last.
  const wide = vec2(screenSize.x.div(screenSize.y), 1), p = screenUV.mul(wide), late = float(0.5).mul(ways[0]).add(screenUV.x.add(screenUV.y.mul(0.16)).div(1.16).mul(ways[1])).add(length(screenUV.sub(player.screen).mul(wide)).div(1.75).min(1).mul(ways[2])).add(screenUV.x.mul(0.55).add(mx_noise_float(p.mul(vec2(2.2, 7))).mul(0.5).add(0.5).mul(0.3)).add(mx_noise_float(p.mul(vec2(9, 34))).mul(0.5).add(0.5).mul(0.15)).mul(ways[3])), soft = ways[0].mul(0.98).add(0.02), shown = smoothstep(0, 1, k.mul(soft.add(1)).sub(mix(late, 0, ways[0])).div(soft).clamp(0, 1)), blend = new THREE.RenderPipeline(renderer);
  blend.outputColorTransform = false; blend.outputNode = vec4(mix(texture(A.texture, screenUV).rgb, texture(B.texture, screenUV).rgb, shown), 1);
  const into = (target, style) => { renderer.setRenderTarget(target); shows.get(style).render(); renderer.setRenderTarget(null); };
  let world = null, style = null, last = rest.style, stale = false, frames = 0;
  const both = (a, b) => { renderer.getDrawingBufferSize(size); for (const t of [A, B]) t.setSize(size.x, size.y); into(A, a); into(B, b); blend.render(); };
  return {
    /** names: moods, later ones win; none is the scene as written. */
    turn(names, { seconds = 1.5, how = 'fade' } = {}) {
      const goal = Object.assign({}, rest, ...names.map((n) => scene.moods[n])), to = weigh(goal), from = {}; for (const key in now) from[key] = typeof now[key] === 'number' ? now[key] : now[key].clone();
      const same = (a, b) => typeof a === 'number' ? a === b : a.equals(b); world = Object.keys(now).every((key) => same(now[key], to[key])) ? null : { from, to, t: 0, seconds }; const next = goal.style ?? null; if (style && style.t / style.seconds < 0.5) last = style.from;
      style = null; if (next !== last && seconds) { ways.forEach((w, i) => { w.value = WAYS[i] === how ? 1 : 0; }); style = { from: last, t: 0, seconds }; } last = next; if (!seconds) this.tick(0);
    },
    tick(dt) {
      if (style && (style.t += dt) >= style.seconds) style = null;
      if (!world) return; world.t += dt; const { from, to, seconds } = world, x = seconds ? Math.min(1, world.t / seconds) : 1, e = x * x * (3 - 2 * x);
      for (const key in now) { const a = from[key], b = to[key]; if (typeof a === 'number') now[key] = a + (b - a) * e; else if (a.isColor) now[key].lerpColors(a, b, e); else now[key].lerpVectors(a, b, e).normalize(); }
      settle(); stale = true; if (x === 1) world = null;
    },
    render() {
      if (stale && (!world || frames++ % (mirrored() ? 15 : 2) === 0)) { reflectNow(); stale = false; }
      if (!style) return shows.get(last).render(); k.value = style.t / style.seconds; both(style.from, last);
    },
    /** Every style and the wipe drawn once, so that nothing has to be built in the middle of the game. */
    rehearse() { reflectNow(); for (const s of shows.keys()) shows.get(s).render(); for (const s of shows.keys()) { shows.get(s).render(); both(s, s); } shows.get(last).render(); },
  };
}
