# Changelog

[中文](CHANGELOG.md)

## 0.3.1 (candidate, unreleased)

Fixes
- No more black blocks where the sky is mirrored. Car paint, walls and metal could show hard-edged black blocks at sunset, by day and at night, and a sun straight overhead (such as `"sun": [0, 30, 0]`) turned the whole picture black. Fixed on WebGPU and WebGL2.
- `dango init --dry --undo` used to really take the setup back, in either order and with `--json` too. The pair is now refused before anything is touched: exit code 1, and `code` is `BAD_OPTION` in `--json`. `dango patch --dry --undo` is refused the same way.
- `--help` or `-h` after any command shows that command's help and does nothing else. `dango init --help` used to install.
- `dango init` stops at an unknown option or an extra word, says so and writes nothing.
- The parameters in the address of an online game are no longer lost. An online page opened with `?manual` is stepped by a script while the other players stay in the same room.
- `"map": false` is accepted in a scene and means the same as leaving it out.
- `sim.mood({ "sky": "night" })` now says to put these settings into `moods` in the scene under a name and to use that name.
- `dango how` has four new short cards: a blurry picture, a picture that is too dark, frame drops, and how to make a game look better. Chinese and English questions each find their own card instead of all landing on the finest picture.
- MORE.md has an example of an HTML menu of your own: clicks and keys on the menu do not reach the game, closing it gives the focus back, R shows it again, and a key held meanwhile does not stay stuck. A test runs the example as written.
- MOOD.md documents `"look": { "resolution": 1 }` and that the engine lowers it by itself on a slow machine.
- `dango how` has a new card for the finest picture: asking for better graphics, film quality or next-gen looks, in Chinese or English, leads to writing the picture yourself (`dango own`, `view.js`) and to baking.

## 0.3.0 (2026-12-30)

This version lets an agent take over a game, find what goes wrong, fix it and verify the fix, each step with a command that can be checked again.

Take over, fix, verify
- `dango doctor` checks the setup and names the next step; `dango init --dry` shows the MCP and agent files it would write, `dango init` writes them, `--undo` puts everything back as it was.
- `dango summary scene.json`: the page to read first when taking over a game (rules file, kept tests, next command); bounded output, `--full` for all of it.
- `dango test … --keep` keeps a winning run. A failure names the object and the reason (a coin at y 6, a jump reaches about 3.64) and a command that reruns only that test; several bad lines in a test file are reported at once.
- `dango patch scene.json c2.at.1 0.7 --was 6`: change one value by object id, refused when the old value differs; `--dry` shows, `--undo` takes it back.
- `dango play --record` records the inputs, `dango replay` compares frame by frame and says what it compared; a damaged record exits with 2.
- `dango pack scene.json game.html --verify` opens the exported file in a browser cut off from the network: does it start, do keys change the game (against no input), does R restart, does the kept winning test win in the page. When a kept test fails nothing is handed over and the old file stays.
- `dango serve --watch` reloads on save; commands print `--json` on request.
- Scene, rules, kept tests and source files are never overwritten: an output that would hit one is refused. A syntax error in the rules or view.js is reported by `check` with file and line, and `pack` refuses it.
- `dango how` has 51 short cards for looks and materials, in Chinese and English: a line that works first; what the engine does not have is said plainly with the nearest way; two looks that cannot be on one thing are said first; asked for something the engine lacks (accounts, leaderboards, cloud saves, voice, phone apps...), it says so; two wishes that do not go together (a baked lamp that moves, crates pushed online) get the limit first.

Playing together
- After a broken line, coins the room confirmed to you stay yours; unconfirmed ones go back. Matched by page, never by name. After a server restart, coins others took are out there again.
- Two players touching one coin: one gets it, the other's count goes back with `coin-lost`; a coin the server finds too far away comes back.
- R while the line is down no longer breaks the page; empty rooms are cleared away.

Fixed and improved
- `dango bake` finishes completely or changes no file at all; copies of one model in different places get their own light.
- `finish` together with `picture`, or `glow` on a `finish` or `picture`, used to drop the latter silently; `check` now says so and shows the way.
- Rules that take a level coin away so that all coins can no longer be collected get one notice while developing; a coin spawned again with the id of a level coin counts as it.
- Keys are released on rotation or when the page goes to the background; a dialog open on one page does not stop the other player.
- On Windows, a temp folder with non-ASCII letters no longer keeps temporary files of bake and release.
- The MCP tool `game` without `args` (or with a misnamed field) says how to call it and reports an error, instead of returning the whole help as a success.

Pushed to main before and released with this version:

Getting started
- `dango start` prints the manual on one page, `dango guide` the one for existing Three.js projects. `dango install` sets up two skills (new games, existing projects) and writes full paths when dango is not installed globally.
- MCP has a new tool, `game`: a new game from the first line to the picture without a terminal.
- A mistyped command, a missing scene file or a busy port gets one or two lines that say what to do next.
- `dango how <words>` prints only the lines of the manual about something. It knows other words for the same thing, gives the nearest places when nothing matches fully, and answers everyday questions (publish, port, black screen, sprint, ladder, boss).

Playing together
- `"online": { "players": 16 }` in the scene, `dango host scene.json`, open the address. Up to 200 players in a room, teams, hits judged by what the shooter saw, automatic reconnect. Score and rules run on the server only (`online` in `logic.js`).
- `dango bots scene.json 50` fills a server with made-up players to see what it can take.
- Not yet: pushed crates and enemies are not shared; the server checks speed, but not walking through walls.

Parts for existing projects
- `import { surface, batch, mirror } from 'dango-engine/parts'`: the engine's materials, drawing equal meshes together, and mirrors of the real surroundings, in a Three.js project that stays as it is. 166 draw calls became 26 in our test scene, with the same picture.

Light and picture
- Evening made anew, in two kinds on purpose: `sunset` is clear and crisp, `dusk` and `dawn` have a low sun and soft mist. They are starting points; every value can be changed.
- `"look": { "sky": { ... } }` changes parts of a sky: horizon, zenith, sunlight, clouds, strength; `soft` for a sun that melts into the air, `mist` over ground and water. What is not set follows what is.
- Evening shadows are sharp where things touch and softer farther away (WebGPU, on computers).
- `surface('stone')` and `mirror(0.02)` in `view.js`: the engine's materials and mirrors for your own models. Wood grain follows every board.
- `dango own scene.json`: one page for those who build the main picture themselves in Three.js.
- Hundreds of lamps light the ground (200 lamps cost about 0.3 ms a frame when measured); phones keep the nearest 12.
- `sim.mark`: bullet holes, scorch marks, paint, footprints or your own picture on any surface.

Games
- Dialogue, choices, shops and bags with one `sim.ask`; tasks on screen; a pause menu with volume, mouse speed and own keys.
- Joints: doors, windmills, lifts, pendulums, rope bridges, chains, trailers. Figures fall limp.
- Characters with bones but no clips walk, run, jump, strike and fall by themselves; clips can come from other files, also with other skeletons.
- `sim.shake`, `sim.freeze`, `sim.slow`, `sim.rumble` for hits that can be felt.
- `dango cars`: cars, traffic, laps, a chasing camera. `dango land`: hills, roads, rivers, forests, worlds without an end.
- A rope for the player, to swing on or be hauled up by: `sim.player.hook(...)`. It does not bend round corners yet.
- Roads and rivers without an end: `"endless": true`, with traffic and lamps that come along.
- `"seed": "daily"`, `"lang": "en"`, `player.walk: false`, `"map": true`, `sim.hum`.

Testing
- `npm run upgrade`: tries a new version of Three.js in a copy, compares tests, pictures and speed, and says whether to move.
- `dango test` keeps a played run as one line and reports only what breaks later. `dango roam` is a player who tries everything and finds traps, holes and unreachable places. Steps can say `right until x > 20`.

Speed
- Things that stand still are recorded and drawn again in one go: 17 to 43 % less processor time per frame on a processor slowed down four times, same picture.
- Things that appear during play no longer stop the picture (worst frame 267 → 27 ms in our test).
- The first coin, crate, flag or third car no longer makes a hitch (crate: from 24 ms or more to under 7).
- Browsers without WebGPU load much faster, because shaders are compiled side by side: our street took over 95 s, now about 17 s (on a busy computer).
- Large scenes: 31.7 → 2.2 million triangles in a test world 1600 m wide.
- `"look": "light"` for phones and old computers.

Fixed
- Posts, beams and single boards no longer show seams across them, and bark runs along trunk and branches.
- A dotted hole in leaves when the camera looked away from the player.
- Phones: own buttons on the left half did not answer, a third row of buttons lay off the screen, the map covered the laps.
- Enemies never again took a way that a crate had once blocked; errors after minimising the window; blurred picture after moving to another screen.
- Far oaks without leaves, no sound on touch phones, deep valleys taken for falling out of the world, snow patterns sliding over cars, a frozen white sea, results that differed between Node and the browser, and others: see the Chinese changelog.

## 0.2.0 (2026-12-28)
- `dango three` (plain Three.js, post-processing, Rapier), `dango glsl` (old shaders), compressed models, controllers, pause, volume, errors with file and line.
- Equal things are drawn together: 100 copies of a .glb went from 1882 to 81 draws a frame.
- Changed: P, - and = have a use now (your own `keys` take them over); use `model('id')` in `view.js` to find a model of the scene.

## 0.1.0 (2026-12-28)
First public version.
