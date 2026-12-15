// Run with Node 24 from the repository root.
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import test from "node:test";
import sharp from "sharp";
import { lakebedFrame, shoreFrame } from "../src/lib/shoreline.ts";

const wide = sharp("public/garden/lakebed.webp");
const narrow = sharp("public/garden/lakebed-narrow.webp");

test("the two stills are smaller than the pond maps and follow the page proportions", async () => {
  const aspect = async (suffix) => {
    const still = `public/garden/pond-still${suffix}.webp`;
    const map = `public/garden/lakebed${suffix}.webp`;
    const { width, height } = await sharp(still).metadata();
    assert.ok(statSync(still).size < statSync(map).size);
    return width / height;
  };
  assert.ok(await aspect("-narrow") < await aspect(""));
});

test("the phone crop continues the same stones farther down the pond", async () => {
  const a = await wide.metadata();
  const b = await narrow.metadata();
  assert.ok(b.width < a.width && b.height / b.width > a.height / a.width);
  // Compare just the shared area, allowing for different WebP compression.
  const shared = (image, width) => image.clone()
    .extract({ left: 0, top: 0, width, height: width * a.height / a.width })
    .resize(192).raw().toBuffer();
  const desktop = await shared(wide, a.width);
  const phone = await shared(narrow, b.width);
  assert.equal(phone.length, desktop.length);
  const error = phone.reduce((sum, value, i) => sum + Math.abs(value - desktop[i]), 0);
  assert.ok(error / phone.length < 4);
});

test("the reference shoreline crosses the lakebed at the same row in both crops", async () => {
  const { base } = shoreFrame(1440, 900);
  for (const image of [wide, narrow]) {
    const { width, height } = await image.metadata();
    const bed = lakebedFrame(1440, 900, base + 2544, base, width / height);
    assert.equal(bed.left, -48);
    assert.equal(bed.top, base - 186);
    assert.equal(bed.width, 1536);
  }
});

test("one undistorted lakebed covers the bank, long project lists and direct project visits", async () => {
  const layouts = [
    [320, 620, 4200], [390, 844, 3580], [740, 885, 3440], [768, 1024, 3360],
    [1024, 768, 2700], [1440, 900, 2544], [2560, 1500, 3000],
  ];
  for (const [w, vh, depth] of layouts) {
    const { width, height } = await (w < 760 ? narrow : wide).metadata();
    const shore = shoreFrame(w, vh);
    for (const base of [shore.base, null]) {
      const bottom = base === null ? vh : base + depth;
      const bed = lakebedFrame(w, vh, bottom, base, width / height);
      assert.ok(Math.abs(bed.width / bed.height - width / height) < 1e-6);
      assert.ok(bed.left < 0 && bed.left + bed.width > w);
      assert.ok(bed.top < (base === null ? 0 : base - shore.amp));
      assert.ok(bed.top + bed.height > bottom);
    }
  }
});
