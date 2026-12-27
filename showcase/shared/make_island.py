"""Builds island.blend: a small low-poly island. Object name suffixes tell the engine what each object is."""
import bpy, math, random, sys
from mathutils import Vector
out = sys.argv[sys.argv.index("--") + 1]; random.seed(7); bpy.ops.wm.read_factory_settings(use_empty=True)
def mat(name, rgb, rough=.85, emit=0, alpha=1):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough
    if emit: b.inputs["Emission Color"].default_value = (*rgb, 1); b.inputs["Emission Strength"].default_value = emit
    if alpha < 1: b.inputs["Alpha"].default_value = alpha; m.surface_render_method = "BLENDED"
    return m
M = dict(sand=mat("Sand", (.78, .6, .34)), grass=mat("Grass", (.2, .42, .1)), high=mat("GrassHigh", (.3, .5, .14)), rock=mat("Rock", (.3, .3, .32)), trunk=mat("Trunk", (.22, .11, .05)), leaf=mat("Leaf", (.06, .28, .1)), leaf2=mat("Leaf2", (.12, .38, .1)), wood=mat("Wood", (.42, .25, .12)), crate=mat("Crate", (.6, .34, .12)), white=mat("White", (.85, .84, .8), .5), red=mat("Red", (.65, .06, .05), .5), gold=mat("Gold", (1, .55, .05), .3, .5), glow=mat("Glow", (.15, 1, .45), .4, 2.5), lamp=mat("Lamp", (1, .8, .35), .4, 4), water=mat("Water", (.03, .3, .42), .12, 0, .82))
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (x - a) / (b - a))))
def height(x, y):
    r = math.hypot(x / 18, y / 11.5); n = .12 * math.sin(x * .9 + 1) * math.cos(y * .8)
    return 1.2 * (1 - ss(.68, .95, r)) - 6 * ss(.82, 1.3, r) + n * (r < .7) + 3 * math.exp(-((x - 9.5) ** 2 + (y - 2.5) ** 2) / 18)
def mesh(name, verts, faces, mats, pick):
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); [me.materials.append(M[k]) for k in mats]
    for p in me.polygons: p.material_index = pick(p)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
nx, ny = 84, 58; V = []
for j in range(ny + 1):
    for i in range(nx + 1):
        x, y = -26 + 52 * i / nx, -18 + 36 * j / ny; e = 0 < i < nx and 0 < j < ny; x += random.uniform(-.16, .16) * e; y += random.uniform(-.16, .16) * e; V.append((x, y, height(x, y)))
F = []
for j in range(ny):
    for i in range(nx):
        a = j * (nx + 1) + i; b, c, d = a + 1, a + nx + 2, a + nx + 1; F += [(a, b, c), (a, c, d)] if (i + j) % 2 else [(a, b, d), (b, c, d)]
F = [f for f in F if max(V[i][2] for i in f) > -3.6]
mesh("Island-col", V, F, ["sand", "grass", "high", "rock"], lambda p: 3 if p.normal.z < .78 and p.center.z > .6 else 0 if p.center.z < .72 else 2 if p.center.z > 2.2 else 1)
def add(op, name, m, loc, smooth=False, **k):
    op(location=loc, **k); o = bpy.context.object; o.name = name; o.data.materials.append(M[m])
    if smooth: bpy.ops.object.shade_smooth()
    return o
cube, cyl, cone, ico, tor = (getattr(bpy.ops.mesh, "primitive_" + n + "_add") for n in ("cube", "cylinder", "cone", "ico_sphere", "torus"))
def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT"); [o.select_set(True) for o in objs]; bpy.context.view_layer.objects.active = objs[0]; bpy.ops.object.join(); o = bpy.context.object; o.name = name; return o
def box(name, m, loc, size, rot=0):
    o = add(cube, name, m, loc, size=1); o.scale = size; o.rotation_euler[2] = rot; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); return o
trunks, leaves = [], []
for x, y in [(-9, 5.5), (-6, 6.8), (-11, 2.8), (-2.5, 6.4), (1.5, 7), (4.5, 6.3), (-10.5, -4.2), (13.5, -2.2), (5.8, 7.4), (-7.6, 3.6)]:
    z, s = height(x, y), random.uniform(.85, 1.25); trunks.append(add(cyl, "t", "trunk", (x, y, z + .7 * s), radius=.17 * s, depth=1.7 * s, vertices=7))
    for k in range(3): leaves.append(add(cone, "l", random.choice(["leaf", "leaf2"]), (x, y, z + (1.9 + .75 * k) * s), radius1=(1.15 - .28 * k) * s, radius2=0, depth=1.25 * s, vertices=8, rotation=(0, 0, random.random() * 3)))
join(trunks, "Trunks-col"); join(leaves, "Leaves-nocol")
for i, (x, y, s) in enumerate([(-4.5, -5.6, .7), (2.8, 4, .6), (6.2, -4.6, .9), (-12.2, -3, .8), (12.6, 5.4, .8)]):
    o = add(ico, f"Rock{i}-hull", "rock", (x, y, height(x, y) + s * .3), subdivisions=2, radius=s); [setattr(v, "co", v.co * random.uniform(.82, 1.12)) for v in o.data.vertices]; o.scale = (1.2, 1, .75)
planks = [box("p", "wood", (-19.5 + .62 * i, 0, 1.02), (.54, 2.4, .12)) for i in range(14)] + [box("p", "trunk", (x, y, -.2), (.2, .2, 2.4)) for x in (-19.3, -15.5, -12.2) for y in (-1.05, 1.05)]
join(planks, "Dock-col")
for i, (x, y, z) in enumerate([(-4, .6, 0), (-4, -.5, 0), (-4, .05, .82)]): box(f"Crate{i}-rigid", "crate", (x, y, height(x, y) + .45 + z), (.8, .8, .8), .1 * i)
lx, ly = 11, 4.6; base = height(lx, ly) - .5; parts = [add(cone, "h", ("white", "red")[k % 2], (lx, ly, base + .6 + 1.2 * k), radius1=1.25 - .11 * k, radius2=1.14 - .11 * k, depth=1.2, vertices=20) for k in range(5)]
parts += [add(cyl, "h", "rock", (lx, ly, base + 6.1), radius=1.05, depth=.18, vertices=20), add(cyl, "h", "lamp", (lx, ly, base + 6.6), radius=.45, depth=.9, vertices=12), add(cone, "h", "red", (lx, ly, base + 7.35), radius1=.8, radius2=0, depth=.7, vertices=20)]
join(parts, "Lighthouse-hull")
for i, (x, y) in enumerate([(-15.5, 0), (-8, 0), (-5.5, 3.6), (-1.5, -3), (1.2, 1), (4.2, -1.6), (6.6, 1.2), (8.6, 4)]):
    add(tor, f"Coin{i}-coin", "gold", (x, y, max(height(x, y), 1.05) + .85), True, major_radius=.32, minor_radius=.09, major_segments=20, minor_segments=8, rotation=(math.pi / 2, 0, 0))
gx, gy = 9.8, 2.2; add(tor, "Gate-goal", "glow", (gx, gy, height(gx, gy) + 1), True, major_radius=.95, minor_radius=.1, major_segments=32, minor_segments=8, rotation=(math.pi / 2, 0, .35))
bpy.ops.mesh.primitive_plane_add(size=220, location=(0, 0, 0)); o = bpy.context.object; o.name = "Sea-water"; o.data.materials.append(M["water"])
bpy.ops.wm.save_as_mainfile(filepath=out + "/island.blend")
