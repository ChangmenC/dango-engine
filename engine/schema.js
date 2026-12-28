// Scene format: one JSON file is the whole level. Validation messages always say what to change.
import { WORDS } from './words.js';
export const KINDS = ['solid', 'coin', 'goal', 'hazard', 'checkpoint', 'spring', 'trigger', 'decor', 'light', 'neon', 'effect', 'picture', 'walker'];
export const SKINS = ['plain', 'grass', 'planks', 'crate', 'stone', 'tiles', 'asphalt', 'brick', 'wood', 'plaster', 'tatami', 'snow', 'glass', 'building', 'cobble', 'concrete', 'metal', 'roof', 'dirt', 'sand'];
export const DECOR = ['tree', 'pine', 'bush', 'rock', 'flower', 'sign', 'crate', 'island', 'lamp', 'lantern', 'bench', 'plant', 'cabin', 'oak'];
export const BACKDROPS = ['islands', 'sea', 'clouds', 'mountains', 'city', 'none'];
const TOP = ['name', 'gravity', 'killY', 'player', 'camera', 'sky', 'weather', 'style', 'backdrop', 'hint', 'look', 'models', 'things', 'logic', 'view', 'keys', 'sound', 'win', 'next', 'assets', 'timer', 'labels', 'figures', 'moods', 'lang'];
const TAKEN = ['x', 'z', 'jump', 'action', 'right', 'left', 'forward', 'back', 'wait'];
export const SKIES = ['day', 'sunset', 'overcast', 'dawn', 'dusk', 'night', 'city', 'storm', 'snow'];
export const WEATHER = ['rain', 'snow', 'fog', 'petals', 'leaves', 'fireflies', 'dust', 'lightning', 'wet', 'cover', 'wind'], STORM = { rain: 1.5, lightning: 1, wind: 0.8 };
export const STYLES = ['toon', 'ink', 'oil', 'pixel', 'comic', 'sketch', 'crt', 'film', 'noir', 'dream'];
const MOOD = ['sky', 'style', 'weather', 'sun', 'exposure', 'seconds', 'how'];
export const EFFECTS = ['fire', 'smoke', 'steam', 'sparks', 'mist', 'portal', 'shaft'];
const LOOK = { exposure: 1, ao: true, bloom: 1, resolution: 1, sun: null, ambient: 1, clouds: null, contrast: 1, mirror: null, light: false, cinema: false, gi: 0, reflect: 0, rays: 0, blur: 0, focus: null, motion: 0, flare: 0, fringe: 0, grain: 0, warm: 0, vivid: 1, tone: 'neutral' };
/** "cinema": a tested set of the costly effects at once. "light": for weak machines. Single values next to them win. */
const LEAN = { ao: false, bloom: 0 }, SETS = ['light', 'cinema'], CINEMA = { gi: 0.8, reflect: 1, rays: 1, blur: 0.35, motion: 0.5, flare: 0.5, grain: 0.35 };
export const FINISHES = ['carpaint', 'chrome', 'gold', 'silver', 'copper', 'steel', 'plastic', 'rubber', 'porcelain', 'glass', 'frosted', 'crystal', 'ice', 'pearl', 'velvet', 'silk', 'leather', 'marble', 'jade', 'skin', 'carbon', 'lava', 'hologram', 'shield'], TONES = ['neutral', 'film', 'soft', 'plain'];
/** How a new art style comes in. */
export const WAYS = ['fade', 'wipe', 'circle', 'brush'];
const PICTURE = /\.(png|jpe?g|webp|avif)$/i, inside = (f) => typeof f === 'string' && !/(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(f);
const THING = ['id', 'kind', 'box', 'sphere', 'capsule', 'at', 'yaw', 'color', 'mass', 'move', 'power', 'friction', 'bounce', 'hidden', 'skin', 'dress', 'repeat', 'model', 'scale', 'glow', 'finish', 'picture'];
const LIGHT = ['id', 'kind', 'at', 'color', 'power', 'reach', 'flicker', 'halo', 'repeat'], EXTRA = { light: [...LIGHT, 'to', 'angle', 'shadow', 'panel', 'beam'], picture: ['id', 'kind', 'at', 'repeat', 'file', 'size', 'yaw', 'pitch', 'glow'], neon: [...LIGHT, 'text', 'size', 'yaw', 'down', 'board'], effect: [...LIGHT, 'effect', 'size', 'yaw', 'box'] };
const MODEL = ['id', 'file', 'from', 'at', 'yaw', 'scale', 'collider', 'play', 'finish'], WALKER = ['id', 'kind', 'at', 'yaw', 'color', 'repeat', 'model', 'turn', 'height', 'radius', 'speed', 'harm', 'path', 'figure'];
const FIGURE = ['skin', 'hair', 'cloth', 'legs', 'boots', 'body', 'stance', 'parts'], SHAPE = { box: 3, sphere: 1, capsule: 2, cylinder: 3, cone: 2, torus: 2 }, PART = [...Object.keys(SHAPE), 'on', 'at', 'rot', 'scale', 'color', 'round', 'rough', 'metal', 'glow', 'mirror'], JOINTS = ['hips', 'torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR'];
const PLAYER = { at: [0, 1, 0], speed: 6, jump: 9, radius: 0.35, height: 1.5, coyote: 0.1, buffer: 0.12, model: null, figure: null, hold: null, turn: 0, color: '#ff7d3b', walk: true, hidden: false };

const dist = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const near = (word, list) => {
  const best = [...list].sort((a, b) => dist(word, a) - dist(word, b))[0];
  return best && dist(word, best) <= 3 ? ` Did you mean "${best}"?` : ` Allowed: ${list.join(', ')}.`;
};
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const glbName = (f) => typeof f !== 'string' || !/\.glb$/i.test(f) ? 'must be a .glb file next to the scene file. Convert other formats first: dango import <file>.' : /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(f) ? `"${f}" is outside the game folder; copy the file next to scene.json and use its name.` : null;

/** Returns { scene, errors }. `scene` has every default filled in. */
export function normalize(raw) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const keys = (obj, allowed, where) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(where, `unknown field "${k}".${near(k, allowed)}`); };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { scene: null, errors: ['scene: must be a JSON object with "player" and "things".'] };
  keys(raw, TOP, 'scene'); if (raw.lang !== undefined) { if (raw.lang && typeof raw.lang === 'object') keys(raw.lang, Object.keys(WORDS.en), 'scene.lang'); else if (!WORDS[raw.lang]) err('scene.lang', `is ${Object.keys(WORDS).map((x) => `"${x}"`).join(' or ')}; for any other language give the words: { "code": "ja", "won": "..." }. Words: ${Object.keys(WORDS.en).join(', ')}.`); }
  const scene = {
    name: raw.name ?? 'untitled', gravity: raw.gravity ?? -22, killY: raw.killY ?? -12, sky: raw.sky ?? 'day', look: { ...LOOK, ...(raw.look === 'light' || raw.look?.light ? LEAN : {}), ...(raw.look === 'cinema' || raw.look?.cinema ? CINEMA : {}), ...(typeof raw.look === 'object' ? raw.look : {}) },
    win: raw.win ?? 'goal', hint: raw.hint ?? '', backdrop: raw.backdrop ?? (raw.models?.length ? 'clouds' : 'islands'), logic: raw.logic ?? null, view: raw.view ?? null, keys: {}, sound: raw.sound ?? false, next: raw.next ?? null, files: [], timer: raw.timer ?? true, labels: raw.labels ?? {}, lang: raw.lang ?? 'zh', figures: { person: {}, ...(raw.figures ?? {}) },
    camera: { offset: [0, 4.5, 10], ...(raw.camera ?? {}) }, player: { ...PLAYER, ...(raw.player ?? {}) }, models: [], things: [], lights: [], effects: [], style: raw.style ?? null, moods: {},
  };
  /** Weather as amounts, rain wets the ground. */
  const weather = (w, where) => { const all = w === 'storm' ? { ...STORM } : typeof w === 'string' ? { [w]: 1 } : { ...(w ?? {}) }; keys(all, WEATHER, where); for (const [k, v] of Object.entries(all)) if (!(v >= 0 && v <= 3)) err(`${where}.${k}`, 'must be an amount: 0 off, 1 normal, up to 3.'); if (all.rain) all.wet ??= 1; return all; };
  const photo = /\.(hdr|exr|png|jpe?g|webp)$/i, sky = (s, where) => { if (!SKIES.includes(s) && !/^#[0-9a-f]{6}$/i.test(s)) err(where, `use ${SKIES.map((x) => `"${x}"`).join(', ')}, a colour like "#9fd3ff" or a 2:1 picture of a sky (.hdr .exr .jpg).`); }, style = (s, where) => { if (s !== null && !STYLES.includes(s)) err(where, `unknown style "${s}".${near(String(s), STYLES)}`); };
  scene.weather = weather(raw.weather, 'scene.weather');
  for (const [name, m] of Object.entries(raw.moods ?? {})) {
    const where = `moods.${name}`; if (!/^[a-z]\w*$/i.test(name) || !m || typeof m !== 'object') { err(where, 'needs a name of letters and an object, e.g. "night": { "sky": "night", "weather": "rain", "style": "ink" }.'); continue; } keys(m, MOOD, where); const one = scene.moods[name] = { ...m };
    if ('style' in m) style(m.style, `${where}.style`); if ('weather' in m) one.weather = weather(m.weather, `${where}.weather`); if (m.sun && !vec(m.sun)) err(`${where}.sun`, 'must be [x, y, z], the direction the light comes FROM.');
    if ('sky' in m) { if (photo.test(m.sky) || photo.test(scene.sky)) err(`${where}.sky`, 'a picture as sky cannot change while playing; use the named skies or colours in the scene and its moods.'); else sky(m.sky, `${where}.sky`); }
    if (m.exposure !== undefined && !(m.exposure > 0 && m.exposure <= 4)) err(`${where}.exposure`, 'must be a number above 0, 1 = as it is.'); if (m.seconds !== undefined && !(m.seconds >= 0)) err(`${where}.seconds`, 'must be 0 or more.'); if (m.how !== undefined && !WAYS.includes(m.how)) err(`${where}.how`, `use ${WAYS.join(', ')}.`);
  }
  if (!Number.isFinite(scene.gravity)) err('scene.gravity', 'must be one number, e.g. -22 (Y axis only).');
  if (!['goal', 'all-coins', 'goal+all-coins', 'none'].includes(scene.win)) err('scene.win', 'use "goal", "all-coins", "goal+all-coins" or "none".');
  keys(scene.camera, ['offset', 'orbit', 'fov', 'first', 'look'], 'scene.camera'); if (scene.camera.look && !vec(scene.camera.look)) err('scene.camera.look', 'must be [x, y, z], the place a first person player looks at first.'); if (scene.camera.first) scene.camera.fov ??= 75;
  if (scene.next && (typeof scene.next !== 'string' || !/^[^\\/:]+\.json$/.test(scene.next))) err('scene.next', 'must be the name of the next level\'s .json file in the same folder.');
  const need = (f, where) => { const bad = glbName(f); if (bad) err(where, bad); else if (!scene.files.includes(f)) scene.files.push(f); };
  if (scene.camera.fov !== undefined && !(scene.camera.fov >= 15 && scene.camera.fov <= 110)) err('scene.camera.fov', 'must be degrees from 15 to 110.');
  for (const f of ['logic', 'view']) if (scene[f] && (typeof scene[f] !== 'string' || !/\.m?js$/.test(scene[f]) || /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(scene[f]))) err(`scene.${f}`, 'must be the name of a .js file next to the scene file.');
  for (const [name, k] of Object.entries(raw.keys ?? {})) { const l = [k].flat(); if (!/^[a-z]\w*$/i.test(name) || TAKEN.includes(name.toLowerCase())) err(`scene.keys.${name}`, `choose another name; not ${TAKEN.join(', ')}.`); else if (!l.length || !l.every((c) => typeof c === 'string' && /^(Key[A-Z]|Digit\d|Mouse[RM]?|Space|Tab|Enter|Shift(Left|Right)|Control(Left|Right)|[A-Z]\w+)$/.test(c))) err(`scene.keys.${name}`, 'must be key codes such as "KeyE", "Digit1", "ShiftLeft", "MouseR", or a list of them.'); else scene.keys[name] = l; }
  for (const k of Object.keys(scene.labels)) if (!['jump', 'action'].includes(k) && !scene.keys[k]) err(`scene.labels.${k}`, 'is no key; use jump, action or a name from scene.keys.');
  if (photo.test(scene.sky)) { if (inside(scene.sky)) scene.files.push(scene.sky); else err('scene.sky', 'the picture must be in the game folder.'); }
  else sky(scene.sky, 'scene.sky');
  if (raw.look !== undefined && !SETS.includes(raw.look) && (typeof raw.look !== 'object' || !raw.look)) err('scene.look', 'must be "light", "cinema" or an object.');
  keys(scene.look, Object.keys(LOOK), 'scene.look');
  if (scene.look.sun && !vec(scene.look.sun)) err('scene.look.sun', 'must be [x, y, z], the direction the light comes FROM.');
  if (scene.look.mirror && scene.look.mirror !== true && !vec(scene.look.mirror)) err('scene.look.mirror', 'must be [x, y, z], the place from which the surroundings are photographed for reflections, or true (above the start).'); if (scene.look.mirror === true) scene.look.mirror = [scene.player.at[0], scene.player.at[1] + 1.6, scene.player.at[2]];
  for (const k of ['gi', 'reflect', 'rays', 'blur', 'motion', 'flare', 'fringe', 'grain', 'vivid']) if (!(scene.look[k] >= 0 && scene.look[k] <= 3)) err(`scene.look.${k}`, 'must be an amount: 0 off, 1 normal, up to 3.'); if (!(Math.abs(scene.look.warm) <= 1)) err('scene.look.warm', 'must be from -1 (cold) to 1 (warm).'); if (!TONES.includes(scene.look.tone)) err('scene.look.tone', `use ${TONES.join(', ')}.`);
  if (!BACKDROPS.includes(scene.backdrop)) err('scene.backdrop', `use ${BACKDROPS.join(', ')}.`);
  style(scene.style, 'scene.style');
  if (!vec(scene.camera.offset)) err('scene.camera.offset', 'must be [x, y, z].');
  keys(scene.player, Object.keys(PLAYER), 'scene.player');
  if (!vec(scene.player.at)) err('scene.player.at', 'must be [x, y, z] of the FEET.');
  for (const k of ['walk', 'hidden']) if (typeof scene.player[k] !== 'boolean') err(`scene.player.${k}`, 'must be true or false.');
  for (const k of ['speed', 'jump', 'radius', 'height']) if (!(scene.player[k] > 0)) err(`scene.player.${k}`, 'must be a number above 0.');
  if (scene.sound && typeof scene.sound === 'object') for (const [k, v] of Object.entries(scene.sound)) if (typeof v === 'string') { if (!/^[^\\/:]+(\/[^\\/:]+)*\.(mp3|ogg|wav|m4a)$/i.test(v) || v.includes('..')) err(`scene.sound.${k}`, 'must be an .mp3, .ogg, .wav or .m4a file in the game folder, or a computed sound { "from": 300, "to": 90, "time": 0.2 }.'); else if (!scene.files.includes(v)) scene.files.push(v); }
  const checkPart = (p, where, joint) => { const s = Object.keys(SHAPE).filter((k) => p[k] !== undefined); keys(p, PART, where); if (joint && !JOINTS.includes(p.on)) err(where, `needs "on": ${JOINTS.join(', ')}.`); if (s.length !== 1) err(where, `needs exactly one shape: ${Object.keys(SHAPE).join(', ')}.`); else if ([p[s[0]]].flat().length !== SHAPE[s[0]] || ![p[s[0]]].flat().every((n) => n > 0 || n === 0 && s[0] === 'cylinder')) err(where, `"${s[0]}" needs ${{ box: '[width, height, depth]', sphere: 'a radius', capsule: '[radius, height]', cylinder: '[radius top, radius bottom, height]', cone: '[radius, height]', torus: '[radius, thickness]' }[s[0]]}.`); for (const k of ['at', 'rot']) if (p[k] !== undefined && !vec(p[k])) err(where, `"${k}" must be [x, y, z].`); };
  for (const [i, p] of (scene.player.hold ?? []).entries()) checkPart(p, `player.hold[${i}]`, false); if (scene.player.hold && !scene.camera.first) err('scene.player.hold', 'is only seen in first person; give a figure its things as "parts" on handR.');
  for (const [name, f] of Object.entries(raw.figures ?? {})) {
    keys(f, FIGURE, `figures.${name}`); if (f.stance && !['none', 'ready', 'aim'].includes(f.stance)) err(`figures.${name}.stance`, 'use "none", "ready" (right hand holds something in front) or "aim" (both arms forward).');
    for (const [i, p] of (f.parts ?? []).entries()) checkPart(p, `figures.${name}.parts[${i}]`, true);
  }
  const known = (f, where) => { if (f && !scene.figures[f]) err(where, `unknown figure "${f}".${near(String(f), Object.keys(scene.figures))}`); }; known(scene.player.figure, 'scene.player.figure');
  if (scene.player.model) need(scene.player.model, 'scene.player.model'); for (const f of raw.assets ?? []) if (typeof f === 'string' && inside(f) && !/\.(glb|m?js|html)$/i.test(f)) { if (!scene.files.includes(f)) scene.files.push(f); } else need(f, 'scene.assets');
  if (scene.player.height <= scene.player.radius * 2) err('scene.player.height', `must be larger than 2 x radius (${scene.player.radius * 2}).`);

  const ids = new Set(['player']);
  const claim = (id, where) => {
    if (typeof id !== 'string' || !/^[\w.-]+$/.test(id)) err(where, 'needs an "id" made of letters, digits, _ . or -');
    else if (ids.has(id)) err(where, `id "${id}" is already used; ids must be unique.`);
    ids.add(id);
  };
  const finished = (f, where) => { if (!FINISHES.includes(f)) err(where, `unknown finish "${f}".${near(String(f), FINISHES)}`); };
  const pic = (f, where) => { if (!PICTURE.test(f) || !inside(f)) err(where, 'must be a .png, .jpg, .webp or .avif file in the game folder.'); else if (!scene.files.includes(f)) scene.files.push(f); };
  for (const [i, m] of (raw.models ?? []).entries()) {
    const where = `models[${i}]${m.id ? ` "${m.id}"` : ''}`;
    keys(m, MODEL, where); claim(m.id, where);
    need(m.file, `${where} "file"`); for (const [k, v] of Object.entries(m.finish ?? {})) finished(typeof v === 'string' ? v : v?.finish, `${where} finish "${k}"`);
    if (m.collider && !['auto', 'mesh', 'hull', 'box', 'none'].includes(m.collider)) err(where, 'collider must be auto, mesh, hull, box or none.');
    if (m.at && !vec(m.at)) err(where, '"at" must be [x, y, z].');
    scene.models.push({ at: [0, 0, 0], yaw: 0, scale: 1, collider: 'auto', ...m });
  }
  const list = [];
  for (const [i, t] of (raw.things ?? []).entries()) {
    const where = `things[${i}]${t.id ? ` "${t.id}"` : ''}`, r = t.repeat;
    if (!r) { list.push([where, Array.isArray(t.color) ? { ...t, color: t.color[0] } : t]); continue; }
    if (!vec(r.count) || !vec(r.step) || !vec(t.at) || r.count.some((n) => n < 1 || n > 200) || r.count[0] * r.count[1] * r.count[2] > 2000) { err(where, '"repeat" needs "count": [nx, ny, nz] and "step": [dx, dy, dz] (at most 2000 copies); "at" is the first copy.'); continue; }
    const { repeat, ...one } = t; let n = 0;
    for (let y = 0; y < r.count[1]; y++) for (let x = 0; x < r.count[0]; x++) for (let z = 0; z < r.count[2]; z++) { const k = [x, y, z]; list.push([where, { ...one, id: `${t.id}.${n}`, at: t.at.map((v, a) => +(v + k[a] * r.step[a]).toFixed(4)), color: Array.isArray(t.color) ? t.color[(x + y + z) % t.color.length] : t.color }]); if (t.color === undefined) delete list.at(-1)[1].color; n++; }
  }
  // Lamps, neon and effects are only seen, never touched, so physics does not get them.
  const extra = (t, where) => {
    keys(t, EXTRA[t.kind], where); claim(t.id, where); if (!vec(t.at)) return err(where, 'needs "at": [x, y, z].');
    for (const k of ['power', 'reach', 'size', 'flicker', 'halo']) if (t[k] !== undefined && !(t[k] >= 0)) err(where, `"${k}" must be a number, 0 or more.`);
    if (t.kind === 'picture') { pic(t.file, `${where} "file"`); return scene.effects.push({ size: 1, yaw: 0, pitch: 0, glow: 0, ...t }); }
    if (t.kind === 'light') { if (t.to && !vec(t.to)) err(where, '"to" must be [x, y, z], the place the lamp shines at.'); if ((t.angle || t.panel || t.beam) && !t.to) err(where, '"angle", "panel" and "beam" need "to": [x, y, z], the place the lamp shines at.'); if (t.panel && !(Array.isArray(t.panel) && t.panel.length === 2 && t.panel.every((n) => n > 0))) err(where, '"panel" must be [width, height] of a glowing surface.'); }
    if (t.kind === 'neon' && !(typeof t.text === 'string' && t.text)) err(where, 'neon needs "text", e.g. "酒場".');
    if (t.kind === 'effect' && !EFFECTS.includes(t.effect)) return err(where, `needs "effect": ${EFFECTS.join(', ')}.`);
    const d = { light: { color: '#ffd9a0', reach: 8, halo: 1 }, neon: { color: '#ff4fa3', reach: 6, halo: 0, size: 0.8 }, effect: { size: 1, ...(t.effect === 'fire' ? { reach: 9, flicker: 0.7 } : t.effect === 'portal' ? { reach: 7 } : {}) } }[t.kind];
    const x = { yaw: 0, power: 1, flicker: 0, halo: 0, ...d, ...t }; scene.effects.push(x); if (!x.power || !x.reach) return;
    const glow = { id: x.id, color: x.color ?? { fire: '#ff8a3c', portal: '#7a5cff' }[x.effect], power: x.power, reach: x.reach, flicker: x.flicker, halo: x.halo, ...(x.to ? { to: x.to, angle: x.angle ?? 30, panel: x.panel, beam: x.beam } : {}), ...(x.shadow ? { shadow: true } : {}) }, a = x.yaw * Math.PI / 180, off = x.kind === 'neon' ? 0.7 : x.effect === 'fire' ? 0 : x.effect ? 0.5 : 0;
    scene.lights.push({ ...glow, at: [x.at[0] + Math.sin(a) * off, x.at[1] + (x.effect === 'fire' ? 0.7 * x.size : 0), x.at[2] + Math.cos(a) * off] });
  };
  for (const [where, t] of list) {
    if (EXTRA[t.kind]) { extra(t, where); continue; }
    if (t.kind === 'walker') { // `at` is where the feet are, as for the player; inside, every thing is kept by its center
      const x = { yaw: 0, color: '#4f8df5', height: 1.5, radius: 0.35, speed: 3, turn: 0, harm: false, ...t }; keys(t, WALKER, where); claim(t.id, where); if (!vec(t.at)) { err(where, 'needs "at": [x, y, z] of the FEET.'); continue; }
      for (const k of ['height', 'radius', 'speed']) if (!(x[k] > 0)) err(where, `"${k}" must be a number above 0.`); if (x.height < x.radius * 2) err(where, `"height" must be at least 2 x radius (${x.radius * 2}).`); if (x.model) need(x.model, `${where} "model"`); known(x.figure, `${where} "figure"`);
      if (x.path && !(Array.isArray(x.path) && x.path.every(vec))) err(where, '"path" must be a list of places [[x, y, z], ...] to walk to in turn, for ever.');
      scene.things.push({ ...x, file: x.model ?? null, model: undefined, mass: 0, friction: 0, bounce: 0, hidden: false, capsule: [x.radius, x.height], at: [x.at[0], x.at[1] + x.height / 2, x.at[2]] }); continue;
    }
    keys(t, THING, where); claim(t.id, where);
    const kind = t.kind ?? 'solid';
    if (!KINDS.includes(kind)) { err(where, `unknown kind "${kind}".${near(String(kind), KINDS)}`); continue; }
    const defaults = { coin: { sphere: 0.35, color: '#ffcc33' }, goal: { box: [1, 2, 1], color: '#4ade80' }, hazard: { color: '#ef4444', skin: 'spikes' }, decor: { box: [1, 1, 1], scale: 1, yaw: 0 }, checkpoint: { box: [1, 2, 1], color: '#60a5fa' }, spring: { box: [1, 0.3, 1], color: '#f472b6', power: 16 }, trigger: { hidden: true } }[kind] ?? {};
    const shaped = ['box', 'sphere', 'capsule'].filter((k) => t[k] !== undefined);
    if (shaped.length > 1) err(where, `has ${shaped.join(' and ')}; keep exactly one shape.`);
    const base = { ...defaults };
    if (shaped.length) for (const k of ['box', 'sphere', 'capsule']) delete base[k];
    if (t.finish || t.picture) base.skin = 'plain'; const thing = { kind, yaw: 0, color: '#8fa3b8', mass: 0, friction: 0.8, bounce: 0, hidden: false, ...base, ...t };
    if (thing.skin && thing.skin !== 'spikes' && !SKINS.includes(thing.skin)) err(where, `unknown skin "${thing.skin}".${near(String(thing.skin), SKINS)}`);
    if (thing.skin && !thing.box && thing.skin !== 'plain') err(where, 'skins need a "box" shape.');
    if (thing.finish) finished(thing.finish, where); if ((thing.finish || thing.picture) && thing.skin !== 'plain') err(where, 'keep one of "skin", "finish" and "picture".'); if (thing.finish && t.color === undefined) thing.color = null;
    if (thing.picture) { const p = typeof thing.picture === 'string' ? { color: thing.picture } : thing.picture; keys(p, ['color', 'normal', 'rough', 'tile', 'metal', 'glow', 'cutout'], `${where}.picture`); for (const k of ['color', 'normal', 'rough']) if (p[k]) pic(p[k], `${where}.picture.${k}`); if (p.normal && !p.tile) err(`${where}.picture`, '"normal" needs "tile": metres one copy covers.'); if (t.color === undefined) thing.color = null; }
    if (kind === 'decor' && !DECOR.includes(t.model)) err(where, `decor needs "model": ${DECOR.join(', ')}.`);
    if (!thing.box && !thing.sphere && !thing.capsule) err(where, 'needs a shape: "box": [w, h, d], "sphere": radius or "capsule": [radius, height].');
    if (thing.box && !(vec(thing.box) && thing.box.every((n) => n > 0))) err(where, '"box" must be [width, height, depth], all above 0 (full sizes, not halves).');
    if (!vec(thing.at)) err(where, 'needs "at": [x, y, z] (the CENTER of the shape; for decor the spot on the ground).');
    if (thing.move) {
      keys(thing.move, ['to', 'seconds', 'phase'], `${where}.move`);
      if (!vec(thing.move.to)) err(`${where}.move.to`, 'must be the offset [dx, dy, dz] from "at".');
      if (!(thing.move.seconds > 0)) err(`${where}.move.seconds`, 'must be above 0 (time for there AND back).');
      if (thing.mass) err(where, 'a thing cannot have both "move" and "mass"; remove one.');
    }
    scene.things.push(thing);
  }
  for (const t of scene.things) if (t.kind === 'decor' && (t.model === 'lamp' || t.model === 'lantern')) { const a = t.yaw * Math.PI / 180, s = t.scale, o = t.model === 'lamp' ? [0.75, 3.35] : [0, -0.35]; scene.lights.push({ id: t.id, color: t.color === '#8fa3b8' ? (t.model === 'lamp' ? '#ffd9a0' : '#ff9a4a') : t.color, power: t.power ?? 1, reach: (t.model === 'lamp' ? 9 : 5) * s, flicker: 0, halo: 1, at: [t.at[0] + Math.cos(a) * o[0] * s, t.at[1] + o[1] * s, t.at[2] - Math.sin(a) * o[0] * s] }); }
  // Shiny materials need something to mirror: look around once from the eyes of the player.
  if (scene.look.mirror === null && (scene.look.reflect || scene.things.some((t) => t.finish) || scene.models.some((m) => m.finish)) && vec(scene.player.at)) scene.look.mirror = [scene.player.at[0], scene.player.at[1] + 1.6, scene.player.at[2]];
  scene.decor = scene.things.filter((t) => t.kind === 'decor'); scene.things = scene.things.filter((t) => t.kind !== 'decor');
  return { scene, errors };
}
