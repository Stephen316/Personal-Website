"""Blender 5.2 • build the editable garden from the web layout and packed scans."""
from pathlib import Path
import json
from runpy import run_path
from math import sin, cos, pi, tau, sqrt, radians
from random import Random

import bpy
import bmesh
import numpy as np
from mathutils import Vector, Matrix, noise

root = Path.cwd()
work = root / "build/garden"
dest = root / "design/garden"
dest.mkdir(exist_ok=True, parents=True)
layout = json.loads((work / "layout.json").read_text())
rng = Random(1071)
uni = rng.uniform
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.name = "Harcourt | Quartz and water"
scene.render.engine = "CYCLES"
scene.cycles.samples = 48
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = True
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.frame_start, scene.frame_end = 1, 2
scene.timeline_markers.new("Sun • 10 am", frame=1)
scene.timeline_markers.new("Lantern • dusk", frame=2)

def xy(x,y,z=0):
    return Vector(((x-720)/100, (450-y)/100, z))

def collection(name,parent=None):
    c = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c

rig = collection("00 | Orthographic rig")
garden = collection("01 | Three stones")
bank = collection("02 | Moss and shoreline")
spring = collection("03 | Sakura and lantern")
bed = collection("04 | Quartz receiver")
layers = {}

def layer(name,parent,x,y,w,h,px):
    c = collection(name,parent)
    layers[name] = dict(center=[x,y],size=[w,h],pixels=px)
    return c

def obj(name,data,c,pos=(0,0,0)):
    o = bpy.data.objects.new(name,data)
    c.objects.link(o)
    o.location = pos
    return o

def mesh(name,c,verts,faces,mats,indices=None,smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    for m in mats:
        data.materials.append(m)
    if indices is not None:
        data.polygons.foreach_set('material_index',np.asarray(indices,dtype=np.int32))
    if smooth:
        data.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
    data.update()
    return obj(name,data,c)

def camera(name,pos,w):
    d = bpy.data.cameras.new(name)
    d.type, d.ortho_scale, d.sensor_fit = 'ORTHO',w,'HORIZONTAL'
    o = obj(name,d,rig,pos)
    o.lock_rotation = o.lock_location = o.lock_scale = (True,)*3
    return o

scene.camera = camera("Hero | 100 px per metre",(0,0,16),14.4)
camera("Bank | 100 px per metre",xy(720,1160,16),14.4)
def keys(target,prop,day,night):
    for frame,value in enumerate([day,night],1):
        setattr(target,prop,value)
        target.keyframe_insert(data_path=prop,frame=frame)

def light(name,kind,p,color,day,night,ray):
    d = bpy.data.lights.new(name,kind)
    d.color = color
    keys(d,"energy",day,night)
    o = obj(name,d,rig,p)
    o.rotation_euler = Vector(ray).to_track_quat('-Z','Y').to_euler()
    return d

sun = light("Day | broad sun","SUN",(-4,5,8),(1,.894,.736),5,0,(.288,-.526,-.8))
sun.angle = radians(6.4)
lamp = light("Night | amber through paper","AREA",xy(1296,302,.87),(1,.414,.115),0,100,(-.58,.08,-.85))
lamp.shape, lamp.size = 'DISK',.76
uplight=light("Night | light through crown","AREA",xy(1296,302,1.26),(1,.355,.105),0,58,(0,0,1))
uplight.shape, uplight.size='DISK',.67
world = scene.world = bpy.data.worlds.new("Sky | soft daylight to blue hour")
world.use_nodes = True
sky = world.node_tree.nodes.get('Background')
keys(sky.inputs[0],"default_value",(.56,.74,1,1),(.35,.52,.86,1))
keys(sky.inputs[1],"default_value",.45,.36)

def material(name,col,rough=.8,metal=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*col,1)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    p.location=(0,0)
    for k,v in [('Base Color',(*col,1)),('Roughness',rough),('Metallic',metal)]:
        p.inputs[k].default_value=v
    return m

def node(m,kind,title,x,y):
    n = m.node_tree.nodes.new('ShaderNode'+kind)
    n.label,n.location = title,(x,y)
    return n

def link(m,a,b):
    m.node_tree.links.new(a,b)

def bsdf(m):
    return m.node_tree.nodes.get('Principled BSDF').inputs

def grain(m,scale,low,high,depth):
    n = node(m,'TexNoise','Weathering',-810,0)
    n.inputs['Scale'].default_value=scale
    n.inputs['Detail'].default_value=4
    ramp=node(m,'ValToRGB','Mineral variation',-550,125)
    for e,p,col in zip(ramp.color_ramp.elements,[.25,.75],[low,high]):
        e.position,e.color=p,(*col,1)
    link(m,n.outputs[0],ramp.inputs[0])
    link(m,ramp.outputs[0],bsdf(m)['Base Color'])
    bump=node(m,'Bump','Surface grain',-300,-230)
    bump.inputs['Distance'].default_value=depth
    bump.inputs['Strength'].default_value=.36
    link(m,n.outputs[0],bump.inputs['Height'])
    link(m,bump.outputs[0],bsdf(m)['Normal'])

quartz=material("Pale quartz | shadow receiver",(.79,.71,.56))
grain(quartz,1600,(.64,.54,.39),(.96,.88,.72),.003)
# Keep the quartz level under the planted apron. Turn it down only
# beneath the submerged gravel so it cannot clip through the wet course.
receiver,quads=[],[]
for x in range(-480,1921,8):
    edge=layout['water'][min(1700,max(0,x+120))]
    for j,(y,z) in enumerate([(-350,0),(edge-16,0),(edge+9,-.08),(1940,-.55)]):
        k=len(receiver)
        receiver.append(xy(x,y,z))
        if x>-480 and j: quads.append((k-5,k-4,k,k-1))
ground = mesh("Quartz sand \u2022 Z = 0",bed,receiver,quads,[quartz],smooth=False)
clay=material("Study | unglazed grey",(.36,.36,.36))
clay.use_fake_user=True
rock=material("Schist | lichen, granite, scanned relief",(.21,.23,.25))
src=root/'build/rock'
def texture(path,label,y,data=False):
    n=node(rock,'TexImage',label,-730,y)
    n.image=bpy.data.images.load(str(path),check_existing=True)
    if data: n.image.colorspace_settings.name='Non-Color'
    return n.outputs[0]

link(rock,texture(src/'Schist.jpg',"Cool mineral • CC0",400),bsdf(rock)['Base Color'])
nm=node(rock,'NormalMap','OpenGL relief',-310,-320)
nm.inputs['Strength'].default_value=.83
link(rock,texture(next(src.glob("textures/*nor_gl_8k*")),"Fine fissures",-340,True),nm.inputs["Color"])
speck=node(rock,'TexNoise','Quartz inclusions',-1030,-630)
speck.inputs['Scale'].default_value=138
speck.inputs['Detail'].default_value=6
speck.inputs['Roughness'].default_value=.69
micro=node(rock,'Bump','Crystalline grain',-249,-604)
micro.inputs['Strength'].default_value=.42
micro.inputs['Distance'].default_value=.007
link(rock,nm.outputs[0],micro.inputs['Normal'])
link(rock,speck.outputs[0],micro.inputs['Height'])
link(rock,micro.outputs[0],bsdf(rock)['Normal'])
link(rock,texture(next(src.glob("textures/*rough_8k*")),"Weathered roughness",30,True),bsdf(rock)['Roughness'])
mossmap=np.load(src/'moss.npy')
bpy.ops.import_scene.gltf(filepath=str(next(src.glob('*8k.gltf'))))
scans=sorted(bpy.context.selected_objects,key=lambda o:o.name)
greens=[material("Bryophyte | "+n,col) for n,col in [
    ('deep',(.035,.058,.009)),('olive',(.114,.162,.024)),('tips',(.244,.325,.045)),('gold',(.41,.405,.07))]]

class Fibres:
    def __init__(self):
        self.v,self.f,self.i=[],[],[]
    def tuft(self,p,length,tone,count):
        for _ in range(count):
            angle=uni(0,tau)
            d=Vector((cos(angle),sin(angle),0))
            b=p+d*length*uni(0,.62)
            w=Vector((-d.y,d.x,0))*length*uni(.044,.12)
            tip=b+length*(d*uni(.2,.82)+Vector((0,0,uni(.5,1.3))))
            k=len(self.v)
            self.v.extend([b-w,b+w,tip])
            self.f.append((k,k+1,k+2))
            self.i.append(min(3,max(0,tone+rng.choice([-1,0,0,0,1]))))
    def finish(self,c):
        if self.f:
            mesh("Velvet • spore tips",c,self.v,self.f,greens,self.i,False)

def stone(name,idx,turn,x,y,w,px,group):
    data=scans[idx].data.copy()
    data.name=name+' • scan '+str(idx)
    data.materials.clear()
    data.materials.append(rock)
    data.transform(Matrix.Rotation(radians(-turn),4,'Z'))
    bm=bmesh.new()
    bm.from_mesh(data)
    z=[v.co.z for v in bm.verts]
    base=min(z)+.32*(max(z)-min(z))
    bmesh.ops.bisect_plane(bm,geom=list(bm.verts)+list(bm.edges)+list(bm.faces),
        plane_co=(0,0,base),plane_no=(0,0,1),clear_inner=True)
    bm.to_mesh(data)
    bm.free()
    coords=np.array([v.co[:] for v in data.vertices])
    extent=np.ptp(coords,axis=0)
    mid=(coords.max(0)+coords.min(0))/2
    scale=(w-.75)/100/extent[0]
    h=round((w-.75)*extent[1]/extent[0]+1,3)
    c=layer(name,group,x,y,w,h,px)
    data.transform(Matrix.Scale(scale,4) @ Matrix.Translation((-mid[0],-mid[1],-base)))
    o=obj(name,data,c,xy(x,y))
    o["scan_index"],o["screen_degrees"],o["burial_fraction"]=idx,turn,.32
    # Short blades root in scanned lichen, with extra tufts on moist low edges.
    fibres=Fibres()
    uv=data.uv_layers.active.data
    for face in data.polygons:
        if face.normal.z<-.15: continue
        u,v=uv[face.loop_start].uv
        cover=float(mossmap[int((1-v)*2048)%2048,int(u*2048)%2048])
        near=face.center.z < extent[2]*scale*.18
        wet=.64 if group==bank and near else .04 if near else 0
        if rng.random() < wet+cover**2*(.49 if group==bank else .22):
            fibres.tuft(face.center+o.location,uni(.009,.027)*min(1,w/160),rng.choice([0,1,1,2]),7)
    fibres.finish(c)

stone('stone-1',3,144,1071,472,271,800,garden)
stone('stone-2',0,106,847,526,166,520,garden)
stone('pebble',2,-105,942,643,71,280,garden)
# Suhama, Kyoto Sento Imperial Palace. The beach slopes away from
# the quartz, with two clipped shoulders and a shorter returning tongue.
rng=Random(471)
noise.seed_set(471)
uni=rng.uniform
for o in scans: bpy.data.objects.remove(o,do_unlink=True)

def fb(x,y):
    return noise.noise_vector((x,y,1.3),noise_basis='PERLIN_NEW').x

def water(x):
    return layout['water'][min(1700,max(0,round(x)+120))]

def beach(x):
    return water(x)-70-11*cos(x/235)-6*sin(x/128)+6*fb(x/65,3)+2.5*fb(x/15,8)

def slope(x,y):
    return .008+(water(x)-y)*.00115

grit=material('Suhama | fine gravel between stones',(.089,.075,.062))
grain(grit,375,(.009,.008,.007),(.097,.082,.062),.016)
moss=material('Sugi-goke | clipped growing tips',(.078,.105,.034))
grain(moss,12,(.013,.028,.009),(.20,.214,.057),.013)
hue=moss.node_tree.nodes.get('Color Ramp').color_ramp
hue.elements.new(.42).color=(.043,.068,.018,1)
hue.elements.new(.58).color=(.098,.131,.034,1)
# These are the original planting envelopes used for laying out the
# larger stones. Replace the guides with crevice growth after settling.
# Keep the layout independent of padding in the final transparent crops.
guides = [(720,1210,1488,262), (164,1175,656,148),
          (1341,1183,562,168), (1070,1137,290,104)]
for j,name in enumerate(['shoreline','moss-west','moss-east','moss-middle']):
    x,y,w,h=guides[j]
    c=layer(name,bank,x,y,w,h,2*w)
    v,f=[],[]
    fibres=Fibres()
    nx,ny=int(w),94
    for a in range(nx+1):
        u=2*a/nx-1
        X=x+w*u*.5
        if not j:
            lo=beach(X)+1.4*fb(X/8,9)+uni(-.8,.8)
            hi=water(X)+36+1.6*fb(X/7,8)
        else:
            # Taper the groundcover into the back course. Keep the centre
            # clear so the raked quartz can run right down to the stones.
            width=[0,68,64,28][j]*max(0,1-u*u)**.77
            width*=1+.17*sin(X/70+j)+.09*fb(X/38,j)
            hi=beach(X)+4+1.8*fb(X/8,2)
            lo=hi-width-2*fb(X/14,6)
        for b in range(ny+1):
            t=b/ny
            Y=lo+max(.2,hi-lo)*t
            if j:
                hummock=.035*fb(X/33,Y/28)+.019*fb(X/14,Y/12)+.008*fb(X/4,Y/5)
                z=(.082+min(1,width/65)*.09+hummock)*sin(pi*t)**.54+.068*t
                z*=min(1,width/12)
            else:
                z=slope(X,Y)*min(1,t*21)+uni(-.006,.004)
            p=xy(X,Y,z)
            k=len(v)
            v.append(p)
            if a and b: f.append((k-ny-2,k-ny-1,k,k-1))
            if j and rng.random()<.30+.1*fb(X/11,Y/13):
                fibres.tuft(p,uni(.009,.029),int(max(0,min(2,.97+21*hummock))),rng.randint(3,6))
    mesh(name+" | graded surface",c,v,f,[moss if j else grit])
    fibres.finish(c)

# A thin course of angular chips fills interstices under the larger stones.
# Use disconnected editable islands so the bed needs only one draw.
chips=Random(621)
v,f,ids=[],[],[]
grains=[material('Gravel | '+str(i),col) for i,col in enumerate([
    (.037,.034,.03),(.084,.077,.064),(.107,.102,.099),(.147,.131,.109),(.055,.058,.056)])]
for _ in range(18800):
    x=chips.uniform(-22,1462)
    y=chips.uniform(beach(x)+1,water(x)+22)
    center=xy(x,y,slope(x,y)+.0004)
    d=chips.uniform(.004,.021)
    angle=chips.uniform(0,tau)
    idx=chips.randrange(len(grains))
    k=len(v)
    for j in range(6):
        a=angle+j*tau/6
        v.append(center+Vector((cos(a),sin(a),chips.uniform(-.32,.12)))*d*chips.uniform(.72,1.28))
    v.append(center+Vector((d*.12,-d*.14,d*chips.uniform(.28,.65))))
    for j in range(6):
        f.append((k+j,k+(j+1)%6,k+6))
        ids.append(idx)
mesh("Shingle | crushed fines",bpy.data.collections['shoreline'],v,f,grains,ids)

# The linked forms each use their own UVs on the packed schist photograph.
for name,base in [('Silt',(.153,.132,.11)),('Gneiss',(.088,.08,.066)),
                  ('Ash',(.26,.244,.21)),('Basalt',(.049,.052,.05)),
                  ('Dove',(.133,.14,.139)),('Feldspar',(.315,.294,.254)),
                  ('Andesite',(.079,.088,.096)),('Chert',(.172,.147,.122))]:
    for wet in (False,True):
        col=np.array(base)*(.43 if wet else 1)
        m=material('Suhama | '+name+(' / wet' if wet else ' / honed'),col,.405 if wet else .78)
        bsdf(m)['Specular IOR Level'].default_value=.31 if wet else .23
        tc=node(m,'TexCoord','Local rock axes',-1690,300)
        stretch=node(m,'VectorMath','Oblique bedding',-1450,300)
        stretch.operation='MULTIPLY'
        stretch.inputs[1].default_value=(.24,.39 if name in ['Ash','Basalt'] else 1.15,.42)
        link(m,tc.outputs['Generated'],stretch.inputs[0])
        scan=node(m,'TexImage','Schist inclusions',-1220,390)
        scan.image=bpy.data.images['Schist.jpg']
        scan.projection='FLAT'
        link(m,tc.outputs['UV'],scan.inputs[0])
        ore=node(m,'ValToRGB','Stone and matrix',-856,402)
        for e,p,g in zip(ore.color_ramp.elements,[.021,.113],[.22,2.1]):
            e.position,e.color=p,(*np.minimum(.86,g*col),1)
        link(m,scan.outputs[0],ore.inputs[0])
        veins=node(m,'TexNoise','Quartz vein fracture',-1130,-185)
        veins.inputs['Scale'].default_value=3.1
        veins.inputs['Detail'].default_value=5
        veins.inputs['Distortion'].default_value=.28
        link(m,stretch.outputs[0],veins.inputs[0])
        seam=node(m,'ValToRGB','Vein width',-860,-135)
        seam.color_ramp.elements[0].position=.561
        seam.color_ramp.elements[1].position=.589
        seam.color_ramp.elements[1].color=(0,0,0,1)
        g=.21 if name in ['Gneiss','Andesite','Chert'] else .046
        seam.color_ramp.elements.new(.575).color=(g,g,g,1)
        link(m,veins.outputs[0],seam.inputs[0])
        mix=node(m,'MixRGB','Fine quartz',-392,357)
        mix.inputs[2].default_value=(.44,.39,.33,1)
        link(m,ore.outputs[0],mix.inputs[1])
        link(m,seam.outputs[0],mix.inputs[0])
        link(m,mix.outputs[0],bsdf(m)['Base Color'])
        relief=node(m,'Bump','Pits and mineral grain',-373,-203)
        relief.inputs['Strength'].default_value=.48
        relief.inputs['Distance'].default_value=.0024
        link(m,scan.outputs[0],relief.inputs['Height'])
        link(m,relief.outputs[0],bsdf(m)['Normal'])

for i in range(48):
    data=bpy.data.meshes.new('Beach | worn form %02d'%i)
    bm=bmesh.new()
    bmesh.ops.create_icosphere(bm,subdivisions=3,radius=1)
    power=uni(.59,1.13)
    # A fractured shoulder, then water erosion at two spatial frequencies.
    axis=Vector((uni(-1,1),uni(-1,1),uni(-.5,.7))).normalized()
    cut=uni(.27,.49)
    shear=uni(-.22,.22)
    for vert in bm.verts:
        a,b,d=vert.co
        swell=.5+.103*fb(a*1.6+i*7,b*1.3+d*.49)+.041*fb(a*4,b*4+i)
        p=Vector([np.copysign(abs(q)**power,q) for q in (a,b,d)])*swell
        p.x+=shear*b*(.6+a)
        p-=axis*max(0,p.dot(axis)-cut)*.90
        vert.co=p
    bm.to_mesh(data)
    bm.free()
    data.shade_smooth()
    data.materials.append(bpy.data.materials['Suhama | Silt / honed'])

for i in range(6):
    x,y,w,h=layout['pieces'][4+i]
    layer('shore-pebbles-'+'abcdef'[i],bank,x,y,w,h,3*w)
shore = run_path(str(root/'scripts/blender/shore_stones.py'))
shore['lay_stones'](layers,layout['water'])

# Preserve the original hero's blossom placement across bank revisions.
# Advance MT19937 to the first drawing of the original flowering bough.
rng=Random(1071)
rng.getrandbits(32*5316918)
uni=rng.uniform

def tube(c,name,points,radii,m,res=10,guide=(0,0,1)):
    v,f=[],[]
    for i,p in enumerate(points):
        tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        axis=tangent.cross(Vector(guide))
        if axis.length<.01: axis=Vector((1,0,0))
        axis.normalize()
        other=tangent.cross(axis)
        for a in range(res):
            angle=tau*a/res
            v.append(p+(axis*cos(angle)+other*sin(angle))*radii[i])
            k=i*res+a
            l=i*res+(a+1)%res
            if i:f.append((k-res,l-res,l,k))
    return mesh(name,c,v,f,[m])

def lathe(name,profile,m,group=None,centre=None,segments=192):
    v,f=[],[]
    if centre is None: centre=origin
    for i,(r,z) in enumerate(profile):
        for a in range(segments):
            t=tau*a/segments
            v.append(centre+Vector((r*cos(t),r*sin(t),z)))
            k=i*segments+a
            l=i*segments+(a+1)%segments
            if i: f.append((k-segments,l-segments,l,k))
    return mesh(name,group or lantern,v,f,[m])

def rivet(group,centre,rise,radius):
    profile=[(radius*r,rise*z) for r,z in [(1,-.2),(1,0),(.93,.36),(.75,.72),(.45,.94),(.01,1)]]
    lathe('Peened brass pin',profile,brass,group,centre,32)

lantern=layer('lantern',spring,1296,302,135,135,468)
origin=xy(1296,302)
finishes=run_path(str(Path(__file__).with_name('lantern.py')))
brass,iron,black,gold,cane=finishes['fittings'](material,keys)
paper=material("Washi | mulberry paper",(.93,.8,.58))
skin=finishes['globe'](lantern,origin,mesh,tube,paper,cane,keys)
skin.keyframe_insert(data_path="visible_shadow",frame=1)
skin.visible_shadow=False
skin.keyframe_insert(data_path="visible_shadow",frame=2)
lathe("Crown | bronze seat",[(.21,1.161),(.235,1.185),(.244,1.199),(.244,1.205),
      (.239,1.211),(.218,1.22),(.205,1.215)],iron)
lathe("Cap | turned urushi",[(.219,1.19),(.226,1.212),(.225,1.221),(.217,1.232),
      (.205,1.241),(.197,1.243),(.18,1.243),(.172,1.239),(.166,1.243),
      (.154,1.246),(.14,1.246),(.001,1.246)],black)
for r,z,d in [(.23,1.217,.006),(.172,1.241,.0024)]:
    lathe("Rolled brass lip",[(r+d*cos(a*.1*pi),z+d*sin(a*.1*pi)) for a in range(21)],brass)
for i in range(3):
    t=tau*i/3+.21
    rivet(lantern,origin+Vector((.194*cos(t),.194*sin(t),1.242)),.005,.009)
lathe("Foot | lacquer",[(.001,.014),(.196,.014),(.22,.03),(.22,.07),(.184,.088)],black)
lathe("Foot | brass",[(.22,.024),(.225,.03),(.225,.046),(.22,.05)],brass)
day_mark=finishes['sunburst'](lantern,origin,mesh,gold)
night_mark=finishes['crescent'](lantern,origin,mesh,gold)
for prop in ('hide_render','hide_viewport'):
    keys(day_mark,prop,False,True)
    keys(night_mark,prop,True,False)

branch=layer('cherry',spring,1177,168,612,408,1392)
bark=material("Cherry | striated wood",(.11,.04,.019))
grain(bark,20,(.023,.008,.006),(.19,.084,.035),.025)
blush=[material('Somei | '+n,c) for n,c in [
    ('carmine',(.6,.045,.112)),('rose',(.92,.185,.32)),('silk',(1,.41,.53)),
    ('sakura',(1,.6,.65)),('porcelain',(1,.77,.73)),('pollen',(.98,.54,.07)),
    ('bud',(.46,.036,.091)),('ochre leaf',(.35,.155,.029))]]
for m in blush[:5]:
    color=m.diffuse_color[:3]
    grain(m,95,tuple(v*.66 for v in color),tuple(min(1,v*1.22) for v in color),.002)
    translucent=node(m,'BsdfTranslucent','Thin petals',100,235)
    translucent.inputs[0].default_value=m.diffuse_color
    mix=node(m,'MixShader','Back light',380,60)
    mix.inputs[0].default_value=.28
    output=m.node_tree.nodes.get('Material Output')
    output.location=(640,0)
    link(m,m.node_tree.nodes.get('Principled BSDF').outputs[0],mix.inputs[1])
    link(m,translucent.outputs[0],mix.inputs[2])
    link(m,mix.outputs[0],output.inputs[0])
v,f,mi=[],[],[]
petal_colours={}
def face(ids,t):
    f.append(ids)
    mi.append(t)
def bead(p,r,t):
    k=len(v)
    if t!=5:
        for i in range(9):
            a=pi*(i/8-.5)
            for j in range(10):
                b=tau*j/10
                v.append(p+Vector((cos(b)*cos(a),sin(b)*cos(a),sin(a)*1.25))*r)
                u=k+i*10+j
                w=k+i*10+(j+1)%10
                if i: face((u-10,w-10,w,u),t)
        return
    for offset in [(1,0,0),(0,1,0),(-1,0,0),(0,-1,0),(0,0,1.53),(0,0,-1.23)]:
        v.append(p+Vector(offset)*r)
    for i in range(4):
        face((k+i,k+(i+1)%4,k+4),t)
        face((k+(i+1)%4,k+i,k+5),t)
def flower(p,r):
    rot=Matrix.Rotation(uni(0,tau),3,'Z') @ Matrix.Rotation(uni(-1.16,1.16),3,'X')
    tone=rng.choice([2,2,3,3,3,4])
    for n in range(5):
        a=tau*n/5+uni(-.09,.09)
        mat=rot @ Matrix.Rotation(a,3,'Z')
        lift=uni(-.12,.4)
        scale=uni(.8,1.12)*r
        color=max(2,tone+rng.choice([-1,0,0,0]))
        for i in range(10):
            t=i/9
            for j in range(9):
                u=j/4-1
                width=.515*sin(pi*t*.998)**.62
                notch=.095*(1-abs(u))**6*t**6
                pt=Vector((t-notch,u*width,t*lift+.23*t*t+.115*u*u*sin(pi*t)+uni(-.012,.012)))
                k=len(v)
                v.append(p+mat@pt*scale)
                blend=t**.62
                vein=.92+.08*cos(u*21+t*2)
                petal_colours[k]=tuple(vein*(base*(1-blend)+tip*blend) for base,tip in zip((.72,.012,.055),blush[color].diffuse_color[:3]))+(1,)
                if i*j:face((k-10,k-1,k,k-9),color)
    bead(p,r*.135,0)
    for i in range(15):
        a=tau*i/15
        tip=p+rot@Vector((cos(a)*uni(.13,.33),sin(a)*uni(.13,.33),uni(.23,.41)))*r
        k=len(v)
        v.extend([p,tip+Vector((.003,.002,0)),tip-Vector((.003,.002,0))])
        face((k,k+1,k+2),4)
        bead(tip,.033*r,5)

# Branches attach to the same scaffold, with short, forked flowering spurs.
paths=[
 (23,[(1510,-12),(1430,32),(1372,48),(1325,80),(1256,91),(1208,123),(1145,133),(1080,180),(1013,201)]),
 (10,[(1372,48),(1312,28),(1259,35),(1191,9),(1110,24),(1060,13),(982,42),(910,35)]),
 (6,[(1208,123),(1164,98),(1102,100),(1055,71),(994,78),(952,54)]),
 (7,[(1256,91),(1225,49),(1166,25),(1123,-24)]),
 (10,[(1430,32),(1405,112),(1426,154),(1422,216),(1455,292),(1430,351)]),
 (6,[(1372,48),(1369,98),(1332,137),(1262,164),(1223,205),(1186,222)]),
 (4,[(1422,216),(1388,198),(1365,166),(1340,157)]),
 (3,[(1102,100),(1075,115),(1032,121),(985,163)]),
 (3,[(1325,80),(1290,115),(1239,122)]),
 (3,[(1426,154),(1452,130),(1479,82)]),
 (3,[(1145,133),(1146,175),(1120,194)]),
 (4,[(1405,112),(1391,147),(1401,173)])]
flowers=[]
for num,(thick,path) in enumerate(paths):
    pts,radii=[],[]
    for i,(a,b) in enumerate(zip(path,path[1:])):
        for step in range(6):
            t=step/6
            pt=xy(a[0]*(1-t)+b[0]*t,a[1]*(1-t)+b[1]*t,1.82+.025*sin(pi*t))
            if step: pt+=Vector((uni(-.024,.024),uni(-.024,.024),uni(-.018,.018)))
            pts.append(pt)
            radii.append((thick*(1-(i+t)/(len(path)-1))**1.25+.94)*uni(.83,1.12)/100)
        if b[0]>1460 or b[1]<-8: continue
        base=xy(*b,1.82)
        for side in range(rng.randint(2,4)):
            a=uni(0,tau)
            end=base+Vector((cos(a)*uni(.13,.42),sin(a)*uni(.13,.43),uni(.015,.26)))
            end.x=min(7.37,max(end.x,1.8))
            end.y=min(4.54,max(end.y,1.12))
            spur=tube(branch,'Spur',[base,base.lerp(end,.48)+Vector((.03,.02,.025)),end],[.019,.014,.006],bark,5)
            first=len(v)
            if rng.random()<.66:
                flower(end,uni(.117,.248))
            else:
                bead(end,uni(.033,.073),6)
                bead(end+Vector((.026,.025,.02)),.042,1)
            flowers.append((spur,first,len(v)))
    tube(branch,'Cherry | limb %02d'%num,pts+[xy(*path[-1],1.82)],radii+[.008],bark)
blooms=mesh("Blossoms • cupped petals and stamens",branch,v,f,blush,mi)
pigment=blooms.data.color_attributes.new(name="Petal pigment",type='FLOAT_COLOR',domain='POINT')
for i,col in petal_colours.items(): pigment.data[i].color=col
for m in blush[2:5]:
    detail=node(m,'VertexColor','Rose throat to pale edge',-540,477)
    detail.layer_name="Petal pigment"
    link(m,detail.outputs[0],bsdf(m)['Base Color'])
    link(m,detail.outputs[0],m.node_tree.nodes.get('Translucent BSDF').inputs['Color'])

# Tapered carved arm, pinned brass shoes and a suspended bail.
beam=layer('beam',spring,1475,258,404,136,1010)
# The return from the paper just catches the raised metal and the end grain.
return_light=light('Night | reflected amber','AREA',xy(1321,260,2.74),
                   (1,.55,.265),0,3.7,(.25,-.3,-.62))
return_light.shape,return_light.size='DISK',1.25
bpy.data.objects[return_light.name].light_linking.receiver_collection=beam
scene['lantern_world']=finishes['reflections'](world,keys)
heartwood=material('Rosewood | oiled heartwood',(.21,.068,.018),.51)
def arm(s,t,z):
    return xy(1296+s+.212*t,302-.212*s+t,z)
def carved(name,profile,z,height,m,radius=.014):
    # Local X runs along the grain, with the whole piece turned before lighting.
    pts=[(.01*s,-.01*t,h) for h in (0,height) for s,t in profile]
    n=len(profile)
    faces=[tuple(range(n)),tuple(reversed(range(n,n*2)))]
    for i in range(n):
        k=(i+1)%n
        faces.append((k,i,i+n,k+n))
    o=mesh(name,beam,pts,faces,[m],smooth=False)
    o.location=arm(0,0,z)
    o.rotation_euler.z=radians(11.97)
    o.scale.x=o.scale.y=sqrt(1+.212**2)
    bevel=o.modifiers.new('Hand eased edges','BEVEL')
    bevel.width,bevel.segments=radius,3
    bevel.harden_normals=True
    return o

def sleeve(s,half,width,top,m,bevel):
    outline=[(s-half,-width),(s+half,-width),(s+half,width),(s-half,width)]
    carved('Ferrule',outline,1.968,top-1.968,m,bevel)

edge=[(72,10.6),(81,11.6),(97,11.65),(110,12.34),(129,13.43),(147,13.8),(360,13.8)]
profile=[(s,-w) for s,w in edge]+edge[::-1]
bracket=carved('Carved rosewood • bracket',profile,1.98,.232,heartwood,.031)
finishes['wood'](bracket)

# A cast shoe closes the end grain. The darker bronze straps stand proud
# of the timber, with a thin rolled lip and two pins through each strap.
for s,half,width in [(76,6,12.25),(143,3.8,14.4),(224,3.8,14.4),(307,3.8,14.4)]:
    sleeve(s,half,width,2.222,iron,.015)
    for side in (-1,1):
        sleeve(s+side*(half-.6),.54,width+.3,2.226,brass,.005)
        p=arm(s,side*width*.54,2.221)
        lathe('Pin seat',[(.025,-.002),(.025,.002),(.02,.005),(.005,.005)],iron,beam,p,32)
        rivet(beam,p+Vector((0,0,.003)),.012,.017)

# Both tines taper towards a common clevis above the chain.
def fork(s):
    u=s/74
    return 6.6*sin(pi*u/2)**.82+1.32*sin(tau*u), 2.075+.074*sin(pi*u)+.015*u

for side in (-1,1):
    path,radii=[],[]
    for j in range(65):
        u=j/64
        w,z=fork(74*u)
        path.append(arm(74*u,side*w,z))
        radii.append(.014+.007*u+.005*(1-u)**9)
    tube(beam,'Forged arch',path,radii,iron,16)
    for s in (65,66.3,67.6):
        w,z=fork(s)
        angles=[tau*j/32 for j in range(33)]
        ring=[arm(s,side*w+2.06*cos(a),z+.021*sin(a)) for a in angles]
        tube(beam,'Socket wire',ring,[.0058]*len(ring),brass,8,(1,.212,0))
lathe('Clevis',[(.029,2.042),(.038,2.058),(.039,2.093),(.033,2.101),(.001,2.101)],iron,beam)
rivet(beam,arm(0,0,2.10),.011,.023)
for j in range(4):
    z=2.018-.106*j
    points=[]
    for n in range(65):
        a=tau*n/64
        r=4.05*cos(a)
        points.append(arm(r if j%2 else 0,0 if j%2 else r,z+.067*sin(a)))
    guide=(-.212,1,0) if j%2 else (1,.212,0)
    tube(beam,'Closed chain link',points,[.014]*65,brass if j%2 else iron,14,guide)
# The collar rises from the centre of the cap into the bottom eye.
lathe("Load bearing brass finial",[(.047,1.243),(.046,1.254),(.033,1.26),(.022,1.275),(.008,1.291)],brass)
for o in lantern.objects: o.location.z+=.37
for o in branch.objects: o.location.z+=.78
bpy.data.objects['Night | amber through paper'].location.z+=.37

# Triplanar image mapping keeps the end grain and forks free of UV seams.
def mapped(m,filename,axis,scale,origin=-1250):
    tc=node(m,'TexCoord','Local metres',origin-400,-100)
    ratio=node(m,'VectorMath','Grain direction',origin-190,-100)
    ratio.operation='MULTIPLY'
    ratio.inputs[1].default_value=scale
    link(m,tc.outputs[axis],ratio.inputs[0])
    def channel(key,y):
        tex=node(m,'TexImage',key,origin+40,y)
        tex.image=bpy.data.images.load(str(root/'build/textures'/(filename+'-'+key+'.jpg')))
        if key!='Diffuse': tex.image.colorspace_settings.name='Non-Color'
        tex.projection='BOX'
        tex.projection_blend=.23
        link(m,ratio.outputs[0],tex.inputs[0])
        return tex.outputs[0]
    return channel

def timber(m,filename,scale,gain):
    channel=mapped(m,filename,'Object',scale)
    tint=node(m,'MixRGB','Wood stain',-770,430)
    tint.blend_type='MULTIPLY'
    tint.inputs[0].default_value=1
    tint.inputs[2].default_value=(*gain,1)
    link(m,channel('Diffuse',460),tint.inputs[1])
    link(m,tint.outputs[0],bsdf(m)['Base Color'])
    link(m,channel('Rough',90),bsdf(m)['Roughness'])
    # The scanned relief augments the bark's coarse procedural bump.
    rgb=node(m,'SeparateColor','Fine pores',-785,-510)
    link(m,channel('nor_gl',-310),rgb.inputs[0])
    bump=node(m,'Bump','Wood pores',-285,-587)
    bump.inputs['Strength'].default_value=.31
    bump.inputs['Distance'].default_value=.002
    link(m,rgb.outputs[1],bump.inputs['Height'])
    link(m,m.node_tree.nodes.get('Bump').outputs[0],bump.inputs['Normal'])
    link(m,bump.outputs[0],bsdf(m)['Normal'])

timber(bark,'sakura_bark',(.92,.92,.92),(.49,.345,.27))
run_path(str(Path(__file__).with_name('cherry.py')))['finish'](branch,blooms,flowers,bark)
tex=node(quartz,'TexImage','Sand 02 | graded quartz',-680,410)
tex.image=bpy.data.images.load(str(dest/'masters/quartz.png'))
source=node(quartz,'TexCoord','Sand | 10.24 m repeat',-1150,400)
tiling=node(quartz,'VectorMath','Metres to tile',-930,400)
tiling.operation='SCALE'
tiling.inputs['Scale'].default_value=1/10.24
link(quartz,source.outputs['Object'],tiling.inputs[0])
link(quartz,tiling.outputs[0],tex.inputs[0])
link(quartz,tex.outputs[0],bsdf(quartz)['Base Color'])

# Static depth reference solely for reviewing the Bank camera. The website
# uses live simulated water. No preview geometry enters a transparent pass.
pool=material('Water | still depth reference',(.019,.046,.039),.38)
grain(pool,9,(.006,.018,.013),(.038,.076,.064),.0008)
opacity=node(pool,'Attribute','Silt depth',-365,433)
opacity.attribute_name='Attenuation'
link(pool,opacity.outputs['Fac'],bsdf(pool)['Alpha'])
v,f,values=[],[],[]
for i in range(-60,1501,2):
    for j,(step,value) in enumerate([(-10,0),(0,.22),(8,.68),(16,.9),(24,1),(57,1),(620,1)]):
        k=len(v)
        v.append(xy(i,water(i)+step,.023))
        values.append(value)
        if i>-60 and j: f.append((k-8,k-7,k,k-1))
reference=mesh('Still water | review only',bed,v,f,[pool])
reference.visible_shadow=False
reference.data.attributes.new('Attenuation','FLOAT','POINT').data.foreach_set('value',np.array(values,dtype=np.float32))
shore['spread_stones'](layers,layout)
shore['blend_bank'](layers,layout)
run_path(str(root/'scripts/blender/shore_moss.py'))['grow'](layers,layout)

# Separate background reference for the editable shoreline camera.
shore_curve=bpy.data.curves.new("Water level | shoreAt",type="CURVE")
shore_curve.dimensions='3D'
spline=shore_curve.splines.new('POLY')
spline.points.add(1440)
for i,p in enumerate(spline.points): p.co=(*xy(i,layout['water'][i+120],.001),1)
guide=obj('Waterline | viewport guide',shore_curve,bed)
guide.hide_render=True
scene.frame_set(1)
scene['water_profile']=json.dumps(layout['water'])
scene['web_layers']=json.dumps(layers)
bpy.context.view_layer.update()
run_path(str(Path(__file__).with_name('banks.py')))
notes=bpy.data.texts.new("READ ME • lighting and credits")
notes.write("""Stephen Harcourt • Garden
Frame 1 daylight with sun inlay, frame 2 lantern light with crescent inlay.
Hero camera looks along -Z. Sand at 0 m.
Second orthographic camera looks down on the shore. 100 px = 1 m.
Kless Gyzen / Poly Haven • Rock Moss Set 01 • CC0
https://polyhaven.com/a/rock_moss_set_01
Sand 02 and Sakura Bark by Charlotte Baglioni / Poly Haven, CC0
Rosewood Veneer 02 by Jenelle van Heerden / Poly Haven, CC0
Studio Garden by Sergej Majboroda / Poly Haven, CC0
Suhama study / https://kyoto-gosho.kunaicho.go.jp/en/garden-detail/4D47
Original procedural cherry, lantern, bank and fibres. Page owns loose petals,
raking, typography, pond and animation. See scripts/blender for export.
""")
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        area.spaces.active.region_3d.view_perspective='CAMERA'
        area.spaces.active.overlay.show_overlays=False
bpy.ops.object.select_all(action='DESELECT')
bpy.ops.outliner.orphans_purge(do_recursive=True)
bpy.ops.file.pack_all()
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(dest/'Harcourt.blend'),compress=True)
