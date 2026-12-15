"""Measure displaced quartz in the packed garden. Run in background Blender, never save."""
import json
from math import cos, radians, tau
from pathlib import Path
from runpy import run_path

import bpy


scene = bpy.context.scene
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)
out = Path.cwd() / 'build/raked-sand'
out.mkdir(parents=True, exist_ok=True)

# Match the web shadow receivers. Isolate the keyed rig from the props, whose
# occlusion and reflections are already separate layers on the site.
for name in json.loads(scene['web_layers']):
    bpy.data.collections[name].hide_render = True
bpy.data.collections['Quartz | raised stone edges'].hide_render = True
bpy.data.objects['Still water | review only'].hide_render = True
bed = bpy.data.objects['Quartz sand • Z = 0']
bed.hide_render = True
quartz = bed.active_material.copy()
shader = quartz.node_tree.nodes['Principled BSDF']
for socket in ('Base Color', 'Normal'):
    for link in list(shader.inputs[socket].links):
        quartz.node_tree.links.remove(link)
shader.inputs['Base Color'].default_value = (.79, .71, .56, 1)

# Centimetres in page coordinates. Include the dark side of the tilted disk
# beyond the desktop crop, since the lamp moves relative to the mobile frame.
cx, cy = 1152, 302
width, height = 1024, 832
pitch = 14.04
lamp = bpy.data.objects['Night | amber through paper']
camera = scene.camera
camera.location = ((cx - 720) / 100, (450 - cy) / 100, 16)
camera.data.ortho_scale = width / 100
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
r.film_transparent = False
r.use_persistent_data = True
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode = 'RGB'
r.image_settings.color_depth = '16'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 3
scene.cycles.samples = 96


def section(u, profile):
    if profile == 'tines':
        # A fresh pass at unit pressure, as in Sand.sweep.
        def mound(d):
            return max(0, 1 - d*d)**2
        d = abs(u - round(u))
        return (mound((d - .42) / .23) + mound((.58 - d) / .23)) * .26 / .46 - mound(d / .26)
    return cos(tau * u)


def surface(angle, depth, profile):
    # Each strip runs along a furrow. Forty-eight real faces per pitch let
    # Cycles see the crests, self-shadowing and light bouncing between walls.
    vertices, faces = [], []
    for j in range(-3360, 3361):
        u = j / 48
        z = depth * section(u, profile)
        i = len(vertices)
        for t in (-10, 10):
            vertices.append((t, -u * pitch / 100, z))
        if i:
            faces.append((i - 2, i, i + 1, i - 1))
    data = bpy.data.meshes.new('Raked quartz')
    data.from_pydata(vertices, [], faces)
    data.materials.append(quartz)
    data.polygons.foreach_set('use_smooth', [True] * len(faces))
    data.update()
    obj = bpy.data.objects.new('Test bed', data)
    # Keep the long thin faces axis-aligned in the mesh acceleration tree.
    obj.location = (camera.location.x, camera.location.y, 0)
    obj.rotation_euler.z = -radians(angle)
    scene.collection.objects.link(obj)
    return obj


cases = [('flat', 0, 0)] + [('rings', angle, .012) for angle in range(0, 180, 30)]
cases.extend([('half', 75, .006), ('tines', 15, .012), ('tines', 105, .012)])
setup = dict(width=width, height=height, pitch=pitch, cases=cases,
             lamp=[720 + 100*lamp.location.x - cx, 450 - 100*lamp.location.y - cy,
                   100*lamp.location.z])
(out / 'setup.json').write_text(json.dumps(setup, indent=2))
for profile, angle, depth in cases:
    obj = surface(angle, depth, profile)
    for frame, mode in [(1, 'day'), (2, 'night')]:
        scene.frame_set(frame)
        r.filepath = str(out / f'{mode}-{profile}-{angle}.png')
        print('Measuring', r.filepath, flush=True)
        bpy.ops.render.render(write_still=True)
    data = obj.data
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(data)
