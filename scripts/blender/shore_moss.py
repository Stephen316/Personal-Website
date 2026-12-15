"""Low colonies on the quartz side of the stones. All distances on the grid are cm."""
from pathlib import Path
from runpy import run_path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

stone_surfaces = run_path(str(Path(__file__).with_name('shore_stones.py')))['stone_surfaces']
MATS = ('moss-west', 'moss-east', 'moss-middle')


def smooth(lo, hi, x):
    a = np.clip((x-lo)/(hi-lo), 0, 1)
    return a*a*(3-2*a)


def variations(shape, sx, sy, rng):
    """Interpolate irregular patches at a specified physical length scale."""
    i, j = np.indices(shape, dtype=np.float32)
    x, y = i/sx, j/sy
    a, b = x.astype(int), y.astype(int)
    values = rng.standard_normal((a.max()+2, b.max()+2), dtype=np.float32)
    dx, dy = smooth(0,1,x-a), smooth(0,1,y-b)
    return ((1-dx)*((1-dy)*values[a,b] + dy*values[a,b+1]) +
            dx*((1-dy)*values[a+1,b] + dy*values[a+1,b+1]))


def relief(grid):
    """Interpolate the 1 cm ground survey to a 5 mm mesh."""
    result = np.empty((2*grid.shape[0]-1, 2*grid.shape[1]-1), dtype=np.float32)
    result[::2,::2] = grid
    result[1::2,::2] = (grid[1:,:]+grid[:-1,:])*.5
    result[:,1::2] = (result[:,2::2]+result[:,:-2:2])*.5
    return result


def proximity(rock):
    # Leave quartz open between groups. Moisture lingers right at the
    # stones and in narrow slots that are sheltered on both sides.
    steps = np.where(rock, 0., 18.)
    for _ in range(17):
        p = np.pad(steps, 1, mode='edge')
        straight = np.minimum.reduce([p[1:-1,:-2],p[1:-1,2:],p[:-2,1:-1],p[2:,1:-1]])
        corner = np.minimum.reduce([p[:-2,:-2],p[:-2,2:],p[2:,:-2],p[2:,2:]])
        steps = np.minimum(steps, np.minimum(straight+1, corner+1.414))
    return 1-smooth(0,11,steps)


def moss_material():
    m = bpy.data.materials['Sugi-goke | clipped growing tips']
    nodes, links = m.node_tree.nodes, m.node_tree.links
    coord = nodes.new('ShaderNodeTexCoord')
    coord.location = (-1380,0)
    # Object space is common to all three untransformed mesh groups.
    # The grain and colour stay continuous across their export crops.
    wide = nodes.get('Noise Texture')
    wide.inputs['Scale'].default_value = 5.2
    wide.inputs['Roughness'].default_value = .7
    links.new(coord.outputs['Object'], wide.inputs['Vector'])
    tips = nodes.new('ShaderNodeTexNoise')
    tips.label = 'Small cushions and growing tips'
    tips.location = (-1090,440)
    tips.inputs['Scale'].default_value = 92
    tips.inputs['Roughness'].default_value = .69
    tips.inputs['Detail'].default_value = 4
    links.new(coord.outputs['Object'], tips.inputs['Vector'])
    mix = nodes.new('ShaderNodeMixRGB')
    mix.label = 'Pale tips on older growth'
    mix.location = (-780,450)
    mix.inputs[0].default_value = .48
    links.new(wide.outputs[0], mix.inputs[1])
    links.new(tips.outputs[0], mix.inputs[2])
    ramp = nodes.get('Color Ramp')
    links.new(mix.outputs[0], ramp.inputs[0])
    for p, (t, col) in zip(ramp.color_ramp.elements, [
            (.32,(.009,.020,.006)), (.455,(.036,.063,.012)),
            (.55,(.107,.145,.037)), (.68,(.253,.269,.085))]):
        p.position, p.color = t, (*col,1)
    bump = nodes.get('Bump')
    links.new(tips.outputs[0], bump.inputs['Height'])
    bump.inputs['Distance'].default_value = .004
    bump.inputs['Strength'].default_value = .58
    coverage = nodes.new('ShaderNodeAttribute')
    coverage.location = (-1040,-480)
    coverage.attribute_name = 'Shoot cover'
    density = nodes.new('ShaderNodeMath')
    density.location = (-775,-440)
    density.operation = 'MULTIPLY'
    links.new(coverage.outputs['Fac'],density.inputs[0])
    links.new(tips.outputs[0],density.inputs[1])
    fringe = nodes.new('ShaderNodeMapRange')
    fringe.location = (-535,-480)
    fringe.label = 'Broken growing edge'
    fringe.inputs['From Min'].default_value = .048
    fringe.inputs['From Max'].default_value = .21
    links.new(density.outputs[0],fringe.inputs[0])
    links.new(fringe.outputs[0],nodes['Principled BSDF'].inputs['Alpha'])
    return m


def patch_mesh(name, group, points, faces, materials, indices=None):
    data = bpy.data.meshes.new(name)
    data.from_pydata(points.tolist(), [], faces.tolist())
    for m in materials:
        data.materials.append(m)
    if indices is not None:
        data.polygons.foreach_set('material_index', indices.astype(np.int32))
    else:
        data.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    data.update()
    obj = bpy.data.objects.new(name, data)
    group.objects.link(obj)
    return obj


def grow_patches(x0, y0, soil, green, shelter, layers, layout):
    m = moss_material()
    shades = [bpy.data.materials['Bryophyte | '+s] for s in ('deep','olive','tips','gold')]
    rng = np.random.default_rng(8149)
    z = relief(soil)
    factor = relief(green)
    rough = variations(z.shape,5.4,4.2,rng)
    # Low, rounded clumps with fine vertical texture and tapered torn edges.
    lift = factor * np.clip(.024 + .006*rough + .002*rng.standard_normal(z.shape), .007, .042)
    # In a narrow pocket the growing surface follows the two supporting
    # faces up from the underlying gravel. Leave the rock crowns clear.
    z += relief(shelter)*factor
    z += lift
    use = (factor[1:,1:]+factor[1:,:-1]+factor[:-1,1:]+factor[:-1,:-1]) > .07
    ii, jj = np.nonzero(use)
    x, y = x0+ii*.5, y0+jj*.5
    # Follow the same mesh across the width. Each quad belongs to only
    # one crop, and vertices along an internal boundary are identical.
    pieces = np.where(x < 480, 0, np.where(x < 960, 2, 1))
    for idx, key in enumerate(MATS):
        group = bpy.data.collections[key]
        for old in list(group.objects):
            geo = old.data
            bpy.data.objects.remove(old, do_unlink=True)
            if not geo.users:
                bpy.data.meshes.remove(geo)
        bx, by, bw, bh = layout['pieces'][1+idx]
        layers[key].update(center=[bx,by],size=[bw,bh],pixels=2*bw)
        subset = pieces == idx
        base = ii[subset]*z.shape[1]+jj[subset]
        quads = base[:,None] + np.array([0,1,z.shape[1]+1,z.shape[1]])
        ids, inv = np.unique(quads, return_inverse=True)
        i, j = np.unravel_index(ids,z.shape)
        points = np.column_stack(((x0+i*.5-720)/100, (450-y0-j*.5)/100, z[i,j]))
        surface = patch_mesh(key+' | graded surface', group, points, inv.reshape(-1,4), [m])
        surface.data.attributes.new('Shoot cover','FLOAT','POINT').data.foreach_set(
            'value', factor[i,j].astype(np.float32))

        # A dense short nap catches the sun, with fewer, pale sporophytes.
        tips = np.flatnonzero(rng.random(len(i)) < .14+.16*factor[i,j])
        origins = np.repeat(points[tips], 4, axis=0)
        n = len(origins)
        a = rng.uniform(0,2*np.pi,n)
        d = np.column_stack((np.cos(a),np.sin(a),np.zeros(n)))
        length = rng.uniform(.003,.014,(n,1))
        feet = origins + d*length*.33
        half = np.column_stack((-d[:,1],d[:,0],d[:,2]))*length*.095
        ends = feet + (d*rng.uniform(.16,.76,(n,1))+(0,0,.81))*length
        blades = np.stack((feet-half,feet+half,ends),axis=1).reshape(-1,3)
        tone = rng.choice(4, n, p=[.28,.49,.19,.04])
        patch_mesh(key+' | fine shoots',group,blades,np.arange(n*3).reshape(-1,3),shades,tone)
    print('Moss surface height above substrate in mm', np.round(1000*np.percentile(lift[use.nonzero()], [50,95,100]), 1))
    return z[::2,::2]


def grow(layers, layout):
    """Grow through the sand-side crevices and settle displaced stones."""
    bx, by, w, h = layout['stoneCrop']
    x0, y0 = round(bx-w/2), round(by-h/2)
    bed = bpy.data.objects['shoreline | graded surface']
    edge = {}
    for v in bed.data.vertices:
        x, y = round(v.co.x*100+720), 450-v.co.y*100
        edge[x] = min(edge.get(x,np.inf), y)
    x = x0+np.arange(w+1)
    y = y0+np.arange(h+1)
    d = y[None,:] - np.array([edge[i] for i in x])[:,None]
    substrate = BVHTree.FromPolygons([v.co for v in bed.data.vertices],
                                       [p.vertices[:] for p in bed.data.polygons])
    soil = np.zeros_like(d)
    for i, j in zip(*np.nonzero((d>=-1)&(d<70))):
        p = substrate.ray_cast(((x[i]-720)/100,(450-y[j])/100,1), (0,0,-1))[0]
        if p:
            soil[i,j] = max(p.z,0)
    rock = np.zeros_like(d, dtype=bool)
    support = np.zeros_like(d)
    stones = []
    for key in 'abcdef':
        for o in bpy.data.collections['shore-pebbles-'+key].objects:
            i = round(100*o.location.x+720)-x0
            j = round(450-100*o.location.y)-y0
            if d[i,j] > 68:
                continue
            dx, dy, lo, hi, _ = stone_surfaces(o.data, o.rotation_euler, o.scale)
            rock[i+dx,j+dy] = True
            if o['course'] in ('lower','upper'):
                support[i+dx,j+dy] = np.maximum(support[i+dx,j+dy],o.location.z+hi)
            stones.append((o,i,j,i+dx,j+dy,lo,hi))

    # Opposing ledges retain moisture. Sample opposite sides of a
    # pocket in several directions, never wrapping at an export edge.
    high = np.clip(support-soil,0,.115)
    pad = np.pad(high,6,mode='edge')
    shelter = np.zeros_like(d)
    def offset(dx,dy):
        return pad[6+dx:7+w+dx,6+dy:7+h+dy]
    for dx,dy in [(6,0),(0,6),(4,4),(4,-4),(3,0),(0,3)]:
        shelter = np.maximum(shelter,np.minimum(offset(dx,dy),offset(-dx,-dy)))
    shelter *= smooth(0,14,d) * (1-smooth(33,50,d))

    # Span the entire shore, varying depth and width at several scales.
    # A stone interrupts the growth field, leaving small sheltered lobes.
    rng = np.random.default_rng(411)
    drift = variations(d.shape,78,50,rng)
    pads = variations(d.shape,28,21,rng)
    clumps = variations(d.shape,9,7,rng)
    sprigs = variations(d.shape,3,3,rng)
    near = proximity(rock)
    width = 22+4*np.cos((x[:,None]-60)*2*np.pi/1350)
    field = (-.2 + .76*near - ((d-8-6*drift)/width)**2 +
             .35*pads + .33*clumps + .19*sprigs + .09*rng.standard_normal(d.shape))
    # Short, disconnected growth follows a few outlying stones back
    # into the sand, especially along the outer reaches of the curve.
    field = np.maximum(field, 1.01*near-1.04 + .34*clumps + .26*sprigs + .16*pads
                       - .43*smooth(8,29,d) - .41*(1-smooth(-59,-14,d)))
    field = np.maximum(field, .23+4.5*shelter+.37*clumps+.2*pads+.14*sprigs
                       - ((d-22+5*drift)/19)**2)
    green = smooth(-.12,.47,field) * smooth(-72,-48,d) * (1-smooth(38,53,d))
    green *= smooth(1050,1064,y)[None,:] * (1-smooth(1280,1293,y))[None,:]
    top = grow_patches(x0,y0,soil,green,shelter*.49,layers,layout)
    free = (green>.14)&~rock
    print('Visible green in 12 equal spans, cm2', [int(a.sum()) for a in np.array_split(free[24:-25],12)])

    # Return the grains formerly sitting on the larger mounds to the soil.
    chips = bpy.data.objects['Shingle | crushed fines'].data
    coords = np.empty((len(chips.vertices),3),dtype=np.float32)
    chips.vertices.foreach_get('co',coords.ravel())
    heights = np.empty(len(coords),dtype=np.float32)
    chips.attributes['Chip relief'].data.foreach_get('value',heights)
    centre = coords.reshape(-1,19,3).mean(axis=1)
    i = np.clip(np.rint(720+100*centre[:,0]).astype(int)-x0,0,w)
    j = np.clip(np.rint(450-100*centre[:,1]).astype(int)-y0,0,h)
    base = np.repeat(soil[i,j],19)
    dry = np.repeat(d[i,j] < 42,19)
    coords[dry,2] = base[dry]+heights[dry]
    chips.vertices.foreach_set('co',coords.ravel())
    chips.update()

    # Blend the old planted shoulders back to sand wherever the new
    # cushions leave an opening between outlying pebbles.
    cover = bed.data.attributes['Gravel cover'].data
    for v, a in zip(bed.data.vertices,cover):
        i = min(w,max(0,round(v.co.x*100+720)-x0))
        j = min(h,max(0,round(450-v.co.y*100)-y0))
        a.value *= float(smooth(2,27,d[i,j]) + (1-smooth(2,27,d[i,j]))*green[i,j])

    for o,i,j,ix,iy,lo,hi in stones:
        if o['course'] in ('moss','margin','sand'):
            z = np.percentile(top[ix,iy]-lo,85) - .13*o.scale.z
            o.location.z = z
            o['bed_offset'] = float(z - top[i,j])
    for _ in range(5):
        surface = top.copy()
        moved = False
        for o,i,j,ix,iy,lo,hi in sorted(stones,key=lambda v:v[0].location.z):
            if d[i,j] < 52:
                support = surface[ix,iy]
                gap = float(np.min(o.location.z + lo - support))
                if gap > -.001:
                    o.location.z -= gap + .0015
                    o['bed_offset'] -= gap + .0015
                    moved = True
            surface[ix,iy] = np.maximum(surface[ix,iy],o.location.z+hi)
        if not moved:
            break
    bpy.context.view_layer.update()
