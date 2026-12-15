import assert from "node:assert/strict";
import test from "node:test";
import { watchGardenScroll } from "../src/lib/gardenScroll.ts";

// Use real events and abort signals, with just enough of a viewport to
// distinguish scrolling through a page from a new gesture at its edge.
function listen(t, from) {
  const view = new EventTarget();
  view.scrollY = 0;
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
  assert.deepEqual(directions, ["up"]);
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
