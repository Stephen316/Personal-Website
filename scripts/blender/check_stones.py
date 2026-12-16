"""Verify the scan surfaces, exposed mineral detail and living moss.

Run in a background Blender process with the packed garden open. Nothing is
saved to the blend. The probes per stone share a camera and sample seed.
"""
import json
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory

import bmesh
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
        if any(tag in image.name for tag in ('NormalGL', 'nor_gl', 'Displacement', 'Roughness', 'cavities')):
            assert image.colorspace_settings.name == 'Non-Color', image.name


def check_surface(obj):
    """UV islands may split texture coordinates but must share geometry."""
    sub = next(m for m in obj.modifiers if m.type == 'SUBSURF')
    assert sub.subdivision_type == 'CATMULL_CLARK' and sub.show_render, obj.name
    growth = obj.modifiers['Soft moss | raised beds']
    assert growth.type == 'NODES' and growth.show_render, obj.name
    assert obj.modifiers.find(sub.name) < obj.modifiers.find(growth.name), obj.name
    mesh = bmesh.new()
    try:
        mesh.from_mesh(obj.data)
        assert all(face.smooth for face in mesh.faces), obj.name
        assert not bmesh.ops.find_doubles(mesh, verts=mesh.verts[:], dist=0.)['targetmap'], obj.name
        for edge in mesh.edges:
            if not edge.is_manifold:
                assert edge.is_boundary and all(abs(v.co.z) < .00001 for v in edge.verts), (
                    obj.name, 'open edge above sand', edge.index)
    finally:
        mesh.free()


def greenness(rgb):
    """Compare chromaticity independently of overall brightness."""
    return (rgb[:, :, 1] - rgb[:, :, 0]) / np.maximum(rgb.sum(axis=2), 1.e-6)


def check_minerals(name, rock, z, raised, normal, colour):
    """Measure exposed stone separately from the displaced moss cushions."""
    uncut = probe('Position', rock['Fissures'])
    smooth = probe('Normal', rock['Fissures'])
    untinted = probe('Diffuse Color', rock['Minerals'])
    exposed = (z > .02) & (uncut > .02) & (np.abs(raised) < .1)
    pits = exposed & (uncut - z > .0002)
    changed = np.linalg.norm(normal - smooth, axis=2) > .01
    pigments = np.linalg.norm(colour - untinted, axis=2) > .004
    assert (pits & changed).sum() > 100, (name, 'no relief and normal detail in the rock fissures')
    assert (exposed & pigments).sum() > 100, (name, 'no mineral colour on exposed stone')
    print(name, 'recessed rock samples with normal detail', (pits & changed).sum(),
          'mineral colours', (exposed & pigments).sum(), flush=True)


# Measure the actual passes so a connected but ineffective control fails.
view.use_pass_position = view.use_pass_normal = True
view.use_pass_diffuse_color = True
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
        check_surface(bpy.data.objects[name])
        collection = bpy.data.collections[name]
        collection.hide_render = False
        layer = layers[name]
        x, y = layer['center']
        w, h = layer['size']
        scene.camera.location = ((x-720)/100, (450-y)/100, 16)
        scene.camera.data.ortho_scale = w/100
        aspect = round(layer['pixels']*h/w)/layer['pixels']
        r.pixel_aspect_x, r.pixel_aspect_y = max(1., 1/aspect), max(1., aspect)
        obj = bpy.data.objects[name]
        material = obj.active_material
        # The two explicit bump nodes replace Cycles' automatic bump pass.
        assert material.displacement_method == 'DISPLACEMENT', name
        moss = material.node_tree.nodes['Moss on ledges'].inputs
        # Drop the cached render mesh when changing the modifier stack.
        # Otherwise Cycles can reuse the raised bed as its own baseline.
        growth = obj.modifiers['Soft moss | raised beds']
        socket = growth.node_group.interface.items_tree['Shoots per m²']
        density = getattr(growth.properties.inputs, socket.identifier)
        amount = density.value
        r.use_persistent_data = False
        try:
            growth.show_render = False
            obj.update_tag(refresh={'DATA'})
            view.update()
            base = probe('Position', moss['Moss height (m)'])
            # Keep the bed and its shader in place to isolate the actual
            # leaves. A connected prototype buried in the rock must fail.
            growth.show_render = True
            density.value = 0.
            obj.update_tag(refresh={'DATA'})
            view.update()
            bare = probe('Position')
        finally:
            growth.show_render = True
            density.value = amount
            obj.update_tag(refresh={'DATA'})
            view.update()
            r.use_persistent_data = True
        z = probe('Position')
        sculpt = probe('Position', moss['Moss height (m)'])
        normal = probe('Normal')
        smooth = probe('Normal', moss['Moss normal'])
        unbumped = probe('Normal', moss['Moss bump'])
        colour = probe('Diffuse Color')
        plain = probe('Diffuse Color', moss['Colour variation'])
        raised = (z - base) * 1000
        sculpted = (sculpt - base) * 1000
        displaced = (z - sculpt) * 1000
        # Ignore submillimetre numerical differences and outlying edge rays.
        bed = (base > .025) & (raised > .5)
        leaves = bed & (bare > .025) & (z - bare > .001)
        tuft = bed & (sculpted > 2.) & (displaced > .5)
        changed = np.linalg.norm(normal - smooth, axis=2) > .01
        bumped = np.linalg.norm(normal - unbumped, axis=2) > .01
        assert bed.sum() > 100 and np.median(raised[bed]) > 4., (name, 'flat moss beds')
        assert leaves.sum() > 30, (name, 'no visible shoots above the moss')
        assert tuft.sum() > 100, (name, 'no independent shoot displacement on the cushions')
        assert (tuft & changed).sum() > 100, (name, 'no moss normal on the raised surface')
        assert (tuft & bumped).sum() > 100, (name, 'no tip bump on the raised surface')
        shift = greenness(colour) - greenness(plain)
        assert (tuft & (shift > .02)).sum() > 30, (name, 'no fresh moss')
        assert (tuft & (shift < -.02)).sum() > 30, (name, 'no dry moss')
        check_minerals(name, material.node_tree.nodes['Weathered stone'].inputs,
                       z, raised, normal, colour)
        print(name, 'bed samples', bed.sum(), 'median lift (mm)', round(float(np.median(raised[bed])), 2),
              'visible leaves', leaves.sum(), 'shoot displacement', tuft.sum(), 'normal detail', (tuft & changed).sum(),
              'tip bump', (tuft & bumped).sum(), flush=True)
        collection.hide_render = True
