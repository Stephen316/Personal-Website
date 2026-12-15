import assert from "node:assert/strict";
import test from "node:test";
import { watchGardenScroll } from "../src/lib/gardenScroll.ts";

// Use real events and abort signals, with just enough of a viewport to
// distinguish scrolling through a page from a new gesture at its edge.
function listen(t, from) {
  const view = new EventTarget();
  view.scrollY = 0;
  view.matchMedia = () => ({ matches: false });
  view.document = {
    documentElement: { clientHeight: 600, scrollHeight: 800 },
    querySelector: () => null,
  };
  const directions = [];
  const stop = watchGardenScroll(from, up => directions.push(up ? "up" : "down"), view);
  t.after(stop);
  const fire = (type, fields, time) => {
    const event = Object.assign(new Event(type, { cancelable: true }), fields);
    if (time !== undefined) Object.defineProperty(event, "timeStamp", { value: time });
    view.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const wheel = (y, time) => fire("wheel", { deltaX: 0, deltaY: y }, time);
  const touch = (type, y) => fire(type, { touches: [{ clientX: 80, clientY: y }] });
  return { view, directions, wheel, touch, fire, stop };
}

test("momentum from Projects stops at the garden, then a new upward gesture opens About", t => {
  const { view, directions, wheel } = listen(t, "garden");
  view.scrollY = 500;
  assert.equal(wheel(-600, 0), false);
  view.scrollY = 0;
  wheel(-60, 25);
  wheel(-10, 300);
  assert.deepEqual(directions, []);
  wheel(-30, 320);
  assert.deepEqual(directions, ["up"]);
});

test("the first light trackpad ticks at the top cannot start a native bounce", t => {
  const { directions, wheel, fire } = listen(t, "garden");
  assert.equal(wheel(-1, 0), true);
  assert.equal(wheel(-9, 12), true);
  assert.deepEqual(directions, []);
  assert.equal(wheel(-26, 24), true);
  assert.deepEqual(directions, ["up"]);
  assert.equal(wheel(12, 40), false);
  assert.equal(fire("wheel", { deltaX: 20, deltaY: -3 }), false);
  assert.equal(fire("wheel", { ctrlKey: true, deltaX: 0, deltaY: -12 }), false);
});

test("a fresh trackpad stroke can interrupt the tail from Projects without an idle gap", t => {
  const { view, directions, wheel } = listen(t, "garden");
  view.scrollY = 30;
  assert.equal(wheel(-48, 0), false);
  view.scrollY = 0;
  for (const [i, delta] of [-32, -19, -10, -5, -2, -1].entries()) {
    assert.equal(wheel(delta, 16 * (i + 1)), true);
  }
  assert.deepEqual(directions, []);
  for (const [i, delta] of [-2, -3, -5, -8, -12, -15].entries()) {
    wheel(delta, 110 + i * 16);
  }
  assert.deepEqual(directions, ["up"]);
});

test("repeated wheel steps can open About after reaching the top", t => {
  const { view, directions, wheel } = listen(t, "garden");
  view.scrollY = 80;
  wheel(-100, 0);
  view.scrollY = 0;
  wheel(-100, 100);
  assert.deepEqual(directions, ["up"]);
});

test("reading to the end of the bio and returning to the garden are separate gestures", t => {
  const { view, directions, wheel } = listen(t, "about");
  assert.equal(wheel(280, 0), false);
  view.scrollY = 200;
  wheel(80, 35);
  assert.deepEqual(directions, []);
  wheel(65, 350);
  assert.deepEqual(directions, ["down"]);
});

test("raking does not open About, but pulling down with the rake off does", t => {
  const { view, directions, touch } = listen(t, "garden");
  view.document.querySelector = () => ({});
  touch("touchstart", 120);
  assert.equal(touch("touchmove", 205), false);
  assert.deepEqual(directions, []);
  view.document.querySelector = () => null;
  touch("touchstart", 120);
  assert.equal(touch("touchmove", 205), true);
  assert.equal(touch("touchmove", 238), true, "the route is still changing");
  assert.deepEqual(directions, ["up"]);
});

test("an instant transition waits for release so the same swipe cannot scroll the next page", t => {
  for (const from of ["garden", "about"]) {
    const { view, directions, touch, fire } = listen(t, from);
    view.matchMedia = query => ({ matches: query === "(prefers-reduced-motion: reduce)" });
    const up = from === "garden";
    view.scrollY = up ? 0 : 200;
    touch("touchstart", 200);
    assert.equal(touch("touchmove", up ? 265 : 135), true);
    assert.equal(touch("touchmove", up ? 330 : 70), true);
    assert.deepEqual(directions, []);
    fire("touchend", { touches: [] });
    assert.deepEqual(directions, [up ? "up" : "down"]);
  }
});

test("cancelling a reduced-motion swipe leaves the current page in place", t => {
  const { view, directions, touch, fire } = listen(t, "garden");
  view.matchMedia = () => ({ matches: true });
  touch("touchstart", 100);
  touch("touchmove", 180);
  fire("touchcancel", { touches: [] });
  fire("touchend", { touches: [] });
  assert.deepEqual(directions, []);
});

test("a pan can reverse on the same swipe, by wheel or by key, until cleanup", t => {
  const { directions, touch, wheel, fire, stop } = listen(t, "pan");
  touch("touchmove", 280);
  touch("touchmove", 180);
  touch("touchmove", 270);
  assert.equal(wheel(90, 0), true);
  assert.equal(fire("keydown", { key: "PageUp" }), true);
  stop();
  assert.equal(wheel(-70, 300), false);
  assert.deepEqual(directions, ["down", "up", "down", "up"]);
});

test("the tail of a return gesture cannot scroll the garden into Projects", t => {
  const { view, directions, wheel, stop } = listen(t, "pan");
  wheel(68, 0);
  wheel(18, 30);
  stop();
  t.after(watchGardenScroll("garden", () => directions.push("up"), view));
  assert.equal(wheel(11, 80), true);
  assert.equal(wheel(5, 120), true);
  assert.equal(wheel(90, 150), false, "renewed downward input scrolls normally");
  assert.equal(wheel(-90, 200), true, "an upward stroke can immediately reopen About");
  assert.deepEqual(directions, ["down", "up"]);
});
