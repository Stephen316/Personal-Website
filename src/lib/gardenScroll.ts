// Trackpads can keep sending small deltas after the camera stops. Remember
// the last one across the handoff from the pan to the destination page.
const momentum = new WeakMap<Window, { time: number; delta: number }>();
const WHEEL_THRESHOLD = 36;

// A gesture that starts inside the document belongs to normal scrolling,
// even if its momentum carries it all the way to the edge.
export function watchGardenScroll(from: "garden" | "about" | "pan", travel: (up: boolean) => void, view: Window = window) {
  const controls = new AbortController();
  const { signal } = controls;
  const moving = from === "pan";
  const atEdge = (up: boolean) => {
    if (moving) return true;
    if (from === "garden") return up && view.scrollY <= 1;
    const root = view.document.documentElement;
    return !up && view.scrollY + root.clientHeight >= root.scrollHeight - 1;
  };

  let lastWheel = -Infinity;
  let lastUp = false;
  let distance = 0;
  let coastingToEdge = false;
  let slowest = Infinity;
  // Read the starting edge before the browser applies a large wheel delta.
  view.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
    const { deltaX, deltaY, timeStamp } = event;
    if (Math.abs(deltaY) <= Math.abs(deltaX)) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? view.innerHeight : 1;
    const delta = deltaY * unit;
    const up = delta < 0;
    const edge = atEdge(up);
    // Own the first tick, even below the navigation threshold. Otherwise
    // Chrome can start stretching the page before we get the next tick.
    if (edge && event.cancelable) event.preventDefault();
    const tail = momentum.get(view);
    if (moving) {
      momentum.set(view, { time: timeStamp, delta });
    } else if (tail) {
      const gap = timeStamp - tail.time;
      const coasting = delta * tail.delta > 0 && Math.abs(delta) <= Math.abs(tail.delta) * 1.2 + 1;
      if (coasting && (gap < 140 || (gap < 340 && Math.abs(delta) < 16))) {
        if (event.cancelable) event.preventDefault();
        momentum.set(view, { time: timeStamp, delta });
        return;
      }
      momentum.delete(view);
    }
    const gap = timeStamp - lastWheel;
    if (gap > 160 || up !== lastUp) {
      coastingToEdge = !edge;
      slowest = Infinity;
      distance = 0;
    }
    lastWheel = timeStamp;
    lastUp = up;
    if (!edge || distance >= WHEEL_THRESHOLD) return;
    // A new stroke can build gradually while the old one is still
    // coasting. Compare with the slowest tick since reaching the edge.
    const speed = Math.abs(delta);
    if (coastingToEdge && gap < 80 && speed <= slowest * 1.5 + 2) {
      slowest = Math.min(slowest, speed);
      return;
    }
    coastingToEdge = false;
    distance += speed;
    if (distance >= WHEEL_THRESHOLD) travel(up);
  }, { signal, passive: false });

  let start: Touch | undefined;
  let claimed = false;
  let upOnRelease: boolean | undefined;
  view.addEventListener("touchstart", (event) => {
    claimed = false;
    upOnRelease = undefined;
    const raking = from === "garden" && view.document.querySelector('.hero .rake[aria-pressed="true"]');
    start = !raking && event.touches.length === 1 && atEdge(from === "garden") ? event.touches[0] : undefined;
  }, { signal, passive: true });
  view.addEventListener("touchmove", (event) => {
    if (event.touches.length !== 1) return;
    // Keep owning this stroke while the link changes routes. Letting even
    // one move through here can start native scrolling in the new garden.
    if ((moving || claimed) && event.cancelable) event.preventDefault();
    const finger = event.touches[0];
    // The swipe that started the pan may still be on the glass. Pick it
    // up here so the user can reverse without lifting their finger.
    if (!start && moving) start = finger;
    if (!start) return;
    const dy = finger.clientY - start.clientY;
    if (Math.abs(dy) <= Math.abs(finger.clientX - start.clientX) || !atEdge(dy > 0)) return;
    if (event.cancelable) event.preventDefault();
    if (Math.abs(dy) >= 52) {
      claimed = true;
      start = moving ? finger : undefined;
      // An instant route change removes the touch target. The remaining
      // moves would scroll the new page before the finger lifts.
      if (!moving && view.matchMedia("(prefers-reduced-motion: reduce)").matches) upOnRelease = dy > 0;
      else travel(dy > 0);
    }
  }, { signal, passive: false });
  view.addEventListener("touchend", () => {
    if (upOnRelease === undefined) return;
    const up = upOnRelease;
    upOnRelease = undefined;
    travel(up);
  }, { signal });
  view.addEventListener("touchcancel", () => { upOnRelease = undefined; }, { signal });

  view.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    const up = event.key === "ArrowUp" || event.key === "PageUp";
    const down = event.key === "ArrowDown" || event.key === "PageDown";
    if (moving && [" ", "Home", "End"].includes(event.key)) event.preventDefault();
    if ((!up && !down) || !atEdge(up)) return;
    event.preventDefault();
    if (!event.repeat) travel(up);
  }, { signal });

  return () => controls.abort();
}
