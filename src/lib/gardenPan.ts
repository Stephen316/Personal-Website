import { watchGardenScroll } from "./gardenScroll";
import { isNight } from "./gardenAssets";
import { swingLights } from "./lanternSwing";
import swing from "./lantern-swing.json";

const DURATION = swing.pan.duration;
const GLIDE = `cubic-bezier(${swing.pan.easing.join(",")})`;
const RISE = "cubic-bezier(.35,.03,.35,1)";
const move = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;

// Keep one reversible timeline for both journeys.
export function panGarden(garden: HTMLElement, layer: HTMLElement, returnFrom: number | undefined, finish: (toAbout: boolean) => void) {
  const back = returnFrom !== undefined;
  let toAbout = !back;
  const about = layer.querySelector<HTMLElement>(".about-page")!;
  const heading = garden.querySelector<HTMLElement>(".signature")!;
  const name = about.querySelector<HTMLElement>(".about-name")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const animations: Animation[] = [];
  let live = true;
  let lightFrame = 0;
  about.style.top = `-${returnFrom ?? 0}px`;
  const run = (el: Element, frames: Keyframe[], delay: number, duration: number, easing = GLIDE) => {
    // Even the short exits need the full timeline when playback reverses.
    const endDelay = DURATION - delay - duration;
    const animation = el.animate(frames, { duration, delay, endDelay, easing, fill: "both" });
    if (!toAbout) {
      animation.currentTime = DURATION;
      animation.playbackRate = -1;
      animation.play();
    }
    animations.push(animation);
    return animation;
  };
  const play = () => {
    // On return the pan replaces the initial entrance. Measure the settled
    // heading so the two copies meet exactly when the overlay goes away.
    if (back) {
      garden.getAnimations({ subtree: true }).forEach((animation) => {
        if (animation instanceof CSSAnimation && animation.animationName === "settle") animation.finish();
      });
    }
    // The name can be clicked after scrolling partway down the garden.
    layer.style.top = `${scrollY}px`;
    const distance = about.getBoundingClientRect().bottom + scrollY;
    const scale = parseFloat(getComputedStyle(heading).fontSize) / parseFloat(getComputedStyle(name).fontSize);
    const [first, last] = Array.from(name.children);
    const signature = heading.querySelector("a")!;
    const measure = (word: Element, source: Element, surfaceOffset = 0) => {
      const from = source.getBoundingClientRect();
      const to = word.getBoundingClientRect();
      const x = from.left - to.left;
      const y = from.top - to.top + (from.height - to.height) / 2 + surfaceOffset;
      return { to, y, start: `${move(x, y)} scale(${scale})` };
    };
    const given = measure(first, signature.children[0]);
    // Harcourt starts on the garden, one pan below its place on the About sand.
    const surname = measure(last, signature.children[1], distance);
    const lantern = garden.querySelector(".lantern")!.getBoundingClientRect();
    // Use the outer brass pin. On very wide screens keep the hinge far
    // enough past the edge that the short end of the bracket clears it too.
    const gap = innerWidth - lantern.left - lantern.width / 2;
    const pin = Math.max(lantern.width * swing.pin / swing.diameter, gap + lantern.width / 2);

    // Let the first links and the top line of copy clear the left edge first.
    const leave = (el: Element, x: number, y: number, delay: number, duration: number) => {
      run(el, [
        { transform: "none", opacity: 1 },
        { opacity: 1, offset: .48 },
        { transform: move(x, y), opacity: 0 },
      ], delay, duration, "cubic-bezier(.55,0,.73,.45)");
    };
    garden.querySelectorAll(".masthead nav a").forEach((el, i) => {
      leave(el, -el.getBoundingClientRect().right - 20, 0, i * 25, 210 + i * 32);
    });
    garden.querySelectorAll(".introduction p span").forEach((el, i) => {
      leave(el, -el.getBoundingClientRect().right - 20, 0, i * 68, 340 + i * 76);
    });
    const up = garden.querySelector(".about-cue")!;
    leave(up, 0, -up.getBoundingClientRect().bottom - 20, 0, 210);
    garden.querySelectorAll(".rake-tools, .garden-tools .scroll-cue, .sound").forEach((el, i) => {
      leave(el, 0, innerHeight - el.getBoundingClientRect().top + 20, i * 28, 330);
    });

    // Swing clear of the viewport while the two sand beds blend underneath.
    const branch = garden.querySelector(".bough-pivot")!;
    run(branch, [
      { rotate: "0deg" }, { rotate: "90deg" },
    ], 0, 620, "cubic-bezier(.5,0,.68,.65)");
    leave(garden.querySelector(".falling-petals")!, -32, -innerHeight * .42, 0, 440);
    // Rotate around a fixed point in the viewport. Matching transform lists
    // make the browser interpolate the angle itself, including on reversal.
    const hinge = move(pin, -swing.slope * pin);
    const backToLamp = move(-pin, swing.slope * pin);
    const swingArm = (el: Element, baked = false) => {
      run(el, [
        { translate: "-50% -50%" },
        { translate: `-50% calc(-50% - ${distance}px)` },
      ], swing.pan.delay, DURATION - swing.pan.delay);
      return run(el, [0, swing.degrees].map((angle) => ({
        transform: `${hinge} rotate(${angle}deg) ${backToLamp}` + (baked ? ` rotate(${-angle}deg)` : ""),
      })), swing.delay, swing.duration, `cubic-bezier(${swing.easing.join(",")})`);
    };
    const arm = swingArm(garden.querySelector(".lantern")!);
    swingArm(garden.querySelector(".suspension-shadow")!);
    if (isNight() || swingLights.has(garden)) {
      // Let the compositor carry the pool with the paper even between
      // video frames. The rotation of the tilted disk is in the bake.
      swingArm(garden.querySelector(".lamp-spill")!, true);
      const follow = () => {
        if (!live) return;
        const progress = arm.effect!.getComputedTiming().progress ?? 0;
        const shift = (camera.effect!.getComputedTiming().progress ?? 0) * distance;
        swingLights.get(garden)?.(progress, pin, shift);
        lightFrame = requestAnimationFrame(follow);
      };
      lightFrame = requestAnimationFrame(follow);
    }

    // The old rake marks, stones, shadows and the new patch of quartz all
    // travel the same distance. Feather their join once the pan starts.
    const sand = about.querySelector(".about-sand")!;
    run(sand, [{ opacity: 0 }, { opacity: 1 }], 0, swing.pan.delay);
    // Use translate for the pan so Harcourt can slide horizontally with
    // its own easing while staying level with the sand in both directions.
    const pan = (el: Element, from: number, to: number) => run(el, [
      { translate: `0 ${from}px` }, { translate: `0 ${to}px` },
    ], swing.pan.delay, DURATION - swing.pan.delay);
    const camera = pan(garden, 0, distance);
    // Keep the pivot and About frame fixed as their parent moves down.
    pan(branch, 0, -distance);
    pan(layer, 0, -distance);
    pan(sand, -distance, 0);
    pan(last, -distance, 0);

    // Stephen rises with the camera. On phones arc around the lower pebble,
    // then leave room for the H to slide under the p before settling.
    run(heading, [{ visibility: "hidden" }, { visibility: "hidden" }], 0, DURATION);
    const stacked = surname.to.left < given.to.right;
    const shift = stacked ? (about.clientWidth - given.to.width) / 2 - given.to.left : 0;
    const lift = Math.min(innerHeight * .22, given.to.top - innerHeight * .05);
    const slideIn = stacked ? "cubic-bezier(.6,0,.7,1)" : "cubic-bezier(.26,.64,.34,1)";
    run(first, [
      { transform: given.start, easing: RISE },
      { transform: move(shift, -lift), offset: 580 / DURATION, easing: GLIDE },
      { transform: stacked ? "translateY(-.16em)" : "none", offset: 1240 / DURATION, easing: slideIn },
      { transform: "none" },
    ], 0, DURATION, "linear");

    // Switch sides and baselines only once the italic overhang is off screen.
    const left = -surname.to.left - surname.to.width * scale - 32;
    const right = innerWidth - surname.to.left + 32;
    const arrival = stacked ? DURATION : 1280;
    run(last, [
      { transform: surname.start, easing: "cubic-bezier(.52,0,.8,.54)" },
      { transform: `${move(left, surname.y)} scale(${scale})`, offset: 420 / arrival, easing: "step-end" },
      { transform: move(right, 0), offset: (stacked ? 1000 : 780) / arrival, easing: slideIn },
      { transform: "none" },
    ], 0, arrival, "linear");
    about.querySelectorAll(".about-label, .about-bio > *, .back-to-garden").forEach((el, i) => {
      run(el, [
        { opacity: 0, transform: move(0, -24) },
        { opacity: 1, transform: "none" },
      ], i === 0 ? 955 : 760 + i * 48, 340, "ease-out");
    });

    Promise.all(animations.map((animation) => animation.finished)).then(() => {
      if (!live) return;
      live = false;
      // Hold the final frame until React removes the overlay. Cancelling
      // here would reveal the unanimated About page for a frame on return.
      finish(toAbout);
    }, () => {});
  };

  garden.inert = true;
  const settle = () => animations.forEach((animation) => animation.finish());
  const stopScrolling = watchGardenScroll("pan", (up) => {
    if (!live || up === toAbout) return;
    toAbout = up;
    for (const animation of animations) animation.updatePlaybackRate(up ? 1 : -1);
  });
  const controls = new AbortController();
  const options = { signal: controls.signal };
  addEventListener("resize", settle, options);
  motion.addEventListener("change", settle, options);
  // Place both surfaces before the first paint. Waiting a frame here would
  // expose the garden at rest before it starts moving down from About.
  if (back && scrollY) scrollTo({ top: 0, behavior: "instant" });
  play();
  return () => {
    live = false;
    cancelAnimationFrame(lightFrame);
    swingLights.get(garden)?.(0, 0, 0);
    garden.inert = false;
    for (const animation of animations) animation.cancel();
    stopScrolling();
    controls.abort();
  };
}
