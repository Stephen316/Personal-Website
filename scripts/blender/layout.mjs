// Run from the repository root with Node 24.
import { placePiece, SHORE_PIECES, STONE_BANK, shoreAt, shoreBase } from "../../src/lib/shoreline.ts";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("build/garden", { recursive: true });
const bounds = p => {
  const {left, top, width, height} = placePiece(p, 1440, 900);
  return [left + width / 2, top + height / 2, width, height];
};
const pieces = SHORE_PIECES.map(bounds);
const stoneCrop = bounds(STONE_BANK);
const base = shoreBase(1440, 900);
const water = Array.from({length: 1701}, (_, i) => shoreAt(i - 120, 1440, 900));
writeFileSync("build/garden/layout.json", JSON.stringify({pieces, water, stoneCrop, base}));
console.log(pieces);
