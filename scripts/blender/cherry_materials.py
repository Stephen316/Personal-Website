"""Cycles materials for the cherry, shared by both camera crops."""
from pathlib import Path
from runpy import run_path

import bpy

# Use the same socket and node layout helpers as the garden stone shader.
helpers = run_path(str(Path(__file__).with_name('stone_shader.py')))
node, connect, ramp, shader, scalar = (helpers[key] for key in ('node', 'connect', 'ramp', 'shader', 'math'))


def material(name, colour, roughness=.62):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*colour, 1)
    p = m.node_tree.nodes['Principled BSDF']
    p.inputs['Base Color'].default_value = m.diffuse_color
    p.inputs['Roughness'].default_value = roughness
    p.inputs['Specular IOR Level'].default_value = .29
    return m


def multiply(t, title, x, y, colour, factor, weight=1.):
    n = node(t, 'MixRGB', title, x, y)
    n.blend_type = 'MULTIPLY'
    return connect(t, n, weight, colour, factor)


def bark():
    """Follow the local grain, even as the diameter changes around a fork."""
    m = material('Cherry | striated wood', (.083, .032, .018))
    m.displacement_method = 'BOTH'
    m.max_vertex_displacement = .035
    t = m.node_tree
    t.nodes.clear()
    coords = node(t, 'UVMap', 'Around and along each limb', -1370, 0)
    coords.uv_map = 'Bark'

    def channel(key, name, x, y):
        filename = 'sakura_bark-' + key
        tex = node(t, 'TexImage', name, x, y, 215)
        tex.image = bpy.data.images.get(filename) or bpy.data.images.load(
            str((Path('build/textures') / filename).resolve()))
        tex.image.colorspace_settings.name = 'sRGB' if key == 'Diffuse.jpg' else 'Non-Color'
        if not tex.image.packed_file:
            tex.image.pack()
        t.links.new(coords.outputs[0], tex.inputs['Vector'])
        return tex.outputs['Color']

    colour = channel('Diffuse.jpg', 'Sakura Bark  /  colour', -1080, 870)
    rough = channel('Rough.jpg', 'Dry surface', -1080, 490)
    grain = channel('nor_gl.jpg', 'Sakura Bark  /  OpenGL', -1080, 110)
    height = channel('Displacement.exr', 'Scanned height  /  16 bit', -1080, -270)
    # Centre contrast on the dark inner bark. Retain the pale copper
    # lenticels in the photograph without turning the dark cracks black.
    stain = node(t, 'VectorMath', 'Aged umber', -800, 860)
    stain.operation = 'MULTIPLY_ADD'
    stained = connect(t, stain, colour, (.52, .43, .39), (-.038, -.027, -.022))
    recess = ramp(t, 'Creases', -793, -265, height, [
        (.32, (.38, .31, .29)), (.465, (.94, .94, .94)), (.56, (1.13, 1.10, 1.07))])
    bark_colour = multiply(t, 'Copper ridges', -415, 825, stained, recess, .88)
    dry = scalar(t, 'MULTIPLY_ADD', 'Roughness', -448, 585, rough, .65, .14)
    tangent = node(t, 'NormalMap', 'Pores  /  tangent normal', -778, 73, 200)
    tangent.uv_map = coords.uv_map
    normal = connect(t, tangent, 1.16, grain)
    bump = node(t, 'Bump', 'Flakes between ridges', -413, 236, 190)
    bump.inputs['Strength'].default_value = .34
    bump.inputs['Distance'].default_value = .008
    t.links.new(height, bump.inputs['Height'])
    t.links.new(normal, bump.inputs['Normal'])
    surface = shader(t, 'Cherry bark', -150, 805, Base_Color=bark_colour, Roughness=dry,
                     Specular_IOR_Level=.40, Normal=bump.outputs[0])

    # The mesh weights reduce displacement on fine twigs and pin the
    # UV seam under each branch.
    mask = node(t, 'Attribute', 'Diameter and seams', -780, -580)
    mask.attribute_name = 'Bark relief'
    depth = scalar(t, 'MULTIPLY', 'Relief scale (m)', -414, -501, mask.outputs['Factor'], .108)
    disp = node(t, 'Displacement', 'Physical bark relief', -148, -311, 205)
    disp.space = 'WORLD'
    vector = connect(t, disp, height, .468, depth)
    output = node(t, 'OutputMaterial', 'Flowering cherry', 164, 330, 185)
    t.links.new(surface, output.inputs['Surface'])
    t.links.new(vector, output.inputs['Displacement'])
    t.nodes.active = tangent
    return m


def stalks():
    """The soft tissue between a woody spur and the red cup of a blossom."""
    m = material('Cherry | flower stalks', (.375, .324, .077), .54)
    t = m.node_tree
    t.nodes.clear()
    uv = node(t, 'Attribute', 'From bud scale to calyx', -1190, 360)
    uv.attribute_name = 'Stem length'
    info = node(t, 'ObjectInfo', 'Ripening', -1190, -89)
    shift = scalar(t, 'MULTIPLY_ADD', 'Time in the sun', -925, -59, info.outputs['Random'], .40, -.20)
    age = scalar(t, 'ADD', 'Blush length', -696, 296, uv.outputs['Factor'], shift)
    green = ramp(t, 'Olive to carmine', -474, 395, age, [
        (.016, (.201, .063, .023)), (.113, (.206, .293, .025)), (.245, (.347, .465, .055)), (.45, (.52, .425, .069)),
        (.69, (.626, .173, .054)), (.86, (.495, .039, .035)), (.98, (.327, .014, .038))])
    surface = node(t, 'TexNoise', 'Stem surface', -947, -446, 188)
    surface.inputs['Scale'].default_value = 156.
    surface.inputs['Detail'].default_value = 2.
    t.links.new(node(t, 'TexCoord', 'Local space', -1190, -504).outputs['Object'], surface.inputs['Vector'])
    pores = node(t, 'Bump', 'Soft ridges', -607, -323)
    pores.inputs['Strength'].default_value = .342
    pores.inputs['Distance'].default_value = .00104
    t.links.new(surface.outputs['Fac'], pores.inputs['Height'])
    freckles = scalar(t, 'MULTIPLY_ADD', 'Russet flecks', -580, 9, surface.outputs['Fac'], 1.25, .346)
    glow = multiply(t, 'Stem pigment', -302, 8, green, freckles, .628)
    wax = shader(t, 'Tender stalk', -12, 513, Base_Color=glow, Roughness=.55,
                 Specular_IOR_Level=.262, Sheen_Weight=.092, Normal=pores.outputs[0])
    thin = connect(t, node(t, 'BsdfTranslucent', 'Sun through the stem', -21, -161), glow)
    mix = connect(t, node(t, 'MixShader', 'Stem skin', 283, 321), .21, wax, thin)
    output = node(t, 'OutputMaterial', 'Flower stalk', 538, 321)
    t.links.new(mix, output.inputs['Surface'])
    t.nodes.active = green.node
    return m


def venation(tree, uv, seed):
    """Bend both levels of the vein network with the same slow surface drift."""
    n = helpers['group'](tree, 'Petal veins', -1290, -88, (.28, .115, .127),
                         [('Petal', 'Vector'), ('Seed', 'Float')],
                         [('Veins', 'Float'), ('Pigment', 'Float'), ('Height', 'Float')])
    t = n.node_tree
    start = node(t, 'NodeGroupInput', 'Petal space', -1465, 245)
    finish = node(t, 'NodeGroupOutput', 'Veins and surface', 1085, 290)
    tree.links.new(uv, n.inputs['Petal'])
    tree.links.new(seed, n.inputs['Seed'])

    # Each petal uses its own slice of the tissue. Adjacent copies of the
    # same mesh have different creases, branching and patches of colour.
    # Closed buds share an object. Offset the texture on each folded
    # petal inside the bud as well as across the open flowers.
    islands = node(t, 'NewGeometry', 'Separate folds', -1700, -117)
    slice_id = scalar(t, 'MULTIPLY_ADD', 'Tissue', -1465, -127,
                      islands.outputs['Random Per Island'], .59, start.outputs['Seed'])
    z = scalar(t, 'MULTIPLY', 'Slice', -1257, -47, slice_id, 46.)
    offset = connect(t, node(t, 'CombineXYZ', 'Across blooms', -1033, -45), 0., 0., z)
    add = node(t, 'VectorMath', 'Local UV', -815, 223)
    add.operation = 'ADD'
    space = connect(t, add, start.outputs['Petal'], offset)

    def noise(title, x, y, vector, scale, detail):
        texture = node(t, 'TexNoise', title, x, y, 184)
        texture.inputs['Scale'].default_value = scale
        texture.inputs['Detail'].default_value = detail
        t.links.new(vector, texture.inputs['Vector'])
        return texture

    stain = noise('Uneven wash', -589, 395, space, 3.8, 3.6)
    bend = node(t, 'VectorMath', 'Vein drift', -333, 287)
    bend.operation = 'MULTIPLY_ADD'
    flow = connect(t, bend, stain.outputs['Color'], (.122, .089, .028), space)
    ridges = node(t, 'TexWave', 'Ribs from the throat', -65, 722, 192)
    ridges.wave_type = 'BANDS'
    ridges.bands_direction = 'Y'
    ridges.inputs['Scale'].default_value = 2.26
    ridges.inputs['Distortion'].default_value = 2.1
    ridges.inputs['Detail'].default_value = 2.9
    ridges.inputs['Detail Scale'].default_value = 2.2
    t.links.new(flow, ridges.inputs['Vector'])
    main = scalar(t, 'POWER', 'Fine ribs', 193, 640, ridges.outputs['Fac'], 10.)

    stretch = node(t, 'VectorMath', 'Lengthwise branches', -65, 104)
    stretch.operation = 'MULTIPLY'
    narrow = connect(t, stretch, flow, (3.45, 16., 1.))
    branches = node(t, 'TexVoronoi', 'Little forks', 166, 119, 195)
    branches.voronoi_dimensions = '2D'
    branches.feature = 'DISTANCE_TO_EDGE'
    branches.inputs['Scale'].default_value = 1.
    t.links.new(narrow, branches.inputs['Vector'])
    sides = scalar(t, 'MULTIPLY_ADD', 'Tapered thread', 420, 107, branches.outputs['Distance'], -16., 1.)
    sides.node.use_clamp = True
    veins = scalar(t, 'MULTIPLY_ADD', 'Forks within folds', 661, 538, sides, .50, main)
    cells = noise('Epidermis', 169, -350, space, 85., 2.4)
    height = scalar(t, 'MULTIPLY_ADD', 'Raised veins', 675, -144, veins, .78, cells.outputs['Fac'])
    t.links.new(veins, finish.inputs['Veins'])
    t.links.new(stain.outputs['Fac'], finish.inputs['Pigment'])
    t.links.new(height, finish.inputs['Height'])
    return n.outputs


def throat_blush(t, x, y):
    attribute = node(t, 'Attribute', 'Throat blush', x, y)
    attribute.attribute_type = 'OBJECT'
    attribute.attribute_name = 'Throat blush'
    return attribute.outputs['Fac']


def petals():
    """Soft, pale margins transmit more light than the dense pigmented throat."""
    m = material('Somei | rose silk', (.98, .62, .68))
    t = m.node_tree
    t.nodes.clear()
    coords = node(t, 'UVMap', 'Throat to tip', -1575, 343)
    coords.uv_map = 'Petal'
    uv = coords.outputs[0]
    info = node(t, 'ObjectInfo', 'Colour of each petal', -1575, -81)
    veins = venation(t, uv, info.outputs['Random'])
    length = connect(t, node(t, 'SeparateXYZ', 'Length', -1326, 403), uv)
    underlying = scalar(t, 'MULTIPLY_ADD', 'Rays from the heart', -1102, 449, veins['Veins'], -.071, length)
    stain = scalar(t, 'MULTIPLY_ADD', 'Pools of colour', -887, 455, veins['Pigment'], .172, underlying)
    # Fresh flowers open with light centres. The red wash advances up
    # individual ribs as the cluster comes into full bloom.
    tint = throat_blush(t, -945, 79)
    fresh = ramp(t, 'Pale opening', -642, 377, stain, [
        (.119, (.449, .209, .044)), (.228, (.793, .372, .228)), (.415, (1., .686, .733)),
        (.632, (1., .864, .873)), (.922, (1., .969, .95))])
    rose = ramp(t, 'Rose throat to pearl rim', -642, 704, stain, [
        (.119, (.367, .008, .041)), (.273, (.694, .087, .162)), (.438, (.959, .492, .613)),
        (.647, (1., .742, .819)), (.928, (1., .931, .934))])
    colour = connect(t, node(t, 'MixRGB', 'Maturing flower', -312, 608), tint, fresh, rose)
    pigment = multiply(t, 'Individual blush', -95, 524, colour, info.outputs['Color'])
    folds = node(t, 'Bump', 'Surface of the petal', -537, -174, 191)
    folds.inputs['Strength'].default_value = .272
    folds.inputs['Distance'].default_value = .00155
    t.links.new(veins['Height'], folds.inputs['Height'])
    rough = scalar(t, 'MULTIPLY_ADD', 'Soft sheen', -230, -22, veins['Pigment'], .335, .335)
    surface = shader(t, 'Petal cuticle', 172, 582, Base_Color=pigment, Roughness=rough,
                     Specular_IOR_Level=.32, Sheen_Weight=.128, Normal=folds.outputs['Normal'])
    underside = connect(t, node(t, 'BsdfTranslucent', 'Lantern through silk', 164, -197, 195),
                        pigment, folds.outputs['Normal'])
    thin = scalar(t, 'MULTIPLY_ADD', 'Thinner at the rim', -601, 1003, length, .272, .195)
    weight = scalar(t, 'MULTIPLY_ADD', 'Denser ribs', -250, 951, veins['Veins'], -.062, thin)
    mix = connect(t, node(t, 'MixShader', 'Backlighting', 495, 505), weight, surface, underside)
    output = node(t, 'OutputMaterial', 'Somei petals', 741, 505)
    t.links.new(mix, output.inputs['Surface'])
    t.nodes.active = rose.node
    return m


def surface_grain(m, colour, frequency, relief):
    """Flecked cuticle on the smaller parts, in units of flower radius."""
    t = m.node_tree
    texture = node(t, 'TexNoise', 'Skin', -691, -173, 190)
    texture.inputs['Scale'].default_value = frequency
    texture.inputs['Detail'].default_value = 2.4
    local = node(t, 'TexCoord', 'Petal space', -918, -175)
    t.links.new(local.outputs['Object'], texture.inputs['Vector'])
    flecks = scalar(t, 'MULTIPLY_ADD', 'Flecks', -455, -193, texture.outputs['Fac'], 1.17, .39)
    grain = multiply(t, 'Speckled surface', -190, 335, colour, flecks)
    bump = node(t, 'Bump', 'Soft ridges', -186, -145)
    bump.inputs['Strength'].default_value = .485
    bump.inputs['Distance'].default_value = relief
    t.links.new(texture.outputs['Fac'], bump.inputs['Height'])
    shader = t.nodes['Principled BSDF']
    shader.location = 63, 377
    t.nodes['Material Output'].location = 416, 358
    t.links.new(grain, shader.inputs['Base Color'])
    t.links.new(bump.outputs[0], shader.inputs['Normal'])


def floral_tissue(name, stops):
    """Use distance along each filament or sepal to blend the colours."""
    m = material('Somei | '+name, stops[-1][1], .58)
    t = m.node_tree
    uv = node(t, 'UVMap', 'Part length', -930, 290)
    uv.uv_map = 'Petal'
    length = connect(t, node(t, 'SeparateXYZ', 'Base to tip', -715, 295), uv.outputs[0])
    wash = ramp(t, 'Unfurling', -501, 367, length, stops)
    surface_grain(m, wash, 73., .00085)
    return m


def scale_material():
    return floral_tissue('bud scales', [
        (.011, (.043, .014, .009)), (.408, (.145, .036, .015)), (.793, (.193, .033, .023)),
        (.973, (.432, .186, .047))])


def pollen():
    m = material('Somei | pollen', (.99, .531, .048), .76)
    t = m.node_tree
    part = node(t, 'NewGeometry', 'Each anther', -724, 349)
    ochre = ramp(t, 'Gold dust', -486, 335, part.outputs['Random Per Island'], [
        (0., (.395, .129, .023)), (.253, (.806, .308, .041)), (.725, (1., .586, .065)),
        (1., (.942, .742, .217))])
    surface_grain(m, ochre, 178., .00107)
    return m


def blossom_materials():
    filament = floral_tissue('filaments', [
        (.04, (.472, .029, .046)), (.376, (.878, .405, .473)), (.843, (.998, .877, .763))])
    sepals = floral_tissue('folded sepals', [
        (.035, (.297, .030, .018)), (.439, (.474, .025, .058)), (1., (.212, .014, .023))])
    style = floral_tissue('pistil', [
        (.064, (.52, .347, .057)), (.785, (.936, .836, .41)), (1., (.814, .613, .094))])
    heart = material('Somei | garnet heart', (.265, .013, .021), .67)
    flush = throat_blush(heart.node_tree, -861, 314)
    base = ramp(heart.node_tree, 'Flower centre', -487, 336, flush, [
        (.096, (.394, .209, .047)), (.537, (.343, .038, .037)), (.978, (.229, .007, .019))])
    surface_grain(heart, base, 64., .00178)
    return [petals(), heart,
            filament, pollen(), sepals, style]
