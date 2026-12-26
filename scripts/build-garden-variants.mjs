// Run after repacking the Blender masters. Keep the original WebPs for
// large displays. Receiver atlases contain three equally tall exposures.
import sharp from "sharp";

// The sand canvas uses one cell per CSS pixel, even on high-DPI phones.
// Crop the visible columns starting at the same world origin as Sand.
await sharp("design/garden/masters/quartz.png")
  .extract({ left: 1024 - 720, top: 0, width: 480, height: 1024 })
  .webp({ quality: 87, effort: 5 })
  .toFile("public/sand-480.webp");

async function variant(name, exposure, width, rows = 1) {
  const source = sharp(`design/garden/masters/${name}-${exposure}.png`);
  const info = await source.metadata();
  if (width >= info.width) return;
  const height = rows * Math.round(info.height * width / (rows * info.width));
  const suffix = exposure === "day" ? "" : `-${exposure}`;
  const dir = name.startsWith("stone") ? "stones" : "garden";
  await source.resize(width, height, { fit: "fill" })
    .webp({ quality: name.startsWith("cherry") ? 88 : 93, alphaQuality: 100, smartSubsample: !name.startsWith("cherry"), effort: 6 })
    .toFile(`public/${dir}/${name}${suffix}-${width}.webp`);
}

for (const [name, width] of [["cherry-mobile", 480], ["cherry", 768]]) {
  for (const light of ["day", "night"]) await variant(name, light, width);
}

for (const [name, width] of [["stone-1", 320], ["stone-2", 200], ["pebble", 88]]) {
  for (const light of ["day", "night", "moon"]) await variant(name, light, width);
  for (const layer of ["receiver", "relief"]) await variant(name, layer, width * 2, 3);
}
