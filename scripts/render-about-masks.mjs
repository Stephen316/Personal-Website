// Bake the camera overlap and daylight canopy fades once. Only alpha is
// sampled. The sand, stones, rake marks and light stay at their native sizes.
import sharp from "sharp";

function ramp(t, from, to) {
  return Math.max(0, Math.min(1, (t - from) / (to - from)));
}

async function mask(file, width, height, opacity) {
  const data = Buffer.alloc(width * height * 4, 255);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      data[4 * (y * width + x) + 3] = Math.round(255 * opacity((x + .5) / width, (y + .5) / height));
    }
  }
  await sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ lossless: true, effort: 6 }).toFile(`public/garden/${file}.webp`);
}

// The bottom eighth spans --overlap in AboutView.css. The fully opaque
// area above it covers the bio even on a short screen. Combine the two
// original gradients by multiplying their remaining transparencies.
await mask("sand-join", 160, 8 * 112, (u, v) => {
  const y = 8 * v - 7;
  if (y <= 0) return 1;
  const r = Math.hypot((u - .84) / .75, y);
  const lamp = (ramp(r, .14, .32) + 8 * ramp(r, .32, .62) + 6 * ramp(r, .62, .98)) / 15;
  const edge = (2 * ramp(y, 0, .16) + 10 * ramp(y, .16, .46) + 3 * ramp(y, .46, .64)) / 15;
  return 1 - lamp * edge;
});

await mask("canopy-fade", 1, 256, (_, y) => 1 - ramp(y, .19, .55));
