"""Hand-wound paper shade and finishes for the metalwork and arm. Units are metres."""
from math import acos, cos, pi, sin, sqrt, tau
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix, Vector


# The pin passes through the last chain link, 1.65 m above the quartz.
# Moving about it leaves the bracket, chain and upper cherry shadow in place.
PAPER_SCALES = {'hover': 1.045, 'press': .96}


def radial_light(lamp):
    """Match the original left-hand falloff at every azimuth below the shade."""
    tree = lamp.node_tree
    link = tree.links.new
    def node(kind, label, x, y, operation=None):
        n = tree.nodes.new('ShaderNode' + kind)
        n.label = label
        n.location = x, y
        if operation:
            n.operation = operation
        return n

    # A level disk already supplies cos(theta). Multiply by the ratio of
    # the old west-facing cosine to it, bounded for nearly horizontal rays.
    rays = node('NewGeometry', 'Ray at the paper', -1450, 100)
    horizontal = node('VectorMath', 'Across', -1230, 140, 'MULTIPLY')
    horizontal.inputs[1].default_value = (1, 1, 0)
    link(rays.outputs['Incoming'], horizontal.inputs[0])
    length = node('VectorMath', 'Horizontal distance', -1010, 140, 'LENGTH')
    link(horizontal.outputs[0], length.inputs[0])
    xyz = node('SeparateXYZ', 'Vertical component', -1230, -180)
    link(rays.outputs['Incoming'], xyz.inputs[0])
    vertical = node('Math', 'Down', -1010, -180, 'ABSOLUTE')
    link(xyz.outputs['Z'], vertical.inputs[0])
    slope = node('Math', 'Radius / height', -800, 100, 'DIVIDE')
    link(length.outputs['Value'], slope.inputs[0])
    link(vertical.outputs[0], slope.inputs[1])
    limit = node('Math', 'Grazing limit', -590, 100, 'MINIMUM')
    link(slope.outputs[0], limit.inputs[0])
    limit.inputs[1].default_value = 10
    gain = node('Math', 'Amber falloff', -380, 100, 'MULTIPLY_ADD')
    link(limit.outputs[0], gain.inputs[0])
    gain.inputs[1].default_value = .561943
    gain.inputs[2].default_value = .823537
    emit = tree.nodes['Emission']
    emit.location = -160, 100
    tree.nodes['Light Output'].location = 60, 100
    link(gain.outputs[0], emit.inputs['Strength'])


def suspension_point():
    lamp = bpy.data.objects['Night | amber through paper']
    return Vector((lamp.location.x, lamp.location.y, 1.65))


def daylight_poses():
    """Render the two ends of the interaction, then restore the artist's pose."""
    pivot = suspension_point()
    # The hidden night inlay has no evaluated world matrix on frame 1.
    # Restoring that identity matrix would bury the crescent in the cap.
    rest = {o: o.matrix_world.copy() for o in bpy.data.collections['lantern'].objects
            if not o.hide_render}
    try:
        for pose, scale in PAPER_SCALES.items():
            transform = Matrix.Translation(pivot) @ Matrix.Scale(scale, 4) @ Matrix.Translation(-pivot)
            for o, matrix in rest.items():
                o.matrix_world = transform @ matrix
            yield pose, scale
    finally:
        for o, matrix in rest.items():
            o.matrix_world = matrix


def daylight_layer(name, out, *, sand=False, mobile=False):
    """Render the illuminated surface or its contribution to the sand shadow."""
    scene = bpy.context.scene
    group = bpy.data.collections[name]
    base = name + ('-mobile' if mobile else '') + '-day'
    camera = scene.camera.data
    width = camera.ortho_scale
    cycles = scene.cycles
    previous = cycles.samples, cycles.adaptive_min_samples, cycles.adaptive_threshold

    def expose(suffix):
        scene.render.filepath = str((out / (base + suffix + '.png')).resolve())
        bpy.ops.render.render(write_still=True)

    try:
        # The paired exposures are subtracted. Resolve the fine shadows
        # of the stems before that difference amplifies sampling noise.
        cycles.samples, cycles.adaptive_min_samples, cycles.adaptive_threshold = 768, 96, .0018
        if sand:
            for obj in group.objects:
                obj.visible_camera = False
            group.hide_render = True
            expose('-clear')
            # Keep each caster in the light path for the next pair.
            group.hide_render = False
        suffix = '-cast' if sand else ''
        expose(suffix)
        if name == 'lantern':
            for pose, scale in daylight_poses():
                # Track the expanding paper fibres, but hold the sand still.
                if not sand:
                    camera.ortho_scale = width * scale
                expose(suffix + '-' + pose)
    finally:
        camera.ortho_scale = width
        cycles.samples, cycles.adaptive_min_samples, cycles.adaptive_threshold = previous


def reflections(sky, keys):
    # Keep the existing sun and diffuse sky. Only polished surfaces see the
    # canopy, so the photographed sun cannot cast a second shadow on the bed.
    world = sky.copy()
    world.name = 'Studio Garden | lantern reflections'
    tree = world.node_tree
    if tree.animation_data and tree.animation_data.action:
        tree.animation_data.action = tree.animation_data.action.copy()
    nodes, link = tree.nodes, tree.links.new
    coord = nodes.new('ShaderNodeTexCoord')
    mapping = nodes.new('ShaderNodeMapping')
    env = nodes.new('ShaderNodeTexEnvironment')
    limit = nodes.new('ShaderNodeVectorMath')
    gloss = nodes.new('ShaderNodeBackground')
    path = nodes.new('ShaderNodeLightPath')
    mix = nodes.new('ShaderNodeMixShader')
    for i, n in enumerate((coord, mapping, env, limit, gloss)):
        n.location = (-1660+300*i, -320)
    path.location, mix.location = (-412, 694), (230, 28)
    nodes['World Output'].location = (502, 28)
    mapping.inputs['Rotation'].default_value[2] = 4.52
    env.image = bpy.data.images.load(str(Path.cwd()/'build/textures/studio_garden.hdr'))
    limit.operation = 'MINIMUM'
    limit.inputs[1].default_value = (12, 12, 12)
    keys(gloss.inputs['Strength'], 'default_value', 1.82, .31)
    link(coord.outputs['Generated'], mapping.inputs[0])
    link(mapping.outputs[0], env.inputs[0])
    link(env.outputs[0], limit.inputs[0])
    link(limit.outputs[0], gloss.inputs[0])
    link(path.outputs['Is Glossy Ray'], mix.inputs[0])
    link(nodes['Background'].outputs[0], mix.inputs[1])
    link(gloss.outputs[0], mix.inputs[2])
    link(mix.outputs[0], nodes['World Output'].inputs[0])
    return world


class Surface:
    """Keep the texture, relief and finish controls together in the shader editor."""
    def __init__(self, material):
        self.tree = material.node_tree
        self.bsdf = self.tree.nodes['Principled BSDF'].inputs
        self.tree.nodes['Material Output'].location = (355, 0)
        self.coord = self.node('TexCoord', 'Local coordinates', -1960, 0).outputs

    def set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def node(self, kind, label, x, y, **inputs):
        n = self.tree.nodes.new('ShaderNode' + kind)
        n.label, n.location = label, (x, y)
        for key, value in inputs.items():
            self.set(n.inputs[key], value)
        return n

    def noise(self, label, x, y, scale, coords=None, distortion=0):
        return self.node('TexNoise', label, x, y, Vector=coords or self.coord['Object'],
                         Scale=scale, Detail=3.5, Roughness=.61, Distortion=distortion).outputs['Fac']

    def ramp(self, label, x, y, signal, *stops):
        n = self.node('ValToRGB', label, x, y, Fac=signal)
        elements = n.color_ramp.elements
        for i, (position, color) in enumerate(stops):
            e = elements[i] if i < 2 else elements.new(position)
            e.position, e.color = position, (*color, 1)
        return n.outputs[0]

    def scale(self, label, x, y, signal, low, high, start=0, end=1):
        return self.node('MapRange', label, x, y, Value=signal,
                         **{'From Min': start, 'From Max': end, 'To Min': low, 'To Max': high}).outputs[0]

    def tint(self, label, x, y, color, factor, weight=1):
        n = self.node('MixRGB', label, x, y, Fac=weight, Color1=color, Color2=factor)
        n.blend_type = 'MULTIPLY'
        return n.outputs[0]

    def bump(self, label, x, y, height, distance, normal=None):
        n = self.node('Bump', label, x, y, Height=height, Distance=distance)
        if normal is not None:
            self.set(n.inputs['Normal'], normal)
        return n.outputs[0]


def globe(group, origin, mesh, tube, paper, cane, keys):
    # Wind a single bamboo strip from foot to crown. The paper follows the
    # same helix, with one compression crease between successive turns.
    turns, steps, around = 27, 16, 288
    row, col = np.indices((turns*steps+1, around))
    a = tau*col/around
    t = 2.76*((row/steps + col/around)/(turns+1) - .5)
    t += .016*np.sin(3*a+5*t) + .008*np.sin(7*a-15*t) + .004*np.cos(11*a+32*t)
    u = (row % steps)/steps
    rib = np.exp(-(np.minimum(u, 1-u)/.103)**2)
    crease = .48 + .088*np.sin(10*a+9*t) + .05*np.cos(24*a-29*t)
    fold = np.exp(-((u-crease)/.145)**2)
    # Narrow double-thickness joins where hand-cut sheets overlap.
    seam = (a*12/tau + .021*np.sin(7*t+3*a) + .013*np.sin(20*t-a)) % 1
    lap = np.exp(-(np.minimum(seam, 1-seam)/.046)**4)
    depth = .0042*rib - .0032*fold + .0013*lap
    depth += .0022*np.sin(5*a+8*t) + .0013*np.sin(13*a+11*t) + .0007*np.cos(34*a-13*t)
    def points(offset):
        radius = (.661+offset)*np.cos(t)
        z = .628+(.607+offset)*np.sin(t)
        return np.stack((radius*np.cos(a), radius*np.sin(a), z), axis=-1) + tuple(origin)

    # Across the azimuth seam the matching vertex is one turn higher.
    start = (row*around+col)[:-1]
    right = start+1
    right[:, -1] += (steps-1)*around
    faces = np.stack((start, right, right+around, start+around), axis=-1)
    faces = faces[right+around < row.size]
    skin = mesh('Ivory shade', group, points(depth).reshape(-1, 3).tolist(), faces.tolist(), [paper])
    density = skin.data.attributes.new('Paper backing', 'FLOAT', 'POINT')
    density.data.foreach_set('value', (.5*rib+.19*lap+.04*fold).astype('f').ravel())
    coil = points(depth-.0038)[::steps, ::2].reshape(-1, 3)
    tube(group, 'Split bamboo | spiral', [Vector(p) for p in coil], [.0031]*len(coil), cane, 8)
    washi(paper, keys)
    return skin


def washi(paper, keys):
    s = Surface(paper)
    backing = s.node('Attribute', 'Bamboo and pasted paper', -1350, 729)
    backing.attribute_name = 'Paper backing'
    lay = s.node('VectorMath', 'Mulberry fibre lay', -1690, 295, Vector=s.coord['Object'])
    lay.operation = 'MULTIPLY'
    lay.inputs[1].default_value = (1, 3.6, 2.3)
    fibres = s.noise('Long fibres', -1470, 320, 32, lay.outputs[0], .72)
    pulp = s.noise('Uneven wet pulp', -1450, -160, 11, distortion=.34)
    ivory = s.ramp('Bast flecks in ivory', -1210, 350, fibres,
                   (.29, (.29, .155, .057)), (.44, (.87, .728, .528)), (.65, (1, .98, .87)))
    thin = s.scale('Sheet weight', -1180, -20, pulp, .63, 1.24, .26, .74)
    sheet = s.tint('Felted paper', -860, 310, ivory, thin)
    paste = s.ramp('Bamboo beneath paper', -971, 766, backing.outputs['Fac'],
                   (0, (1, 1, 1)), (.65, (.435, .284, .132)))
    surface = s.tint('Pasted edges', -590, 341, sheet, paste)
    axis = s.node('SeparateXYZ', 'Crown to rim', -1420, -642, Vector=s.coord['Generated'])
    edge = s.ramp('Layered edge', -1160, -505, axis.outputs['Z'],
                  (.5, (.159, .103, .052)), (.73, (.655, .56, .39)), (.915, (1, 1, 1)))
    albedo = s.tint('Paper over ribs', -270, 289, surface, edge)
    s.set(s.bsdf['Base Color'], albedo)
    wrinkle = s.bump('Hand pressed wrinkles', -826, -146, pulp, .0045)
    s.set(s.bsdf['Normal'], s.bump('Raised fibres', -270, -140, fibres, .00062, wrinkle))

    # The internal area light passes through thin washi. A low, broad glow
    # fills the folds where the strip occludes the light source.
    flame = s.ramp('Light through the dome', -850, -551, axis.outputs['Z'],
                   (.5, (.075, .011, .001)), (.78, (.45, .135, .014)), (.98, (1, .45, .115)))
    glowing = s.tint('Light through fibres', -527, -545, flame, surface)
    s.set(s.bsdf['Emission Color'], glowing)
    keys(s.bsdf['Emission Strength'], 'default_value', 0, 1.3)
    diffuse = s.node('BsdfTranslucent', 'Transmitted lamplight', 22, 355, Color=albedo)
    mix = s.node('MixShader', 'Fibre scattering', 350, 130, Fac=.192)
    s.set(mix.inputs[1], s.tree.nodes['Principled BSDF'].outputs[0])
    s.set(mix.inputs[2], diffuse.outputs[0])
    output = s.tree.nodes['Material Output']
    output.location = (620, 130)
    s.set(output.inputs['Surface'], mix.outputs[0])


def sunburst(group, origin, mesh, gold):
    # A domed disc around the finial, with a sliver of lacquer between the
    # disc and each of the eight triangular rays. The fork runs through a gap.
    points, faces = [], []
    def ring(outline, height, previous=None):
        indices = []
        for x, y in outline:
            indices.append(len(points))
            points.append(origin+Vector((x, y, 1.2458+height)))
        if previous:
            for i in range(len(indices)):
                faces.append((previous[i-1], previous[i], indices[i], indices[i-1]))
        return indices

    rim = None
    for r, h in [(.077, 0), (.076, .003), (.073, .005), (.065, .007), (.043, .008)]:
        rim = ring([(r*cos(i*tau/96), r*sin(i*tau/96)) for i in range(96)], h, rim)
    faces.append(rim)
    for i in range(8):
        a = .21+(i+.5)*tau/8
        edge = None
        for scale, h in [(1, 0), (.961, .0022), (.86, .004), (.56, .0056)]:
            triangle = []
            for u, v in [(-.02, -.032), (.04, 0), (-.02, .032)]:
                x, y = .115+scale*u, scale*v
                triangle.append((x*cos(a)-y*sin(a), x*sin(a)+y*cos(a)))
            edge = ring(triangle, h, edge)
        faces.append(edge)
    return mesh('Sun | raised gold', group, points, faces, [gold])


def crescent(group, origin, mesh, gold):
    # Two circular arcs meet at each tip. Round the leaf across its width
    # to pick up a fine highlight on the sunward edge of the inlay.
    outer, inner, offset = .14, .124, .071
    cross = (outer**2 - inner**2 + offset**2)/(2*offset)
    a, b = acos(cross/outer), acos((cross-offset)/inner)
    widths = (0, .018, .06, .16, .34, .5, .66, .84, .94, .982, 1)
    points, faces, previous = [], [], []
    for i in range(81):
        t = i/80
        p, q = a+t*(tau-2*a), b+t*(tau-2*b)
        row = []
        for w in widths if 0 < i < 80 else [0]:
            x = (1-w)*outer*cos(p) + w*(offset+inner*cos(q)) - .008
            y = (1-w)*outer*sin(p) + w*inner*sin(q)
            z = 1.2458 + .008*sqrt(sin(pi*w)*sin(pi*t))
            row.append(len(points))
            points.append(origin+Vector((x*cos(.41)+y*sin(.41), y*cos(.41)-x*sin(.41), z)))
        for j in range(len(widths)-1):
            if i == 1:
                faces.append((0, row[j], row[j+1]))
            elif i == 80:
                faces.append((previous[j], row[0], previous[j+1]))
            elif i:
                faces.append((previous[j], row[j], row[j+1], previous[j+1]))
        previous = row
    return mesh('Waxing moon | raised gold', group, points, faces, [gold])


def wood(bracket):
    # Follow the long axis on both faces. Give the end grain a non-degenerate
    # tangent too, so the bevel can interpolate the scanned normal around it.
    mesh = bracket.data
    uv = mesh.uv_layers.new(name='Rosewood')
    for face in mesh.polygons:
        for loop in face.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[loop].vertex_index].co
            u = y if abs(face.normal.x) > .8 else x
            v = y if abs(face.normal.z) > .8 else z-.116
            uv.data[loop].uv = (.48*u-.197, .55*v+.353)

    s = Surface(bracket.active_material)

    def channel(key, y):
        path = Path.cwd()/'build/textures'/f'rosewood_veneer_02-{key}.jpg'
        n = s.node('TexImage', 'Rosewood | '+key, -1510, y, Vector=s.coord['UV'])
        n.image = bpy.data.images.load(str(path), check_existing=True)
        if key != 'Diffuse':
            n.image.colorspace_settings.name = 'Non-Color'
        return n.outputs[0]

    stain = s.ramp('Oiled heartwood', -1050, 530, channel('Diffuse', 530),
                   (.105, (.012, .002, .001)), (.225, (.109, .027, .009)), (.325, (.396, .166, .049)))
    ao = s.node('AmbientOcclusion', 'Under the ferrules', -1035, 210, Distance=.055)
    s.set(s.bsdf['Base Color'], s.tint('Protected wood', -543, 421, stain, ao.outputs['AO'], .79))
    s.set(s.bsdf['Roughness'], s.scale('Worn oil', -660, 63, channel('Rough', 89), .31, .62, .46, .71))
    normal = s.node('NormalMap', 'OpenGL | grain', -1010, -344, Color=channel('nor_gl', -400), Strength=1.3)
    normal.uv_map = uv.name
    pores = s.bump('Open pores', -421, -336, stain, .00115, normal.outputs[0])
    s.set(s.bsdf['Normal'], pores)
    s.set(s.bsdf['Coat Weight'], .13)
    s.set(s.bsdf['Coat Roughness'], .385)
    s.set(s.bsdf['Coat Normal'], pores)


def metal(material, dark, rubbed, scale, depth):
    s = Surface(material)
    tarnish = s.noise('Oxide islands', -1530, 530, scale, distortion=.27)
    pits = s.noise('Hammer marks', -1500, 77, 103)
    ao = s.node('AmbientOcclusion', 'Protected recesses', -1480, -381, Distance=.032)
    wear = s.tint('Exposed metal', -1090, 391, tarnish, ao.outputs['AO'], .52)
    alloy = s.ramp('Patina to burnished edge', -776, 427, wear, (.25, dark), (.705, rubbed))
    s.set(s.bsdf['Base Color'], alloy)
    s.set(s.bsdf['Roughness'], s.scale('Hand polish', -780, 48, wear, .55, .195, .23, .695))
    relief = s.bump('Forged surface', -788, -360, tarnish, depth)
    s.set(s.bsdf['Normal'], s.bump('Pitting', -424, -360, pits, depth*.22, relief))
    return s, alloy


def fittings(material, keys):
    brass = material('Brass | rubbed edges', (.51, .28, .095), .32, .82)
    bronze = material('Forged bronze | hanger', (.056, .026, .015), .39, .68)
    black = material('Urushi | black lacquer', (.017, .011, .008), .25)
    gold = material('Sun and moon | inlaid gold', (.99, .74, .34), .35, .72)
    cane = material('Split bamboo', (.34, .181, .076))
    metal(brass, (.118, .068, .032), (.99, .636, .228), 19, .0026)
    metal(bronze, (.005, .006, .008), (.141, .065, .028), 23, .0031)
    leaf, alloy = metal(gold, (.46, .22, .051), (1, .805, .378), 24, .002)
    light = leaf.tint('Light through gold', -375, 476, (1, .68, .265, 1), alloy, .72)
    leaf.set(leaf.bsdf['Emission Color'], light)
    keys(leaf.bsdf['Emission Strength'], 'default_value', .08, 2.75)

    s = Surface(cane)
    grain = s.noise('Bamboo mottling', -1380, 374, 32, distortion=.37)
    bark = s.ramp('Split cane', -999, 356, grain,
                  (.31, (.076, .023, .006)), (.69, (.55, .235, .052)))
    strip = s.noise('Variations in curing', -1390, -70, 5)
    curing = s.scale('Honey to toasted cane', -986, -92, strip, .72, 1.19)
    bamboo = s.tint('Cured bamboo', -510, 423, bark, curing)
    s.set(s.bsdf['Base Color'], bamboo)
    s.set(s.bsdf['Normal'], s.bump('Cane grain', -529, -32, grain, .0012))
    s.set(s.bsdf['Emission Color'], bamboo)
    keys(s.bsdf['Emission Strength'], 'default_value', 0, 1.06)

    s = Surface(black)
    center = s.node('VectorMath', 'Turned centre', -1670, 413, Vector=s.coord['Generated'])
    center.operation = 'SUBTRACT'
    center.inputs[1].default_value = (.5, .5, .5)
    lathe = s.node('TexWave', 'Polishing rings', -1360, 467, Vector=center.outputs[0],
                   Scale=23, Distortion=2.2, Detail=4)
    lathe.wave_type, lathe.rings_direction = 'RINGS', 'Z'
    dust = s.noise('Lacquer layers', -1370, -120, 32)
    varnish = s.ramp('Black over cinnabar', -955, 188, dust,
                     (.3, (.002, .001, .001)), (.7, (.036, .01, .005)))
    s.set(s.bsdf['Base Color'], varnish)
    s.set(s.bsdf['Roughness'], s.scale('Rubbed gloss', -948, 563, lathe.outputs[0], .235, .323))
    grain = s.bump('Brush marks', -1000, -137, dust, .00085)
    s.set(s.bsdf['Normal'], s.bump('Polish marks', -459, -206, lathe.outputs[0], .000025, grain))
    s.set(s.bsdf['Coat Weight'], .38)
    return brass, bronze, black, gold, cane
