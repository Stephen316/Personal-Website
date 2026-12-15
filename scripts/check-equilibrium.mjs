// Run with Node 24 from the repository root.
import assert from "node:assert/strict";
import test from "node:test";
import { cardScrollPosition, end, floorPosition, loopDistance, updateBuildingFloors } from "../src/lib/equilibrium.ts";

const msPerViewport = 3600;
const duration = loopDistance * msPerViewport;

test("the card scrolls at a steady speed past the project page's last stop, then wraps", () => {
  assert.equal(cardScrollPosition(0), 0);
  assert.equal(end, 3.88);
  assert.ok(loopDistance > end);
  for (const ms of [17, 510, 1187, msPerViewport, 5925, 8672, 10148, 13240, duration - 1]) {
    assert.ok(Math.abs(cardScrollPosition(ms) - ms / msPerViewport) < 1e-9);
    assert.equal(cardScrollPosition(ms + duration * 3), cardScrollPosition(ms));
  }
  assert.equal(cardScrollPosition(duration), 0);
  assert.equal(floorPosition(cardScrollPosition(duration - 1)), 4);
});

test("each pass visits all five scenes once from the roof down", () => {
  const scenes = [];
  for (let ms = 0; ms < 2 * duration; ms += 137) {
    const active = Math.round(floorPosition(cardScrollPosition(ms)));
    if (active !== scenes.at(-1)) scenes.push(active);
  }
  assert.deepEqual(scenes, [0, 1, 2, 3, 4, 0, 1, 2, 3, 4]);
});

function tower() {
  // The SVG has separate passes for the shell and its callouts.
  return Array.from({ length: 10 }, (_, i) => ({
    dataset: { floorIndex: String(i % 5) },
    setAttribute(name, value) {
      assert.equal(name, "transform");
      this.lift = Number(/^translate\(0 (.+)\)$/.exec(value)[1]);
    },
  }));
}

test("the roof and storeys separate continuously, then close in reverse", () => {
  const parts = tower();
  const frames = [
    [0, [0, 0, 0, 0, 0]],
    [1, [0, 0, 0, 0, 0]],
    [1.42, [-7, 0, 0, 0, 0]],
    [1.84, [-14, 0, 0, 0, 0]],
    [2.18, [-21, -7, 0, 0, 0]],
    [2.52, [-28, -14, 0, 0, 0]],
    [3.2, [-42, -28, -14, 0, 0]],
    [3.54, [-49, -35, -21, -7, 0]],
    [3.88, [-56, -42, -28, -14, 0]],
  ];
  for (const [scroll, expected] of [...frames, ...frames.toReversed()]) {
    updateBuildingFloors(parts, floorPosition(scroll), 1440, 900);
    assert.deepEqual(parts.map(part => part.lift), [...expected, ...expected]);
  }
});

test("narrow and short screens keep all four gaps inside the model", () => {
  const parts = tower();
  for (const [width, height, gap] of [[390, 844, 8], [768, 1024, 11], [1350, 604, 11], [1440, 900, 14]]) {
    updateBuildingFloors(parts, floorPosition(4), width, height);
    assert.equal(parts[0].lift, -4 * gap);
    assert.equal(parts[4].lift, 0);
  }
});
