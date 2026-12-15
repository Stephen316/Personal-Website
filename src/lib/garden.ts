import { bankOutline, gardenHeight, placePiece, WEB_SHORE } from "./shoreline";
import { Rake } from "./rake";
import { drawReceiver, drawStone, grainTile, Sand, stoneBox, type SandTile, type Stone } from "./sand";

export const SAND = { r: 224, g: 215, b: 196 }; // mean of the scanned quartz tile
export const RESET_SAND = "garden:reset";
const SAND_SCALE = 1.08;
const SPACING = 13 * SAND_SCALE;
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
  stoneCanvas: HTMLCanvasElement,
  size: () => { w: number; h: number },
  canRake: (x: number, y: number) => boolean,
  shore: { at: (x: number) => number; grooves: (x: number) => number; images: HTMLImageElement[] },
) {
  const sandCtx = sandCanvas.getContext("2d");
  const stoneCtx = stoneCanvas.getContext("2d");
  if (!sandCtx || !stoneCtx) return () => {};

  let sand: Sand;
  let rake: Rake;
  let img: ImageData;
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

  // The photos load after the first build, so stones are redrawn as each arrives.
  const loadPhotos = (suffix: string) => STONE_IMAGES.map(({ src }) => {
    const photo = new Image();
    photo.decoding = "async";
    photo.src = src.replace(".webp", suffix + ".webp");
    return photo;
  });
  const photos = loadPhotos("");
  // On phones the group is well outside the lantern's pool of light.
  const narrow = matchMedia("(width < 760px)");
  let nightPhotos = loadPhotos(narrow.matches ? "-moon" : "-night");
  const darkness = () => Number(document.documentElement.hasAttribute("data-night"));
  let mix = darkness();
  const relief = loadPhotos("-relief");
  const receivers = loadPhotos("-receiver");
  const masked = new Set<number>();
  const drawStones = () => {
    stoneCtx.clearRect(0, 0, stoneCanvas.width, stoneCanvas.height);
    // Finish every receiver before drawing any rock over its neighbours.
    for (const s of stones) {
      const photo = photos[s.img];
      if (!photo.complete || !photo.naturalWidth) continue;
      if (!masked.has(s.img)) {
        maskStone(sand, s, photo);
        masked.add(s.img);
        if (!raf) raf = requestAnimationFrame(paint);
      }
      // Each tile shares the stone anchor. Shade the raised sand first,
      // then attenuate that result with the shadow on the same surface.
      const rise = relief[s.img];
      if (rise.complete && rise.naturalWidth) drawReceiver(stoneCtx, s, rise, mix, narrow.matches);
      const shadow = receivers[s.img];
      if (shadow.complete && shadow.naturalWidth) drawReceiver(stoneCtx, s, shadow, mix, narrow.matches);
    }
    for (const s of stones) {
      const photo = photos[s.img];
      if (!photo.complete || !photo.naturalWidth) continue;
      const night = nightPhotos[s.img];
      drawStone(stoneCtx, s, photo, night, mix);
    }
  };
  const changeLightingRegion = () => {
    for (const photo of nightPhotos) photo.removeEventListener("load", drawStones);
    nightPhotos = loadPhotos(narrow.matches ? "-moon" : "-night");
    for (const photo of nightPhotos) photo.addEventListener("load", drawStones);
    drawStones();
  };
  narrow.addEventListener("change", changeLightingRegion);
  for (const photo of [...photos, ...nightPhotos, ...relief, ...receivers]) photo.addEventListener("load", drawStones);

  const arrange = () => {
    const vh = gardenHeight(sand.w, innerHeight);
    sand.rakeGarden(stones, sand.w < 760 ? 10 : SPACING, vh);
    sand.rakeShore(shore.grooves, shore.at, SPACING);
  };
  // Combine the actual exposed stones, moss and gravel from the decoded
  // responsive images. Their separate Cycles shadows never block the rake.
  let maskFrame = 0;
  const maskBank = () => {
    maskFrame = 0;
    const pieces = WEB_SHORE.map(p => placePiece(p, sand.w, innerHeight));
    const top = Math.max(0, Math.floor(Math.min(...pieces.map(r => r.top))));
    const bottom = Math.min(sand.h, Math.ceil(Math.max(...pieces.map(r => r.top + r.height))));
    if (bottom <= top) return;
    const c = document.createElement("canvas");
    c.width = sand.w;
    c.height = bottom - top;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    ctx.beginPath();
    for (const [x, y] of bankOutline(sand.w, innerHeight)) ctx.lineTo(x, y - top);
    ctx.lineTo(c.width, c.height);
    ctx.lineTo(0, c.height);
    ctx.clip();
    shore.images.forEach((image, i) => {
      if (!image.complete || !image.naturalWidth) return;
      const r = pieces[i];
      ctx.drawImage(image, r.left, r.top - top, r.width, r.height);
    });
    sand.maskBank(ctx.getImageData(0, 0, c.width, c.height), top);
  };
  const queueMask = () => {
    if (!maskFrame) maskFrame = requestAnimationFrame(maskBank);
  };
  for (const image of shore.images) image.addEventListener("load", queueMask);
  const build = () => {
    const { w, h } = size();
    const dpr = Math.min(devicePixelRatio, 2);
    sandCanvas.width = w;
    sandCanvas.height = h;
    stoneCanvas.width = w * dpr;
    stoneCanvas.height = h * dpr;
    sand = new Sand(w, h, tile, SAND_SCALE);
    rake = new Rake(sand, TINES, w < 760 ? 10 : SPACING);
    img = sandCtx.createImageData(w, h);
    stones = layoutStones(w, gardenHeight(w, innerHeight));
    arrange();
    cancelAnimationFrame(maskFrame);
    maskBank();
    masked.clear();
    const r = sand.shade(img, true);
    sandCtx.putImageData(img, 0, 0, r.x, r.y, r.w, r.h);
    stoneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStones();
  };
  let idle = 0;
  let raf = 0;
  const paint = () => {
    raf = 0;
    rake.flush();
    if (!sand.isDirty) return;
    const r = sand.shade(img);
    sandCtx.putImageData(img, 0, 0, r.x, r.y, r.w, r.h);
  };
  build();
  const end = () => {
    clearTimeout(idle);
    rake.end();
    if (sand.isDirty && !raf) raf = requestAnimationFrame(paint);
  };

  const rakeButton = sandCanvas.closest(".garden")?.querySelector(".rake");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let lightingFrame = 0;
  const lighting = new MutationObserver(() => {
    cancelAnimationFrame(lightingFrame);
    const start = performance.now(), from = mix, to = darkness();
    const fade = (now: number) => {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 900));
      mix = from + (to - from) * t * t * (3 - 2 * t);
      drawStones();
      if (t < 1) lightingFrame = requestAnimationFrame(fade);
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
    const enabled = rakeButton?.getAttribute("aria-pressed") === "true";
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
    lighting.disconnect();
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
    for (const photo of [...photos, ...nightPhotos, ...relief, ...receivers]) photo.removeEventListener("load", drawStones);
    cancelAnimationFrame(maskFrame);
    for (const image of shore.images) image.removeEventListener("load", queueMask);
    sandPhoto.removeEventListener("load", onSandPhoto);
  };
}
