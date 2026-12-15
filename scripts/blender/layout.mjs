// Run from the repository root with Node 24.
import { placePiece, SHORE_PIECES, SOURCE_SHORE, STONE_BANK, shoreAt } from "../../src/lib/shoreline.ts";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("build/garden", { recursive: true });
const bounds = p => {
  const {left, top, width, height} = placePiece(p, SOURCE_SHORE);
  return [left + width / 2, top + height / 2, width, height];
};
const pieces = SHORE_PIECES.map(bounds);
const stoneCrop = bounds(STONE_BANK);
const base = SOURCE_SHORE.base;
const water = Array.from({length: 1701}, (_, i) => shoreAt(i - 120, SOURCE_SHORE));
writeFileSync("build/garden/layout.json", JSON.stringify({pieces, water, stoneCrop, base}));
console.log(pieces);
