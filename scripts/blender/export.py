"""Batch-render from a packed scene. This never saves over the artist's file."""
from contextlib import contextmanager
from pathlib import Path
from runpy import run_path
import json
import sys
import math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

scene=bpy.context.scene
out=Path.cwd()/'build/garden'
out.mkdir(parents=True,exist_ok=True)
run_path(str(Path(__file__).with_name('quality.py')))['configure'](scene)

layers=json.loads(scene['web_layers'])
(out/'water.json').write_text(scene['water_profile'])
strip_box=list(scene['stone_crop'])
(out/'stone-crop.json').write_text(json.dumps(dict(box=strip_box,base=scene['shore_base'],
    level=bpy.data.objects['Still water | review only'].data.vertices[0].co.z)))
selected=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
view=bpy.context.view_layer
for im in bpy.data.images:
    if im.source=='FILE' and im.users:
        print(im.name, 'packed',bool(im.packed_file))
        assert im.packed_file

# The blue channel separates open sky from leaves in the packed panorama.
# Keep scene-linear values and flip Blender's bottom-up rows to page order.
environment=bpy.data.images['studio_garden.hdr']
width,height=environment.size
pixels=np.empty(width*height*4,dtype=np.float32)
environment.pixels.foreach_get(pixels)
np.save(out/'canopy-sky.npy',pixels.reshape(height,width,4)[::-1,:,2])
del pixels

camera=scene.camera.copy()
camera.data=scene.camera.data.copy()
scene.collection.objects.link(camera)
scene.camera=camera
scene.render.film_transparent=True
scene.render.image_settings.color_depth='8'
scene.render.use_persistent_data=True
plane=bpy.data.objects['Quartz sand • Z = 0']
plane.hide_render=True
edges=bpy.data.collections['Quartz | raised stone edges']
edges.hide_render=True
water=bpy.data.objects['Still water | review only']
water.hide_render=True
groups={name:bpy.data.collections[name] for name in layers}
for c in groups.values(): c.hide_render=True

def crop(x,y,w,h,px):
    camera.location=((x-720)/100,(450-y)/100,16)
    camera.data.ortho_scale=w/100
    scene.render.resolution_x=px
    scene.render.resolution_y=round(px*h/w)

def render(file,samples):
    scene.render.filepath=str(out/(file+'.png'))
    scene.cycles.samples=samples
    bpy.ops.render.render(write_still=True)

def heights(c,name):
    # Ray intersections are in metres, independent of display transforms, AA
    # coverage, materials and exposure. Resample the entire rectangular crop.
    tree=[]
    for o in c.objects:
        verts=[o.matrix_world @ v.co for v in o.data.vertices]
        tree.append(BVHTree.FromPolygons(verts,[p.vertices[:] for p in o.data.polygons]))
    width=camera.data.ortho_scale
    height=width*scene.render.resolution_y/scene.render.resolution_x
    x,y,_=camera.location
    pixels=np.zeros((256,256),dtype=np.float32)
    for row in range(256):
        for col in range(256):
            start=(x+width*((col+.5)/256-.5),y+height*(.5-(row+.5)/256),16)
            for bvh in tree:
                hit=bvh.ray_cast(start,(0,0,-1))[0]
                if hit: pixels[row,col]=max(pixels[row,col],hit.z/width)
    np.save(out/(name+'.npy'),pixels)

def visible_stones(c,name,info):
    # Stacked stones can overlap in projection. Record the first mesh
    # reached by the orthographic ray, including where two centres coincide.
    vertices,faces,ids=[],[],[]
    for i,o in enumerate(c.objects):
        start=len(vertices)
        vertices.extend(o.matrix_world @ v.co for v in o.data.vertices)
        faces.extend(tuple(start+index for index in p.vertices) for p in o.data.polygons)
        ids.extend([i+1]*len(o.data.polygons))
    tree=BVHTree.FromPolygons(vertices,faces,all_triangles=True)
    w,h=info['size']
    left,top=info['center'][0]-w/2,info['center'][1]-h/2
    owner=np.zeros((3*h,3*w),dtype=np.uint16)
    elevation=np.full(owner.shape,-1,dtype=np.float32)
    for row in range(3*h):
        y=(450-top-(row+.5)/3)/100
        for col in range(3*w):
            x=(left+(col+.5)/3-720)/100
            point,_,hit,_=tree.ray_cast((x,y,3),(0,0,-1))
            if hit is not None:
                owner[row,col]=ids[hit]
                elevation[row,col]=point.z
    np.save(out/(name+'-owner.npy'),owner)
    np.save(out/(name+'-surface.npy'),elevation)

courses=[c for name,c in groups.items() if name.startswith('shore-pebbles-')]
stones=('stone-1','stone-2','pebble')

@contextmanager
def surroundings():
    """Keep the other meshes in the camera render's light paths.

    The selected layer and any holdouts are already enabled. Everything
    else can reflect, cast shadows and bounce light, even behind the lens
    cutout. Leave the keyed inlays and paper's shadow switch alone.
    """
    paths=dict(max_bounces=6, diffuse_bounces=3, glossy_bounces=3, transparent_max_bounces=16)
    original={key:getattr(scene.cycles,key) for key in paths}
    for key,value in paths.items(): setattr(scene.cycles,key,value)
    hidden=[c for c in (*groups.values(),edges) if c.hide_render]
    objects=[o for c in hidden for o in c.objects if o.visible_camera]
    surfaces=[o for o in (plane,water) if o.hide_render]
    for c in hidden: c.hide_render=False
    for o in surfaces: o.hide_render=False
    for o in objects+surfaces: o.visible_camera=False
    try:
        yield
    finally:
        for key,value in original.items(): setattr(scene.cycles,key,value)
        for o in objects+surfaces: o.visible_camera=True
        for o in surfaces: o.hide_render=True
        for c in hidden: c.hide_render=True

def colours(name):
    # Keep the original cool fill and crisp scan detail on the three
    # daylight stones. Their raised sand and contacts have separate passes.
    if name in stones:
        render(name+'-day',192)
    with surroundings():
        if name not in stones:
            render(name+'-day',192)
        if name=='lantern':
            # Match the crop to the moving shade so the paper fibres stay
            # registered when blending the bough and hanger shadows.
            width=camera.data.ortho_scale
            for pose,scale in run_path(str(Path(__file__).with_name('lantern.py')))['daylight_poses']():
                camera.data.ortho_scale=width*scale
                render('lantern-day-'+pose,192)
            camera.data.ortho_scale=width
        scene.frame_set(2)
        render(name+'-night',256)
        if name in stones:
            # On phones the rock group is far beyond the lantern.
            lamps=[bpy.data.objects['Night | '+key] for key in
                   ('amber through paper','light through crown','reflected amber')]
            for light in lamps: light.hide_render=True
            bpy.data.collections['03 | Sakura and lantern'].hide_render=True
            render(name+'-moon',192)
            bpy.data.collections['03 | Sakura and lantern'].hide_render=False
            for light in lamps: light.hide_render=False

def cut_buried_parts(enabled):
    # Match the exposed silhouette to the real contact with moss and sand.
    # The receiver itself stays transparent in every stone render.
    plane.hide_render=not enabled
    plane.is_holdout=enabled
    for key in ('shoreline','moss-west','moss-east','moss-middle'):
        groups[key].hide_render=not enabled
        for obj in groups[key].objects:
            obj.is_holdout=enabled

for name,c in groups.items():
    info=layers[name]
    bounds=[(o.matrix_world @ Vector(v)).z for o in c.objects for v in o.bound_box]
    info['zMetres']=[round(min(bounds),4),round(max(bounds),4)]
    if selected and name not in selected: continue
    c.hide_render=False
    crop(*info['center'],*info['size'],info['pixels'])
    if name in stones: heights(c,name)
    if c in courses:
        visible_stones(c,name,info)
        cut_buried_parts(True)
    scene.frame_set(1)
    view.material_override=bpy.data.materials['Study | unglazed grey']
    render(name+'-grey',64)
    view.material_override=None
    colours(name)
    c.hide_render=True
    if c in courses: cut_buried_parts(False)

# Keep inter-course occlusion across all five internal boundaries. The
# closer web view needs finer stone edges than the individual edit layers.
bank_selected=not selected or any(c.name in selected for c in courses)
if bank_selected:
    for c in courses: c.hide_render=False
    cut_buried_parts(True)
    crop(*strip_box,4*strip_box[2])
    scene.frame_set(1)
    view.material_override=bpy.data.materials['Study | unglazed grey']
    render('suhama-grey',64)
    view.material_override=None
    colours('suhama')
    for c in courses: c.hide_render=True
    cut_buried_parts(False)

# Isolate direct sunlight on a matte receiver. The actor is invisible to
# camera rays but casts its true shadow at its original elevation.
scene.frame_set(1)
# The local offsets below already account for the slope of each seat.
for vertex in plane.data.vertices: vertex.co.z=0
plane.data.update()
plane.hide_render=False
scene.world=bpy.data.worlds.new("Black • isolated lights")
scene.world.color=(0,0,0)
scene.view_settings.view_transform='Raw'
scene.view_settings.look='None'
scene.cycles.max_bounces=0
mat=bpy.data.materials.new('Lambert • unit receiver')
mat.use_nodes=True
nodes=mat.node_tree.nodes
diffuse=nodes.new('ShaderNodeBsdfDiffuse')
diffuse.inputs['Color'].default_value=(1,1,1,1)
mat.node_tree.links.new(diffuse.outputs[0],nodes['Material Output'].inputs[0])
view.material_override=mat
sun=bpy.data.objects['Day | broad sun'].data
sun.animation_data_clear()
sun.color=(1,1,1)
sun.energy=math.pi/.8
scene.render.image_settings.color_depth='16'
for name,c in groups.items():
    info=layers[name]
    x,y=info['center']
    w,h=info['size']
    peak=info['zMetres'][1]*100
    box=[x+peak*.18,y+peak*.33,round(w+peak*.81+22),round(h+peak*1.14+22)]
    info['shadowBox']=box
    if selected and name not in selected: continue
    if name in ('cherry','lantern','beam'): continue  # AgX pairs in receivers.py
    crop(*box,round(box[2]*1.3))
    c.hide_render=False
    for o in c.objects:
        o.visible_camera=False
        # A matte override would turn the graded sand/gravel mix into
        # a solid slab. Only individual chips cast across that seam.
        if name == 'shoreline' and o.name == 'shoreline | graded surface':
            o.visible_shadow=False
        if name == 'shoreline' and 'Chip relief' in o.data.attributes:
            data=o.data
            coords=np.empty((len(data.vertices),3),dtype=np.float32)
            data.vertices.foreach_get('co',coords.ravel())
            relief=np.empty(len(data.vertices),dtype=np.float32)
            data.attributes['Chip relief'].data.foreach_get('value',relief)
            coords[:,2]=relief
            data.vertices.foreach_set('co',coords.ravel())
            data.update()
        if name.startswith('shore-pebbles-'):
            # Project onto the graded gravel directly beneath each stone.
            o.location.z=o['bed_offset']
    render(name+'-shadow',128)
    c.hide_render=True

if bank_selected:
    crop(*strip_box,2*strip_box[2])
    for c in courses: c.hide_render=False
    render('suhama-shadow',128)
    for c in courses: c.hide_render=True

if not selected or 'lantern' in selected:
    scene.frame_set(2)
    sun.energy=0
    scene.view_settings.exposure=-4
    crop(1296,302,940,940,940)
    render('spill',256)
(out/'layers.json').write_text(json.dumps(layers,indent=2))
