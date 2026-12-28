"""Runs inside Blender: works out once how lamps and glowing things light a model, with bounces and soft shadows, and stores it as a picture.
blender -b --factory-startup -P bake_light.py -- job.json      job: { glb, out, picture, size, samples, lights: [{at,color,power}] }  (Y up, metres)"""
import bpy, json, math, os, sys, time
import numpy as np
from mathutils import Vector
job = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8")); D = bpy.data; t0 = time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); C = bpy.context; S = C.scene; bpy.ops.import_scene.gltf(filepath=job["glb"])
say = lambda *a: print(">>", *a, round(time.time() - t0, 1), "s", flush=True)
hint = lambda o: o.get("hidden") or o.name.upper().startswith(("COL_", "UCX_", "UBX_", "USP_", "UCP_")) or o.name.lower().rstrip("0123456789._").endswith(("colonly", "-water", "_water"))
every = [o for o in S.objects if o.type == "MESH"]
for o in every:
    if hint(o): o.hide_render = True; o.hide_set(True)
still = [o for o in every if not hint(o) and len(o.data.polygons) and not any(m.type == "ARMATURE" for m in o.modifiers) and not o.get("mass") and "rigid" not in o.name.lower()]
if not still: raise SystemExit("DANGO_ERROR nothing in this model stands still")
clear = lambda m: m and m.use_nodes and any(n.type == "BSDF_PRINCIPLED" and (n.inputs["Alpha"].default_value < 0.6 or n.inputs["Transmission Weight"].default_value > 0.5) for n in m.node_tree.nodes)
for m in D.materials:
    if clear(m):  # glass lets the light through
        nt = m.node_tree; b = nt.nodes.new("ShaderNodeBsdfTransparent"); b.name = "dango_glass"; end = next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs[0]; b["was"] = end.links[0].from_node.name; nt.links.new(b.outputs[0], end)
still = [o for o in still if not o.material_slots or not all(clear(s.material) for s in o.material_slots)]
C.view_layer.objects.active = still[0]; [o.select_set(o in still) for o in S.objects if not o.hide_get()]
bpy.ops.object.make_single_user(object=False, obdata=True)
for o in still:
    u = o.data.uv_layers
    if not len(u): u.new(name="UVMap")
    while len(u) > 1: u.remove(u[-1])
    u.new(name="light"); u.active = u["light"]
bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.0, area_weight=0.0, correct_aspect=False, scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT"); bpy.ops.uv.average_islands_scale(); say("unfolded")
bpy.ops.uv.pack_islands(udim_source="CLOSEST_UDIM", rotate=True, scale=True, margin_method="FRACTION", margin=2.0 / job["size"], shape_method="AABB"); bpy.ops.object.mode_set(mode="OBJECT"); say("packed", len(still), "objects")
for l in job["lights"]:
    x, y, z = l["at"]; kind = "AREA" if l.get("panel") else "SPOT" if l.get("to") else "POINT"; d = D.lights.new("l", kind); d.color = l["color"]; d.energy = l["power"] * 4 * math.pi; o = D.objects.new("l", d); S.collection.objects.link(o); o.location = (x, -z, y)
    if kind == "AREA": d.shape = "RECTANGLE"; d.size, d.size_y = l["panel"]
    else: d.shadow_soft_size = 0.15
    if kind == "SPOT": d.spot_size = math.radians(min(160, 2 * l.get("angle", 30))); d.spot_blend = 0.45
    if l.get("to"): x, y, z = l["to"]; o.rotation_euler = (Vector((x, -z, y)) - o.location).to_track_quat("-Z", "Y").to_euler()
S.world = D.worlds.new("w"); S.world.color = (0, 0, 0)
S.render.engine = "CYCLES"; device = "CPU"
try:
    p = C.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try: p.compute_device_type = kind
        except TypeError: continue
        p.get_devices()
        if any(d.type == kind for d in p.devices):
            for d in p.devices: d.use = d.type == kind
            S.cycles.device = "GPU"; device = kind; break
except Exception as e: print("no graphics card for Cycles:", e)
c = S.cycles; c.samples = job["samples"]; c.use_adaptive_sampling = False; c.max_bounces = 5; c.diffuse_bounces = 4; c.sample_clamp_indirect = 3; c.caustics_reflective = c.caustics_refractive = False; c.use_denoising = False
b = S.render.bake; b.margin = 6; b.margin_type = "EXTEND"; b.use_clear = True; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False
N = job["size"]; im = D.images.new("light", N, N, float_buffer=True, is_data=True); blank = D.materials.new("blank"); blank.use_nodes = True
for o in still:
    if not o.material_slots: o.data.materials.append(blank)
    for s in o.material_slots:
        if s.material is None: s.material = blank
for m in {s.material for o in still for s in o.material_slots}:
    n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = im; n.name = "dango_light"; m.node_tree.nodes.active = n
# One joined copy instead of many objects: Blender goes over the whole picture once per object.
for o in S.objects: o.select_set(o in still)
C.view_layer.objects.active = still[0]; bpy.ops.object.duplicate(linked=False); bpy.ops.object.join(); whole = C.view_layer.objects.active
for o in still: o.hide_render = True
bpy.ops.object.bake(type="DIFFUSE", uv_layer="light", pass_filter={"DIRECT", "INDIRECT"}); say("light worked out on", device)
D.objects.remove(whole); a = np.empty(N * N * 4, "f4"); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[..., :3]
def denoise(a):
    n = D.images.new("n", N, N, float_buffer=True, is_data=True); n.pixels.foreach_set(np.dstack([a, np.ones((N, N), "f4")]).ravel()); s = D.scenes.new("dn"); f = job["picture"] + ".exr"; n.filepath_raw = f; n.file_format = "OPEN_EXR"; n.save(); n = D.images.load(f); n.colorspace_settings.name = "Non-Color"
    if hasattr(s, "compositing_node_group"): g = D.node_groups.new("dn", "CompositorNodeTree"); g.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor"); s.compositing_node_group = g; out = g.nodes.new("NodeGroupOutput")
    else: s.use_nodes = True; g = s.node_tree; g.nodes.clear(); out = g.nodes.new("CompositorNodeComposite")
    i = g.nodes.new("CompositorNodeImage"); i.image = n; d = g.nodes.new("CompositorNodeDenoise"); g.links.new(i.outputs[0], d.inputs[0]); g.links.new(d.outputs[0], out.inputs[0])
    k = D.objects.new("c", D.cameras.new("c")); s.collection.objects.link(k); s.camera = k; r = s.render; r.engine = "BLENDER_WORKBENCH"; r.resolution_x = r.resolution_y = N; r.resolution_percentage = 100; s.view_settings.view_transform = "Raw"; r.image_settings.file_format = "OPEN_EXR"; r.image_settings.color_depth = "32"; r.filepath = f
    bpy.ops.render.render(write_still=True, scene=s.name); q = D.images.load(f, check_existing=False); q.colorspace_settings.name = "Non-Color"; b = np.empty(N * N * 4, "f4"); q.pixels.foreach_get(b); os.remove(f); return b.reshape(N, N, 4)[..., :3]
try: a = denoise(a); say("smoothed")
except Exception as e: print("not smoothed:", e)
top = float(min(12, max(0.5, np.percentile(a.max(2), 99.7)))); q = np.sqrt(np.clip(a / top, 0, 1)); out = D.images.new("out", N, N, is_data=True); out.pixels.foreach_set(np.dstack([q, np.ones((N, N), "f4")]).astype("f4").ravel())
out.filepath_raw = job["picture"]; out.file_format = "WEBP"; out.save(quality=93)
for m in D.materials:
    if m.use_nodes and "dango_light" in m.node_tree.nodes: m.node_tree.nodes.remove(m.node_tree.nodes["dango_light"])
for m in D.materials:
    if m.use_nodes and "dango_glass" in m.node_tree.nodes: nt = m.node_tree; b = nt.nodes["dango_glass"]; nt.links.new(nt.nodes[b["was"]].outputs[0], next(n for n in nt.nodes if n.type == "OUTPUT_MATERIAL").inputs[0]); nt.nodes.remove(b)
for o in still: o["lit"] = 1; o.data.uv_layers.active_index = 0
for o in [o for o in S.objects if o.type == "LIGHT"]: D.objects.remove(o)
for o in every: o.hide_set(False); o.hide_render = False
bpy.ops.export_scene.gltf(filepath=job["out"], export_format="GLB", export_extras=True, export_apply=False, export_yup=True, export_cameras=False, export_lights=False, export_animations=True)
json.dump({"top": top, "mean": float(a.mean()), "device": device, "objects": len(still), "seconds": round(time.time() - t0, 1)}, open(job["picture"] + ".json", "w"))
