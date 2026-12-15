"""Pack the Cycles night passes into a single silent, seekable clip."""
import json
from pathlib import Path
from subprocess import run

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter


folder = Path('build/lantern-swing')
clip = Path('public/garden/lantern-swing.mp4')
swing = json.loads(Path('src/lib/lantern-swing.json').read_text())


def irradiance(i):
    # Remove the black level and suppress sub-cell sampling noise. The
    # lamp's centre stays at pixel (96, 96) after downsampling.
    raw = np.asarray(Image.open(folder / f'ground-{i:02d}.png'), dtype=np.float32)
    return gaussian_filter(raw - np.median(raw[:, -8:]), 1.5)


unit = irradiance(0)[192:194, 192:194].mean()
for i in range(swing['frames']):
    # Give the faint edge as many levels as the hotspot using the same
    # curve as lightIndex in sand.ts. The grain never enters the codec.
    power = np.maximum(0, irradiance(i) / unit)
    beam = Image.fromarray(np.rint(255 * power / (power + .08)).astype('uint8'))
    frame = Image.new('RGB', (384, 192))
    frame.paste(beam.resize((192, 192), Image.Resampling.LANCZOS))

    # Extend a few pixels of colour underneath the site's stone silhouette
    # so 4:2:0 sampling won't leave a black seam against the lit sand.
    stone = np.asarray(Image.open(folder / f'stone-{i:02d}.png').convert('RGBA'))
    gap, nearest = distance_transform_edt(stone[:, :, 3] < 128, return_indices=True)
    rgb = stone[tuple(nearest)][:, :, :3].copy()
    rgb[gap > 10] = 0
    frame.paste(Image.fromarray(rgb).resize((192, 192), Image.Resampling.LANCZOS), (192, 0))
    frame.save(folder / f'light-{i:02d}.png')

run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y',
     '-framerate', f"{1000 * swing['frames']}/{swing['duration']}",
     '-i', folder / 'light-%02d.png', '-frames:v', str(swing['frames']),
     '-an', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryslow',
     '-crf', '20', '-g', str(swing['frames']), '-movflags', '+faststart', clip], check=True)

# Check the delivered frames, including the dim end of the swing.
decoded = run(['ffmpeg', '-loglevel', 'error', '-i', clip, '-pix_fmt', 'rgb24',
               '-f', 'rawvideo', '-'], capture_output=True, check=True).stdout
frames = np.frombuffer(decoded, dtype=np.uint8).reshape(swing['frames'], 192, 384, 3)
reference = np.stack([np.asarray(Image.open(folder / f'light-{i:02d}.png')) for i in range(len(frames))])
error = np.abs(frames.astype(np.float32) - reference)
ground, stone = error[:, :, :192].mean(), error[:, :, 192:].mean()
assert ground < 1 and stone < 3, (ground, stone)
assert frames[-1, :, 192:, 0].mean() < frames[0, :, 192:, 0].mean()
print(f'{clip} ({clip.stat().st_size:,} bytes), mean RGB error / 255 on ground {ground:.2f}, stone {stone:.2f}')
