# dango more: people, own characters, first person, keys, sound, levels, own drawing

## People and enemies: `"kind": "walker"`
`{ "id": "foe", "kind": "walker", "at": [9,0,-4], "color": "#d64545", "speed": 3 }`. `at` = FEET. Also `height` 1.5, `radius` 0.35, `yaw`, `repeat`, `model` "wolf.glb" (its clips Idle, Walk, Run, Jump are found by name; `turn` degrees if it walks sideways), `harm` true (touching it = back to the checkpoint), `path` [[x,y,z],...] (walks there in turn for ever, no logic needed).
Drawn, animated, instanced (100 cost about 3 ms), find the way around walls and hazards, climb 0.35 m steps, fall. They pass through each other and the player softly: distance is your rule. In logic.js:
- `sim.walk(id, 'player' | id | [x,y,z] | null, { speed, stop })` once is enough, it keeps following; stop = distance to keep. Event `arrived`.
- `sim.near('player', 3, 'walker')` ids, nearest first; measured from feet to feet (things: their center). `sim.path(from, to)` corners or null. `sim.push(id or 'player', [vx,vy,vz])` knock back, dash.
- `sim.act(id, 'Attack')` plays a clip once. `sim.bar(id, 0.6)` health bar, null removes. `sim.say('text', id)` bubble, without id in the middle of the screen. `sim.state.bars = { HP: [80, 100] }` bars of the player.
- `sim.remove(id)`: falls over, gone after 0.9 s (a clip called Death is used if the model has one). `sim.spawn({ kind: 'walker', at, ... })`, `sim.despawn(id)` at once. A model used only by spawn must be in `"assets": ["wolf.glb"]`.

## Player
`"player": { "model": "hero.glb", "turn": 0 }` or `"color": "#4f8df5"` for the built-in one. `height` 1.5 (eyes at 88 %; first person looks better with 1.9).
`"camera"`: `"orbit": true` right mouse button, Q/E or swipe turns the view; `"fov": 50`; `"first": true, "look": [x,y,z]` first person with mouse look and a dot, starts looking at that place. `sim.aim` direction, `sim.eye` place, `sim.look(50)` -> { id, distance } of what is aimed at. In `play`/`shot`: `"look foe.0; action 1; forward 30"` (look also takes x,y,z; forward then means towards it).

## Rules
- `input` in tick/before: `{ x: -1..1 (right +), z: -1..1 (forward is -1), jump, action, <own keys> }`.
- `"keys": { "dash": "ShiftLeft", "bag": ["KeyB", "Digit1"] }`: `sim.tapped('dash')` true for one frame, `input.dash` while held, buttons on phones, usable in `play "dash 1"`. Free: all but WASD, arrows, Space, F, R, Q/E with orbit.
- `export function before(sim, input)` runs before the step and may return a changed input. `export function hash(sim, put)` adds your numbers to the hash.
- `sim.lose('text')`, `sim.win('text')` end the run; the text (optional) is shown on the panel instead of time and coins. `"timer": false` hides the clock. `"labels": { "action": "开火", "dash": "冲刺" }` names the phone buttons. `"next": "level2.json"`: Space goes on after a win; `pack` puts all levels into the one file. `sim.save` is an object that survives restarts, levels and closing the page (best score, unlocks).
- `"sound": true`: made-up sounds for the built-in events and weather, M mutes. Own ones by event name, also those of `sim.emit('hit')`: `"sound": { "hit": { "wave": "noise", "from": 900, "to": 200, "time": 0.12 }, "coin": "coin.mp3", "music": "song.mp3" }` (music loops; computed: wave sine, triangle, sawtooth, noise, or `notes` [523, 659]).
- `"models": [{ ..., "play": true }]` runs the clips inside a scenery model (or one by name).

## Own drawing: `"view": "view.js"`
```js
export function start({ THREE, stage, camera, scene, art, puffs, toast, screen, get sim }) { // may also import 'three/tsl', 'three/addons/...'
  return { hero: true /* false hides the built-in player */, tick({ dt, clock, k, events }) {}, restart() {} };
}
```
`stage` is the THREE.Scene, `scene` the level data. `dt` is 0 when a picture is only drawn again; animate with `clock`, never with performance.now. `art.hero(stage, color)` makes one more figure; `puffs.burst` takes `{ size: 0.08, sp: 3, up: 3, life: 0.7 }` as last argument.
Only draws; rules stay in logic.js. Use `ctx.sim` (not a copy: restart makes a new one). `puffs.flash(x, y, z, size, color)` a star of light for one moment (muzzle, hit, spell). `screen([x,y,z])` -> [px, py] or null for HTML labels. `puffs.burst(x, y, z, 12, ['#fff'])`.
