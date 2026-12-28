---
name: dango-game
description: Make or change a 3D browser game or 3D scene with the dango engine (scene.json + optional logic.js, view.js). Use when asked for a new 3D game, level, world or scene, or when a folder holds a dango scene.json.
---
1. `dango start` prints the whole manual, one page. Read it once, then write `scene.json`; `dango check scene.json` explains every mistake.
2. A question later: `dango how <one or two words>` (enemy, rain, door, online, own model ...) prints just those lines.
3. The engine's own files are never needed: they are long and cost far more tokens than all the manuals together. What the manual does not have is written in plain Three.js in view.js (`dango three`, or `dango own` when the picture comes first).
4. `dango shot scene.json out.png` shows the picture, `dango play scene.json "right 60; jump 1"` plays without a browser.
