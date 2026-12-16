"""The editable Hero cherry bough and its temporary phone extension."""
from math import atan2, cos, pi, radians, sin, tau
from pathlib import Path
from random import Random
from runpy import run_path

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree


# Limb diameter is controlled by its starting radius in centimetres.
# Preserve the original Hero forks and the open space above the paper.
LIMBS = [
    (22, [(1510,-12), (1430,32), (1372,48), (1325,80), (1256,91), (1208,123), (1145,133), (1080,180), (1013,201)]),
    (10, [(1372,48), (1312,28), (1259,35), (1191,9), (1110,24), (1060,13), (982,42), (910,35)]),
    (6, [(1208,123), (1164,98), (1102,100), (1055,71), (994,78), (952,54)]),
    (7, [(1256,91), (1225,49), (1166,25), (1123,-24)]),
    (10, [(1430,32), (1405,112), (1426,154), (1422,216), (1455,292), (1430,344)]),
    (6, [(1372,48), (1369,98), (1332,137), (1262,164), (1223,205), (1186,215)]),
    (4, [(1422,216), (1388,198), (1365,166), (1340,157)]),
    (3, [(1102,100), (1075,115), (1032,121), (985,163)]),
    (3, [(1325,80), (1290,115), (1239,122)]),
    (3, [(1426,154), (1452,130), (1479,82)]),
    (3, [(1145,133), (1146,175), (1120,194)]),
    (4, [(1405,112), (1391,147), (1401,173)]),
]

# The former seed scattered multiple flowers on top of one another.
# Keep the original sprays, opening up the spaces between their centres.
# Tip coordinates, radius, optional tilt and bearing in degrees.
SPRAYS = [
    ((1430,32), [(1432,-4,17,31), (1421,66,6)]),
    ((1372,48), [(1385,44,17,27), (1362,30,21,18)]),
    ((1325,80), [(1294,61,23,23), (1320,44,14,43)]),
    ((1256,91), [(1232,86,6), (1257,112,5)]),
    ((1208,123), [(1237,119,6), (1180,106,22,25)]),
    ((1145,133), [(1140,158,21,31), (1126,144,13,57), (1140,96,21,21), (1164,138,20,36)]),
    ((1080,180), [(1101,165,21,24,-47)]),
    ((1120,194), [(1123,174,13,59,12)]),
    ((1013,201), [(979,191,12,65), (1031,209,11,42)]),
    ((1312,28), [(1330,7,6), (1310,21,6), (1279,32,18,37), (1316,68,11,44)]),
    ((1259,35), [(1266,20,7), (1271,12,19,30), (1253,45,13,27)]),
    ((1191,9), [(1189,-6,16,57), (1206,0,6), (1201,25,15,12)]),
    ((1110,24), [(1141,10,6), (1093,53,15,36), (1118,38,22,17)]),
    ((1060,13), [(1041,2,20,27), (1036,28,5), (1057,38,6)]),
    ((982,42), [(962,58,14,54), (997,15,6), (994,56,16,19), (980,55,12,57)]),
    ((910,35), [(941,43,17,66), (907,68,12,61), (926,23,22,12), (921,64,5)]),
    ((1164,98), [(1116,87,14,35), (1141,71,20,28), (1155,124,12,56)]),
    ((1102,100), [(1066,107,6), (1086,68,14,45), (1065,93,5)]),
    ((1055,71), [(1042,31,5), (1076,85,16,53), (1033,83,13,63), (1048,85,17,56)]),
    ((994,78), [(975,90,5), (960,72,18,19)]),
    ((952,54), [(938,77,18,40), (988,83,13,35)]),
    ((1225,49), [(1239,43,6)]),
    ((1166,25), [(1156,41,12,41), (1143,37,8)]),
    ((1405,112), [(1420,139,6), (1384,129,19,17), (1438,109,17,14), (1381,86,17,48)]),
    ((1426,154), [(1434,124,5), (1451,147,19,25)]),
    ((1422,216), [(1383,202,18,23), (1424,172,6)]),
    ((1455,292), [(1440,292,6), (1442,273,6), (1452,315,22,43), (1460,250,5)]),
    ((1430,344), [(1413,353,5), (1433,306,17,50), (1390,332,17,68)]),
    ((1369,98), [(1392,113,5), (1351,108,7)]),
    ((1332,137), [(1356,122,15,59), (1330,123,5), (1291,139,5), (1335,166,19,58)]),
    ((1262,164), [(1294,148,15,34), (1278,172,13,38)]),
    ((1223,205), [(1248,199,17,51), (1233,216,20,36), (1197,179,19,61,142)]),
    ((1186,215), [(1200,234,5), (1172,234,6)]),
    ((1388,198), [(1405,183,12,48), (1384,172,16,35), (1360,188,16,48)]),
    ((1365,166), [(1375,151,18,26), (1358,144,6)]),
    ((1340,157), [(1316,164,14,56), (1315,137,17,17), (1340,142,7)]),
    ((1075,115), [(1083,92,18,34), (1049,132,18,20)]),
    ((1032,121), [(1006,107,6), (1047,119,11,52), (1054,110,5), (1043,149,6)]),
    ((985,163), [(972,167,6), (1006,139,7), (970,152,17,17,193)]),
    ((1290,115), [(1272,91,13,59), (1314,108,17,38)]),
    ((1239,122), [(1220,112,18,16), (1240,87,18,60), (1213,135,6), (1198,125,16,51)]),
    ((1146,175), [(1160,182,17,59), (1171,157,7), (1136,205,18,52)]),
    ((1120,194), [(1109,203,10,62), (1120,211,5)]),
    ((1391,147), [(1361,134,5), (1416,169,21,34), (1392,131,5), (1406,150,15,24)]),
    ((1401,173), [(1359,166,17,51), (1439,157,5)]),
]


def point(x, y, z=260):
    """The camera looks down -Z. Author branches in Hero centimetres."""
    return Vector(((x-720)/100, (450-y)/100, z/100))


def grain(path, radii, sides, phase):
    """Unwrap by distance along the wood. Put the seam underneath."""
    vertices, faces, weights, coords = [], [], [], []
    length = 0.
    for i, p in enumerate(path):
        tangent = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
        axis = tangent.cross(Vector((0, 0, 1))).normalized()
        other = tangent.cross(axis)
        if i:
            length += (p-path[i-1]).length
        radius = radii[i]
        # Follow the circumference as the wood tapers, keeping a narrow
        # strip of the scan for fine ridges on flowering spurs.
        span = .052 + .31*(radius/.23)**.69
        for j in range(sides):
            angle = pi/2 + tau*j/sides
            scale = 1 + .044*sin(3*angle + .85*length) + .027*cos(5*angle + 2*length + phase)
            vertices.append(p + (axis*cos(angle)+other*sin(angle))*(radius*scale))
            fade = min(1., j*.55, (sides-j)*.55, i, len(path)-1-i)
            weights.append(min(1., radius/.113) * fade)
            if i:
                a = i*sides+j
                b = i*sides+(j+1)%sides
                faces.append((a-sides, b-sides, b, a))
                for u, v, w in ((j, last, prev_span), (j+1, last, prev_span),
                                (j+1, length, span), (j, length, span)):
                    coords.append((.375 + .069*sin(phase*tau) + (u/sides-.5)*w, v/3.15 + phase))
        last, prev_span = length, span
    # Cap the rings under the junctions where the wood tapers away.
    for ring in (range(sides-1, -1, -1), range(len(vertices)-sides, len(vertices))):
        faces.append(tuple(ring))
        coords.extend((.5+.018*cos(tau*j/sides), .5+.018*sin(tau*j/sides)) for j in ring)
    return vertices, faces, weights, coords


def tube(branch, name, profile, material, detail):
    vertices, faces, weights, coords = profile
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.materials.append(material)
    mesh.shade_smooth()
    # Subdividing a closed tube would otherwise pull the ends away
    # from the junction, especially on the last pair of fine stems.
    ends = set(mesh.polygons[-1].edge_keys) | set(mesh.polygons[-2].edge_keys)
    crease = mesh.attributes.new('crease_edge', 'FLOAT', 'EDGE')
    for edge in mesh.edges:
        if edge.key in ends:
            crease.data[edge.index].value = 1.
    if coords:
        uv = mesh.uv_layers.new(name='Bark')
        for loop, co in zip(uv.data, coords):
            loop.uv = co
    attribute = 'Bark relief' if coords else 'Stem length'
    mesh.attributes.new(attribute, 'FLOAT', 'POINT').data.foreach_set('value', weights)
    mesh.update()
    wood = bpy.data.objects.new(name, mesh)
    branch.objects.link(wood)
    mod = wood.modifiers.new('Round the grain', 'SUBSURF')
    mod.levels = 1
    mod.render_levels = detail
    mod.uv_smooth = 'PRESERVE_BOUNDARIES'
    return wood


def limb(branch, name, thickness, path, bark, rng):
    """Shape the taper between knots, leaving each spur's root fixed."""
    joints = [point(*xy) for xy in path]
    pts, radii = [], []
    for i, (a, b) in enumerate(zip(joints, joints[1:])):
        d = b-a
        across = Vector((-d.y, d.x, 0)).normalized()
        bow, rise = rng.uniform(-.041, .041), rng.uniform(-.023, .033)
        count = max(6, round(d.length/.072))
        for j in range(count):
            t = j/count
            p = a.lerp(b, t)
            if j:
                p += across*(bow*sin(pi*t)+rng.uniform(-.012, .012))
                p.z += rise*sin(pi*t) + rng.uniform(-.008, .008)
            r = thickness*(1-(i+t)/(len(joints)-1))**1.18
            collar = 1 + .088*cos(pi*t)**8
            radii.append((r+.82)*rng.uniform(.934, 1.055)*collar/100)
            pts.append(p)
    wide = thickness >= 9
    profile = grain(pts+[joints[-1]], radii+[.006], 16 if wide else 10, rng.random())
    return tube(branch, name, profile, bark, 4 if thickness >= 18 else 3 if wide else 2)


def surface(objects):
    """Build a collision mesh in world coordinates, including instanced flowers."""
    positions, faces = [], []
    for obj in objects:
        first = len(positions)
        positions.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(first+i for i in p.vertices) for p in obj.data.polygons)
    return BVHTree.FromPolygons(positions, faces, epsilon=.0015)


def pedicel(base, heel, axis, size, bud, bend, phase):
    """Arch smoothly away from the spur and flare into the calyx."""
    run = heel - base
    distance = run.length
    first = base + run*.30 + bend*min(1.58, 5.3*distance)
    last = heel - axis*min(distance*.30, size*.68)
    path, radii, steps = [], [], (0., .095, .218, .35, .502, .646, .782, .88, .947, 1.)
    thin = .0067 + .00159*phase
    cup = size*(.22 if bud else .116) + .0021
    for t in steps:
        u = 1-t
        path.append(base*u**3 + first*(3*t*u*u) + last*(3*t*t*u) + heel*t**3)
        radii.append(thin*(1 + .96*u**10 + .12*sin(phase*tau + 2.7*pi*t)) + (cup-thin)*t**8)
    # Move the bloom slightly higher before allowing a hairpin turn,
    # including a turn that would only show up in the top-down camera.
    steps_3d = [b-a for a, b in zip(path, path[1:])]
    if (sum(d.length for d in steps_3d) > 1.35*distance or
            sum(d.xy.length for d in steps_3d) > 1.38*run.xy.length + .024):
        return None
    # The small swollen base seats the stem in the spur. Round the
    # underside of the junction where a pair fans out from a twig.
    along = (path[1]-base).normalized()
    path[:1] = [base - along*.013, base - along*.007, base, base.lerp(path[1], .37)]
    radii[:1] = [.003, .013, .0185, .0155]
    steps = (0., .008, .025, .049) + steps[1:]
    # Parallel transport keeps a vertical or back-turned stalk from
    # twisting as it approaches a tilted flower.
    positions, faces, lengths = [], [], []
    across = Vector((0, 0, 1))
    sides = 6
    for i, p in enumerate(path):
        direction = (path[min(i+1, len(path)-1)] - path[max(i-1, 0)]).normalized()
        if abs(direction.dot(across)) > .97:
            across = Vector((1, 0, 0)) if abs(direction.x)<.8 else Vector((0, 1, 0))
        across = (across - direction*across.dot(direction)).normalized()
        normal = direction.cross(across)
        for j in range(sides):
            angle = j*tau/sides
            positions.append(p + (across*cos(angle) + normal*sin(angle))*radii[i])
            lengths.append(steps[i])
            if i:
                a, b = sides*i+j, sides*i+(j+1)%sides
                faces.append((a-sides, b-sides, b, a))
    faces.append(tuple(reversed(range(sides))))
    faces.append(tuple(range(len(positions)-sides, len(positions))))
    return positions, faces, lengths, []


def arches():
    """Try a short stem first, then go around the edge of a nearby petal."""
    yield Vector()
    # Use the space above and below the branch before sending a stem
    # sideways around a petal. A large detour reads as a loop from above.
    for distance in (.048, .092, .143, .208):
        yield Vector((0, 0, distance))
        yield Vector((0, 0, -distance))
        for rise in (.62, -.55):
            for i in range(12):
                angle = tau*i/12
                yield Vector((distance*cos(angle), distance*sin(angle), rise*distance))


def arrange(blades, cup, blush, rng):
    """Individually position and tint five petals around the same flower."""
    vary = rng.uniform
    parts = []
    tints = [-.10, -.05, 0., .05, .10]
    rng.shuffle(tints)
    # Keep a single overlapping whorl. A small roll sets the leading edge
    # of each petal above the trailing edge of the next one.
    for i, mesh in enumerate(rng.sample(blades, 5)):
        angle = i*tau/5 + vary(-.055, .055)
        pitch = cup + vary(-.103, .096)
        roll = vary(-.055, .061)
        scale = Matrix.Diagonal((vary(.929, 1.069), vary(.912, 1.093), vary(.91, 1.09), 1.))
        # Hinge at the rim of the cup. Tilting around the flower axis
        # would lift the inner edge of nearly closed petals off the rim.
        pose = (Matrix.Rotation(angle, 4, 'Z') @ Matrix.Translation((.119, 0, .016))
                @ Matrix.Rotation(-pitch, 4, 'Y') @ Matrix.Rotation(roll, 4, 'X') @ scale)
        tone = .094 + .775*blush + tints[i] + vary(-.018, .018)
        warmth = vary(-.047, .052)
        colour = (vary(.94, 1.), min(1., tone), min(1., .11 + .919*tone + warmth), 1.)
        parts.append((mesh, pose, colour))
    return parts


def whorl(blades, centre, cup, blush, rng):
    """Keep neighbouring blades shingled without either piercing the other."""
    # Keep the stamens clear, allowing the petal bases to seat in the cup.
    stamens = BVHTree.FromPolygons([v.co for v in centre.vertices],
                                  [tuple(p.vertices) for p in centre.polygons
                                   if p.material_index in (2, 3, 5)])
    # Let the tightest blossoms open a little further if their curled
    # tips would meet in the centre.
    for attempt in range(24):
        pitch = max(0., cup - .067*(attempt//6))
        parts = arrange(blades, pitch, blush, rng)
        surfaces = [stamens]
        for mesh, pose, _ in parts:
            blade = BVHTree.FromPolygons([pose @ v.co for v in mesh.vertices],
                                         [tuple(p.vertices) for p in mesh.polygons], epsilon=.003)
            if any(blade.overlap(other) for other in surfaces):
                break
            surfaces.append(blade)
        else:
            return parts
    raise ValueError(f'No clear overlap for opening angle {cup}')


def seat(parts, rotation, size, tip, base, bud, bend, phase, obstacles, petals):
    """Find clearance for the whole flower, including each posed petal."""
    points, faces = [], []
    for data, pose, _ in parts:
        first = len(points)
        transform = rotation.to_4x4() @ pose
        points.extend((transform @ v.co)*size for v in data.vertices)
        faces.extend(tuple(first+i for i in p.vertices) for p in data.polygons)
    axis = rotation @ Vector((0, 0, 1))
    offset = axis*((.99 if bud else .224)*size)
    heights = [.02*i for i in range(24)]
    if bud:
        # A bud can also hang below the whorl without moving in the crop.
        heights.extend(-.02*i for i in range(1, 13))
    for height in heights:
        pos = tip + Vector((0, 0, height))
        tree = BVHTree.FromPolygons([pos+p for p in points], faces, epsilon=.002)
        if any(tree.overlap(other) for other in obstacles):
            continue
        heel = pos - offset
        for arc in arches():
            profile = pedicel(base, heel, axis, size, bud, bend + arc, phase)
            if profile is None:
                continue
            stem = BVHTree.FromPolygons(*profile[:2], epsilon=.003)
            if not any(stem.overlap(other) for other in petals):
                return pos, tree, profile, stem
    raise ValueError(f'No clear flower or stem above {tip}')


def tint_part(obj, colour, depth):
    obj.color = colour
    obj['Throat blush'] = min(1., depth)
    obj.id_properties_ui('Throat blush').update(min=0., max=1., default=obj['Throat blush'],
                                               description='Pigment at the base, from pale gold to rose')


def grow(branch, limbs, sprays, library, mobile=False):
    rng = Random(1071 if not mobile else 3278)
    bark = bpy.data.materials['Cherry | striated wood']
    stalk = bpy.data.materials['Cherry | flower stalks']
    prefix = 'Phone' if mobile else 'Cherry'
    for i, (thick, path) in enumerate(limbs):
        limb(branch, f'{prefix} | limb {i:02d}', thick, path, bark, rng)
    blades, hearts, buds, scales = library
    # A cluster shares one short, scaly collar, even where two sprays
    # emerge from the same joint. Add it before fitting neighbouring petals.
    joints = {tuple(o.location) for o in branch.objects if o.data == scales}
    for root, ends in sprays:
        base = point(*root)
        if tuple(base) in joints:
            continue
        joints.add(tuple(base))
        stem = sum((point(x, y, 275)-base for x, y, *_ in ends), Vector())
        collar = bpy.data.objects.new(prefix+' | scales', scales)
        branch.objects.link(collar)
        collar.location = base
        collar.rotation_euler = stem.to_track_quat('Z', 'Y').to_euler()
        radius = .016 + .00167*len(ends)
        collar.scale = (radius*.917, radius, radius*1.217)
    bpy.context.view_layer.update()
    obstacles = [surface(branch.objects)]
    petal_rng = Random(7741 if mobile else 2812)
    colour_rng = Random(3277 if mobile else 743)
    cups = (.011, .064, .119, .181, .308, .414, .593, .761)
    petals = [surface(obj for obj in branch.objects if obj.data.name.startswith('Somei |'))] if mobile else []
    for root, ends in sprays:
        base = point(*root)
        for x, y, size, *angle in ends:
            bud = size < 10
            tilt = radians(angle[0] if angle else rng.uniform(29, 69) if bud else rng.uniform(9, 60))
            bearing = atan2(root[1]-y, x-root[0]) + rng.uniform(-.64, .64)
            if len(angle) == 2:
                bearing = radians(angle[1])
            rotation = (Matrix.Rotation(bearing, 3, 'Z') @ Matrix.Rotation(tilt, 3, 'Y')
                        @ Matrix.Rotation(rng.uniform(0, tau), 3, 'Z'))
            if bud:
                # The tightest and most open buds are less frequent.
                data = buds[rng.randrange(len(buds)-1) + petal_rng.randrange(2)]
                blush = rng.uniform(.285, .616)
                blades_here = []
            else:
                stage = rng.randrange(5) if size > 17 else rng.randrange(2, len(cups))
                data = hearts[stage//2]
                blush = rng.uniform(.68, 1.04) if size > 17 else rng.uniform(.43, .88)
                blades_here = whorl(blades, data, cups[stage], blush, petal_rng)
            r = size/100
            origin = point(x, y, rng.uniform(269, 285))
            colour = (rng.uniform(.84, 1.), blush, .09 + .88*blush, 1.)
            bend = Vector((rng.uniform(-.053, .053), rng.uniform(-.054, .054), -.041))
            parts = [(data, Matrix.Identity(4), colour), *blades_here]
            tip, tree, sprig, stem = seat(parts, rotation, r, origin, base, bud, bend,
                                          rng.random(), obstacles, petals)
            name = 'bud' if bud else 'blossom'
            obj = bpy.data.objects.new(f'{prefix} | {name}', data)
            branch.objects.link(obj)
            obj.location = tip
            obj.rotation_euler = rotation.to_euler()
            obj.scale = (r,)*3
            # A common depth ties the five petals together. Small changes
            # within the whorl keep the dark pigment from forming a ring.
            depth = colour_rng.uniform(.65, 1.) if bud else .985 - .881*colour_rng.random()**1.72
            tint_part(obj, colour, depth)
            if bud:
                obj.modifiers.new('Folded edges', 'SUBSURF').render_levels = 1
            else:
                obj.active_material_index = 1
            for mesh, pose, tint in blades_here:
                petal = bpy.data.objects.new(prefix+' | petal', mesh)
                branch.objects.link(petal)
                petal.parent = obj
                petal.matrix_basis = pose
                tint_part(petal, tint, depth + colour_rng.uniform(-.083, .083))
                petal.modifiers.new('Soft margin', 'SUBSURF').render_levels = 1
            tube(branch, prefix+' | spur', sprig, stalk, 1)
            petals.append(tree)
            obstacles.extend((tree, stem))


def flower_lights(branch):
    """Let light through the lower petals and skim the crown at blue hour."""
    for name, kind, energy, colour, location, direction in [
        ('Night | reflected off quartz', 'AREA', 262., (1., .47, .216), point(1232, 384, 222), (.03, 1., .22)),
        ('Night | reflected on petals', 'AREA', 13., (1., .562, .317), point(1132, 295, 323), (-.21, .94, -.30)),
        ('Blue hour | blossom rim', 'SUN', 1.04, (.72, .81, 1.), (-3., 1., 5.), (.65, -.52, -.54)),
    ]:
        light = bpy.data.lights.new(name, kind)
        if name == 'Night | reflected off quartz':
            # Broad strip along the sand, grazing the underside of the limb.
            light.shape, light.size, light.size_y = 'RECTANGLE', 6.35, .74
        elif kind == 'AREA':
            light.shape, light.size = 'DISK', 1.26
        else:
            light.angle = radians(28)
        light.cycles.max_bounces = 0
        light.color = colour
        ob = bpy.data.objects.new(name, light)
        bpy.data.collections['00 | Orthographic rig'].objects.link(ob)
        ob.location = location
        ob.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
        ob.light_linking.receiver_collection = branch
        for frame, watts in ((1, 0), (2, energy)):
            light.energy = watts
            light.keyframe_insert(data_path='energy', frame=frame)
    bpy.context.scene.frame_set(1)


def install():
    branch = bpy.data.collections['cherry']
    tools = run_path(str(Path(__file__).with_name('cherry_materials.py')))
    tools['bark']()
    tools['stalks']()
    forms = run_path(str(Path(__file__).with_name('blossoms.py')))
    library = forms['library'](tools['blossom_materials'](), tools['scale_material']())
    grow(branch, LIMBS, SPRAYS, library)
    flower_lights(branch)
