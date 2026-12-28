<p align="center"><img src="docs/media/hero.webp" width="100%" alt="Scenes made with dango-engine"></p>

<h1 align="center">🍡 dango-engine</h1>

<p align="center"><b>A 3D game engine for the web, made for AI agents.</b><br>You say what you want, your agent builds it: fewer tokens, less waiting, and the picture holds up.</p>

<p align="center">
<a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-ef7f98"></a>
<img alt="Node" src="https://img.shields.io/badge/node-%E2%89%A5%2022.15-93b858">
<img alt="Three.js" src="https://img.shields.io/badge/three.js-r188%20WebGPU-1c1328">
<img alt="Rapier" src="https://img.shields.io/badge/physics-Rapier-c99554">
</p>

<p align="center"><a href="#get-started">Get started</a>　·　<a href="#examples">Examples</a>　·　<a href="#numbers">Numbers</a>　·　<a href="#what-it-does">What it does</a>　·　<a href="#questions">Questions</a>　·　<a href="README.md">中文</a></p>

---

When an agent writes plain Three.js, most of its tokens go into the same work every time: setting up the renderer, tuning lights, writing physics and cameras, then taking screenshot after screenshot to find out what went wrong. dango-engine has all of that ready. The agent writes only what is special about your game.

It does not replace Three.js. It is a layer on top: the source of Three.js stays untouched, and you can write plain Three.js code wherever you need it.

There are two ways to use it:

- **Make a new game.** A level is one `scene.json`. The result packs into a single web page that opens with a double click, on phones too.
- **Work on a project you already have.** It attaches to any Three.js project. Point at something in the picture and the agent learns which file and line made it. After a change, it compares the pictures and tells you if anything else moved.

## Built for agents

An AI agent has three problems with 3D on the web: it cannot see the picture, one small change means reading a lot of code, and it starts from zero every time. The engine is designed around them:

| The problem | Plain Three.js | With dango |
|---|---|---|
| It cannot see | Screenshot after screenshot, each one costs tokens | Gameplay, brightness and before/after differences come as text |
| Where is the code? | Read all of it | Click something in the picture and get file and line; change a value and it is written back to the source |
| What went wrong? | A black screen and a guess | Every error says how to fix it, such as `Did you mean "gold"?` |
| Writing the same things again | Light, physics, camera and materials every time | One word each; the manual is read only when needed |
| Checking | Every run is different | The same input always gives the same result |

## Numbers

The same AI model got the same brief twice: once with plain Three.js, once with dango-engine. Each cell is one complete run, and runs vary, so read this as a trend.

| Game | Tokens, plain | Tokens, dango | Saved | Time, plain | Time, dango | Saved |
|---|---|---|---|---|---|---|
| Knock down the blocks | 79,048 | **56,215** | 29% | 4.8 min | **1.7 min** | 64% |
| Island from Blender | 95,627 | **59,286** | 38% | 5.5 min | **1.4 min** | 74% |
| Platformer | 113,084 | **66,039** | 42% | 11.9 min | **2.3 min** | 81% |
| Courtyard (first person, two levels, enemies that find their way) | 164,761 | **136,390** | 17% | 28.2 min | **17.5 min** | 38% |
| **Total** | **452,520** | **317,930** | **30%** | **50.4 min** | **22.9 min** | **55%** |

The agent wrote 85% less code. The courtyard saves the least because much of its work is designing levels and characters, and no engine can skip that.

<details>
<summary>How these numbers were made, and what to discount</summary>

- Each plain Three.js game was made once. The dango side went through more than one round. The first round used fewer tokens but looked worse, so we added art to the engine and ran it again. The table shows the later round.
- The later platformer run first hit an engine bug and used 99,999 tokens. The table shows 66,039, from the run after the fix. Counting the run with the bug, the total saving is 22%.
- The first courtyard round used 131,709 tokens and looked worse than the plain version, so it is not in the table. Grass, sky and lighting in the engine were improved again before the picture below was taken. The level files did not change.
- Tokens cover the whole job, including reading the manual and looking at screenshots. The cost of building the engine itself is not included.

</details>

The first three games look about equally good on both sides. **The courtyard made with dango-engine clearly looks weaker**: its floors and walls have less depth and the yard has fewer things in it, so its 17% is not a saving at equal quality. We are working on this and will remake it and take the picture again. Plain Three.js on the left, dango-engine on the right.

![The same brief, made both ways](docs/media/arena.jpg)

Changing an existing project, with the same five edits:

| Project | No tool | dango-engine |
|---|---|---|
| Convenience store at night | 272,940 tokens | **184,822 (32% less)** |
| Arena page in FF14 style | 242,532 tokens | **189,349 and 201,100 in two runs (17% to 22% less)** |

Where it does not win:

- On the test machine (RTX 4070 Ti, 1080p, no frame limit) it keeps up with hand-written code: all four games run at about 300 fps on both sides. On a very slow processor it falls behind, because it draws more by default (contact shadows, glow, two layers of shadows): slowed down four times, the platform game runs at 65 to 99 fps (hand-written 104), the island at 62 (173), the courtyard at about 55 (134 to 240). For old computers and phones, `"look": "light"` saves about another third of the processor time per frame. Not yet tested on a real low-end PC or phone.
- The more there is in a scene, the better it compares, because equal things are drawn together automatically. With 2000 boxes it runs at 300 fps, plainly written Three.js at 202; 100 copies of one model take 81 draw calls in all.
- Small scenes load 0.4 to 1 second slower. Effects are prepared up front so that play does not stutter.
- For one very small thing, plain Three.js is enough. The bigger the project and the more you change it, the more you save.

All measurements are in [性能体检.md](性能体检.md) (Chinese).

## Get started

You need Node.js 22.15 or later.

```bash
npm install -g github:ChangmenC/dango-engine
npx playwright-core install chromium     # the browser your agent looks through, once only
```

Then run this once in your project folder:

```bash
dango install
```

Claude Code, Codex, Cursor and Gemini will know how to use it. Now say what you want, for example:

> Use dango to make a small platformer in a rainy street at night. Collect five coins, then reach the goal.

## Examples

### Make a new game

This is a whole level. Sky, sea, clouds, light, physics, character, camera, score and restart are already there:

```json
{ "name": "Demo", "sky": "sunset", "weather": "petals", "player": { "at": [-3, 0.1, 0] },
  "things": [
    { "id": "start", "box": [12, 1, 7], "at": [0, -0.5, 0], "skin": "grass" },
    { "id": "ferry", "box": [3.4, 0.4, 3.4], "at": [8, -0.2, 0], "move": { "to": [4, 0, 0], "seconds": 5 } },
    { "id": "mid", "box": [14, 1, 7], "at": [21, -0.5, 0], "skin": "grass" },
    { "id": "coin", "kind": "coin", "at": [0, 1, 0], "repeat": { "count": [3, 1, 1], "step": [1.4, 0, 0] } },
    { "id": "end", "kind": "goal", "at": [26, 1, 0] } ] }
```

The agent plays and checks it in text, and rarely needs a screenshot:

```bash
dango check scene.json                                  # find mistakes and say how to fix them
dango play  scene.json "right 60; right+jump 20"        # run it without a browser, print what happened
dango shot  scene.json out.png "right 60 | wait 30"     # when it needs to look: several moments in one picture
dango pack  scene.json game.html                        # pack it into one file
```

### Enemies and characters of your own

A character is described in parts. Walking, running, jumping, attacking and falling are already animated, and characters find their way around walls:

```json
"figures": { "ronin": { "legs": "#1d1b22", "hair": "none", "stance": "ready", "parts": [
  { "on": "head",  "cone": [0.34, 0.2], "at": [0, 1.8, 0], "color": "#b08d52" },
  { "on": "handR", "box": [0.02, 0.05, 1], "at": [-0.25, 0.8, 0.5], "metal": true } ] } },
"things": [ { "id": "foe", "kind": "walker", "figure": "ronin", "at": [9, 0, -4], "color": "#7a2f2a" } ]
```

![Characters made of parts](docs/media/figures.jpg)

Rules go into `logic.js`. This one line makes him chase the player:

```js
export function start(sim) { sim.walk('foe', 'player', { stop: 1.4 }); }
```

### Take over an existing Three.js project

```bash
dango open index.html             # open it without changing a line
dango find "at 0.4 0.6"           # what is at this point of the picture? -> body, carMat.js line 64, and its values
dango set 134 material.roughness 0.6 --save    # change a value and write it back to the source
dango diff before                 # compare with the picture from before
```

## What it does

| | |
|---|---|
| **Picture** | 9 skies, moving clouds and mist, soft shadows, glow, reflections; 20 surfaces such as stone, brick, wood, roof tiles and metal |
| **Materials** | 24, one word each: car paint, glass, gold, marble, silk, leather, lava, force field and more; or your own pictures |
| **Light** | Spotlights with visible beams, glowing panels, screen reflections, bounced light, depth of field, motion blur; `"look": "cinema"` turns them all on; your own HDR skies |
| **Blender** | Works out once what is too hard live: baked soft light, node materials to pictures, cloth and collapsing things to animation, fewer triangles, rendered covers and clips |
| **Live change** | The game keeps running: `sim.mood("rain")` changes sky, weather and art style, `sim.paint("car", "#c4122f")` changes colour and material |
| **Weather** | Rain, snow, fog, petals, leaves, fireflies, lightning; rain wets the ground and roofs keep it off |
| **Landscape** | Hills, roads and race tracks, rivers, guard rails, lamps along a road, forests of thousands of trees: one line each. Roads press their bed into the ground, enemies find their way over the hills (`dango land`) |
| **Worlds without an end** | One function says what a square of the world holds; the engine lays the squares out around the player and clears them away. It stays as fast however far one goes, and what was taken stays taken |
| **Driving** | Five car bodies or your own .glb; springs, grip, handbrake slides, tyre marks and engine sound are built in; rivals lap and overtake by themselves; laps, places, a small map and a chasing camera are one word each (`dango cars`) |
| **Style** | One word: toon, ink, oil, pixel, comic, sketch, old TV, film, black and white, dream |
| **Physics** | Rapier; crates to push, moving platforms, springs, switches. The same input always gives the same result, so an agent can check its work |
| **Characters** | Path finding, following, health bars, speech bubbles, knockback; characters made of parts or an animated .glb |
| **Playing together** | One word in the scene, and `dango host` gives an address to open; up to 200 players in a room, with teams, scores and hit checks on the server. Pushed crates and enemies are not shared yet |
| **Camera** | Follow, orbit, first person with something in your hands; touch buttons appear on phones |
| **Sound** | Built-in effects and your own music; sounds come from where they happen; volume keys |
| **Controls** | Keyboard, mouse, touch and game controllers; P pauses |
| **Models** | Blender, FBX, OBJ, STL, PLY and USD in one command, with collision shapes made for you; compressed .glb files from the web are unpacked |
| **No walls** | What the engine has no word for is written in plain Three.js and Rapier; one command translates old GLSL shaders (`dango three`) |
| **Debugging** | `dango perf --why` shows what each effect costs; during development, press F2 to click things and drag sliders |
| **For agents** | Command line, MCP and a Claude Code skill. The manual is read only when needed |

![One word, another style](docs/media/styles.jpg)

A valley with a race track, guard rail, street lamps, a river and 260 trees is 12 lines of data (`showcase/ours/valley`):

![A valley and a race track from a few lines of data](docs/media/valley.jpg)

With the size set to `"endless"` and a dozen lines of rules for what grows in each square, one can walk on for ever (`showcase/ours/wander`):

![Hills and woods without an end](docs/media/wander.jpg)

Six more lines turn the valley into a race over three laps: six rivals, places, a small map, engine sound, and no code (`showcase/ours/race`):

![A race written as data](docs/media/race.jpg)

It can carry bigger things too. This small twelve-player battle, with capture points, skills and teammates, is made with it (shown as a demo, its code is not in this repository):

![A small twelve-player battle](docs/media/frontier.webp)

### Tune it by hand

While you develop, press F2 in the game: time stands still, click a thing, drag the sliders. Place, size, colour, jump, sky and weather change at once; "Keep" writes back only those numbers of the scene file. The panel follows the scene's `"lang"`.

![F2: weather and sky follow the sliders](docs/media/tune.webp)

The agent can also hand you the sliders it is unsure about:

```
dango knobs scene.json crate.box player.jump weather.rain sky     # you see just these after F2
dango notes scene.json                                            # the agent reads what you set and wrote
```

A packed game contains none of this.

## See it yourself

```bash
git clone https://github.com/ChangmenC/dango-engine && cd dango-engine && npm install
npm run showcase
```

The page runs both versions of a game side by side. One set of keys plays both. The page is in Chinese.

## Questions

**Do I need to write code?** No. You say what you want and the agent writes it. If you like to tune things yourself, press F2 during development. That panel is not in the packed game.

**What if Three.js updates?** The engine uses Three.js without changing its source. After an update, run `npm test`; it points at whatever broke.

**My antivirus complains.** The engine opens a browser without a window to look at the picture, and some antivirus programs do not like that. You can allow it.

**Does it run on phones?** The packed file has touch buttons and lowers its resolution to suit the phone. So far it has only been tested on simulated phone screens.

## License

The code is [MIT](LICENSE). It builds on [Three.js](https://threejs.org) (MIT), [Rapier](https://rapier.rs) (Apache-2.0) and [Playwright](https://playwright.dev) (Apache-2.0).
