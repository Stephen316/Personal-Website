"""Materials for the paper lantern and the carved arm. Distances are in metres."""
from math import pi
from pathlib import Path

import bpy
import numpy as np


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


def washi(skin, angles, hoops, ribs, keys):
    # Each UV square spans one opening. Unwrap the last face through the seam
    # so the shaded creases meet the bamboo, even on the foreshortened rim.
    mesh = skin.data
    around = len(mesh.vertices) // len(angles)
    uv = mesh.uv_layers.new(name='Bamboo frame')
    rows = np.interp(angles, [-pi/2, *sorted(hoops), pi/2], range(len(hoops)+2))
    for face in mesh.polygons:
        i, j = divmod(face.index, around)
        for loop, u, v in zip(face.loop_indices, (j, j+1, j+1, j), (i, i, i+1, i+1)):
            uv.data[loop].uv = (u*ribs/around, rows[v])

    s = Surface(skin.active_material)
    phase = s.node('VectorMath', 'One arch per opening', -1680, 805, Vector=s.coord['UV'])
    phase.operation = 'SCALE'
    phase.inputs['Scale'].default_value = pi
    wave = s.node('VectorMath', 'Paper tension', -1470, 805, Vector=phase.outputs[0])
    wave.operation = 'SINE'
    arches = s.node('VectorMath', 'Fold onto frame', -1260, 805, Vector=wave.outputs[0])
    arches.operation = 'ABSOLUTE'
    xy = s.node('SeparateXYZ', 'Ribs and bindings', -1050, 805, Vector=arches.outputs[0])
    span = s.node('Math', 'Free paper between strips', -840, 805)
    span.operation = 'MULTIPLY'
    for i in range(2):
        s.set(span.inputs[i], xy.outputs[i])
    panel = span.outputs[0]
    lay = s.node('VectorMath', 'Mulberry fibre lay', -1690, 295, Vector=s.coord['Object'])
    lay.operation = 'MULTIPLY'
    lay.inputs[1].default_value = (1, 4.5, 2.3)
    fibres = s.noise('Long fibres', -1470, 320, 31, lay.outputs[0], .65)
    pulp = s.noise('Uneven wet pulp', -1450, -160, 14, distortion=.34)
    ivory = s.ramp('Bast flecks in ivory', -1210, 350, fibres,
                   (.29, (.22, .095, .028)), (.46, (.84, .66, .425)), (.64, (1, .99, .87)))
    thin = s.scale('Sheet weight', -1180, -20, pulp, .58, 1.28, .29, .71)
    sheet = s.tint('Felted paper', -860, 310, ivory, thin)
    tension = s.scale('Paste along bamboo', -619, 803, panel, .66, 1.08, 0, .74)
    surface = s.tint('Shaded creases', -590, 341, sheet, tension)
    axis = s.node('SeparateXYZ', 'Crown to rim', -1420, -642, Vector=s.coord['Normal'])
    edge = s.ramp('Layered edge', -1160, -505, axis.outputs['Z'],
                  (0, (.19, .104, .046)), (.46, (.72, .62, .50)), (.82, (1, 1, 1)))
    s.set(s.bsdf['Base Color'], s.tint('Paper over ribs', -270, 289, surface, edge))
    wrinkle = s.bump('Hand pressed wrinkles', -826, -146, pulp, .0045)
    bow = s.bump('Paper under tension', -599, -146, panel, .0028, wrinkle)
    s.set(s.bsdf['Normal'], s.bump('Raised fibres', -270, -140, fibres, .00065, bow))

    # Thick fibres and pasted edges absorb more of the amber light at dusk.
    flame = s.ramp('Light through the dome', -850, -551, axis.outputs['Z'],
                   (.02, (.18, .028, .003)), (.52, (.64, .185, .021)), (.93, (1, .48, .13)))
    glowing = s.tint('Light through fibres', -527, -545, flame, surface)
    s.set(s.bsdf['Emission Color'], glowing)
    keys(s.bsdf['Emission Strength'], 'default_value', 0, 4.6)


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
            uv.data[loop].uv = (.53*u-.165, .62*v+.35)

    s = Surface(bracket.active_material)
    def channel(key, y):
        path = Path.cwd()/'build/textures'/f'rosewood_veneer_02-{key}.jpg'
        n = s.node('TexImage', 'Rosewood | '+key, -1510, y, Vector=s.coord['UV'])
        n.image = bpy.data.images.load(str(path), check_existing=True)
        if key != 'Diffuse':
            n.image.colorspace_settings.name = 'Non-Color'
        return n.outputs[0]

    stain = s.ramp('Oiled heartwood', -1050, 530, channel('Diffuse', 530),
                   (.105, (.018, .004, .002)), (.225, (.156, .044, .014)), (.325, (.41, .18, .058)))
    ao = s.node('AmbientOcclusion', 'Under the ferrules', -1035, 210, Distance=.055)
    s.set(s.bsdf['Base Color'], s.tint('Protected wood', -543, 421, stain, ao.outputs['AO'], .79))
    s.set(s.bsdf['Roughness'], s.scale('Worn oil', -660, 63, channel('Rough', 89), .31, .62, .46, .71))
    normal = s.node('NormalMap', 'OpenGL | grain', -1010, -344, Color=channel('nor_gl', -400), Strength=1.3)
    normal.uv_map = uv.name
    s.set(s.bsdf['Normal'], normal.outputs[0])
    s.set(s.bsdf['Coat Weight'], .18)
    s.set(s.bsdf['Coat Roughness'], .32)


def metal(material, dark, rubbed, scale, depth):
    s = Surface(material)
    tarnish = s.noise('Oxide islands', -1530, 530, scale, distortion=.33)
    pits = s.noise('Hammer marks', -1500, 77, 132)
    ao = s.node('AmbientOcclusion', 'Protected recesses', -1480, -381, Distance=.032)
    wear = s.tint('Exposed metal', -1090, 391, tarnish, ao.outputs['AO'], .52)
    alloy = s.ramp('Patina to burnished edge', -776, 427, wear, (.30, dark), (.635, rubbed))
    s.set(s.bsdf['Base Color'], alloy)
    s.set(s.bsdf['Roughness'], s.scale('Hand polish', -780, 48, wear, .59, .215, .28, .66))
    relief = s.bump('Forged surface', -788, -360, tarnish, depth)
    s.set(s.bsdf['Normal'], s.bump('Pitting', -424, -360, pits, depth*.22, relief))


def finish(skin, angles, hoops, ribs, bracket, cane, brass, bronze, black, gold, keys):
    washi(skin, angles, hoops, ribs, keys)
    wood(bracket)
    metal(brass, (.083, .032, .009), (.97, .562, .173), 41, .0018)
    metal(bronze, (.018, .012, .009), (.285, .116, .044), 31, .0032)
    metal(gold, (.51, .232, .043), (1, .779, .365), 47, .0013)
    s = Surface(cane)
    grain = s.noise('Bamboo mottling', -1380, 374, 32, distortion=.37)
    bark = s.ramp('Split cane', -999, 356, grain,
                  (.31, (.076, .023, .006)), (.69, (.55, .235, .052)))
    s.set(s.bsdf['Base Color'], bark)
    s.set(s.bsdf['Normal'], s.bump('Cane grain', -529, -32, grain, .0012))
    s.set(s.bsdf['Emission Color'], bark)
    keys(s.bsdf['Emission Strength'], 'default_value', 0, 1.06)

    s = Surface(black)
    center = s.node('VectorMath', 'Turned centre', -1670, 413, Vector=s.coord['Generated'])
    center.operation = 'SUBTRACT'
    center.inputs[1].default_value = (.5, .5, .5)
    lathe = s.node('TexWave', 'Polishing rings', -1360, 467, Vector=center.outputs[0],
                   Scale=12, Distortion=1.2, Detail=4)
    lathe.wave_type, lathe.rings_direction = 'RINGS', 'Z'
    dust = s.noise('Lacquer layers', -1370, -120, 54)
    varnish = s.ramp('Black over cinnabar', -955, 188, dust,
                     (.3, (.004, .002, .002)), (.7, (.043, .014, .006)))
    s.set(s.bsdf['Base Color'], varnish)
    s.set(s.bsdf['Roughness'], s.scale('Rubbed gloss', -948, 563, lathe.outputs[0], .205, .386))
    s.set(s.bsdf['Normal'], s.bump('Polish marks', -459, -206, lathe.outputs[0], .00013))
    s.set(s.bsdf['Coat Weight'], .38)
