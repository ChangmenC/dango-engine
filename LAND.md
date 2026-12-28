# dango land: hills, roads, rivers, fences, forests, worlds without an end

```json
{ "name": "Valley", "backdrop": "mountains", "win": "none", "player": { "at": [0, -8] },
  "things": [
    { "id": "ground", "kind": "land", "size": [220, 180], "hills": 5, "edge": 14 },
    { "id": "road", "kind": "strip", "path": [[-40, 20], [0, -8], [45, 10], [20, 40]], "loop": true, "width": 7, "skin": "asphalt" },
    { "id": "line", "kind": "strip", "along": "road", "width": 0.16, "thick": 0.03, "lift": 0.02, "dash": [2, 3], "color": "#f4f1e6", "solid": false },
    { "id": "kerb", "kind": "strip", "along": "road", "side": [-3.7, 3.7], "width": 0.45, "thick": 0.4, "lift": 0.07, "color": ["#f4f1e6", "#c8262c"], "every": 1.2 },
    { "id": "lamp", "kind": "decor", "model": "lamp", "along": "road", "side": -5, "every": 24, "solid": true },
    { "id": "river", "kind": "strip", "path": [[-110, 60], [0, 55], [110, 62]], "width": 11, "water": true },
    { "id": "forest", "kind": "decor", "model": "pine", "scatter": 260, "away": 3, "solid": true } ] }
```
`node dango.js check` reports bends that are too tight and everything misspelt. Example: `showcase/ours/valley`.

- **land** (one per scene, up to 4000 m; `at` = its middle): `hills` metres up and down, `wave` metres from hill to hill (40), `seed` another landscape, `edge` metres the rim rises (a valley that needs no fence), `flat` [[x, z, radius, height?], ...] level places for houses, `skin` (grass, sand, snow, stone, dirt...), `cell` metres per field (1.5). Steep places turn to earth by themselves. Roads and rivers press their bed into it, `blend` metres wide (9).
- With a land a place may be two numbers `[x, z]`: it then stands on the ground (things, player, models, points of a path).
- **strip**: a bar along a smooth curve through all points of `path`, its top at the path. `along`: runs beside another strip, `side` metres to the right (a list = several), `lift` metres higher, `from`/`to` metres along it. `dash` [on, off]; `color` as a list with `every`. Also `thick`, `skin`, `finish`, `picture`, `solid`, `hidden` (only a path, for example for a camera). Rails, pipes, walls, bridges and guard rails are strips too: thin, high, with `lift`.
- Any thing with `along` + `every` is a row of copies `id.0`, `id.1`... that face along the path (left of it the other way), `spread` metres of disorder.
- Any thing with `scatter` (how many, up to 5000) is spread over the land or `in` [x from, z from, x to, z to], `away` metres from every strip, not on cliffs. Scattered decor costs almost nothing to draw: only what is within sight is drawn, far trees in a simpler shape.
- Decor lets everybody walk through it; `"solid": true` gives trees, rocks, lamps, benches... a body (the trunk, not the leaves).

- `"look": { "view": 800 }`: how many metres one can see before everything fades into the air (260). More for flying, racing and views from mountains, less for fog and weak devices. Haze, drawing distance and far shapes follow by themselves.

## A world without an end

`"size": "endless"` in the land, and in logic.js one function that says what a square of the world holds:
```js
export function area(sim, a) {            // a.x, a.z: which square (0, 0 is the start). a.size: metres. a.at: [x, z] of its middle
  const list = [{ id: 'pine', kind: 'decor', model: 'pine', scatter: 20, solid: true }, { id: 'coin', kind: 'coin', scatter: 1 }];
  if (a.rnd() < 0.1) list.push({ id: 'hut', kind: 'decor', model: 'cabin', at: [a.rnd(-10, 10), 0], yaw: a.rnd(0, 360) }, { id: 'wolf', kind: 'walker', at: [6, 6] });
  return list;                            // things as in scene.json; "at" in metres from the MIDDLE OF THE SQUARE, [x, z] stands on the ground
}
```
- Squares appear and vanish around the player by themselves, a little per frame. Speed and memory do not depend on how far one goes. Example: `showcase/ours/wander`.
- `a.rnd(from, to)` gives the same numbers for the same square every time: use it instead of Math.random, and decide only by `a`, because a square is made again whenever somebody comes back. For woods, deserts, villages: a smooth formula of a.x and a.z.
- Ids get the square added: `coin.3.-2`. `sim.ids('coin')` lists all that are there now. What was taken or removed stays gone; what moved starts again at its place; who follows the player stays with them.
- `scatter` without `in` fills the square. Squares are 48 to 160 m, larger with a larger `view`; `"area": 60` in scene.json fixes it, so that woods stay as dense when `view` changes. Without a land it works too: boxes over the sea, a city, space.
- Roads and rivers (`strip`), lights, effects and models belong in scene.json; a road may be kilometres long, or have no end (next line). .glb files of walkers go into `"assets"`. lamp and lantern glow in a square but light nothing.
- A road or river without an end: `{ "id": "road", "kind": "strip", "endless": true, "width": 9, "path": [[0,0], [60,220], [-40,430], [0,640]] }`. The path is a pattern that goes on for ever both ways; its last point is the first of the next round, at least 100 m from the start, better 600. It needs `"size": "endless"` or `area()`. Lamps, trees and cars along it come from `area()`: `{ id: 'lamp', kind: 'decor', model: 'lamp', along: 'road', side: -5, every: 30 }`; cars drive on it with `follow`.
- `win`: "none", "goal", or `sim.win()` in tick(); there is no "all-coins". `"map": true` shows 120 m around the player. `dango check` also tries 200 squares far away.
- Up to some 20 km from the start everything is exact; much farther out movement starts to tremble.

In logic.js: `sim.ground(x, z)` height or null; `sim.strip('road')`: `.length`, `.at(s, side, up)` -> { at, dir, yaw, slope }, `.near(place, lastS)` -> { s, side, up, distance }. s = metres from the start. Laps, wrong way, off the road, trains and camera rides need nothing else; pass the last `s` when a road comes near itself.
