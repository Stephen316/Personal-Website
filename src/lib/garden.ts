import { gardenHeight, groovesTop, placePiece, shoreAt, WEB_BANK, type ShoreFrame } from "./shoreline";
import { isNight, scheduleGarden } from "./gardenAssets";
import { LanternSwing, swingLights } from "./lanternSwing";
import { layoutStones, STONE_IMAGES, type LampPosition } from "./gardenLayout";
import { Rake } from "./rake";
import type { OpeningCanvas } from "./openingRake";
import { createSandLamp, drawReceiver, drawStone, grainTile, rakePitch, Sand, stoneBox, type SandLamp, type SandTile, type Stone } from "./sand";

export const SAND = { r: 224, g: 215, b: 196 }; // mean of the scanned quartz tile
export const RESET_SAND = "garden:reset";
const TINES = 7;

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
// here is in document coordinates. The waterline, grooves and rake all
// follow the same projection of the pebble bank.
export function startGarden(
  sandCanvas: HTMLCanvasElement,
  nightCanvas: HTMLCanvasElement,
  stoneCanvas: HTMLCanvasElement,
  size: () => { w: number; h: number },
  shore: { frame: () => ShoreFrame; bank: HTMLElement; startWater: () => void },
) {
  const sandCtx = sandCanvas.getContext("2d");
  const nightCtx = nightCanvas.getContext("2d");
  const nightLayer = nightCanvas.parentElement!;
  const pool = sandCanvas.parentElement!.querySelector<HTMLElement>(".light-pool");
  const stoneCtx = stoneCanvas.getContext("2d");
  if (!sandCtx || !nightCtx || !stoneCtx || !pool) return () => {};
  const garden = sandCanvas.closest<HTMLElement>(".garden")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  let sand: Sand;
  let rake: Rake;
  let img: ImageData;
  let lamp: SandLamp | undefined;
  let swing: LanternSwing | undefined;
  let wideLamp: LampPosition | undefined;
  let pitch: number;
  let stones: ReturnType<typeof layoutStones> = [];
  // The opening photograph and its rake cover the live canvas until
  // decoding finishes. Keep the height field dirty for one complete pass.
  let openingFrame = true;
  const placeholder: SandTile = { w: 1, h: 1, data: new Uint8ClampedArray([SAND.r, SAND.g, SAND.b, 255]) };
  let tile = placeholder;
  let raf = 0;
  const queuePaint = () => {
    if (!raf) raf = requestAnimationFrame(paint);
  };

  // An immediate swipe can race the first image loads. Keep the current
  // sand and lamp intact through the pan. Collision masks and late grain
  // updates can wait until the garden settles, even on a reversal.
  const pending = new Set<() => void>();
  const resume = new MutationObserver(() => {
    if (garden.inert) return;
    resume.disconnect();
    for (const run of pending) run();
    pending.clear();
  });
  const afterPan = (run: () => void) => {
    if (!garden.inert) return false;
    if (!pending.size) resume.observe(garden, { attributeFilter: ["inert"] });
    pending.add(run);
    return true;
  };

  // Preserve the full-resolution scan on desktop and after rotation.
  const sandPhoto = new Image();
  sandPhoto.decoding = "async";
  sandPhoto.src = size().w <= 480 ? "/sand-480.webp" : "/sand.webp";
  const onSandPhoto = () => {
    if (afterPan(onSandPhoto)) return;
    const scaled = readTile(sandPhoto);
    if (!scaled) return;
    if (scaled.w === 480) scaled.startX = 0;
    tile = scaled;
    sand.setTile(tile);
    queuePaint();
  };
  sandPhoto.addEventListener("load", onSandPhoto);

  const makePhotos = () => STONE_IMAGES.map(() => new Image());
  // The other stones scale with the boulder. Bound its width by the
  // viewport, including the ultrawide layout, at the canvas's actual DPR.
  const fitsSmall = (w: number) =>
    w * (w < 760 ? .14 : .092) * 2.08 * Math.min(devicePixelRatio, 2) <= STONE_IMAGES[0].small;
  let compact = fitsSmall(size().w);
  const loadPhotos = (suffix: string, images = makePhotos()) => images.map((photo, i) => {
    if (!photo.hasAttribute("src")) {
      photo.decoding = "async";
      photo.fetchPriority = "high";
      const { src, small } = STONE_IMAGES[i];
      const width = suffix === "-relief" || suffix === "-receiver" ? small * 2 : small;
      photo.src = src.replace(".webp", suffix + (compact ? `-${width}` : "") + ".webp");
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
  let lampChanged = false;
  const onElevations = () => {
    lampChanged = true;
    if (mix || target) queuePaint();
  };
  elevations.addEventListener("load", onElevations);
  // A loaded image remains drawable while its larger replacement downloads.
  const ready = (photo: HTMLImageElement) => photo.naturalWidth > 0;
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
      if (!masked.has(s.img) && !afterPan(queueStones)) {
        maskStone(sand, s, photo);
        masked.add(s.img);
        queuePaint();
      }
      // Each tile shares the stone anchor. Shade the raised sand first,
      // then attenuate that result with the shadow on the same surface.
      // The boulder shelters both companions. Only its desktop rim has
      // an amber-facing slope. The live sand handles the long cast shadow.
      const skyOnly = narrow.matches || s.img !== 0;
      const rise = relief[s.img];
      if (ready(rise)) drawReceiver(stoneCtx, s, rise, mix, skyOnly, swing?.away);
      const shadow = receivers[s.img];
      if (ready(shadow)) drawReceiver(stoneCtx, s, shadow, mix, skyOnly, swing?.away);
    }
    for (const s of stones) {
      const photo = silhouette(s.img);
      const moving = s.img === 0 && !narrow.matches ? swing?.rock : undefined;
      if (ready(photo)) drawStone(stoneCtx, s, photo, moving ?? nightRock(s.img), mix);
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
    sand.rakeGarden(stones, pitch, vh);
    const frame = shore.frame();
    sand.rakeShore(x => groovesTop(x, frame), x => shoreAt(x, frame), pitch);
  };
  // The bank has the same alpha in both exposures. Use the one already
  // decoded by the browser. The separate cast shadows never block the rake.
  const bankImages = Array.from(shore.bank.querySelectorAll<HTMLImageElement>(".exposures img"));
  let maskFrame = 0;
  const maskBank = () => {
    maskFrame = 0;
    if (afterPan(queueMask)) return;
    const image = bankImages.find(ready);
    if (!image) return;
    const r = placePiece(WEB_BANK, shore.frame());
    const top = Math.max(0, Math.floor(r.top));
    const bottom = Math.min(sand.h, Math.ceil(r.top + r.height));
    if (bottom <= top) return;
    const c = document.createElement("canvas");
    c.width = sand.w;
    c.height = bottom - top;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    ctx.drawImage(image, r.left, r.top - top, r.width, r.height);
    sand.maskBank(ctx.getImageData(0, 0, c.width, c.height), top);
  };
  const queueMask = () => {
    if (!maskFrame) maskFrame = requestAnimationFrame(maskBank);
  };
  for (const image of bankImages) image.addEventListener("load", queueMask);
  const preview = garden.querySelector<OpeningCanvas>(".opening-rake");
  const loading = scheduleGarden(shore.bank, shore.startWater, opening, loadStones, () => {
    openingFrame = false;
    // decode() can settle before the load event, or the scan can fail.
    if (tile === placeholder && ready(sandPhoto)) onSandPhoto();
    if (tile === placeholder) {
      tile = grainTile(SAND);
      sand.setTile(tile);
    }
    drawStones();
    preview?.finishOpening?.(rake);
    if (sand.isDirty) paintSand();
  });

  // The petals and the lamp use the same CSS box. In Blender the disk is
  // 124 cm above a receiver 940 cm wide. Read layout only when it changes.
  const lampPosition = (w: number, h: number): LampPosition => {
    const bed = sandCanvas.parentElement!.getBoundingClientRect();
    const glow = pool.getBoundingClientRect();
    return {
      x: (glow.left + glow.width / 2 - bed.left) * w / bed.width,
      y: (glow.top + glow.height / 2 - bed.top) * h / bed.height,
      unit: glow.width / 940 * w / bed.width,
    };
  };
  let atlas: SandTile | null = null;
  const measureLamp = () => {
    const { x, y, unit } = wideLamp ?? lampPosition(sand.w, sand.h);
    if (ready(elevations)) atlas ??= readTile(elevations);
    const source = createSandLamp({ x, y, height: 124 * unit }, stones, atlas);
    if (!reduced.matches) {
      swing ??= new LanternSwing(garden);
      swing.prepare(source, atlas, sand.w, sand.h, !narrow.matches);
      swingLights.set(garden, followLamp);
    }
    return source;
  };
  const followLamp = (progress: number, pin: number, shift: number) => {
    if (!swing || !lamp) return;
    const photo = narrow.matches ? undefined : nightPhotos[0];
    if (swing.paint(lamp, progress, pin, shift, photo, moonPhotos[0])) drawStones();
  };

  // Keep the second bitmap only during a fade. Reuse the same ImageData
  // for both exposures and only repaint edited sand while the opacity moves.
  const paintSand = () => {
    if (openingFrame) return;
    const day = mix < 1 || target === 0;
    const night = mix > 0 || target === 1;
    if ((!night || reduced.matches) && swing) {
      swing.stop();
      swingLights.delete(garden);
      swing = undefined;
      lamp = undefined;
    }
    const relight = night && (!lamp || lampChanged);
    if (relight) {
      lamp = measureLamp();
      lampChanged = false;
    }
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
      sand.shade(img, region, light, light ? swing?.moon : undefined);
      ctx.putImageData(img, 0, 0, region.x, region.y, region.w, region.h);
    };
    paintLayer(sandCtx, day);
    paintLayer(nightCtx, night, lamp);
  };
  const build = () => {
    const { w, h } = size();
    if (w > 480 && sandPhoto.src.endsWith("/sand-480.webp")) sandPhoto.src = "/sand.webp";
    if (compact && !fitsSmall(w)) {
      compact = false;
      for (const photo of stoneLayers) {
        if (photo.hasAttribute("src")) photo.src = photo.src.replace(/-\d+\.webp$/, ".webp");
      }
    }
    const dpr = Math.min(devicePixelRatio, 2);
    lamp = undefined;
    stoneCanvas.width = w * dpr;
    stoneCanvas.height = h * dpr;
    wideLamp = getComputedStyle(garden).getPropertyValue("--wide-unit") ? lampPosition(w, h) : undefined;
    // Scale preset and hand-drawn grooves together. Limit the span of
    // the seven-tooth rake on very large displays.
    pitch = rakePitch(w) * (wideLamp ? Math.max(.85, Math.min(1.7, wideLamp.unit)) : 1);
    sand = new Sand(w, h, tile, pitch);
    rake = new Rake(sand, TINES, pitch);
    img = sandCtx.createImageData(w, h);
    stones = layoutStones(w, gardenHeight(w, innerHeight), wideLamp);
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
  const paint = () => {
    raf = 0;
    if (afterPan(queuePaint)) return;
    rake.flush();
    if (sand.isDirty || ((!lamp || lampChanged) && (mix || target))) paintSand();
  };
  build();
  const end = () => {
    clearTimeout(idle);
    rake.end();
    if (sand.isDirty) queuePaint();
  };

  const rakeButton = garden.querySelector(".rake");
  reduced.addEventListener("change", onElevations);
  const blossoms = garden.querySelector(".blossoms");
  const daylight = blossoms?.querySelector<SVGFEFloodElement>(".petal-daylight");
  // Keep the light map attached until the sand reaches full daylight.
  const syncPetals = () => {
    const fading = mix !== target;
    blossoms?.toggleAttribute("data-fading", fading);
    if (daylight) daylight.style.floodOpacity = fading ? String(1 - mix) : "";
  };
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
      syncPetals();
      paintSand();
      nightLayer.style.opacity = String(mix);
      drawStones();
      return;
    }
    syncPetals();
    paintSand();
    const start = performance.now();
    const fade = (now: number) => {
      const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (now - start) / 900));
      mix = t === 1 ? target : from + (target - from) * t * t * (3 - 2 * t);
      syncPetals();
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
  const canRake = (x: number, y: number) => y < shoreAt(x, shore.frame()) - 4;
  const onMove = (e: PointerEvent) => {
    if (!e.isPrimary || preview?.finishOpening) return;
    const enabled = !garden?.closest("[inert]") && rakeButton?.getAttribute("aria-pressed") === "true";
    // Keep strokes continuous under links (including the name) and buttons.
    // Leave presses and releases on those controls out of the stroke.
    const onControl = e.type !== "pointermove" && e.target instanceof Element && e.target.closest("a, button");
    if (!enabled || onControl) {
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
      queuePaint();
    }, 75);
    queuePaint();
  };
  const reset = () => {
    end();
    restorePetals();
    arrange();
    queuePaint();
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
    resume.disconnect();
    loading.stop();
    preview?.finishOpening?.();
    swingLights.delete(garden);
    swing?.stop();
    reduced.removeEventListener("change", onElevations);
    lighting.disconnect();
    blossoms?.removeAttribute("data-fading");
    if (daylight) daylight.style.floodOpacity = "";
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
    for (const image of bankImages) image.removeEventListener("load", queueMask);
    sandPhoto.removeEventListener("load", onSandPhoto);
    elevations.removeEventListener("load", onElevations);
  };
}
