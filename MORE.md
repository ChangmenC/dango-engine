# dango more: people, own characters, first person, keys, sound, levels, own drawing

## People and enemies: `"kind": "walker"`
`{ "id": "foe", "kind": "walker", "at": [9,0,-4], "color": "#d64545", "speed": 3 }`. `at` = FEET. Also `height` 1.5, `radius` 0.35, `yaw`, `repeat`, `model` "wolf.glb" (its clips Idle, Walk, Run, Jump are found by name; `turn` degrees if it walks sideways; a person with bones walks, runs, jumps, strikes and falls by itself for whatever it has no clip, any program's bone names; `"clips": ["walk.glb","dance.glb"]` = movements from other files, also of another skeleton, fitted to it, a file with one clip is called like the file: `sim.act(id, 'dance')`), `harm` true (touching it = back to the checkpoint), `path` [[x,y,z],...] (walks there in turn for ever, no logic needed).
`figure` "person" or an own one (below; default is a toy robot). Drawn, animated, instanced (200 at once cost about 3 ms; far ones are drawn simply, those out of sight not at all), find the way around walls and hazards, climb 0.35 m steps, fall. They pass through each other and the player softly: distance is your rule. In logic.js:
- `sim.walk(id, 'player' | id | [x,y,z] | null, { speed, stop })` once is enough, it keeps following; stop = distance to keep, middle to middle: 1.2 to somebody, 0.15 to a place when left out. A walker with `harm` touches at about 0.75, so it needs `{ stop: 0.5 }`, or it halts in front of the player and does nothing. Event `arrived`. Several with the same goal stand around it; a crowd with one goal works out the way once. `stuck` is emitted when somebody finds no way after four tries.
- `sim.near('player', 3, 'walker')` ids, nearest first; measured from feet to feet (things: their center). `sim.path(from, to)` corners or null. `sim.push(id or 'player', [vx,vy,vz])` knock back, dash.
- `sim.act(id, 'Attack')` plays a clip once. `sim.bar(id, 0.6)` health bar, null removes. `sim.say('text', id)` bubble, without id in the middle of the screen. `sim.state.bars = { HP: [80, 100] }` bars of the player.
- `sim.remove(id, { push: [x,y,z], stay: 1.9 })`: people of "figures" and models of people go limp and are thrown by `push` (m/s, both optional), gone after `stay` seconds; robots and other models fall stiff, gone after 0.9 s (a clip called Death is used if the model has one); one that was spawned is forgotten 2 s later and its id is free again. `sim.spawn({ kind: 'walker', at, ... })`, `sim.despawn(id)` at once. A model used only by spawn must be in `"assets": ["wolf.glb"]`.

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
`"player": { "model": "hero.glb", "turn": 0, "clips": [] }` or `"color": "#4f8df5"` for the built-in one. `height` 1.5 (eyes at 88 %; first person looks better with 1.9).
`"camera"`: `"orbit": true` right mouse button, Q/E or swipe turns the view; `"fov": 50`; `"first": true, "look": [x,y,z]` first person with mouse look and a dot, starts looking at that place. `sim.aim` direction, `sim.eye` place, `sim.look(50)` -> { id, distance } of what is aimed at. In `play`/`shot`: `"look foe.0; action 1; forward 30"` (look also takes x,y,z; forward then means towards it).

`"walk": false`: no built-in walking, gravity or walls; the player goes only where logic.js puts it (`sim.player.velocity = [..]` each frame, or teleport): ships, planes, board games (cars: `dango cars`). `"hidden": true`: not drawn.

## Rules
- Chance: `sim.rnd(from, to)`, `sim.pick(list)`. Players get other numbers on every new page (R and a change saved while the page is open play the same ones again, so a retry is fair), tests always the same; `"seed": 7` in the scene: the same for everybody; `"daily"`: the same for everybody today, another one tomorrow (`sim.scene.seed` is then 20261228, in tests 0).
- `input` in tick/before: `{ x: -1..1 (right +), z: -1..1 (forward is -1), jump, action, <own keys> }`, always complete.
- `"keys": { "dash": "ShiftLeft", "bag": ["KeyB", "Digit1"] }`: `sim.tapped('dash')` true for one frame, `input.dash` while held, buttons on phones, usable in `play "dash 1"`. Free: all but WASD, arrows, Space, F, R, P (pause), M - = (sound), Q/E with orbit; naming one of them as your own key takes it over. Controllers work by themselves: stick, A jump, X or right trigger action, right stick view, own keys on B Y RB LB LT in their order.
- `export function before(sim, input)` runs before the step and may return a changed input. `export function hash(sim, put)` adds your numbers to the hash.
- Talk, choice, shop, bag, all one window: `sim.ask('Buy it?', ['Yes', 'No'], (i) => { if (i === 0) ... })`. In full: `sim.ask({ who: 'Bo', title, text: ['page 1', 'page 2'], note: '30 coins' (top right), grid: true (tiles for shop and bag), close: true or 'Leave', live: true (the world goes on), options: ['Bye', { text: 'Sword', icon: '🗡' or 'sword.png' (in "assets"), note: 30, count: 2, off: gold < 30 }] }, (i, option) => ...)`; i is 0 for the first option, -1 when closed. The world waits meanwhile. A shop that stays open calls sim.ask again in its answer. Mouse, touch, keys and controller work by themselves. In steps: `choose 2` second option, `choose` next page, `choose 0` close.
- Tasks on the left: `sim.state.tasks = ['Find Bo', { text: 'Apples', n: [2, 5] }, { text: 'Go home', done: true }]`.
- P (Start, II on phones) opens the pause menu: volume, mouse speed, the player's own keys, full screen, restart. Nothing to do for it; `"labels"` give the keys their names there.
- Rope of the player (grappling hook, swing): `sim.player.hook(place | id | sim.look(40), { length: 6, pull: 10, draw: '#553' })` -> false if there is nothing to hold; `length` it ends up with, `pull` m/s it is hauled in, without both it stays as long as it is. `sim.player.unhook()` keeps the speed; `sim.player.hooked` -> { to, at, length, taut } or null. Events `hook`, `unhook` (`why`: 'let go', 'gone', 'torn', 'moved', 'car'). It does not bend round corners.
- What you spawn: write its `kind` and `model` literally in logic.js (`sim.spawn({ kind: 'car', ... })`); it is then prepared while loading and appears without a stop.
- Joined things: `"join"` on a thing with `mass`, or `sim.join(id, {...})` while playing, `sim.unjoin(id)`, `sim.joint(id)` -> { how, length, angle }. `at` = where, from the CENTRE of the thing; `to` = id, place [x,y,z] or left out (the world).
  door `{ "how": "hinge", "at": [-0.6,0,0], "limits": [-100,100], "back": 6 }` (back: closes itself); windmill `{ "how": "hinge", "axis": [0,0,1], "motor": 90 }` degrees/s; lift `{ "how": "slide", "axis": [0,1,0], "limits": [0,3], "motor": 1 }` m/s; pendulum, swing, crane `{ "how": "rope", "to": [2,5,0], "length": 3 }`; `{ "how": "spring", "to": "beam", "stiff": 40, "damp": 2 }`; `ball` (trailer, chain), `weld`. Ropes and springs are drawn (`"draw": "#553"` or false).
  Rope bridge: planks with `repeat` and `{ "how": "hinge", "to": "before", "ends": ["postA", "postB"] }`; chain: the same with "ball", one end.
- Marks on surfaces: `sim.mark('hole', sim.look(50))`, `sim.mark('foot', 'player', { turn: sim.state.facing, flip: left })`, `sim.mark('logo.png', [x,y,z])` (in "assets"). First hole, scorch, splat, foot, crack, arrow, circle or a picture; then what ray()/look() found, an id or a place (the ground there). `{ size, color, turn: degrees or [x,z], life: seconds, strength }`. They bend with the ground, move with the thing, go with it; the newest 400 stay.
- How a hit feels, once per hit: `sim.shake(0..1, from?)` (weaker when `from`, an id or place, is far), `sim.freeze(0.07)` hit stop, `sim.slow(0.25, 1.5)` slow motion for 1.5 s (no seconds: until `slow(1)`), `sim.rumble(0..1, seconds)` controller or phone. Pictures only: steps, tests and hashes stay the same.
- `sim.lose('text')`, `sim.win('text')` end the run; the text (optional) is shown on the panel instead of time and coins. `"timer": false` hides the clock, `"hint": false` the line of keys, `"camera": { "dot": false }` the dot of first person. `"labels": { "action": "开火", "dash": "冲刺" }` names the phone buttons. `"next": "level2.json"`: Space goes on after a win (the last level may name the first one); `pack` puts all levels into the one file. The packed page runs the same code as `shot`; to try the file itself: `dango open game.html`, then `dango play "key KeyW 60"` (real keys, picture). Its `.dango` folder may be deleted afterwards. `sim.save` is an object that survives restarts, levels and closing the page (best score, unlocks).
- `"sound": true`: made-up sounds for the built-in events and weather, M mutes, - and = change the volume. A sound of a thing (`sim.emit('hit', id)` or `{ at: [x,y,z] }`) is heard from its place. `"volume": 0.8, "musicVolume": 0.5` balance them. Own ones by event name, also those of `sim.emit('hit')`: `"sound": { "hit": { "wave": "noise", "from": 900, "to": 200, "time": 0.12 }, "coin": "coin.mp3", "music": "song.mp3" }` (music loops; computed: `wave` sine, triangle, sawtooth, noise, `from`/`to` Hz or `notes` [523, 659] with `step` seconds between them, `time`, `gain` 0.4). Built-in names: jump, landed, coin, spring, checkpoint, died, won, lost, action.
- `"models": [{ ..., "play": true }]` runs the clips inside a scenery model (or one by name).

## Playing together, multiplayer: `"online"`
`"online": { "players": 16, "teams": { "red": [-20,0,0], "blue": [20,0,0] }, "figure": "person" }` (1 to 200; teams: name and start; also `colors` per team, `model`, `speed` when a player may be faster than `player.speed`, `fire` = most shots per second of one player, 15 without it, highest 60: more are dropped). `win` is "none" here unless you set it: the room decides who has won. `dango host scene.json` gives the address, `?name=Bo&room=2` name and room, `--lan` lets others in the same network in. Others appear as walkers with name and team colour (never under the id of a thing of the scene); coins belong to the first: a page that touched one in the same moment takes back what it counted (`sim.state.coins` goes down, event `coin-lost`). Over a broken line, coins the room gave you stay yours (it knows the page, not the name); a room made anew puts back those of others. `dango bots scene.json 50 --delay 60 --jitter 30` tries the server under load.
```js
export const online = { // logic.js: runs once per room, on the server; alone, in tests and in the packed file it runs in the page
  start(room) { room.state = { red: 0, blue: 0 }; }, // everybody sees room.state and p.show; change them, that is all
  join(room, p) { p.show = { hp: 100 }; }, // p: id, name, team, feet, data (server only), place([x,y,z]). Also leave(room, p), take(room, p, coinId), tick(room, dt)
  hit(room, by, p, { distance, head }) { if (by.team === p.team || room.time < (by.data.next ?? 0)) return; by.data.next = room.time + 200; /* ms; a little less than in the page, lines are uneven */ p.show.hp -= head ? 100 : 34; if (p.show.hp <= 0) { room.state[by.team]++; p.show.hp = 100; p.place(p.team === 'red' ? [-20,0,0] : [20,0,0]); } },
  message(room, p, type, data) { if (type === 'chat') room.send('chat', { from: p.name, text: String(data).slice(0, 80) }); }, // data comes from outside: check it
};
export function tick(sim, input) { // every page for itself
  const v = sim.state.vars; if (input.action && sim.state.frame >= (v.next ?? 0)) { v.next = sim.state.frame + 15; sim.net.shoot({ max: 60 }); } // hits are judged by what the shooter saw
  for (const m of sim.net.read('chat')) sim.say(m.text); // sim.net.send('chat', 'hi')
  sim.state.hud = `${sim.net.state.red}:${sim.net.state.blue}  HP ${sim.net.me?.show.hp}`; // sim.net.others: [{ id, name, team, show, feet, thing }]
}
```
Up to 16 players are told of every step (duel), more get the near ones often and the far ones less. Never let a page decide points: do it in `online`.
- To move somebody: `p.place([x,y,z])` (feet) in the room. A page that sets a position itself, farther than one could walk, is refused as cheating and put back.
- `room.state` is sent whole at every change: keep it small, a clock in whole seconds (`room.state.left = Math.ceil(left)`), never fractions.
- `sim.net.send`: only what happens, places go by themselves. At most 30 messages a second (more are dropped, it returns false) and 4000 characters each (more is an error).
- A broken line is dialled again by itself. Who comes back is a new player: `join` runs again, `p.show` and `p.data` start anew.
- Known limit: the server checks how fast somebody moves, not whether a wall was in the way.

Not shared yet: pushed crates, enemies and other things that move by physics; every page has its own. Page elsewhere than the server: `"server": "wss://example.com/play"`.

## Own drawing: `"view": "view.js"` (renderer, post-processing, physics world, own shaders, pasted Three.js code: `dango three`)
```js
// view.js, may also import 'three/tsl', 'three/addons/...'
export function start(ctx) { const { THREE, stage, camera, scene, art, puffs, toast, screen } = ctx; // ctx.sim: always ask ctx, a restart makes a new one
  return { hero: true /* false hides the built-in player */, tick({ dt, clock, k, events }) {}, restart() {} };
}
```
`stage` is the THREE.Scene, `scene` the level data. view.js may import other files. `k`: how far this picture is between the last two steps, 0 to 1; draw things that logic.js moves at `old + (now - old) * k`, or they stutter on fast screens (keep the old place in vars). `shot` runs the view through all its moments. `dt` is 0 when a picture is only drawn again; animate with `clock`, never with performance.now. `art.hero(stage, color)` makes one more figure; `puffs.burst` takes `{ size: 0.08, sp: 3, up: 3, life: 0.7 }` as last argument.
`events`: those of this frame, `{ type, id, ... }`: the built-in ones and your `sim.emit('hit', id, { any: 1 })`. Only draws; rules stay in logic.js (which may `import` other files; levels can share one). Use `ctx.sim` (not a copy: restart makes a new one). `puffs.dust(x, y, z, size, color)` = soft smoke, `puffs.flash(x, y, z, size, color)` a star of light for one moment (muzzle, hit, spell). `screen([x,y,z])` -> [px, py] or null for HTML labels. `model('id')` = a model of the scene as a Three.js object, to move or change by hand (do not search the stage for it: copies are drawn together). `puffs.burst(x, y, z, 12, ['#fff'])`.
A menu of your own (HTML buttons over the game). The game listens on the whole page: a mouse button is the action, R a new run, Space a jump. A plain canvas game needs nothing; a menu keeps its own presses (tested as written):
```js
// view.js: a menu of your own over the game
export function start(ctx) {
  const menu = document.createElement('div'); menu.id = 'menu';
  menu.style.cssText = 'position:fixed;inset:0;display:grid;place-content:center;gap:12px;background:#0008;z-index:9';
  menu.innerHTML = '<button data-go="play">Play</button><button data-go="board">Scores</button>';
  document.body.append(menu);
  // 1. A press on the menu stays in it. Only presses are stopped: letting go (pointerup, keyup) passes on,
  //    so a key held when the menu opened is let go in the game too.
  for (const t of ['pointerdown', 'click', 'keydown']) menu.addEventListener(t, (e) => e.stopPropagation());
  const open = () => { menu.hidden = false; menu.querySelector('button').focus(); };
  // 2. Closing gives the focus back. Hidden, the browser drops it anyway; a menu that only fades out keeps it, and Space or Enter press its button again.
  const close = () => { menu.hidden = true; document.activeElement?.blur(); };
  menu.addEventListener('click', (e) => { if (e.target.dataset.go === 'play') close(); /* 'board': show the scores */ });
  open();
  return { tick() {}, restart() { open(); } }; // 3. R (a new run) shows it again
}
```
