"""Paired Cycles passes on uniform quartz, with the same AgX look as the cameras."""
from pathlib import Path
from runpy import run_path
import json
import sys
import bpy

scene = bpy.context.scene
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
out = Path('build/garden')
out.mkdir(parents=True, exist_ok=True)
layers = json.loads((out / 'layers.json').read_text())
for name in layers:
    bpy.data.collections[name].hide_render = True
bpy.data.objects['Still water | review only'].hide_render = True
plane = bpy.data.objects['Quartz sand • Z = 0']
plane.hide_render = False
# Uniform quartz keeps the scan's fine grain out of the lighting ratio.
quartz = bpy.data.materials.new('Quartz | uniform receiver')
shader = quartz.node_tree.nodes.get('Principled BSDF')
shader.inputs['Base Color'].default_value = (.79, .71, .56, 1)
shader.inputs['Roughness'].default_value = .8
plane.data.materials[0] = quartz
banks = bpy.data.collections['Quartz | raised stone edges']
# Retain the loose mineral grains and occlusion from the artist file.
# The site supplies the finer sand texture and the live rake grooves.
bank_material = run_path(str(Path(__file__).with_name('bank_surface.py')))['material']
for obj in banks.objects:
    obj.hide_render = True
    settings = obj.data.materials[0].node_tree.nodes['Settled quartz']
    obj.data.materials[0] = bank_material(quartz, settings)
camera = scene.camera
r = scene.render
r.use_persistent_data = True
r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'
r.image_settings.color_depth = '16'
r.image_settings.color_mode = 'RGB'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16

# Draw the stationary arm first. Every position of the moving shade then
# removes only the sunlight left by the bough and arm at that point.
scene.frame_set(1)
r.film_transparent = False
overhead = () if '--stones' in sys.argv else ('cherry', 'beam', 'lantern')
for name in overhead:
    x, y, w, h = layers[name]['shadowBox']
    camera.location = ((x-720)/100, (450-y)/100, 16)
    camera.data.ortho_scale = w/100
    r.resolution_x, r.resolution_y = w, h
    group = bpy.data.collections[name]
    for obj in group.objects:
        obj.visible_camera = False
    for exposure in ('clear', 'cast'):
        group.hide_render = exposure == 'clear'
        scene.cycles.samples = 256
        r.filepath = str((out / f'{name}-day-{exposure}.png').resolve())
        bpy.ops.render.render(write_still=True)
    if name == 'lantern':
        for pose, _ in run_path(str(Path(__file__).with_name('lantern.py')))['daylight_poses']():
            r.filepath = str((out / f'lantern-day-cast-{pose}.png').resolve())
            bpy.ops.render.render(write_still=True)
for name in overhead:
    bpy.data.collections[name].hide_render = True

stones = () if '--cherry' in sys.argv else ('stone-1', 'stone-2', 'pebble')
for name in stones:
    group = bpy.data.collections[name]
    bank = banks.objects['Sand rise | '+name]
    x, y = layers[name]['center']
    w, h = layers[name]['size']
    camera.location = ((x-720)/100, (450-y)/100, 16)
    # Render the actual stone/quartz intersection with the sand as holdout.
    scene.frame_set(1)
    group.hide_render = False
    bank.hide_render = False
    bank.is_holdout = True
    plane.hide_render = True
    r.film_transparent = True
    r.image_settings.color_mode = 'RGBA'
    camera.data.ortho_scale = w/100
    r.resolution_x = layers[name]['pixels']
    r.resolution_y = round(r.resolution_x*h/w)
    scene.cycles.samples = 192
    r.filepath = str((out / f'{name}-seated.png').resolve())
    bpy.ops.render.render(write_still=True)
    bank.is_holdout = False
    plane.hide_render = False
    r.film_transparent = False
    r.image_settings.color_mode = 'RGB'
    for obj in group.objects:
        obj.visible_camera = False
    camera.data.ortho_scale = 2*w/100
    r.resolution_x, r.resolution_y = round(4*w), round(4*h)
    for mode in ('night', 'moon', 'day'):
        scene.frame_set(1 if mode == 'day' else 2)
        for light in ('Night | amber through paper', 'Night | light through crown'):
            bpy.data.objects[light].hide_render = mode == 'moon'
        for pass_name in ('clear', 'raised', 'cast'):
            group.hide_render = pass_name != 'cast'
            bank.hide_render = pass_name == 'clear'
            scene.cycles.samples = 256 if mode != 'day' else 192
            r.filepath = str((out / f'{name}-{mode}-{pass_name}.png').resolve())
            bpy.ops.render.render(write_still=True)
    group.hide_render = True
    bank.hide_render = True
