"""Fit the bark maps and seat whole flowers above the cherry limbs."""
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def wrap(obj, sides, phase):
    mesh = obj.data
    uv = mesh.uv_layers.get("Bark") or mesh.uv_layers.new(name="Bark")
    rings = [mesh.vertices[i:i+sides] for i in range(0, len(mesh.vertices), sides)]
    centers = [sum((v.co for v in ring), Vector()) / sides for ring in rings]
    length = [0.]
    for a, b in zip(centers, centers[1:]):
        length.append(length[-1] + (b-a).length)
    # Start on the underside. Follow the centerline through bends and taper
    # the markings toward the tip without collapsing the UVs at each joint.
    for face in mesh.polygons:
        side = (face.index - sides//4) % sides
        for loop, offset in zip(face.loop_indices, (0, 1, 1, 0)):
            ring = mesh.loops[loop].vertex_index // sides
            u = (side+offset)/sides
            uv.data[loop].uv = (.44 + .26*(u-.5), length[ring]/5 + phase)


def finish(branch, blooms, flowers, bark):
    vertices, faces = [], []
    for obj in branch.objects:
        if not obj.name.startswith('Cherry | limb'):
            continue
        start = len(vertices)
        vertices.extend(v.co.copy() for v in obj.data.vertices)
        faces.extend(tuple(start+i for i in p.vertices) for p in obj.data.polygons)
    wood = BVHTree.FromPolygons(vertices, faces)
    for spur, first, last in flowers:
        petals = blooms.data.vertices[first:last]
        lift = 0.
        for v in petals:
            x, y, z = v.co
            hit = wood.ray_cast((x, y, z+1), (0, 0, -1), 1.015)[0]
            if hit is not None:
                lift = max(lift, hit.z + .015 - z)
        for v in petals:
            v.co.z += lift
        # The three stem rings run from the fixed attachment to the flower.
        for i, v in enumerate(spur.data.vertices):
            v.co.z += (i//5)*.5*lift
        spur.data.update()
    blooms.data.update()
    texture(branch, bark)


def texture(branch, bark):
    # At 100 px/m, use a strip of the tile so individual ridges survive
    # downsampling. Stagger the pattern where the limbs meet.
    for obj in branch.objects:
        if obj.name.startswith('Cherry | limb'):
            wrap(obj, 10, int(obj.name.split()[-1]) * .37)
        elif obj.name.startswith('Spur'):
            wrap(obj, 5, obj.data.vertices[0].co.x)
    tree = bark.node_tree
    stain = next(n for n in tree.nodes if n.label == 'Wood stain')
    stain.inputs[2].default_value = (.42, .28, .21, 1)
    contrast = tree.nodes.new('ShaderNodeVectorMath')
    contrast.operation = 'MULTIPLY_ADD'
    contrast.label = 'Bark contrast around warm midtone'
    contrast.location = (-990, 460)
    contrast.inputs[1].default_value = (2.1,)*3
    contrast.inputs[2].default_value = tuple(-1.1*c for c in (.175, .118, .082))
    for tex in [n for n in tree.nodes if n.type == 'TEX_IMAGE']:
        tex.projection = 'FLAT'
        if tex.inputs['Vector'].is_linked:
            tree.links.remove(tex.inputs['Vector'].links[0])  # active Bark UV
        if tex.label == 'Diffuse':
            tree.links.new(tex.outputs['Color'], contrast.inputs[0])
            tree.links.new(contrast.outputs[0], stain.inputs[1])
        if tex.label == 'nor_gl':
            normal = next((n for n in tree.nodes if n.type == 'NORMAL_MAP'), None)
            normal = normal or tree.nodes.new('ShaderNodeNormalMap')
            normal.location = (-460, -310)
            normal.inputs['Strength'].default_value = 1.3
            tree.links.new(tex.outputs['Color'], normal.inputs['Color'])
            tree.links.new(normal.outputs['Normal'], tree.nodes['Principled BSDF'].inputs['Normal'])
