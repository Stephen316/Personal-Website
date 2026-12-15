"""Editable stone and moss shaders for the three scanned garden rocks."""
from array import array
from math import cos, exp, radians, sin
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path("build/rock")
BEDS = "Moss beds"
LIMIT = "Relief limit"
REST_POSITION = "Undisplaced stone"
REST_NORMAL = "Undisplaced normal"
# Keep Rock 050's measured roughness map unshifted at the slider default.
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
        weight = .10 + cover + 1.65 * fold + .075 * v.normal.z
        beds.add([v.index], min(1., max(0., weight)), 'REPLACE')


def subdivide(obj):
    """Keep the contact, split UV borders and plan silhouette in place."""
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
    # Keep the projection fixed to the pre-displacement mesh. Otherwise
    # lifting a tuft changes which part of the scan shades its sides.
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
    mod = obj.modifiers.new("Relief | retain scan and UVs", 'SUBSURF')
    mod.subdivision_type = 'SIMPLE'
    mod.uv_smooth = 'NONE'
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


def scan_plane(tree, asset):
    """Reuse the same registered channels on each of the three projections."""
    layer = group(tree, asset + ' | PBR maps', 0, 0, (.24, .26, .32),
                  [('Plane UV', 'Vector'), ('Weight', 'Float')],
                  [('Channels', 'Vector'), ('Slope', 'Vector')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'One projection', 1040, 180)
    uv = controls(t, -1110, 160, 'Plane UV')['Plane UV']
    prefix = asset.replace(' ', '') + '_1K-'
    tone = image(t, prefix+'JPG_Color.jpg', asset+'  /  Colour', -810, 790, uv, True)
    gloss = image(t, prefix+'PNG_Roughness.png', asset+'  /  Roughness', -810, 340, uv)
    height = image(t, prefix+'PNG_Displacement.png', asset+'  /  16-bit height', -810, -110, uv)
    nor = image(t, prefix+'JPG_NormalGL.jpg', asset+'  /  Normal GL', -810, -560, uv)
    data = xyz(t, 'Tone / rough / Z', -440, 310, tone, gloss, height)
    # Convert the tangent normal into two signed slopes. Clamp Z to
    # keep grazing samples from producing spikes at a change of axis.
    unit = vector(t, 'SUBTRACT', 'Centred normal', -435, -500, nor, (.5, .5, .5))
    axes = components(t, 'Tangent basis', -210, -575, unit)
    denom = math(t, 'MAXIMUM', 'Grazing limit', -10, -580, axes['Z'], .215)
    slope = vector(t, 'DIVIDE', 'Surface slopes', 208, -330, unit, denom)
    weights = controls(t, 230, 40, 'Weight')['Weight']
    outputs = [('Channels', data, 340), ('Slope', slope, -150)]
    for name, value, y in outputs:
        weighted = vector(t, 'MULTIPLY', name + ' weight', 640, y, value, weights)
        t.links.new(weighted, out.inputs[name])
    return layer


def triplanar(tree, asset, x, y, frequency, rotation=None):
    """Rotate the normal from each projection into a common object space."""
    outputs = [('Tone', 'Float'), ('Roughness', 'Float'), ('Height', 'Float'), ('Slope', 'Vector')]
    if rotation:
        outputs.append(('Coordinates', 'Vector'))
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

    # One stable offset per stone. Use the same basis for the coordinates
    # and blend weights, then rotate the sampled slopes back into place.
    tex = node(t, 'Attribute', 'Local metres', -2120, 750)
    tex.attribute_name = REST_POSITION
    rest = node(t, 'Attribute', 'Unraised surface', -2120, -275)
    rest.attribute_name = REST_NORMAL
    offset = node(t, 'ObjectInfo', 'Per stone', -2120, 25).outputs['Random']
    point = vector(t, 'ADD', 'Offset', -1870, 750, tex.outputs['Vector'], offset)
    scale = controls(t, -1870, 480, 'Scale')['Scale']
    p = vector(t, 'MULTIPLY', 'Grain scale', -1600, 750, point, scale)
    p = rotate(p, 'Patch orientation', -1320, 750)
    if rotation:
        t.links.new(p, out.inputs['Coordinates'])
    pos = components(t, 'Local position', -1030, 750, p)
    # Blend by n^4 / sum(n^4). At the rim each side of the boulder
    # receives the same texel density as the crown.
    n = rotate(rest.outputs['Vector'], 'Rotate weights', -1790, 65)
    n2 = vector(t, 'MULTIPLY', 'Squared normal', -1520, -60, n, n)
    n4 = vector(t, 'MULTIPLY', 'Axis emphasis', -1300, -60, n2, n2)
    total = vector(t, 'DOT_PRODUCT', 'Sum of weights', -1060, -365, n4, (1., 1., 1.))
    weights = vector(t, 'DIVIDE', 'Normalised weights', -795, -70, n4, total)
    blend = components(t, 'Blend per axis', -570, -70, weights)
    source = scan_plane(t, asset)
    channels, slopes = [], []
    for axis, (u, v) in enumerate(((1, 2), (0, 2), (0, 1))):
        y = 665 - 510*axis
        label = 'XYZ'[u] + 'XYZ'[v]
        uv = xyz(t, label + ' plane', -360, y, pos[u], pos[v], 0.)
        sample = source if axis == 0 else node(t, 'Group', label, -90, y, 220)
        sample.node_tree = source.node_tree
        sample.label = asset + '  /  ' + label
        sample.location = -90, y
        channels.append(connect(t, sample, uv, blend[axis]))
        tangent = components(t, label + ' slopes', 240, y-85, sample.outputs['Slope'])
        swizzle = [0., 0., 0.]
        swizzle[u], swizzle[v] = tangent[0], tangent[1]
        slopes.append(xyz(t, label + ' to XYZ', 450, y-85, *swizzle))
    def combine(name, values, y):
        pair = vector(t, 'ADD', name + ' / sides', 695, y, values[0], values[1])
        return vector(t, 'ADD', name + ' / top', 930, y, pair, values[2])
    data = components(t, 'Scan channels', 1200, 470, combine('Maps', channels, 500))
    for i, key in enumerate(('Tone', 'Roughness', 'Height')):
        t.links.new(data[i], out.inputs[key])
    gradient = rotate(combine('Slopes', slopes, -285), 'Return to object', 1180, -245, True)
    world = node(t, 'VectorTransform', 'World slopes', 1450, -245, 180)
    world.vector_type, world.convert_from, world.convert_to = 'VECTOR', 'OBJECT', 'WORLD'
    t.links.new(connect(t, world, gradient), out.inputs['Slope'])
    return layer


def mineral(parent):
    layer = group(parent, 'Weathered stone', -345, 210, (.18, .28, .40), [
        ('Scan normal', 'Vector'),
        ('Stone tint', 'Color', (.88, .97, 1., 1.)),
        ('Roughness', 'Float', ROCK_ROUGHNESS, .2, .8),
        ('Grain scale', 'Float', .92, .1, 4.),
        ('Grain normal', 'Float', .44, 0., 1.5),
        ('Relief (m)', 'Float', .039, 0., .12),
    ], [('Stone', 'Shader'), ('Lichen', 'Float'), ('Normal', 'Vector'), ('Height', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Surface', 1330, 545, 185)
    albedo = image(t, 'Schist.jpg', 'Rock Moss Set 01  /  Colour', -1160, 1050, colour=True)
    grain = triplanar(t, 'Rock 050', -1160, 180, .92)
    t.links.new(controls(t, -1450, 180, 'Grain scale')['Grain scale'], grain.inputs['Scale'])
    tone, rough, height, slope = grain.outputs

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
    stone = shader(t, 'Weathered basalt', 920, 420, Base_Color=colour, Roughness=gloss,
                   IOR=1.5, Specular_IOR_Level=.38, Normal=face)
    t.links.new(stone, out.inputs['Stone'])
    t.links.new(face, out.inputs['Normal'])

    # Original lichen locates the modelled tufts. The new scan places
    # smaller patches in lower, more sheltered areas.
    split = node(t, 'SeparateColor', 'Original lichen', -760, 1110)
    t.links.new(albedo, split.inputs[0])
    green = math(t, 'SUBTRACT', 'Green excess', -520, 1110, split.outputs[1], split.outputs[2])
    seed = connect(t, node(t, 'MapRange', 'Live patches', -285, 1110), green, .002, .075, 0., .30)
    mid = math(t, 'SUBTRACT', 'Height datum', -763, 330, height, .558)
    growth = math(t, 'MULTIPLY_ADD', 'Sheltered pockets', 600, 945, mid, -.33, seed)
    lift = math(t, 'MULTIPLY', 'Rock relief', 920, -405, mid,
                controls(t, 613, -590, 'Relief (m)')['Relief (m)'])
    t.links.new(growth, out.inputs['Lichen'])
    t.links.new(lift, out.inputs['Height'])
    return layer


def bryophytes(parent):
    layer = group(parent, 'Moss on ledges', -65, 92, (.20, .33, .13), [
        ('Lichen', 'Float'), ('Normal', 'Vector'),
        ('Spread', 'Float', .302, 0., 1.),
        ('Moss height (m)', 'Float', .020, 0., .04),
        ('Moss normal', 'Float', .68, 0., 1.5),
        ('Frond scale', 'Float', 1.61, .1, 4.),
        ('Tip tint', 'Color', (.76, .86, .92, 1.)),
    ], [('Coverage', 'Float'), ('Moss', 'Shader'), ('Height', 'Float')])
    t = layer.node_tree
    out = node(t, 'NodeGroupOutput', 'Living surface', 1510, 360)
    beds = node(t, 'Attribute', 'Painted pockets', -1320, 720, 205)
    beds.attribute_name = BEDS
    roots = controls(t, -1320, 440, 'Lichen', 'Spread')
    seat = math(t, 'ADD', 'Growth sites', -1030, 650, beds.outputs['Factor'], roots['Lichen'])
    amount = math(t, 'ADD', 'Spread', -800, 645, seat, roots['Spread'])
    scan = triplanar(t, 'Moss 001', -1450, 130, 1.61, (.14, -.19, .44))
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
    t.links.new(cover, out.inputs['Coverage'])

    fronds = ramp(t, 'Roots to new growth', -660, -115, colour, [
        (.035, (.004, .012, .003)), (.175, (.031, .057, .010)),
        (.355, (.134, .185, .029)), (.68, (.51, .48, .12))])
    tint = node(t, 'MixRGB', 'Leaf tips', -252, -100)
    tint.blend_type = 'MULTIPLY'
    tone = connect(t, tint, 1., fronds, controls(t, -620, -418, 'Tip tint')['Tip tint'])
    gloss = math(t, 'MULTIPLY_ADD', 'Soft leaf highlights', 390, -155, rough, .62, .51)

    # Keep the stone's broad slopes under the growth. The frond normals
    # come from Moss 001 in exactly the same projection as its height.
    base = node(t, 'NewGeometry', 'Surface normal', -1260, -385).outputs['Normal']
    perpendicular = vector(t, 'PROJECT', 'Perpendicular', -970, -640, slope, base)
    details = vector(t, 'SUBTRACT', 'Leaf slopes', -670, -625, slope, perpendicular)
    knobs = controls(t, -655, -940, 'Normal', 'Moss normal')
    fine = vector(t, 'MULTIPLY', 'Frond strength', -385, -610, details, knobs['Moss normal'])
    both = vector(t, 'ADD', 'Stone and leaves', -90, -590, knobs['Normal'], fine)
    tips = vector(t, 'NORMALIZE', 'Frond normal', 285, -580, both)
    moss = shader(t, 'Velvet moss', 1090, 155, Base_Color=tone, Roughness=gloss, IOR=1.38,
                  Sheen_Weight=.25, Sheen_Tint=(.465, .485, .12, 1), Sheen_Roughness=.56, Normal=tips)
    t.links.new(moss, out.inputs['Moss'])

    # Round off the bed below the finer fronds. Using a sharp leaf mask
    # to move the entire cushion creates tall spikes at isolated stems.
    shoulder = node(t, 'MapRange', 'Rounded margins', -50, 1085)
    shoulder.interpolation_type = 'SMOOTHERSTEP'
    envelope = connect(t, shoulder, clusters, 1.86, 2.38, 0., 1.)
    pad = math(t, 'MULTIPLY_ADD', 'Cushion profile', 175, 342, height, .30, .87)
    cushion = math(t, 'MULTIPLY', 'Rooted tufts', 465, 780, envelope, pad)
    rise = math(t, 'MULTIPLY', 'Moss displacement', 1090, 680, cushion,
                controls(t, 690, 403, 'Moss height (m)')['Moss height (m)'])
    t.links.new(rise, out.inputs['Height'])
    return layer


def blue_hour():
    """Grazing sky light for the three stones, independent of the lantern."""
    data = bpy.data.lights.new('Blue hour | stone glints', 'SUN')
    data.color = (.69, .84, 1.)
    data.angle = radians(18)
    data.cycles.max_bounces = 0
    key = bpy.data.objects.new(data.name, data)
    bpy.data.collections['00 | Orthographic rig'].objects.link(key)
    key.light_linking.receiver_collection = bpy.data.collections['01 | Three stones']
    key.location = (-3., 3., 5.)
    key.rotation_euler = Vector((.5, .4, -.79)).to_track_quat('-Z', 'Y').to_euler()
    for frame, energy in ((1, 0.), (2, .8)):
        data.energy = energy
        data.keyframe_insert(data_path='energy', frame=frame)
    bpy.context.scene.frame_set(1)


def install():
    stones = [bpy.data.objects[key] for key in STROKES]
    mat = stones[0].active_material
    assert all(o.active_material == mat for o in stones) and mat.users == 3
    bpy.context.view_layer.update()
    for obj in stones:
        paint_beds(obj)
        subdivide(obj)
    mat.name = "Tide | weathered stone and living moss"
    mat.diffuse_color = (.067, .082, .092, 1.)
    mat.displacement_method = 'BOTH'
    mat.max_vertex_displacement = .08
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
    stone.width = moss.width = 215
    t.links.new(connect(t, tangent, .74, normal), stone.inputs['Scan normal'])
    for name in ('Normal', 'Lichen'):
        t.links.new(stone.outputs[name], moss.inputs[name])
    mix = node(t, 'MixShader', 'Moss coverage', 417, 210, 175)
    surface = connect(t, mix, moss.outputs['Coverage'], stone.outputs['Stone'], moss.outputs['Moss'])
    under = node(t, 'NodeReroute', 'Stone height', -95, -234)
    t.links.new(stone.outputs['Height'], under.inputs[0])
    turn = node(t, 'NodeReroute', 'To displacement', 148, -234)
    turn.label = ''
    t.links.new(under.outputs[0], turn.inputs[0])
    lift = math(t, 'ADD', 'Moss + stone  /  m', 200, 15, moss.outputs['Height'], turn.outputs[0])
    rim = node(t, 'Attribute', 'Protect silhouette', 200, -165)
    rim.attribute_name = LIMIT
    for socket in rim.outputs:
        socket.hide = socket.name != 'Factor'
    disp = node(t, 'Displacement', 'Physical displacement', 417, -48, 175)
    disp.space = 'WORLD'
    vector = connect(t, disp, lift, 0., rim.outputs['Factor'])
    output = node(t, 'OutputMaterial', 'Garden stones', 645, 135, 175)
    t.links.new(surface, output.inputs['Surface'])
    t.links.new(vector, output.inputs['Displacement'])
    t.nodes.active = stone
    blue_hour()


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
The 8K tangent normal follows each scan's UVs. Grain normal controls
Rock 050's second OpenGL normal in three projections. Its 16-bit height
and the moss cushions drive Material Output > Displacement in metres.
Moss on ledges has separate Moss normal and Moss height (m) controls
for the Moss 001 normal, roughness, colour and 16-bit height maps.
Paint Moss beds on an individual stone to direct growth. Relief limit
pins the quartz contact and split edges. Render with F12 for full detail.

Lennart Demes / ambientCG • Rock 050 and Moss 001 • CC0
https://ambientcg.com/view?id=Rock050
https://ambientcg.com/view?id=Moss001
""")
