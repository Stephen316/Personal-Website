"""Contoured moss beds and instanced shoots for the three hero stones."""
from math import cos, sin, tau
from pathlib import Path
from runpy import run_path

import bpy


tools = run_path(str(Path(__file__).with_name('stone_shader.py')))
node, connect, ramp, shader, math = (tools[k] for k in ('node', 'connect', 'ramp', 'shader', 'math'))
vector, xyz, components = (tools[k] for k in ('vector', 'xyz', 'components'))
BEDS, PADS = tools['BEDS'], tools['PADS']
DEPTH = {'stone-1': .068, 'stone-2': .043, 'pebble': .032}
GROWTH = 'Soft moss | raised beds'


def moss_shoot():
    """One curved, leafy stem. Geometry Nodes instances it across the cushions."""
    material = bpy.data.materials.new('Bryophyte | emerging tips')
    material.diffuse_color = (.142, .225, .044, 1.)
    t = material.node_tree
    t.nodes.clear()
    tips = node(t, 'Attribute', 'Leaf age', -1225, 379)
    tips.attribute_name = 'Towards tip'
    seed = node(t, 'ObjectInfo', 'Per shoot', -1225, 36).outputs['Random']
    position = node(t, 'NewGeometry', 'On the cushion', -1225, -280).outputs['Position']
    patches = node(t, 'TexNoise', 'Colonies', -956, -288)
    patches.inputs['Scale'].default_value = 3.49
    patches.inputs['Detail'].default_value = 2.
    weather = connect(t, patches, position)
    colour = ramp(t, 'Older foliage to new tips', -778, 350, tips.outputs['Factor'], [
        (0., (.025, .049, .007)), (.36, (.068, .101, .025)),
        (.72, (.143, .223, .056)), (1., (.365, .401, .124))])
    shade = math(t, 'MULTIPLY_ADD', 'Tonal variation', -570, 40, seed, .52, .66)
    tint = ramp(t, 'Emerald to ochre', -562, -238, weather, [
        (.26, (.36, .808, 1.14)), (.51, (.801, .93, .758)), (.765, (1.54, 1.086, .79))])
    toned = vector(t, 'MULTIPLY', 'Leaf tint', -236, 214, colour, tint)
    pad = node(t, 'Attribute', 'Bed depth', -786, 764)
    pad.attribute_type = 'INSTANCER'
    pad.attribute_name = PADS
    veil = node(t, 'MapRange', 'Lit cushions', -475, 764)
    veil.interpolation_type = 'SMOOTHSTEP'
    exposure = connect(t, veil, pad.outputs['Factor'], .145, .763, .753, 1.845)
    value = math(t, 'MULTIPLY', 'Per shoot light', -28, 648, exposure, shade)
    base = vector(t, 'MULTIPLY', 'Growing tips', 12, 236, toned, value)
    face = shader(t, 'Soft leaf', 314, 387, Base_Color=base, Roughness=.77, IOR=1.36,
                  Sheen_Weight=.18, Sheen_Tint=(.43, .49, .136, 1.), Sheen_Roughness=.69)
    back = node(t, 'BsdfTranslucent', 'Light through the tips', 344, -168)
    translucent = connect(t, back, base)
    mix = node(t, 'MixShader', 'Leaf tissue', 703, 274)
    leaf = connect(t, mix, .327, face, translucent)
    output = node(t, 'OutputMaterial', 'Moss shoot', 953, 249)
    t.links.new(leaf, output.inputs['Surface'])

    verts, ages, faces = [], [], []

    def add(x, y, z, age):
        # Sculpt in millimetres, then convert to the garden's metres.
        verts.append((.001*x, .001*y, .001*z))
        ages.append(age)

    for z, radius in ((-3., .29), (7.5, .21)):
        for i in range(3):
            add(radius*cos(tau*i/3), radius*sin(tau*i/3), z, .065)
    for i in range(3):
        j = (i+1) % 3
        faces.append((i, j, j+3, i+3))
    # A spiral of cupped leaves, with the youngest folded close to the tip.
    for i in range(9):
        angle = 2.4*i
        c, s = cos(angle), sin(angle)
        depth = i / 8.
        radius = (4.58 - 2.09*depth) * (1. + .115*sin(8.7*i))
        height = 4.29 + 2.04*depth
        root = 1.69 + 5.85*depth
        width = .945 - .331*depth
        bend = sin(4.52*i)*.545
        k = len(verts)
        for u, w, h, age in ((0., 0., 0., .098), (.26, .63, .57, .41),
                              (.735, 1., .902, .689), (.928, .48, .979, .912), (1., 0., 1., 1.)):
            for edge in (-1, 1) if w else (0,):
                x = u*radius
                y = w*edge*width + u*u*bend
                z = root + h*height + .179*w*edge*sin(i)
                add(c*x-s*y, s*x+c*y, z, age*(.79+.21*depth))
        faces.extend([(k, k+1, k+2), (k+1, k+3, k+4, k+2), (k+3, k+5, k+6, k+4), (k+5, k+7, k+6)])
    # Reference the prototype only from Object Info. Linking it into
    # the scene would leave a stray sprout at the origin.
    mesh = bpy.data.meshes.new('Moss | nine leaves')
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set('use_smooth', [True]*len(faces))
    mesh.materials.append(material)
    attr = mesh.attributes.new('Towards tip', 'FLOAT', 'POINT')
    attr.data.foreach_set('value', ages)
    mesh.update()
    return bpy.data.objects.new('Moss | young shoot', mesh)


def install():
    """Raise a continuous, uneven mat over the stone's natural relief."""
    t = bpy.data.node_groups.new(GROWTH, 'GeometryNodeTree')
    t.is_modifier = True
    t.interface.new_socket(name='Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    loft = t.interface.new_socket(name='Moss depth (m)', in_out='INPUT', socket_type='NodeSocketFloat')
    loft.default_value, loft.min_value, loft.max_value = DEPTH['stone-1'], 0., .12
    amount = t.interface.new_socket(name='Shoots per m²', in_out='INPUT', socket_type='NodeSocketFloat')
    amount.default_value, amount.min_value, amount.max_value = 25200., 0., 60000.
    t.interface.new_socket(name='Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')

    def make(kind, label, x, y):
        n = t.nodes.new('GeometryNode'+kind)
        n.name = n.label = label
        n.location = x, y
        n.width = 181
        n.select = False
        return n

    def ease(label, x, y, field, lo, hi, a=0., b=1.):
        n = node(t, 'MapRange', label, x, y)
        n.interpolation_type = 'SMOOTHSTEP'
        return connect(t, n, field, lo, hi, a, b)

    def smooth(label, x, y, value, count):
        n = make('BlurAttribute', label, x, y)
        n.data_type = 'FLOAT_VECTOR' if value.type == 'VECTOR' else 'FLOAT'
        return connect(t, n, value, count, 1.)

    def weight(label, name, x, y):
        n = make('InputNamedAttribute', label, x, y)
        n.data_type = 'FLOAT'
        return connect(t, n, name)

    # Smooth the paint and slope before lifting the beds. The scan's
    # fine creases otherwise cut dark pinholes through the canopy.
    pos = make('InputPosition', 'Rock in metres', -2120, 670).outputs[0]
    normal = make('InputNormal', 'Ledge normal', -2120, 368).outputs[0]
    paint = weight('Painted moss', BEDS, -2192, 1104)
    beds = smooth('Moss footprint', -1873, 1104, paint, 86)
    detail = node(t, 'TexNoise', 'Break up the beds', -1820, 742, 198)
    detail.inputs['Scale'].default_value = 5.34
    detail.inputs['Roughness'].default_value = .55
    detail.inputs['Detail'].default_value = 1.97
    spread = connect(t, detail, pos)
    fold = math(t, 'MULTIPLY_ADD', 'Irregular margins', -1260, 1104, spread, 1.168, -.584)
    sites = math(t, 'ADD', 'Growth on ledges', -978, 1114, beds, fold)
    cover = ease('Feathered margins', -710, 1114, sites, .536, .921)
    normals = smooth('Follow the broad slope', -1797, 217, normal, 123)
    upward = components(t, 'Facing the sky', -1505, 1517, normals)['Z']
    elevation = components(t, 'Rock height', -1495, 1898, pos)['Z']
    rim = ease('Preserve the outline', -1207, 1570, upward, .032, .57)
    sole = ease('Clear of the sand', -1207, 1973, elevation, .041, .116)
    usable = math(t, 'MULTIPLY', 'Exposed surface', -937, 1612, rim, sole)
    area = math(t, 'MULTIPLY', 'Growing area', -421, 1267, cover, usable)

    # The noise changes the depth of a single continuous mat. Its
    # amplitude is independent of the scanned colour and leaf edges.
    across = vector(t, 'MULTIPLY', 'Follow the grain', -1378, 460, pos, (1.121, .801, .736))
    waves = node(t, 'TexNoise', 'Uneven pile', -1011, 551, 198)
    waves.inputs['Scale'].default_value = 5.57
    waves.inputs['Detail'].default_value = 2.55
    waves.inputs['Roughness'].default_value = .564
    waves.inputs['Distortion'].default_value = .265
    relief = connect(t, waves, across)
    top = ease('Shallow ripples', -672, 532, relief, .309, .688, .163, .957)
    profile = math(t, 'MULTIPLY', 'Bed profile', 63, 928, top, area)
    crown = smooth('Soften the transitions', 295, 945, profile, 24)
    controls_in = node(t, 'NodeGroupInput', 'Bed controls', 513, 518, 190)
    depth = math(t, 'MULTIPLY', 'Raise the bed', 814, 519, crown, controls_in.outputs['Moss depth (m)'])
    # Camera-facing lift leaves all projected triangles and the contact
    # edge intact, even on an undercut.
    lift = xyz(t, 'Rise towards the light', 1062, 255, 0., 0., depth)
    store = make('StoreNamedAttribute', 'Depth for shading', 1058, 934)
    store.domain, store.data_type = 'POINT', 'FLOAT'
    surface = connect(t, store, controls_in.outputs['Geometry'], True, PADS, crown)
    shape = make('SetPosition', 'Lift the moss', 1362, 808)
    result = connect(t, shape, surface, True, None, lift)

    # Keep the tiny leaves instanced and planted through the shader relief.
    def random(label, x, y, lo, hi, seed):
        n = t.nodes.new('FunctionNodeRandomValue')
        n.data_type = 'FLOAT'
        n.name = n.label = label
        n.location = x, y
        n.select = False
        return connect(t, n, lo, hi, None, seed)

    clumps = weight('Living pads', PADS, 1320, 153)
    density = ease('Dense along the folds', 1561, 121, clumps, .089, .348,
                   0., controls_in.outputs['Shoots per m²'])
    trim = math(t, 'GREATER_THAN', 'Stop at the fringe', 1587, 420, clumps, .081)
    sow = make('DistributePointsOnFaces', 'Root points', 1889, 580)
    sow.inputs['Seed'].default_value = 43
    t.links.new(density, sow.inputs['Density'])
    points = connect(t, sow, result, trim)
    source = make('ObjectInfo', 'A single shoot', 1844, 212)
    connect(t, source, moss_shoot(), True)
    size = random('Old and new shoots', 1633, -313, .594, 1.014, 11)
    edge = ease('Short at the edge', 1350, -235, clumps, .088, .332, .372, 1.)
    scale = math(t, 'MULTIPLY', 'Tuft size', 1943, -211, size, edge)
    lean_height = random('Stem length', 1932, -579, .785, 1.116, 37)
    stretch = math(t, 'MULTIPLY', 'Stem and leaves', 2179, -204, scale, lean_height)
    size_each = xyz(t, 'Vary each shoot', 2396, 8, scale, scale, stretch)
    grow = make('InstanceOnPoints', 'Grow the shoots', 2560, 578)
    shoots = connect(t, grow, points, True, source.outputs['Geometry'],
                     False, None, sow.outputs['Rotation'], size_each)
    spin = random('Spiral', 1885, -945, 0., tau, 66)
    lean = random('Tilt', 1885, -1245, -.452, .451, 52)
    angle = xyz(t, 'Leaf orientation', 2290, -922, lean, .084, spin)
    rotate = make('RotateInstances', 'Turn towards the sky', 2858, 567)
    turned = connect(t, rotate, shoots, True, angle)
    joint = make('JoinGeometry', 'Living moss', 3150, 812)
    t.links.new(result, joint.inputs[0])
    t.links.new(turned, joint.inputs[0])
    out = node(t, 'NodeGroupOutput', 'Living stone', 3427, 792)
    t.links.new(joint.outputs[0], out.inputs['Geometry'])

    for name, depth in DEPTH.items():
        obj = bpy.data.objects[name]
        mod = obj.modifiers.new(GROWTH, 'NODES')
        mod.node_group = t
        getattr(mod.properties.inputs, loft.identifier).value = depth
    bpy.context.view_layer.update()
