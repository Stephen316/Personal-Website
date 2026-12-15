"""Acquire Kless Gyzen's CC0 scan and prepare a cool mineral albedo."""
from pathlib import Path
import hashlib
import json
from urllib.request import Request, urlopen

import numpy as np
from PIL import Image

root = Path("build/rock")
(root / "textures").mkdir(exist_ok=True, parents=True)
def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "PersonalWebsiteGarden/1.0"})) as f:
        return f.read()

gltf = json.loads(fetch("https://api.polyhaven.com/files/rock_moss_set_01"))["gltf"]["8k"]["gltf"]
for file in [gltf, *gltf["include"].values()]:
    path = root / ("textures" if file["url"].endswith("jpg") else "") / Path(file["url"]).name
    if not path.exists():
        path.write_bytes(fetch(file["url"]))
    if hashlib.md5(path.read_bytes()).hexdigest() != file["md5"]:
        raise ValueError(f"Check download of {path}")

rgb = np.asarray(Image.open(next(root.glob("textures/*diff_8k.jpg"))), dtype=np.float32)
r, g, b = rgb.transpose(2, 0, 1)
# Preserve the measured lichen distribution, with exposed granite in cool greys.
moss = np.clip((g - b - 1.12*(r - g) - 8) / 22, 0, 1)
value = (.28*r + .6*g + .12*b - 78)*1.13 + 80
out = np.stack([value*(.94 - .02*moss), value*(.98 + .23*moss), value*(1.01 - .55*moss)], axis=-1)
Image.fromarray(np.uint8(out.clip(0,255))).save(root/"Schist.jpg",quality=96,subsampling=0)
np.save(root/"moss.npy", moss[::4,::4])
