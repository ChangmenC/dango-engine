"""Runs inside Blender: open or import a file, turn physics settings into glTF extras, export a plain GLB.
Never saves the source file. Usage: blender -b --factory-startup --disable-autoexec -P blender_to_glb.py -- in out.glb [{"faces": 20000, "materials": 1024, "sim": [1, 80]}]"""
import bpy, json, math, os, sys
src, out, *more = sys.argv[sys.argv.index("--") + 1:][:3]; opt = json.loads(more[0]) if more else {}
ext = os.path.splitext(src)[1].lower()
def bvh_size(f):
    """Motion capture comes in metres, centimetres or inches, with y or z up: brought to the size of a person that stands."""
    lo = hi = None; up = []; name = ""; head = foot = None
    for line in open(f, encoding="utf-8", errors="replace"):
        w = line.split()
        if not w: continue
        if w[0] == "MOTION": break
        if w[0] == "OFFSET": up[-1] = [a + float(b) for a, b in zip(up[-2] if len(up) > 1 else (0, 0, 0), w[1:4])]; lo = [min(a, b) for a, b in zip(lo or up[-1], up[-1])]; hi = [max(a, b) for a, b in zip(hi or up[-1], up[-1])]; head = up[-1] if "head" in name else head; foot = up[-1] if "foot" in name or "ankle" in name else foot
        elif w[0] in ("ROOT", "JOINT"): name = " ".join(w[1:]).lower()
        elif w[0] == "{": up.append([0, 0, 0])
        elif w[0] == "}": up.pop()
    z = bool(head and foot) and abs(head[2] - foot[2]) > abs(head[1] - foot[1])
    return {"global_scale": 1.7 / max(0.001, max(b - a for a, b in zip(lo, hi))), "axis_up": "Z" if z else "Y", "axis_forward": "Y" if z else "-Z"}
if ext == ".blend":
    bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ops = {".fbx": lambda: bpy.ops.wm.fbx_import(filepath=src) if hasattr(bpy.ops.wm, "fbx_import") else bpy.ops.import_scene.fbx(filepath=src),
           ".obj": lambda: bpy.ops.wm.obj_import(filepath=src), ".stl": lambda: bpy.ops.wm.stl_import(filepath=src),
           ".bvh": lambda: bpy.ops.import_anim.bvh(filepath=src, **bvh_size(src), use_fps_scale=False, update_scene_fps=True, update_scene_duration=True),
           ".ply": lambda: bpy.ops.wm.ply_import(filepath=src), ".glb": lambda: bpy.ops.import_scene.gltf(filepath=src), ".gltf": lambda: bpy.ops.import_scene.gltf(filepath=src),
           ".usd": lambda: bpy.ops.wm.usd_import(filepath=src), ".usda": lambda: bpy.ops.wm.usd_import(filepath=src), ".usdc": lambda: bpy.ops.wm.usd_import(filepath=src), ".usdz": lambda: bpy.ops.wm.usd_import(filepath=src)}
    if ext not in ops:
        raise SystemExit(f"DANGO_ERROR unsupported file type {ext}")
    ops[ext]()
C = bpy.context; D = bpy.data; S = C.scene; notes = []
meshes = lambda: [o for o in S.objects if o.type == "MESH" and o.visible_get()]
def alone(o):
    for x in S.objects: x.select_set(False)
    o.select_set(True); C.view_layer.objects.active = o
tris = lambda: sum(len(p.vertices) - 2 for o in meshes() for p in o.data.polygons)

def thin(limit):
    """Fewer triangles; shapes that are already simple keep theirs."""
    have = tris()
    if have <= limit: notes.append(f"{have} triangles, nothing to remove"); return
    bpy.ops.object.select_all(action="DESELECT"); big = [o for o in meshes() if len(o.data.polygons) > 60]; small = have - sum(len(p.vertices) - 2 for o in big for p in o.data.polygons)
    share = max(0.02, (limit - small) / max(1, have - small)); done = set()
    for o in big:
        if o.data in done or o.data.shape_keys: continue
        done.add(o.data); m = o.modifiers.new("thin", "DECIMATE"); m.ratio = share; m.use_collapse_triangulate = True
        while o.modifiers[0] != m: bpy.ops.object.modifier_move_up({"object": o}, modifier=m.name) if False else o.modifiers.move(o.modifiers.find(m.name), 0)
    C.view_layer.update(); dg = C.evaluated_depsgraph_get(); notes.append(f"{have} -> about {sum(len(p.vertices) - 2 for o in meshes() for p in o.evaluated_get(dg).data.polygons)} triangles")

PLAIN = {"TEX_IMAGE", "NORMAL_MAP", "UVMAP", "SEPARATE_COLOR", "BSDF_PRINCIPLED", "OUTPUT_MATERIAL"}
def shader(m): return next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m and m.use_nodes else None
def lost(m):
    """True if the web cannot show this material as it is: it is computed by nodes."""
    b = shader(m)
    if not b: return bool(m and m.use_nodes and any(n.type.startswith("BSDF") for n in m.node_tree.nodes))
    todo, seen = [l.from_node for i in b.inputs if i.name in ("Base Color", "Roughness", "Metallic", "Normal") for l in i.links], set()
    while todo:
        n = todo.pop()
        if n in seen: continue
        seen.add(n)
        if n.type not in PLAIN: return True
        todo += [l.from_node for i in n.inputs for l in i.links]
    return False
def paint(size):
    """Materials made of nodes become pictures: colour, roughness, metal, relief."""
    S.render.engine = "CYCLES"; S.cycles.samples = 16; S.cycles.use_denoising = False; b = S.render.bake; b.margin = 8; b.use_selected_to_active = False; n = 0
    for o in meshes():
        if not any(lost(s.material) for s in o.material_slots): continue
        n += 1; alone(o)
        if o.data.users > 1: o.data = o.data.copy()
        for s in o.material_slots: s.material = s.material.copy() if s.material else D.materials.new("blank")
        u = o.data.uv_layers; old = u.active.name if len(u) else None; u.new(name="paint"); u.active = u["paint"]
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT"); bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.004); bpy.ops.object.mode_set(mode="OBJECT"); pics = {}
        for part, sock, data in (("color", "Base Color", False), ("rough", "Roughness", True), ("metal", "Metallic", True), ("relief", "Normal", True)):
            im = D.images.new(f"{o.name}_{part}", size, size, is_data=data); used = False
            for s in o.material_slots:
                t = s.material.node_tree; ns = t.nodes; p = shader(s.material); x = ns.new("ShaderNodeTexImage"); x.image = im; ns.active = x; end = next((k for k in ns if k.type == "OUTPUT_MATERIAL" and k.is_active_output), None) or ns.new("ShaderNodeOutputMaterial")
                if part == "relief":
                    if p: t.links.new(p.outputs[0], end.inputs[0]); used |= bool(p.inputs["Normal"].links)
                    continue
                e = ns.get("dango_e") or ns.new("ShaderNodeEmission"); e.name = "dango_e"; [t.links.remove(l) for l in e.inputs[0].links]
                if p:
                    i = p.inputs[sock]
                    if i.links: t.links.new(i.links[0].from_socket, e.inputs[0]); used = True
                    else: v = i.default_value; e.inputs[0].default_value = tuple(v) if hasattr(v, "__len__") else (v, v, v, 1); used |= part == "color" or (part == "metal" and v > 0) or part == "rough"
                t.links.new(e.outputs[0], end.inputs[0])
            if not used: D.images.remove(im); continue
            bpy.ops.object.bake(type="NORMAL" if part == "relief" else "EMIT", uv_layer="paint"); im.pack(); pics[part] = im
        m = D.materials.new(f"{o.name}_painted"); m.use_nodes = True; t = m.node_tree; p = shader(m); first = shader(o.material_slots[0].material)
        if first:
            for k in ("Coat Weight", "Coat Roughness", "Alpha", "IOR", "Transmission Weight", "Emission Strength"):
                if k in p.inputs and not first.inputs[k].links: p.inputs[k].default_value = first.inputs[k].default_value
            if not first.inputs["Emission Color"].links: p.inputs["Emission Color"].default_value = first.inputs["Emission Color"].default_value
        for part, sock in (("color", "Base Color"), ("rough", "Roughness"), ("metal", "Metallic")):
            if part in pics: x = t.nodes.new("ShaderNodeTexImage"); x.image = pics[part]; t.links.new(x.outputs[0], p.inputs[sock])
        if "relief" in pics: x = t.nodes.new("ShaderNodeTexImage"); x.image = pics["relief"]; k = t.nodes.new("ShaderNodeNormalMap"); t.links.new(x.outputs[0], k.inputs["Color"]); t.links.new(k.outputs[0], p.inputs["Normal"])
        o.data.materials.clear(); o.data.materials.append(m)
        for q in o.data.polygons: q.material_index = 0
        if old: o.data.uv_layers.remove(o.data.uv_layers[old])
    notes.append(f"{n} objects had materials made of nodes: painted as {size} px pictures")

def play(a, b):
    """What the simulation does becomes an animation: rigid bodies as keys, cloth and soft bodies as shapes."""
    S.frame_start, S.frame_end = a, b; hard = [o for o in meshes() if o.rigid_body and o.rigid_body.type == "ACTIVE"]; soft = [o for o in meshes() if any(m.type in ("CLOTH", "SOFT_BODY") for m in o.modifiers)]
    if not hard and not soft: raise SystemExit("DANGO_ERROR --sim: the file has no active rigid body, cloth or soft body")
    if S.rigidbody_world: S.rigidbody_world.point_cache.frame_start, S.rigidbody_world.point_cache.frame_end = a, b
    for o in soft:
        for m in o.modifiers:
            if m.type in ("CLOTH", "SOFT_BODY"): m.point_cache.frame_start, m.point_cache.frame_end = a, b
    gap = max(1, math.ceil((b - a) / 40)); places = {o: [] for o in hard}; shapes = {o: [] for o in soft}
    for f in range(a, b + 1):
        S.frame_set(f); dg = C.evaluated_depsgraph_get()
        for o in hard: places[o].append(o.evaluated_get(dg).matrix_world.copy())
        if (f - a) % gap == 0:
            for o in soft: e = o.evaluated_get(dg); shapes[o].append((f, D.meshes.new_from_object(e, preserve_all_data_layers=True, depsgraph=dg)))
    S.frame_set(a)
    for o in hard:
        alone(o); bpy.ops.rigidbody.object_remove(); o.animation_data_clear(); o.rotation_mode = "QUATERNION"; last = None
        for i, m in enumerate(places[o]):
            o.matrix_world = m; q = o.rotation_quaternion.copy()
            if last and last.dot(q) < 0: q.negate(); o.rotation_quaternion = q
            last = q; o.keyframe_insert("location", frame=a + i); o.keyframe_insert("rotation_quaternion", frame=a + i)
        o["collider"] = "none"
    for o in soft:
        frames = shapes[o]; o.modifiers.clear(); o.data = frames[0][1]; o.shape_key_add(name="Basis")
        for f, me in frames[1:]:
            k = o.shape_key_add(name=f"f{f}", from_mix=False); co = [0.0] * (3 * len(me.vertices)); me.vertices.foreach_get("co", co); k.data.foreach_set("co", co)
            for g, v in ((f - gap, 0), (f, 1), (f + gap, 0)):
                if v or f != frames[-1][0] or g < f: k.value = v; k.keyframe_insert("value", frame=g)  # the last shape stays
        act = o.data.shape_keys.animation_data.action; curves = act.fcurves if hasattr(act, "fcurves") else [c for l in act.layers for s in l.strips for bag in s.channelbags for c in bag.fcurves]
        for c in curves:
            for p in c.keyframe_points: p.interpolation = "LINEAR"
        o["collider"] = "none"
    S.frame_set(a); notes.append(f"simulation of {len(hard)} rigid and {len(soft)} soft things, frames {a}-{b}, is now the clip \"sim\"; run it with \"play\": true or sim.act(model id)")

if opt.get("faces"): thin(opt["faces"])
if opt.get("materials"): paint(opt["materials"])
if opt.get("sim"): play(*opt["sim"])
SHAPES = {"BOX": "box", "MESH": "mesh"}
report = []
for o in S.objects:
    if o.type != "MESH":
        continue
    rb = o.rigid_body
    if rb and "collider" not in o:
        o["collider"] = SHAPES.get(rb.collision_shape, "hull")
        if rb.type == "ACTIVE" and rb.enabled and not rb.kinematic:
            o["mass"] = rb.mass
            if o["collider"] == "mesh":
                o["collider"] = "hull"  # moving triangle meshes are not solid
    report.append({"name": o.name, "size": [round(v, 3) for v in o.dimensions], **{k: o[k] for k in ("collider", "kind", "mass", "power") if k in o}})
moves = [o for o in S.objects if o.type == "ARMATURE" and o.animation_data and o.animation_data.action]
if moves and not report: notes.append(f"no meshes, only movement: for \"clips\" of a person ({len(moves[0].data.bones)} bones)")
elif not report:
    raise SystemExit("DANGO_ERROR the file has no mesh objects")
anim = {"export_animation_mode": "SCENE", "export_anim_scene_split_object": False, "export_force_sampling": True, "export_morph_normal": True} if opt.get("sim") else {}
if opt.get("sim"): S.name = "sim"
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_extras=True, export_apply=not any(o.data.shape_keys for o in meshes()) if opt.get("sim") else True, export_yup=True, export_cameras=False, export_lights=False, use_visible=True, **anim)
print("DANGO_RESULT " + json.dumps({"parts": report, "notes": notes}, ensure_ascii=False))
