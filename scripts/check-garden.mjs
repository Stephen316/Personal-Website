// Run with Node 24 from the repository root.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { keepKoiClear, koiBank, KOI_FLOATS_PER_FISH, MAX_KOI_BEND, makeSchool, scatter, updateSchool, writeKoiMesh } from "../src/lib/koi.ts";
import { lampOffset, lanternPin, swingFrames, swingLightFrames } from "../src/lib/lanternArc.ts";
import { boulderRadius, CELLS, createSandLamp, drawReceiver, mulberry32, rakePitch, Sand, SIDE, stoneBox, writeSpill } from "../src/lib/sand.ts";
import { Rake } from "../src/lib/rake.ts";
import { gardenHeight, groovesTop, placePiece, shoreAt, shoreFrame, SOURCE_SHORE, WEB_BANK } from "../src/lib/shoreline.ts";

const json = path => JSON.parse(readFileSync(path, "utf8"));
const bank = json("src/lib/koi-bank.json");
const atlas = json("public/koi/atlas.json");
const kinds = atlas.fish.map(fish => {
  const part = ([x, y, w, h]) => ({
    u0: x / atlas.width, v0: y / atlas.height, u1: (x + w) / atlas.width, v1: (y + h) / atlas.height,
    aspect: h / w, rel: w / fish.body[2],
  });
  return { body: part(fish.body), tail: part(fish.tail), pec: part(fish.pec), pelvic: part(fish.pelvic) };
});

const flat = pitch => new Sand(720, 340, { w: 1, h: 1, data: new Uint8ClampedArray([224, 215, 196, 255]) }, pitch);
const at = (bed, x, y = 160) => bed.height[y * bed.w + x];
const pixels = bed => ({ data: new Uint8ClampedArray(bed.w * bed.h * 4) });
const full = bed => ({ x: 0, y: 0, w: bed.w, h: bed.h });
function rake(points, bed = flat(), batch = 1, spacing = 14.04) {
  const tool = new Rake(bed, 7, spacing);
  points.forEach((p, i) => {
    tool.move(...p);
    if ((i + 1) % batch === 0) tool.flush();
  });
  tool.end();
  return bed;
}

test("reusing stroke tags preserves earlier grooves and the tip noise sequence", () => {
  const bed = rake([[60, 160, 0], [300, 160, 200]]);
  const fresh = flat();
  fresh.height.set(bed.height);
  // Match stroke counts, but only the first bed has a previous stroke
  // in the crossing area. The next pass reuses the first stroke's tag.
  for (const surface of [bed, fresh]) {
    for (let i = surface === bed ? 1 : 0; i < 255; i++) {
      surface.beginStroke(10, 10);
      surface.endStroke();
    }
    rake([[180, 60, 0], [180, 260, 200]], surface);
  }
  assert.equal(bed.strokeSeed, 512);
  assert.deepEqual(bed.height, fresh.height);
});

test("the cream bed and the lantern keep the original left-hand colours in every direction", () => {
  const bed = flat();
  const img = pixels(bed);
  const sample = (x, y) => {
    const offset = (y * bed.w + x) * 4;
    return Array.from(img.data.slice(offset, offset + 3));
  };
  bed.shade(img, full(bed));
  assert.deepEqual(sample(350, 160), [224, 215, 196]);
  const lamp = createSandLamp({ x: 360, y: 170, height: 30 }, [], null);
  bed.shade(img, full(bed), lamp);
  assert.deepEqual(sample(10, 160), [79, 97, 114]);
  // Sample the old left-hand falloff from the inner glow out to its tail.
  // Include off-axis points so a square or elliptical pool would fail.
  for (const [r, rgb] of [
    [15, [247, 213, 188]], [30, [232, 189, 160]], [60, [176, 137, 119]],
    [90, [128, 113, 111]], [120, [104, 104, 111]], [150, [93, 101, 112]],
  ]) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [.6, .8], [-.8, -.6]]) {
      const colour = sample(lamp.x + dx * r, lamp.y + dy * r);
      assert.ok(colour.every((v, i) => Math.abs(v - rgb[i]) <= 1), `colour at ${dx}, ${dy}, radius ${r}`);
    }
  }
});

test("the sun favours the same wall across the bed, the lantern reverses it", () => {
  const bed = flat();
  const img = pixels(bed);
  const light = createSandLamp({ x: 360, y: 170, height: 85 }, [], null);
  const samples = [60, 170, 280];
  const slope = sign => {
    for (const y of samples) {
      bed.height[(y + 1) * bed.w + 360] = .4 * sign;
      bed.height[(y - 1) * bed.w + 360] = -.4 * sign;
    }
    return [undefined, light].map(lamp => {
      bed.shade(img, full(bed), lamp);
      return samples.map(y => img.data[4 * (y * bed.w + 360)]);
    });
  };
  const [day, night] = slope(1);
  const [otherDay, otherNight] = slope(-1);
  assert.ok(day.every((r, i) => r - otherDay[i] >= 18));
  assert.ok(night[0] < otherNight[0] - 25);
  assert.equal(night[1], otherNight[1]);
  assert.ok(night[2] > otherNight[2] + 25);
});

test("a tall stone blocks the amber spill without blocking the sky or the rake", () => {
  const bed = flat();
  const img = pixels(bed);
  const source = { x: 500, y: 160, height: 100 };
  const stone = { x: 370, y: 160, r: 45, aspect: 1 };
  const atlas = { w: 1, h: 1, data: [255, 255, 255, 255] };
  const red = light => {
    bed.shade(img, full(bed), light);
    return [260, 465].map(x => img.data[(160 * bed.w + x) * 4]);
  };
  const clear = red(createSandLamp(source, [], null));
  const lamp = createSandLamp(source, [stone], atlas);
  const cast = red(lamp);
  assert.ok(cast[0] > 70 && cast[0] < clear[0] - 40);
  assert.equal(cast[1], clear[1]);
  rake([[80, 160, 0], [300, 160, 500]], bed);
  assert.ok(at(bed, 260) < -.5);
  const cut = cast[0] - red(lamp)[0];
  assert.ok(cut >= 8 && cut <= 12);
});

test("the moving light leaves a moonlit copy of the current rake marks behind", () => {
  const bed = flat();
  const lamp = createSandLamp({ x: 610, y: 160, height: 22 }, [], null);
  const still = pixels(bed), reference = pixels(bed);
  const moon = { x: 478, y: 28, image: { width: 242, height: 264, data: new Uint8ClampedArray(242 * 264 * 4) } };
  bed.shade(still, bed.takeDirty(true), lamp, moon);
  rake([[400, 160, 0], [670, 160, 480]], bed);
  bed.shade(still, bed.takeDirty(true), lamp, moon);
  bed.shade(reference, full(bed), { ...lamp, light: new Float32Array(SIDE * SIDE) });
  const { width, height, data } = moon.image;
  for (let y = 0; y < height; y++) {
    const start = ((y + moon.y) * bed.w + moon.x) * 4;
    assert.deepEqual(data.subarray(y * width * 4, (y + 1) * width * 4), reference.data.subarray(start, start + width * 4));
  }
  const center = 4 * (160 * bed.w + 610);
  assert.ok(still.data[center] - reference.data[center] > 100);
  assert.ok(reference.data[center] < reference.data[center + 7 * bed.w * 4] - 8);
});

test("the paper and lamp keep one fixed hinge through the entire pan and return", () => {
  const swing = json("src/lib/lantern-swing.json");
  assert.equal(lanternPin(135, 144), 307);
  for (const [width, gap] of [[60, 42], [135, 144], [135, 310]]) {
    const pin = lanternPin(width, gap);
    const arm = swingFrames(pin);
    const light = swingFrames(pin, true);
    // Both endpoints must have the same bracket offsets. Interpolating
    // those offsets would turn the second half of the arc into a slide.
    const bracket = frame => frame.transform.replace(/ rotate\([^)]+\)/g, "");
    for (const frame of [...arm, ...light]) assert.equal(bracket(frame), bracket(arm[0]));
    assert.ok(arm[1].transform.includes(`rotate(${swing.degrees}deg)`));
    assert.ok(light[1].transform.endsWith(`rotate(${-swing.degrees}deg)`));
    const radius = Math.hypot(pin, pin * swing.slope);
    for (let i = 0; i <= 100; i++) {
      const progress = i / 100;
      const shift = 240 * progress ** 2;
      const { x, y, angle } = lampOffset(progress, pin, shift);
      const dx = x - pin, dy = y + shift + pin * swing.slope;
      assert.ok(Math.abs(Math.hypot(dx, dy) - radius) < 1e-8);
      const bearing = Math.atan2(pin * swing.slope, -pin) + angle;
      assert.ok(Math.abs(dx - radius * Math.cos(bearing)) < 1e-8);
      assert.ok(Math.abs(dy - radius * Math.sin(bearing)) < 1e-8);
    }
    const end = lampOffset(1, pin, 0);
    assert.ok(end.angle < -Math.PI / 2 && end.x - width / 2 > gap);
    assert.equal(lampOffset(0, pin, 0).x, 0);
  }
});

test("the sand fades throughout the swing and the warm spill trails the lamp off screen", () => {
  for (const [width, gap] of [[50, 23], [58.5, 42.9], [135, 144], [135, 344]]) {
    const pin = lanternPin(width, gap);
    const { moon, spill } = swingLightFrames(pin, gap);
    // Both ends of the broad fade stay at the arm's endpoints on every screen.
    assert.deepEqual(moon.map((frame, i) => [frame.offset ?? i, frame.opacity]), [[0, 0], [1, 1]]);
    assert.deepEqual(spill.map(frame => frame.opacity), [1, 1, 0]);
    const crossing = spill[1].offset;
    assert.ok(0 < crossing && crossing < 1);
    assert.ok(Math.abs(lampOffset(crossing, pin, 0).x - gap) < 1e-8);
  }
});

test("the moving pool stays radial apart from the shadow of a fixed stone", () => {
  const source = { x: 500, y: 160, height: 100 };
  const stone = { x: 370, y: 160, r: 45, aspect: 1 };
  const atlas = { w: 1, h: 1, data: [255, 255, 255, 255] };
  const center = (SIDE * SIDE - 1) / 2;
  const behind = center - 2 * CELLS;
  const spill = pixels({ w: SIDE, h: SIDE });
  const opposite = center + 2 * CELLS;
  writeSpill(spill, createSandLamp(source, [stone], atlas));
  assert.equal(spill.data[4 * behind], 0);
  assert.ok(spill.data[4 * center] > 100);
  assert.ok(spill.data[4 * opposite] > 90);
  writeSpill(spill, createSandLamp({ ...source, y: 310 }, [stone], atlas));
  assert.equal(spill.data[4 * behind], spill.data[4 * opposite]);
  assert.ok(spill.data[4 * behind] > 90);
  assert.equal(spill.data[0], 0, "feather the outer edge to black");
});

test("outside the lantern pool, opposite sides of a stone face different open sky", () => {
  const bed = flat(10);
  const light = createSandLamp({ x: 650, y: 30, height: 45 }, [
    { x: 210, y: 200, r: 50, aspect: 1.06 },
  ], null);
  const img = pixels(bed);
  for (const x of [150, 270]) {
    bed.height[200 * bed.w + x - 1] = -.55;
    bed.height[200 * bed.w + x + 1] = .55;
  }
  bed.shade(img, full(bed), light);
  const blue = x => img.data[4 * (200 * bed.w + x) + 2];
  assert.ok(blue(150) > blue(270) + 7);
});

test("quick rake passes stay visible in shadow without changing the lantern pool", () => {
  const lamp = createSandLamp({ x: 650, y: 160, height: 60 }, [], null);
  for (const pitch of [10, 14.04]) {
    const bed = rake([[40, 160, 0], [680, 160, 180]], flat(pitch), 1, pitch);
    const img = pixels(bed);
    bed.shade(img, { x: 160, y: 160, w: 1, h: 10 }, lamp);
    const green = (x, y) => img.data[4 * (y * bed.w + x) + 1];
    const ridge = 160 + Math.round(pitch / 2);
    // Keep the cut above the grain but subtle before the CSS vignette.
    const contrast = green(160, ridge) - green(160, 160);
    assert.ok(contrast >= 10 && contrast <= 14);
    const pool = { x: 590, y: 120, w: 60, h: 80 };
    const lit = pixels(bed), reference = pixels(bed);
    bed.shade(lit, pool, lamp);
    bed.shade(reference, pool, { ...lamp, shadowContrast: 0 });
    assert.deepEqual(lit.data, reference.data);
  }
});

test("shore grooves and a fresh pass share a profile and reflect the same light", () => {
  for (const pitch of [10, 14.04]) {
    const preset = flat(pitch), drawn = flat(pitch);
    preset.rakeShore(() => 160 - 3 * pitch, () => 340, pitch);
    drawn.beginStroke(40, 160);
    drawn.extendStroke([{ x: 680, y: 160, load: 1 }], 7, pitch);
    drawn.endStroke();
    for (let y = 140; y <= 180; y++) {
      assert.ok(Math.abs(at(preset, 360, y) - at(drawn, 360, y)) < 1e-6);
    }
    const region = { x: 80, y: 155, w: 560, h: 11 };
    const a = pixels(preset), b = pixels(drawn);
    const litWall = y => {
      const lamp = createSandLamp({ x: 360, y, height: 60 }, [], null);
      preset.shade(a, region, lamp);
      drawn.shade(b, region, lamp);
      assert.deepEqual(a.data, b.data);
      const green = row => a.data[4 * (row * preset.w + 360) + 1];
      return green(162) - green(158);
    };
    assert.ok(litWall(90) > 15);
    assert.ok(litWall(230) < -15);
    assert.ok(litWall(-60) > 5);
    assert.ok(litWall(380) < -5);
    assert.equal(litWall(-260), 0);
    preset.shade(a, region);
    drawn.shade(b, region);
    assert.deepEqual(a.data, b.data);
  }
});

test("the stone rings match a full-depth pass and reset restores their shading", () => {
  const bed = flat();
  const lamp = createSandLamp({ x: 660, y: 160, height: 45 }, [], null);
  const stone = { x: 220, y: 160, r: 80, aspect: 1 };
  const reset = () => bed.rakeGarden([stone], 14.04, 310);
  const img = pixels(bed), reference = pixels(bed);
  reset();
  bed.shade(reference, full(bed), lamp);
  const centre = stone.x + 1.07 * stone.r + 2 * 14.04;
  bed.beginStroke(centre, 40);
  bed.extendStroke([{ x: centre, y: 280, load: 1 }], 7, 14.04);
  bed.endStroke();
  bed.shade(img, { x: 320, y: 160, w: 28, h: 1 }, lamp);
  for (let x = 320; x < 348; x++) {
    const i = 4 * (160 * bed.w + x);
    assert.deepEqual(img.data.subarray(i, i + 4), reference.data.subarray(i, i + 4));
  }
  rake([[40, 160, 0], [400, 160, 250]], bed);
  reset();
  bed.shade(img, full(bed), lamp);
  assert.deepEqual(img.data, reference.data);
});

function gardenStones(x, y, r) {
  const stone = (dx, dy, scale, aspect) => ({ x: x + dx * r, y: y + dy * r, r: scale * r, aspect });
  return [stone(0, 0, 1, 853 / 800), stone(-1.72, .42, .61, 303 / 520), stone(-.99, 1.31, .26, 291 / 280)];
}

test("both About stones keep the garden's tooth spacing and count as the page resizes", () => {
  for (const [w, h, rock, pebble, pitch, teeth] of [
    [390, 844, 101.4, 39, 10, 5],
    [1440, 900, 200, 72, 14.04, 7],
    [1920, 1080, 248, 96, 14.04, 7],
  ]) {
    assert.equal(rakePitch(w), pitch);
    // Sample horizontally where the outer edge is nearly vertical.
    for (const [kind, width, aspect, direction] of [["rock", rock, 303 / 520, 1], ["pebble", pebble, 291 / 280, -1]]) {
      const bed = flat(pitch);
      const stone = { x: 360, y: 170, r: width / 2.08, aspect };
      bed.rakeStone(stone, kind, pitch, boulderRadius(w, gardenHeight(w, h)));
      const cuts = [];
      for (let x = stone.x; x > 0 && x < bed.w - 1; x += direction) {
        const z = at(bed, x, stone.y);
        if (z < -.5 && z < at(bed, x - 1, stone.y) && z <= at(bed, x + 1, stone.y)) cuts.push(x);
      }
      assert.equal(cuts.length, teeth, kind);
      for (let i = 1; i < cuts.length; i++) {
        assert.ok(Math.abs((cuts[i] - cuts[i - 1]) * direction - pitch) <= 1, kind);
      }
    }
  }
});

test("the preset keeps the rake pitch through the upper turn and skips the gaps", () => {
  for (const [pitch, r, teeth] of [[10, 54.6, 5], [14.04, 130.5, 7]]) {
    const bed = flat(pitch);
    const stones = gardenStones(460, 160, r);
    const [main] = stones;
    const reset = () => bed.rakeGarden(stones, pitch, 310);
    reset();

    // Cross the rake where it turns up the left shoulder of the boulder.
    const y = Math.round(main.y - .81 * r);
    const cuts = [];
    for (let x = Math.round(main.x - .8 * r); x >= main.x - 1.78 * r; x--) {
      const z = at(bed, x, y);
      if (z < -.5 && z < at(bed, x - 1, y) && z <= at(bed, x + 1, y)) cuts.push(x);
    }
    assert.equal(cuts.length, teeth);
    for (let i = 1; i < cuts.length; i++) {
      assert.ok(Math.abs(cuts[i - 1] - cuts[i] - pitch) <= 1);
    }
    for (const [dx, dy] of [[-1.03, .22], [-1.04, .43], [-1.16, .85], [-1.19, .97], [-.84, 1.07]]) {
      assert.equal(at(bed, Math.round(main.x + dx * r), Math.round(main.y + dy * r)), 0);
    }
    const preset = bed.height.slice();
    rake([[50, y, 0], [600, y, 700]], bed, 1, pitch);
    reset();
    assert.deepEqual(bed.height, preset);
  }
});

test("the preset rounds the lower pebble without curling up into the boulder gap", () => {
  for (const [pitch, r] of [[10, 54.6], [14.04, 130.5]]) {
    const bed = flat(pitch);
    const stones = gardenStones(390, 40, r);
    const [main] = stones;
    bed.rakeGarden(stones, pitch, 310);

    // Sample the exposed wedge just to the right of the pebble. The
    // sand stays quiet here, with full-depth channels continuing below.
    for (let x = Math.ceil(main.x - .72 * r); x < main.x - .56 * r; x++) {
      for (let y = Math.ceil(main.y + 1.08 * r); y < main.y + 1.23 * r; y++) {
        assert.ok(Math.abs(at(bed, x, y)) < .1);
      }
      let channels = 0;
      for (let y = Math.ceil(main.y + 1.23 * r); y < main.y + 2.2 * r; y++) {
        if (at(bed, x, y) < -.8 && at(bed, x, y - 1) >= -.8) channels++;
      }
      assert.ok(channels >= 3);
    }
  }
});

test("a night patch includes cast shadows and relighting preserves the whole stroke", () => {
  for (const pitch of [10, 14.04]) {
    const bed = flat(pitch);
    const light = createSandLamp({ x: 640, y: 88, height: 95 }, [], null);
    const day = pixels(bed), night = pixels(bed);
    bed.rakeGarden([{ x: 380, y: 150, r: 54, aspect: 1 }], pitch, 310);
    bed.shade(night, bed.takeDirty(true), light);
    rake([[220, 100, 0], [290, 170, 200], [380, 125, 400]], bed, 2, pitch);
    const before = bed.height.slice();
    const patch = bed.takeDirty(true);
    assert.ok(patch.w < bed.w && patch.h < bed.h);
    bed.shade(night, patch, light);
    bed.shade(day, full(bed));
    const again = pixels(bed);
    bed.shade(again, full(bed), light);
    assert.deepEqual(night.data, again.data);
    assert.deepEqual(bed.height, before);
    assert.equal(bed.isDirty, false);
  }
});

test("speed and pen pressure change the cut, displaced sand forms balanced ridges", () => {
  for (const pitch of [10, 14.04]) {
    const pass = (ms, pressure) => rake([[20, 160, 0], [350, 160, ms, pressure]], flat(), 8, pitch);
    const slow = pass(1200);
    const fast = pass(100);
    assert.ok(at(slow, 105) < at(fast, 105) - 0.2);
    assert.ok(at(pass(600, 0.9), 105) < at(pass(600, 0.1), 105) - 0.3);
    for (const bed of [slow, fast]) {
      let dug = 0, piled = 0, teeth = 0;
      for (let y = 0; y < bed.h; y++) {
        const v = at(bed, 105, y);
        if (v < 0) dug -= v;
        if (v > 0) piled += v;
        if (v < -0.5 && at(bed, 105, y - 1) >= -0.5) teeth++;
      }
      assert.equal(teeth, 7);
      assert.ok(Math.abs(dug - piled) < dug * 0.02);
    }
  }
});

test("a long flick reaches the release point without gaps or repeated stamps", () => {
  const sparse = rake([[10, 160, 0], [350, 160, 170], [690, 160, 340]]);
  const dense = rake(Array.from({ length: 171 }, (_, i) => [10 + 4*i, 160, 2*i]), flat(), 171);
  for (let x = 20; x < 682; x++) {
    assert.ok(at(sparse, x) < -0.6);
    assert.ok(Math.abs(at(sparse, x) - at(dense, x)) < 1e-5);
  }
  assert.ok(at(sparse, 689) > 0);
  assert.equal(at(sparse, 691), 0);
  const tool = new Rake(sparse, 7, 14.04);
  tool.move(200, 30, 0);
  tool.move(200, 310, 260);
  tool.settle();
  const resting = sparse.height.slice();
  tool.settle();
  tool.end();
  assert.deepEqual(sparse.height, resting);
  assert.equal(at(sparse, 200), at(sparse, 200, 110));
  assert.equal(at(sparse, 200, 167), at(sparse, 200, 110));
});

test("a fresh pass fully replaces old channels and banks, even at light pressure", () => {
  for (const pitch of [10, 14.04]) {
    const old = rake([[40, 160, 0], [400, 160, 900]], flat(), 1, pitch);
    const untouched = at(old, 80);
    const cross = [[200, 30, 0, .1], [200, 310, 48, .1]];
    const fresh = rake(cross, flat(), 1, pitch);
    rake(cross, old, 1, pitch);
    for (let x = 200 - Math.floor(3.4*pitch); x <= 200 + Math.floor(3.4*pitch); x++) {
      for (let y = 105; y <= 215; y++) assert.equal(at(old,x,y), at(fresh,x,y));
    }
    assert.equal(at(old, 80), untouched);
    const retrace = [[375, 160 + pitch/2, 0], [40, 160 + pitch/2, 120]];
    const clean = rake(retrace, flat(), 1, pitch);
    rake(retrace, old, 1, pitch);
    for (let x = 55; x <= 360; x++) {
      for (let y = 145; y <= 180; y++) assert.equal(at(old,x,y), at(clean,x,y));
    }
  }
});

test("a continuous stroke crossing itself gives the returning bar priority", () => {
  for (const pitch of [10, 14.04]) {
    const points = [[30,190,0], [260,190,460], [260,110,620], [180,110,780], [180,310,1180]];
    const clean = rake([[180,110,0], [180,310,400]], flat(), 1, pitch);
    for (const batch of [1, points.length]) {
      const loop = rake(points, flat(), batch, pitch);
      for (let y = 170; y <= 225; y++) {
        const half = Math.floor(3.4 * pitch);
        for (let x = 180 - half; x <= 180 + half; x++) assert.equal(at(loop,x,y), at(clean,x,y));
      }
    }
  }
});

test("sharp bends keep all seven channels connected at both pointer densities", () => {
  for (const pitch of [10, 14.04]) {
    for (const steps of [1, 40]) {
      const points = [[40, 100, 0]];
      for (let i = 1; i <= steps; i++) points.push([40 + 160*i/steps, 100, 320*i/steps]);
      for (let i = 1; i <= steps; i++) points.push([200 - 120*i/steps, 100 + 100*i/steps, 320 + 320*i/steps]);
      const bed = rake(points, flat(), 1, pitch);
      const batched = rake(points, flat(), points.length, pitch);
      // Across the outer fan, one centre channel and three offset teeth
      // must survive the turn. The old split left a blank wedge here.
      for (let tooth = 0; tooth <= 3; tooth++) {
        const x = 200 + tooth * pitch;
        const samples = [];
        for (let dx = -5; dx <= 1; dx++) samples.push(at(bed, Math.round(x) + dx, 100));
        assert.ok(Math.min(...samples) < -.55);
      }
      for (let i = 0; i < bed.height.length; i++) {
        assert.ok(Math.abs(bed.height[i] - batched.height[i]) < .001);
      }
    }
  }
});

test("a short backtrack at release does not swing the rake past the endpoint", () => {
  const points = Array.from({ length: 46 }, (_, i) => [40 + i*4, 160, i*8]);
  const bed = rake([...points, [217,160,368], [214,160,376]]);
  for (let x = 221; x <= 270; x++) assert.equal(at(bed, x), 0);
  assert.ok(at(bed, 208) < -.7);
});

test("loops close at any frame rate and a reversal leaves no semicircle", () => {
  const ring = Array.from({ length: 161 }, (_, i) => {
    const a = i * Math.PI / 80;
    return [260 + 100*Math.cos(a), 160 + 100*Math.sin(a), i*8];
  });
  const curve = rake(ring, flat(), 4);
  const batched = rake(ring, flat(), 200);
  for (let i = 0; i < curve.height.length; i++) {
    assert.ok(Math.abs(curve.height[i] - batched.height[i]) < 0.001);
  }
  for (const [x, y] of ring) assert.ok(at(curve, Math.round(x), Math.round(y)) < -0.7);
  const turn = rake([[36, 160, 0], [187, 160, 300], [365, 160, 600], [330, 160, 740], [50, 160, 1200]]);
  assert.ok(at(turn, 355) < -0.7);
  for (let y = 100; y < 220; y++) assert.equal(at(turn, 375, y), 0);
});

test("stone receivers track the crop and crossfade to the correct night exposure", () => {
  const sheet = { naturalWidth: 1084, naturalHeight: 3468 };
  for (const mobile of [false, true]) {
    const stone = { x: 208, y: 190, r: mobile ? 54.6 : 130.5, aspect: 853 / 800 };
    const box = stoneBox(stone);
    const calls = [];
    const ctx = {
      save() {}, restore() {},
      drawImage(image, x, y, w, h, left, top, width, height) {
        assert.equal(image, sheet);
        assert.equal(width, 2 * box.w);
        assert.equal(height, 2 * box.h);
        assert.equal(left + width / 2, stone.x);
        assert.equal(top + height / 2, stone.y);
        calls.push([y / h, this.globalAlpha]);
      },
    };
    drawReceiver(ctx, stone, sheet, 0.75, mobile);
    assert.deepEqual(calls, [[0, 0.25], [mobile ? 2 : 1, 0.75]]);
    calls.length = 0;
    drawReceiver(ctx, stone, sheet, 1, mobile, 0.75);
    assert.deepEqual(calls, mobile ? [[2, 1]] : [[1, 0.25], [2, 0.75]]);
  }
});

test("rake contacts the stone alpha and passes through its cast shadow", () => {
  const bed = flat();
  const data = new Uint8ClampedArray(90 * 50 * 4);
  for (let i = 3; i < data.length; i += 4) data[i] = 255;
  bed.maskStone(data, 90, 50, 130, 135);
  rake([[45, 160, 0], [341, 160, 900]], bed);
  assert.equal(at(bed, 175), 0);
  assert.ok(at(bed, 250) < -0.8);
});

test("tines pile up at a rock, pass through gaps and leave the mask and reset intact", () => {
  const bed = flat();
  const data = new Uint8ClampedArray(32 * bed.w * 4);
  for (let y = 0; y < 32; y++) {
    if (y >= 19 && y < 25) continue;
    for (let x = 150; x < 225; x++) data[(y * bed.w + x) * 4 + 3] = 255;
  }
  bed.maskBank({ data }, 152);
  rake([[45, 160, 0], [341, 160, 900]], bed);
  assert.equal(at(bed, 182), 0);
  assert.ok(at(bed, 149) > 0);
  assert.ok(at(bed, 182, 174) < -0.8);
  assert.ok(at(bed, 225) > at(bed, 229) && at(bed, 229) > at(bed, 234));
  assert.ok(at(bed, 256) < -0.8);
  const reset = () => {
    bed.rakeGarden([{ x: 470, y: 145, r: 65, aspect: 1.1 }], 14.04, 280);
    bed.rakeShore(() => 275, () => 340, 14.04);
  };
  reset();
  const before = bed.height.slice();
  rake([[60, 160, 0], [410, 260, 100]], bed);
  reset();
  assert.deepEqual(bed.height, before);
});

test("the closer bank covers the page and keeps its waterline and koi boundary aligned", () => {
  const source = placePiece(WEB_BANK, SOURCE_SHORE);
  const swim = koiBank(bank, SOURCE_SHORE);
  for (const [w, h] of [[320, 320], [320, 568], [390, 844], [600, 900], [844, 390], [1440, 900], [2560, 900]]) {
    const frame = shoreFrame(w, h);
    const crop = placePiece(WEB_BANK, frame);
    const top = koiBank(bank, frame);
    assert.ok(crop.left <= 0 && crop.left + crop.width >= w);
    assert.ok(frame.scale > frame.pageScale);
    for (let x = 0; x <= w; x += 2) {
      const u = source.left + (x - crop.left) / frame.scale;
      const y = (v) => crop.top + (v - source.top) * frame.scale;
      assert.ok(Math.abs(shoreAt(x, frame) - y(shoreAt(u, SOURCE_SHORE))) < 1e-6);
      assert.ok(Math.abs(top(x) - y(swim(u))) < 1e-6);
      // The toolbar ends at least 19 px above the bottom of the garden.
      assert.ok(groovesTop(x, frame) >= gardenHeight(w, h) - 9);
    }
  }
});

for (const [w, h] of [[1440, 900], [390, 844], [2560, 900], [844, 390]]) {
  test(`animated koi stay clear of the bank at ${w} x ${h}`, t => {
    t.mock.method(Math, "random", mulberry32(73));
    const frame = shoreFrame(w, h);
    const { base } = frame;
    const top = koiBank(bank, frame);
    for (let x = 0; x <= w; x++) assert.ok(top(x) > shoreAt(x, frame));
    const water = { w, top, bottom: base + 1800, view: { y0: base - 20, y1: base + h } };
    const size = Math.min(1.3, Math.max(0.65, Math.min(w, h) / 850));
    // Force bad starting positions and every orientation, even on a paused frame.
    const school = makeSchool(kinds.length, w, base - 20, base + 20, size, mulberry32(42));
    const mesh = new Float32Array(KOI_FLOATS_PER_FISH * school.length);
    let time = 0;
    let minGap = Infinity;
    for (let step = 0; step < 1000; step++) {
      const dt = step % 83 === 0 ? 0 : step % 3 === 0 ? 0.05 : 1 / 60;
      time += dt;
      const head = school[step % school.length].pts[0];
      const cursor = step % 130 === 19 ? { x: head.x, y: head.y + 8, speed: 5000 }
        : { x: w * (0.5 + 0.55 * Math.cos(time)), y: base - 120, speed: 100 };
      if (step === 880) scatter(school, w);
      updateSchool(school, cursor, water, time, dt);
      assert.equal(writeKoiMesh(school, kinds, mesh), mesh.length / 4);
      keepKoiClear(school, mesh, top, 0.45);
      for (let i = 0; i < mesh.length; i += 4) {
        minGap = Math.min(minGap, mesh[i + 1] - top(mesh[i]));
      }
      for (const f of school) {
        for (let j = 1; j < f.pts.length; j++) {
          const a = f.pts[j - 1], b = f.pts[j];
          assert.ok(Math.abs(Math.hypot(a.x - b.x, a.y - b.y) - f.seg) < 1e-6);
        }
      }
    }
    assert.ok(minGap > MAX_KOI_BEND * Math.hypot(1, 0.5) + 6, `only ${minGap}px left`);
    assert.ok(school.every(f => f.pts.every(p => p.x < 0 || p.x > w)));
  });
}
