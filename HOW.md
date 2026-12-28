# Answers printed only when somebody asks: dango how <word>
## Publish, deploy, upload, share, website, itch.io, GitHub Pages
`dango pack scene.json game.html` is the whole game in one file: send it, or upload it as index.html to any static host (no server, no build step). Played together (`online`) it needs a running server: `dango host`.
## Install, chromium, browser missing
`npx playwright-core install chromium` once, or set CHROME_EXE to an installed Chrome or Edge. Only pictures (`shot`, `perf`) need it; `check`, `play`, `test`, `pack` run without a browser.
## Black screen, blank, nothing visible, error in the browser
`dango check scene.json`, then `dango shot scene.json out.png`: it prints errors of the page with file and line. Empty picture without an error: the camera is inside something or looks away (`--from x,y,z --to x,y,z` looks from anywhere). Opened as a file:// page instead of through `dango serve` or `pack`: does not load.
## Slow, lag, fps, frame rate, performance
`dango perf scene.json --why` names what costs most and what to do. Quick: `"look": "light"`; equal things with `repeat` instead of many different ones; own meshes that repeat: InstancedMesh.
## Port, address in use
`dango serve scene.json --port 5181`; the same for `host`.
## Sprint, run, dash, crouch, stamina
`"keys": { "sprint": "ShiftLeft" }`, in tick: `sim.scene.player.speed = input.sprint ? 10 : 6;`. The height of the player stays: a crouch is only slower (and a lower camera in view.js).
## Ladder, climb, wall climbing
In tick, inside the zone of the ladder and while pressing towards it: `const v = sim.player.velocity; sim.player.velocity = [v[0], 3.4, v[2]];`
## Double jump, jetpack, fly
In tick: `const v = sim.player.velocity; if (sim.tapped('fly') && !sim.player.grounded) sim.player.velocity = [v[0], 9, v[2]];` with `"keys": { "fly": "KeyC" }`; count the jumps in sim.state.vars, set back when grounded.
## Grappling hook, rope swing, web, Spider-Man
`"keys": { "hook": "KeyE" }`, in tick: `if (sim.tapped('hook')) sim.player.hooked ? sim.player.unhook() : sim.player.hook(sim.look(40), { pull: 10, length: 3 });`. Without `pull` and `length` it is a swing.
## Boss, big enemy, phases
`{ "id": "boss", "kind": "walker", "height": 3.4, "radius": 0.9, "speed": 2, "at": [12,0,0] }`; hp in sim.state.vars, `sim.bar('boss', hp)` 0 to 1, below 0.5 a new `sim.walk` speed or `sim.spawn` helpers, at 0 `sim.despawn('boss'); sim.win()`.
## Waterfall, fountain
`"kind": "effect", "effect": "steam"` at the foot, the falling water as a plane in view.js with a scrolling texture (dango three).
## Dungeon, maze, procedural, generated level
Write scene.json with a small script of your own (Node: loops, a seed), then `dango check` and `dango roam`: it finds places nobody can reach.
## VR, AR
Not built in. The renderer is plain Three.js (dango three), so its XR examples apply, but walking and the picture effects are not made for it.
