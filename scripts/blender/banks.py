"""Build editable banks on the locked XY grid from the actual scan silhouettes."""
import json
from pathlib import Path
from runpy import run_path
from mathutils import Vector
import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
layers = json.loads(scene['web_layers'])
sand = bpy.data.objects['Quartz sand • Z = 0']
surface = run_path(str(Path(__file__).with_name('bank_surface.py')))
settled = surface['material'](sand.active_material)
group = bpy.data.collections.new('Quartz | raised stone edges')
scene.collection.children.link(group)

def build_bank(name, seed):
    scan = bpy.data.objects[name]
    # Keep the bank footprint independent of the viewport subdivision level.
    # Cycles resolves the final intersection with the smoothed rock at export.
    tree = BVHTree.FromPolygons([v.co for v in scan.data.vertices],
                               [f.vertices[:] for f in scan.data.polygons])
    inverse = scan.matrix_world.inverted()
    w, h = layers[name]['size']
    x, y = layers[name]['center']
    scale = min(1., (w/210)**.5)
    step = .58 * scale  # cm
    xs = np.arange(-w/2-19, w/2+19, step)
    ys = np.arange(-h/2-19, h/2+19, step)
    xx, yy = np.meshgrid(xs, ys)
    center = ((x-720)/100, (450-y)/100, 0)
    down = inverse.to_3x3() @ Vector((0,0,-1))
    def hit(u,v):
        start = inverse @ Vector((center[0]+u/100, center[1]+v/100, 3))
        return tree.ray_cast(start, down)[0] is not None
    inside = np.array([[hit(u,v) for u in xs] for v in ys])
    assert inside.any() and not inside[0].any()
    # Chamfer distance in centimetres on each side of the silhouette.
    edge = inside & ~(np.roll(inside,1,0) & np.roll(inside,-1,0) &
                      np.roll(inside,1,1) & np.roll(inside,-1,1))
    d = np.where(edge,0.,99.)
    for _ in range(32):
        prev = d
        for axis in (0,1):
            d = np.minimum(d, np.minimum(np.roll(prev,1,axis),np.roll(prev,-1,axis))+step)
        for shift in (-1,1):
            row = np.roll(prev,shift,0)
            d = np.minimum(d, np.minimum(np.roll(row,1,1),np.roll(row,-1,1))+step*2**.5)
    d = np.where(inside,-d,d)
    def soften(field, passes):
        for _ in range(passes):
            for axis in (0,1):
                field = (np.roll(field,1,axis)+2*field+np.roll(field,-1,axis))*.25
        return field
    d = soften(d,6)
    rng = np.random.default_rng(seed)
    def field(period):
        u,v = (xx-xx.min())/period,(yy-yy.min())/period
        i,j = u.astype(int),v.astype(int)
        a = rng.standard_normal((j.max()+2,i.max()+2))
        u,v = u-i,v-j
        u,v = u*u*(3-2*u),v*v*(3-2*v)
        return (a[j,i]*(1-u)+a[j,i+1]*u)*(1-v)+(a[j+1,i]*(1-u)+a[j+1,i+1]*u)*v
    drift = np.clip(3.55 + 1.24*field(16) + .36*field(3.4),1.25,5.6)
    # A shallow outer slope, steeper under the scan. Sink the perimeter
    # below Z=0 to avoid a hard join or coplanar surface at the base.
    width = np.where(d < -1, 4.1, 7.5+.85*drift)
    t = np.clip(1-np.abs(d/scale+1)/width,0,1)
    z = scale * ((drift + .10*field(.85))*t*t*(3-2*t)-.055)
    live = z > -.049*scale
    cells = live[:-1,:-1] | live[1:,:-1] | live[:-1,1:] | live[1:,1:]
    a = np.flatnonzero(cells.ravel())
    a += a//(len(xs)-1)
    quads = np.stack((a,a+1,a+1+len(xs),a+len(xs)),axis=1)
    used, idx = np.unique(quads.ravel(), return_inverse=True)
    verts = np.column_stack([f.ravel()[used] for f in (xx,yy,z)])/100
    mesh = bpy.data.meshes.new('Banked quartz | '+name)
    mesh.from_pydata(verts.tolist(),[],idx.reshape(-1,4).tolist())
    mesh.materials.append(settled)
    surface['settle'](mesh, scale, seed + 200)
    mesh.polygons.foreach_set('use_smooth',np.ones(len(quads),dtype=bool))
    mesh.update()
    obj = bpy.data.objects.new('Sand rise | '+name,mesh)
    obj.location = center
    group.objects.link(obj)
    print(name,len(quads),'quads, peak cm',round(max(v.co.z for v in mesh.vertices)*100,2),flush=True)

for i,name in enumerate(('stone-1','stone-2','pebble')):
    build_bank(name,517+i)
if __name__ == '__main__':
    bpy.context.preferences.filepaths.save_version = 0
    bpy.ops.wm.save_as_mainfile(filepath=str(Path('build/Harcourt-banked.blend').resolve()),compress=True)
