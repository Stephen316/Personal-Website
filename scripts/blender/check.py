"""Validate alignment, straight-alpha delivery and the untagged height atlas."""
import io
import json
from pathlib import Path
import zipfile

import numpy as np
from PIL import Image
from scipy.ndimage import binary_erosion, distance_transform_edt, gaussian_filter, label

root=Path('design/garden')
manifest=json.loads((root/'manifest.json').read_text())
layers=manifest['layers']
for layout in ('landscape','portrait'):
    entry=manifest['canopy'][layout]
    for image in (Image.open(root/entry['png']),Image.open('public'+entry['webp'])):
        width,height=image.size
        assert [width,height]==entry['dimensions'] and (width<height)==(layout=='portrait')
        # Multiplication must ease back to neutral before the edge of the
        # map, with a sunlit opening over the rock and the introduction.
        light=np.asarray(image.convert('RGB'))
        assert light[-1].min()>=250, (layout,'canopy seam over pond')
        assert light[height//3,width//2].min()>=250, (layout,'lost sunlit centre')
        assert light[:,:,0].min()<210, (layout,'missing foliage')
for name,layer in {**layers,'suhama':manifest['shoreStrip'],'shallows':manifest['shallows']}.items():
    ref=None
    for mode in ('day','night','moon','grey','shadow'):
        if mode not in layer:
            continue
        entry=layer[mode]
        master=Image.open(root/entry['png'])
        assert list(master.size)==entry['dimensions']
        alpha=np.asarray(master.getchannel('A'))
        if 'webp' in entry:
            web=Image.open('public'+entry['webp'])
            assert np.array_equal(alpha,web.getchannel('A')), (name,mode)
        if mode!='shadow':
            if ref is None: ref=alpha
            assert np.array_equal(alpha,ref), (name,mode)

# Twig tips can shrink away from their neighbours under subdivision.
# Ignore isolated antialiasing pixels but catch a disconnected bud or spray.
for name in ('cherry', 'cherry-mobile'):
    day = Image.open(f'public/garden/{name}.webp').getchannel('A')
    night = Image.open(f'public/garden/{name}-night.webp').getchannel('A')
    assert np.array_equal(day, night), (name, 'moving outline between exposures')
    components, _ = label(np.asarray(day) > 95, structure=np.ones((3, 3)))
    areas = np.bincount(components.ravel())[1:]
    assert (areas > 20).sum() == 1, (name, 'detached blossom or stem', areas[areas > 20])
    assert not components[-1].any(), (name, 'clipped lower branch')

# Check the *delivered* translucent shadows against the paired Cycles
# receivers, including the places where branch and lantern overlap.
def daylight(name,suffix=''):
    image=Image.open(f'build/garden/{name}-day{suffix}.png')
    return np.asarray(image.convert('RGB'),dtype=np.float32)

def check_shadow(name,web,suffix=''):
    clear,cast=daylight(name,'-clear'),daylight(name,'-cast'+suffix)
    h,w=clear.shape[:2]
    shadow=np.asarray(web.resize((w,h),Image.Resampling.BILINEAR),dtype=np.float32)
    alpha=shadow[:,:,3:]
    assert not alpha[[0,-1]].any() and not alpha[:,[0,-1]].any(), (name,'visible crop boundary')
    shaded=(clear-cast).max(axis=2)>12
    assert shaded.any(), (name,'missing projected shadow')
    composite=clear+(shadow[:,:,:3]-clear)*(alpha/255)
    error=np.abs(composite[shaded]-cast[shaded]).mean()
    print(name+suffix,'mean absolute shadow error',round(float(error),3),'/ 255')
    assert error<1.5, (name+suffix,'incorrect colour or coverage',error)

for name in ('cherry','beam','cherry-mobile','beam-mobile'):
    check_shadow(name,Image.open(f'public/garden/{name}-shadow.webp'))

# A moving cast on the quartz and the light falling on the paper are
# different passes. Verify both at the actual hover and press endpoints.
lamp=layers['lantern']
# The hover poses must leave the night-only gold crescent above the dark cap.
night=np.asarray(Image.open('public'+lamp['night']['webp']).convert('RGB'))
h,w=night.shape[:2]
band=night[round(.48*h):round(.52*h)]
gold=band[:,round(.41*w):round(.44*w)]
lacquer=band[:,round(.56*w):round(.59*w)]
assert gold.mean() > lacquer.mean()+80, 'missing crescent on the night lantern'
w,h=lamp['shadow']['tileSize']
assert lamp['shadow']['tiles']==['rest','hover','press','shade-hover','shade-press']
for part in ('lantern','beam'):
    shared=Image.open('public'+layers[part]['night']['webp']).getchannel('A')
    for name in (part,part+'-mobile'):
        surface=Image.open(f'public/garden/{name}.webp')
        alpha=np.asarray(surface.getchannel('A'))
        assert np.array_equal(shared,alpha), (name,'moving outline between exposures')
        # Check the cast on the stationary paper and wood as well as the
        # moving tiles. Ignore fine grain lost to WebP compression.
        difference=np.asarray(surface.convert('RGB'),dtype=np.float32)-daylight(name)
        error=np.abs(gaussian_filter(difference,(2,2,0))[alpha==255]).mean()
        assert error<1.5, (name,'incorrect daylight on surface',error)

for name in ('lantern','lantern-mobile'):
    paper=Image.open(f'public/garden/{name}.webp')
    sheet=Image.open(f'public/garden/{name}-lighting.webp')
    assert sheet.size==(w,5*h)
    def lamp_tile(i):
        tile=sheet.crop((0,i*h,w,(i+1)*h))
        assert not np.asarray(tile.getchannel('A'))[[0,-1]].any(), (name,i,'lamp tile seam')
        return tile
    check_shadow(name,lamp_tile(0))
    for i,pose in enumerate(('hover','press'),1):
        check_shadow(name,lamp_tile(i),'-'+pose)
        # Compare changes in light independently of paper grain and WebP noise.
        layer=lamp_tile(i+2).resize(paper.size,Image.Resampling.BILINEAR)
        change=np.asarray(Image.alpha_composite(paper,layer),dtype=np.float32)-np.asarray(paper)
        expected=daylight(name,'-'+pose)-daylight(name)
        target=gaussian_filter(expected,(2,2,0))
        received=gaussian_filter(change[:,:,:3],(2,2,0))
        mask=(np.abs(target).max(axis=2)>10)&(np.asarray(paper.getchannel('A'))==255)
        assert mask.any() and np.abs(received[mask]-target[mask]).mean()<3, (name,pose,'lighting on paper')

# The pond shader samples three vertically stacked tiles, sharing the
# full-width bank's datum at every viewport size.
wet=manifest['shallows']
dry=manifest['shoreStrip']
for key in ('center','size','anchor'):
    assert wet[key]==dry[key], key
# Measure visible growth after the exposed stone layer is composited.
# Ignore the horizontal bleed at each edge of the design frame.
crowns=Image.open(root/dry['day']['png']).getchannel('A')
scale=crowns.width//dry['size'][0]
assert crowns.size==tuple(scale*n for n in dry['size']) and scale>=3
assert dry['anchor']==[n/2 for n in crowns.size]
plants=Image.new('L',crowns.size)
for name in ('moss-west','moss-middle','moss-east'):
    part=layers[name]
    alpha=Image.open(root/part['day']['png']).getchannel('A')
    alpha=alpha.resize(tuple(scale*n for n in part['size']))
    offset=tuple(round(scale*(c-b+(d-s)/2)) for c,b,d,s in
                 zip(part['center'],dry['center'],dry['size'],part['size']))
    plants.paste(255,(*offset,offset[0]+alpha.width,offset[1]+alpha.height),alpha)
# The rake and the rendered bank share this edge. The fade may be steeper
# at the rim of a pebble, but most of the strip needs a soft transition.
fringe=Image.open('public/garden/bank-edge.webp').getchannel('A')
assert list(fringe.size)==dry['size'], 'Misaligned bank mask'
opacity=np.asarray(fringe)
assert not opacity[0].any() and (opacity[-1]==255).all(), 'Inverted or incomplete bank mask'
soft=((opacity>24)&(opacity<231)).sum(axis=0)
assert soft.min()>0 and np.mean(soft>=2)>.9, 'Hard cut along the sand-side edge'
visible=(np.asarray(plants)>127)&(np.asarray(crowns)<128)&(np.asarray(fringe.resize(crowns.size))>127)
left=round(scale*(dry['size'][0]/2-dry['center'][0]))
areas=[int(a.sum()/scale**2) for a in np.split(visible[:,left:left+1440*scale],12,axis=1)]
print('Exposed moss across twelve 1.2 m sections (cm2)',areas)
assert min(areas)>0, 'Gap in moss coverage'
sheet=wet['atlas']
assert sheet['tiles']==['day','night','shadow'] and sheet['tileSize']==[1440,256]
shallow=Image.open('public'+sheet['webp'])
assert list(shallow.size)==sheet['dimensions']==[1440,768]
profile=np.array(json.loads(Path('build/garden/water.json').read_text()))[120:1560]
distance=sheet['topLeft'][1]+np.arange(256)[:,None]-profile
left=round(scale*(sheet['topLeft'][0]-wet['center'][0]+wet['size'][0]/2))
top=round(scale*(sheet['topLeft'][1]-wet['center'][1]+wet['size'][1]/2))
atlas_crop=(left,top,left+1440*scale,top+256*scale)
# Check the two delivered layers together. Count isolated stones past the
# bank with a small exposed crown and a larger, refracted footprint.
tips=crowns.crop(atlas_crop).resize((1440,256),Image.Resampling.LANCZOS)
exposed=np.asarray(tips)>127
underwater=np.asarray(shallow.getchannel('A'))[:256]>80
# The three overhangs need a dry crown and a submerged foot even where
# another pebble hides the outer edge. Sample 6 x 4 cm at both heights.
for x,y in [(301,1261),(664,1192),(788,1181)]:
    row=round(y-sheet['topLeft'][1])
    foot=np.s_[row+7:row+11,x-3:x+3]
    assert exposed[row-2:row+2,x-3:x+3].mean()>.75, ('Buried crown',x,y)
    assert exposed[foot].mean()<.4 and underwater[foot].mean()>.75, ('Floating crown',x,y)
footprint=exposed | underwater
# Past the gravel lip, a projecting stone must meet the water through
# its submerged sides. A dry silhouette against open water looks afloat.
edge=footprint & ~binary_erosion(footprint,border_value=1)
assert not (edge & (distance>12) & ~underwater).any(), 'Dry stone edge over open water'
stones,count=label(footprint)
area=np.bincount(stones.ravel())
caps=np.bincount(stones[exposed],minlength=count+1)
centres=np.bincount(stones.ravel(),weights=distance.ravel())/area
partial=(centres>20)&(area>=64)&(caps>.1*area)&(caps<.5*area)
assert partial.sum()>=3, 'Missing partly submerged stones beyond the bank'
# Check every covered column independently of the web asset builder.
# The animated rig uses the slope bound even between mesh vertices.
bank=np.array(json.loads(Path('src/lib/koi-bank.json').read_text()))
assert bank.shape==(181,) and np.abs(np.diff(bank)).max()<=4
def bank_at(x):
    return sheet['topLeft'][1]+80+np.interp(x,np.arange(181)*8,bank)
y,x=np.nonzero(np.asarray(crowns)[:,left:left+1440*scale])
assert (bank_at(x/scale)>=dry['center'][1]-dry['size'][1]/2+(y+1)/scale).all()
assert (bank_at(np.arange(1440))>=profile).all()
for mode,alpha in zip(sheet['tiles'],np.split(np.asarray(shallow.getchannel('A')),3)):
    tile=Image.open(root/wet[mode]['png']).crop(atlas_crop)
    expected=tile.resize((1440,256),Image.Resampling.LANCZOS).getchannel('A')
    assert np.array_equal(alpha,expected), mode
    coverage=distance[alpha>2]
    assert -3 < coverage.min() and 40 < coverage.max() < 100, mode
    assert not alpha[[0,-1]].any(), mode
    if mode!='shadow':
        y,x=np.nonzero(alpha)
        # Refraction shifts the wet layer by up to 3.4 design px per axis.
        for dx in (-3.4,0,3.4):
            assert (bank_at(x+.5+dx)>=sheet['topLeft'][1]+y+1+3.4).all(), mode
    print(mode,'pond coverage (cm from waterline)',round(coverage.min(),1),round(coverage.max(),1))

def lossless_mask(entry):
    with Image.open(root/entry['png']) as master, Image.open('public'+entry['webp']) as web:
        assert np.array_equal(master,web), (entry['webp'],'changed mask colour or opacity')
        return np.asarray(web.getchannel('A'))

spill = lossless_mask(manifest['spill']).astype(float)
# The petal filter uses a separate Cycles pass. Allow for sampling noise
# when comparing it to the same pool rotated by a quarter turn.
assert spill.max() > 200 and np.abs(spill - np.rot90(spill)).mean() < .5, 'Uneven lantern spill'
atlas=np.asarray(Image.open('public/stones/heights.webp'))
assert atlas.shape==(768,256,3) and np.all(atlas==atlas[:,:,:1])
assert np.array_equal(atlas[:,:,0],Image.open(root/'masters/heights.png'))
for i,name in enumerate(manifest['heights']['tiles']):
    raw = np.asarray(Image.open('build/garden/'+name+'-day.png').getchannel('A'))
    exposed = np.asarray(Image.open(root/layers[name]['day']['png']).getchannel('A'))
    assert np.all(exposed <= raw), (name,'sand expanded the stone')
    seated = np.asarray(Image.open('build/garden/'+name+'-seated.png').getchannel('A'))
    assert np.array_equal(exposed,np.minimum(raw,seated)), (name,'incorrect holdout')
    assert 0 < 1-exposed.sum()/raw.sum() < .10, (name,'unexpected burial')
    print(name, 'sand overlap (%)', round(100*(1-exposed.sum()/raw.sum()),2))
    receiver = layers[name]['receiver']
    assert receiver['tiles'] == ['day', 'night', 'moon']
    rw, rh = receiver['tileSize']
    assert receiver['anchor'] == [rw/2, rh/2]
    assert receiver['size'] == [2*d for d in layers[name]['size']]
    sheet = lossless_mask(receiver)
    assert sheet.shape == (3*rh, rw)
    _,lit,sky=np.split(sheet,3)
    assert (lit<=sky).all() and (lit<sky).any(), (name,'lantern blocked twice')
    relief = layers[name]['relief']
    for key in ('tiles','tileSize','size','anchor','dimensions'):
        assert relief[key] == receiver[key]
    slopes = lossless_mask(relief)
    assert slopes[:rh].max() > 5, (name,'missing daylight relief')
    # Adjacent tiles must never bleed through the resampling filter.
    for tile in np.split(sheet, 3):
        assert not tile[[0,-1]].any() and not tile[:,[0,-1]].any()
    h=np.load('build/garden/'+name+'.npy')
    assert np.array_equal(atlas[i*256:(i+1)*256,:,0],np.rint(h*255).astype('uint8'))
    print(name,'peak (m)',round(float(h.max())*layers[name]['size'][0]/100,3))
for width,height in [(1440,900),(390,844)]:
    scale=min(width*.14,height*.082) if width<760 else min(width*.092,height*.145)
    masks=[]
    for name,dx,dy,size in [('stone-1',0,0,1),('stone-2',-1.72,.42,.61),('pebble',-.99,1.31,.26)]:
        a=Image.open(root/layers[name]['day']['png']).getchannel('A')
        # Four samples per page pixel for subpixel gap measurements.
        w=round(4*scale*size*2.08)
        h=round(w*a.height/a.width)
        region=Image.new('L',(round(22*scale),round(17*scale)))
        region.paste(a.resize((w,h)),(round((dx+3)*4*scale-w/2),round((dy+1.5)*4*scale-h/2)))
        receiver = layers[name]['receiver']
        sheet = Image.open('public'+receiver['webp']).getchannel('A')
        rw, rh = receiver['tileSize']
        silhouette = np.asarray(a.resize((w,h))) > 127
        distance = distance_transform_edt(~silhouette)
        for row in (0, 2 if width < 760 else 1):
            tile = sheet.crop((0,row*rh,rw,(row+1)*rh)).resize((2*w,2*h))
            alpha = np.asarray(tile)[h//2:h//2+h,w//2:w//2+w]
            rim = alpha[(distance>0) & (distance<=4)]
            assert rim.mean() > 5 and rim.max() > 25, (width,name,row,'no contact')
            assert rim.mean() > alpha[distance>min(w,h)*.15].mean(), (width,name,row,'detached')
        masks.append(np.asarray(region)>127)
    distances=distance_transform_edt(~masks[0])
    gaps=[round(float(distances[mask].min()/4),2) for mask in masks[1:]]
    print(width,'centre-to-centre distance of nearest opaque samples (px)',gaps)
    assert min(gaps)>1
with zipfile.ZipFile(root/'pebbles.zip') as archive:
    count=0
    for name,parts in json.loads(archive.read('manifest.json')).items():
        count+=len(parts)
        for mode in ('day','night'):
            source=Image.open(root/layers[name][mode]['png'])
            recovered=Image.new('RGBA',source.size)
            for part in parts:
                im=Image.open(io.BytesIO(archive.read(part[mode+'_png'])))
                recovered.alpha_composite(im,tuple(part['topLeftInGroup']))
            assert np.array_equal(source.getchannel('A'),recovered.getchannel('A')), name
    total=sum(len(layer.get('pebblesXYDiameter',[])) for layer in layers.values())
    print(count,'visible pebble cutouts reconstruct the six groups,',total,'meshes in Blender')
for src,info in json.loads(Path('src/lib/shore-images.json').read_text()).items():
    for w in info['widths']:
        assert Image.open('public'+src.replace('.webp',f'-{w}.webp')).width==w
print(len(layers),'layers verified')
