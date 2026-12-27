// Only drawing: tiled roof caps, tracer, sparks, crosshair mark, red edge when hurt.
export function start(ctx) {
  const { THREE, stage, scene, puffs } = ctx;
  // ---- roofs: two slopes, rows of round tiles, a ridge
  const slope = new THREE.MeshStandardMaterial({ color: '#2c3038', roughness: 0.75 });
  const tile = new THREE.MeshStandardMaterial({ color: '#454b57', roughness: 0.55 });
  const slabs = [], rolls = [], ridges = [];
  const roof = (x, z, w, d, y, over, rise) => {
    const along = w >= d, len = (along ? w : d) + (over > 1 ? 1 : 0.3), half = (along ? d : w) / 2 + over;
    const run = Math.hypot(half, rise), tilt = Math.atan2(rise, half), turn = along ? 0 : Math.PI / 2;
    const place = (list, u, v, h, sx, sy, sz, rx) => { // u along the wall, v across
      const m = new THREE.Object3D(); m.rotation.order = 'YXZ'; m.rotation.set(rx, turn, 0);
      m.position.set(x + (along ? u : v), y + h, z + (along ? v : -u)); m.scale.set(sx, sy, sz); m.updateMatrix(); list.push(m.matrix); };
    for (const s of [-1, 1]) {
      place(slabs, 0, s * half / 2, rise / 2, len, 0.09, run, s * tilt);
      const n = Math.round(len / 0.36);
      for (let i = 0; i <= n; i++) place(rolls, (i / n - 0.5) * (len - 0.1), s * half / 2, rise / 2 + 0.05, 1, 1, run + 0.06, s * tilt);
    }
    place(ridges, 0, 0, rise + 0.07, len + 0.1, 0.24, 0.26, 0);
  };
  const box = (t) => [t.at[0], t.at[2], t.box[0], t.box[2], t.at[1] + t.box[1] / 2];
  for (const t of scene.things) {
    if (/^wall/.test(t.id)) roof(...box(t), 0.35, 0.42);
    if (/^house/.test(t.id)) roof(...box(t), 1.4, 2.6);
    if (/^beam\d/.test(t.id)) { const [x, z, w, , y] = box(t); roof(x, z, w + 0.6, 1.2, y, 0.9, 0.95); }
  }
  const stone = new THREE.MeshStandardMaterial({ color: '#8f8f8a', roughness: 0.9, flatShading: true }), hat = new THREE.CylinderGeometry(0.09, 0.6, 0.26, 4).rotateY(Math.PI / 4), knob = new THREE.SphereGeometry(0.085, 12, 8), hats = [], knobs = [];
  for (const t of scene.things) if (/^torog/.test(t.id)) { const [x, z, , , y] = box(t); hats.push(new THREE.Matrix4().makeTranslation(x, y + 0.13, z)); knobs.push(new THREE.Matrix4().makeTranslation(x, y + 0.31, z)); }
  const put = (geo, mat, list) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((x, i) => m.setMatrixAt(i, x)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; stage.add(m); };
  const cube = new THREE.BoxGeometry(1, 1, 1), roll = new THREE.CylinderGeometry(0.065, 0.065, 1, 8).rotateX(Math.PI / 2);
  put(cube, slope, slabs); put(roll, tile, rolls); put(cube, tile, ridges); put(hat, stone, hats); put(knob, stone, knobs);
  // ---- tracer
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 1), new THREE.MeshBasicMaterial({ color: '#ffe2a0', transparent: true, opacity: 0.8 }));
  beam.visible = false; stage.add(beam); let beamT = 0;
  // ---- on the glass
  const el = (css) => { const e = document.createElement('div'); e.style.cssText = 'position:fixed;pointer-events:none;z-index:0;opacity:0;' + css; document.body.append(e); return e; };
  const red = el('inset:0;background:radial-gradient(ellipse at center,transparent 45%,rgba(190,10,10,.75))');
  const mark = el('left:50%;top:50%;width:30px;height:30px;margin:-15px;background:linear-gradient(45deg,transparent 47%,#fff 47%,#fff 53%,transparent 53%),linear-gradient(-45deg,transparent 47%,#fff 47%,#fff 53%,transparent 53%);-webkit-mask:radial-gradient(circle,transparent 30%,#000 32%);mask:radial-gradient(circle,transparent 30%,#000 32%)');
  const cross = el('left:50%;top:50%;width:26px;height:26px;margin:-13px;opacity:.85;filter:drop-shadow(0 0 1px #000);background:linear-gradient(#fff,#fff) 50% 0/2px 7px no-repeat,linear-gradient(#fff,#fff) 50% 100%/2px 7px no-repeat,linear-gradient(#fff,#fff) 0 50%/7px 2px no-repeat,linear-gradient(#fff,#fff) 100% 50%/7px 2px no-repeat');
  let redT = 0, markT = 0;
  return {
    tick({ dt, events }) {
      const v = ctx.sim.state.vars;
      for (const e of events) {
        const type = e.type ?? e[0];
        if (type === 'shot' && v.last) {
          const m = ctx.hand ? ctx.hand.at(0.22, -0.2, -1.4) : null, a = v.last.at;
          if (m) { const [x, y, z] = m.toArray ? m.toArray() : m; puffs.flash(x, y, z, 0.22, '#ffd27a');
            beam.position.set((x + a[0]) / 2, (y + a[1]) / 2, (z + a[2]) / 2); beam.lookAt(a[0], a[1], a[2]); beam.scale.z = Math.hypot(a[0] - x, a[1] - y, a[2] - z); beam.visible = true; beamT = 0.05; }
          if (v.last.foe) { puffs.flash(...a, 0.5, '#ffb070'); puffs.burst(...a, 12, ['#ff5040', '#ffc070', '#7a1010'], { size: 0.06, sp: 3, up: 2, life: 0.45 }); markT = 0.18; }
          else if (v.last.wall) puffs.burst(...a, 8, ['#d8cfc0', '#8f877a'], { size: 0.05, sp: 2, up: 1.5, life: 0.4 });
        }
        if (type === 'hurt') redT = 0.5;
      }
      beamT -= dt; if (beamT <= 0) beam.visible = false;
      redT = Math.max(0, redT - dt); markT = Math.max(0, markT - dt);
      red.style.opacity = Math.max(redT * 2, v.hp <= 30 ? 0.35 : 0); mark.style.opacity = markT > 0 ? 1 : 0;
    },
    restart() { redT = markT = beamT = 0; beam.visible = false; },
  };
}
