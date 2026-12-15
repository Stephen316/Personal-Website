"""Render the two locked cameras at double resolution from the packed scene."""
from pathlib import Path
from runpy import run_path
import sys
import bpy

root = Path.cwd()
scene = bpy.context.scene
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 2880, 1800, 100
r.film_transparent = False
r.use_persistent_data = True
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.image_settings.color_depth = '16'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 3
scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16
study = '--compare' in sys.argv
dest = root / ('build/cycles-check' if study else 'design/garden/cycles')
dest.mkdir(exist_ok=True, parents=True)

for camera, crop in [('Hero', (1030, 210, 1400, 556)), ('Bank', (888, 343, 1268, 553))]:
    scene.camera = next(o for o in scene.objects if o.type == 'CAMERA' and o.name.startswith(camera + ' |'))
    assert scene.camera.data.type == 'ORTHO' and abs(scene.camera.data.ortho_scale - 14.4) < 1e-4
    assert all(abs(a) < 1e-6 for a in scene.camera.rotation_euler)
    if study:
        x0, y0, x1, y1 = crop
        r.use_border = r.use_crop_to_border = True
        r.border_min_x, r.border_max_x = x0 / 1440, x1 / 1440
        r.border_min_y, r.border_max_y = 1 - y1 / 900, 1 - y0 / 900
    for frame, light in [(1, 'day'), (2, 'night')]:
        if study and ((camera == 'Hero') != (frame == 2)):
            continue
        scene.frame_set(frame)
        scene.cycles.samples = 256 if frame == 1 else 384
        for denoise in ([False, True] if study else [True]):
            scene.cycles.use_denoising = denoise
            name = camera.lower() + '-' + light + ('' if denoise else '-raw')
            r.filepath = str(dest / (name + '.png'))
            print(name, scene.cycles.samples, 'samples max', flush=True)
            bpy.ops.render.render(write_still=True)
