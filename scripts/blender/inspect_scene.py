"""Temporary geometry inspection only. Never change the saved cameras."""
from pathlib import Path
import bpy
import sys
from mathutils import Vector
s=bpy.context.scene
d=bpy.context.preferences.addons['cycles'].preferences
try:
    d.compute_device_type='OPTIX'
    d.refresh_devices()
    if any(gpu.type=='OPTIX' for gpu in d.devices):
        for gpu in d.devices: gpu.use=gpu.type=='OPTIX'
        s.cycles.device='GPU'
except TypeError:
    pass
s.cycles.samples=16
s.render.resolution_x,s.render.resolution_y=1440,940
cam=s.camera.copy()
cam.data=s.camera.data.copy()
s.collection.objects.link(cam)
s.camera=cam
at=Vector((4.25,.78,1.03))
dest=Path.cwd()/'design/garden/proofs'
dest.mkdir(exist_ok=True,parents=True)
def render(name):
    s.render.filepath=str(dest/(name+'.png'))
    bpy.ops.render.render(write_still=True)
# A higher-density detail crop along the same axis as the page.
cam.location=(3.45,-7.19,16)
cam.rotation_euler=(0,0,0)
cam.data.ortho_scale=4.8
s.cycles.samples=36
s.render.resolution_y=740
render('moss-detail')
# The 1.6 m sand/gravel junction and its wider context, both straight down.
cam.location=(-1.22,-7.05,16)
cam.data.ortho_scale=1.6
s.render.resolution_x,s.render.resolution_y=1232,624
render('sand-detail')
cam.location=(0,-7.64,16)
cam.data.ortho_scale=14.4
s.render.resolution_x,s.render.resolution_y=1440,480
render('shore-overview')
if '--bank' in sys.argv: sys.exit(0)
s.cycles.samples=16
cam.location=at+Vector((-3,-12,7))
cam.rotation_euler=(at-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.ortho_scale=7.65
s.render.resolution_y=940
render('construction')
m=bpy.data.materials.new('Inspection • topology')
m.use_nodes=True
nodes=m.node_tree.nodes
wire=nodes.new('ShaderNodeWireframe')
wire.use_pixel_size=True
wire.inputs[0].default_value=.72
mix=nodes.new('ShaderNodeMixRGB')
mix.inputs[1].default_value=(.61,.71,.75,1)
mix.inputs[2].default_value=(.012,.03,.046,1)
links=m.node_tree.links
links.new(wire.outputs[0],mix.inputs[0])
links.new(mix.outputs[0],nodes['Principled BSDF'].inputs['Base Color'])
bpy.context.view_layer.material_override=m
bpy.data.objects['Quartz sand • Z = 0'].hide_render=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.048,.064,.08,1)
render('wireframe')
