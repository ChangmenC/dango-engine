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
## Take over a game, hand over, summary, what changed
`dango summary scene.json`: one screen with the levels, the goal, the ids, where the rules and the picture are, the kept tests, and what changed since the last git commit. It runs nothing of the game. `--since <stamp>` says whether an older summary still holds.
## Change one value, edit, patch, undo
`dango patch scene.json crate.at.1 2 --was 0.5` changes that one value and leaves the rest of the file as it was written; `--dry` shows it first, `--undo` takes the last one back (only when nobody changed the file since). A value that would make the scene wrong is refused.
## Replay, record, reproduce, first frame that differs
`dango play scene.json "steps" --record run.json` writes down all the run needs; `dango replay run.json` plays it again in a fresh process and names the first frame that comes out differently, what differs there and which files changed since.
## Set up, init, doctor, MCP, Claude Code, Codex, Cursor
`dango init` sets this folder up for AI clients (MCP entry, two skills, a note in AGENTS.md) and proves it with a real call; `--dry` shows what it would write, `--undo` takes back only its own. `dango doctor` says what is there: node, engine, browser (started: WebGPU or WebGL), Blender (optional, for import, bake and render; `BLENDER_EXE` names one that is not in the usual place), this folder, AI clients. Claude Code asks once before it uses a project's MCP server.
## Live reload, watch, hot reload
`dango serve scene.json --watch`: a saved scene goes into the open page, a saved rule or view loads it again; a half written file leaves the game as it was and says why.
## JSON, machine readable output, exit code, stack
Any game command with `--json` prints one line: `ok`, `code` (OK, UNTIL_NOT_MET, TEST_FAILED, CHECK_ERRORS, MISSING_IMPORT, NOT_FOUND ...) and its facts (frame, expected, actual, images). `--stack` shows where an error came from. `dango check scene.json --data` looks at the data only and runs nothing of the game.
## Verify, test the packed file, offline
`dango pack scene.json game.html --verify` opens the new file offline first (it starts, keys move, R begins again, a kept test that ends in won wins) and replaces the old file only when all of that holds.
