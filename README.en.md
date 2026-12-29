<h1 align="center">🍡 Dango Engine</h1>
<p align="center"><strong>Give your coding agent a way to play its own 3D game.</strong><br>
Catch a missed coin, fix the level, then prove it still works in a browser.</p>
<p align="center"><a href="README.md">中文</a>　·　English　·　<a href="#quickstart">Quickstart</a>　·　<a href="#break-a-level">Try a failure</a>　·　<a href="#measurements">Benchmarks</a>　·　<a href="#examples">Examples</a>　·　<a href="#roadmap">Roadmap</a></p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec7894" alt="MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.15-699948" alt="Node.js 22.15+">
  <img src="https://img.shields.io/badge/Three.js-WebGPU-332848" alt="Three.js WebGPU">
  <img src="https://img.shields.io/badge/physics-Rapier-c99554" alt="Rapier">
  <img src="https://img.shields.io/badge/CLI-%2B%20MCP-437995" alt="CLI + MCP">
</p>

[![A lakeside cabin at sunset rendered with Dango and custom Three.js code](docs/media/cabin-lake.png)](docs/media/cabin-dock.png)

<p align="center"><b>Lakeside cabin</b> · Dango + custom Three.js　<a href="docs/media/cabin-dock.png">Walk onto the dock</a>　·　<a href="docs/media/cabin-comparison.jpg">Two takes on the same brief</a></p>

Dango is an open-source **Three.js, WebGPU and Rapier** engine for browser games. Your agent writes a `scene.json`, sends input through the CLI or MCP, reads game events, patches the scene and reruns the same test. Ship a single HTML file. Already have a Three.js project? Trace visible objects back to code.

| Token use | Development time | Draw calls per frame |
| :--- | :--- | :--- |
| **−42%** | **11m 54s → 2m 15s** | **4,007 → 369** |
| Platformer, 113,084 → 66,039 | Same platformer run, 81% less time | Market, batching and recording off → on |

The platformer was the best token result of four games, rerun after an engine fix. Across all four, **30% fewer tokens and 55% less development time** in the selected historical runs. Rendering was measured separately. [Raw data](showcase/usage.json) · [Images, methods and counterexamples](docs/benchmarks.md)

## Quickstart

**Paste this into a coding agent with terminal access.** Change the first sentence to pitch your game.

> Make a night runner where I must collect both coins before I cross the finish line. Use https://github.com/ChangmenC/dango-engine . Check Git, Node.js ≥22.15 and any existing dango installation. Ask before installing missing tools. Install Dango with `npm install -g github:ChangmenC/dango-engine`. In a new folder run `dango doctor --quick` and `dango init --dry`. Review the changes, then run `dango init` and `dango start`. Look up only relevant `dango how` topics. Build the scene, play it, keep a winning test, diagnose failures by event and object ID, fix them and rerun. Return a screenshot, actual results and the file verified by `dango pack scene.json game.html --verify`. Report any untested steps. Keep everything local.

<details>
<summary><b>Install manually or connect an AI client</b></summary>

Requires Git and Node.js ≥22.15. This installs from GitHub. Use a fresh project directory.

```sh
npm install -g github:ChangmenC/dango-engine
mkdir my-game
cd my-game
dango doctor --quick
dango init --dry
dango init
dango start
```

`init` adds a project `.mcp.json`, Claude skills and a note in `AGENTS.md`. Use `dango init --undo` to undo integration. Reopen the project and review the local MCP command in your client. The CLI also works without MCP. Headless logic tests need no browser. Screenshots and browser verification require a compatible browser and graphics support. Run `dango doctor` for diagnostics. Blender is optional for asset work.

For an unknown command check `dango help` and your installation source. Use a CLI matching the examples' revision. The [source repository](https://github.com/ChangmenC/dango-engine) includes the gallery and benchmark images omitted from the runtime package.
</details>

## Break a level

**Why did I reach the exit and still lose?** Save this as `scene.json`. Record a winning input sequence, then deliberately raise the second coin.

```json
{
  "win": "goal+all-coins",
  "sky": "night",
  "player": {"at": [0, 0, 0]},
  "things": [
    {"id": "floor", "box": [40, 1, 12], "at": [12, -0.5, 0]},
    {"id": "c1", "kind": "coin", "at": [4, 0.7, 0]},
    {"id": "c2", "kind": "coin", "at": [9, 0.7, 0]},
    {"id": "end", "kind": "goal", "at": [16, 1, 0]}
  ]
}
```

```sh
dango check scene.json
dango test scene.json "run: right 200 => won" --keep
dango patch scene.json c2.at.1 6 --was 0.7
dango test scene.json
```

The last command should exit with code 1. Here is an excerpt from a real run.

```text
FAIL run: won  but won = false
     frame 200, playing, feet [19.55, 0.01, 0], last: 1 landed floor; 39 coin c1; 158 goal-locked end
     coins 1/2, not taken: c2 at [9, 6, 0] (out of reach: the floor under it is at y 0, a jump reaches about y 3.64)
```

The goal locked at frame 158. Coin `c2` sits at 6 m, beyond the estimated jump height of 3.64 m. Move it back into the player's path. Keep the same `scene.test.txt` so the browser also checks the winning route.

```sh
dango patch scene.json c2.at.1 0.7 --was 6
dango test scene.json
dango pack scene.json game.html --verify
```

`--was 6` guards against overwriting a teammate's edit. After `1 of 1 ok`, wait for browser verification, then open `game.html` from disk. This proves one route works. Play it yourself to judge the feel.

## Measurements

**Same platformer brief, two implementations.** The local showcase lets you control both with one set of keys.

| Agent writing Three.js directly | Agent using Dango |
| :---: | :---: |
| ![Direct Three.js platformer](docs/media/platform-three.png) | ![Dango platformer](docs/media/platform-dango.png) |
| 25 tool calls · 49,277 bytes | 14 tool calls · 1,997 bytes |

Bytes measure game-side output only. Dango supplies the camera, lighting, physics, player and HUD. Complex mechanics still need custom work. The arena took 41 tool calls with Dango versus 32 directly. [Compare all four games](docs/benchmarks.md)

**One market, two renderer settings.** WebGPU at 720p on an RTX 4070 Ti, median of three runs per setting, **45 → 8.3 ms/frame** with automatic batching and recording enabled. Inspect [off](docs/media/market-each.png) and [on](docs/media/market-dango.png). Three.js supports instancing too. Dango handles eligible objects automatically. Small scenes can start more slowly. [Performance notes in Chinese](性能体检.md)

## Examples

```sh
git clone https://github.com/ChangmenC/dango-engine.git
cd dango-engine
npm ci
npm run showcase
```

Try both implementations side by side or [watch the gameplay montage](docs/media/hero.webp). The cabin above is a visual study. The examples below include source scenes in this repository.

| [Valley](showcase/ours/valley) · terrain | [Race](showcase/ours/race) · handling |
| :---: | :---: |
| ![Valley](docs/media/valley.jpg) | ![Racing](docs/media/race.jpg) |
| [Figures](showcase/ours/figures) · characters | [Studio](showcase/ours/studio) · materials |
| ![Figures](docs/media/figures.jpg) | ![Materials](docs/media/materials.jpg) |

[Journey](showcase/ours/journey) follows one runner through changing weather and art styles.

![A continuous run through changing weather and styles](docs/media/journey.webp)

<details>
<summary><b>Tune by hand or work on an existing Three.js project</b></summary>

In a source checkout or a debug package run `dango serve scene.json --watch`, press F2 in the development build, adjust and confirm to save. The debug panel stays out of exported games.

![Tuning the scene with F2](docs/media/tune.webp)

For existing projects, try `dango guide`, `dango open index.html` and `dango find "at 0.4 0.6"`. Source tracing depends on the build and mappings. Work on a copy and compare the result. [Three.js integration](THREE.md)
</details>

## Keep building

| Task | Starting point |
| --- | --- |
| Understand a scene | [One-page guide](AGENTS.md) · `dango summary scene.json` · `dango how rain` |
| Capture and replay | `dango shot scene.json preview.png "right 30"` · `dango play scene.json "right 200" --record run.json` · `dango replay run.json` |
| Custom rules and rendering | [Advanced guide](MORE.md) · `logic.js` for rules, `view.js` for plain Three.js |
| Build a world | [Weather and styles](MOOD.md) · [Terrain](LAND.md) · [Vehicles](CARS.md) · [Topic index](HOW.md) |

**Limits today**　Desktop browsers are the primary test target. Simulated touch coverage leaves real phones to test. Multiplayer needs a server. Check which objects synchronize for your game. Offline HTML verification covers single-player. MCP setup varies by client.

## Roadmap

**We want an agent to take over a game, find a short path to a bug, fix it and prove the fix with the same inputs.** Today you can save and replay a route. Next we want to explore routes the designer never tried.

| Priority | Problem | What success looks like |
| --- | --- | --- |
| First · Testing and handoff | An agent rereads the project or misses an intermittent lock | Resume from a short summary, vary jump timing, pickup order and restarts, then reduce the failure to a replayable test |
| First · Devices and performance | Slow startup or a hitch on the first weather change | Measure time to first input and worst frames on real devices. Compare direct Three.js, hand-optimized Three.js and Dango, including regressions |
| Next · Materials and baking | Picking materials takes retries and a small lighting edit triggers a full rebuild | Compare presets from one camera, rebake affected assets only and precompile shaders where measurements justify it |
| Exploring · Scenes and controls | Streets take time to assemble and cameras clip into walls | Reuse interactive parts with collision and path tests. Replay identical inputs to compare slopes, turns, landings and camera occlusion |

These are priorities without promised dates. A reproducible issue from your game can help us choose the order.

[Open an issue manually](https://github.com/ChangmenC/dango-engine/issues/new/choose) with a small scene, steps and expected result. Remove sensitive data first. [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.en.md) · [MIT code license](LICENSE)

Built with [Three.js](https://threejs.org), [Rapier](https://rapier.rs) and [Playwright](https://playwright.dev).
