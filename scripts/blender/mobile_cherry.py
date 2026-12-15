"""Extend the packed cherry down the phone screen, leaving the Hero scene intact."""
import json
from math import cos, sin, tau
from pathlib import Path
from random import Random
from runpy import run_path

import bpy
from mathutils import Vector


scene = bpy.context.scene
scripts = Path(__file__).parent
run_path(str(scripts / 'quality.py'))['configure'](scene)
wrap = run_path(str(scripts / 'cherry.py'))['wrap']
branch = bpy.data.collections['cherry']
bark = bpy.data.materials['Cherry | striated wood']
rng = Random(1071)
uniform = rng.uniform

# The Hero camera looks down -Z. Work in its screen coordinates, in cm.
def point(x, y, z=260):
    return Vector(((x - 720) / 100, (450 - y) / 100, z / 100))


def mesh(name, verts, faces, materials):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    for mat in materials:
        data.materials.append(mat)
    data.shade_smooth()
    obj = bpy.data.objects.new(name, data)
    branch.objects.link(obj)
    return obj


def wood(name, points, radii, sides):
    verts, faces = [], []
    for i, p in enumerate(points):
        tangent = (points[min(i+1, len(points)-1)] - points[max(0, i-1)]).normalized()
        axis = tangent.cross(Vector((0, 0, 1))).normalized()
        other = tangent.cross(axis)
        for j in range(sides):
            angle = tau * j / sides
            verts.append(p + (axis * cos(angle) + other * sin(angle)) * radii[i] / 100)
            a, b = i * sides + j, i * sides + (j + 1) % sides
            if i:
                faces.append((a - sides, b - sides, b, a))
    obj = mesh(name, verts, faces, [bark])
    wrap(obj, sides, uniform(0, 1))


def limb(radius, path):
    joints = [point(*p) for p in path]
    points, radii = [], []
    for i, (a, b) in enumerate(zip(joints, joints[1:])):
        for step in range(6):
            t = step / 6
            p = a.lerp(b, t)
            if step:
                p += Vector((uniform(-.017, .017), uniform(-.017, .017), uniform(-.02, .02)))
            points.append(p)
            taper = 1 - (i + t) / (len(joints) - 1)
            radii.append((radius * taper ** 1.15 + .85) * uniform(.9, 1.1))
    wood('Phone | flowering limb', points + [joints[-1]], radii + [.75], 12)


# build.py appends one flower or double bud per spur to the same mesh.
# Keep each one's original cup, stamens, pigment and angle to the light.
def flowers():
    source = next(o for o in branch.objects if o.name.startswith('Blossoms'))
    data = source.data
    colors = data.color_attributes['Petal pigment'].data
    buds, blooms = [], []
    vertex = face = 0
    for spur in branch.objects:
        if not spur.name.startswith('Spur'):
            continue
        bud = data.polygons[face].material_index == 6
        nv, nf = (180, 160) if bud else (675, 575)
        tip = sum((v.co for v in spur.data.vertices[-5:]), Vector()) / 5
        verts = [v.co - tip for v in data.vertices[vertex:vertex+nv]]
        polygons = data.polygons[face:face+nf]
        faces = [tuple(i - vertex for i in p.vertices) for p in polygons]
        pigment = [c.color[:] for c in colors[vertex:vertex+nv]]
        (buds if bud else blooms).append((verts, faces, [p.material_index for p in polygons], pigment))
        vertex += nv
        face += nf
    assert vertex == len(data.vertices) and face == len(data.polygons)
    rng.shuffle(buds)
    rng.shuffle(blooms)

    def plant(base, end, size):
        bud = size < 10
        verts, faces, indices, pigment = (buds if bud else blooms).pop()
        obj = mesh('Phone | bud' if bud else 'Phone | blossom', verts, faces, data.materials)
        obj.data.polygons.foreach_set('material_index', indices)
        attr = obj.data.color_attributes.new(name='Petal pigment', type='FLOAT_COLOR', domain='POINT')
        for dest, color in zip(attr.data, pigment):
            dest.color = color
        obj.scale = (size / 100 / max(v.length for v in verts),) * 3
        obj.rotation_euler.z = uniform(0, tau)
        obj.location = end
        mid = base.lerp(end, .5) + Vector((.018, -.024, .022))
        wood('Phone | spur', [base, mid, end], [1.65, 1.15, .55], 6)
    return plant


plant = flowers()

# Forks share their junctions with the original limbs. Leave a channel
# for the lantern, and taper the last two sprays below the paper shade.
forks = [
    (15, [(1372,48), (1330,106), (1316,168), (1325,224), (1306,270), (1318,336), (1303,390), (1262,425), (1251,467)]),
    (9, [(1316,168), (1265,214), (1208,237), (1175,281), (1128,298), (1102,348), (1075,363)]),
    (6, [(1303,390), (1256,382), (1215,401), (1168,402), (1136,429)]),
    (4, [(1318,336), (1347,362), (1343,420), (1314,452)]),
    (7, [(1145,133), (1122,188), (1082,227), (1068,271), (1026,298)]),
    (4, [(1175,281), (1153,320), (1160,365)]),
    (3, [(1082,227), (1030,238), (993,265)]),
    (4, [(1164,98), (1120,47), (1064,25), (1043,-12), (1006,-21)]),
    (3, [(1032,121), (989,113), (965,148), (925,154)]),
]
for radius, path in forks:
    limb(radius, path)

# Screen X, Y and radius for individual flowers. Shorter spurs end in buds.
sprays = [
    ((1043,-12), [(1024,-29,18), (1062,-26,13), (1045,11,7)]),
    ((1006,-21), [(978,-18,13), (995,-38,7)]),
    ((1064,25), [(1083,7,23), (1054,42,18)]),
    ((1120,47), [(1108,67,26), (1144,49,16)]),
    ((965,148), [(940,133,19), (971,119,15), (958,170,7)]),
    ((925,154), [(904,141,12), (916,182,7)]),
    ((989,113), [(1000,94,24), (972,98,19)]),
    ((1122,188), [(1087,207,23), (1117,219,24), (1144,201,17)]),
    ((1082,227), [(1053,214,21), (1075,252,18), (1098,244,7)]),
    ((1030,238), [(1004,230,18), (1035,254,21), (1020,212,7)]),
    ((993,265), [(968,254,8), (988,282,16)]),
    ((1068,271), [(1088,285,23), (1051,287,17)]),
    ((1026,298), [(1013,320,14), (1047,314,7)]),
    ((1330,106), [(1308,103,23), (1326,132,19)]),
    ((1316,168), [(1280,160,20), (1294,188,28)]),
    ((1325,224), [(1303,218,18), (1339,198,23), (1348,244,8)]),
    ((1265,214), [(1267,237,25), (1284,225,17)]),
    ((1208,237), [(1185,214,23), (1201,259,20), (1170,236,8)]),
    ((1175,281), [(1148,261,27), (1129,275,17), (1194,290,8)]),
    ((1128,298), [(1101,315,24), (1137,323,18), (1131,277,8)]),
    ((1102,348), [(1118,364,26), (1082,340,19), (1111,326,7)]),
    ((1075,363), [(1090,386,16), (1058,374,8)]),
    ((1160,365), [(1142,385,20), (1178,368,8)]),
    ((1306,270), [(1323,250,28), (1290,270,18), (1331,284,15)]),
    ((1318,336), [(1305,317,21), (1339,324,26), (1300,357,16)]),
    ((1303,390), [(1321,372,25), (1281,396,21), (1325,403,13)]),
    ((1256,382), [(1240,364,17), (1270,366,24)]),
    ((1215,401), [(1210,381,18), (1196,419,25), (1229,424,17)]),
    ((1168,402), [(1145,415,19), (1168,431,8)]),
    ((1136,429), [(1123,455,14), (1110,424,8)]),
    ((1262,425), [(1248,449,7), (1289,436,26), (1273,408,16)]),
    ((1251,467), [(1232,477,20), (1253,487,15), (1268,456,8)]),
    ((1343,420), [(1321,424,17), (1356,400,7)]),
    ((1314,452), [(1320,470,21), (1299,478,7)]),
]
for root, tips in sprays:
    for x, y, size in tips:
        plant(point(*root), point(x, y, uniform(278, 299)), size)

# At 390 × 844 the 47vw bough extends 12% of its width past the right edge
# and 17% past the top. Place the paper at the site's (89%, 22.2%) centre.
layers = json.loads(scene['web_layers'])
lamp_shift = point(1194, 536) - point(*layers['lantern']['center'])
for name in layers:
    if name == 'cherry':
        continue
    group = bpy.data.collections[name]
    group.hide_render = name not in ('lantern', 'beam')
    if not group.hide_render:
        for obj in group.objects:
            obj.visible_camera = False
            obj.location += lamp_shift
for obj in scene.objects:
    if obj.type == 'LIGHT' and obj.name.startswith('Night |'):
        obj.location += lamp_shift
plane = bpy.data.objects['Quartz sand • Z = 0']
plane.visible_camera = False
bpy.data.objects['Still water | review only'].hide_render = True
bpy.data.collections['Quartz | raised stone edges'].hide_render = True

camera = scene.camera
out = Path('build/garden')
out.mkdir(parents=True, exist_ok=True)
r = scene.render
r.use_persistent_data = True
r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGBA'
r.image_settings.color_depth = '8'
r.film_transparent = True
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16


def crop(left, top, width, height, density):
    camera.location = point(left + width/2, top + height/2, 1600)
    camera.data.ortho_scale = width / 100
    r.resolution_x, r.resolution_y = round(density * width), round(density * height)


def render(suffix, samples):
    r.filepath = str((out / f'cherry-mobile-{suffix}.png').resolve())
    scene.cycles.samples = samples
    bpy.ops.render.render(write_still=True)


# Match the 25:29 CSS frame at over three samples per pixel on phones.
left, top, width, height = 871, -60, 500, 580
crop(left, top, width, height, 1.5)
scene.frame_set(1)
render('day', 192)
scene.frame_set(2)
render('night', 256)

# Use the same relative receiver bounds as the desktop bough. Both
# layouts can then rotate their daylight shadow with the visible wood.
frame = json.loads(Path('src/lib/garden-shadows.json').read_text())['cherry']
dx, dy, sw, sh = [float(frame[key][:-1]) / 100 for key in ('left', 'top', 'width', 'height')]
crop(left + dx*width, top + dy*height, sw*width, sh*height, 1)
scene.frame_set(1)
for name in ('beam', 'lantern'):
    bpy.data.collections[name].hide_render = True
for obj in branch.objects:
    obj.visible_camera = False
plane.visible_camera = True
quartz = bpy.data.materials.new('Quartz | uniform receiver')
shader = quartz.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.79, .71, .56, 1)
shader.inputs['Roughness'].default_value = .8
plane.data.materials[0] = quartz
r.film_transparent = False
r.image_settings.color_mode = 'RGB'
r.image_settings.color_depth = '16'
branch.hide_render = True
render('day-clear', 256)
branch.hide_render = False
render('day-cast', 256)
