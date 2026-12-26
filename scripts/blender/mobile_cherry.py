"""Extend the packed cherry down the phone screen, leaving the Hero scene intact."""
import json
import sys
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Matrix


scene = bpy.context.scene
scripts = Path(__file__).parent
run_path(str(scripts / 'quality.py'))['configure'](scene)
cherry = run_path(str(scripts / 'cherry.py'))
point = cherry['point']
branch = bpy.data.collections['cherry']
# Avoid evaluating the stone and shoreline modifiers when fitting the sprays.
for name in ('01 | Three stones', '02 | Moss and shoreline', 'Quartz | raised stone edges'):
    bpy.data.collections[name].hide_viewport = True

# Forks share their junctions with the original limbs. Leave a channel
# for the lantern, and taper the last two sprays below the paper shade.
# Drop two forks behind the open flowers on the Hero branch.
forks = [
    (15, [(1372,48,249), (1330,106,237), (1316,168,240), (1325,224), (1306,270), (1318,336), (1303,390), (1262,425), (1251,467)]),
    (9, [(1316,168,240), (1265,214), (1208,237), (1175,281), (1128,298), (1102,348), (1075,363)]),
    (6, [(1303,390), (1256,382), (1215,401), (1168,402), (1136,429)]),
    (4, [(1318,336), (1347,362), (1343,420), (1314,452)]),
    (7, [(1145,133,255), (1122,188,244), (1082,227), (1068,271), (1026,298)]),
    (4, [(1175,281), (1153,320), (1160,365)]),
    (3, [(1082,227), (1030,238), (993,265)]),
    (4, [(1164,98), (1120,47), (1064,25), (1043,-12), (1006,-21)]),
    (3, [(1032,121), (989,113), (965,148), (925,154)]),
]

# Screen X, Y and radius for individual flowers. Shorter spurs end in buds.
sprays = [
    ((1043,-12), [(1024,-29,18), (1062,-26,13), (1045,11,7)]),
    ((1006,-21), [(978,-18,13), (995,-38,7)]),
    ((1064,25), [(1083,7,23), (1057,56,13)]),
    ((1120,47), [(1109,80,15), (1146,17,14)]),
    ((965,148), [(940,133,19), (971,119,15), (958,170,7)]),
    ((925,154), [(904,141,12), (916,182,7)]),
    ((989,113), [(1000,94,24), (972,98,19)]),
    ((1122,188,244), [(1087,207,23), (1114,230,20), (1144,201,17)]),
    ((1082,227), [(1053,214,21), (1075,252,18), (1098,244,7)]),
    ((1030,238), [(1004,230,18), (1035,254,21), (1020,212,7)]),
    ((993,265), [(968,254,8), (988,282,16)]),
    ((1068,271), [(1088,285,23), (1051,287,17)]),
    ((1026,298), [(1013,320,14), (1047,314,7)]),
    ((1330,106,237), [(1337,84,17), (1329,149,16)]),
    ((1316,168,240), [(1280,160,20), (1294,188,28)]),
    ((1325,224), [(1303,218,18), (1350,202,23), (1348,244,8)]),
    ((1265,214), [(1267,237,25), (1284,225,17)]),
    ((1208,237), [(1185,214,23), (1201,259,20), (1170,236,8)]),
    ((1175,281), [(1148,261,27), (1129,275,17), (1194,290,8)]),
    ((1128,298), [(1101,315,24), (1137,323,18), (1107,287,8)]),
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
# Reuse the actual editable, textured meshes with fresh orientations for
# these sprays. The two sets share the same bark and light linking.
library = tuple([mesh for mesh in bpy.data.meshes if mesh.name.startswith('Somei | '+key)]
                for key in ('petal ', 'heart ', 'bud '))
cherry['grow'](branch, forks, sprays, (*library, bpy.data.meshes['Cherry | scales']), mobile=True)

# At 390 × 844 the 47vw bough extends 12% of its width past the right edge
# and 17% past the top. Place the paper at the site's (89%, 22.2%) centre.
layers = json.loads(scene['web_layers'])
lamp_x, lamp_y = 1194, 536
lamp_shift = point(lamp_x, lamp_y) - point(*layers['lantern']['center'])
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
r.use_persistent_data = False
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
if '--cherry-shadows' not in sys.argv:
    crop(left, top, width, height, 1.5)
    scene.frame_set(1)
    render('day', 192)
    scene.frame_set(2)
    render('night', 256)

# On phones the shade is 15vw across against the 47vw branch. Scale
# the rig about its pin so the additional sprays shade the actual paper.
scene.frame_set(1)
r.use_persistent_data = True
lamp = run_path(str(scripts / 'lantern.py'))
pin = lamp['suspension_point']()
scale = width * 15 / 47 / layers['lantern']['size'][0]
enlarge = Matrix.Translation(pin) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-pin)
frames = {'cherry': (left, top, width, height)}
for name in ('beam', 'lantern'):
    x, y = layers[name]['center']
    w, h = layers[name]['size']
    frames[name] = (lamp_x + scale * (x - layers['lantern']['center'][0] - w/2),
                    lamp_y + scale * (y - layers['lantern']['center'][1] - h/2),
                    scale * w, scale * h)
    for obj in bpy.data.collections[name].objects:
        if not obj.hide_render:
            obj.matrix_world = enlarge @ obj.matrix_world
bpy.context.view_layer.update()
for obj in branch.objects:
    obj.visible_camera = False
for name in ('beam', 'lantern'):
    group = bpy.data.collections[name]
    crop(*frames[name], layers[name]['pixels'] / frames[name][2])
    for obj in group.objects:
        obj.visible_camera = True
    lamp['daylight_layer'](name, out, mobile=True)
    for obj in group.objects:
        obj.visible_camera = False

# Use the same relative bounds as the CSS shadow layers. The paper
# moves through the shade already cast by the phone branch and arm.
for name in frames:
    bpy.data.collections[name].hide_render = True
plane.visible_camera = True
quartz = bpy.data.materials.new('Quartz | uniform receiver')
shader = quartz.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.79, .71, .56, 1)
shader.inputs['Roughness'].default_value = .8
plane.data.materials[0] = quartz
r.film_transparent = False
r.image_settings.color_mode = 'RGB'
r.image_settings.color_depth = '16'
bounds = json.loads(Path('src/lib/garden-shadows.json').read_text())
for name, (x, y, w, h) in frames.items():
    dx, dy, sw, sh = [float(bounds[name][key][:-1]) / 100 for key in ('left', 'top', 'width', 'height')]
    crop(x + dx*w, y + dy*h, sw*w, sh*h, 1 if name == 'cherry' else 1/scale)
    lamp['daylight_layer'](name, out, sand=True, mobile=True)
