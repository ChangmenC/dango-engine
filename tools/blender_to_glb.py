"""Runs inside Blender: open or import a file, turn physics settings into glTF extras, export a plain GLB.
Never saves the source file. Usage: blender -b --factory-startup --disable-autoexec -P blender_to_glb.py -- in out.glb"""
import bpy, json, os, sys
src, out = sys.argv[sys.argv.index("--") + 1:][:2]
ext = os.path.splitext(src)[1].lower()
if ext == ".blend":
    bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False)
else:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ops = {".fbx": lambda: bpy.ops.wm.fbx_import(filepath=src) if hasattr(bpy.ops.wm, "fbx_import") else bpy.ops.import_scene.fbx(filepath=src),
           ".obj": lambda: bpy.ops.wm.obj_import(filepath=src), ".stl": lambda: bpy.ops.wm.stl_import(filepath=src),
           ".ply": lambda: bpy.ops.wm.ply_import(filepath=src), ".glb": lambda: bpy.ops.import_scene.gltf(filepath=src), ".gltf": lambda: bpy.ops.import_scene.gltf(filepath=src),
           ".usd": lambda: bpy.ops.wm.usd_import(filepath=src), ".usda": lambda: bpy.ops.wm.usd_import(filepath=src), ".usdc": lambda: bpy.ops.wm.usd_import(filepath=src), ".usdz": lambda: bpy.ops.wm.usd_import(filepath=src)}
    if ext not in ops:
        raise SystemExit(f"DANGO_ERROR unsupported file type {ext}")
    ops[ext]()
SHAPES = {"BOX": "box", "MESH": "mesh"}
report = []
for o in bpy.context.scene.objects:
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
if not report:
    raise SystemExit("DANGO_ERROR the file has no mesh objects")
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_extras=True, export_apply=True, export_yup=True, export_cameras=False, export_lights=False, use_visible=True)
print("DANGO_RESULT " + json.dumps(report, ensure_ascii=False))
