"""Download CC0 surface maps and bake micro-lighting for the dynamic sand."""
import hashlib
import json
from pathlib import Path
from urllib.request import Request, urlopen

from PIL import Image
import numpy as np
from scipy.ndimage import gaussian_filter

folder=Path('build/textures')
folder.mkdir(exist_ok=True,parents=True)
def fetch(url):
    with urlopen(Request(url,headers={'User-Agent':'PersonalWebsiteGarden/1.0'})) as f:
        return f.read()

def download(path,record):
    if not path.exists():
        path.write_bytes(fetch(record['url']))
    if hashlib.md5(path.read_bytes()).hexdigest()!=record['md5']:
        raise ValueError(f'Check {path}')

for name in ['sand_02','sakura_bark','rosewood_veneer_02']:
    files=json.loads(fetch('https://api.polyhaven.com/files/'+name))
    if name=='sakura_bark':
        download(folder/'sakura_bark-Displacement.exr',files['Displacement']['1k']['exr'])
    for channel in (['Diffuse','nor_gl','AO'] if name=='sand_02' else ['Diffuse','Rough','nor_gl']):
        f=files[channel]['1k']['jpg']
        path=folder/(name+'-'+channel+'.jpg')
        download(path,f)

garden=json.loads(fetch('https://api.polyhaven.com/files/studio_garden'))
download(folder/'studio_garden.hdr',garden['hdri']['1k']['hdr'])

def sample(kind,mode):
    return np.asarray(Image.open(folder/('sand_02-'+kind+'.jpg')).convert(mode),dtype=np.float32)

# The bed is pale quartz. Retain the photographed distribution of grains
# and local colour, remove large changes in exposure, and light the scan
# in tangent space. Rake relief and shadows are still calculated by Sand.
diffuse=sample('Diffuse','RGB')
lum=diffuse@np.array([.27,.64,.09],dtype=np.float32)
high=lum-gaussian_filter(lum,11,mode='wrap')
n=sample('nor_gl','RGB')/127.5-1
cosine=n@np.array([-.288,.526,.8],dtype=np.float32)
ao=sample('AO','L')/255
def centered(v):
    return v-v.mean()
grain=.59*high+.24*centered(lum)+52*centered(cosine)+48*centered(ao)
grain=grain*(11.7/grain.std())
color=diffuse-lum[:,:,None]
tint=(color-color.mean((0,1)))*.46
rgb=np.array([224,215,196])+tint+grain[:,:,None]
im=Image.fromarray(np.uint8(rgb.clip(66,255)))
im.save('design/garden/masters/quartz.png')
im.save('public/sand.webp',quality=87,method=5)
print('Sand',im.size, np.asarray(im).mean((0,1)),np.asarray(im).std((0,1)))
