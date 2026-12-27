Fields of scene.json. Each costs nothing unless used.
- `"weather": "rain"` or amounts `{ "rain": 1, "fog": 0.4 }`: rain (also wets the ground: puddles, reflections), storm, snow (also covers what faces up), fog, petals, leaves, fireflies, dust, lightning, wet, wind. Roofs keep rain and snow out.
- `"style"`: toon, ink, oil, pixel, comic, sketch, crt, film, noir, dream.
- More `kind`s in `things`, only to be seen:
  `{ "id": "l", "kind": "light", "at": [0,3,0], "color": "#ffd9a0", "power": 1, "reach": 8, "flicker": 0 }`
  `{ "id": "n", "kind": "neon", "text": "酒場", "at": [0,3,-4], "color": "#ff4fa3", "size": 0.8 }` (size = letter height; `down` true writes downwards, `board` false drops the dark plate; faces +z, turn with `yaw`; stands 0.1 in front of the wall)
  `{ "id": "f", "kind": "effect", "effect": "fire", "at": [0,0,0], "size": 1 }`: fire, smoke, steam, sparks, mist, portal, shaft (sunbeam through a window: `at` its middle, `box` [width, height, length]; follows `look.sun`).

