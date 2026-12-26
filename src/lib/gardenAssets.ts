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

// Decode the same hashed files the current layout selected. The daytime
// branch is already loaded at night for its faint reflection on the sand.
function oppositeArtwork(garden: HTMLElement, night: boolean) {
  const selector = night
    ? ".lantern .moonlit, .bough .moonlit"
    : ".lantern .sunlit, .bough .sun-shadow, .beam .sun-shadow, .lamp-rest";
  const backgrounds = Array.from(garden.querySelectorAll(selector), el => getComputedStyle(el).backgroundImage);
  if (!night) backgrounds.push(getComputedStyle(garden, "::before").backgroundImage);
  return backgrounds.flatMap(background => {
    const url = background.match(/^url\("([^"]+)"\)$/)?.[1];
    if (!url) return [];
    const image = new Image();
    image.src = url;
    return [image];
  });
}

export function scheduleGarden(
  bank: HTMLElement,
  startWater: () => void,
  opening: HTMLImageElement[],
  loadStones: (night: boolean) => HTMLImageElement[],
  finishOpening: () => void,
) {
  const garden = bank.parentElement!;
  const lantern = garden.querySelector(".lantern")!;
  const links = garden.querySelectorAll('a[href$="#projects"]');
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  let frame = 0;
  let stopped = false;
  let warming: Promise<void> | undefined;
  // The static shoreline covers the first scroll. Start its measured
  // replacement alongside the pond on scroll intent or after the hero.
  const start = () => {
    if (controller.signal.aborted) return;
    controller.abort();
    loadBank(bank, isNight());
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
      finishOpening();
      garden.setAttribute("data-garden-ready", "");
      if (!controller.signal.aborted) frame = requestAnimationFrame(start);
    });
  });

  const prepare = () => {
    if (warming) return warming;
    const night = !isNight();
    garden.setAttribute("data-both-lights", "");
    const art = [...oppositeArtwork(garden, night), ...loadStones(night)];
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
