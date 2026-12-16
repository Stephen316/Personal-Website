"""Reproduce the stone reference views from the packed garden in background Blender."""
from pathlib import Path
from runpy import run_path

import bpy
from mathutils import Vector


scene = bpy.context.scene
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
out = Path('design/garden/proofs').resolve()
out.mkdir(parents=True, exist_ok=True)
camera = scene.camera
r = scene.render
# Release the subdivided rocks and leaf instances between camera views.
# Keeping the previous scene resident can starve the denoiser of memory.
r.use_persistent_data = False
r.resolution_percentage = 100
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.image_settings.color_depth = '8'
scene.cycles.samples = 192
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16
bpy.data.collections['02 | Moss and shoreline'].hide_render = True


def shoot(name, eye, width, resolution, target=None, frame=1):
    scene.frame_set(frame)
    camera.location = eye
    camera.rotation_euler = ((Vector(target) - camera.location).to_track_quat('-Z', 'Y').to_euler()
                             if target is not None else (0, 0, 0))
    camera.data.ortho_scale = width
    r.resolution_x, r.resolution_y = resolution
    r.filepath = str(out / f'tide-{name}.png')
    bpy.ops.render.render(write_still=True)


# The two overhead views share framing, exposure and seed. Keep the lamp
# for the shadow on the quartz, then isolate the sunlit macro views.
for frame, name in ((1, 'day'), (2, 'night')):
    shoot(name, (2.65, -.48, 16), 5.28, (1400, 1128), frame=frame)
shoot('contact', (2.016, -.878, 16), 2.61, (1504, 918), (2.016, -.878, 0))
bpy.data.collections['03 | Sakura and lantern'].hide_render = True
shoot('rock', (2.1268, -2.8067, 5.9542), 1.14, (1560, 1144), (3.7268, -.3067, 1.4542))
shoot('moss', (1., -3.05, 3.53), 1.2, (1485, 1107), (2.84, -.59, .88))
# A hand-width patch on the sloping right edge. Individual shoots are
# visible here, along with the transition to the bare mineral surface.
shoot('shoots', (3.98011, .04389, 16), .242, (1120, 900))
