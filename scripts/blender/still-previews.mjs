// Encode review copies from the full-depth Cycles renders. Never ship
// the full camera frames as backgrounds in the interactive garden.
import sharp from "sharp";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";

const compare = process.argv.includes("--compare");
const folder = compare ? "build/cycles-check" : "design/garden/cycles";
const dest = compare ? "design/garden/cycles/details" : folder;
await mkdir(dest, { recursive: true });
const frames = compare
  ? ["hero-night-raw", "hero-night", "bank-day-raw", "bank-day"]
  : ["hero-day", "hero-night", "bank-day", "bank-night"];

for (const name of frames) {
  const source = sharp(`${folder}/${name}.png`);
  const { width, height, depth, channels } = await source.metadata();
  assert.equal(depth, "ushort", name);
  assert.equal(channels, 3, name);
  if (!compare) assert.deepEqual([width, height], [2880, 1800], name);
  const options = compare ? { lossless: true } : { quality: 95, smartSubsample: true };
  const info = await source.webp({ ...options, effort: 5 }).toFile(`${dest}/${name}.webp`);
  console.log(`${name}  ${width} × ${height}  ${info.size} bytes`);
}
