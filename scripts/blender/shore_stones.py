"""Lay two courses of river stones on the existing, full-scale Blender bank."""
from math import pi
from random import Random

import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector, noise
from mathutils.bvhtree import BVHTree


def spread_stones(layers, layout):
    """Continue the established courses into the water, moss and raked sand."""
    water = layout['water']
    groups = [bpy.data.collections['shore-pebbles-' + i] for i in 'abcdef']
    for group, (x, y, w, h) in zip(groups, layout['pieces'][4:]):
        layers[group.name].update(center=[x, y], size=[w, h], pixels=w * 3)
    cx, cy, w, h = layout['stoneCrop']
    x0, y0 = round(cx - w / 2), round(cy - h / 2)
    scene = bpy.context.scene
    scene['stone_crop'] = layout['stoneCrop']
    scene['shore_base'] = layout['base']

    def line(x):
        return water[max(0, min(len(water) - 1, round(x) + 120))]

    def drop(distance):
        # A gentle lip gives way to a steeper submerged shelf.
        return .0028 * max(0, distance - 5)

    def floor(distance):
        return .008 - .00115 * distance - drop(distance)

    bed = bpy.data.objects['shoreline | graded surface']
    edge = {}
    for o in bpy.data.collections['shoreline'].objects:
        for vert in o.data.vertices:
            x = round(vert.co.x * 100 + 720)
            y = 450 - vert.co.y * 100
            vert.co.z -= drop(y - line(x))
            if o == bed:
                edge[x] = min(edge.get(x, np.inf), y)
        o.data.update()

    # Continue the quartz receiver under the gravel so every submerged
    # stone has a seat. It stays at Z=0 everywhere on the dry side.
    quartz = bpy.data.objects['Quartz sand • Z = 0']
    for vert in quartz.data.vertices:
        if vert.co.z < -.4:
            x = 720 + vert.co.x * 100
            vert.co.z = floor(450 - vert.co.y * 100 - line(x))
        elif vert.co.z < 0:
            vert.co.z = floor(9) - .009
    quartz.data.update()
    # The inspection camera sees a silt bed through the shallow water.
    # Its material is excluded from all web renders.
    silt = bpy.data.materials['Suhama | fine gravel between stones'].copy()
    silt.name = 'Pond | submerged silt'
    ramp = silt.node_tree.nodes.get('Color Ramp').color_ramp.elements
    ramp[0].color, ramp[1].color = (.008,.013,.012,1), (.05,.082,.062,1)
    quartz.data.materials.append(silt)
    for polygon in quartz.data.polygons:
        if polygon.center.z < -.1:
            polygon.material_index = len(quartz.data.materials) - 1
    pool = bpy.data.objects['Still water | review only']
    values = pool.data.attributes['Attenuation'].data
    for i, v in enumerate(pool.data.vertices):
        d = 450 - 100 * v.co.y - line(720 + 100 * v.co.x)
        values[i].value = float(np.interp(d, [-10, 0, 8, 16, 24, 57, 100], [0, .13, .22, .29, .41, .68, 1]))
    pool.data.update()

    # Sample the real, uneven clipped moss. A buried stone's lower outline
    # is cut out during the camera pass by the same surface.
    moss = np.zeros((w, h))
    for name in ['moss-west', 'moss-east', 'moss-middle']:
        o = bpy.data.objects[name + ' | graded surface']
        verts = [o.matrix_world @ v.co for v in o.data.vertices]
        tree = BVHTree.FromPolygons(verts, [p.vertices[:] for p in o.data.polygons])
        bx, by = layers[name]['center']
        bw, bh = layers[name]['size']
        for x in range(max(x0, int(bx - bw/2)), min(x0 + w, int(bx + bw/2) + 1)):
            for y in range(max(y0, int(by - bh/2)), min(y0 + h, int(by + bh/2) + 1)):
                hit = tree.ray_cast(((x - 720) / 100, (450 - y) / 100, 1), (0, 0, -1))[0]
                if hit:
                    moss[x - x0, y - y0] = max(moss[x - x0, y - y0], hit.z)

    # Follow the old pile exactly along the bend. Lower the bases at the
    # wet edge so stone crowns break through the new water level.
    occupied = []
    for group in groups:
        for o, (x, y, size) in zip(group.objects, layers[group.name]['pebblesXYDiameter']):
            o.location.z -= drop(y - line(x))
            occupied.append((x, y, size))

    rng = Random(649)
    forms = [bpy.data.meshes[f'Beach | worn form {i:02d}'] for i in range(48)]
    minerals = ['Gneiss', 'Dove', 'Basalt', 'Ash', 'Silt', 'Chert', 'Andesite']

    def seat(x, y, size, zone):
        x, y = round(x), round(y)
        if x < -8 or x > 1448 or y <= y0 + 15 or y >= y0 + h - 15:
            return
        depth = y - line(x)
        if zone == 'shallows' and not 14 < depth < 86:
            return
        if zone == 'moss' and moss[x - x0, y - y0] < .035:
            return
        if zone == 'sand' and (y > edge[x] - 4 or moss[x - x0, y - y0] > .01):
            return
        if any((x-a)**2 + (y-b)**2 < (.445*(size+d))**2 for a, b, d in occupied):
            return
        group = groups[max(0, min(5, x // 240))]
        info = layers[group.name]
        xx, yy = info['center']
        sw, sh = info['size']
        if abs(x-xx) + size*.75 >= sw/2 or abs(y-yy) + size*.75 >= sh/2:
            return
        form = rng.choice(forms)
        rotation = Euler((rng.uniform(-.26,.26), rng.uniform(-.27,.27), rng.uniform(-pi,pi)))
        scale = (size / 100, size * rng.uniform(.006,.0093), size * rng.uniform(.0037,.0058))
        dx, dy, lo, hi, _ = stone_surfaces(form, rotation, scale)
        if zone == 'shallows':
            base = np.array([floor(y + b - line(x + a)) for a, b in zip(dx, dy)])
            centre = floor(depth)
        else:
            base = moss[x + dx - x0, y + dy - y0]
            centre = moss[x - x0, y - y0]
            if zone == 'sand' and base.max() > .018:
                return
        # Bury in the local slope. Prefer a wide contact over perching on
        # an isolated blade or the steep side of a hummock.
        z = np.percentile(base - lo, 77 if zone == 'moss' else 92) - .10 * scale[2]
        if (hi + z > base).mean() < .48:
            return
        rows = info['pebblesXYDiameter']
        o = bpy.data.objects.new(f'Suhama | {group.name[-1]} {len(rows):04d} | {zone}', form)
        group.objects.link(o)
        o.location = ((x-720)/100, (450-y)/100, z)
        o.rotation_euler = rotation
        o.scale = scale
        o['bed_offset'] = float(z - centre)
        o['course'] = zone
        finish = 'wet' if zone == 'shallows' else 'honed'
        o.material_slots[0].link = 'OBJECT'
        o.material_slots[0].material = bpy.data.materials[f'Suhama | {rng.choice(minerals)} / {finish}']
        rows.append([x, y, round(size, 2)])
        occupied.append((x, y, size))

    # Uneven toes extend from the pile into the pond. Fewer small stones
    # lie in deep water so the bed dissolves gradually between reflections.
    for x, reach, width in [(12,56,60),(178,79,74),(357,48,57),(541,66,50),(716,43,65),
                            (880,72,92),(1078,51,48),(1247,78,87),(1426,54,62)]:
        for _ in range(round(width*.91)):
            t = rng.random() ** 1.65
            px = x + rng.gauss(0, width * (.88-.46*t)) + t*21
            size = rng.triangular(10,25,18) * (1-.32*t)
            seat(px, line(px) + 18 + t*(reach-18) + rng.uniform(-5,5), size, 'shallows')
    # Small asymmetric groups nest in the groundcover, interrupt the back
    # edge of the gravel and trail off in the first few grooves.
    for x, reach, drift, width, attempts in [(42,35,28,21,24),(154,77,-49,36,51),(301,22,18,24,17),
                                   (406,35,24,22,41),(990,24,-19,25,23),(1132,23,-34,29,26),
                                   (1231,48,56,28,50),(1416,35,-6,32,14)]:
        for _ in range(attempts):
            t = rng.random()**1.84
            px = round(x + drift*t + rng.gauss(0,width*(1-.64*t)))
            if px in edge:
                seat(px, edge[px] - 3 - t*reach, rng.triangular(8,24,17)*(1-.36*t), 'moss')
    # Arcs of bare sand between groups preserve the maintained rake pattern.
    for x, run, drift, width, attempts in [(113,30,-28,13,9),(337,16,24,20,5),
                                     (462,47,65,41,38),(591,24,-46,17,11),
                                     (769,54,-38,30,31),(859,14,24,25,7),
                                     (974,43,59,19,20),(1287,33,42,19,16)]:
        for _ in range(attempts):
            t = rng.random()**2
            px = round(x + drift*t + rng.gauss(0,width*(1-.60*t)))
            if px not in edge:
                continue
            mat = np.flatnonzero(moss[px - x0] > .012)
            bank = min(edge[px], y0 + mat[0]) if len(mat) else edge[px]
            seat(px, bank - 5 - run*t, rng.triangular(6,19,12)*(1-.51*t), 'sand')
    for group in groups:
        print(group.name, {zone: sum(o.get('course') == zone for o in group.objects)
                           for zone in ('lower', 'upper', 'moss', 'sand', 'shallows')})


def blend_bank(layers, layout):
    """Let quartz run between the first stones. Grade the bed and seat them again."""
    water = layout['water']
    gx, gy, gw, gh = layout['pieces'][0]
    layers['shoreline'].update(center=[gx, gy], size=[gw, gh], pixels=gw*2)
    cx, cy, w, h = layout['stoneCrop']
    x0, y0 = round(cx - w / 2), round(cy - h / 2)
    groups = [bpy.data.collections['shore-pebbles-' + i] for i in 'abcdef']
    bed = bpy.data.objects['shoreline | graded surface']
    edge = {}
    for v in bed.data.vertices:
        x, y = round(v.co.x * 100 + 720), 450 - v.co.y * 100
        edge[x] = min(edge.get(x, np.inf), y)

    def smooth(a, b, d):
        t = min(1., max(0., (d - a) / (b - a)))
        return t*t*(3 - 2*t)

    # The former retaining lip is a shallow slope. Between projections
    # of the gravel, tongues of pale sand reach deep into the first course.
    def meander(x, y):
        def field(s):
            return noise.noise_vector((x / s, y / s, 2.71), noise_basis='PERLIN_NEW').x
        return 21*field(41) + 10*field(15) + 4*field(5)

    cover = []
    # Keep loam at the roots of the two planted shoulders. Leave the
    # unplanted inlet open to the quartz.
    roots = {}
    for name in ['moss-west', 'moss-middle', 'moss-east']:
        for v in bpy.data.objects[name + ' | graded surface'].data.vertices:
            x = round(v.co.x * 100 + 720)
            roots[x] = max(v.co.z, roots.get(x, 0))
    noise.seed_set(471)
    for v in bed.data.vertices:
        x, y = round(v.co.x * 100 + 720), 450 - v.co.y * 100
        d = y - edge[x]
        variation = meander(x, y)
        v.co.z *= smooth(0, 37, d + variation * .38)
        plant = smooth(.02, .13, roots.get(x, 0))
        mix = smooth(5-10*plant, 39-26*plant, d + variation*(1-.64*plant))
        mix *= smooth(-37, -8, water[x+120] - y)
        cover.append(mix)
    bed.data.update()
    bed.data.attributes.new('Gravel cover', 'FLOAT', 'POINT').data.foreach_set(
        'value', np.asarray(cover, dtype=np.float32))
    grit = bed.data.materials[0]
    nodes, links = grit.node_tree.nodes, grit.node_tree.links
    attr = nodes.new('ShaderNodeAttribute')
    attr.label = 'Quartz between the stones'
    attr.attribute_name = 'Gravel cover'
    attr.location = (-620, 560)
    links.new(attr.outputs['Fac'], nodes['Principled BSDF'].inputs['Alpha'])

    # Measure the actual gravel, quartz and clipped moss, including the
    # slope inside each stone's footprint. Axis order here is X then Y.
    ground = np.full((w, h), -1.)
    for key in ['shoreline', 'moss-west', 'moss-middle', 'moss-east']:
        o = bpy.data.objects[key + ' | graded surface']
        tree = BVHTree.FromPolygons([o.matrix_world @ v.co for v in o.data.vertices],
                                   [p.vertices[:] for p in o.data.polygons])
        bx, by = layers[key]['center']
        bw, bh = layers[key]['size']
        for x in range(max(x0, int(bx-bw/2)), min(x0+w, int(bx+bw/2)+1)):
            for y in range(max(y0, int(by-bh/2)), min(y0+h, int(by+bh/2)+1)):
                p = tree.ray_cast(((x-720)/100, (450-y)/100, 1), (0,0,-1))[0]
                if p is not None:
                    ground[x-x0,y-y0] = max(p.z, ground[x-x0,y-y0])
        if key == 'shoreline':
            # The receiver dips below the pool, so a fixed Z=0 would
            # leave a thin air gap beneath some submerged stones.
            sand = bpy.data.objects['Quartz sand \u2022 Z = 0']
            quartz = BVHTree.FromPolygons([sand.matrix_world @ v.co for v in sand.data.vertices],
                                          [p.vertices[:] for p in sand.data.polygons])
            for i,j in np.argwhere(ground < 0):
                p = quartz.ray_cast(((x0+i-720)/100, (450-y0-j)/100, 1), (0,0,-1))[0]
                if p is not None:
                    ground[i,j] = max(p.z, ground[i,j])
            gravel = ground.copy()

    # Resettle in height order so a change to the bed propagates up the
    # stack. Preserve the submerged seats and the planted shoulders.
    occupied = np.full((w, h), -1.)
    stones = []
    for group in groups:
        for o, (x, y, _) in zip(group.objects, layers[group.name]['pebblesXYDiameter'], strict=True):
            stones.append((o, x, y))
    samples = []
    for o, x, y in sorted(stones, key=lambda a: a[0].location.z):
        dx, dy, lo, hi, _ = stone_surfaces(o.data, o.rotation_euler, o.scale)
        ix, iy = x+dx-x0, y+dy-y0
        if o['course'] in ('lower', 'upper') and y-edge[x] < 55:
            support = gravel[ix, iy] - lo
            seat = np.percentile(support, 97) - .009
            z = max(seat, np.max(occupied[ix,iy] - lo) - .0015)
            o.location.z = z
            o['bed_offset'] = float(z - gravel[x-x0,y-y0])
        samples.append((o, ix, iy, lo, hi))
        occupied[ix, iy] = np.maximum(occupied[ix, iy], o.location.z + hi)

    # A stone that moved down can now support a different neighbour.
    # Re-sort after settling until all undersides have found a contact.
    for _ in range(5):
        occupied.fill(-1.)
        settled = True
        for o, ix, iy, lo, hi in sorted(samples, key=lambda row: row[0].location.z):
            surface = np.maximum(ground[ix,iy], occupied[ix,iy])
            gap = float(np.min(o.location.z + lo - surface))
            if gap > -.001:
                o.location.z -= gap + .0015
                o['bed_offset'] -= gap + .0015
                settled = False
            occupied[ix, iy] = np.maximum(occupied[ix, iy], o.location.z + hi)
        if settled:
            break
    dress_margin(groups, layers, edge, x0, y0, ground, occupied, gravel)
    quartz_detail()


def quartz_detail():
    """Keep 2–3 mm quartz grains visible when examining the bank close up."""
    m = bpy.data.materials['Pale quartz | shadow receiver']
    nodes, links = m.node_tree.nodes, m.node_tree.links
    bsdf = nodes['Principled BSDF']
    def add(kind, label, x, y):
        n = nodes.new('ShaderNode'+kind)
        n.label, n.location = label, (x, y)
        return n
    coord = add('TexCoord', 'Metric coordinates', -1420, -580)
    grains = add('TexVoronoi', 'Tumbled quartz grains', -1200, -550)
    grains.inputs['Scale'].default_value = 386
    links.new(coord.outputs['Object'], grains.inputs['Vector'])
    luma = add('RGBToBW', 'Crystal variation', -930, -505)
    links.new(grains.outputs['Color'], luma.inputs[0])
    tint = add('MapRange', 'Milk quartz and feldspar', -730, -500)
    tint.inputs['To Min'].default_value = .58
    tint.inputs['To Max'].default_value = 1.42
    links.new(luma.outputs[0], tint.inputs[0])
    albedo = add('MixRGB', 'Grains in the scanned quartz', -230, 490)
    albedo.blend_type = 'MULTIPLY'
    albedo.inputs[0].default_value = .83
    links.new(bsdf.inputs['Base Color'].links[0].from_socket, albedo.inputs[1])
    links.new(tint.outputs[0], albedo.inputs[2])
    links.new(albedo.outputs[0], bsdf.inputs['Base Color'])
    grain = add('Bump', 'Granular relief', -25, -620)
    grain.invert = True
    grain.inputs['Distance'].default_value = .00062
    grain.inputs['Strength'].default_value = .56
    links.new(grains.outputs['Distance'], grain.inputs['Height'])
    links.new(bsdf.inputs['Normal'].links[0].from_socket, grain.inputs['Normal'])
    links.new(grain.outputs[0], bsdf.inputs['Normal'])


def round_chips(chips, islands, margin):
    """Give each chip a buried foot and a weathered bevel, in one editable mesh."""
    rng = np.random.default_rng(591)
    n = len(islands)
    centre = islands[:,:6].mean(axis=1, keepdims=True)
    rim = islands[:,:6] - centre
    radius = np.linalg.norm(rim[:,:,:2], axis=2).mean(axis=1, keepdims=True)
    rise = radius*rng.uniform(.49,.94,(n,1))
    shoulder = rim.copy()
    shoulder[:,:,:2] *= rng.uniform(.53,.87,(n,6,1))
    shoulder[:,:,2] = rise*rng.uniform(.46,.79,(n,6))
    cap = islands[:,6:] - centre
    cap[:,:,2] = rise
    sole = rim.copy()
    sole[:,:,:2] *= .79
    sole[:,:,2] = -radius*.47
    rim[:,:,2] = np.maximum(rim[:,:,2], .06*rise)
    points = centre + np.concatenate((sole, rim, shoulder, cap), axis=1)
    faces = []
    for j in range(6):
        k = (j+1)%6
        faces.extend([(j,k,k+6,j+6), (j+6,k+6,k+12,j+12), (j+12,k+12,18)])
    ids = np.empty(len(chips.polygons), dtype=np.int32)
    chips.polygons.foreach_get('material_index', ids)
    ids = ids[::6].copy()
    for name, colour in [('River chalk', (.41,.37,.31)), ('Blue shale', (.155,.174,.19)),
                         ('Sandstone', (.232,.193,.158))]:
        m = chips.materials[0].copy()
        m.name = 'Gravel | '+name
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*colour,1)
        chips.materials.append(m)
    ids[margin] = rng.choice([0,1,2,3,4,5,6,7], sum(margin), p=[.05,.05,.11,.08,.08,.26,.17,.20])
    chips.clear_geometry()
    chips.from_pydata(points.reshape(-1,3).tolist(), [],
                      [tuple(i*19+j for j in f) for i in range(n) for f in faces])
    chips.polygons.foreach_set('material_index', np.repeat(ids, len(faces)))
    chips.polygons.foreach_set('use_smooth', np.ones(len(chips.polygons), dtype=bool))
    # Keep shadows on each sloping seat as the web renderer flattens
    # the receiver. This is measured in metres above the local surface.
    relief = points[:,:,2] - centre[:,:,2] - .00025
    chips.attributes.new('Chip relief', 'FLOAT', 'POINT').data.foreach_set(
        'value', relief.astype(np.float32).ravel())
    chips.update()


def dress_margin(groups, layers, edge, x0, y0, ground, occupied, gravel):
    """Interlock the cobbles, smaller pebbles and single grains at the dry edge."""
    rng = Random(8127)
    forms = [bpy.data.meshes[f'Beach | worn form {i:02d}'] for i in range(48)]
    minerals = ['Gneiss', 'Dove', 'Basalt', 'Ash', 'Silt', 'Chert', 'Andesite', 'Feldspar']
    patches = []

    def fit(x, y, d):
        x, y = round(x), round(y)
        if x < -8 or x > 1448:
            return
        group = groups[max(0, min(5, x // 240))]
        info = layers[group.name]
        bx, by = info['center']
        bw, bh = info['size']
        if abs(x-bx) + d*.71 > bw/2 - 1 or abs(y-by) + d*.71 > bh/2 - 1:
            return
        if occupied[x-x0, y-y0] > ground[x-x0, y-y0]:
            return
        form = rng.choice(forms)
        rotation = Euler((rng.uniform(-.28,.28), rng.uniform(-.31,.31), rng.uniform(-pi,pi)))
        scale = (d/100, d*rng.uniform(.006,.0095), d*rng.uniform(.0036,.0059))
        dx, dy, lo, hi, _ = stone_surfaces(form, rotation, scale)
        ix, iy = x+dx-x0, y+dy-y0
        base = ground[ix, iy]
        z = np.percentile(base - lo, 84) - scale[2]*.115
        if (hi + z > base).mean() < .56 or (occupied[ix,iy] > z+lo+.001).mean() > .06:
            return
        rows = info['pebblesXYDiameter']
        o = bpy.data.objects.new(f'Suhama | {group.name[-1]} {len(rows):04d} | margin', form)
        group.objects.link(o)
        o.location = ((x-720)/100, (450-y)/100, z)
        o.rotation_euler = rotation
        o.scale = scale
        o['bed_offset'] = float(z - ground[x-x0, y-y0])
        o['course'] = 'margin'
        o.material_slots[0].link = 'OBJECT'
        o.material_slots[0].material = bpy.data.materials[f'Suhama | {rng.choice(minerals)} / honed']
        rows.append([x, y, round(d, 2)])
        occupied[ix, iy] = np.maximum(occupied[ix, iy], z + hi)
        patches.append((x, y, d))

    # Anchor a few substantial tongues and taper their tips. The spaces
    # left between them let the rake run in among the larger stones.
    tongues = [(20, 17, 16, 25), (132, 22, -19, 21), (251, 10, 5, 23),
               (394, 27, 21, 21), (477, 33, 22, 24), (545, 25, -13, 16),
               (622, 13, -9, 13), (702, 22, 15, 25), (769, 36, -22, 22),
               (889, 12, -9, 14), (976, 26, 12, 21), (1085, 13, -23, 24),
               (1244, 38, 21, 20), (1375, 12, 18, 30)]
    for lower, upper, count in [(15, 26, 12), (8, 15, 19), (3.8, 9.5, 32)]:
        for origin, length, drift, width in tongues:
            for _ in range(count):
                t = rng.uniform(-.49, 1)
                x = round(origin + t*drift + rng.gauss(0,width*(1-.46*t)))
                if x in edge:
                    fit(x, edge[x] - t*length + rng.gauss(1,5), rng.uniform(lower,upper))

    # Nest part of each outer cluster into the back of the moss as
    # well, crossing its crest without filling the open green areas.
    for origin, width, drift in [(92,11,26), (365,16,-14), (1284,14,-27)]:
        for i in range(20):
            t = rng.uniform(-.27, 1)
            x = round(origin + t*drift + rng.gauss(0,width))
            root = np.flatnonzero(ground[x-x0] > .02)
            if len(root):
                fit(x, root[0]+y0 + t*25, rng.uniform(10,18) if i<6 else rng.uniform(4,11))

    # Small gravel rests *on* the new slope. Redistribute the old first
    # row among the stones, with decreasing grain size away from cover.
    chips = bpy.data.objects['Shingle | crushed fines'].data
    points = np.empty(len(chips.vertices)*3, dtype=np.float32)
    chips.vertices.foreach_get('co', points)
    islands = points.reshape(-1, 7, 3)
    margin = np.zeros(len(islands), dtype=bool)
    for i, island in enumerate(islands):
        centre = island[:6].mean(axis=0)
        x, y = round(720 + 100*float(centre[0])), round(450 - 100*float(centre[1]))
        d = y - edge[x]
        if d > 53:
            continue
        island -= centre
        margin[i] = d < 24
        if d < rng.uniform(0, 29):
            px, py, size = rng.choice(patches)
            x = max(-17, min(1457, round(rng.gauss(px, size*.64+3))))
            y = round(rng.gauss(py, size*.52+2.6))
            z = ground[x-x0, y-y0]
            island *= rng.uniform(.22, .82)
            margin[i] = True
        else:
            z = gravel[x-x0,y-y0]
        island += ((x-720+rng.uniform(-.45,.45))/100, (450-y+rng.uniform(-.45,.45))/100, z-.00025)
    round_chips(chips, islands, margin)
    print('Margin stones', len(patches))


def map_schist(forms):
    """Keep the original rock grain varied at the larger projected size."""
    # Inscribed squares of the six glTF UV islands, measured from the top
    # left on a 480-unit atlas. Leave padding so filtering avoids the seams.
    patches = [(173, 206, 54), (425, 95, 44), (183, 252, 44), (20, 208, 42),
               (209, 88, 40), (40, 274, 36), (98, 274, 34), (262, 25, 34),
               (269, 108, 34), (411, 258, 32), (342, 21, 30), (191, 28, 28)]
    for i, form in enumerate(forms):
        x, y, side = patches[i % len(patches)]
        angle = (i * 2.4) % (2 * pi)
        rotation = Euler((.18, -.25, angle)).to_matrix()
        coords = np.array([(rotation @ v.co)[:2] for v in form.vertices])
        coords = (coords - coords.min(axis=0)) / np.ptp(coords, axis=0)
        uv = (coords * side + (x, y)) / 480
        uv[:, 1] = 1 - uv[:, 1]
        layer = form.uv_layers.get('Schist') or form.uv_layers.new(name='Schist')
        indices = np.array([loop.vertex_index for loop in form.loops])
        layer.uv.foreach_set('vector', uv[indices].astype(np.float32).ravel())
        form.update()


def stone_surfaces(form, euler, scale):
    """Return both sides of the turned mesh on a grid of 1 cm cells."""
    transform = euler.to_matrix() @ Matrix.Diagonal(Vector(scale))
    vertices = [transform @ v.co for v in form.vertices]
    tree = BVHTree.FromPolygons(vertices, [p.vertices[:] for p in form.polygons], all_triangles=True)
    xy = np.array([(p.x, -p.y) for p in vertices]) * 100
    left, top = np.floor(xy.min(axis=0)).astype(int)
    right, bottom = np.ceil(xy.max(axis=0)).astype(int)
    samples = []
    for dx in range(left, right + 1):
        for dy in range(top, bottom + 1):
            high = tree.ray_cast((dx / 100, -dy / 100, 1), (0, 0, -1))[0]
            if high is None:
                continue
            low = tree.ray_cast((dx / 100, -dy / 100, -1), (0, 0, 1))[0]
            if low is not None:
                samples.append((dx, dy, low.z, high.z))
    dx, dy, low, high = np.array(samples).T
    return dx.astype(int), dy.astype(int), low, high, (left, top, right, bottom)


def lay_stones(layers, water_profile):
    """Repack only the six named pebble collections. All sizes below are cm."""
    rng = Random(1071)
    forms = [bpy.data.meshes[f'Beach | worn form {i:02d}'] for i in range(48)]
    map_schist(forms)
    minerals = ['Silt', 'Gneiss', 'Ash', 'Basalt', 'Dove', 'Feldspar', 'Andesite', 'Chert']
    groups = [bpy.data.collections['shore-pebbles-' + i] for i in 'abcdef']
    for group in groups:
        for old in list(group.objects):
            bpy.data.objects.remove(old, do_unlink=True)
        layers[group.name]['pebblesXYDiameter'] = []

    # Read the dry edge and heights from the actual bank, including any
    # edits to its contour. Preserve the existing moss, gravel and rake.
    bed = bpy.data.objects['shoreline | graded surface']
    vertices = [bed.matrix_world @ v.co for v in bed.data.vertices]
    bed_tree = BVHTree.FromPolygons(vertices, [p.vertices[:] for p in bed.data.polygons])
    edge = {}
    for v in vertices:
        x = round(v.x * 100 + 720)
        edge[x] = min(edge.get(x, np.inf), 450 - v.y * 100)

    def water(x):
        return water_profile[x + 120]

    # Tile the 14.88 m shoreline crop with the same centimetre samples as
    # the stone undersides. The submerged tail continues below sand level.
    strip = layers['shoreline']
    w, h = strip['size']
    x0 = round(strip['center'][0] - w / 2)
    y0 = round(strip['center'][1] - h / 2)
    ground = np.zeros((w, h))
    for xi in range(w):
        x = xi + x0
        for yi in range(h):
            y = yi + y0
            p = bed_tree.ray_cast(((x - 720) / 100, (450 - y) / 100, 1), (0, 0, -1))[0]
            if p is not None:
                ground[xi, yi] = p.z
    height = ground.copy()

    def settle(target_x, target_y, size, upper):
        form = rng.choice(forms)
        euler = Euler((rng.uniform(-.35, .35), rng.uniform(-.34, .34), rng.uniform(-pi, pi)))
        # Water-worn pieces are flatter through the short axis, especially
        # the broad stones that cap the pile.
        scale = (size / 100, size * rng.uniform(.0058, .0093), size * rng.uniform(.0034, .0057))
        dx, dy, low, high, bounds = stone_surfaces(form, euler, scale)
        left, top, right, bottom = bounds
        best = None
        for _ in range(20):
            x = round(target_x + rng.uniform(-14, 14))
            y = round(target_y + rng.uniform(-10, 10))
            if x + left <= x0 or x + right >= x0 + w - 1:
                continue
            if y + top <= y0 or y + bottom >= y0 + h - 1:
                continue
            if y < edge[x] + size * .29 or y > water(x) + (5 if upper else 17):
                continue
            group = groups[max(0, min(5, x // 240))]
            info = layers[group.name]
            cx, cy = info['center']
            sw, sh = info['size']
            if (max(abs(x + left - cx), abs(x + right - cx)) >= sw / 2 - 1 or
                    max(abs(y + top - cy), abs(y + bottom - cy)) >= sh / 2 - 1):
                continue
            ix, iy = x + dx - x0, y + dy - y0
            surface = height[ix, iy]
            support = surface - low
            z = support.max()
            # Prefer a broad seat in a hollow over balancing on a peak.
            score = z + .34 * (z - np.mean(support))
            if best is None or score < best[0]:
                best = score, x, y, z, group
        if best is None:
            return
        _, x, y, z, group = best
        ix, iy = x + dx - x0, y + dy - y0
        local = ground[x - x0, y - y0]
        # Seat the first course in the gravel. Subsequent contacts have
        # a tight tolerance so the rocks stay distinct in the clay pass.
        base_z = (ground[ix, iy] - low).max()
        if z - base_z > (.112 if upper else .039):
            return
        z -= min(.018, scale[2] * .18) if z <= base_z + .001 else .0015
        rows = layers[group.name]['pebblesXYDiameter']
        o = bpy.data.objects.new(f'Suhama | {group.name[-1]} {len(rows):04d}', form)
        group.objects.link(o)
        o.location = ((x - 720) / 100, (450 - y) / 100, z)
        o.rotation_euler = euler
        o.scale = scale
        o['bed_offset'] = float(z - local)
        o['course'] = 'upper' if upper else 'lower'
        wet = y > water(x) - rng.uniform(10, 27) + max(0, z - base_z) * 125
        finish = 'wet' if wet else 'honed'
        o.material_slots[0].link = 'OBJECT'
        o.material_slots[0].material = bpy.data.materials[f'Suhama | {rng.choice(minerals)} / {finish}']
        height[ix, iy] = np.maximum(height[ix, iy], z + high)
        rows.append([x, y, round(size, 2)])

    # One irregular, larger grade across the back and the waterline. Leave
    # the smaller dressed gravel visible in the spaces between the stones.
    for upper, attempts, diameters in [(False, 565, (13, 30, 21)), (True, 285, (15, 34, 24))]:
        for _ in range(attempts):
            x = rng.randint(-13, 1453)
            y = rng.uniform(edge[x] + 4, water(x) + (1 if upper else 16))
            settle(x, y, rng.triangular(*diameters), upper)
    for group in groups:
        print(group.name, len(group.objects))
