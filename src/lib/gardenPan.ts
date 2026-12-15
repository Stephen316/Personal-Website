const DURATION = 1360;
const GLIDE = "cubic-bezier(.42,0,.16,1)";
const RISE = "cubic-bezier(.35,.03,.35,1)";
const move = (x: number, y: number) => `translate3d(${x}px,${y}px,0)`;

// Keep one timeline for both journeys. The surface moves down under the
// camera while the lettering travels in screen coordinates above it.
export function panGarden(garden: HTMLElement, layer: HTMLElement, returnFrom: number | undefined, finish: () => void) {
  const back = returnFrom !== undefined;
  const about = layer.querySelector<HTMLElement>(".about-page")!;
  const heading = garden.querySelector<HTMLElement>(".signature")!;
  const name = about.querySelector<HTMLElement>(".about-name")!;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const animations: Animation[] = [];
  let live = true;
  about.style.top = `-${returnFrom ?? 0}px`;
  const run = (el: Element, frames: Keyframe[], delay: number, duration: number, easing = GLIDE) => {
    const animation = el.animate(frames, { duration, delay, easing, fill: "both" });
    if (back) {
      animation.currentTime = DURATION;
      animation.playbackRate = -1.25;
      animation.play();
    }
    animations.push(animation);
  };
  const play = () => {
    // On return the pan replaces the initial entrance. Measure the settled
    // heading so the two copies meet exactly when the overlay goes away.
    if (back) {
      garden.getAnimations({ subtree: true }).forEach((animation) => {
        if (animation instanceof CSSAnimation && animation.animationName === "settle") animation.finish();
      });
    }
    const distance = about.getBoundingClientRect().bottom + scrollY;
    const scale = parseFloat(getComputedStyle(heading).fontSize) / parseFloat(getComputedStyle(name).fontSize);
    const words = Array.from(name.children, (word, i) => ({
      word,
      from: heading.querySelector("a")!.children[i].getBoundingClientRect(),
      to: word.getBoundingClientRect(),
    }));
    const lantern = garden.querySelector(".lantern")!.getBoundingClientRect();
    const swing = innerWidth - lantern.left + lantern.width;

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
    garden.querySelectorAll(".rake-tools, .scroll-cue, .sound").forEach((el, i) => {
      leave(el, 0, innerHeight - el.getBoundingClientRect().top + 20, i * 28, 330);
    });

    // Lift the branch independently of the petals resting on the ground.
    run(garden.querySelector(".bough")!, [
      { translate: "0 0", rotate: "0deg" },
      { translate: "-5vw -75vh", rotate: "22deg" },
    ], 0, 620, "cubic-bezier(.45,0,.62,.75)");
    leave(garden.querySelector(".falling-petals")!, -32, -innerHeight * .42, 0, 440);
    garden.querySelectorAll(".lantern, .suspension-shadow").forEach((el) => {
      run(el, [
        { transform: "none" },
        { transform: `${move(.11 * swing, .42 * swing)} rotate(-14deg)`, offset: .48 },
        { transform: `${move(swing, .68 * swing)} rotate(-48deg)` },
      ], 15, 560, "cubic-bezier(.5,0,.65,.85)");
    });

    // The old rake marks, stones, shadows and the new patch of quartz all
    // travel the same distance. Feather their join once the pan starts.
    const sand = about.querySelector(".about-sand")!;
    run(sand, [{ opacity: 0 }, { opacity: 1 }], 0, 210);
    run(sand, [{ transform: move(0, -distance) }, { transform: "none" }], 210, 1080);
    run(garden, [{ transform: "none" }, { transform: move(0, distance) }], 210, 1080);

    // On wide screens leave vertical clearance until the surname has
    // moved to the right of Stephen. Both lines settle on the same beat.
    run(heading, [{ visibility: "hidden" }, { visibility: "hidden" }], 0, DURATION);
    const stacked = words[1].to.left < words[0].to.right;
    const lift = Math.min(innerHeight * .22, words[0].to.top - innerHeight * .05);
    if (stacked) {
      // On phones the passing pebble is just inside the left margin.
      const shift = (about.clientWidth - words[1].to.width) / 2 - words[0].to.left;
      run(name, [
        { transform: "none", easing: RISE },
        { transform: move(shift, 0), offset: .38, easing: GLIDE },
        { transform: "none" },
      ], 0, 1240, "linear");
    }
    words.forEach(({ word, from, to }, i) => {
      const dy = from.top - to.top + (from.height - to.height) / 2;
      const delay = i * 90;
      const across = i === 1 && !stacked;
      const slide = across ? 160 : delay;
      run(word, [
        { transformOrigin: "left center", transform: `${move(from.left - to.left, 0)} scale(${scale})` },
        { transformOrigin: "left center", transform: "none" },
      ], slide, (across ? 510 : 625) - slide, RISE);
      const rise: Keyframe[] = [{ translate: `0 ${dy}px`, easing: across ? "cubic-bezier(.36,0,.37,.82)" : RISE }];
      if (across) {
        rise.push({
          translate: `0 ${to.height * 1.15 - lift}px`,
          offset: (420 - delay) / (1240 - delay),
          easing: "cubic-bezier(.42,.28,.44,1)",
        });
      }
      run(word, [
        ...rise,
        { translate: `0 ${-lift}px`, offset: (580 - delay) / (1240 - delay), easing: GLIDE },
        { translate: "0 0" },
      ], delay, 1240 - delay, "linear");
    });
    about.querySelectorAll(".about-label, .about-bio > *, .back-to-garden").forEach((el, i) => {
      run(el, [
        { opacity: 0, transform: move(0, -24) },
        { opacity: 1, transform: "none" },
      ], i === 0 ? 955 : 760 + i * 48, 340, "ease-out");
    });

    Promise.all(animations.map((animation) => animation.finished)).then(() => {
      if (!live) return;
      if (back) animations.forEach((animation) => animation.cancel());
      garden.inert = false;
      finish();
    }, () => {});
  };

  garden.inert = true;
  const settle = () => animations.forEach((animation) => animation.finish());
  // Keep the existing scrollbar and viewport width while the camera moves.
  const controls = new AbortController();
  const options = { signal: controls.signal, passive: false };
  const hold = (e: Event) => e.preventDefault();
  addEventListener("wheel", hold, options);
  addEventListener("touchmove", hold, options);
  addEventListener("keydown", (e) => {
    if ([" ", "PageUp", "PageDown", "Home", "End", "ArrowUp", "ArrowDown"].includes(e.key)) hold(e);
  }, options);
  addEventListener("resize", settle, options);
  motion.addEventListener("change", settle, options);
  // On the way back let Next restore the garden hash before measuring.
  const frame = back ? requestAnimationFrame(play) : 0;
  if (!back) play();
  return () => {
    live = false;
    garden.inert = false;
    cancelAnimationFrame(frame);
    for (const animation of animations) animation.cancel();
    controls.abort();
  };
}
