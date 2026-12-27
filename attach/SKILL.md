---
name: dango-threejs
description: Work on an existing Three.js project with the `dango` tool - find which source line makes an object in the picture, change values live and save them to source, play the page, and check edits by replaying before/after. Use for any change, bug or question in a Three.js / WebGL project that has a `.dango` folder.
---
Six commands (`dango <command>`, or the MCP tools of the same names). The page stays open between them.

1. `dango map`: files, what each makes, keys, buttons. Read this instead of the sources.
2. `dango play "<steps>" --keep before`: go to where the change will be visible, look at the picture, and keep the moment **before editing**.
3. `dango find "at 0.4 0.6"` (a spot in the picture, 0..1), `dango find <word>`, `dango find "#12"`: the object, its source statement and its parameters.
4. One value: `dango set 12 material.roughness 0.6 --save`. It edits that one number in the source, or says which statement computes it. Look for the best value without `--save` first; that is instant.
   Anything bigger: read with `dango code file:line:col` and edit the source file normally.
5. `dango diff`: rebuilds, replays, and lists what changed, where, and errors. Changed areas you did not intend are bugs. Open the picture it names only when the text leaves a doubt.

Steps: `click <button text>` or `click .5 .5`; `key KeyW 60` or `key ShiftLeft+KeyW 60`; `wait 30`; `mouse x y`; `drag x y x y`; `wheel n`; `look 1,3,5 -> 0,1,0 30` puts the camera anywhere (30 = field of view, optional) (`look off` gives it back), `look #12` or `look #12 0,2,5` follows an object from that offset; `ui off` / `ui on` hides the page's HTML so it does not cover the view; `where #12 #15` prints those objects' positions at that moment (walk against a wall: `where #5; key KeyW 90; where #5`); `js <code>` must be last and prints its value. 60 frames are one second, and time only passes during steps.
Source lines can be thousands of characters long. `cat` and `grep` on them cost ten times more than `dango find paint`, `dango find "/KeyA|KeyD/"`, `dango find "cat.position in game.js"`: they print the whole statement around each hit and skip files the page does not use. `dango` output is already short; do not pipe it through `cut` or `head`. `dango code` shows more around a hit.
Pictures are 800 wide to save tokens; `snap` steps collect up to 9 moments or views on one sheet (`look ...; snap; look ...; snap`), much cheaper than separate pictures; `--crop "0.3 0.5 0.3"` gives a sharp detail around a spot. `find "at x y"` also tells the colour there, so a colour needs no picture. `click x y` and `mouse x y` really move the mouse, so in games with mouse look they also turn the view; the first `mouse` often only sets the starting point, the second one turns. Put several steps and checks into one shell call.
Small pictures are for finding your way, not for judging the result: before you finish, look once at everything you changed, sharp (`--crop` or `--full`) and from the distance a user sees it. Never drop detail, lighting or effects to save tokens.
Placing something: `find "ground x z"` lists the surface heights there, `find "box x,y,z x,y,z"` lists what already reaches into that space, `find "near x y z"` what is closest. Do not write scripts for this.
Groups move together: `find "#12"` lists "inside #7 ..."; set the position of #7 to move the whole thing.
First time in a project: `dango open index.html --build "<build command>" --start "click Start; wait 60"`.
