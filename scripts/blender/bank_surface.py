"""Loose quartz at the feet of the three stones, on the existing raised sand."""
from pathlib import Path
from runpy import run_path

import bpy
import numpy as np


def settle(mesh, scale, seed):
    """Vary the height of the existing bank, keeping its outer join buried."""
    xyz = np.empty((len(mesh.vertices), 3), dtype=np.float32)
    mesh.vertices.foreach_get('co', xyz.ravel())
    x, y, z = xyz.T
    rng = np.random.default_rng(seed)

    def field(period):
        u, v = (x - x.min()) / period, (y - y.min()) / period
        i, j = u.astype(int), v.astype(int)
        grid = rng.standard_normal((j.max()+2, i.max()+2))
        u, v = u-i, v-j
        u, v = u*u*(3-2*u), v*v*(3-2*v)
        return ((grid[j,i]*(1-u) + grid[j,i+1]*u)*(1-v)
                + (grid[j+1,i]*(1-u) + grid[j+1,i+1]*u)*v)

    # Break the continuous crest into short drifts and pockets of grit.
    # Low vertices taper back to the existing interactive bed.
    pockets = np.clip(.55 + .38*field(.085*scale), 0., 1.)
    grain = np.clip(field(.014*scale), -1.5, 2.5)
    taper = np.clip(z / (.021*scale), 0., 1.)
    z += scale*taper*((.016 + .0055*grain)*pockets + .004*field(.032*scale) - .003)
    mesh.vertices.foreach_set('co', xyz.ravel())
    mesh.update()


def material(quartz, source=None):
    """Share the grain and contact shader between the scene and web light passes."""
    sand = quartz.copy()
    sand.name = 'Settled quartz | stone bases'
    tree = sand.node_tree
    shader = tree.nodes['Principled BSDF']
    shader.location.x += 620
    tree.get_output_node('CYCLES').location.x = shader.location.x + 300
    colour, normal = shader.inputs['Base Color'], shader.inputs['Normal']
    layer = tree.nodes.new('ShaderNodeGroup')
    layer.name = layer.label = 'Settled quartz'
    layer.node_tree = source.node_tree if source is not None else grains()
    if source is not None:
        # Slider values belong to the artist's node instance, not its group.
        for key in ('Grit', 'Contact'):
            layer.inputs[key].default_value = source.inputs[key].default_value
    layer.location, layer.width = (0, 330), 215
    if colour.is_linked:
        tree.links.new(colour.links[0].from_socket, layer.inputs['Sand'])
    else:
        layer.inputs['Sand'].default_value = colour.default_value
    bump = tree.nodes.new('ShaderNodeBump')
    bump.label = 'Grit on the slope'
    bump.location = (316, 12)
    bump.inputs['Distance'].default_value = .009
    bump.inputs['Strength'].default_value = .66
    if normal.is_linked:
        tree.links.new(normal.links[0].from_socket, bump.inputs['Normal'])
    tree.links.new(layer.outputs['Height'], bump.inputs['Height'])
    tree.links.new(bump.outputs[0], normal)
    tree.links.new(layer.outputs['Colour'], colour)
    tree.nodes.active = layer
    return sand


def grains():
    tools = run_path(str(Path(__file__).with_name('stone_shader.py')))
    node, connect, math = (tools[k] for k in ('node', 'connect', 'math'))
    t = bpy.data.node_groups.new('Settled quartz', 'ShaderNodeTree')
    t.interface.new_socket(name='Sand', in_out='INPUT', socket_type='NodeSocketColor')
    for label, amount in [('Grit', .74), ('Contact', .8)]:
        knob = t.interface.new_socket(name=label, in_out='INPUT', socket_type='NodeSocketFloat')
        knob.default_value, knob.min_value, knob.max_value = amount, 0., 1.
    for label, kind in [('Colour', 'Color'), ('Height', 'Float')]:
        t.interface.new_socket(name=label, in_out='OUTPUT', socket_type='NodeSocket'+kind)
    knobs = node(t, 'NodeGroupInput', 'Bank controls', 35, 510).outputs
    out = node(t, 'NodeGroupOutput', 'Quartz', 1360, 290)
    pos = node(t, 'NewGeometry', 'World metres', -1410, 240).outputs['Position']
    z = tools['components'](t, 'Height above sand', -1150, -430, pos)[2]
    fade = connect(t, node(t, 'MapRange', 'Fade at the foot', -895, -430), z, .001, .018, 0., 1.)
    chips = node(t, 'TexVoronoi', 'Coarse quartz', -1150, 570, 190)
    chips.voronoi_dimensions = '2D'
    chips.inputs['Scale'].default_value = 40.
    distance = connect(t, chips, pos)
    flecks = node(t, 'TexNoise', 'Broken grain edges', -1150, 1050)
    flecks.inputs['Scale'].default_value = 78.
    flecks.inputs['Detail'].default_value = 1.5
    broken = math(t, 'MULTIPLY_ADD', 'Rough grains', -865, 933, connect(t, flecks, pos), .39, distance)
    profile = connect(t, node(t, 'MapRange', 'Grain profile', -865, 570), broken, .29, .55, 1., 0.)
    noise = node(t, 'TexNoise', 'Uneven deposits', -1150, 35)
    noise.inputs['Scale'].default_value = 10.
    noise.inputs['Detail'].default_value = 2.
    patches = connect(t, node(t, 'MapRange', 'Loose pockets', -865, 75),
                      connect(t, noise, pos), .39, .62, 0., 1.)
    deposit = math(t, 'MULTIPLY', 'Only raised sand', -580, 40, patches, fade)
    grit = math(t, 'MULTIPLY', 'Scattered grains', -310, 294, profile, deposit)
    weight = math(t, 'MULTIPLY', 'Grain strength', 311, 300, grit, knobs['Grit'])
    t.links.new(weight, out.inputs['Height'])
    tone = tools['ramp'](t, 'Feldspar and quartz', -465, 837, chips.outputs['Color'], [
        (.14, (.068, .059, .048)), (.41, (.31, .26, .21)), (.65, (1.28, 1.2, 1.11)),
        (.84, (1.54, 1.49, 1.4))])
    mix = node(t, 'MixRGB', 'Mineral flecks', 615, 442)
    mix.blend_type = 'MULTIPLY'
    colour = connect(t, mix, weight, knobs['Sand'], tone)
    ao = node(t, 'AmbientOcclusion', 'Under ledges', 312, -340)
    ao.samples = 6
    ao.inputs['Distance'].default_value = .073
    occlusion = math(t, 'MULTIPLY', 'Contact strength', 320, -10, fade, knobs['Contact'])
    shade = node(t, 'MixRGB', 'Sheltered quartz', 968, 305)
    shade.blend_type = 'MULTIPLY'
    t.links.new(connect(t, shade, occlusion, colour, ao.outputs['AO']), out.inputs['Colour'])
    return t
