"""Publish straight sRGB layers and raw elevation data. --study previews the clay in place."""
from pathlib import Path
import json
import io
import sys
import tempfile
import time
import zipfile
import numpy as np
from PIL import Image, ImageFilter
from scipy.ndimage import distance_transform_edt, find_objects, gaussian_filter, map_coordinates, maximum_filter

src=Path('build/garden')
masters=Path('design/garden/masters')
masters.mkdir(exist_ok=True,parents=True)

def shore_distance(size,box):
    x,y,w,h=box
    u=x+w*((np.arange(size[0])+.5)/size[0]-.5)
    v=y+h*((np.arange(size[1])+.5)/size[1]-.5)
    shore=np.interp(u,np.arange(len(water))-120,water)
    return (v[:,None]-shore).astype(np.float32)

def submerged(alpha,box):
    """Only the fine gravel fades uniformly into the pond."""
    depth=np.maximum(0,shore_distance(alpha.size,box))
    return Image.fromarray(np.uint8(np.asarray(alpha)*np.maximum(0,1-depth/21)**2))

def smooth(a,b,values):
    t=np.clip((values-a)/(b-a),0,1)
    return t*t*(3-2*t)

def canopy(sky,portrait):
    """Project foliage from Studio Garden onto the full sand bed, down to the bank."""
    w,h=(576,1200) if portrait else (1024,928)
    sx,sy=(.49,1.26) if portrait else (1,1)
    y,x=np.ogrid[:h,:w]
    x,y=x*1440/w,y*1309/h

    def patch(cx,cy,rx,ry):
        return 1-smooth(0,1,((x-cx)/rx)**2+((y-cy)/ry)**2)

    def leaves(u,v):
        # Sample in 1024 x 512 panorama coordinates. Exclude the roof and
        # horizon, then soften the bright edges of gaps between the leaves.
        u,v=np.broadcast_arrays(u,v)
        blue=map_coordinates(sky,(v*sky.shape[0]/512,u*sky.shape[1]/1024),order=1,mode='nearest')
        crown=(1-smooth(133,176,v))*(1-smooth(539,577,u)*smooth(90,113,v))
        return crown*(1-smooth(.023,.293,blue))

    # Frame the open centre with three parts of the canopy. Narrow screens
    # use a smaller horizontal field of view to keep the leaves in proportion.
    west=leaves(441+.257*(x-300)*sx+.07*(y-917)*sy,98-.179*(y-917)*sy+.026*(x-300)*sx)
    north=leaves(470+.28*(x-230)*sx,66+.211*y*sy-.02*(x-230)*sx)
    east=leaves(461-.212*(x-1260)*sx,103-.135*(y-912)*sy-.15*(x-1260)*sx)
    shade=np.minimum(1,west*patch(-10,925,990,561)+.83*north*patch(244,-98,1104,472)
                     +.88*east*patch(1538,948,860,707))
    # Mix two penumbras over cool indirect light. White leaves the page
    # untouched, including the last row where the pond takes over.
    shadows=.71*gaussian_filter(shade,2.35,mode='nearest')+.29*gaussian_filter(shade,15,mode='nearest')
    ambient=np.minimum(1,.95*patch(-138,908,932,1020)+.96*patch(1543,1144,905,988)
                       +.624*patch(384,-226,1137,734))
    strength=(.84*shadows+.335*ambient)*(1-smooth(.88,1,y/1309))
    return Image.fromarray(np.uint8(np.rint(255-strength[:,:,None]*[78,66,49])))

def crown_offsets(name,item,elevation,level):
    """Set the web waterline on the visible face of each partly exposed stone."""
    owner=np.load(src/(name+'-owner.npy'))
    stones=item['pebblesXYDiameter']
    # Three overhangs, including the small stones tucked beneath them.
    # Identify them by their bank anchors in cm, independent of mesh order.
    lip={(301,1261), (321,1261), (302,1272), (664,1192), (788,1181), (791,1192)}
    past_lip=shore_distance(elevation.shape[::-1], (*item['center'],*item['size']))
    offsets=np.zeros_like(elevation)
    for i,region in enumerate(find_objects(owner),1):
        if region is None: continue
        x,y,span=stones[i-1]
        if span<16 or not 0<=x<1440: continue
        distance=y-water[round(x)+120]  # cm past the curved lip in plan view
        broad=14<=distance<=18 and span>=23
        if not broad and distance<27 and (x,y) not in lip: continue
        visible=owner[region]==i
        face=elevation[region][visible]
        if (x,y) in lip:
            # Follow the submerged shelf (4 mm per cm), retaining the
            # ridges where the water crosses the lower third of the face.
            shelf=level+.004*(8-past_lip[region][visible])
            offsets[region][visible]=shelf+.6*(face-np.median(face))-face
            continue
        # Sink broad stones at the lip a little deeper. Farther out, bring
        # up just the larger pebbles already within 6 cm of the surface.
        if not broad and not 0<level-face.max()<=.06: continue
        # Follow each mesh's ridges, exposing progressively less of its
        # face as the shelf drops away from the bank.
        submerged=np.interp(distance,[14,40],[.70,.86])
        offsets[region][visible]=level-np.quantile(face,submerged)
    return offsets

def surface_depth(box,target,level,distance):
    """Reassemble the nearest stone surface, resolving group overlaps in Z."""
    x,y,w,h=box
    z=np.full((3*h,3*w),-1,dtype=np.float32)
    offsets=np.zeros_like(z)
    for name,item in layers.items():
        if 'pebblesXYDiameter' not in item: continue
        x1,y1=item['center']
        w1,h1=item['size']
        dx=round((x1-x+(w-w1)/2)*3)
        dy=round((y1-y+(h-h1)/2)*3)
        elevation=np.load(src/(name+'-surface.npy'))
        crowns=crown_offsets(name,item,elevation,level)
        ix,iy=max(0,dx),max(0,dy)
        dest=np.s_[iy:dy+3*h1,ix:dx+3*w1]
        part=z[dest]
        tile=np.s_[iy-dy:iy-dy+part.shape[0],ix-dx:ix-dx+part.shape[1]]
        # Respect the camera's occlusion before adjusting apparent depth.
        np.copyto(offsets[dest],crowns[tile],where=elevation[tile]>part)
        np.maximum(part,elevation[tile],out=part)
    z+=offsets
    # Give partially covered edge pixels the local surface height.
    missing=z==-1
    z[missing]=maximum_filter(z,size=5)[missing]
    depth=level-np.asarray(Image.fromarray(z).resize(target,Image.Resampling.NEAREST))

    # The overhead camera misses the sides beneath an overhang. Turn the
    # outer silhouette down into the water, leaving stone-on-stone seams
    # alone. The mesh maps have three samples per centimetre.
    inset=distance_transform_edt(~missing,sampling=1/3).astype(np.float32)
    inset=np.asarray(Image.fromarray(inset).resize(target,Image.Resampling.BILINEAR))
    # The broad stones at the lip need a wider submerged foot than the
    # small tips farther out. Drop 8 mm per cm across that foot.
    width=np.interp(distance,[0,10,22,33],[-1.5,2,5.5,1.5]).astype(np.float32)
    return np.maximum(depth,.008*(width-inset))

def individual_pebbles(name,item,archive):
    """Supply independent visible cutouts alongside the combined page asset."""
    coords=np.array(item['pebblesXYDiameter'])
    images={mode:Image.open(masters/(name+'-'+mode+'.png')) for mode in ('day','night')}
    px=np.array(images['day'].size)
    centers=px*(.5+(coords[:,:2]-item['center'])/item['size'])
    # Match each visible fragment to its mesh. Fill only AA fringe pixels
    # outside the camera-centre hit map from the nearest projected sample.
    owner=np.load(src/(name+'-owner.npy'))
    opaque=np.asarray(images['day'].getchannel('A'))>0
    fringe=(owner==0)&opaque
    if fringe.any():
        iy,ix=distance_transform_edt(owner==0,return_distances=False,return_indices=True)
        owner[fringe]=owner[iy[fringe],ix[fringe]]
    owner[~opaque]=0
    entries=[]
    for i,box in enumerate(find_objects(owner,max_label=len(coords))):
        if box is None:
            continue  # Entirely covered by another stone.
        y,x=box
        prefix=f'{name}/{i:02d}'
        entry={'id':prefix,'topLeftInGroup':[x.start,y.start],'dimensions':[x.stop-x.start,y.stop-y.start],
               'anchor':(centers[i]-[x.start,y.start]).round(3).tolist()}
        for mode,im in images.items():
            tile=np.array(im.crop((x.start,y.start,x.stop,y.stop)))
            tile[owner[box]!=i+1]=0
            for ext in ['png','webp']:
                path=f'{prefix}-{mode}.{ext}'
                buf=io.BytesIO()
                Image.fromarray(tile).save(buf,format=ext,lossless=True)
                archive.writestr(path,buf.getvalue())
                entry[mode+'_'+ext]=path
        entries.append(entry)
    return entries
def publish(image,path,**options):
    # Render into memory first. A local preview or file indexer may still
    # have a handle open on the previous image during a second export.
    buf=io.BytesIO()
    image.save(buf,format=path.suffix[1:].upper(),**options)
    data=buf.getvalue()
    for attempt in range(6):
        try:
            if not path.exists() or path.read_bytes()!=data:
                # Replace a complete file. A running Next preview can hold
                # a memory map that prevents truncating the original.
                with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as temp:
                    temp.write(data)
                pending=Path(temp.name)
                try:
                    pending.replace(path)
                finally:
                    pending.unlink(missing_ok=True)
            return
        except OSError:
            if attempt==5: raise
            time.sleep(.25*(attempt+1))

def save(image,base,path,quality=87,*,lossless=False):
    publish(image,masters/(base+'.png'))
    if lossless:
        publish(image,path,lossless=True,method=6,exact=True)
    else:
        publish(image,path,quality=quality,method=6 if base.startswith('cherry') else 5,exact=True)
    return dict(png='masters/'+base+'.png',webp='/'+path.relative_to('public').as_posix(),dimensions=image.size)

def overhead_shadow(name,cast='cast'):
    """Reconstruct a translucent colour from paired Cycles exposures.

    The darkest channel sets the minimum coverage. The remaining channels
    retain the cool skylight and pink bounce from the petals. Leave enough
    transmission for the site's warmer sand and live grooves to show through.
    """
    def exposure(kind):
        return np.asarray(Image.open(src/f'{name}-day-{kind}.png').convert('RGB'), dtype=np.float32)
    clear = exposure('clear')
    # The paper hangs close to the quartz. Keep its narrow penumbra
    # through the extra downsampling into the 112 px interaction tiles.
    radius = .5 if name.startswith('lantern') else 1
    loss = gaussian_filter(clear - exposure(cast), (radius, radius, 0))
    alpha = np.max(loss / np.maximum(clear, 1), axis=2)
    alpha = np.clip(alpha * 1.08, 0, 1)
    # Estimate chroma over a larger footprint. Dividing by a nearly clear
    # alpha would amplify sampling noise in the faintest parts of the WebP.
    blur = 3 * radius
    tint = clear - gaussian_filter(loss, (blur, blur, 0)) / np.maximum(gaussian_filter(alpha, blur)[:, :, None], .001)
    tint[alpha < .01] = 0
    # Fade sampling noise and the last traces of sky occlusion
    # at the crop boundary. The sun's angular size already softens the cast.
    h, w = alpha.shape
    y, x = np.ogrid[:h, :w]
    border = np.minimum(np.minimum(x,w-1-x), np.minimum(y,h-1-y))
    alpha *= smooth(.01, .025, alpha) * smooth(0, 12, border)
    rgba = np.dstack((tint, 255 * alpha))
    return Image.fromarray(np.uint8(np.rint(rgba.clip(0,255))))

def paper_light(name,rest,pose):
    """Keep the original paper texture. Store just the change in incident light."""
    image=Image.open(src/f'{name}-day-{pose}.png').convert('RGB')
    lit=np.asarray(image,dtype=np.float32)/255
    # The crops track the shade, so the ribs cancel out. Average away
    # sampling noise and keep the original silhouette at the rim.
    rgb=gaussian_filter(rest[:,:,:3],(2,2,0))
    delta=gaussian_filter(lit,(2,2,0))-rgb
    # Solve (1-alpha)*rgb + alpha*tint = rgb + delta for the least
    # coverage that can either lift a shadow or deepen it.
    alpha=np.maximum(-delta/np.maximum(rgb,.01),delta/np.maximum(1-rgb,.01)).max(axis=2)
    tint=rgb+delta/np.maximum(alpha[:,:,None],.001)
    rim=distance_transform_edt(rest[:,:,3]>.95)
    alpha*=smooth(.006,.018,np.abs(delta).max(axis=2))*smooth(2,7,rim)
    rgba=np.dstack((tint,alpha))
    return Image.fromarray(np.uint8(np.rint(rgba.clip(0,1)*255)))

def soft_tile(image,size):
    # These are penumbras, with no fine material detail. Filter each one
    # separately and leave a clear guard row between adjacent poses.
    pixels=np.array(image.resize(size,Image.Resampling.LANCZOS))
    pixels[[0,-1]]=pixels[:,[0,-1]]=0
    pixels[pixels[:,:,3]==0]=0
    return Image.fromarray(pixels)

def lantern_lighting(name):
    # The five soft layers share a single download. CSS stretches each
    # tile back over either the quartz receiver or the square paper crop.
    size=112
    poses=['hover','press']
    rest=np.asarray(Image.open(src/f'{name}-day.png').convert('RGBA'),dtype=np.float32)/255
    tiles=[overhead_shadow(name)]
    tiles.extend(overhead_shadow(name,'cast-'+pose) for pose in poses)
    tiles.extend(paper_light(name,rest,pose) for pose in poses)
    sheet=Image.new('RGBA',(size,len(tiles)*size))
    for i,tile in enumerate(tiles):
        sheet.paste(soft_tile(tile,(size,size)),(0,i*size))
    return sheet

def save_overhead(name):
    if name.startswith('lantern'):
        base=name+'-lighting'
        image=lantern_lighting(name)
        quality=88
    else:
        base=name+'-shadow'
        full=overhead_shadow(name)
        image=soft_tile(full,tuple(round(n/2) for n in full.size))
        quality=74
    return save(image,base,Path('public/garden')/(base+'.webp'),quality)

# At 390 px the phone branch has over four samples per CSS pixel.
# Keep its extra clusters within the original download size at both exposures.
bough_quality={'cherry':{'day':88,'night':86},'cherry-mobile':{'day':87,'night':85}}

def bough_coverage(alpha):
    # Shared 6-bit antialiasing keeps the fine stems attached and avoids
    # encoding subpixel sample noise twice. Maximum change is 2 / 255.
    return alpha.point([round(round(x*63/255)*255/63) for x in range(256)])

def exposure(name,mode,common):
    im=Image.open(src/f'{name}-{mode}.png').convert('RGBA')
    if mode!='day' or not np.array_equal(im.getchannel('A'),common):
        # Coverage is sampled once, regardless of Cycles' adaptive sampling.
        arr=np.array(im)
        missing=(arr[:,:,3]==0)&(np.asarray(common)>0)
        if missing.any():
            y,x=distance_transform_edt(arr[:,:,3]==0,return_distances=False,return_indices=True)
            arr[missing]=arr[y[missing],x[missing]]
        im=Image.fromarray(arr)
    im.putalpha(common)
    return im

def publish_daylight(suffix):
    """Keep the installed outlines and night exposures when relighting the rig."""
    public=Path('public/garden')
    for part in ('cherry','beam','lantern'):
        name=part+suffix
        if part!='cherry':
            common=Image.open(masters/f'{part}-night.png').getchannel('A')
            save(exposure(name,'day',common),name+'-day',public/(name+'.webp'),90)
        save_overhead(name)

if '--cherry-shadows' in sys.argv:
    publish_daylight('')
    publish_daylight('-mobile')
    raise SystemExit

if '--mobile-cherry' in sys.argv:
    name='cherry-mobile'
    public=Path('public/garden')
    common=bough_coverage(Image.open(src/f'{name}-day.png').getchannel('A'))
    for mode in ('day','night'):
        base=f'{name}-{mode}'
        path=public/((name if mode=='day' else base)+'.webp')
        save(exposure(name,mode,common),base,path,bough_quality[name][mode])
    publish_daylight('-mobile')
    raise SystemExit

layers=json.loads((src/'layers.json').read_text())
study='--study' in sys.argv
stones_only='--stones' in sys.argv
cherry_only='--cherry' in sys.argv
hero=['stone-1','stone-2','pebble']
overhead=('cherry','beam','lantern')
manifest={'source':'Kless Gyzen / Poly Haven, Rock Moss Set 01, CC0',
          'url':'https://polyhaven.com/a/rock_moss_set_01',
          'coordinates':'page px at 1440 x 900, centres from top left, 100 px/m',
          'format':'sRGB straight RGBA except linear untagged heights',
          'layers':layers}
shadows={}
water=np.array(json.loads((src/'water.json').read_text()))

for name,item in layers.items():
    if stones_only and name not in hero: continue
    if cherry_only and name not in overhead: continue
    folder='stones' if name.startswith('stone-') else 'garden' if name in ['pebble','lantern','cherry','beam'] else 'shore'
    public=Path('public')/folder
    common=Image.open(src/(name+'-day.png')).getchannel('A')
    if name=='cherry':
        common=bough_coverage(common)
    beach=name=='shoreline'
    if beach:
        common=submerged(common,(*item['center'],*item['size']))
    item['anchor']=[common.width/2, common.height/2]
    if name in hero:
        # Holdout coverage comes from the actual bank/scan intersection.
        # Clamp subpixel sampling differences to the original silhouette.
        seated = Image.open(src/(name+'-seated.png')).getchannel('A')
        common = Image.fromarray(np.minimum(np.asarray(common), np.asarray(seated)))
    for mode in ['day','night','grey']+(['moon'] if name in hero else []):
        base=name+'-'+mode
        im=exposure(name,mode,common)
        path=public/((name if mode=='day' else base)+'.webp')
        if mode=='grey':
            publish(im,masters/(base+'.png'))
            item[mode]={'png':'masters/'+base+'.png','dimensions':im.size}
            if study: publish(im,public/(name+'.webp'),quality=87,method=4)
        elif name=='cherry':
            item[mode]=save(im,base,path,bough_quality[name][mode])
        else:
            item[mode]=save(im,base,path,90 if name in hero or name in ('lantern','beam') else 84)

    if name in overhead:
        item['shadow']=save_overhead(name)
    else:
        shadow=Image.open(src/(name+'-shadow.png')).convert('L')
        alpha=shadow.point(lambda x:max(0,249-x)*.47).filter(ImageFilter.GaussianBlur(1.7))
        if beach:
            alpha=submerged(alpha,item['shadowBox'])
        im=Image.new('RGBA',alpha.size,(18,35,53,0))
        im.putalpha(alpha)
        base=name+'-shadow'
        item['shadow']=save(im,base,public/(base+'.webp'),74)
    tw,th=item['shadow']['dimensions']
    if name=='lantern':
        th=tw
        item['shadow'].update(tiles=['rest','hover','press','shade-hover','shade-press'],tileSize=[tw,th])
    x,y=item['center']
    w,h=item['size']
    sx,sy,sw,sh=item['shadowBox']
    item['shadow']['anchor']=[round(tw*(.5+(x-sx)/sw),3),round(th*(.5+(y-sy)/sh),3)]
    if name not in hero:
        shadows[name]=dict(zip(['left','top','width','height'],[f'{100*t:.4f}%' for t in
            [(.5+(sx-x-sw/2)/w),(.5+(sy-y-sh/2)/h),sw/w,sh/h]]))

if cherry_only:
    # The mobile camera reuses these relative shadow bounds. Publish the
    # three overlapping layers together, leaving stones and bank alone.
    for path,entries,key in [
        (masters.parent/'manifest.json', layers, 'layers'),
        (Path('src/lib/garden-shadows.json'), shadows, None),
    ]:
        previous=json.loads(path.read_text())
        group=previous[key] if key else previous
        group.update({name:entries[name] for name in overhead})
        path.write_text(json.dumps(previous,indent=2)+'\n')
    raise SystemExit

# Derive two independent layers from the same three Cycles exposures.
# Raised / flat contains slope lighting. Cast / raised isolates the stone.
for name in hero:
    modes = ['day', 'night', 'moon']
    tiles, relief = [], []
    # Hide the relief beneath opaque faces, including during crossfades.
    exposed = Image.open(masters/(name+'-day.png')).getchannel('A')
    for mode in modes:
        def luminance(suffix):
            path = src/f'{name}-{mode}-{suffix}.png'
            return np.asarray(Image.open(path).convert('L'), dtype=np.float32)
        clear, raised, cast = map(luminance, ('clear','raised','cast'))
        h, w = clear.shape
        y, x = np.ogrid[:h, :w]
        edge = np.minimum(np.minimum(x, w-1-x)/w, np.minimum(y, h-1-y)/h)
        fade = smooth(0, .16, edge)
        loss = gaussian_filter(1 - cast / np.maximum(1, raised), .85)
        opacity = np.clip(loss - .012, 0, .86)
        opacity = 1 - (1-opacity)**(1.36 if mode == 'day' else 1.2)
        tiles.append(np.rint(255 * opacity * fade).astype('uint8'))

        # Transparent midtones preserve the interactive quartz. Taper sampling
        # noise below one display level and keep the two polarities distinct.
        delta = gaussian_filter(raised - clear, .9)
        amount = np.maximum(0, np.abs(delta) - 1.25)
        headroom = np.where(delta > 0, 255-clear, clear)
        strength = np.minimum(.46, amount / np.maximum(35,headroom)) * fade
        center = (slice(h//4,h//4+h//2),slice(w//4,w//4+w//2))
        strength[center] *= 1 - np.asarray(exposed.resize((w//2,h//2)))/255
        tint = np.where((delta > 0) & (strength > .5/255), 255, 0).astype('uint8')
        relief.append(np.stack((tint,tint,tint,np.rint(255*strength).astype('uint8')),axis=-1))
    # The live bed already casts the amber shadow from the height scans.
    # Only attenuate the sky here. On the lit face the lamp replaces most
    # of that sky, measured by the red gain between the two night passes.
    def red(mode):
        return np.asarray(Image.open(src/f'{name}-{mode}-cast.png').getchannel('R'), dtype=np.float32)
    amber = gaussian_filter(smooth(10, 105, red('night') - red('moon')), 1.2)
    tiles[1] = np.rint(tiles[2] * (1 - .88 * amber)).astype('uint8')
    shadow = Image.new('RGBA', (w, 3*h))
    # The day receiver keeps the blue skylight left in the sun's shadow.
    shadow.paste((12,31,48,0),(0,0,w,h))
    shadow.putalpha(Image.fromarray(np.vstack(tiles)))
    folder = 'garden' if name == 'pebble' else 'stones'
    # These masks have only a few ink colours. Lossless WebP is smaller
    # and preserves the exact tint and opacity at the edge of each ridge.
    for kind,sheet in [('receiver',shadow), ('relief',Image.fromarray(np.vstack(relief)))]:
        base = name+'-'+kind
        layers[name][kind] = dict(**save(sheet,base,Path('public')/folder/(base+'.webp'),lossless=True),
            tiles=modes,tileSize=[w,h],anchor=[w/2,h/2],size=[2*d for d in layers[name]['size']])

atlas=np.vstack([np.load(src/(n+'.npy')) for n in hero])
height=Image.fromarray(np.uint8(np.rint(atlas.clip(0,1)*255)))
publish(height,masters/'heights.png')
publish(height,Path('public/stones/heights.webp'),lossless=True,method=6)
manifest['heights']=dict(png='masters/heights.png',webp='/stones/heights.webp',dimensions=height.size,
                         tiles=hero,unit='255 = one crop width above ground')
assert np.array_equal(height,Image.open('public/stones/heights.webp').convert('L'))

if stones_only:
    # Preserve the rest of the last full export, including the shoreline.
    path = masters.parent / 'manifest.json'
    previous = json.loads(path.read_text())
    for name in hero:
        previous['layers'][name] = layers[name]
    previous['heights'] = manifest['heights']
    path.write_text(json.dumps(previous, indent=2)+'\n')
    raise SystemExit

# Use the camera exposure for the full-width bank and the underwater
# fragments. Resize once so both halves share the same antialiased edge.
crop=json.loads((src/'stone-crop.json').read_text())
box=crop['box']
# Keep the full resolution of the measured stone surfaces in the close-up.
# Shadow renders are softer and still use two samples per centimetre.
density=3
target=tuple(density*n for n in box[2:])
combined={'center':box[:2],'size':box[2:],'anchor':[n/2 for n in target]}
distance=shore_distance(target,box)
depth=surface_depth(box,target,crop['level'],distance)
immersed=smooth(-.004,.006,depth)*smooth(-1,4,distance)
# Retain a little fixed stone detail through the first 25 mm of water so
# the refracted sides meet the stationary crown even when a ripple passes.
film=smooth(-.004,.007,depth)*(1-smooth(.008,.025,depth))*smooth(6,15,distance)
# Even the shaded side catches a fine reflection at the waterline.
lip=gaussian_filter(immersed,1.15*density/2)
dy,dx=np.gradient(lip,2/density)
rim=4*lip*(1-lip)*smooth(8,19,distance)
gleam=np.clip(-1.7*dx-2.7*dy,.22*rim,1)*rim
wet={}
coverage=None
for mode in ('day','night','grey','shadow'):
    base='suhama-'+mode
    source=Image.open(src/(base+'.png'))
    if mode=='shadow':
        alpha=source.convert('L').point(lambda x:max(0,249-x)*.47).filter(ImageFilter.GaussianBlur(1.15))
        alpha=alpha.resize(target,Image.Resampling.BICUBIC)
        canvas=Image.new('RGBA',target,(18,35,53,0))
        # A separate shadow tile follows the submerged stones through refraction.
        wet_shadow=smooth(2,20,distance)
        wet[mode]=Image.new('RGBA',target,(20,26,24,0))
        wet[mode].putalpha(Image.fromarray(np.uint8(np.asarray(alpha)*wet_shadow*np.exp(-np.maximum(0,distance)/69))))
        canvas.putalpha(Image.fromarray(np.uint8(np.asarray(alpha)*(1-wet_shadow))))
    else:
        canvas=source.convert('RGBA').resize(target,Image.Resampling.LANCZOS)
        if coverage is None:
            raw=np.asarray(canvas.getchannel('A'))
            coverage=Image.fromarray(np.uint8(raw*(1-immersed*(1-.46*film))))
            transmission=np.exp(-5.4*np.maximum(0,depth))*(1-smooth(64,92,distance))
            # Continue the refracted stone under the rim so ripples cannot
            # pull a strip of open water between the two layers.
            submerged_alpha=Image.fromarray(np.uint8(raw*transmission*smooth(-.028,.002,depth)*smooth(-2,2,distance)))
        wet[mode]=canvas.copy()
        wet[mode].putalpha(submerged_alpha)
        sky=[40,76,108] if mode=='night' else [168,194,190]
        rgb=np.asarray(canvas.convert('RGB'),dtype=np.float32)
        edge=rgb*(1-.52*rim[:,:,None])+gleam[:,:,None]*sky
        canvas=Image.fromarray(np.uint8(edge.clip(0,255)))
        canvas.putalpha(coverage)
    path=Path('public/shore')/(('suhama' if mode=='day' else base)+'.webp')
    if mode=='grey':
        publish(canvas,masters/(base+'.png'))
        combined[mode]={'png':'masters/'+base+'.png','dimensions':canvas.size}
        if study: publish(canvas,Path('public/shore/suhama.webp'),quality=87)
    else:
        combined[mode]=save(canvas,base,path,89)
manifest['shoreStrip']=combined
shadows['suhama']={'left':'0%','top':'0%','width':'100%','height':'100%'}

# Keep aligned lossless underwater masters. The pond samples only the
# narrow band that intersects the water. Three tiles share one GPU upload.
wet_info={'center':box[:2],'size':box[2:],'anchor':combined['anchor'],'waterLevelMetres':crop['level']}
for mode,im in wet.items():
    name='shallows-'+mode
    path=masters/(name+'.png')
    publish(im,path)
    wet_info[mode]={'png':'masters/'+path.name,'dimensions':im.size}
left=round((box[2]/2-box[0])*density)
top=round((crop['base']-80-box[1]+box[3]/2)*density)
atlas=Image.new('RGBA',(1440,768))
for i,mode in enumerate(('grey' if study else 'day','night','shadow')):
    tile=wet[mode].crop((left,top,left+1440*density,top+256*density))
    atlas.paste(tile.resize((1440,256),Image.Resampling.LANCZOS),(0,i*256))
publish(atlas,Path('public/garden/shallows.webp'),quality=88,method=5,exact=True)
wet_info['atlas']={'webp':'/garden/shallows.webp','dimensions':atlas.size,'topLeft':[0,crop['base']-80],
                   'tiles':['day','night','shadow'],'tileSize':[1440,256]}
manifest['shallows']=wet_info

# Recover lamp-only radiance from the reduced-exposure diffuse receiver.
light=np.array(Image.open(src/'spill.png'),dtype=float)[:,:,0]*16/255
y,x=np.indices(light.shape)
edge=np.clip((470-np.hypot(x-469.5,y-469.5))/145,0,1)
a=1-np.exp(-.56*light)
spill=Image.new('RGBA',light.shape,(255,151,56,0))
spill.putalpha(Image.fromarray(np.uint8(224*a*edge)).filter(ImageFilter.GaussianBlur(5)))
manifest['spill']=dict(**save(spill,'spill',Path('public/garden/spill.webp'),lossless=True),center=[1296,302],anchor=[470,470],size=[940,940])
manifest['sand']=dict(png='masters/quartz.png',webp='/sand.webp',dimensions=[1024,1024],anchor=[0,0])
sky=np.load(src/'canopy-sky.npy')
manifest['canopy']={}
for layout,base in [('landscape','canopy'),('portrait','canopy-portrait')]:
    image=canopy(sky,layout=='portrait')
    manifest['canopy'][layout]=save(image,base,Path('public/garden')/(base+'.webp'),91)
manifest['pebbleArchive']='pebbles.zip'
with zipfile.ZipFile(masters.parent/'pebbles.zip','w',zipfile.ZIP_DEFLATED) as archive:
    parts={name:individual_pebbles(name,item,archive) for name,item in layers.items() if 'pebblesXYDiameter' in item}
    archive.writestr('manifest.json',json.dumps(parts,indent=2))
Path('src/lib/garden-shadows.json').write_text(json.dumps(shadows,indent=2)+'\n')
Path('design/garden/manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
