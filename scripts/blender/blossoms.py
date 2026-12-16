"""Linked blossom meshes. Work in flower radii, with the calyx below the origin."""
from math import cos, exp, pi, sin, tau
from random import Random

import bpy
from mathutils import Vector


class Flower:
    def __init__(self, seed):
        self.random = Random(seed)
        self.verts, self.faces, self.indices, self.uv = [], [], [], []

    def patch(self, rows, columns, position, index, wrap=False):
        """Longitudinal U runs from the base to the tip of each part."""
        start = len(self.verts)
        for i in range(rows+1):
            t = i / rows
            for j in range(columns + int(not wrap)):
                u = j / columns
                p = position(t, u)
                self.verts.append(p)
                self.uv.append((t, u))
                if i and (j or wrap):
                    k = len(self.verts)-1
                    prev = k-1 if j else k+columns-1
                    stride = columns + int(not wrap)
                    if wrap:
                        self.faces.append((prev-stride, k-stride, k, prev))
                    else:
                        self.faces.append((prev-stride, prev, k, k-stride))
                    self.indices.append(index)
        if wrap:
            for k, step in ((start+columns-1, -1), (start+rows*columns, 1)):
                self.faces.append(tuple(k+i*step for i in range(columns)))
                self.indices.append(index)

    def oval(self, centre, radii, index, sides=8):
        def spot(t, u):
            angle = (t-.5)*pi*.89
            return centre + Vector((radii[0]*cos(angle)*cos(tau*u),
                                    radii[1]*cos(angle)*sin(tau*u), radii[2]*sin(angle)))
        self.patch(4, sides, spot, index, True)

    def petal(self):
        """One flexible blade. Its local X follows the midrib."""
        vary = self.random.uniform
        # The two shoulders seldom develop equally. Narrow the base, then
        # allow one lobe to unfurl distinctly further than its neighbour.
        shoulders = vary(.421, .48)
        offset = vary(-.078, .071)
        catch = vary(.058, .133)
        split = vary(-.12, .12)
        skew = vary(-.069, .074)
        margin = vary(-.038, .054)
        turn = vary(-.161, .111)
        roll = vary(.079, .123)
        curl = vary(.064, .131)
        phase, drift = vary(0, tau), vary(-.56, .53)
        pleat = vary(.008, .016)
        neck = vary(.445, .561)
        hinge = vary(.225, .527) * self.random.choice((-1, 1))
        kick = vary(-.107, .087)
        fold_at, crimp = vary(.53, .895), vary(-.068, .081)

        def blade(t, u):
            v = 2*u-1
            arc = .5 - .5*cos(pi*(.048+.932*t))
            s = sin(pi*arc)
            width = s**.505 * (neck+(1.46-neck)*arc)
            f = v*width
            ripple = sin(13*arc+phase+v) + .47*sin(24*arc-1.2*phase+2*v)
            x = -.024 + .955*arc + margin*f*arc
            x -= catch * exp(-57*(f-split)**2)*arc**5
            x += (.013*sin(f*9+phase)+.008*sin(f*16-phase))*arc**3
            y = f*shoulders*(1+skew*v+.034*ripple*v**4) + offset*arc**1.72
            # A rolled edge, a shallow central channel and a few radiating
            # creases. The largely flat outer third lets light pass through.
            folds = v*(8.4+3.6*arc) + drift*(arc-.5) + phase
            z = (-.048 + .106*(1-exp(-12*arc)) + .039*s + turn*arc**3
                 + (curl*v*v+roll*v)*s**.67 + .022*ripple*v**5*s
                 + pleat*(sin(folds)+.42*sin(1.82*folds+.7))*s**.52
                 + (.032*sin(6.7*f+phase)+.018*sin(13*f+drift))*arc**3
                 + .021*exp(-50*(f-split)**2)*arc**3)
            # A lip often turns back on just one side of the notch. The
            # second, much shorter crease catches grazing light on the rim.
            ledge = exp(-24*(f-hinge+.15*(1-arc))**2) * arc**4
            z += kick*ledge + .014*sin(19*f+phase)*arc**6
            rim = exp(-53*(arc-fold_at)**2) * v**6
            z += rim*crimp*(.66+.48*v)
            y -= rim*crimp*.225*v
            return x, y, z
        self.patch(26, 22, blade, 0)

    def throat(self, spread):
        """Tiny petal feet around the rim of a wine-coloured floral cup."""
        vary = self.random.uniform

        def cup(t, u):
            a = tau*u
            r = (.035+.131*sin(t*1.72)**1.37) * (1+.064*sin(5*a))
            return r*cos(a), r*sin(a), -.269+.306*t
        self.patch(7, 15, cup, 4, True)
        for n in range(5):
            angle = n*tau/5 + .31 + vary(-.11, .11)
            length = vary(.222, .309)
            tip = vary(-.122, -.044)

            def sepal(t, u):
                v = 2*u-1
                a = angle + .649*v*(1-.973*t**1.24) + .102*t*t
                # Bury the base in the cup, leaving just the tip free.
                radius = .061+(length-.061)*t
                z = -.174 + .086*sin(pi*t) + (tip+.174)*t
                z += .039*v*v*sin(pi*t) + .012*sin(a*7+t*4)*t
                return radius*cos(a), radius*sin(a), z
            self.patch(6, 6, sepal, 4)
        self.oval(Vector((0, 0, .031)), (.147, .147, .029), 1, 13)

        # The filaments emerge from two staggered rings, splaying outward
        # at different rates. The pair of pollen sacs tips with the stalk.
        for n in range(25):
            a = n*2.399963 + vary(-.083, .083)
            axis = Vector((cos(a), sin(a), 0))
            across = Vector((-sin(a), cos(a), 0))
            start = vary(.032, .052) if n < 9 else vary(.061, .095)
            reach = (vary(.104, .202) if n < 9 else vary(.201, .373))*spread
            h = vary(.261, .427) + (.025 if n >= 9 else -.024)
            lean, bend = vary(-.057, .057), vary(-.009, .034)
            radius = vary(.0049, .0076)

            def spine(t):
                d = start + (reach-start)*t**1.25 - bend*sin(pi*t)
                return axis*d + across*(lean*t**2) + Vector((0, 0, .044+h*t))

            def filament(t, u):
                r = radius*(1.28-.64*t)
                return spine(t) + Vector((r*cos(tau*u), r*sin(tau*u), 0))
            self.patch(6, 5, filament, 2, True)
            tip = spine(1)
            swing = a+vary(-1.04, 1.04)
            roll = vary(-.88, .81)
            tangent = Vector((-sin(swing)*cos(roll), cos(swing)*cos(roll), sin(roll)))
            normal = Vector((cos(swing), sin(swing), 0))
            up = tangent.cross(normal)
            size = vary(.016, .027)

            def anther(t, u):
                b = (t-.5)*pi*.94
                # A shallow groove divides the lobes along the long axis.
                w = .512+.179*cos(2*tau*u)
                section = normal*(w*cos(tau*u)) + up*(.52*sin(tau*u) - .215*cos(2*tau*u))
                lobes = (.99 + .097*sin(5*tau*u + 3*b + a))*cos(b)**.8
                return tip + size*(tangent*(1.21*sin(b)) + section*lobes + up*(.243*sin(b)**2))
            self.patch(6, 10, anther, 3, True)

        bend = vary(-.046, .044)
        height = vary(.41, .51)

        def style(t, u):
            r = .0157-.008*t
            return (bend*t*t + r*cos(tau*u), .022*t + r*sin(tau*u), .038+height*t)
        self.patch(5, 7, style, 5, True)
        self.oval(Vector((bend, .022, height+.04)), (.023, .027, .015), 5)

    def bud(self, opening):
        """Close the seams of a pink bud with overlapping, still furled petals."""
        vary = self.random.uniform
        self.oval(Vector((0, 0, .258)), (.426, .426, .751), 0, 12)
        for n in range(5):
            phi = n*tau/5 + vary(-.055, .055)
            lip = vary(.006, .116)
            sweep = vary(.23, .42)

            def roll(t, u):
                v = 2*u-1
                angle = phi - v*(.803-.195*t**5) + sweep*t
                edge = .073*v - .022*cos(5*angle + t)
                radius = (.532+.131*t+edge)*sin(pi*t)**.78 + .222*(1-t)**3
                radius += (.061+opening+.034*v*v)*t**5
                z = -.87*cos(pi*t) + .156 + (lip-.086*v*v+.039*sin(angle*4))*t**4
                return radius*cos(angle), radius*sin(angle), z
            self.patch(14, 8, roll, 0)
        # A fluted, tapered cup opens into five narrow points. Red scales
        # stay visible even when the bud is viewed across the stem.
        self.oval(Vector((0, 0, -.738)), (.355, .355, .395), 4, 10)
        for n in range(5):
            height = vary(.753, 1.069)

            def sepal(t, u):
                v = 2*u-1
                a = n*tau/5 - v*.867*(1-.984*t**1.87) + .137*t
                r = .059 + .617*sin(t*1.58) + .019*v*v*sin(t*pi)
                z = -1.087+height*t - .046*sin(pi*t)
                return r*cos(a), r*sin(a), z
            self.patch(8, 6, sepal, 4)

    def scales(self):
        """Small, overlapping scales around the foot of a flower spray."""
        for n in range(8):
            a = 2.399963*n
            length = self.random.uniform(1.02, 1.9)
            reach = self.random.uniform(.61, .983)
            turn = self.random.uniform(-.25, .385)

            def scale(t, u):
                v = 2*u-1
                phi = a + .757*v*(1-.971*t**1.76) + turn*t**2
                radius = .237 + reach*sin(2.84*t)**.723 + .089*v*v*t
                z = -.47 + length*t + .124*sin(pi*t)*(v+.47) - .142*v*v*t
                return radius*cos(phi), radius*sin(phi), z
            self.patch(9, 6, scale, 0)

    def mesh(self, name, materials):
        data = bpy.data.meshes.new(name)
        data.from_pydata(self.verts, [], self.faces)
        for m in materials:
            data.materials.append(m)
        data.polygons.foreach_set('material_index', self.indices)
        uv = data.uv_layers.new(name='Petal')
        for loop in data.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]
        data.shade_smooth()
        data.update()
        return data


def library(materials, scale_material):
    """Reusable parts for both cameras. Each blossom gets its own arrangement."""
    blades, hearts, buds = [], [], []
    for i in range(18):
        form = Flower(7124+i)
        form.petal()
        blades.append(form.mesh('Somei | petal %02d' % i, materials[:1]))
    for i, spread in enumerate((1.06, .958, .842, .695)):
        form = Flower(175+i)
        form.throat(spread)
        hearts.append(form.mesh('Somei | heart %02d' % i, materials))
    for i, opening in enumerate((.024, .067, .117, .171)):
        form = Flower(123+i)
        form.bud(opening)
        buds.append(form.mesh('Somei | bud %02d' % i, materials))
    scales = Flower(4821)
    scales.scales()
    return blades, hearts, buds, scales.mesh('Cherry | scales', [scale_material])
