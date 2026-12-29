// Not needed to make a game: `dango start` is the manual, `dango how <word>` finds a line in it. Read on only to change the engine itself.
// Which optional parts of the engine a (normalized) scene uses. The page loads a part only when this says so, and `dango pack` leaves out exactly the parts it does not name, over all levels: one answer for both.

/** The optional parts, by file name in engine/: what loads only for some scenes. Everything else is always there. */
export const OPTIONAL = ['net', 'style', 'weather', 'mood', 'effects', 'lens', 'finish', 'carbody', 'map', 'pictures', 'sound', 'actors', 'figure', 'puppet'];
/** Light that needs the finer passes of lens.js. */
export const costly = (look) => !!(look.gi || look.reflect || look.rays || look.blur || look.motion || look.flare || look.fringe || look.grain || look.warm || look.vivid !== 1);

/** -> Set of part names from OPTIONAL. */
export function needs(scene) {
  const n = new Set(), all = [scene, ...Object.values(scene.moods ?? {})], P = scene.player, kind = (k) => scene.things.some((t) => t.kind === k);
  if (scene.online) n.add('net');
  if (all.some((m) => m.style)) n.add('style');
  if (all.some((m) => Object.values(m.weather ?? {}).some((v) => v > 0))) n.add('weather');
  if (Object.keys(scene.moods ?? {}).length) n.add('mood');
  if (scene.effects.length || scene.lights.length) n.add('effects');
  if (costly(scene.look)) n.add('lens');
  // own code (logic, view) may paint and drive at any time
  if (scene.logic || scene.view || kind('car') || /"(finish|picture)":/.test(JSON.stringify([scene.things, scene.models, scene.strips]))) n.add('finish');
  if (scene.logic || kind('car')) n.add('carbody');
  if (scene.map) n.add('map');
  if (scene.files.some((f) => /\.(png|jpe?g|webp|avif|hdr|exr)$/i.test(f)) || /\.\w+$/.test(scene.sky ?? '')) n.add('pictures');
  if (scene.sound) n.add('sound');
  // people: actors.js draws them with figure.js, and bones without clips move by puppet.js
  if (scene.logic || scene.view || scene.online || P.model || P.figure || kind('walker')) n.add('actors').add('figure').add('puppet');
  if (P.figure || (scene.camera?.first && P.hold)) n.add('figure');
  return n;
}
/** Every part any of these scenes uses. */
export const needsOfAll = (scenes) => new Set(scenes.flatMap((s) => [...needs(s)]));
