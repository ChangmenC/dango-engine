# dango: a small 3D browser game engine driven by text

A game is one `scene.json` (plus optional `logic.js`). Built in, do not write them: rendering, light, sky, sea, clouds, physics (Rapier), animated player, camera, HUD (coin counter, timer, win panel, key hints), effects, restart (R), action key (F or mouse). Units: metres, seconds, Y up. Right = +x, towards the camera = +z. The camera looks from +z, so put scenery behind the path (negative z).

## Which way
- Fast and cheap (a playable game, many levels, a prototype; also when nothing is said): build from the engine's parts below. Fewest tokens, good picture.
- Picture first (one place that must look its very best, a certain style of building, a showpiece): `dango own scene.json` prints one page, then write what is seen in plain Three.js in view.js; the engine still does walking, collision, light, sky, test and pack. Costs about as much as writing it without the engine. Read that page only: not the other topics, not the engine's sources.
- Both: engine parts for the surroundings, own code for the thing one looks at. Say in one sentence which way you took and that the other exists.
- The presets are a floor, not a limit: every value of light, air, colour and style can be set (`MOOD.md`), and view.js is plain Three.js. People do not know that they can ask, so end the first version with one sentence to your user, about what they see, e.g. "The evening is soft and misty now; I can make it crisp, golden, night, rainy or drawn in ink, just say what you like."

## Loop
Run from this folder: `node dango.js <command> <scene.json>`
1. `check` finds mistakes and says how to fix them. 2. `play scene "right 60; right+jump 20; wait 30"` runs the level without a browser, prints events, stops when won. 3. `shot scene out.png "right 60 | right+jump 40 | right 90" [--labels]` puts up to 9 moments of one run on a single sheet (cheaper than separate pictures) and reports brightness; `--full` for one large picture. `--full` writes one 1280 wide file per moment. Before you finish, look once at `--full`: small pictures hide flaws, and quality is never traded for tokens; `--labels` writes ids on things.
Keys: right left forward back jump action wait, joined with `+`, then a number of frames (60 = 1 s); `restart` = R. `--bot bot.js` (`play`, `shot`): `export default (sim) => 'forward+left'` decides the keys of every frame, for long runs that steps cannot describe.
`play` options: `--trace 30` (state every 30 frames), `--ask "near player 5"` (12 nearest), `"under player"`, `"where crate1"`, `"ray 0,5,0 0,-1,0"`, `"vars"` (logic state). Also `describe` (sizes, tops, jump range) and `perf` (`--why`: what each feature costs and how to cut it).
Keep what works: `test scene "bridge: right until x > 8 max 300 => deaths == 0 && coins >= 1" --keep`; then `test scene` after every change plays all of them and prints only failures. `roam scene`: a player who tries everything finds traps, holes, unreachable coins, crashes, slowdowns. `how health bar`: the lines of the manual about something; ask it before guessing or reading a whole topic.

## scene.json
```json
{ "name": "Demo", "sky": "day", "backdrop": "islands", "win": "goal", "killY": -9, "hint": "",
  "player": { "at": [-3, 0.1, 0] },
  "things": [
    { "id": "start", "box": [12, 1, 7], "at": [0, -0.5, 0], "skin": "grass" },
    { "id": "ferry", "box": [3.4, 0.4, 3.4], "at": [8, -0.2, 0], "move": { "to": [4, 0, 0], "seconds": 5 } },
    { "id": "mid", "box": [14, 1, 7], "at": [21, -0.5, 0], "skin": "grass" },
    { "id": "coin", "kind": "coin", "at": [0, 1, 0], "repeat": { "count": [3, 1, 1], "step": [1.4, 0, 0] } },
    { "id": "save", "kind": "checkpoint", "at": [16, 1, 0] },
    { "id": "spikes", "kind": "hazard", "box": [1.6, 0.5, 7], "at": [20, 0.25, 0] },
    { "id": "sign", "kind": "decor", "model": "sign", "at": [3, 0, -2] },
    { "id": "end", "kind": "goal", "at": [26, 1, 0] } ] }
```
- `at` is the CENTER of a thing; for the player it is the FEET, for decor the spot on the ground. Shapes: `box` [w,h,d] full sizes, `sphere` radius, `capsule` [radius, height].
- `kind`: solid (default), coin (star coin), goal (star and gate, 4 m wide), hazard (fills its box with spikes; back to checkpoint), checkpoint (flag; default box 1x2x1, make it as deep as the path), spring (`power` = launch speed; 17 = 6 m up), trigger (invisible, for logic), decor. Hazards fit any box; keep the others near their default size (coin and spring may be scaled).
- `skin` for boxes: grass (floating island with rock below, plants and a row of trees along the back edge are added by itself; the rock has no collision, so close a gap the player could walk into with a `hidden` box; `"dress": false` for bare grass), planks (default for things that move), crate, stone (slabs), tiles (light checkered floor), asphalt, brick, wood, plaster, concrete, metal, roof (roof tiles), cobble, dirt, sand, tatami, snow, glass, building (house front, windows lit at night), plain (default, uses `color`). `color` tints the ones from asphalt on. `glow` (try 3) makes a plain thing shine.
- decor `model`: tree and pine (toy look), oak (real leaves, 4 m; `color` "#c8502e" = autumn), bush, rock, flower, sign, crate, island (small, for the distance), lamp (street lamp), lantern (paper; `at` is its hook), bench, plant, cabin, with `scale` and `yaw`. Lets you walk through; `"solid": true` gives it a body (not cabin, island, flower, lantern: use a `hidden` box). lamp and lantern give light.
- `repeat` makes copies `id.0`, `id.1`... `color` may then be a list, used in turn.
- `mass` > 0 makes a thing movable. `move.seconds` is the time there AND back; it starts at `at` when `phase` is 0, slows down softly at both ends, and carries the player and crates. Other fields: yaw (degrees), friction, bounce, hidden.
- `"lang": "en"`: the engine's own words on the screen (default Chinese); any other language: `{ "code": "ja", "won": "クリア" }`, a wrong key lists all words.
- `hint`: one line at the bottom of the screen; it replaces the built-in key list, so name the keys in it.
- `win`: goal, all-coins, goal+all-coins, none (all-coins: those of the level; a coin spawned while playing is a bonus, one spawned again with the id of a level coin counts as it; one the rules take away is not taken off the goal). `backdrop`: islands (sea, clouds, far islands), sea, clouds, mountains, city, none; default islands, or clouds when a model is loaded. `sky`: day, dawn, sunset, dusk, night, city (night above neon), overcast, storm, snow or "#hex".
- The player returns to the start or checkpoint when the FEET go below `killY` (default -12; the sea lies just above it).
- Defaults: speed 6, jump 9 (1.8 m high, 4.9 m far), gravity -22, `camera` { offset [0, 4.5, 10] }, `look` { exposure 1, bloom 1, ao true, sun [-9, 15, 9], ambient 1 (light without direction; lower it indoors), clouds 0 to 1 (default fits the sky), contrast 1 }. They already look good; change them only for a reason. What stands between the camera and the player turns into a dotted see-through hole: that is intended.

Enemies and people that find their way (kind "walker"), own characters made of parts (`figures`) or animated .glb, things held in first person, first person, turning camera, own keys, health bars, speech bubbles, knock back, sound and music, more levels, saved progress, own Three.js drawing: `dango more` prints how. Something the engine has no word for (vehicles, joints, own shaders or post-processing, Three.js code from elsewhere) is written in plain Three.js/Rapier: `dango three`. Read it before writing any of these yourself.

A rich picture costs only data: relief skins (stone, plaster, brick, roof, wood) instead of plain, oak trees, lanterns near the places that matter, sky dusk/sunset/night with weather, roofs and rims on walls, things of three sizes. Judge the first `--full` picture like an art director and improve what is empty, flat or toy-like.

Hills, roads and race tracks, rivers, kerbs, fences, rows of things along a path, forests of thousands of trees: one line each; worlds without an end, made square by square as one goes: `dango land`. Cars to drive, traffic and rivals, laps and places, a camera that follows from behind (on foot too), a small map: `dango cars`.

Weather, wet ground, lamps, spotlights, neon signs, posters and own textures, 24 materials by one word (car paint, glass, gold, marble, lava...), reflections, bounced light, depth of field (`"look": "cinema"`), fire/smoke/portal/sunbeams, art styles (toon, ink, pixel...), changing sky, weather, style or the colour of a thing live while the game runs (`sim.mood`, `sim.paint`), light and simulations worked out by Blender: `dango mood` prints how. Read it when the game wants any of these; do not build them yourself.

## logic.js (only for rules the kinds do not cover; set `"logic": "logic.js"`)
```js
export function start(sim) { sim.state.vars.hits = 0; } // keep all state in sim.state.vars, restart resets it
export function tick(sim, input) { // 60 times per second; chance: sim.rnd(from, to), sim.pick(list), never Math.random or Date (Math.sin etc. are fine; Math.pow instead of `**`). May import other files
  // sim.pressed: true only on the frame the action key goes down. sim.state.frame, sim.state.facing [x, z] (unit length)
  // const id = sim.spawn({ sphere: 0.3, at: [0,2,0], mass: 8, color: '#345', velocity: [20,2,0] }); sim.despawn(id)
  // sim.ids('wall') -> ['wall.0', ...] made by repeat; sim.position(id) -> [x,y,z], null if gone
  // sim.player.feet/velocity/ground, sim.player.teleport([x,y,z]), sim.player.die('reason') (counts and respawns)
  // sim.state.hud = 'progress text next to the coins'; sim.win(); sim.emit(type, id); sim.events; sim.ray(from, dir, max) -> { id, distance, at, normal } or null; sim.mark('hole', hit): marks on surfaces
  // sim.ask('Buy?', ['Yes', 'No'], (i) => ...): talk, choice, shop, bag; sim.shake/freeze/slow/rumble: hits that feel (dango how ask, dango how shake)
}
```

## Models from Blender, Maya, 3ds Max, C4D...
`"models": [{ "id": "isl", "file": "island.glb", "at": [0,0,0], "yaw": 0, "scale": 1 }]`. The file must be in the game folder. Convert with `dango import model.blend out.glb` (also fbx bvh obj stl ply usd gltf). A compressed .glb from the web (Draco, meshopt, KTX2): `dango import small.glb plain.glb` unpacks it. What each object is comes from, in order:
1. custom properties: `collider` mesh|hull|box|none, `kind`, `mass`, `power`, `hidden`; 2. Blender rigid body settings (.blend only);
3. the object name, which works in every program: `-col -hull -box -nocol -water -rigid -colonly -convcolonly -coin -goal -hazard -spring -checkpoint`, or in front of it `COL_ UCX_ UBX_` (invisible collision shapes); 4. otherwise the exact mesh.
Part ids are `model/objectName`.

Tuning with the person (needs the `debug` folder): `dango knobs scene.json crate.box player.jump weather.rain sky style` puts those sliders into the game (they press F2); `dango notes scene.json` prints what they set or wrote.

Finished: `dango pack scene.json game.html` makes one file that plays with a double click and on phones, without debug code.
