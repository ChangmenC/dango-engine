# dango cars: driving, traffic, races, chasing camera, small map

A car that the player drives, rivals that drive by themselves, laps, places, a map (needs a strip "road", see `dango land`; cars also drive on boxes and models):
```json
"player": { "drive": "me" }, "win": "track", "track": { "path": "road", "laps": 3 }, "map": true, "sound": true,
"things": [
  { "id": "me", "kind": "car", "body": "sport", "along": "road", "at": 20, "side": 1.6, "color": "#c8202c" },
  { "id": "rival", "kind": "car", "along": "road", "from": 28, "to": 42, "every": 7, "side": [-1.6, 1.6], "follow": "road", "speed": 20 } ]
```
Built in: springs, grip and sliding, handbrake (Space), steering that fits the speed, tyre marks, smoke, brake lights, engine and tyre sound, speedometer, chasing camera, getting back on the wheels. WASD, arrows, touch and controllers steer.

- **car**: `at` = the ground under it (or `along` a strip with `at` metres / `from` `to` `every`; faces along it), `yaw`. `body` sport, hatch, suv, pickup, van, or `model` "car.glb" (parts called wheel... turn; `turn` degrees if it looks aside) with `size` [w, h, l]. `color`, `finish` (carpaint; chrome, gold...). Feel: `speed` top m/s (30 = 108 km/h), `power` m/s² (9), `grip` (1; 0.5 ice, 1.6 racing), `mass` 1200. Let people tune these with F2.
- `follow`: a strip it drives along for ever, `side` metres to the right of its middle: traffic and rivals. Brakes before bends, goes round others. For traffic the other way give a second strip with the points in reverse. Works on `endless` roads too (dango land); there the traffic is a car row in `area()` with `along`, `every`, `follow`.
- **track**: counts laps on a loop (or the way along an open strip) for the player and everybody who follows it; cutting across does not count. Events `lap`, `finish` { lap, time }. `sim.race.of.player` { lap, place, progress, times, off (metres from the middle), wrong, done }, `sim.race.order`.
- **camera**: `"camera": { "chase": true }` follows behind whoever is played, on foot too; `offset` [aside, up, behind]. While driving it does so by itself, unless `chase` is false. It keeps out of walls and hills. With `"orbit": true` people can look around.
- **map**: `true` = the whole level, or `{ "size": 80 }` metres around the player, `"turn": true` turns with them, `"show": ["coin", "foe"]` kinds or ids to mark.

In logic.js: `sim.drive('van')` gets in, `sim.drive(null)` gets out; `sim.driving` id or null; `sim.car(id)` { speed, steer, gas, slip, grounded, yaw }; `sim.steer(id, { gas, brake, turn, hand })` drives a car from your rules, null hands it back; `sim.recover(id)` back on the road. Events: `crash` { speed, at }, `ram` (id = the walker that was hit, by, speed), `in`, `out`. A sound that lasts, for anything: `sim.hum('drill', { wave: 'sawtooth', pitch: 120, gain: 0.3, at: id })` again and again to change it, `sim.hum('drill', null)` ends it.
Get in with F: `if (sim.pressed) sim.drive(sim.driving ? null : sim.near('player', 4, 'car')[0] ?? null);`
