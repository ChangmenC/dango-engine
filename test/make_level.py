import bpy, sys
out = sys.argv[sys.argv.index("--") + 1]
bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(n, c):
    m = bpy.data.materials.new(n); m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*c, 1); return m
M = {k: mat(k, c) for k, c in dict(stone=(.35, .4, .45), wood=(.45, .24, .1), gold=(1, .6, .05), green=(.1, .7, .25)).items()}
def rb(o, kind, shape, mass=1):
    bpy.context.view_layer.objects.active = o; bpy.ops.rigidbody.object_add(type=kind); o.rigid_body.collision_shape = shape; o.rigid_body.mass = mass
def cube(name, loc, size, m, bevel=0.05):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc); o = bpy.context.object; o.name = name; o.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel: b = o.modifiers.new("b", "BEVEL"); b.width = bevel; b.segments = 2
    o.data.materials.append(M[m]); return o
# Blender is Z-up: game (x, y, z) = Blender (x, -z, y)
rb(cube("Floor", (6, 0, -.5), (18, 6, 1), "stone"), "PASSIVE", "BOX")
ramp = cube("Ramp", (6, 0, .45), (5, 3, .3), "stone"); ramp.rotation_euler[1] = -.3; rb(ramp, "PASSIVE", "MESH")
rb(cube("Crate-rigid", (2.5, 0, .4), (.8, .8, .8), "wood"), "ACTIVE", "CONVEX_HULL", 5)
cube("Step_box", (12, 0, .4), (2, 3, .8), "wood")
bpy.ops.mesh.primitive_torus_add(location=(12, 0, 1.6), major_radius=.3, minor_radius=.1, rotation=(0, 1.5708, 0)); o = bpy.context.object; o.name = "Ring_coin"; o.data.materials.append(M["gold"])
g = cube("Exit", (14.2, 0, 1), (.6, 2, 2), "green"); g["kind"] = "goal"
bpy.ops.wm.save_as_mainfile(filepath=out + "/level.blend")
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.fbx(filepath=out + "/level.fbx") if hasattr(bpy.ops.export_scene, "fbx") else None
bpy.ops.wm.obj_export(filepath=out + "/level.obj")
