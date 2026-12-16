"""Acquire the CC0 garden scans and prepare a cool mineral albedo."""
from pathlib import Path
import hashlib
import io
import json
from urllib.request import Request, urlopen
import zipfile

import numpy as np
from PIL import Image, ImageFile

root = Path("build/rock")
(root / "textures").mkdir(exist_ok=True, parents=True)


def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "PersonalWebsiteGarden/1.0"}), timeout=90) as f:
        return f.read()


def download(file, folder):
    path = folder / Path(file["url"]).name
    cached = path.exists()
    data = path.read_bytes() if cached else fetch(file["url"])
    if hashlib.md5(data).hexdigest() != file["md5"]:
        raise ValueError(f"Check download of {path}")
    if not cached:
        path.write_bytes(data)


def channels(archive, maps):
    """Keep only the verified PBR channels used in the packed scene."""
    if all((root / name).exists() and hashlib.sha256((root / name).read_bytes()).hexdigest() == digest
           for name, digest in maps.items()):
        return
    data = fetch("https://ambientcg.com/get?file=" + archive)
    with zipfile.ZipFile(io.BytesIO(data)) as files:
        for name, checksum in maps.items():
            contents = files.read(name)
            if hashlib.sha256(contents).hexdigest() != checksum:
                raise ValueError(f"Check download of {name}")
            (root / name).write_bytes(contents)


gltf = json.loads(fetch("https://api.polyhaven.com/files/rock_moss_set_01"))["gltf"]["8k"]["gltf"]
for file in [gltf, *gltf["include"].values()]:
    download(file, root / "textures" if file["url"].endswith("jpg") else root)

# Use the lossless roughness and 16-bit displacement maps from each PNG
# archive. The matching JPEG colour and normals keep the scene portable.
channels("Rock050_1K-PNG.zip", {
    "Rock050_1K-PNG_AmbientOcclusion.png": "bf8faedd248f998045f7edf697ab50307cae2a1c3f5dd196a160f3013a76a329",
    "Rock050_1K-PNG_Displacement.png": "0ce3a7a8e3023c460cc8810a985d666efb6507a97801767f1125625db31efaa8",
    "Rock050_1K-PNG_Roughness.png": "3300a849660649170e52080842b7a8e74345a41ef66e91c6dfc5571737e30fba",
})
# Keep the full resolution and precision of the occluded samples. The shader
# uses only the deficit below 230/255, so open surfaces can share one value.
with Image.open(root / "Rock050_1K-PNG_AmbientOcclusion.png") as ao:
    recesses = np.maximum(230 - np.asarray(ao.convert("L"), dtype=np.int16), 0)
    Image.fromarray(recesses.astype(np.uint8)).save(root / "Rock050-cavities.png", optimize=True)
channels("Rock050_1K-JPG.zip", {
    "Rock050_1K-JPG_Color.jpg": "6d0e6458909008a46efe1b2dffe92bfde48880c8f7003aa2174e1153478ab2a1",
    "Rock050_1K-JPG_NormalGL.jpg": "d2e47f8a790d8185cee45ff888e59c730cf001c37908ca6f15585fe8d5ac20e9",
})
channels("Moss001_1K-PNG.zip", {
    "Moss001_1K-PNG_Displacement.png": "90e80bf5a19221cc7bbbdfe994dee86a7c6ebf411b97adfa63e956a64eba0e51",
    "Moss001_1K-PNG_Roughness.png": "46fdb7aa01489643f02f0a8f549f0c84cb527c4346590bec99ff52f77413c3a1",
})
channels("Moss001_1K-JPG.zip", {
    "Moss001_1K-JPG_Color.jpg": "cbea8a60833b60f8bdc3073e48ba9d3963efe35dc5cca9c4d47a5a6874c6f898",
    "Moss001_1K-JPG_NormalGL.jpg": "007cc53876eeca3a522d84e99a9495584fc15ce7e21f8b0e24dd266f2f7e591a",
})

rgb = np.asarray(Image.open(next(root.glob("textures/*diff_8k.jpg"))), dtype=np.float32)
r, g, b = rgb.transpose(2, 0, 1)
# Preserve the measured lichen distribution, with exposed granite in cool greys.
moss = np.clip((g - b - 1.12*(r - g) - 8) / 22, 0, 1)
value = (.28*r + .6*g + .12*b - 78)*1.13 + 80
out = np.stack([value*(.94 - .02*moss), value*(.98 + .23*moss), value*(1.01 - .55*moss)], axis=-1)
# Optimise the JPEG coding tables without changing any decoded pixels.
# Pillow needs a large encoder buffer for the full-resolution scan.
ImageFile.MAXBLOCK = max(ImageFile.MAXBLOCK, out.size)
Image.fromarray(np.uint8(out.clip(0,255))).save(root/"Schist.jpg",quality=96,subsampling=0,optimize=True,progressive=True)
np.save(root/"moss.npy", moss[::4,::4])
