"""Check the packed shoreline on the placement grid without modifying the scene."""
from collections import Counter
from pathlib import Path
from runpy import run_path
import json

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

scene = bpy.context.scene
layers = json.loads(scene['web_layers'])
stone_surfaces = run_path(str(Path(__file__).with_name('shore_stones.py')))['stone_surfaces']
cx, cy, width, height = scene['stone_crop']
x0, y0 = round(cx - width/2), round(cy - height/2)
objects = bpy.data.objects
substrates = ['shoreline | graded surface', 'moss-west | graded surface',
              'moss-middle | graded surface', 'moss-east | graded surface', 'Quartz sand • Z = 0']
trees = []
for name in substrates:
    o = objects[name]
    trees.append(BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices],
                                       [p.vertices[:] for p in o.data.polygons]))

for cam in (o for o in scene.objects if o.type == 'CAMERA'):
    assert cam.data.type == 'ORTHO' and abs(cam.data.ortho_scale - 14.4) < 1e-5, cam.name
    assert all(abs(a) < 1e-6 for a in cam.rotation_euler), cam.name
    assert all(cam.lock_location) and all(cam.lock_rotation), cam.name

points = []
surface = np.full((width, height), -np.inf)
for name, layer in layers.items():
    if 'pebblesXYDiameter' not in layer:
        continue
    group = bpy.data.collections[name]
    bx, by = layer['center']
    bw, bh = layer['size']
    for o in group.objects:
        x, y = round(o.location.x*100 + 720), round(450 - o.location.y*100)
        dx, dy, lo, hi, bounds = stone_surfaces(o.data, o.rotation_euler, o.scale)
        left, top, right, bottom = bounds
        assert bx-bw/2 <= x+left and x+right <= bx+bw/2, (o.name, 'horizontal crop')
        assert by-bh/2 <= y+top and y+bottom <= by+bh/2, (o.name, 'vertical crop')
        ix, iy = x+dx-x0, y+dy-y0
        assert min(ix) >= 0 and max(ix) < width and min(iy) >= 0 and max(iy) < height, o.name
        for i,j in zip(ix, iy):
            if np.isfinite(surface[i,j]):
                continue
            start = ((x0+i-720)/100, (450-y0-j)/100, 1)
            hits = [tree.ray_cast(start, (0,0,-1))[0] for tree in trees]
            surface[i,j] = max(p.z for p in hits if p is not None)
        points.append((o, ix, iy, lo+o.location.z, hi+o.location.z))

# Each stone can be supported by any lower course. Exclude individual
# gravel grains and moss fibres, which would mask a poor fit to the bed.
gaps = []
for o, ix, iy, lo, hi in sorted(points, key=lambda row: row[0].location.z):
    gap = float(np.min(lo - surface[ix,iy]))
    gaps.append((gap, o.name))
    surface[ix,iy] = np.maximum(surface[ix,iy], hi)

print('Checked', len(points), 'stones', dict(Counter(o['course'] for o,*_ in points)))
print('Largest signed clearance in mm', round(max(gaps)[0]*1000, 3))
floating = [(name, round(gap*1000, 2)) for gap, name in gaps if gap > .002]
assert not floating, ('Clearance over 2 mm', floating)
