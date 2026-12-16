// Compare the actual canvas shader with paired 16-bit Cycles receivers.
// Run after scripts/blender/raked_sand.py, or use render.py --sand.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { createSandLamp, PITCH, Sand } from "../src/lib/sand.ts";

const folder = "build/raked-sand";
const { width: w, height: h, pitch, cases, lamp } = JSON.parse(await readFile(folder + "/setup.json", "utf8"));
assert.equal(pitch, PITCH);
const light = createSandLamp({
  x: w / 2 + lamp[0] - .5, y: h / 2 + lamp[1] - .5, height: lamp[2],
}, [], null);
// Compare the physical response before the display contrast used on textured sand.
light.shadowContrast = 0;
const sand = new Sand(w, h, { w: 1, h: 1, data: new Uint8ClampedArray([224, 215, 196, 255]) });
const region = { x: 0, y: 0, w, h };
const frame = () => ({ data: new Uint8ClampedArray(w * h * 4) });

async function receiver(name) {
  const { data, info } = await sharp(`${folder}/${name}.png`).toColourspace("rgb16")
    .raw({ depth: "ushort" }).toBuffer({ resolveWithObject: true });
  assert.deepEqual([info.width, info.height, info.channels], [w, h, 3]);
  return new Uint16Array(data.buffer, data.byteOffset, w * h * 3);
}

for (const mode of ["day", "night"]) {
  const source = mode === "night" ? light : undefined;
  const clear = await receiver(mode + "-flat-0");
  if (source) {
    // Sample matching patches on the four axes, away from the grooves.
    // Reference colours come from the original left side of the disk.
    for (const [radius, rgb] of [[1, [234, 195, 171]], [2, [182, 147, 131]]]) {
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const cx = Math.round(light.x + .5 + dx * radius * light.height);
        const cy = Math.round(light.y + .5 + dy * radius * light.height);
        const sum = [0, 0, 0];
        for (let y = cy - 6; y < cy + 6; y++) {
          for (let x = cx - 6; x < cx + 6; x++) {
            for (let c = 0; c < 3; c++) sum[c] += clear[3 * (y * w + x) + c];
          }
        }
        assert.ok(sum.every((v, i) => Math.abs(v / (144 * 257) - rgb[i]) < 3),
          `Cycles lantern colour at ${cx}, ${cy}`);
      }
    }
  }
  const flat = frame(), image = frame();
  sand.height.fill(0);
  sand.shade(flat, region, source);
  for (const [profile, degrees, depth] of cases) {
    if (!depth) continue;
    const ref = await receiver(`${mode}-${profile}-${degrees}`);
    const angle = degrees * Math.PI / 180;
    const dx = -Math.sin(angle), dy = Math.cos(angle);
    if (profile === "tines") {
      // Use the real swept bar. A wide comb covers the whole receiver.
      const length = Math.hypot(w, h);
      const x = (w - 1) / 2, y = (h - 1) / 2;
      sand.beginStroke(x - dy * length, y + dx * length);
      sand.extendStroke([{ x: x + dy * length, y: y - dx * length, load: 1 }], 101, pitch);
      sand.endStroke();
    } else {
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const across = (x + .5 - w / 2) * dx + (y + .5 - h / 2) * dy;
          sand.height[y * w + x] = depth / .012 * Math.cos(2 * Math.PI * across / pitch);
        }
      }
    }
    sand.shade(image, region, source);
    // Measure the change from flat, excluding the camera filter's edge.
    // The daylight CSS filter scales the canvas contrast by .69 × 1.195.
    let error = 0, count = 0;
    for (let y = 5; y < h - 5; y++) {
      for (let x = 5; x < w - 5; x++) {
        const k = y * w + x;
        for (let c = 0; c < 3; c++) {
          const actual = (image.data[4*k + c] - flat.data[4*k + c]) * (source ? 1 : .69 * 1.195);
          const expected = (ref[3*k + c] - clear[3*k + c]) / 257;
          error += Math.abs(expected - actual);
          count++;
        }
      }
    }
    const name = `${mode} ${profile} ${degrees}°`;
    console.log(`${name}  mean absolute RGB error ${(error / count).toFixed(3)} / 255`);
    assert.ok(error / count < 1.5, name);
  }
}
