"""Fit the bark maps and seat whole flowers above the cherry limbs."""
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def wrap(obj, sides):
    mesh = obj.data
    uv = mesh.uv_layers.new(name="Bark")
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
            uv.data[loop].uv = ((side+offset)/sides, length[ring]/2.45)
    return centers


def finish(branch, blooms, flowers, bark):
    vertices, faces = [], []
    for obj in branch.objects:
        if not obj.name.startswith('Cherry | limb'):
            continue
        wrap(obj, 10)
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
        wrap(spur, 5)
    blooms.data.update()

    tree = bark.node_tree
    for tex in [n for n in tree.nodes if n.type == 'TEX_IMAGE']:
        tex.projection = 'FLAT'
        tree.links.remove(tex.inputs['Vector'].links[0])  # active Bark UV
        if tex.label == 'nor_gl':
            normal = tree.nodes.new('ShaderNodeNormalMap')
            normal.location = (-460, -310)
            normal.inputs['Strength'].default_value = .85
            tree.links.new(tex.outputs['Color'], normal.inputs['Color'])
            tree.links.new(normal.outputs['Normal'], tree.nodes['Principled BSDF'].inputs['Normal'])
