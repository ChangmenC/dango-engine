# dango more: people, own characters, first person, keys, sound, levels, own drawing

## People and enemies: `"kind": "walker"`
`{ "id": "foe", "kind": "walker", "at": [9,0,-4], "color": "#d64545", "speed": 3 }`. `at` = FEET. Also `height` 1.5, `radius` 0.35, `yaw`, `repeat`, `model` "wolf.glb" (its clips Idle, Walk, Run, Jump are found by name; `turn` degrees if it walks sideways), `harm` true (touching it = back to the checkpoint), `path` [[x,y,z],...] (walks there in turn for ever, no logic needed).
`figure` "person" or an own one (below; default is a toy robot). Drawn, animated, instanced (200 at once cost about 3 ms; far ones are drawn simply, those out of sight not at all), find the way around walls and hazards, climb 0.35 m steps, fall. They pass through each other and the player softly: distance is your rule. In logic.js:
- `sim.walk(id, 'player' | id | [x,y,z] | null, { speed, stop })` once is enough, it keeps following; stop = distance to keep. Event `arrived`. Several with the same goal stand around it; a crowd with one goal works out the way once. `stuck` is emitted when somebody finds no way after four tries.
- `sim.near('player', 3, 'walker')` ids, nearest first; measured from feet to feet (things: their center). `sim.path(from, to)` corners or null. `sim.push(id or 'player', [vx,vy,vz])` knock back, dash.
- `sim.act(id, 'Attack')` plays a clip once. `sim.bar(id, 0.6)` health bar, null removes. `sim.say('text', id)` bubble, without id in the middle of the screen. `sim.state.bars = { HP: [80, 100] }` bars of the player.
- `sim.remove(id)`: falls over, gone after 0.9 s (a clip called Death is used if the model has one); one that was spawned is forgotten 2 s later and its id is free again. `sim.spawn({ kind: 'walker', at, ... })`, `sim.despawn(id)` at once. A model used only by spawn must be in `"assets": ["wolf.glb"]`.

## Own people without a modelling program: `"figures"`
`"figure": "person"` on a walker or on `player` draws a real human shape in clothes (`color`) instead of the toy robot. Own ones at the top of scene.json:
```json
"figures": { "ronin": { "cloth": "own", "legs": "#1d1b22", "skin": "#e3b18f", "hair": "none", "boots": "#222", "stance": "ready", "parts": [
  { "on": "head", "cone": [0.34, 0.2], "at": [0, 1.8, 0], "color": "#b08d52" },
  { "on": "hips", "cylinder": [0.19, 0.3, 0.5], "at": [0, 0.78, 0] },
  { "on": "handR", "box": [0.02, 0.05, 1], "at": [-0.25, 0.8, 0.5], "color": "#e8eef5", "metal": true } ] } }
```
"own" or no `color` = the colour of the walker. `at` is measured on a person 1.75 m tall who stands with hanging arms, feet at 0, looking to +z, right hand at [-0.25, 0.8, 0]. `on`: hips torso head armL armR handL handR legL legR footL footR (handX = forearm, footX = lower leg). Shapes: box [w,h,d], sphere r, capsule [r,h], cylinder [top,bottom,h], cone [r,h], torus [r,thick] (lies flat; upright ring: rot [90,0,0]); also rot [x,y,z] degrees, scale, round, rough, metal, glow (3), `mirror` true (same on the other side). `"body": false`: only your parts (robot, monster). `stance`: ready (holds something), aim (both arms forward). Walking, running, jumping, breathing, falling are built in; `sim.act(id, ...)`: attack, shoot, cast, hit, wave. Any number costs about 11 draw calls per figure kind. 8 to 15 parts make a character; use `"height": 1.75`.
First person: `"player": { "hold": [ { "box": [0.06,0.1,0.5], "at": [0.22,-0.2,-0.6], "metal": true }, ... ] }` is what the hands hold, measured from the eye (x right, -z forward; same shapes, build a sleeve and a hand too). Sways, sinks, `sim.act('player', 'shoot')` recoils, `'attack'` swings. In view.js `hand.at(x, y, z)` = that place in the world (muzzle).

## Player
`"player": { "model": "hero.glb", "turn": 0 }` or `"color": "#4f8df5"` for the built-in one. `height` 1.5 (eyes at 88 %; first person looks better with 1.9).
`"camera"`: `"orbit": true` right mouse button, Q/E or swipe turns the view; `"fov": 50`; `"first": true, "look": [x,y,z]` first person with mouse look and a dot, starts looking at that place. `sim.aim` direction, `sim.eye` place, `sim.look(50)` -> { id, distance } of what is aimed at. In `play`/`shot`: `"look foe.0; action 1; forward 30"` (look also takes x,y,z; forward then means towards it).

`"walk": false`: no built-in walking, gravity or walls; the player goes only where logic.js puts it (`sim.player.velocity = [..]` each frame, or teleport): ships, planes, board games (cars: `dango cars`). `"hidden": true`: not drawn.

## Rules
- Chance: `sim.rnd(from, to)`, `sim.pick(list)`. Players get other numbers in every game, tests always the same; `"seed": 7` in the scene: the same for everybody.
- `input` in tick/before: `{ x: -1..1 (right +), z: -1..1 (forward is -1), jump, action, <own keys> }`, always complete.
- `"keys": { "dash": "ShiftLeft", "bag": ["KeyB", "Digit1"] }`: `sim.tapped('dash')` true for one frame, `input.dash` while held, buttons on phones, usable in `play "dash 1"`. Free: all but WASD, arrows, Space, F, R, P (pause), M - = (sound), Q/E with orbit; naming one of them as your own key takes it over. Controllers work by themselves: stick, A jump, X or right trigger action, right stick view, own keys on B Y RB LB LT in their order.
- `export function before(sim, input)` runs before the step and may return a changed input. `export function hash(sim, put)` adds your numbers to the hash.
- `sim.lose('text')`, `sim.win('text')` end the run; the text (optional) is shown on the panel instead of time and coins. `"timer": false` hides the clock. `"labels": { "action": "开火", "dash": "冲刺" }` names the phone buttons. `"next": "level2.json"`: Space goes on after a win (the last level may name the first one); `pack` puts all levels into the one file. The packed page runs the same code as `shot`; to try the file itself: `dango open game.html`, then `dango play "key KeyW 60"` (real keys, picture). Its `.dango` folder may be deleted afterwards. `sim.save` is an object that survives restarts, levels and closing the page (best score, unlocks).
- `"sound": true`: made-up sounds for the built-in events and weather, M mutes, - and = change the volume. A sound of a thing (`sim.emit('hit', id)` or `{ at: [x,y,z] }`) is heard from its place. `"volume": 0.8, "musicVolume": 0.5` balance them. Own ones by event name, also those of `sim.emit('hit')`: `"sound": { "hit": { "wave": "noise", "from": 900, "to": 200, "time": 0.12 }, "coin": "coin.mp3", "music": "song.mp3" }` (music loops; computed: `wave` sine, triangle, sawtooth, noise, `from`/`to` Hz or `notes` [523, 659] with `step` seconds between them, `time`, `gain` 0.4). Built-in names: jump, landed, coin, spring, checkpoint, died, won, lost, action.
- `"models": [{ ..., "play": true }]` runs the clips inside a scenery model (or one by name).

## Own drawing: `"view": "view.js"` (renderer, post-processing, physics world, own shaders, pasted Three.js code: `dango three`)
```js
// view.js, may also import 'three/tsl', 'three/addons/...'
export function start(ctx) { const { THREE, stage, camera, scene, art, puffs, toast, screen } = ctx; // ctx.sim: always ask ctx, a restart makes a new one
  return { hero: true /* false hides the built-in player */, tick({ dt, clock, k, events }) {}, restart() {} };
}
```
`stage` is the THREE.Scene, `scene` the level data. view.js may import other files. `k`: how far this picture is between the last two steps, 0 to 1; draw things that logic.js moves at `old + (now - old) * k`, or they stutter on fast screens (keep the old place in vars). `shot` runs the view through all its moments. `dt` is 0 when a picture is only drawn again; animate with `clock`, never with performance.now. `art.hero(stage, color)` makes one more figure; `puffs.burst` takes `{ size: 0.08, sp: 3, up: 3, life: 0.7 }` as last argument.
`events`: those of this frame, `{ type, id, ... }`: the built-in ones and your `sim.emit('hit', id, { any: 1 })`. Only draws; rules stay in logic.js (which may `import` other files; levels can share one). Use `ctx.sim` (not a copy: restart makes a new one). `puffs.dust(x, y, z, size, color)` = soft smoke, `puffs.flash(x, y, z, size, color)` a star of light for one moment (muzzle, hit, spell). `screen([x,y,z])` -> [px, py] or null for HTML labels. `model('id')` = a model of the scene as a Three.js object, to move or change by hand (do not search the stage for it: copies are drawn together). `puffs.burst(x, y, z, 12, ['#fff'])`.
