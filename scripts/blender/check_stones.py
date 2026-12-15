"""Verify that Cycles renders both normal and height detail on all three stones.

Run in a background Blender process with the packed garden open. Nothing is
saved to the blend. The four probes per stone share a camera and sample seed.
"""
import json
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory

import bpy
import numpy as np


scene = bpy.context.scene
view = bpy.context.view_layer
scene.frame_set(1)
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
layers = json.loads(scene['web_layers'])
for name in layers:
    bpy.data.collections[name].hide_render = True
bpy.data.collections['Quartz | raised stone edges'].hide_render = True
bpy.data.objects['Quartz sand • Z = 0'].hide_render = True
bpy.data.objects['Still water | review only'].hide_render = True

for image in bpy.data.images:
    if image.source == 'FILE' and image.users:
        assert image.packed_file, image.name
        if any(tag in image.name for tag in ('NormalGL', 'nor_gl', 'Displacement', 'Roughness')):
            assert image.colorspace_settings.name == 'Non-Color', image.name

# Read actual shaded normals and world positions. A connected socket alone
# cannot tell us whether the moss mask, normal basis or subdivision works.
view.use_pass_position = view.use_pass_normal = True
view.cycles.use_denoising = scene.cycles.use_denoising = False
scene.cycles.use_adaptive_sampling = False
scene.cycles.samples = 1
scene.cycles.max_bounces = 0
scene.cycles.filter_width = .01
r = scene.render
r.use_persistent_data = r.film_transparent = True
r.resolution_x = r.resolution_y = 256
r.resolution_percentage = 100
r.image_settings.file_format = 'OPEN_EXR'
r.image_settings.color_mode = 'RGBA'
r.image_settings.color_depth = '32'
tree = bpy.data.node_groups.new('Stone probes', 'CompositorNodeTree')
scene.compositing_node_group = tree
tree.interface.new_socket(name='Image', in_out='OUTPUT', socket_type='NodeSocketColor')
passes = tree.nodes.new('CompositorNodeRLayers')
result = tree.nodes.new('NodeGroupOutput')


def probe(channel, disabled=None):
    tree.links.new(passes.outputs[channel], result.inputs[0])
    if disabled is not None:
        original = disabled.default_value
        disabled.default_value = 0.
    try:
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(r.filepath)
        data = np.empty((256, 256, 4), dtype=np.float32)
        image.pixels.foreach_get(data.ravel())
        bpy.data.images.remove(image)
        assert np.isfinite(data).all(), channel
        return data[:, :, 2] if channel == 'Position' else data[:, :, :3]
    finally:
        if disabled is not None:
            disabled.default_value = original


with TemporaryDirectory() as folder:
    r.filepath = str(Path(folder) / 'probe.exr')
    for name in ('stone-1', 'stone-2', 'pebble'):
        collection = bpy.data.collections[name]
        collection.hide_render = False
        layer = layers[name]
        x, y = layer['center']
        w, h = layer['size']
        scene.camera.location = ((x-720)/100, (450-y)/100, 16)
        scene.camera.data.ortho_scale = w/100
        aspect = round(layer['pixels']*h/w)/layer['pixels']
        r.pixel_aspect_x, r.pixel_aspect_y = max(1., 1/aspect), max(1., aspect)
        material = bpy.data.objects[name].active_material
        assert material.displacement_method == 'BOTH', name
        moss = material.node_tree.nodes['Moss on ledges'].inputs
        z = probe('Position')
        bare = probe('Position', moss['Moss height (m)'])
        normal = probe('Normal')
        smooth = probe('Normal', moss['Moss normal'])
        raised = (z - bare) * 1000
        # Ignore submillimetre numerical differences and outlying edge rays.
        tuft = (bare > 0) & (raised > .5)
        changed = np.linalg.norm(normal - smooth, axis=2) > .01
        assert tuft.sum() > 100, (name, 'no physical moss displacement')
        assert (tuft & changed).sum() > 100, (name, 'no moss normal on the raised surface')
        print(name, 'raised samples', tuft.sum(), 'median lift (mm)', round(float(np.median(raised[tuft])), 2),
              'raised samples with normal detail', (tuft & changed).sum(), flush=True)
        collection.hide_render = True
