"""Bake the About pan from the packed night rig without saving the artist file."""
import json
from math import radians
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Matrix, Vector


scene = bpy.context.scene
scene.frame_set(2)
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
out = Path.cwd() / 'build/lantern-swing'
out.mkdir(parents=True, exist_ok=True)
swing = json.loads(Path('src/lib/lantern-swing.json').read_text())
layers = json.loads(scene['web_layers'])
lamp = bpy.data.objects['Night | amber through paper']
origin = lamp.location.copy()
height = origin.z
# gardenPan measures from the left of the button to the right of the page,
# plus one button width. Use the same distance at the Hero camera scale.
travel = (1440 - layers['lantern']['center'][0] + 1.5 * layers['lantern']['size'][0]) / 100
rig = [obj for group in ('lantern', 'beam') for obj in bpy.data.collections[group].objects]
rig += [obj for obj in scene.objects if obj.type == 'LIGHT' and obj.name.startswith('Night |')]
rest = {obj: obj.matrix_world.copy() for obj in rig}


def pose(index):
    progress = index / (swing['frames'] - 1)
    a, b, c = swing['poses']
    if progress > b['offset']:
        a, b = b, c
    t = (progress - a['offset']) / (b['offset'] - a['offset'])
    x, y, angle = (a[k] + t * (b[k] - a[k]) for k in ('x', 'y', 'degrees'))
    # Screen Y points down, so both translation Y and rotation change sign.
    center = origin + Vector((x * travel, -y * travel, 0))
    move = Matrix.Translation(center) @ Matrix.Rotation(radians(-angle), 4, 'Z') @ Matrix.Translation(-origin)
    for obj, transform in rest.items():
        obj.matrix_world = move @ transform


camera = scene.camera
r = scene.render
r.use_persistent_data = True
r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'
r.image_settings.color_depth = '16'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16
scene.cycles.use_animated_seed = False


def render(name, samples):
    scene.cycles.samples = samples
    for i in range(swing['frames']):
        pose(i)
        r.filepath = str(out / f'{name}-{i:02d}.png')
        print('Lantern swing', r.filepath, flush=True)
        bpy.ops.render.render(write_still=True)


# The rock stays in its own crop. The shade, arm and other stones reflect
# light but never cover the scan. The site supplies its full-resolution alpha.
for name in layers:
    group = bpy.data.collections[name]
    group.hide_render = name not in ('lantern', 'beam', 'stone-1', 'stone-2', 'pebble')
    if not group.hide_render and name != 'stone-1':
        for obj in group.objects:
            obj.visible_camera = False
for obj in bpy.data.collections['Quartz | raised stone edges'].objects:
    obj.visible_camera = False
bpy.data.objects['Quartz sand • Z = 0'].visible_camera = False
bpy.data.objects['Still water | review only'].hide_render = True
stone = layers['stone-1']
x, y = stone['center']
w, h = stone['size']
camera.location = ((x - 720) / 100, (450 - y) / 100, 16)
camera.data.ortho_scale = w / 100
r.resolution_x, r.resolution_y = 360, round(360 * h / w)
r.film_transparent = True
r.image_settings.color_mode = 'RGBA'
render('stone', 128)

# Measure only the moving disk on a uniform diffuse plane, like the spill
# pass in export.py. The page supplies sky, grain, grooves and occlusion
# at the actual responsive stone positions. Keep the beam scene-linear.
for name in layers:
    bpy.data.collections[name].hide_render = True
bpy.data.collections['Quartz | raised stone edges'].hide_render = True
bpy.data.objects['Quartz sand • Z = 0'].hide_render = True
scene.world = bpy.data.worlds.new('Black | isolated spill')
scene.world.color = (0, 0, 0)
scene.view_settings.view_transform = 'Raw'
scene.view_settings.look = 'None'
scene.view_settings.exposure = -4
scene.cycles.max_bounces = 0
scene.cycles.use_denoising = False
bpy.context.view_layer.cycles.use_denoising = False
camera.location = (origin.x + 4 * height / 3, origin.y - 4 * height / 3, 16)
camera.data.ortho_scale = 16 * height
bpy.ops.mesh.primitive_plane_add(size=32, location=(camera.location.x, camera.location.y, 0))
receiver = bpy.data.materials.new('White | lamp receiver')
receiver.use_nodes = True
nodes = receiver.node_tree.nodes
diffuse = nodes.new('ShaderNodeBsdfDiffuse')
diffuse.inputs['Color'].default_value = (1, 1, 1, 1)
receiver.node_tree.links.new(diffuse.outputs[0], nodes['Material Output'].inputs[0])
bpy.context.object.data.materials.append(receiver)
r.resolution_x = r.resolution_y = 384
r.film_transparent = False
r.image_settings.color_mode = 'BW'
render('ground', 128)
