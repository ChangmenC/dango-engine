"""Runs inside Blender: a finished picture, film or sky from a model or a level, path traced with Cycles.
blender -b --factory-startup -P render.py -- job.json   job: { models: [{file, at, yaw, scale}], boxes, lights, night, out, size, samples, from, to, fov, sky, clear, frames }  (Y up, metres)"""
import bpy, json, math, os, sys, time
from mathutils import Vector, Matrix
job = json.load(open(sys.argv[sys.argv.index("--") + 1], encoding="utf-8")); D = bpy.data; t0 = time.time(); one = job["models"][0]["file"] if job["models"] else ""; up = lambda p: Vector((p[0], -p[2], p[1]))
own = one.lower().endswith(".blend")
if own: bpy.ops.wm.open_mainfile(filepath=one, use_scripts=False)
else: bpy.ops.wm.read_factory_settings(use_empty=True)
C = bpy.context; S = C.scene
if not own:
    for m in job["models"]:
        before = set(S.objects); bpy.ops.import_scene.gltf(filepath=m["file"]); fresh = [o for o in S.objects if o not in before]
        move = Matrix.Translation(up(m.get("at", [0, 0, 0]))) @ Matrix.Rotation(math.radians(m.get("yaw", 0)), 4, "Z") @ Matrix.Scale(m.get("scale", 1), 4)
        for o in fresh:
            if not o.parent: o.matrix_world = move @ o.matrix_world
            if o.type == "MESH" and (o.get("hidden") or o.name.upper().startswith(("COL_", "UCX_", "UBX_", "USP_", "UCP_")) or o.name.lower().rstrip("0123456789._").endswith("colonly")): o.hide_render = True
    for b in job.get("boxes", []):
        bpy.ops.mesh.primitive_cube_add(size=1, location=up(b["at"])); o = C.object; o.scale = (b["box"][0], b["box"][2], b["box"][1]); o.rotation_euler.z = math.radians(b.get("yaw", 0)); m = D.materials.new("box"); m.use_nodes = True; p = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"); p.inputs["Base Color"].default_value = (*b["color"], 1); p.inputs["Roughness"].default_value = b.get("rough", 0.7); o.data.materials.append(m)
for l in job.get("lights", []):
    kind = "AREA" if l.get("panel") else "SPOT" if l.get("to") else "POINT"; d = D.lights.new("l", kind); d.color = l["color"]; d.energy = l["power"] * 4 * math.pi; o = D.objects.new("l", d); S.collection.objects.link(o); o.location = up(l["at"])
    if kind == "AREA": d.shape = "RECTANGLE"; d.size, d.size_y = l["panel"]
    else: d.shadow_soft_size = 0.12
    if kind == "SPOT": d.spot_size = math.radians(min(160, 2 * l.get("angle", 30))); d.spot_blend = 0.45
    if l.get("to"): o.rotation_euler = (up(l["to"]) - o.location).to_track_quat("-Z", "Y").to_euler()
lit = any(o.type == "LIGHT" for o in S.objects)
if not own or not S.world:
    w = S.world = D.worlds.new("w"); w.use_nodes = True; bg = next((n for n in w.node_tree.nodes if n.type == "BACKGROUND"), None) or w.node_tree.nodes.new("ShaderNodeBackground")
    if job.get("night"): bg.inputs[0].default_value = (0.012, 0.022, 0.06, 1); bg.inputs[1].default_value = 1
    else:
        k = w.node_tree.nodes.new("ShaderNodeTexSky")
        for name in ("MULTIPLE_SCATTERING", "NISHITA", "HOSEK_WILKIE"):
            try: k.sky_type = name; break
            except TypeError: pass
        if hasattr(k, "sun_elevation"): k.sun_elevation = math.radians(38); k.sun_rotation = math.radians(-130)
        w.node_tree.links.new(k.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 0.14
cam = S.camera
if job.get("from") or not cam or job.get("sky"):
    cam = D.objects.new("cam", D.cameras.new("cam")); S.collection.objects.link(cam); S.camera = cam
    seen = [o for o in S.objects if o.type == "MESH" and not o.hide_render]; pts = [o.matrix_world @ Vector(c) for o in seen for c in o.bound_box] or [Vector((-1, -1, 0)), Vector((1, 1, 1))]; lo = Vector(min(p[i] for p in pts) for i in range(3)); hi = Vector(max(p[i] for p in pts) for i in range(3)); mid = (lo + hi) / 2; big = (hi - lo).length
    cam.data.angle_y = math.radians(job.get("fov") or 35); cam.location = up(job["from"]) if job.get("from") else mid + Vector((0.62, -1, 0.42)).normalized() * big * 1.05 / (2 * math.tan(cam.data.angle_y / 2)) ; to = up(job["to"]) if job.get("to") else mid; cam.data.clip_end = max(1000, big * 10)
    cam.rotation_euler = (to - cam.location).to_track_quat("-Z", "Y").to_euler()
W, H = job["size"]; r = S.render; r.engine = "CYCLES"; r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100; c = S.cycles; c.samples = job["samples"]; c.use_denoising = True; device = "CPU"
if W >= H: cam.data.sensor_fit = "HORIZONTAL"
if job.get("from") and job.get("fov"): cam.data.sensor_fit = "VERTICAL"; cam.data.angle_y = math.radians(job["fov"])
try:
    p = C.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
        try: p.compute_device_type = kind
        except TypeError: continue
        p.get_devices()
        if any(d.type == kind for d in p.devices):
            for d in p.devices: d.use = d.type == kind
            c.device = "GPU"; device = kind; break
except Exception as e: print("no graphics card for Cycles:", e)
ext = os.path.splitext(job["out"])[1].lower()
if job.get("sky"): # everything around one point: a sky or background for the engine
    cam.data.type = "PANO"; cam.rotation_euler = (math.radians(90), 0, math.radians(-90)); cam.location = up(job["from"]) if job.get("from") else (0, 0, 1.6)
    if hasattr(cam.data, "panorama_type"): cam.data.panorama_type = "EQUIRECTANGULAR"
    else: cam.data.cycles.panorama_type = "EQUIRECTANGULAR"
if job.get("clear"): r.film_transparent = True
if not own and not job.get("sky"): S.view_settings.view_transform = "AgX"; S.view_settings.look = "AgX - Medium High Contrast"
im = r.image_settings; r.filepath = job["out"]
if ext == ".mp4":
    if hasattr(im, "media_type"): im.media_type = "VIDEO"
    im.file_format = "FFMPEG"; r.ffmpeg.format = "MPEG4"; r.ffmpeg.codec = "H264"; r.ffmpeg.constant_rate_factor = "HIGH"; S.frame_start, S.frame_end = job.get("frames") or (S.frame_start, S.frame_end); r.use_file_extension = False; bpy.ops.render.render(animation=True)
else:
    im.file_format = {".png": "PNG", ".jpg": "JPEG", ".webp": "WEBP", ".hdr": "HDR", ".exr": "OPEN_EXR"}[ext]
    if ext == ".png" and job.get("clear"): im.color_mode = "RGBA"
    if ext in (".hdr", ".exr"): S.view_settings.view_transform = "Raw"
    if job.get("frames"): S.frame_set(job["frames"][0])
    bpy.ops.render.render(write_still=True)
print("DANGO_RESULT " + json.dumps({"device": device, "seconds": round(time.time() - t0, 1)}))
