# Changing the engine itself

Making a game needs none of this: `dango start`.

- Where is what: line 2 of every file in `engine/` and line 1 in `tools/` say what it does (`head -2 engine/*.js`). `engine/schema.js` holds every field of scene.json with its default, `engine/sim.js` the rules without a picture, `engine/look.js` light and sky, `engine/view.js` the page. `attach/` is the part for existing Three.js projects, `debug/` can be left out.
- The simulation must give the same steps in Node and in the browser: no Math.random, no Date, no `**` in engine/sim.js and what it imports.
- A new field: schema.js (with an error that says what to write instead), one line in the manual it belongs to, a test. Common things take one line in scene.json; rare things stay plain Three.js.
- What nobody uses must cost nothing: load it with `import()` when a scene asks for it.
- `npm test` runs everything. For one part: `node --test test/<name>.test.js`. A change to the picture also needs a look at `dango shot --full`.
