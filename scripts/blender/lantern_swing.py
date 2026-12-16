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
# The last brass strap on the carved arm is the hinge (build.py, arm).
# Screen Y increases down the page, opposite to Blender Y.
assert layers['lantern']['size'][0] == swing['diameter']
pin = origin + Vector((1, swing['slope'], 0)) * (swing['pin'] / 100)
pan = swing['pan']
rig = [obj for group in ('lantern', 'beam') for obj in bpy.data.collections[group].objects]
rig += [obj for obj in scene.objects if obj.type == 'LIGHT' and obj.name.startswith('Night |')]
rest = {obj: obj.matrix_world.copy() for obj in rig}


def ease(value, controls):
    """Evaluate the same monotone cubic Bezier as the Web Animation."""
    if value <= 0 or value >= 1:
        return min(1, max(0, value))
    x1, y1, x2, y2 = controls
    def cubic(t, a, b):
        return 3 * t * (1 - t) * ((1 - t) * a + t * b) + t ** 3
    low, high = 0, 1
    for _ in range(24):
        t = (low + high) / 2
        if cubic(t, x1, x2) < value:
            low = t
        else:
            high = t
    return cubic(t, y1, y2)


def pose(index):
    # Store equal angle increments for reversible playback. Find the time
    # at this angle, then move the fixture relative to the panning stone.
    progress = index / (swing['frames'] - 1)
    x1, y1, x2, y2 = swing['easing']
    time = swing['delay'] + swing['duration'] * ease(progress, (y1, x1, y2, x2))
    glide = ease((time - pan['delay']) / (pan['duration'] - pan['delay']), pan['easing'])
    pivot = pin + Vector((0, 9 * glide, 0))  # 900 px Hero camera, 100 px per metre
    rotation = Matrix.Rotation(radians(-swing['degrees'] * progress), 4, 'Z')
    move = Matrix.Translation(pivot) @ rotation @ Matrix.Translation(-pin)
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
# The disk is rotationally symmetric. The garden computes the moving
# pool and its occlusion directly. Only the changing reflection needs film.
scene.cycles.samples = 128
for i in range(swing['frames']):
    pose(i)
    r.filepath = str(out / f'stone-{i:02d}.png')
    print('Lantern swing', r.filepath, flush=True)
    bpy.ops.render.render(write_still=True)
