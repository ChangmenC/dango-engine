<h1 align="center">🍡 Dango Engine</h1>

<p align="center">
  <strong>Three.js was built for humans hand-writing graphics code. Dango rebuilds that workflow for AI coding agents.</strong><br>
  Three.js (WebGPU), deterministic Rapier physics, and a real playtest-and-verify loop in one engine — less code, higher frame rates, and verified playable builds.
</p>

<p align="center">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-ec7894" alt="MIT"></a>
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A522.15-699948" alt="Node.js 22.15+">
  <img src="https://img.shields.io/badge/Three.js-WebGPU-332848" alt="Three.js WebGPU">
  <img src="https://img.shields.io/badge/physics-Rapier-c99554" alt="Rapier">
  <img src="https://img.shields.io/badge/CLI-%2B%20MCP-437995" alt="CLI + MCP">
</p>

<p align="center">
  <a href="README.md">中文</a> · English · <a href="#why-dango">Why Dango</a> · <a href="#what-it-does">Features</a> · <a href="#measurements">Benchmarks</a> · <a href="#quickstart">Quickstart</a> · <a href="#break-a-level">Verify Loop</a> · <a href="#examples">Examples</a> · <a href="#roadmap">Roadmap</a>
</p>

[![A lakeside cabin at sunset rendered with Dango and custom Three.js code](docs/media/cabin-lake.png)](docs/media/cabin-dock.png)

<p align="center">
  <sub><b>Lakeside cabin</b> · Dango + custom Three.js visual study (excluded from the four-game totals below) · <a href="docs/media/cabin-dock.png">Walk onto the dock</a> · <a href="docs/media/cabin-comparison.jpg">Two takes on the same brief</a></sub>
</p>

| Token Usage | Dev Time | Draw Calls (WebGPU) | Repeated Meshes (1080p) |
| :---: | :---: | :---: | :---: |
| **−30% tokens** | **−55% time** | **4,007 → 369 / frame** | **104 → 264 FPS** |
| 4-game total (**−42%** on platformer) | 4-game total 50m → 23m (**−81%** on platformer) | Market auto-batching + recording, **45 → 8.3 ms** | 5,000 cubes, **2.54× faster** |

<p align="center">
  <sub>Full benchmark methodology, rerun notes, raw logs, and counterexamples live in <a href="docs/benchmarks.md">docs/benchmarks.md</a>, <a href="showcase/usage.json">showcase/usage.json</a>, and <a href="性能体检.md">性能体检.md</a> (Chinese).</sub>
</p>

---

## Why Dango

Three.js has powered web 3D for over a decade, and it is great at what it was designed for: humans writing graphics code by hand. Today, just as Rust is being used to rebuild compilers, bundlers, and dev tools for a faster era, **web 3D needs a foundation designed for AI coding agents**.

When an agent writes raw Three.js from scratch, the same hidden costs hit every project:
- Thousands of boilerplate lines just to wire up cameras, lights, physics, controls, and HUD before gameplay even begins;
- Context blowups whenever a new session has to re-read the whole codebase;
- Blind iteration — the agent cannot see what it rendered or playtest the level, so a fix in one place silently breaks another;
- Frame-rate cliffs as soon as objects multiply, runtime spawns stutter, and exported pages break on disk.

Rebuilding the Three.js ecosystem from zero is a trap. **Dango builds directly on Three.js (WebGPU) and Rapier, integrates the full game stack, ships real rendering and physics optimizations underneath, and gives agents a tight CLI + MCP loop to look up APIs, playtest headlessly, diagnose exact failures, patch safely, and verify the final offline HTML in a real browser.**

---

## In Action

![Dango gameplay montage across multiple 3D games](docs/media/hero.webp)

<p align="center"><sub>Real-time gameplay across terrain, racing physics, animated characters, and procedural materials</sub></p>

![A continuous run through changing weather and art styles](docs/media/journey.webp)

<p align="center"><sub><a href="showcase/ours/journey">Journey</a>: one runner crossing live weather transitions and art styles (toon, ink, pixel, film, and more)</sub></p>

![Live scene tuning with F2](docs/media/tune.webp)

<p align="center"><sub>Press <code>F2</code> in dev builds to tweak sky, weather, style, or object values live and save exact edits back to <code>scene.json</code> (stripped from exported games)</sub></p>

---

## What It Does

### 1. One Integrated Stack — Without Locking You Out of Three.js

| Layer | Included Out of the Box |
| :--- | :--- |
| **Rendering & Physics** | **WebGPU-first** Three.js (automatic WebGL2 fallback) + **deterministic Rapier 3D physics** (bit-identical between headless Node and the browser) |
| **Three Escape Hatches** | Build whole levels in concise `scene.json`; add custom rules in `logic.js`; drop into raw Three.js and TSL post-processing anytime in `view.js` |
| **Built-In Game Systems** | 24 procedural `finish` materials, 20 `skin` surfaces, live weather & 10 art styles, large terrain & endless roads/rivers (`land`/`endless`), suspension racing & AI traffic (`cars`), 200-player authoritative multiplayer (`host`), auto-retargeted bone animations & ragdolls, surface decals (`sim.mark`), joints & grappling hooks, dialogue/shops/inventory/tasks/gamepad & touch UI, Blender import & lightmap baking (`import`/`bake`) |
| **Existing Three.js Projects** | No rewrite required: `import { surface, batch, mirror } from 'dango-engine/parts'` drops Dango materials, batching, and mirrors straight into your existing app, while `dango open` + `dango find "at 0.4 0.6"` traces pixels back to source statements |

### 2. Real Engine Performance — Not Just an AI Wrapper

Vanilla Three.js leaves batching, static draw-bundle recording, culling, and shader warm-up to you. Dango automates them in the core runtime:

| Benchmark | Before / Naive Setup | Dango Engine | How |
| :--- | ---: | ---: | :--- |
| **Market 720p (WebGPU, RTX 4070 Ti)** | 4,007 draws · 45 ms/frame | **369 draws · 8.3 ms/frame** | Auto-batching + WebGPU static render-bundle recording (99.99% pixel parity) |
| **5,000 repeated cubes (1080p)** | 104 FPS | **264 FPS (2.54×)** | Automatic instanced batching (locked by regression tests in `test/many.test.js`) |
| **100 copies of one `.glb` model** | 1,882 draws · 3.5 s load | **81 draws · 0.7 s load** | Single model load + shared part batching (CPU `14.7 → 1.3 ms`) |
| **300 spikes / 150 fires** | 19 FPS / 129 FPS (35.5 s load) | **299 FPS / 300 FPS (0.9 s load)** | Merged particle and hazard rendering |
| **1,600 m world (15k trees & rocks)** | 31.65M tris · 1.26 ms physics | **2.24M tris · 0.19 ms physics** | Frustum culling + distant proxies + incremental physics sync |
| **Spawning 12 object types mid-play** | 267 ms worst frame (WebGL 1,117 ms) | **27 ms (WebGL 30 ms)** | Upfront rule inspection & background shader preparation |
| **200 dynamic lights** | Usually capped at nearest 12 | **All 200 lit for ~0.3 ms/frame** | Desktop light clustering (automatic lighter profile on mobile) |

### 3. Solving the Hidden Failure Modes of AI Game Dev

Writing the first draft is easy; debugging, resuming, and shipping without regressions is where agents get stuck. Dango turns those failure modes into deterministic CLI and MCP tools:

| Hidden AI Dev Pitfall | How Dango Handles It |
| :--- | :--- |
| **Session amnesia & context blowups** | `dango summary scene.json` gives a bounded handoff brief; `dango how <topic>` pulls only the needed lines plus 51 short look cards that clearly state engine limits |
| **Blind edits without seeing or playing the level** | Headless `play` / `test`, autonomous `roam` (finds pits and unreachable goals), and arbitrary-camera `shot` |
| **Guessing why a level cannot be beaten** | Failing tests pinpoint the exact event, object ID, and reach gap (e.g. coin at `y=6`, jump reaches `~3.64`) |
| **Accidental overwrites when tweaking values** | `dango patch scene.json c2.at.1 0.7 --was 6` refuses to edit if the prior value changed, with `--undo` built in |
| **Node/browser drift & silent regressions** | Deterministic math/physics parity + frame-by-frame `play --record` / `replay` that pinpoints the first diverging frame |
| **Works in dev, breaks when exported to HTML** | `dango pack scene.json game.html --verify` boots the exported HTML in an offline browser, verifies live key input, `R` restart, and replays the kept winning test (`scene.test.txt`) before delivering a single file |
| **Silently dropped material fields & half-baked assets** | `dango check` catches conflicting fields with fixes; `dango bake` is atomic (all-or-nothing); `dango serve scene.json --watch` hot-reloads cleanly |

---

## Measurements

### Development Speed: Same Platformer Brief, Direct Three.js vs. Dango

| Agent Writing Three.js Directly | Agent Using Dango |
| :---: | :---: |
| ![Direct Three.js platformer](docs/media/platform-three.png) | ![Dango platformer](docs/media/platform-dango.png) |
| 25 tool calls · 49,277 bytes · 11m 54s | **14 tool calls · 1,997 bytes (−96%) · 2m 15s (−81%)** |

Across all four benchmark games (Blocks, Platform, Island, Arena), Dango used **30% fewer tokens (452,520 → 317,930)**, **55% less dev time (3,026 → 1,375 s)**, and **85% fewer game output bytes**, peaking at **−42% tokens** on Platformer. Complex custom mechanics still require custom logic — full runs, reruns, and counterexamples are published in [docs/benchmarks.md](docs/benchmarks.md).

### Rendering: Same Market Scene, Auto-Batching & Static Recording Off vs. On

| Off | On (Dango Default) |
| :---: | :---: |
| [![Market off](docs/media/market-each.png)](docs/media/market-each.png) | [![Market on](docs/media/market-dango.png)](docs/media/market-dango.png) |
| 4,007 draw calls · 45 ms/frame | **369 draw calls (−91%) · 8.3 ms/frame (−82%)** |

WebGPU, 720p, RTX 4070 Ti, median of three alternating runs, 99.99% RGB pixel match. See [docs/benchmarks.md](docs/benchmarks.md) and [性能体检.md](性能体检.md) (in Chinese) for full hardware profiles and breakdowns.

---

## Quickstart

### Option 1: Paste Straight Into Your Coding Agent

Works with Claude Code, Cursor, Codex, or any agent with terminal access — swap the first sentence for your own game idea:

> Build a night 3D runner with Dango Engine (https://github.com/ChangmenC/dango-engine ) where I must collect both coins before crossing the finish line. Check Node.js ≥22.15 and ask before installing `npm install -g github:ChangmenC/dango-engine`. In a fresh folder run `dango doctor --quick`, preview with `dango init --dry`, then run `dango init` and `dango start`, using `dango how` only as needed. Playtest your level, keep a winning test, fix failures by event and object ID, and return a screenshot plus the single-file HTML verified by `dango pack scene.json game.html --verify`.

### Option 2: Install Manually in 30 Seconds

Requires Git and Node.js ≥22.15:

```sh
npm install -g github:ChangmenC/dango-engine
mkdir my-game
cd my-game
dango doctor --quick
dango init --dry
dango init
dango start
```

<details>
<summary><b>More details: MCP setup, undo, and existing Three.js projects</b></summary>

- `dango init` writes only project-local `.mcp.json`, agent skills, and an `AGENTS.md` note; run `dango init --undo` anytime to restore everything cleanly. The CLI also works standalone without MCP.
- Headless logic tests need no browser; screenshots and `pack --verify` require a local browser with graphics support (`dango doctor` diagnoses missing pieces). Blender is optional for asset import/baking.
- **Existing Three.js projects**: run `dango guide`, `dango open index.html`, and `dango find "at 0.4 0.6"` to trace objects back to source statements. See [THREE.md](THREE.md).
- **Source vs. runtime package**: the [source repository](https://github.com/ChangmenC/dango-engine) includes the showcase and benchmark media; the standard package ships runtime + manuals only. For the `F2` live editor, use a source checkout or the `dango-engine-debug` release tarball.
</details>

---

## Break a Level

Try the full diagnose → patch → verify loop in 30 seconds. Save this as `scene.json`:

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

Save a winning run (`scene.test.txt`), then raise the second coin out of reach:

```sh
dango check scene.json
dango test scene.json "run: right 200 => won" --keep
dango patch scene.json c2.at.1 6 --was 0.7
dango test scene.json
```

The test exits with code 1 and names the exact object and jump height limit:

```text
FAIL run: won  but won = false
     frame 200, playing, feet [19.55, 0.01, 0], last: 1 landed floor; 39 coin c1; 158 goal-locked end
     coins 1/2, not taken: c2 at [9, 6, 0] (out of reach: the floor under it is at y 0, a jump reaches about y 3.64)
```

Move `c2` back to `0.7`, rerun the same test, and let `pack --verify` run the kept `scene.test.txt` inside an offline browser before handing over `game.html`:

```sh
dango patch scene.json c2.at.1 0.7 --was 6
dango test scene.json
dango pack scene.json game.html --verify
```

---

## Examples

Clone the repo to launch the interactive showcase and play comparisons side by side with one set of keys:

```sh
git clone https://github.com/ChangmenC/dango-engine.git
cd dango-engine
npm ci
npm run showcase
```

| [Valley](showcase/ours/valley) · Terrain & Lighting | [Race](showcase/ours/race) · Handling & Chase Cam |
| :---: | :---: |
| ![Valley](docs/media/valley.jpg) | ![Racing](docs/media/race.jpg) |
| [Figures](showcase/ours/figures) · Rigged Characters | [Studio](showcase/ours/studio) · 24 Procedural Finishes |
| ![Figures](docs/media/figures.jpg) | ![Materials](docs/media/materials.jpg) |

### Reference Guides

| Goal | Start Here |
| :--- | :--- |
| Scene & gameplay basics | [One-page guide](AGENTS.md) · `dango summary scene.json` · `dango how rain` |
| Captures & frame replay | `dango shot scene.json preview.png "right 30"` · `dango play scene.json "right 200" --record run.json` · `dango replay run.json` |
| Custom rules & Three.js | [Advanced guide](MORE.md) · `logic.js` / `view.js` · [Three.js integration](THREE.md) |
| Styles, terrain, cars & FAQ | [Weather & styles](MOOD.md) · [Terrain](LAND.md) · [Vehicles](CARS.md) · [Topic index](HOW.md) |

---

## Roadmap

We are actively maintaining and pushing Dango toward one goal: **letting AI agents not only generate a 3D web game, but autonomously test, optimize, and ship a build that plays well on real devices.**

| Horizon | Focus Area | Target Outcome |
| :--- | :--- | :--- |
| **Near-Term · Autonomous QA & Handoff** | Smarter session handoffs, richer `dango how`, and active bug hunting | Resume cleanly from compact summaries; vary jump timing, pickup order, and restarts automatically to shrink intermittent failures into minimal replayable tests |
| **Near-Term · Cross-Platform & Real Devices** | macOS, Linux, and real-phone performance benchmarks | Track time-to-first-input and worst frames on real hardware against naive and hand-optimized Three.js, eliminating cold-start and first-switch hitches |
| **Next · Lookdev & Incremental Baking** | Faster material iteration and selective lightmap rebaking | Compare material presets from one camera; rebake only affected assets after a light edit; precompile shaders guided by measured hitches |
| **Long-Term · Reusable Interactive Prefabs** | Less manual assembly for streets, buildings, and camera feel | Ship collision- and path-tested doors, lamps, and interactive props; replay identical inputs to benchmark slopes, turns, landings, and camera occlusion |

> Desktop Windows + Chromium is our primary tested baseline today; macOS/Linux, real mobile devices, and broader MCP client coverage are actively in progress. Priorities follow real measurements and community reports rather than fixed dates — [open an issue](https://github.com/ChangmenC/dango-engine/issues/new/choose) with a minimal scene to help shape what lands next.

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.en.md) · [MIT License](LICENSE)

Built with [Three.js](https://threejs.org), [Rapier](https://rapier.rs), and [Playwright](https://playwright.dev).
