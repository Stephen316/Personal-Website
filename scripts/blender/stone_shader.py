"""Editable stone and moss shaders for the three scanned garden rocks."""
from array import array
from math import cos, exp, radians, sin
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector


ROOT = Path("build/rock")
BEDS = "Moss beds"
PADS = "Moss cushion"
LIMIT = "Relief limit"
REST_POSITION = "Undisplaced stone"
REST_NORMAL = "Undisplaced normal"
# Midpoint of the measured Rock 050 roughness. The dry finish adds .03.
ROCK_ROUGHNESS = .565

# Broad brush strokes in each stone's local XY bounds, from the top left.
# Each stroke has a centre, two radii, an angle and a weight. Keep the
# painted weights on the mesh so artists can move individual patches.
STROKES = {
    "stone-1": [
        (.65, .25, .12, .29, -26, .92), (.84, .52, .12, .13, -12, .89),
        (.24, .12, .15, .09, -20, .79), (.28, .54, .23, .10, -38, .80),
        (.07, .71, .10, .09, -16, .69), (.56, .63, .12, .08, -22, .61),
    ],
    "stone-2": [
        (.46, .52, .12, .28, 22, .70), (.26, .70, .19, .08, -27, .61),
        (.73, .71, .14, .09, -16, .73),
    ],
    "pebble": [(.32, .56, .21, .22, -21, .71), (.45, .29, .16, .12, -30, .58)],
}


def join_scan(obj):
    """Reconnect coincident geometry while keeping the scan's per-corner UVs."""
    data = obj.data
    if data.has_custom_normals:
        data.attributes.remove(data.attributes['custom_normal'])
    bm = bmesh.new()
    bm.from_mesh(data)
    # glTF splits vertices at UV islands. Displacing these as independent
    # patches opens hard seams even when every face is shaded smooth.
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=0.)
    # Three slivers in the large scan overlap a complete surface. Keep
    # the open cut at the base, where the rock disappears into the sand.
    slivers = [f for f in bm.faces if len(f.edges) == 3
               and sorted(len(e.link_faces) for e in f.edges) == [1, 1, 3]]
    if slivers:
        bmesh.ops.delete(bm, geom=slivers, context='FACES')
    for face in bm.faces:
        face.smooth = True
    bm.to_mesh(data)
    bm.free()
    data.update()


def paint_beds(obj):
    """Bias growth into folds and under ledges without changing geometry."""
    data = obj.data
    beds = obj.vertex_groups.get(BEDS) or obj.vertex_groups.new(name=BEDS)
    hollow = [0.] * len(data.vertices)
    count = [0] * len(data.vertices)
    for edge in data.edges:
        i, j = edge.vertices
        a, b = data.vertices[i], data.vertices[j]
        along = (b.co - a.co).normalized()
        hollow[i] += along.dot(a.normal)
        hollow[j] -= along.dot(b.normal)
        count[i] += 1
        count[j] += 1
    width, height, _ = obj.dimensions
    for v in data.vertices:
        u, t = .5 + v.co.x / width, .5 - v.co.y / height
        cover = 0.
        for x, y, rx, ry, angle, peak in STROKES[obj.name]:
            c, s = cos(radians(angle)), sin(radians(angle))
            a = ((u-x)*c + (t-y)*s) / rx
            b = ((t-y)*c - (u-x)*s) / ry
            cover = max(cover, peak * exp(-.83 * (a*a + b*b)))
        fold = hollow[v.index] / max(1, count[v.index])
        # Limit how much a single crease can depress the moss.
        weight = .10 + cover + max(-.149, min(.207, 1.32 * fold)) + .075 * v.normal.z
        beds.add([v.index], min(1., max(0., weight)), 'REPLACE')


def subdivide(obj):
    """Round the scan facets and anchor the displacement at the base."""
    data = obj.data
    pinned = set()
    uses = [0] * len(data.edges)
    for face in data.polygons:
        if face.normal.z < .32:
            pinned.update(face.vertices)
        for loop in face.loop_indices:
            uses[data.loops[loop].edge_index] += 1
    for edge, count in zip(data.edges, uses):
        if count != 2:
            pinned.update(edge.vertices)
    limit = obj.vertex_groups.get(LIMIT) or obj.vertex_groups.new(name=LIMIT)
    # Anchor mineral detail to the scan even when a moss bed is raised.
    values = array('f', [0.]) * (3 * len(data.vertices))
    for key, channel in ((REST_POSITION, 'co'), (REST_NORMAL, 'normal')):
        data.vertices.foreach_get(channel, values)
        attr = data.attributes.new(key, 'FLOAT_VECTOR', 'POINT')
        attr.data.foreach_set('vector', values)
    for vertex in data.vertices:
        # Fade out where the quartz rises to meet the scan and on nearly
        # vertical faces, which otherwise expand into the raked sand.
        weight = 0. if vertex.index in pinned else min(1., max(0., vertex.co.z / .05))
        slope = min(1., max(0., (vertex.normal.z - .1) / .52))
        limit.add([vertex.index], weight * slope * slope * (3 - 2*slope), 'REPLACE')
    mod = obj.modifiers.new("Relief | continuous stone surface", 'SUBSURF')
    mod.subdivision_type = 'CATMULL_CLARK'
    mod.quality = 5
    mod.uv_smooth = 'PRESERVE_BOUNDARIES'
    mod.levels = 2
    mod.render_levels = 4 if obj.name == 'stone-1' else 3


def node(tree, kind, title, x, y, width=170):
    n = tree.nodes.new(kind if kind.startswith("Node") else "ShaderNode" + kind)
    n.name = n.label = title
    n.location = x, y
    n.width = width
    n.select = False
    return n


def connect(tree, n, *values):
    """Wire sockets or assign literal values in input order."""
    for socket, value in zip(n.inputs, values):
        if isinstance(value, bpy.types.NodeSocket):
            tree.links.new(value, socket)
        elif value is not None:
            socket.default_value = value
    return n.outputs[0]


def group(tree, title, x, y, colour, inputs, outputs):
    sub = bpy.data.node_groups.new(title, 'ShaderNodeTree')
    for key, kind, *settings in inputs:
        socket = sub.interface.new_socket(name=key, in_out='INPUT', socket_type='NodeSocket'+kind)
        if settings:
            socket.default_value = settings[0]
            if len(settings) == 3:
                socket.min_value, socket.max_value = settings[1:]
        if kind == 'Vector':
            socket.hide_value = True
    for key, kind in outputs:
        sub.interface.new_socket(name=key, in_out='OUTPUT', socket_type='NodeSocket'+kind)
    instance = node(tree, 'Group', title, x, y, 246)
    instance.node_tree = sub
    instance.use_custom_color = True
    instance.color = colour
    return instance


def image(tree, filename, title, x, y, vector=None, colour=False):
    n = node(tree, 'TexImage', title, x, y, 240)
    path = ROOT / filename
    im = bpy.data.images.get(path.name) or bpy.data.images.load(str(path.resolve()))
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    n.image = im
    if vector is not None:
        tree.links.new(vector, n.inputs['Vector'])
    return n.outputs['Color']


def math(tree, op, label, x, y, *values):
    n = node(tree, 'Math', label, x, y)
    n.operation = op
    return connect(tree, n, *values)


def ramp(tree, title, x, y, value, colours):
    n = node(tree, 'ValToRGB', title, x, y, 245)
    stops = n.color_ramp.elements
    stops.remove(stops[1])
    for i, (position, colour) in enumerate(colours):
        stop = stops.new(position) if i else stops[0]
        stop.position = position
        stop.color = (*colour, 1)
    return connect(tree, n, value)


def shader(tree, title, x, y, **inputs):
    n = node(tree, 'BsdfPrincipled', title, x, y, 215)
    for key, value in inputs.items():
        socket = n.inputs[key.replace('_', ' ')]
        if isinstance(value, bpy.types.NodeSocket):
            tree.links.new(value, socket)
        else:
            socket.default_value = value
    return n.outputs[0]


def controls(tree, x, y, *keys):
    n = node(tree, 'NodeGroupInput', 'Controls', x, y, 190)
    for socket in n.outputs:
        socket.hide = socket.name not in keys
    return n.outputs


def vector(tree, op, label, x, y, a, b=None):
    n = node(tree, 'VectorMath', label, x, y, 165)
    n.operation = op
    connect(tree, n, a, b)
    return n.outputs['Value' if op == 'DOT_PRODUCT' else 'Vector']


def xyz(tree, label, x, y, *values):
    return connect(tree, node(tree, 'CombineXYZ', label, x, y, 144), *values)


def components(tree, label, x, y, value):
    n = node(tree, 'SeparateXYZ', label, x, y, 144)
    tree.links.new(value, n.inputs[0])
    return n.outputs


def scan_plane(tree, asset, cavities):
    """Reuse the same registered channels on each of the three projections."""
    layer = group(tree, asset + ' | PBR maps', 0, 0, (.24, .26, .32),
                  [('Plane UV', 'Vector'), ('Weight', 'Float')],
                  [('Channels', 'Vector'), ('Slope', 'Vector'), ('Pigment', 'Vector')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'One projection', 1040, 180)
    uv = controls(t, -1110, 160, 'Plane UV')['Plane UV']
    prefix = asset.replace(' ', '') + '_1K-'
    tone = image(t, prefix+'JPG_Color.jpg', asset+'  /  Colour', -810, 790, uv, True)
    gloss = image(t, prefix+'PNG_Roughness.png', asset+'  /  Roughness', -810, 340, uv)
    height = image(t, prefix+'PNG_Displacement.png', asset+'  /  16-bit height', -810, -110, uv)
    nor = image(t, prefix+'JPG_NormalGL.jpg', asset+'  /  Normal GL', -810, -560, uv)
    depth = image(t, cavities, asset+'  /  Cavities', -810, 1240, uv) if cavities else 0.
    data = xyz(t, 'Rough / Z / pits', -440, 310, gloss, height, depth)
    # Convert the tangent normal into two signed slopes. Clamp Z to
    # keep grazing samples from producing spikes at a change of axis.
    unit = vector(t, 'SUBTRACT', 'Centred normal', -435, -500, nor, (.5, .5, .5))
    axes = components(t, 'Tangent basis', -210, -575, unit)
    denom = math(t, 'MAXIMUM', 'Grazing limit', -10, -580, axes['Z'], .215)
    slope = vector(t, 'DIVIDE', 'Surface slopes', 208, -330, unit, denom)
    weights = controls(t, 230, 40, 'Weight')['Weight']
    planes = [('Channels', data, 340), ('Slope', slope, -150), ('Pigment', tone, 690)]
    for name, value, y in planes:
        weighted = vector(t, 'MULTIPLY', name + ' weight', 640, y, value, weights)
        t.links.new(weighted, out.inputs[name])
    return layer


def triplanar(tree, asset, x, y, frequency, rotation=None, cavities=None, *, on_cushion=False):
    """Rotate the normal from each projection into a common object space."""
    outputs = [('Colour', 'Color'), ('Roughness', 'Float'), ('Height', 'Float'), ('Slope', 'Vector')]
    if rotation:
        outputs.append(('Coordinates', 'Vector'))
    if cavities:
        outputs.append(('Cavities', 'Float'))
    layer = group(tree, asset + ' | triplanar', x, y, (.22, .29, .33),
                  [('Scale', 'Float', frequency, .1, 4.)], outputs)
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', asset, 1750, 215)

    def rotate(value, label, x, y, inverse=False):
        if not rotation:
            return value
        axis = node(t, 'VectorRotate', label, x, y, 185)
        axis.rotation_type, axis.invert = 'EULER_XYZ', inverse
        axis.inputs['Rotation'].default_value = rotation
        return connect(t, axis, value)

    # Keep the mineral grain registered to the original scan. Project the
    # moss onto the sculpted surface so steep cushions retain leaf detail.
    if on_cushion:
        local = node(t, 'TexCoord', 'Moss surface', -2120, 750).outputs['Object']
        face = node(t, 'NewGeometry', 'Cushion normals', -2424, -170).outputs['Normal']
        normal = node(t, 'VectorTransform', 'Local surface', -2120, -315)
        normal.vector_type = 'NORMAL'
        normal.convert_from, normal.convert_to = 'WORLD', 'OBJECT'
        basis = connect(t, normal, face)
    else:
        tex = node(t, 'Attribute', 'Local metres', -2120, 750)
        tex.attribute_name = REST_POSITION
        rest = node(t, 'Attribute', 'Unraised surface', -2120, -275)
        rest.attribute_name = REST_NORMAL
        local, basis = tex.outputs['Vector'], rest.outputs['Vector']
    offset = node(t, 'ObjectInfo', 'Per stone', -2120, 25).outputs['Random']
    point = vector(t, 'ADD', 'Offset', -1870, 750, local, offset)
    scale = controls(t, -1870, 480, 'Scale')['Scale']
    p = vector(t, 'MULTIPLY', 'Grain scale', -1600, 750, point, scale)
    p = rotate(p, 'Patch orientation', -1320, 750)
    if rotation:
        t.links.new(p, out.inputs['Coordinates'])
    pos = components(t, 'Local position', -1030, 750, p)
    # Blend by n^4 / sum(n^4). At the rim each side of the boulder
    # receives the same texel density as the crown.
    n = rotate(basis, 'Rotate weights', -1790, 65)
    n2 = vector(t, 'MULTIPLY', 'Squared normal', -1520, -60, n, n)
    n4 = vector(t, 'MULTIPLY', 'Axis emphasis', -1300, -60, n2, n2)
    total = vector(t, 'DOT_PRODUCT', 'Sum of weights', -1060, -365, n4, (1., 1., 1.))
    weights = vector(t, 'DIVIDE', 'Normalised weights', -795, -70, n4, total)
    blend = components(t, 'Blend per axis', -570, -70, weights)
    source = scan_plane(t, asset, cavities)
    channels, slopes, colours = [], [], []
    for axis, (u, v) in enumerate(((1, 2), (0, 2), (0, 1))):
        y = 665 - 510*axis
        label = 'XYZ'[u] + 'XYZ'[v]
        uv = xyz(t, label + ' plane', -360, y, pos[u], pos[v], 0.)
        sample = source if axis == 0 else node(t, 'Group', label, -90, y, 220)
        sample.node_tree = source.node_tree
        sample.label = asset + '  /  ' + label
        sample.location = -90, y
        channels.append(connect(t, sample, uv, blend[axis]))
        colours.append(sample.outputs['Pigment'])
        tangent = components(t, label + ' slopes', 240, y-85, sample.outputs['Slope'])
        swizzle = [0., 0., 0.]
        swizzle[u], swizzle[v] = tangent[0], tangent[1]
        slopes.append(xyz(t, label + ' to XYZ', 450, y-85, *swizzle))
    def combine(name, values, y):
        pair = vector(t, 'ADD', name + ' / sides', 695, y, values[0], values[1])
        return vector(t, 'ADD', name + ' / top', 930, y, pair, values[2])
    data = components(t, 'Scan channels', 1200, 470, combine('Maps', channels, 500))
    t.links.new(combine('Pigment', colours, 835), out.inputs['Colour'])
    t.links.new(data['X'], out.inputs['Roughness'])
    t.links.new(data['Y'], out.inputs['Height'])
    if cavities:
        t.links.new(data['Z'], out.inputs['Cavities'])
    gradient = rotate(combine('Slopes', slopes, -285), 'Return to object', 1180, -245, True)
    world = node(t, 'VectorTransform', 'World slopes', 1450, -245, 180)
    world.vector_type, world.convert_from, world.convert_to = 'VECTOR', 'OBJECT', 'WORLD'
    t.links.new(connect(t, world, gradient), out.inputs['Slope'])
    return layer


def stone_foot(parent, colour):
    """Darken low, sheltered facets and catch a little quartz in their pits."""
    layer = group(parent, 'Sand contact', 630, 545, (.35, .29, .20), [
        ('Rock', 'Color'), ('Dust', 'Float', .56, 0., 1.)], [('Colour', 'Color')])
    layer.width = 205
    t = layer.node_tree
    pos = node(t, 'NewGeometry', 'World metres', -1200, 360).outputs['Position']
    z = components(t, 'Elevation', -938, 690, pos)[2]
    drift = node(t, 'TexNoise', 'Uneven line', -944, 454)
    drift.inputs['Scale'].default_value = 12.
    drift.inputs['Detail'].default_value = 2.
    top = math(t, 'MULTIPLY_ADD', 'Reach of sand', -690, 445, connect(t, drift, pos), .105, .042)
    fade = node(t, 'MapRange', 'Fade up the face', -395, 555)
    fade.interpolation_type = 'SMOOTHSTEP'
    foot = connect(t, fade, z, .016, top, 1., 0.)
    fine = node(t, 'TexNoise', 'Quartz grains', -941, -30)
    fine.inputs['Scale'].default_value = 83.
    fine.inputs['Detail'].default_value = 1.8
    dust = connect(t, node(t, 'MapRange', 'Sparse flecks', -679, -28),
                   connect(t, fine, pos), .61, .75, 0., 1.)
    caught = math(t, 'MULTIPLY', 'Grains at the foot', -132, 8, dust, foot)
    inputs = node(t, 'NodeGroupInput', 'Controls', 121, 310).outputs
    amount = math(t, 'MULTIPLY', 'Quartz dust', 378, 15, caught, inputs['Dust'])
    damp = node(t, 'MixRGB', 'Sheltered stone', 363, 547)
    damp.blend_type = 'MULTIPLY'
    base = connect(t, damp, foot, inputs['Rock'], (.55, .55, .54, 1.))
    result = connect(t, node(t, 'MixRGB', 'Lodged sand', 672, 375),
                     amount, base, (.54, .46, .34, 1.))
    out = node(t, 'NodeGroupOutput', 'Surface', 948, 375)
    t.links.new(result, out.inputs['Colour'])
    return connect(parent, layer, colour)


def inclusions(parent):
    """Keep weathering, small crystal faces and recesses on the same scan."""
    layer = group(parent, 'Mineral structure', 765, 597, (.32, .25, .17), [
        ('Base', 'Color'), ('Pigment', 'Color'), ('Cavities', 'Float'),
        ('Roughness', 'Float'), ('Level', 'Float'), ('Minerals', 'Float'),
        ('Fissures', 'Float')], [
        ('Colour', 'Color'), ('Roughness', 'Float'), ('Level', 'Float'), ('Grain', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Exposed rock', 1720, 330)
    sample = controls(t, -1550, 730, 'Pigment')['Pigment']
    # Relative chroma separates small ochre deposits from the blue-grey rock,
    # including in dark patches where a raw RGB difference would disappear.
    warmth = vector(t, 'DOT_PRODUCT', 'Red minus blue', -1290, 810, sample, (1., 0., -1.))
    value = math(t, 'MAXIMUM', 'Local value', -1290, 562, sample, .045)
    iron = math(t, 'DIVIDE', 'Oxide traces', -1020, 810, warmth, value)
    hue = ramp(t, 'Slate to iron oxide', -735, 835, iron, [
        (0., (.91, .96, 1.03)), (.066, (1.05, 1.01, .96)),
        (.17, (1.36, 1.075, .78)), (.43, (1.84, 1.17, .65)),
        (.84, (2.12, 1.3, .71))])
    start = controls(t, -397, 1010, 'Base', 'Minerals')
    tint = node(t, 'MixRGB', 'Mineral colour', -126, 951)
    tint.blend_type = 'MULTIPLY'
    colour = connect(t, tint, start['Minerals'], start['Base'], hue)
    pick = node(t, 'MapRange', 'Pale grains', -734, 348)
    pick.interpolation_type = 'SMOOTHSTEP'
    pale = connect(t, pick, value, .145, .30, 0., 1.)
    sparkle = math(t, 'MULTIPLY', 'Exposed quartz', -145, 355, pale, start['Minerals'])
    flecks = node(t, 'MixRGB', 'Quartz flecks', 214, 940)
    flecks.blend_type = 'MULTIPLY'
    colour = connect(t, flecks, sparkle, colour, (1.69, 1.55, 1.44, 1.))

    # Use the occluded tail of the measured map as a crevice mask. It is
    # deliberately independent of the direction of either moving light.
    detail = controls(t, -1300, -138, 'Cavities', 'Fissures')
    scale = node(t, 'MapRange', 'Sheltered pits', -1000, -135)
    mask = connect(t, scale, detail['Cavities'], 0., .094, 0., 1.)
    recess = math(t, 'MULTIPLY', 'Weathered fissures', -672, -148, mask, detail['Fissures'])
    shade = node(t, 'MixRGB', 'Deep mineral seams', 1130, 865)
    shade.blend_type = 'MULTIPLY'
    colour = connect(t, shade, recess, colour, (.34, .29, .26, 1.))
    t.links.new(colour, out.inputs['Colour'])
    prop = controls(t, 265, -92, 'Roughness', 'Level')
    rough = math(t, 'MULTIPLY_ADD', 'Rough recesses', 597, 348, recess, .155, prop['Roughness'])
    dry = math(t, 'MULTIPLY_ADD', 'Worn high spots', 959, 335, sparkle, -.028, rough)
    t.links.new(dry, out.inputs['Roughness'])
    cut = math(t, 'MULTIPLY', 'Etched stone', 334, -376, recess, -.21)
    relief = math(t, 'MULTIPLY_ADD', 'Proud inclusions', 650, -344, sparkle, .064, cut)
    offset = math(t, 'ADD', 'Rock and mineral relief', 1109, -134, prop['Level'], relief)
    t.links.new(offset, out.inputs['Level'])
    t.links.new(relief, out.inputs['Grain'])
    return layer


def mineral(parent):
    layer = group(parent, 'Weathered stone', -345, 210, (.18, .28, .40), [
        ('Scan normal', 'Vector'),
        ('Stone tint', 'Color', (.88, .97, 1., 1.)),
        ('Roughness', 'Float', ROCK_ROUGHNESS + .03, .2, .8),
        ('Grain scale', 'Float', .92, .1, 4.),
        ('Grain normal', 'Float', .58, 0., 1.5),
        ('Relief (m)', 'Float', .046, 0., .12),
        ('Minerals', 'Float', .79, 0., 1.),
        ('Fissures', 'Float', .58, 0., 1.),
    ], [('Stone', 'Shader'), ('Lichen', 'Float'), ('Normal', 'Vector'), ('Height', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Surface', 2310, 545, 185)
    albedo = image(t, 'Schist.jpg', 'Rock Moss Set 01  /  Colour', -1160, 1050, colour=True)
    grain = triplanar(t, 'Rock 050', -1160, 180, .92, cavities='Rock050-cavities.png')
    t.links.new(controls(t, -1450, 180, 'Grain scale')['Grain scale'], grain.inputs['Scale'])
    tone, rough, height, slope, pits = grain.outputs

    old = math(t, 'MULTIPLY', 'Broad colour', -755, 605, albedo, .145)
    light = math(t, 'MULTIPLY_ADD', 'Mineral flecks', -500, 530, tone, .71, old)
    quartz = ramp(t, 'Charcoal to quartz', -230, 530, light, [
        (.012, (.008, .010, .012)), (.063, (.021, .027, .031)),
        (.145, (.064, .074, .081)), (.32, (.168, .181, .196))])
    tint = node(t, 'MixRGB', 'Mineral cast', 390, 525)
    tint.blend_type = 'MULTIPLY'
    colour = connect(t, tint, 1., quartz, controls(t, 45, 196, 'Stone tint')['Stone tint'])
    wear = math(t, 'SUBTRACT', 'Roughness datum', -500, 110, rough, ROCK_ROUGHNESS)
    gloss = math(t, 'ADD', 'Roughness variation', 395, 100, wear,
                 controls(t, 45, -54, 'Roughness')['Roughness'])

    # Remove the component perpendicular to the scan before perturbing
    # its 8K UV tangent normal. Scale the surface detail independently of Z.
    normal = node(t, 'NewGeometry', 'Surface normal', -1120, -440).outputs['Normal']
    project = vector(t, 'PROJECT', 'Perpendicular', -750, -460, slope, normal)
    detail = vector(t, 'SUBTRACT', 'In the tangent plane', -505, -280, slope, project)
    relief = controls(t, -495, -600, 'Scan normal', 'Grain normal')
    fine = vector(t, 'MULTIPLY', 'Grain strength', -240, -265, detail, relief['Grain normal'])
    merged = vector(t, 'ADD', 'Both normal maps', 35, -280, fine, relief['Scan normal'])
    face = vector(t, 'NORMALIZE', 'Shading normal', 395, -280, merged)
    mid = math(t, 'SUBTRACT', 'Height datum', -763, 330, height, .558)
    geology = inclusions(t)
    knobs = controls(t, 454, 749, 'Minerals', 'Fissures')
    surface = connect(t, geology, colour, tone, pits, gloss, mid, knobs['Minerals'], knobs['Fissures'])
    # Keep the long, irregular bands in each stone's UV scan underneath the
    # repeating fine grain. This also distinguishes the two smaller stones.
    strata = ramp(t, 'Natural bedding', 593, 1430, albedo, [
        (.01, (.42, .44, .47)), (.042, (.69, .75, .81)), (.080, (1., 1., 1.)),
        (.14, (1.48, 1.44, 1.39)), (.215, (1.88, 1.82, 1.76)), (.58, (2.50, 2.4, 2.26))])
    variation = node(t, 'MixRGB', 'Individual stone markings', 1103, 1040)
    variation.blend_type = 'MULTIPLY'
    surface = connect(t, variation, .83, surface, strata)
    surface = stone_foot(t, surface)
    surface.node.location = 1484, 656
    # Keep the sub-pixel mineral normals off the moss shader. The broader
    # height field below it still displaces the continuous rock surface.
    bump = node(t, 'Bump', 'Mineral edges', 1160, 153)
    bump.inputs['Distance'].default_value = .009
    bump.inputs['Strength'].default_value = .48
    t.links.new(geology.outputs['Grain'], bump.inputs['Height'])
    t.links.new(face, bump.inputs['Normal'])
    stone = shader(t, 'Weathered basalt', 1900, 506, Base_Color=surface,
                   Roughness=geology.outputs['Roughness'], IOR=1.5,
                   Specular_IOR_Level=.38, Normal=bump.outputs['Normal'])
    t.links.new(stone, out.inputs['Stone'])
    t.links.new(face, out.inputs['Normal'])

    # Original lichen locates the modelled tufts. The new scan places
    # smaller patches in lower, more sheltered areas.
    split = node(t, 'SeparateColor', 'Original lichen', -760, 1110)
    t.links.new(albedo, split.inputs[0])
    green = math(t, 'SUBTRACT', 'Green excess', -520, 1110, split.outputs[1], split.outputs[2])
    seed = connect(t, node(t, 'MapRange', 'Live patches', -285, 1110), green, .002, .075, 0., .30)
    growth = math(t, 'MULTIPLY_ADD', 'Sheltered pockets', 1432, 1390, mid, -.33, seed)
    lift = math(t, 'MULTIPLY', 'Rock relief', 1470, -357, geology.outputs['Level'],
                controls(t, 1020, -452, 'Relief (m)')['Relief (m)'])
    t.links.new(growth, out.inputs['Lichen'])
    t.links.new(lift, out.inputs['Height'])
    return layer


def moss_colour(parent, fronds, uv, pigment, variation):
    """Keep the scan's colour differences within larger damp and dry patches."""
    layer = group(parent, 'Moss colour', 390, 140, (.26, .32, .13), [
        ('Leaves', 'Color'), ('Coordinates', 'Vector'), ('Pigment', 'Vector'),
        ('Variation', 'Float', 1., 0., 1.)], [('Colour', 'Color')])
    t = layer.node_tree
    inputs = controls(t, -1000, 340, 'Coordinates', 'Pigment')
    moisture = node(t, 'TexNoise', 'Moisture pockets', -740, 460)
    moisture.inputs['Scale'].default_value = 1.65
    moisture.inputs['Detail'].default_value = 3.4
    moisture.inputs['Roughness'].default_value = .61
    patches = connect(t, moisture, inputs['Coordinates'])
    # The upper faces dry out first. Keep the colours fixed to the
    # undisturbed stone as lighting and displacement change.
    rest = node(t, 'Attribute', 'Undisplaced slope', -1000, -250)
    rest.attribute_name = REST_NORMAL
    sun = vector(t, 'DOT_PRODUCT', 'Daylight exposure', -740, -245,
                 rest.outputs['Vector'], (-.288, .526, .8))
    shade = math(t, 'MULTIPLY_ADD', 'Sheltered faces', -470, -255, sun, -.145, .085)
    damp = math(t, 'ADD', 'Moisture and shelter', -175, 430, patches, shade)
    green = vector(t, 'DOT_PRODUCT', 'Green minus red', -467, 35,
                   inputs['Pigment'], (-1., 1., 0.))
    life = math(t, 'MULTIPLY_ADD', 'Scanned leaf colour', 65, 430, green, .66, damp)
    palette = ramp(t, 'Dry tips to deep shade', 315, 430, life, [
        (.235, (1.22, .45, .45)), (.36, (1.34, .74, .66)),
        (.46, (1.06, 1.02, .94)), (.545, (.70, .96, 1.38)),
        (.64, (.44, .78, 1.82)), (.77, (.29, .51, 1.46))])
    tint = node(t, 'MixRGB', 'Colour variation', 690, 325)
    tint.blend_type = 'MULTIPLY'
    base = controls(t, 318, 12, 'Leaves', 'Variation')
    colour = connect(t, tint, base['Variation'], base['Leaves'], palette)
    out = node(t, 'NodeGroupOutput', 'Living colour', 936, 325)
    t.links.new(colour, out.inputs['Colour'])
    return connect(parent, layer, fronds, uv, pigment, variation)


def moss_pad(parent):
    """Use the sculpt for volume. Keep the high frequencies in the bump."""
    layer = group(parent, 'Moss cushions', 32, 1130, (.24, .33, .12), [
        ('Coordinates', 'Vector'), ('Leaf height', 'Float'),
    ], [('Profile', 'Float'), ('Crown', 'Float'), ('Tips', 'Float'), ('Loft', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Living relief', 1150, 248)
    data = controls(t, -1350, 180, 'Coordinates', 'Leaf height')
    attribute = node(t, 'Attribute', 'Sculpted cushions', -1129, 657)
    attribute.attribute_name = PADS
    crown = attribute.outputs['Factor']
    t.links.new(crown, out.inputs['Crown'])
    shape = node(t, 'MapRange', 'Moss on raised beds', -520, 670)
    shape.interpolation_type = 'SMOOTHSTEP'
    loft = connect(t, shape, crown, .055, .301, 0., 1.)
    t.links.new(loft, out.inputs['Loft'])
    n = node(t, 'TexNoise', 'Tufts', -862, 297)
    n.inputs['Scale'].default_value = 15.34
    n.inputs['Detail'].default_value = 1.4
    n.inputs['Roughness'].default_value = .59
    tuft = connect(t, n, data['Coordinates'])
    grouping = node(t, 'MapRange', 'Soft tufts', -509, 295)
    grouping.interpolation_type = 'SMOOTHSTEP'
    rosettes = connect(t, grouping, tuft, .26, .71, .05, 1.)
    relief = math(t, 'MULTIPLY', 'Measured leaf height', -536, -24, data['Leaf height'], .225)
    clusters = math(t, 'MULTIPLY_ADD', 'Rising tufts', -104, 264, rosettes, .775, relief)
    profile = math(t, 'MULTIPLY', 'Bodies of the shoots', 315, 483, loft, clusters)
    t.links.new(profile, out.inputs['Profile'])
    fine = node(t, 'TexNoise', 'Fine shoots', -788, -237)
    fine.inputs['Scale'].default_value = 109.
    fine.inputs['Detail'].default_value = 2.
    fine.inputs['Roughness'].default_value = .608
    shoots = connect(t, fine, data['Coordinates'])
    heads = math(t, 'MULTIPLY_ADD', 'Tips above the leaves', 163, -196, shoots, .684, data['Leaf height'])
    t.links.new(heads, out.inputs['Tips'])
    return layer


def moss_normals(parent):
    """Lay the measured GL slopes along the raised bed, then bump the tips."""
    layer = group(parent, 'Moss normals and bump', 398, -489, (.19, .29, .41), [
        ('Stone', 'Vector'), ('Fronds', 'Vector'), ('Tips', 'Float'),
        ('Moss normal', 'Float'), ('Moss bump', 'Float')], [('Normal', 'Vector')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Leaf surface', 1286, 250)
    base = node(t, 'NewGeometry', 'Raised surface', -1240, 467).outputs['Normal']
    data = controls(t, -1225, -63, 'Stone', 'Fronds', 'Moss normal')
    rock = vector(t, 'SUBTRACT', 'Rock detail', -925, 596, data['Stone'], base)
    softened = vector(t, 'MULTIPLY', 'Buried grain', -651, 598, rock, (.127,)*3)
    bed = vector(t, 'ADD', 'Under the tips', -367, 595, base, softened)
    perp = vector(t, 'PROJECT', 'Perpendicular', -945, 198, data['Fronds'], base)
    leaf = vector(t, 'SUBTRACT', 'Tangential slope', -684, 138, data['Fronds'], perp)
    fine = vector(t, 'MULTIPLY', 'Frond strength', -403, 121, leaf, data['Moss normal'])
    both = vector(t, 'ADD', 'Cushion and leaves', -126, 337, bed, fine)
    normal = vector(t, 'NORMALIZE', 'Frond normal', 157, 326, both)
    knobs = controls(t, 192, -157, 'Tips', 'Moss bump')
    bump = node(t, 'Bump', 'Tips and leaf edges', 753, 268, 205)
    bump.inputs['Distance'].default_value = .0072
    t.links.new(knobs['Moss bump'], bump.inputs['Strength'])
    t.links.new(knobs['Tips'], bump.inputs['Height'])
    t.links.new(normal, bump.inputs['Normal'])
    t.links.new(bump.outputs['Normal'], out.inputs['Normal'])
    return layer


def bryophytes(parent):
    layer = group(parent, 'Moss on ledges', -65, 92, (.20, .33, .13), [
        ('Lichen', 'Float'), ('Normal', 'Vector'),
        ('Spread', 'Float', .288, 0., 1.),
        ('Moss height (m)', 'Float', .009, 0., .03),
        ('Moss normal', 'Float', .62, 0., 1.5),
        ('Moss bump', 'Float', .435, 0., 1.),
        ('Frond scale', 'Float', 2.21, .1, 4.),
        ('Tip tint', 'Color', (.704, .786, .925, 1.)),
        ('Colour variation', 'Float', .95, 0., 1.),
    ], [('Coverage', 'Float'), ('Moss', 'Shader'), ('Height', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Living surface', 1970, 413)
    beds = node(t, 'Attribute', 'Painted pockets', -1320, 720, 205)
    beds.attribute_name = BEDS
    roots = controls(t, -1320, 440, 'Lichen', 'Spread')
    seat = math(t, 'ADD', 'Growth sites', -1030, 650, beds.outputs['Factor'], roots['Lichen'])
    amount = math(t, 'ADD', 'Spread', -800, 645, seat, roots['Spread'])
    scan = triplanar(t, 'Moss 001', -1450, 110, 2.21, (.14, -.19, .44), on_cushion=True)
    t.links.new(controls(t, -1720, 20, 'Frond scale')['Frond scale'], scan.inputs['Scale'])
    colour, rough, height, slope, uv = scan.outputs
    weather = node(t, 'TexNoise', 'Broken margins', -1030, 408, 185)
    weather.inputs['Scale'].default_value = 3.8
    weather.inputs['Detail'].default_value = 4.
    weather.inputs['Roughness'].default_value = .64
    patches = connect(t, weather, uv)
    clusters = math(t, 'MULTIPLY_ADD', 'Clusters', -545, 645, patches, 1.88, amount)
    field = math(t, 'MULTIPLY_ADD', 'Fine outline', -305, 650, height, .52, clusters)
    soften = node(t, 'MapRange', 'Tuft margins', -60, 670)
    soften.interpolation_type = 'SMOOTHSTEP'
    cover = connect(t, soften, field, 2.18, 2.41, 0., 1.)
    pad = moss_pad(t)
    profile = connect(t, pad, uv, height)
    total = math(t, 'MAXIMUM', 'Cover the cushions', 381, 760, cover, pad.outputs['Loft'])
    t.links.new(total, out.inputs['Coverage'])

    fronds = ramp(t, 'Roots to new growth', -660, -115, colour, [
        (.035, (.013, .023, .0045)), (.175, (.039, .069, .013)),
        (.355, (.134, .185, .029)), (.68, (.51, .48, .12))])
    tint = node(t, 'MixRGB', 'Leaf tips', -252, -100)
    tint.blend_type = 'MULTIPLY'
    tone = connect(t, tint, 1., fronds, controls(t, -620, -418, 'Tip tint')['Tip tint'])
    amount = controls(t, 40, -110, 'Colour variation')['Colour variation']
    tone = moss_colour(t, tone, uv, colour, amount)
    gloss = math(t, 'MULTIPLY_ADD', 'Soft leaf highlights', 715, -152, rough, .62, .51)

    rise = math(t, 'MULTIPLY', 'Moss displacement', 1215, 849, profile,
                controls(t, 767, 730, 'Moss height (m)')['Moss height (m)'])
    t.links.new(rise, out.inputs['Height'])

    roots = ramp(t, 'Shaded roots to sunlit tips', 592, 498, pad.outputs['Crown'], [
        (.03, (.60, .75, .60)), (.296, (.79, .89, .74)), (.772, (1.32, 1.321, 1.235)),
        (1., (1.461, 1.414, 1.381))])
    shade = node(t, 'MixRGB', 'Colour up the cushion', 972, 339)
    shade.blend_type = 'MULTIPLY'
    toned = connect(t, shade, .89, tone, roots)
    knobs = controls(t, -89, -712, 'Normal', 'Moss normal', 'Moss bump')
    normal = connect(t, moss_normals(t), knobs['Normal'], slope, pad.outputs['Tips'],
                     knobs['Moss normal'], knobs['Moss bump'])
    moss = shader(t, 'Velvet moss', 1482, 281, Base_Color=toned, Roughness=gloss, IOR=1.38,
                  Sheen_Weight=.23, Sheen_Tint=(.465, .485, .12, 1), Sheen_Roughness=.56, Normal=normal)
    t.links.new(moss, out.inputs['Moss'])
    return layer


def stone_displacement(t, stone, moss):
    """Stand the relief upright so a lifted ledge never widens the rock."""
    layer = group(t, 'Moss + stone  /  m', 214, -62, (.27, .23, .15), [
        ('Shoots', 'Float'), ('Rock', 'Float')], [('Height', 'Float'), ('Direction', 'Vector')])
    layer.width = 193
    tree = layer.node_tree
    out = node(tree, 'NodeGroupOutput', 'Living relief', 935, 210)
    cushion = node(tree, 'Attribute', 'Bed depth', -942, -230)
    cushion.attribute_name = PADS
    rim = node(tree, 'Attribute', 'Protect silhouette', -624, 124)
    rim.attribute_name = LIMIT
    weight = node(tree, 'MapRange', 'Buried mineral relief', -628, -230)
    weight.interpolation_type = 'SMOOTHSTEP'
    scale = connect(tree, weight, cushion.outputs['Factor'], 0., .231, .91, .088)
    influence = math(tree, 'MULTIPLY', 'Exposed rock', -326, 38, scale, rim.outputs['Factor'])
    height = controls(tree, -320, 420, 'Shoots', 'Rock')
    total = math(tree, 'MULTIPLY_ADD', 'Rock and shoots', 130, 304, height['Rock'], influence, height['Shoots'])
    upright = xyz(tree, 'Towards the sky', 338, -72, 0., 0., 1.)
    tree.links.new(total, out.inputs['Height'])
    tree.links.new(upright, out.inputs['Direction'])

    under = node(t, 'NodeReroute', 'Stone height', -95, -267)
    t.links.new(stone.outputs['Height'], under.inputs[0])
    turn = node(t, 'NodeReroute', 'To displacement', 180, -267)
    turn.label = ''
    t.links.new(under.outputs[0], turn.inputs[0])
    height = connect(t, layer, moss.outputs['Height'], turn.outputs[0])
    disp = node(t, 'Displacement', 'Physical displacement', 461, -40, 173)
    disp.space = 'WORLD'
    return connect(t, disp, height, 0., 1., layer.outputs['Direction'])


def stone_light(name, colour, angle, direction, energy):
    """Keep the sky fixed on the three stones as the paper lantern swings."""
    data = bpy.data.lights.new(name, 'SUN')
    data.color = colour
    data.angle = radians(angle)
    data.cycles.max_bounces = 0
    key = bpy.data.objects.new(data.name, data)
    bpy.data.collections['00 | Orthographic rig'].objects.link(key)
    key.light_linking.receiver_collection = bpy.data.collections['01 | Three stones']
    key.location = (-3., 3., 5.)
    key.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    for frame, power in ((1, 0.), (2, energy)):
        data.energy = power
        data.keyframe_insert(data_path='energy', frame=frame)
    bpy.context.scene.frame_set(1)


def blue_hour():
    stone_light('Blue hour | stone glints', (.69, .84, 1.), 18, (.5, .4, -.79), .8)
    stone_light('Blue hour | soft skylight', (.60, .79, 1.), 34, (.79, -.385, -.485), 1.05)


def install():
    stones = [bpy.data.objects[key] for key in STROKES]
    bpy.context.view_layer.update()
    for obj in stones:
        join_scan(obj)
        paint_beds(obj)
        subdivide(obj)
    shade(stones)
    blue_hour()


def shade(stones):
    """Build the shared material without modifying the scan meshes."""
    mat = stones[0].active_material
    assert all(o.active_material == mat for o in stones) and mat.users == 3
    mat.name = "Tide | weathered stone and living moss"
    mat.diffuse_color = (.067, .082, .092, 1.)
    # Cycles' automatic bump would differentiate the entire displacement
    # a second time. Apply the mineral and moss bump separately.
    mat.displacement_method = 'DISPLACEMENT'
    mat.max_vertex_displacement = .12
    t = mat.node_tree
    t.nodes.clear()
    normal = image(t, 'textures/rock_moss_set_01_nor_gl_8k.jpg', 'Rock Moss Set 01  /  Normal GL', -835, 210)
    normal.node.width = 205
    tangent = node(t, 'NormalMap', 'Tangent normal  /  8K', -581, 210, 180)
    tangent.space = 'TANGENT'
    tangent.uv_map = stones[0].data.uv_layers.active.name
    assert all(o.data.uv_layers.active.name == tangent.uv_map for o in stones)
    stone = mineral(t)
    moss = bryophytes(t)
    stone.width, moss.width = 215, 228
    t.links.new(connect(t, tangent, .81, normal), stone.inputs['Scan normal'])
    for name in ('Normal', 'Lichen'):
        t.links.new(stone.outputs[name], moss.inputs[name])
    mix = node(t, 'MixShader', 'Moss coverage', 461, 210, 173)
    surface = connect(t, mix, moss.outputs['Coverage'], stone.outputs['Stone'], moss.outputs['Moss'])
    lift = stone_displacement(t, stone, moss)
    output = node(t, 'OutputMaterial', 'Garden stones', 686, 135, 162)
    t.links.new(surface, output.inputs['Surface'])
    t.links.new(lift, output.inputs['Displacement'])
    t.nodes.active = moss


def prepare_editor():
    """Keep the locked camera in Layout and frame the material in Shading."""
    rock = bpy.data.objects['stone-1']
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rock
    rock.select_set(True)
    rock.vertex_groups.active_index = rock.vertex_groups[BEDS].index
    for area in bpy.data.screens['Shading'].areas:
        space = area.spaces.active
        if area.type == 'VIEW_3D':
            region = space.region_3d
            region.view_perspective = 'ORTHO'
            region.view_rotation = (1, 0, 0, 0)
            region.view_location = (2.65, -.48, .6)
            region.view_distance = 6.7
            space.overlay.show_overlays = False
            space.shading.type = 'RENDERED'
            space.shading.use_scene_lights_render = True
            space.shading.use_scene_world_render = True
        elif area.type == 'NODE_EDITOR':
            space.tree_type = 'ShaderNodeTree'
            space.shader_type = 'OBJECT'
            space.pin = False
            space.show_region_ui = False
        elif area.type == 'IMAGE_EDITOR':
            space.image = bpy.data.images['Moss001_1K-JPG_NormalGL.jpg']
    notes = bpy.data.texts['READ ME • lighting and credits']
    notes.from_string(notes.as_string() + """
GARDEN STONES  /  Cycles
Open Shading with stone-1 selected. Home frames the shader nodes.
The three stones share Tide. Frame 1 is day, frame 2 is dusk.
Weathered stone controls the mineral tint, grain, roughness and relief.
Minerals brings out ochre traces and pale inclusions. Fissures links
the shaded recesses to their colour, roughness, normal and depth.
Blue hour | soft skylight lights only the stones at dusk.
The 8K tangent normal follows each scan's UVs. Grain normal controls
Rock 050's second OpenGL normal in three projections.
Weight paint Moss beds on one stone to move the growth. In the modifier
Soft moss | raised beds, Moss depth (m) raises the mat over the rock.
Shoots per m² sets the peak density of the short leafy stems.
Moss on ledges sets the fringe (Spread) and the separate leaf details.
Moss height (m) displaces the tufts with the 16-bit Moss 001 scan.
Moss normal controls the OpenGL map. Moss bump shapes the leaf tips.
Colour variation follows the scanned pigment and sheltered slopes.
Use the separate bump nodes with true displacement on rock and moss.
Sand contact in Weathered stone controls dust on the lowest faces.
Select a Sand rise object to edit Grit and Contact in Settled quartz.
Relief limit protects the sand line. Render with F12 for full detail.

Lennart Demes / ambientCG • Rock 050 and Moss 001 • CC0
https://ambientcg.com/view?id=Rock050
https://ambientcg.com/view?id=Moss001
""")
