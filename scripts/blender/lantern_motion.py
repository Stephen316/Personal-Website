"""Make an editable daylight study without changing the two-frame artist file."""
from pathlib import Path
from runpy import run_path

import bpy

scripts = Path(__file__).parent
lamp = run_path(str(scripts / 'lantern.py'))
scale = lamp['PAPER_SCALES']
scene = bpy.context.scene
scene.frame_set(1)
pin = lamp['suspension_point']()

# Freeze the day/night switch at daylight before reusing the timeline.
for pool in (bpy.data.objects, bpy.data.lights, bpy.data.materials, bpy.data.worlds):
    for obj in pool:
        for block in (obj, getattr(obj, 'node_tree', None)):
            if block is not None and block.animation_data:
                block.animation_data_clear()
scene.timeline_markers.clear()
scene.name = 'Harcourt | Lantern in daylight'

rig = bpy.data.objects.new('Shade | scale at the hanging pin', None)
scene.collection.objects.link(rig)
rig.location = pin
rig.empty_display_type, rig.empty_display_size = 'CIRCLE', .74
rig.show_in_front = True
rig.lock_location = rig.lock_rotation = (True,) * 3
bpy.context.view_layer.update()
for obj in bpy.data.collections['lantern'].objects:
    assert obj.parent is None, obj.name
    obj.parent = rig
    obj.matrix_parent_inverse = rig.matrix_world.inverted()

# Hold each pose for inspection. Use the same endpoints as the web export.
scene.frame_start, scene.frame_end = 1, 132
scene.render.fps, scene.render.fps_base = 30, 1
for frame, size, label in [
    (1, 1, 'Rest'), (13, 1, 'Expand'), (37, scale['hover'], 'Hover'),
    (57, scale['hover'], 'Press'), (65, scale['press'], 'Pressed'),
    (78, scale['hover'], 'Release'), (96, scale['hover'], 'Leave'),
    (120, 1, 'Return'), (132, 1, 'End'),
]:
    rig.scale = (size,) * 3
    rig.keyframe_insert(data_path='scale', frame=frame, group='Paper')
    scene.timeline_markers.new(label, frame=frame)
rig.animation_data.action.name = 'Lantern | expand, press and return'
scene.frame_set(1)

camera = scene.camera.copy()
camera.data = scene.camera.data.copy()
scene.collection.objects.link(camera)
camera.name = 'Lantern | motion close-up'
camera.location = (pin.x + .105, pin.y - .26, 16)
camera.rotation_euler = (0, 0, 0)
camera.data.ortho_scale = 3.12
scene.camera = camera
run_path(str(scripts / 'quality.py'))['configure'](scene)
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 864, 864, 100
r.image_settings.file_format = 'PNG'
r.image_settings.color_mode, r.image_settings.color_depth = 'RGB', '8'
r.film_transparent = False
r.use_persistent_data = True
r.filepath = '//frames/lantern-'
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = scene.cycles.glossy_bounces = 3
scene.cycles.transparent_max_bounces = 16
scene.cycles.samples = 144
scene.cycles.use_animated_seed = False

bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        area.spaces.active.region_3d.view_perspective = 'CAMERA'
        area.spaces.active.overlay.show_overlays = False
dest = Path.cwd() / 'build/lantern-response/Lantern.blend'
dest.parent.mkdir(exist_ok=True, parents=True)
bpy.ops.wm.save_as_mainfile(filepath=str(dest), compress=True, relative_remap=False)
