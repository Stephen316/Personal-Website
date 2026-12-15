import { BANK_MASK, bankOutline, gardenHeight, placePiece, STONE_BANK, WEB_SHORE } from "./shoreline";
import { isNight, scheduleGarden } from "./gardenAssets";
import { Rake } from "./rake";
import { createSandLamp, drawReceiver, drawStone, grainTile, PITCH, Sand, stoneBox, type SandLamp, type SandTile, type Stone } from "./sand";

export const SAND = { r: 224, g: 215, b: 196 }; // mean of the scanned quartz tile
export const RESET_SAND = "garden:reset";
const TINES = 7;

const STONE_IMAGES = [
  { src: "/stones/stone-1.webp", aspect: 853 / 800 },
  { src: "/stones/stone-2.webp", aspect: 303 / 520 },
  { src: "/garden/pebble.webp", aspect: 291 / 280 },
];

// Place the whole group as a single composition, with the smaller stones
// tucked against the sunny boulder. On phones the group sits below the name.
function layoutStones(w: number, vh: number): (Stone & { img: number })[] {
  const narrow = w < 760;
  const r = narrow ? Math.min(w * 0.14, vh * 0.082) : Math.min(w * 0.092, vh * 0.145);
  const x = w * (narrow ? 0.61 : 0.744);
  const y = vh * (narrow ? 0.708 : 0.524);
  const at = (dx: number, dy: number, radius: number, img: number) => ({
    x: x + dx * r, y: y + dy * r, r: radius * r, img, aspect: STONE_IMAGES[img].aspect,
  });
  return [at(0, 0, 1, 0), at(-1.72, 0.42, 0.61, 1), at(-0.99, 1.31, 0.26, 2)];
}

// Keep fine grain at native resolution. Resampling it softens individual grains.
function readTile(src: HTMLImageElement): SandTile | null {
  const c = document.createElement("canvas");
  c.width = src.naturalWidth;
  c.height = src.naturalHeight;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
}

// The stone's silhouette at sand resolution: its photo's alpha, drawn where
// drawStone puts it and snapped to whole sand cells.
function maskStone(sand: Sand, s: Stone, photo: HTMLImageElement) {
  const b = stoneBox(s);
  const x = Math.floor(b.x);
  const y = Math.floor(b.y);
  const w = Math.ceil(b.x + b.w) - x;
  const h = Math.ceil(b.y + b.h) - y;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(photo, b.x - x, b.y - y, b.w, b.h);
  sand.maskStone(ctx.getImageData(0, 0, w, h).data, w, h, x, y);
}

// Hovering rakes the sand. The sand scrolls with the page, so everything
// here is in document coordinates: `size` is the sand's extent and `canRake`
// says whether a document point is on sand (above the shoreline),
// and `shore` gives the waterline and start of the shore grooves at x.
export function startGarden(
  sandCanvas: HTMLCanvasElement,
  nightCanvas: HTMLCanvasElement,
  stoneCanvas: HTMLCanvasElement,
  size: () => { w: number; h: number },
  canRake: (x: number, y: number) => boolean,
  shore: { at: (x: number) => number; grooves: (x: number) => number; bank: HTMLElement; startWater: () => void },
) {
  const sandCtx = sandCanvas.getContext("2d");
  const nightCtx = nightCanvas.getContext("2d");
  const nightLayer = nightCanvas.parentElement!;
  const pool = sandCanvas.parentElement!.querySelector<HTMLElement>(".light-pool");
  const stoneCtx = stoneCanvas.getContext("2d");
  if (!sandCtx || !nightCtx || !stoneCtx || !pool) return () => {};

  let sand: Sand;
  let rake: Rake;
  let img: ImageData;
  let lamp: SandLamp | undefined;
  let stones: ReturnType<typeof layoutStones> = [];
  let tile = grainTile(SAND);

  // The seamless quartz scan replaces the stand-in grain once decoded.
  const sandPhoto = new Image();
  sandPhoto.decoding = "async";
  sandPhoto.src = "/sand.webp";
  const onSandPhoto = () => {
    const scaled = readTile(sandPhoto);
    if (!scaled) return;
    tile = scaled;
    sand.setTile(tile);
    if (!raf) raf = requestAnimationFrame(paint);
  };
  sandPhoto.addEventListener("load", onSandPhoto);

  const makePhotos = () => STONE_IMAGES.map(() => new Image());
  const loadPhotos = (suffix: string, images = makePhotos()) => images.map((photo, i) => {
    if (!photo.hasAttribute("src")) {
      photo.decoding = "async";
      photo.src = STONE_IMAGES[i].src.replace(".webp", suffix + ".webp");
    }
    return photo;
  });
  const photos = makePhotos();
  const nightPhotos = makePhotos();
  const moonPhotos = makePhotos();
  // On phones the group is well outside the lantern's pool of light.
  const narrow = matchMedia("(width < 760px)");
  let mix = Number(isNight());
  let target = mix;
  const relief = loadPhotos("-relief");
  const receivers = loadPhotos("-receiver");
  const masked = new Set<number>();
  const elevations = new Image();
  elevations.decoding = "async";
  const loadStones = (night: boolean) => {
    if (!night) return loadPhotos("", photos);
    if (!elevations.hasAttribute("src")) elevations.src = "/stones/heights.webp";
    const rocks = narrow.matches ? loadPhotos("-moon", moonPhotos) : loadPhotos("-night", nightPhotos);
    return [...rocks, elevations];
  };
  const opening = [sandPhoto, ...loadStones(isNight()), ...relief, ...receivers];
  const onElevations = () => {
    lamp = undefined;
    if ((mix || target) && !raf) raf = requestAnimationFrame(paint);
  };
  elevations.addEventListener("load", onElevations);
  const ready = (photo: HTMLImageElement) => photo.complete && photo.naturalWidth > 0;
  // Keep the previous exposure through a rotation until its replacement arrives.
  const nightRock = (i: number) => {
    const current = narrow.matches ? moonPhotos[i] : nightPhotos[i];
    return ready(current) ? current : narrow.matches ? nightPhotos[i] : moonPhotos[i];
  };
  // Day and night photographs have identical alpha for the rake mask.
  const silhouette = (i: number) => ready(photos[i]) ? photos[i] : nightRock(i);
  const drawStones = () => {
    stoneCtx.clearRect(0, 0, stoneCanvas.width, stoneCanvas.height);
    // Finish every receiver before drawing any rock over its neighbours.
    for (const s of stones) {
      const photo = silhouette(s.img);
      if (!ready(photo)) continue;
      if (!masked.has(s.img)) {
        maskStone(sand, s, photo);
        masked.add(s.img);
        if (!raf) raf = requestAnimationFrame(paint);
      }
      // Each tile shares the stone anchor. Shade the raised sand first,
      // then attenuate that result with the shadow on the same surface.
      // The boulder shelters both companions. Only its desktop rim has
      // an amber-facing slope. The live sand handles the long cast shadow.
      const skyOnly = narrow.matches || s.img !== 0;
      const rise = relief[s.img];
      if (ready(rise)) drawReceiver(stoneCtx, s, rise, mix, skyOnly);
      const shadow = receivers[s.img];
      if (ready(shadow)) drawReceiver(stoneCtx, s, shadow, mix, skyOnly);
    }
    for (const s of stones) {
      const photo = silhouette(s.img);
      if (ready(photo)) drawStone(stoneCtx, s, photo, nightRock(s.img), mix);
    }
  };
  let stoneFrame = 0;
  const queueStones = () => {
    if (stoneFrame) return;
    stoneFrame = requestAnimationFrame(() => {
      stoneFrame = 0;
      drawStones();
    });
  };
  const changeLightingRegion = () => {
    if (!elevations.hasAttribute("src")) return;
    loadStones(true);
    queueStones();
  };
  narrow.addEventListener("change", changeLightingRegion);
  const stoneLayers = [...photos, ...nightPhotos, ...moonPhotos, ...relief, ...receivers];
  for (const photo of stoneLayers) photo.addEventListener("load", queueStones);

  const arrange = () => {
    const vh = gardenHeight(sand.w, innerHeight);
    const pitch = sand.w < 760 ? 10 : PITCH;
    sand.rakeGarden(stones, pitch, vh);
    sand.rakeShore(shore.grooves, shore.at, pitch);
  };
  // Combine the actual exposed stones, moss and gravel from the decoded
  // responsive images. Their separate Cycles shadows never block the rake.
  const bankImages = Array.from(shore.bank.querySelectorAll(".exposures"),
    (piece) => Array.from(piece.querySelectorAll("img")));
  const fringe = new Image();
  // Match the CSS mask's request mode so the browser can reuse this image.
  fringe.crossOrigin = "anonymous";
  let maskFrame = 0;
  const maskBank = () => {
    maskFrame = 0;
    if (!bankImages.some((pair) => pair.some(ready))) return;
    const pieces = WEB_SHORE.map(p => placePiece(p, sand.w, innerHeight));
    const top = Math.max(0, Math.floor(Math.min(...pieces.map(r => r.top))));
    const bottom = Math.min(sand.h, Math.ceil(Math.max(...pieces.map(r => r.top + r.height))));
    if (bottom <= top) return;
    const c = document.createElement("canvas");
    c.width = sand.w;
    c.height = bottom - top;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const useFringe = ready(fringe);
    if (!useFringe) {
      ctx.beginPath();
      for (const [x, y] of bankOutline(sand.w, innerHeight)) ctx.lineTo(x, y - top);
      ctx.lineTo(c.width, c.height);
      ctx.lineTo(0, c.height);
      ctx.clip();
    }
    bankImages.forEach((pair, i) => {
      const image = pair.find(ready);
      if (!image) return;
      const r = pieces[i];
      ctx.drawImage(image, r.left, r.top - top, r.width, r.height);
    });
    if (useFringe) {
      const r = placePiece(STONE_BANK, sand.w, innerHeight);
      ctx.globalCompositeOperation = "destination-in";
      ctx.drawImage(fringe, r.left, r.top - top, r.width, r.height);
    }
    sand.maskBank(ctx.getImageData(0, 0, c.width, c.height), top);
  };
  const queueMask = () => {
    if (!maskFrame) maskFrame = requestAnimationFrame(maskBank);
  };
  for (const image of bankImages.flat()) image.addEventListener("load", queueMask);
  // Switch the rake and the artwork to the same edge once it has loaded.
  fringe.onload = () => {
    shore.bank.style.maskImage = `url(${BANK_MASK})`;
    shore.bank.style.clipPath = "none";
    queueMask();
  };
  const loading = scheduleGarden(shore.bank, () => {
    if ("maskImage" in shore.bank.style) fringe.src = BANK_MASK;
    shore.startWater();
  }, opening, loadStones);

  // The petals and the lamp use the same CSS box. In Blender the disk is
  // 124 cm above a receiver 940 cm wide. Read layout only when it changes.
  const measureLamp = () => {
    const bed = sandCanvas.parentElement!.getBoundingClientRect();
    const glow = pool.getBoundingClientRect();
    const atlas = elevations.complete && elevations.naturalWidth ? readTile(elevations) : null;
    return createSandLamp({
      x: (glow.left + glow.width / 2 - bed.left) * sand.w / bed.width,
      y: (glow.top + glow.height / 2 - bed.top) * sand.h / bed.height,
      height: (124 / 940) * glow.width * sand.w / bed.width,
    }, stones, atlas);
  };

  // Keep the second bitmap only during a fade. Reuse the same ImageData
  // for both exposures and only repaint edited sand while the opacity moves.
  const paintSand = () => {
    const day = mix < 1 || target === 0;
    const night = mix > 0 || target === 1;
    const relight = night && !lamp;
    if (relight) lamp = measureLamp();
    const dirty = sand.takeDirty(night);
    const paintLayer = (ctx: CanvasRenderingContext2D, active: boolean, light?: SandLamp) => {
      const canvas = ctx.canvas;
      if (!active) {
        if (canvas.width) canvas.width = canvas.height = 0;
        return;
      }
      const resize = canvas.width !== sand.w || canvas.height !== sand.h;
      if (resize) {
        canvas.width = sand.w;
        canvas.height = sand.h;
      }
      const region = resize || (light && relight) ? { x: 0, y: 0, w: sand.w, h: sand.h } : dirty;
      if (!region) return;
      sand.shade(img, region, light);
      ctx.putImageData(img, 0, 0, region.x, region.y, region.w, region.h);
    };
    paintLayer(sandCtx, day);
    paintLayer(nightCtx, night, lamp);
  };
  const build = () => {
    const { w, h } = size();
    const dpr = Math.min(devicePixelRatio, 2);
    lamp = undefined;
    stoneCanvas.width = w * dpr;
    stoneCanvas.height = h * dpr;
    const pitch = w < 760 ? 10 : PITCH;
    sand = new Sand(w, h, tile, pitch);
    rake = new Rake(sand, TINES, pitch);
    img = sandCtx.createImageData(w, h);
    stones = layoutStones(w, gardenHeight(w, innerHeight));
    arrange();
    cancelAnimationFrame(maskFrame);
    maskBank();
    masked.clear();
    paintSand();
    nightLayer.style.opacity = String(mix);
    stoneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStones();
  };
  let idle = 0;
  let raf = 0;
  const paint = () => {
    raf = 0;
    rake.flush();
    if (sand.isDirty || (!lamp && (mix || target))) paintSand();
  };
  build();
  const end = () => {
    clearTimeout(idle);
    rake.end();
    if (sand.isDirty && !raf) raf = requestAnimationFrame(paint);
  };

  const garden = sandCanvas.closest<HTMLElement>(".garden");
  const rakeButton = garden?.querySelector(".rake");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lightingFrame = 0;
  const lighting = new MutationObserver(() => {
    const to = Number(isNight());
    if (target === to) return;
    loading.lightingChanged();
    cancelAnimationFrame(lightingFrame);
    target = to;
    const from = mix;
    if (reduced.matches) {
      mix = target;
      paintSand();
      nightLayer.style.opacity = String(mix);
      drawStones();
      return;
    }
    paintSand();
    const start = performance.now();
    const fade = (now: number) => {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 900));
      mix = from + (target - from) * t * t * (3 - 2 * t);
      nightLayer.style.opacity = String(mix);
      drawStones();
      if (t < 1) lightingFrame = requestAnimationFrame(fade);
      else paintSand();
    };
    lightingFrame = requestAnimationFrame(fade);
  });
  lighting.observe(document.documentElement, { attributeFilter: ["data-night"] });
  const petals = Array.from(sandCanvas.parentElement!.querySelectorAll<HTMLElement>(".settled-petals > .petal"),
    (el) => ({ el, x: 0, y: 0, left: 0, top: 0 }));
  const restorePetals = () => {
    for (const p of petals) {
      p.el.getAnimations().forEach((a) => a.cancel());
      p.el.style.translate = "";
      p.left = p.top = 0;
      p.x = p.el.offsetWidth ? p.el.offsetLeft + p.el.offsetWidth / 2 : Infinity;
      p.y = p.el.offsetTop + p.el.offsetHeight / 2;
    }
  };
  restorePetals();

  // Push a nearby petal along the stroke and let it coast to a stop.
  const scatter = (x: number, y: number) => {
    const raw = rake.position;
    if (reduced.matches || !raw || y > innerHeight) return;
    const dx = x - raw.x;
    const dy = y - raw.y;
    const speed = Math.hypot(dx, dy);
    if (!speed || speed > 120) return;
    for (const p of petals) {
      const px = p.x + p.left;
      const py = p.y + p.top;
      if (Math.hypot(px - x, py - y) > 40 || p.el.getAnimations().length) continue;
      const reach = 25 + Math.min(speed, 40);
      const tx = Math.min(innerWidth - px - 14, Math.max(14 - px, dx / speed * reach));
      const ty = Math.min(innerHeight - py - 14, Math.max(14 - py, dy / speed * reach));
      const from = p.el.style.translate || "0px 0px";
      p.left += tx;
      p.top += ty;
      const to = `${p.left}px ${p.top}px`;
      p.el.style.translate = to;
      p.el.animate([{ translate: from }, { translate: to }], { duration: 540, easing: "ease-out" });
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!e.isPrimary) return;
    const enabled = !garden?.inert && rakeButton?.getAttribute("aria-pressed") === "true";
    if (!enabled || (e.target instanceof Element && e.target.closest("a, button"))) {
      if (rake.position) end();
      return;
    }
    // Touch and pen drags can have just a down and an up. Record both
    // contact points and don't let a second finger end the first stroke.
    if (e.type === "pointerdown" && e.pointerType !== "mouse" && rake.position) end();
    if (e.type === "pointerup" && !rake.position) return;
    const top = scrollY;
    if (canRake(e.clientX, e.clientY + top)) scatter(e.clientX, e.clientY + top);
    // Test the whole pointer path, including any visits to the water that
    // started and finished between two animation frames.
    const samples = e.getCoalescedEvents?.() ?? [];
    for (const c of samples.length ? samples : [e]) {
      const x = c.clientX, y = c.clientY + top;
      const raw = rake.position;
      if (!canRake(x, y)) {
        if (raw) end();
        continue;
      }
      // Only a hovering mouse can disappear and reappear elsewhere. An
      // active drag may legitimately cross the whole garden in one frame.
      if (raw && e.pointerType === "mouse" && !e.buttons && e.type === "pointermove" &&
          Math.hypot(x - raw.x, y - raw.y) > 450) end();
      rake.move(x, y, c.timeStamp, c.pointerType === "pen" && c.pressure > 0 ? c.pressure : 0.5);
    }
    if (!rake.position) return;
    if (e.type === "pointerup") {
      end();
      return;
    }
    clearTimeout(idle);
    idle = window.setTimeout(() => {
      rake.settle();
      if (!raf) raf = requestAnimationFrame(paint);
    }, 75);
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const reset = () => {
    end();
    restorePetals();
    arrange();
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const onLeave = () => {
    if (rake.position) end();
  };
  const onCancel = (e: PointerEvent) => {
    if (e.isPrimary) onLeave();
  };
  addEventListener(RESET_SAND, reset);
  addEventListener("pointerdown", onMove, { passive: true });
  addEventListener("pointerup", onMove, { passive: true });
  addEventListener("pointercancel", onCancel);
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("blur", onLeave);
  document.documentElement.addEventListener("mouseleave", onLeave);
  // Scrolling moves content, not the pointer, so the next move must not draw a jump.
  addEventListener("scroll", onLeave, { passive: true });

  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      end();
      restorePetals();
      build();
    }, 200);
  };
  addEventListener("resize", onResize);

  return () => {
    loading.stop();
    lighting.disconnect();
    cancelAnimationFrame(stoneFrame);
    cancelAnimationFrame(lightingFrame);
    cancelAnimationFrame(raf);
    clearTimeout(resizeTimer);
    clearTimeout(idle);
    removeEventListener(RESET_SAND, reset);
    removeEventListener("pointerdown", onMove);
    removeEventListener("pointerup", onMove);
    removeEventListener("pointercancel", onCancel);
    removeEventListener("pointermove", onMove);
    removeEventListener("blur", onLeave);
    removeEventListener("scroll", onLeave);
    removeEventListener("resize", onResize);
    document.documentElement.removeEventListener("mouseleave", onLeave);
    narrow.removeEventListener("change", changeLightingRegion);
    for (const photo of stoneLayers) photo.removeEventListener("load", queueStones);
    cancelAnimationFrame(maskFrame);
    fringe.onload = null;
    for (const image of bankImages.flat()) image.removeEventListener("load", queueMask);
    sandPhoto.removeEventListener("load", onSandPhoto);
    elevations.removeEventListener("load", onElevations);
  };
}
