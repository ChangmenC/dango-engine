// Scene format: one JSON file is the whole level. Validation messages always say what to change.
import { curveOf } from './curve.js';
import { hills, landOf } from './land.js';
import { WORDS } from './words.js';
import { wrongJoin } from './joints.js';
export const MARKS = { hole: 0.16, scorch: 2, splat: 1, foot: 0.3, crack: 1, arrow: 1, circle: 1 }; // what sim.mark knows, and how large it is
export const KINDS = ['solid', 'coin', 'goal', 'hazard', 'checkpoint', 'spring', 'trigger', 'decor', 'light', 'neon', 'effect', 'picture', 'walker', 'car', 'strip', 'land'];
export const SKINS = ['plain', 'grass', 'planks', 'crate', 'stone', 'tiles', 'asphalt', 'brick', 'wood', 'plaster', 'tatami', 'snow', 'glass', 'building', 'cobble', 'concrete', 'metal', 'roof', 'dirt', 'sand'];
export const DECOR = ['tree', 'pine', 'bush', 'rock', 'flower', 'sign', 'crate', 'island', 'lamp', 'lantern', 'bench', 'plant', 'cabin', 'oak'];
export const BACKDROPS = ['islands', 'sea', 'clouds', 'mountains', 'city', 'none'];
const TOP = ['name', 'gravity', 'killY', 'player', 'camera', 'sky', 'weather', 'style', 'backdrop', 'hint', 'look', 'models', 'things', 'logic', 'view', 'keys', 'sound', 'win', 'next', 'assets', 'timer', 'labels', 'figures', 'moods', 'lang', 'track', 'map', 'area', 'seed', 'online'];
const TAKEN = ['x', 'z', 'jump', 'action', 'right', 'left', 'forward', 'back', 'wait', 'choose'];
export const SKIES = ['day', 'sunset', 'overcast', 'dawn', 'dusk', 'night', 'city', 'storm', 'snow'];
export const WEATHER = ['rain', 'snow', 'fog', 'petals', 'leaves', 'fireflies', 'dust', 'lightning', 'wet', 'cover', 'wind'], STORM = { rain: 1.5, lightning: 1, wind: 0.8 };
export const STYLES = ['toon', 'ink', 'oil', 'pixel', 'comic', 'sketch', 'crt', 'film', 'noir', 'dream'];
const MOOD = ['sky', 'style', 'weather', 'sun', 'exposure', 'seconds', 'how'];
export const EFFECTS = ['fire', 'smoke', 'steam', 'sparks', 'mist', 'portal', 'shaft'];
const LOOK = { view: 260, exposure: 1, ao: true, bloom: 1, resolution: 1, sun: null, ambient: 1, clouds: null, contrast: 1, mirror: null, light: false, cinema: false, gi: 0, reflect: 0, rays: 0, blur: 0, focus: null, motion: 0, flare: 0, fringe: 0, grain: 0, warm: 0, vivid: 1, tone: null /* fits the sky */, sky: null };
/** "cinema": a tested set of the costly effects at once. "light": for weak machines. Single values next to them win. */
const LEAN = { ao: false, bloom: 0 }, SETS = ['light', 'cinema'], CINEMA = { gi: 0.8, reflect: 1, rays: 1, blur: 0.35, motion: 0.5, flare: 0.5, grain: 0.35 };
export const FINISHES = ['carpaint', 'chrome', 'gold', 'silver', 'copper', 'steel', 'plastic', 'rubber', 'porcelain', 'glass', 'frosted', 'crystal', 'ice', 'pearl', 'velvet', 'silk', 'leather', 'marble', 'jade', 'skin', 'carbon', 'lava', 'hologram', 'shield'], TONES = ['neutral', 'film', 'soft', 'plain'];
/** How a new art style comes in. */
export const WAYS = ['fade', 'wipe', 'circle', 'brush'];
const PICTURE = /\.(png|jpe?g|webp|avif)$/i, inside = (f) => typeof f === 'string' && !/(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(f);
const THING = ['id', 'kind', 'box', 'sphere', 'capsule', 'at', 'yaw', 'color', 'mass', 'move', 'power', 'friction', 'bounce', 'hidden', 'skin', 'dress', 'repeat', 'model', 'scale', 'glow', 'finish', 'picture', 'join', 'solid'];
/** What stops you when decor is "solid": radius and height of the trunk, or the box. */
export const BODY = { tree: [0.22, 2], pine: [0.22, 2.4], oak: [0.3, 3], lamp: [0.12, 3.3], rock: [0.42, 0.55], bush: [0.4, 0.6], plant: [0.25, 0.8], sign: [0.12, 1.2], crate: [1, 1, 1], bench: [1.7, 0.5, 0.5] };
const STRIP = ['id', 'kind', 'path', 'loop', 'along', 'width', 'thick', 'side', 'lift', 'from', 'to', 'every', 'dash', 'color', 'skin', 'finish', 'picture', 'water', 'solid', 'hidden', 'friction', 'bounce'], ROW = ['along', 'every', 'side', 'lift', 'from', 'to', 'spread', 'scatter', 'in', 'away'], LAND = ['id', 'kind', 'size', 'at', 'hills', 'wave', 'seed', 'edge', 'flat', 'blend', 'cell', 'skin', 'color', 'friction'];
const LIGHT = ['id', 'kind', 'at', 'color', 'power', 'reach', 'flicker', 'halo', 'repeat'], EXTRA = { light: [...LIGHT, 'to', 'angle', 'shadow', 'panel', 'beam'], picture: ['id', 'kind', 'at', 'repeat', 'file', 'size', 'yaw', 'pitch', 'glow'], neon: [...LIGHT, 'text', 'size', 'yaw', 'down', 'board'], effect: [...LIGHT, 'effect', 'size', 'yaw', 'box'] };
const MODEL = ['id', 'file', 'from', 'at', 'yaw', 'scale', 'collider', 'play', 'finish'], WALKER = ['id', 'kind', 'at', 'yaw', 'color', 'repeat', 'model', 'clips', 'turn', 'height', 'radius', 'speed', 'harm', 'path', 'figure'];
const CAR = ['id', 'kind', 'at', 'yaw', 'color', 'finish', 'body', 'model', 'turn', 'size', 'mass', 'speed', 'power', 'grip', 'follow', 'side', 'repeat'];
export const CARS = { sport: [1.84, 1.22, 4.3], hatch: [1.72, 1.5, 3.7], suv: [1.92, 1.78, 4.6], pickup: [1.94, 1.75, 5.1], van: [1.95, 2.1, 4.9] };
const FIGURE = ['skin', 'hair', 'cloth', 'legs', 'boots', 'body', 'stance', 'parts'], SHAPE = { box: 3, sphere: 1, capsule: 2, cylinder: 3, cone: 2, torus: 2 }, PART = [...Object.keys(SHAPE), 'on', 'at', 'rot', 'scale', 'color', 'round', 'rough', 'metal', 'glow', 'mirror'], JOINTS = ['hips', 'torso', 'head', 'armL', 'armR', 'handL', 'handR', 'legL', 'legR', 'footL', 'footR'];
const PLAYER = { at: [0, 1, 0], speed: 6, jump: 9, radius: 0.35, height: 1.5, coyote: 0.1, buffer: 0.12, model: null, clips: null, figure: null, hold: null, turn: 0, color: '#ff7d3b', walk: true, hidden: false, drive: null };

const dist = (a, b) => {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 0; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
};
const near = (word, list) => {
  const best = [...list].sort((a, b) => dist(word, a) - dist(word, b))[0];
  return best && dist(word, best) <= 3 ? ` Did you mean "${best}"?` : list.length ? ` Allowed: ${list.join(', ')}.` : ' This scene has none yet.';
};
const vec = (v) => Array.isArray(v) && v.length === 3 && v.every(Number.isFinite);
const glbName = (f) => typeof f !== 'string' || !/\.glb$/i.test(f) ? 'must be a .glb file next to the scene file. Convert other formats first: dango import <file>.' : /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(f) ? `"${f}" is outside the game folder; copy the file next to scene.json and use its name.` : null;

/** Returns { scene, errors }. `scene` has every default filled in. */
/** given: ids of strips that exist already, for what comes while playing. within: the things of one area of a wide world: { scene, ground, box }. */
export function normalize(raw, given = [], within = null) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const keys = (obj, allowed, where) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(where, `unknown field "${k}".${near(k, allowed)}`); };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { scene: null, errors: ['scene: must be a JSON object with "player" and "things".'] };
  keys(raw, TOP, 'scene'); if (raw.seed !== undefined && raw.seed !== 'daily' && !Number.isInteger(raw.seed)) err('scene.seed', 'must be a whole number: the same chance in every game, or "daily": the same for everybody, another one every day. Without it every game is different, and tests always the same.'); if (raw.lang !== undefined) { if (raw.lang && typeof raw.lang === 'object') keys(raw.lang, Object.keys(WORDS.en), 'scene.lang'); else if (!WORDS[raw.lang]) err('scene.lang', `is ${Object.keys(WORDS).map((x) => `"${x}"`).join(' or ')}; for any other language give the words: { "code": "ja", "won": "..." }. Words: ${Object.keys(WORDS.en).join(', ')}.`); }
  const scene = {
    name: raw.name ?? 'untitled', gravity: raw.gravity ?? -22, killY: raw.killY ?? -12, sky: raw.sky ?? 'day', look: { ...LOOK, ...(raw.look === 'light' || raw.look?.light ? LEAN : {}), ...(raw.look === 'cinema' || raw.look?.cinema ? CINEMA : {}), ...(typeof raw.look === 'object' ? raw.look : {}) },
    win: raw.win ?? 'goal', hint: raw.hint ?? '', backdrop: raw.backdrop ?? (raw.models?.length ? 'clouds' : 'islands'), logic: raw.logic ?? null, view: raw.view ?? null, keys: {}, sound: raw.sound ?? false, next: raw.next ?? null, files: [], timer: raw.timer ?? true, seed: raw.seed, labels: raw.labels ?? {}, lang: raw.lang ?? 'zh', figures: { person: {}, ...(raw.figures ?? {}) },
    camera: { offset: [0, 4.5, 10], ...(raw.camera ?? {}) }, player: { ...PLAYER, ...(raw.player ?? {}) }, models: [], things: [], strips: within?.scene.strips ?? [], land: within?.scene.land ?? null, areas: null, track: null, online: null, map: raw.map ?? null, lights: [], effects: [], style: raw.style ?? null, moods: {},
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
  if (!['goal', 'all-coins', 'goal+all-coins', 'track', 'none'].includes(scene.win)) err('scene.win', 'use "goal", "all-coins", "goal+all-coins", "track" (all laps of "track" done) or "none".');
  keys(scene.camera, ['offset', 'orbit', 'fov', 'first', 'look', 'chase', 'dot'], 'scene.camera'); if (scene.camera.chase && scene.camera.first) err('scene.camera', 'use either "first" or "chase".'); if (![undefined, true, false].includes(scene.camera.chase)) err('scene.camera.chase', 'must be true or false; "offset" [aside, up, behind] says from where.'); if (scene.camera.look && !vec(scene.camera.look)) err('scene.camera.look', 'must be [x, y, z], the place a first person player looks at first.'); if (scene.camera.first) scene.camera.fov ??= 75;
  if (scene.next && (typeof scene.next !== 'string' || !/^[^\\/:]+\.json$/.test(scene.next))) err('scene.next', 'must be the name of the next level\'s .json file in the same folder.');
  const need = (f, where) => { const bad = glbName(f); if (bad) err(where, bad); else if (!scene.files.includes(f)) scene.files.push(f); };
  if (scene.camera.fov !== undefined && !(scene.camera.fov >= 15 && scene.camera.fov <= 110)) err('scene.camera.fov', 'must be degrees from 15 to 110.');
  for (const f of ['logic', 'view']) if (scene[f] && (typeof scene[f] !== 'string' || !/\.m?js$/.test(scene[f]) || /(^|[\\/])\.\.([\\/]|$)|^[\\/]|^\w:/.test(scene[f]))) err(`scene.${f}`, 'must be the name of a .js file next to the scene file.');
  for (const [name, k] of Object.entries(raw.keys ?? {})) { const l = [k].flat(); if (!/^[a-z]\w*$/i.test(name) || TAKEN.includes(name.toLowerCase())) err(`scene.keys.${name}`, `choose another name; not ${TAKEN.join(', ')}.`); else if (!l.length || !l.every((c) => typeof c === 'string' && /^(Key[A-Z]|Digit\d|Mouse[RM]?|Space|Tab|Enter|Shift(Left|Right)|Control(Left|Right)|[A-Z]\w+)$/.test(c))) err(`scene.keys.${name}`, 'must be key codes such as "KeyE", "Digit1", "ShiftLeft", "MouseR", or a list of them.'); else scene.keys[name] = l; }
  for (const k of Object.keys(scene.labels)) if (!['jump', 'action'].includes(k) && !scene.keys[k]) err(`scene.labels.${k}`, 'is no key; use jump, action or a name from scene.keys.');
  if (photo.test(scene.sky)) { if (inside(scene.sky)) scene.files.push(scene.sky); else err('scene.sky', 'the picture must be in the game folder.'); }
  else sky(scene.sky, 'scene.sky');
  if (raw.look !== undefined && !SETS.includes(raw.look) && (typeof raw.look !== 'object' || !raw.look)) err('scene.look', 'must be "light", "cinema" or an object.');
  keys(scene.look, Object.keys(LOOK), 'scene.look'); if (!(scene.look.view >= 30 && scene.look.view <= 4000)) err('scene.look.view', 'must be how many metres one can see, 30 to 4000 (260 without it).');
  if (scene.look.sun && !vec(scene.look.sun)) err('scene.look.sun', 'must be [x, y, z], the direction the light comes FROM.');
  if (scene.look.mirror && scene.look.mirror !== true && !vec(scene.look.mirror)) err('scene.look.mirror', 'must be [x, y, z], the place from which the surroundings are photographed for reflections, or true (above the start).'); if (scene.look.mirror === true) scene.look.mirror = [scene.player.at[0], scene.player.at[1] + 1.6, scene.player.at[2]];
  for (const k of ['gi', 'reflect', 'rays', 'blur', 'motion', 'flare', 'fringe', 'grain', 'vivid']) if (!(scene.look[k] >= 0 && scene.look[k] <= 3)) err(`scene.look.${k}`, 'must be an amount: 0 off, 1 normal, up to 3.'); if (!(Math.abs(scene.look.warm) <= 1)) err('scene.look.warm', 'must be from -1 (cold) to 1 (warm).'); if (scene.look.tone !== null && !TONES.includes(scene.look.tone)) err('scene.look.tone', `use ${TONES.join(', ')}.`);
  if (!BACKDROPS.includes(scene.backdrop)) err('scene.backdrop', `use ${BACKDROPS.join(', ')}.`);
  if (scene.look.sky) { const K = scene.look.sky; keys(K, ['horizon', 'away', 'zenith', 'light', 'clouds', 'power', 'up'], 'scene.look.sky'); for (const [k, v] of Object.entries(K)) if (k === 'power' ? !(v >= 0 && v <= 20) : k === 'clouds' ? !(Array.isArray(v) && v.length === 2 && v.every((c) => /^#[0-9a-f]{6}$/i.test(c))) : !/^#[0-9a-f]{6}$/i.test(v)) err(`scene.look.sky.${k}`, k === 'power' ? 'how strong the sun is, 0 to 20.' : k === 'clouds' ? 'two colours: [lit by the sun, in the shade].' : 'must be a colour like "#ffb27c".'); }
  style(scene.style, 'scene.style');
  scene.camera.behind = raw.camera?.chase && vec(raw.camera.offset) ? raw.camera.offset : [0, 2.3, scene.player.drive || raw.things?.some?.((t) => t?.kind === 'car') ? 6.2 : 4.6]; // where a chasing camera is: aside, up, behind
  if (!vec(scene.camera.offset)) err('scene.camera.offset', 'must be [x, y, z].');
  keys(scene.player, Object.keys(PLAYER), 'scene.player');
  const onLand = within?.ground || (raw.things ?? []).some?.((t) => t?.kind === 'land'), flat2 = (v) => onLand && Array.isArray(v) && v.length === 2 && v.every(Number.isFinite); if (!vec(scene.player.at) && !flat2(scene.player.at)) err('scene.player.at', 'must be [x, y, z] of the FEET.');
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
  const clipped = (x, where) => { if (!x.clips) return; if (!x.model) err(where, '"clips" (movements from other files) needs a "model".'); for (const f of [x.clips].flat()) need(f, `${where} "clips"`); };
  if (scene.player.model) need(scene.player.model, 'scene.player.model'); clipped(scene.player, 'scene.player'); for (const f of raw.assets ?? []) if (typeof f === 'string' && inside(f) && !/\.(glb|m?js|html)$/i.test(f)) { if (!scene.files.includes(f)) scene.files.push(f); } else need(f, 'scene.assets');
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
    if (m.at && !vec(m.at) && !flat2(m.at)) err(where, '"at" must be [x, y, z].');
    scene.models.push({ at: [0, 0, 0], yaw: 0, scale: 1, collider: 'auto', ...m });
  }
  // Ground with hills; at most one. Everything else may then stand on it: "at": [x, z].
  for (const [i, t] of (raw.things ?? []).entries()) if (t.kind === 'land' && !within) {
    const where = `things[${i}]${t.id ? ` "${t.id}"` : ''}`; keys(t, LAND, where); claim(t.id, where); if (scene.land) { err(where, 'there can be only one "land"; make it larger, or use boxes and models for the rest.'); continue; }
    const l = { at: [0, 0, 0], hills: 3, wave: 40, seed: 1, edge: 0, flat: [], blend: 9, cell: 1.5, skin: 'grass', friction: 0.8, ...t }; if (l.size === 'endless') { l.endless = true; l.size = [Infinity, Infinity]; if (l.edge) err(where, 'an endless land has no "edge".'); if (scene.backdrop === 'islands' && raw.backdrop === undefined) scene.backdrop = 'mountains'; } else if (!(Array.isArray(l.size) && l.size.length === 2 && l.size.every((n) => n >= 4 && n <= 4000))) { err(where, 'needs "size": [metres along x, metres along z], 4 to 4000, or "endless".'); continue; } if (!vec(l.at)) { err(where, '"at" must be [x, y, z] of its middle; y is the height it goes up and down around.'); continue; }
    if (!(l.hills >= 0)) err(where, '"hills" must be metres up and down, 0 = flat.'); for (const k of ['wave', 'blend', 'cell']) if (!(l[k] > 0)) err(where, `"${k}" must be metres, above 0.`); if (!Number.isInteger(l.seed)) err(where, '"seed" must be a whole number; another one gives other hills.'); if (!Number.isFinite(l.edge)) err(where, '"edge" must be metres: 15 = rises to a rim, -10 = falls away into the sea.'); if (!(Array.isArray(l.flat) && l.flat.every((f) => Array.isArray(f) && f.length >= 3 && f.every(Number.isFinite) && f[2] > 0))) { err(where, '"flat" must be level places: [[x, z, radius], ...], with a height as fourth number if wanted.'); continue; } if (!SKINS.includes(l.skin)) err(where, `unknown skin "${l.skin}".${near(String(l.skin), SKINS)}`); scene.land = l; if (raw.killY === undefined) scene.killY = Math.min(-12, l.at[1] - l.hills * 1.6 - 4);
  }
  // Areas: the squares in which an endless world comes and goes. A whole number of fields of the land.
  if (!within) { const v = scene.look.view; let size = raw.area ?? Math.max(48, Math.min(160, Math.round(v / 5.4 / 4) * 4)); if (!(size >= 16 && size <= 400)) { err('scene.area', 'must be metres, 16 to 400: the side of the squares that `area()` in logic.js fills.'); size = 48; } if (raw.area === undefined && !(v >= 30)) size = 48; if (scene.land?.endless && scene.land.cell > 0) scene.land.cell = size / Math.max(4, Math.min(160, Math.round(size / scene.land.cell))); scene.areas = { size }; }
  const hill = scene.land && !within && hills(scene.land), two = (v) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite), noLand = '[x, z] stands on the "land", but there is none: add one, or write [x, y, z].';
  // Strips: roads, rivers, kerbs, rails, lines. Read first, because other things may stand along them.
  const span = (t, where) => { for (const k of ['from', 'to', 'every']) if (t[k] !== undefined && !(t[k] >= (k === 'every' ? 0.05 : 0))) err(where, `"${k}" must be metres along the path.`); if (t.lift !== undefined && !Number.isFinite(t.lift)) err(where, '"lift" must be metres above the path.'); if (t.side !== undefined && ![t.side].flat().every(Number.isFinite)) err(where, '"side" must be metres to the right of the path, or a list: [-4, 4] is both sides.'); };
  for (let [i, t] of (raw.things ?? []).entries()) if (t.kind === 'strip' && !within) {
    const where = `things[${i}]${t.id ? ` "${t.id}"` : ''}`; keys(t, STRIP, where); claim(t.id, where); span(t, where); if (Array.isArray(t.path) && t.path.some(two)) { if (!hill) { err(where, noLand); continue; } t = { ...t, path: t.path.map((p) => (two(p) ? [p[0], +(hill(p[0], p[1]) + (t.water ? -0.6 : 0.1)).toFixed(3), p[1]] : p)) }; }
    if (!t.along === !t.path) { err(where, 'needs either "path": [[x, y, z], ...] or "along": the id of a strip that has one.'); continue; } if (t.path && !(Array.isArray(t.path) && t.path.length >= (t.loop ? 3 : 2) && t.path.every(vec) && t.path.every((p, k) => !k || p.some((v, a) => v !== t.path[k - 1][a])))) { err(where, '"path" must be places the strip runs through: [[x, y, z], ...], at least 2 (3 for a loop), no two neighbours equal.'); continue; }
    const s = { width: 4, thick: 0.3, loop: false, friction: 0.8, bounce: 0, hidden: false, solid: !t.water, ...t, color: [t.color ?? '#8fa3b8'].flat() }; for (const k of ['width', 'thick']) if (!(s[k] > 0)) err(where, `"${k}" must be a number above 0.`); if (s.color.length > 1 && !s.every) s.every = 1; if (s.dash && !(Array.isArray(s.dash) && s.dash.length === 2 && s.dash.every((n) => n > 0))) err(where, '"dash" must be [metres drawn, metres left out].');
    if (s.skin && !SKINS.includes(s.skin)) err(where, `unknown skin "${s.skin}".${near(String(s.skin), SKINS)}`); if (s.finish) finished(s.finish, where); if (s.picture) { const p = typeof s.picture === 'string' ? { color: s.picture } : s.picture; for (const k of ['color', 'normal', 'rough']) if (p[k]) pic(p[k], `${where}.picture.${k}`); } scene.strips.push(s);
  }
  for (const s of scene.strips) if (s.along && !scene.strips.some((o) => o.id === s.along && o.path)) err(`strip "${s.id}"`, `"along" must name a strip that has a "path".${near(String(s.along), scene.strips.filter((o) => o.path).map((o) => o.id))}`); else if (s.water && s.solid) err(`strip "${s.id}"`, 'water cannot be solid.');
  const list = [], hash = (n) => { let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let ground = null; try { ground = errors.length ? null : within ? within.ground : landOf(scene); } catch { /* the reason is in errors */ }
  /** How far the "at" of a thing is above the ground it stands on. */
  const up = (t) => (t.lift ?? 0) + (['decor', 'walker', 'effect', 'car'].includes(t.kind) ? 0 : t.box ? t.box[1] / 2 : t.sphere ?? (t.capsule ? t.capsule[1] / 2 : { coin: 0.9, goal: 1, checkpoint: 1, spring: 0.15 }[t.kind] ?? 0));
  /** The 8 m squares a strip may touch: of thousands of trees most are far from every road and need no exact look. */
  const beside = new Map(), by = (c, s, far, x, z) => { const k = `${s.id}|${far}`; let set = beside.get(k); if (!set) { beside.set(k, set = new Set()); const r = far + 1.5; for (let q = 0; q <= c.length + 2; q += 2) { const p = c.at(Math.min(q, c.length)).at; for (let i = Math.floor((p[0] - r) / 8); i <= (p[0] + r) / 8; i++) for (let j = Math.floor((p[2] - r) / 8); j <= (p[2] + r) / 8; j++) set.add(i * 65536 + j); } } return set.has(Math.floor(x / 8) * 65536 + Math.floor(z / 8)); };
  const on = within?.scene ?? scene, taken = (x, z, room) => scene.strips.some((s) => { if (!s.path || s.hidden) return false; try { const c0 = curveOf(on, s.id), b = c0.box, far = s.width / 2 + room; if (x < b[0] - far || x > b[2] + far || z < b[1] - far || z > b[3] + far || !within && !by(c0, s, far, x, z)) return false; const p = c0.near([x, 0, z].map((v, a) => (a === 1 ? s.path[0][1] : v))), c = c0.at(p.s).at; return Math.sqrt((c[0] - x) ** 2 + (c[2] - z) ** 2) < s.width / 2 + room; } catch { return false; } });
  if (two(raw.player?.at)) { if (ground) scene.player.at = [raw.player.at[0], +(ground.height(...raw.player.at) + 0.05).toFixed(3), raw.player.at[1]]; else if (!scene.land) err('scene.player.at', noLand); } for (const m of scene.models) if (two(m.at) && ground) m.at = [m.at[0], +ground.height(...m.at).toFixed(3), m.at[1]];
  for (let [i, t] of (raw.things ?? []).entries()) {
    const where = `things[${i}]${t.id ? ` "${t.id}"` : ''}`; if (within && (['strip', 'land'].includes(t.kind) || EXTRA[t.kind] && t.kind !== 'decor' || t.along !== undefined)) { err(where, `${t.along !== undefined ? '"along"' : `"${t.kind}"`} belongs in the scene file, not in an area: ${t.kind === 'light' ? 'decor "lamp" and "lantern" glow by themselves' : 'it is there for the whole world'}.`); continue; } if (t.kind === 'strip' || t.kind === 'land') continue; if (two(t.at)) { if (!ground) { if (!scene.land) err(where, noLand); continue; } const { lift, ...rest } = t; t = { ...rest, at: [t.at[0], +(ground.height(...t.at) + up(t)).toFixed(3), t.at[1]] }; }
    const r = t.repeat;
    if (t.scatter !== undefined) { // many of them, spread evenly but not in rows, beside roads and rivers and not on cliffs
      const box = t.in ?? within?.box ?? (scene.land?.endless ? null : scene.land && [scene.land.at[0] - scene.land.size[0] / 2, scene.land.at[2] - scene.land.size[1] / 2, scene.land.at[0] + scene.land.size[0] / 2, scene.land.at[2] + scene.land.size[1] / 2]); if (!(Number.isInteger(t.scatter) && t.scatter > 0 && t.scatter <= 5000)) { err(where, '"scatter" must be how many, 1 to 5000.'); continue; } if (!(Array.isArray(box) && box.length === 4 && box.every(Number.isFinite) && box[2] > box[0] && box[3] > box[1])) { err(where, '"in" must be [x from, z from, x to, z to]; without a "land", or on an endless one, it is needed. To fill an endless land use `area()` in logic.js.'); continue; } if (t.at || r || t.along) { err(where, '"scatter" chooses the places itself: leave out "at", "repeat" and "along".'); continue; } if (scene.land && !ground) continue;
      const one = { ...t }, w = box[2] - box[0], d = box[3] - box[1], side = Math.sqrt(w * d / t.scatter / 1.25), a = Math.max(1, Math.round(w / side)), b = Math.ceil(t.scatter * 1.25 / a), away = t.away ?? 1.5, seed = [...String(t.id)].reduce((q, c) => Math.imul(q, 31) + c.charCodeAt(0) | 0, 7), order = [...Array(a * b).keys()].sort((p, q) => hash(p + seed) - hash(q + seed)); for (const k of ROW) delete one[k]; let n = 0;
      for (const k of order) { if (n >= t.scatter) break; const x = box[0] + (k % a + 0.1 + 0.8 * hash(k * 5 + seed + 1)) * w / a, z = box[1] + (Math.floor(k / a) + 0.1 + 0.8 * hash(k * 5 + seed + 2)) * d / b, y = ground ? ground.height(x, z) : 0; if (ground && (!ground.inside(x, z) || Math.abs(ground.height(x + 0.7, z) - ground.height(x - 0.7, z)) + Math.abs(ground.height(x, z + 0.7) - ground.height(x, z - 0.7)) > 1.5) || taken(x, z, away) || (scene.player.at[0] - x) ** 2 + (scene.player.at[2] - z) ** 2 < 4) continue;
        list.push([where, { ...one, id: `${t.id}.${n}`, at: [x, y + up(t), z].map((v) => +v.toFixed(3)), ...(EXTRA[t.kind] ? {} : { yaw: +(hash(k * 5 + seed + 3) * 360).toFixed(1) }), ...(t.kind === 'decor' ? { scale: +((t.scale ?? 1) * (0.75 + 0.5 * hash(k * 5 + seed + 4))).toFixed(3) } : {}), ...(Array.isArray(t.color) ? { color: t.color[n % t.color.length] } : {}) }]); n++; }
      continue;
    }
    if (t.along !== undefined) { // a row of things along a strip: they stand on it, face along it, and on the left they look the other way
      if (!scene.strips.some((o) => o.id === t.along)) { err(where, `"along" must name a strip.${near(String(t.along), scene.strips.map((o) => o.id))}`); continue; } const was = errors.length, solo = Number.isFinite(t.at); span(t, where); if (t.at !== undefined && !solo || r) err(where, 'with "along", "at" is one number: metres from the start, for a single thing. Without it a row begins, and "side" and "lift" move it.'); if (t.spread !== undefined && !(t.spread >= 0)) err(where, '"spread" must be metres.'); if (errors.length > was) continue; let c = null; try { c = curveOf(scene, t.along); } catch { continue; }
      const one = { ...t }, from = solo ? t.at : t.from ?? 0, to = solo ? t.at : Math.min(c.length, t.to ?? c.length), every = t.every ?? 5, ring = !solo && c.loop && t.from === undefined && t.to === undefined, count = ring ? Math.max(1, Math.round(c.length / every)) : Math.floor((to - from) / every + 1e-6) + 1, sides = [t.side ?? 0].flat(), spread = t.spread ?? 0; for (const k of ROW) delete one[k]; if (count * sides.length > 2000) { err(where, `would be ${count * sides.length} things (at most 2000); a larger "every" makes fewer.`); continue; }
      const top = up(t), half = Math.max(...scene.strips.filter((o) => o.id === t.along || o.along === t.along).flatMap((o) => [o.side ?? 0].flat().map((x) => Math.abs(x) + o.width / 2))), own = scene.strips.find((o) => o.id === t.along); let n = 0;
      for (let k = 0; k < count; k++) for (const side of sides) { const j = (q) => (hash(n * 3 + q) - 0.5) * 2 * spread, p = c.at(from + k * (ring ? c.length / count : every) + j(0), side + j(1), top), turn = EXTRA[t.kind] && !EXTRA[t.kind].includes('yaw') ? {} : { yaw: +(p.yaw + (side < 0 && t.kind !== 'car' ? 180 : 0) + (t.yaw ?? 0) + (spread && t.yaw === undefined && t.kind === 'decor' ? hash(n * 3 + 2) * 360 : 0)).toFixed(2) }; if (Math.abs(side) > half && taken(p.at[0], p.at[2], own.along ? 0 : 0.8)) { n++; continue; } /* another bend of the road runs there */ if (ground && Math.abs(side) > half + 0.6) p.at[1] = ground.height(p.at[0], p.at[2]) + top; list.push([where, { ...one, ...turn, id: solo && sides.length === 1 ? t.id : `${t.id}.${n}`, at: p.at.map((v) => +v.toFixed(4)), ...(t.kind === 'car' ? { side } : {}), ...(Array.isArray(t.color) ? { color: t.color[k % t.color.length] } : {}) }]); n++; }
      continue;
    }
    if (!r) { list.push([where, Array.isArray(t.color) ? { ...t, color: t.color[0] } : t]); continue; }
    if (!vec(r.count) || !vec(r.step) || !vec(t.at) || r.count.some((n) => n < 1 || n > 200) || r.count[0] * r.count[1] * r.count[2] > 2000) { err(where, '"repeat" needs "count": [nx, ny, nz] and "step": [dx, dy, dz] (at most 2000 copies); "at" is the first copy.'); continue; }
    const { repeat, ...one } = t; let n = 0; const row = r.count[0] * r.count[1] * r.count[2], link = (i, at) => { const all = [t.join].flat().filter(Boolean).flatMap((j) => { if (j.to !== 'before') return [j]; const { ends = [], ...o } = j, ya = -(t.yaw ?? 0) * Math.PI / 180, S = [r.step[0] * Math.cos(ya) + r.step[2] * Math.sin(ya), r.step[1], r.step[2] * Math.cos(ya) - r.step[0] * Math.sin(ya)], half = S.map((v) => v / 2), flat = [-S[2], 0, S[0]], first = { ...o, axis: o.axis ?? (Math.hypot(...flat) ? flat : [0, 0, 1]), at: o.at ?? half.map((v) => -v) }; return [...(i ? [{ ...first, to: `${t.id}.${i - 1}` }] : ends[0] ? [{ ...first, to: ends[0] }] : []), ...(i === row - 1 && ends[1] ? [{ ...first, at: first.at.map((v) => -v), to: ends[1] }] : [])]; }); return all.length ? { join: all } : { join: undefined }; };
    for (let y = 0; y < r.count[1]; y++) for (let x = 0; x < r.count[0]; x++) for (let z = 0; z < r.count[2]; z++) { const k = [x, y, z]; list.push([where, { ...one, id: `${t.id}.${n}`, at: t.at.map((v, a) => +(v + k[a] * r.step[a]).toFixed(4)), color: Array.isArray(t.color) ? t.color[(x + y + z) % t.color.length] : t.color }]); if (t.color === undefined) delete list.at(-1)[1].color; if (t.join) { const o = list.at(-1)[1]; Object.assign(o, link(n)); if (!o.join) delete o.join; } n++; }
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
      for (const k of ['height', 'radius', 'speed']) if (!(x[k] > 0)) err(where, `"${k}" must be a number above 0.`); if (x.height < x.radius * 2) err(where, `"height" must be at least 2 x radius (${x.radius * 2}).`); if (x.model) need(x.model, `${where} "model"`); clipped(x, where); known(x.figure, `${where} "figure"`);
      if (x.path && !(Array.isArray(x.path) && x.path.every(vec))) err(where, '"path" must be a list of places [[x, y, z], ...] to walk to in turn, for ever.');
      scene.things.push({ ...x, file: x.model ?? null, model: undefined, mass: 0, friction: 0, bounce: 0, hidden: false, capsule: [x.radius, x.height], at: [x.at[0], x.at[1] + x.height / 2, x.at[2]] }); continue;
    }
    if (t.kind === 'car') { // `at` is the ground under its middle
      keys(t, CAR, where); claim(t.id, where); if (!vec(t.at)) { err(where, 'needs "at": [x, y, z] of the GROUND under its middle (or "along" a strip).'); continue; } const body = t.body ?? 'sport'; if (!CARS[body]) { err(where, `unknown "body" "${body}".${near(String(body), Object.keys(CARS))} There is ${Object.keys(CARS).join(', ')}; or give a "model".`); continue; }
      const x = { yaw: 0, color: null, finish: 'carpaint', speed: 30, power: 9, grip: 1, mass: 1200, turn: 0, side: 0, ...t, body }, size = t.size ?? CARS[body]; if (!vec(size) || !size.every((v) => v > 0.3)) { err(where, '"size" must be [width, height, length].'); continue; } for (const k of ['speed', 'power', 'grip', 'mass']) if (!(x[k] > 0)) err(where, `"${k}" must be a number above 0.`); finished(x.finish, where); if (x.model) need(x.model, `${where} "model"`);
      if (x.follow !== undefined && !given.includes(x.follow) && !scene.strips.some((s) => s.id === x.follow)) err(where, `"follow" must name a strip.${near(String(x.follow), scene.strips.map((s) => s.id))}`); if (t.color === undefined) x.color = ['#c8202c', '#1f6fd6', '#f2b320', '#e9ecef', '#1f9d63', '#7a4fd0', '#ef7a22', '#22252b'][Math.floor(hash([...String(t.id)].reduce((q, c) => Math.imul(q, 31) + c.charCodeAt(0) | 0, 7)) * 8)];
      scene.things.push({ ...x, form: body, file: x.model ?? null, model: undefined, friction: 0.12, bounce: 0.1, hidden: false, box: size, at: [x.at[0], x.at[1] + size[1] / 2, x.at[2]] }); continue;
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
    if (t.solid !== undefined && kind !== 'decor') err(where, '"solid" is for decor; other things are solid by themselves (kind "trigger" is not).'); else if (t.solid && !BODY[t.model] && DECOR.includes(t.model)) err(where, `"solid" works for ${Object.keys(BODY).join(', ')}. Put a "hidden" box there instead.`);
    if (kind === 'decor' && !DECOR.includes(t.model)) err(where, `decor needs "model": ${DECOR.join(', ')}.${t.model ? ` "${t.model}" is none of them.${near(String(t.model), DECOR)}` : ''}`);
    if (!thing.box && !thing.sphere && !thing.capsule) err(where, 'needs a shape: "box": [w, h, d], "sphere": radius or "capsule": [radius, height].');
    if (thing.box && !(vec(thing.box) && thing.box.every((n) => n > 0))) err(where, '"box" must be [width, height, depth], all above 0 (full sizes, not halves).');
    if (thing.join !== undefined) { thing.join = [thing.join].flat(); if (!thing.mass) err(where, '"join" is for things with "mass".'); for (const j of thing.join) { const w = wrongJoin(j) ?? (j.to === 'before' ? '"to": "before" is for things made by "repeat".' : null); if (w) err(`${where}.join`, w); } }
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
  if (scene.player.drive && !scene.things.some((t) => t.kind === 'car' && t.id === scene.player.drive)) err('scene.player.drive', `must name a car.${near(String(scene.player.drive), scene.things.filter((t) => t.kind === 'car').map((t) => t.id))}`);
  if (raw.track !== undefined) { const k = typeof raw.track === 'string' ? { path: raw.track } : raw.track ?? {}; keys(k, ['path', 'laps'], 'scene.track'); if (!scene.strips.some((s) => s.id === k.path)) err('scene.track', `must name a strip: "track": "road" or { "path": "road", "laps": 3 }.${near(String(k.path), scene.strips.map((s) => s.id))}`); else if (k.laps !== undefined && !(Number.isInteger(k.laps) && k.laps > 0)) err('scene.track.laps', 'must be a whole number above 0.'); else scene.track = { laps: 3, ...k }; } if (scene.win === 'track' && !raw.track) err('scene.win', '"track" needs "track": { "path": the id of a strip, "laps": 3 }.');
  if (raw.online !== undefined) { const o = typeof raw.online === 'number' ? { players: raw.online } : raw.online ?? {}; keys(o, ['players', 'teams', 'colors', 'figure', 'model', 'speed', 'server'], 'scene.online'); const n = o.players ?? 8; if (!(Number.isInteger(n) && n > 0 && n <= 200)) err('scene.online.players', 'must be a whole number from 1 to 200.'); for (const [k, v] of Object.entries(o.teams ?? {})) if (!vec(v)) err(`scene.online.teams.${k}`, 'must be the place [x, y, z] where this team starts (feet).'); if (o.speed !== undefined && !(o.speed > 0)) err('scene.online.speed', 'must be the highest speed of a player, m/s.'); if (o.server !== undefined && !/^wss?:\/\//.test(o.server)) err('scene.online.server', 'must look like "wss://example.com/play".'); if (o.model) need(o.model, 'scene.online.model'); known(o.figure, 'scene.online.figure'); if (raw.area !== undefined || raw.land?.size === 'endless') err('scene.online', 'does not work with worlds without an end yet.'); scene.online = { ...o, players: n }; }
  if (scene.map !== null) { if (scene.map === true) scene.map = {}; if (typeof scene.map !== 'object') err('scene.map', 'must be true or { "size": metres shown across, "turn": true }.'); else { keys(scene.map, ['size', 'turn', 'show'], 'scene.map'); if (scene.map.size !== undefined && !(scene.map.size > 5)) err('scene.map.size', 'must be metres shown across, above 5; without it the whole level is shown.'); if (scene.map.show && !(Array.isArray(scene.map.show) && scene.map.show.every((x) => typeof x === 'string'))) err('scene.map.show', 'must be a list of kinds or ids to mark: ["coin", "foe"].'); } }
  scene.decor = scene.things.filter((t) => t.kind === 'decor'); scene.things = scene.things.filter((t) => t.kind !== 'decor');
  return { scene, errors: [...new Set(errors)] }; // a wrong word in a row of 5000 is one mistake
}
