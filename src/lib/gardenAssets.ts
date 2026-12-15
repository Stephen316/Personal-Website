// The home page may be mounted again while Next is changing routes. Keep
// each lantern tied to its own canvases and pending image decodes.
const preparations = new WeakMap<Element, () => Promise<void>>();

export function prepareLantern(button: Element) {
  return preparations.get(button)?.();
}

export const isNight = () => document.documentElement.hasAttribute("data-night");

function loadBank(bank: HTMLElement, night: boolean) {
  const images = Array.from(bank.querySelectorAll<HTMLImageElement>(
    night ? "img.moonlit" : "img.sunlit, img.sun-shadow",
  ));
  for (const image of images) {
    if (image.hasAttribute("src")) continue;
    // Let the browser select the responsive candidate before setting the fallback.
    if (image.dataset.srcset) image.srcset = image.dataset.srcset;
    image.src = image.dataset.src!;
  }
  return images;
}

// Hover uses the current lighting. Warm the other exposure on press or focus.
// The daytime branch is also the faint reflected canopy at night.
function oppositeArtwork(night: boolean) {
  const canopy = matchMedia("(max-aspect-ratio: 4/5)").matches ? "canopy-portrait" : "canopy";
  const cherry = matchMedia("(width < 760px)").matches ? "cherry-mobile" : "cherry";
  const names = night
    ? ["lantern-night", "beam-night", `${cherry}-night`]
    : ["lantern", "beam", "lantern-lighting", "beam-shadow", `${cherry}-shadow`, canopy];
  return names.map((name) => {
    const image = new Image();
    image.src = `/garden/${name}.webp`;
    return image;
  });
}

export function scheduleGarden(
  bank: HTMLElement,
  startWater: () => void,
  opening: HTMLImageElement[],
  loadStones: (night: boolean) => HTMLImageElement[],
) {
  const garden = bank.parentElement!;
  const lantern = garden.querySelector(".lantern")!;
  const links = garden.querySelectorAll('a[href$="#projects"]');
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  let frame = 0;
  let stopped = false;
  let warming: Promise<void> | undefined;
  // The bank is just below the fold. Fetch the active exposure as soon as
  // its responsive size is known, independently of the WebGL startup.
  loadBank(bank, isNight());
  const start = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    startWater();
  };

  // Give the quartz and rocks a paint before compiling shaders. A direct
  // jump, scroll or return to the project list gets the water immediately.
  if (scrollY > 0 || location.hash === "#projects") start();
  else {
    for (const event of ["scroll", "wheel", "touchstart", "hashchange"]) {
      window.addEventListener(event, start, options);
    }
    for (const link of links) {
      for (const event of ["pointerenter", "focus", "click"]) link.addEventListener(event, start, options);
    }
  }
  // An early scroll can start the pond before the stones have arrived.
  // Keep the still until the sand and stones get their first complete paint.
  Promise.allSettled(opening.map((image) => image.decode())).then(() => {
    if (stopped) return;
    frame = requestAnimationFrame(() => {
      garden.setAttribute("data-garden-ready", "");
      if (!controller.signal.aborted) frame = requestAnimationFrame(start);
    });
  });

  const prepare = () => {
    if (warming) return warming;
    const night = !isNight();
    const art = [...oppositeArtwork(night), ...loadStones(night)];
    garden.setAttribute("data-both-lights", "");
    const shore = loadBank(bank, night);
    if (scrollY > 0) art.push(...shore);
    // On a slow connection let the fade begin even if a decoration stalls.
    warming = new Promise<void>((resolve) => {
      const timeout = window.setTimeout(resolve, 300);
      Promise.allSettled(art.map((image) => image.decode())).then(() => {
        clearTimeout(timeout);
        resolve();
      });
    });
    return warming;
  };
  preparations.set(lantern, prepare);

  return {
    lightingChanged() {
      // Daylight can change automatically, without a button press.
      garden.setAttribute("data-both-lights", "");
      loadStones(isNight());
      loadBank(bank, isNight());
    },
    stop() {
      stopped = true;
      controller.abort();
      cancelAnimationFrame(frame);
      preparations.delete(lantern);
    },
  };
}
