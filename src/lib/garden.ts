import { gardenHeight } from "./shoreline";
import { drawStone, grainTile, Sand, stoneBox, type SandTile, type Stone } from "./sand";

export const SAND = { r: 211, g: 183, b: 144 }; // the sand photo's mean colour
export const RESET_SAND = "garden:reset";
const SAND_SCALE = 1.08;
const SPACING = 13 * SAND_SCALE;
const TINES = 7;

const STONE_IMAGES = [
  { src: "/stones/stone-1.webp", aspect: 837 / 800 },
  { src: "/stones/stone-2.webp", aspect: 302 / 520 },
  { src: "/garden/pebble.webp", aspect: 278 / 280 },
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
  return [at(0, 0, 1, 0), at(-1.67, 0.42, 0.61, 1), at(-0.99, 1.31, 0.26, 2)];
}

// The grain tile drawn SAND_SCALE times larger. Each side is rounded to whole
// pixels, so the tile still repeats without a seam.
function scaleTile(src: HTMLImageElement | HTMLCanvasElement): SandTile | null {
  const sw = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
  const sh = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const c = document.createElement("canvas");
  c.width = Math.round(sw * SAND_SCALE);
  c.height = Math.round(sh * SAND_SCALE);
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return { w: c.width, h: c.height, data: ctx.getImageData(0, 0, c.width, c.height).data };
}

// The stone's silhouette at sand resolution: its photo's alpha, drawn where
// drawStone puts it and snapped to whole sand cells.
function footprint(s: Stone & { img: number }, photo: HTMLImageElement, heights: HTMLImageElement) {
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
  const px = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Float32Array(w * h);
  for (let i = 0; i < alpha.length; i++) alpha[i] = px[i * 4 + 3] / 255;
  // Each square in the atlas spans one whole image, including transparent edges.
  const tile = heights.naturalWidth;
  ctx.clearRect(0, 0, w, h);
  if (tile) ctx.drawImage(heights, 0, tile * s.img, tile, tile, b.x - x, b.y - y, b.w, b.h);
  const relief = ctx.getImageData(0, 0, w, h).data;
  return { alpha, relief, w, h, x, y };
}

function grainCanvas(tile: SandTile) {
  const c = document.createElement("canvas");
  c.width = tile.w;
  c.height = tile.h;
  c.getContext("2d")?.putImageData(new ImageData(new Uint8ClampedArray(tile.data), tile.w, tile.h), 0, 0);
  return c;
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
  shore: { at: (x: number) => number; grooves: (x: number) => number },
) {
  const sandCtx = sandCanvas.getContext("2d");
  const stoneCtx = stoneCanvas.getContext("2d");
  if (!sandCtx || !stoneCtx) return () => {};

  let sand: Sand;
  let img: ImageData;
  let stones: ReturnType<typeof layoutStones> = [];
  const grain = grainTile(SAND);
  let tile: SandTile = scaleTile(grainCanvas(grain)) ?? grain;

  // The sand photo is a seamless tile, scaled so its grains sit at a true
  // size beside the stones. It replaces the stand-in grain once decoded.
  const sandPhoto = new Image();
  sandPhoto.decoding = "async";
  sandPhoto.src = "/sand.webp";
  const onSandPhoto = () => {
    const scaled = scaleTile(sandPhoto);
    if (!scaled) return;
    tile = scaled;
    sand.setTile(tile);
    if (!raf) raf = requestAnimationFrame(paint);
  };
  sandPhoto.addEventListener("load", onSandPhoto);

  // The photos load after the first build, so stones are redrawn as each arrives.
  const photos = STONE_IMAGES.map(({ src }) => {
    const photo = new Image();
    photo.decoding = "async";
    photo.src = src;
    return photo;
  });
  const heights = new Image();
  heights.src = "/stones/heights.webp";
  const drawStones = () => {
    stoneCtx.clearRect(0, 0, stoneCanvas.width, stoneCanvas.height);
    for (const s of stones) {
      const photo = photos[s.img];
      if (!photo.complete || !photo.naturalWidth) continue;
      drawStone(stoneCtx, s, photo);
    }
  };
  // A shadow needs its stone's silhouette, so each stone casts once its photo
  // is in, and again whenever a rebuild makes fresh sand.
  let shadowed = new Set<number>();
  const castShadows = () => {
    if (!heights.complete) return;
    stones.forEach((s, i) => {
      const photo = photos[s.img];
      if (shadowed.has(i) || !photo.complete || !photo.naturalWidth) return;
      const f = footprint(s, photo, heights);
      if (!f) return;
      sand.placeStone(s, f.alpha, f.relief, f.w, f.h, f.x, f.y);
      shadowed.add(i);
    });
  };
  const onStonePhoto = () => {
    drawStones();
    castShadows();
    if (!raf) raf = requestAnimationFrame(paint);
  };
  for (const photo of [...photos, heights]) photo.addEventListener("load", onStonePhoto);
  heights.addEventListener("error", onStonePhoto);

  const arrange = () => {
    const vh = gardenHeight(sand.w, innerHeight);
    sand.rakeGarden(stones, sand.w < 760 ? 10 : SPACING, vh);
    sand.rakeShore(shore.grooves, shore.at, SPACING);
  };
  const build = () => {
    const { w, h } = size();
    const dpr = Math.min(devicePixelRatio, 2);
    sandCanvas.width = w;
    sandCanvas.height = h;
    stoneCanvas.width = w * dpr;
    stoneCanvas.height = h * dpr;
    sand = new Sand(w, h, tile, SAND_SCALE);
    img = sandCtx.createImageData(w, h);
    stones = layoutStones(w, gardenHeight(w, innerHeight));
    arrange();
    shadowed = new Set();
    castShadows();
    const r = sand.shade(img, true);
    sandCtx.putImageData(img, 0, 0, r.x, r.y, r.w, r.h);
    stoneCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawStones();
  };
  build();

  // Samples queue up and are raked once per frame: a fast mouse can deliver
  // several coalesced samples per frame, and each rake pass is a full sweep.
  let pending: { x: number; y: number }[] = [];
  let raf = 0;
  const paint = () => {
    raf = 0;
    if (pending.length) {
      sand.extendStroke(pending, TINES, SPACING);
      pending = [];
    }
    if (!sand.isDirty) return;
    const r = sand.shade(img);
    sandCtx.putImageData(img, 0, 0, r.x, r.y, r.w, r.h);
  };

  // The stroke path is smoothed through the pointer samples (quadratic
  // curves between midpoints, with each sample as the control point) and
  // resampled every STEP px, so sparse samples from a fast flick still give
  // a smooth curve rather than a polyline.
  //
  // A sharp change of direction is the exception: smoothed, a reversal
  // becomes a hairpin, and a rake this wide sweeps a hairpin as a big half
  // circle. A turn can only be recognised once the pointer has moved a little
  // the new way, so the newest HOLD px of path are held back from the sand.
  // When the newest TURN_NEW px point more than 115 degrees away from the
  // TURN_OLD px before them, the stroke ends exactly at the apex of the turn
  // (the furthest point along the old heading), the held hairpin is dropped,
  // and a new stroke starts from the apex in the new direction. Comparing
  // stretches rather than single steps catches a hand that slows and curves
  // through a reversal; if the pointer stops, what's held is raked at once.
  type Pt = { x: number; y: number };
  const STEP = 3;
  const MIN_MOVE = 2; // smaller moves are resting-hand jitter
  const CORNER = Math.cos((115 * Math.PI) / 180);
  const TURN_NEW = 12;
  const TURN_OLD = 35;
  const HOLD = 26;

  let raw: Pt | null = null; // latest sample: the next curve's control point
  let mid: Pt | null = null; // where the smoothed path currently ends
  let carry = 0; // arc length since the last emitted point
  let hist: { p: Pt; s: number }[] = []; // recent samples with arc length
  let held: { p: Pt; s: number }[] = []; // smoothed points not yet raked
  let pathS = 0; // arc length of the smoothed path
  let lastOut: Pt | null = null; // last smoothed point produced
  let lastRaked: Pt | null = null; // last point sent to the sand
  let idle = 0;

  const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

  const rake = (q: Pt) => {
    pending.push(q);
    lastRaked = q;
  };

  // Rake held points up to arc length upTo.
  const commit = (upTo: number) => {
    while (held.length && held[0].s <= upTo) rake(held.shift()!.p);
  };

  const begin = (p: Pt) => {
    raw = p;
    mid = p;
    carry = 0;
    hist = [{ p, s: 0 }];
    held = [];
    pathS = 0;
    lastOut = p;
    lastRaked = p;
    sand.beginStroke(p.x, p.y);
  };

  const end = () => {
    clearTimeout(idle);
    commit(Infinity);
    if (pending.length) sand.extendStroke(pending, TINES, SPACING);
    pending = [];
    raw = null;
    mid = null;
    hist = [];
    held = [];
    sand.endStroke();
  };

  const smoothTo = (p: Pt) => {
    if (!raw || !mid) return;
    const next = { x: (raw.x + p.x) / 2, y: (raw.y + p.y) / 2 };
    const n = Math.max(2, Math.ceil(dist(raw, mid) + dist(next, raw)));
    let prev = mid;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const u = 1 - t;
      const q = {
        x: u * u * mid.x + 2 * u * t * raw.x + t * t * next.x,
        y: u * u * mid.y + 2 * u * t * raw.y + t * t * next.y,
      };
      carry += dist(q, prev);
      if (carry >= STEP) {
        pathS += lastOut ? dist(q, lastOut) : 0;
        lastOut = q;
        held.push({ p: q, s: pathS });
        carry = 0;
      }
      prev = q;
    }
    mid = next;
    raw = p;
  };

  // The latest sample at or before arc length s.
  const sampleAt = (s: number) => {
    let found: { p: Pt; s: number } | null = null;
    for (const h of hist) {
      if (h.s > s) break;
      found = h;
    }
    return found;
  };

  // End the stroke at the apex of a sharp turn and start a new one from it.
  const turn = (apex: Pt, from: Pt, dir: Pt, p: Pt) => {
    const along = (q: Pt) => (q.x - from.x) * dir.x + (q.y - from.y) * dir.y;
    const limit = along(apex);
    // Held points up to the apex finish the stroke; the rest are the hairpin.
    while (held.length && along(held[0].p) <= limit) rake(held.shift()!.p);
    held = [];
    if (lastRaked && dist(apex, lastRaked) > 0.5) {
      const a = lastRaked;
      const n = Math.ceil(dist(apex, a) / STEP);
      for (let i = 1; i <= n; i++) rake({ x: a.x + ((apex.x - a.x) * i) / n, y: a.y + ((apex.y - a.y) * i) / n });
    }
    if (pending.length) sand.extendStroke(pending, TINES, SPACING);
    pending = [];
    sand.endStroke();
    begin(apex);
    hist.push({ p, s: dist(p, apex) });
    smoothTo(p);
  };

  const add = (p: Pt) => {
    if (!raw || !mid) {
      begin(p);
      return;
    }
    if (dist(p, raw) < MIN_MOVE) return;
    const last = hist[hist.length - 1];
    const s = last.s + dist(p, last.p);
    hist.push({ p, s });
    while (hist.length > 2 && s - hist[1].s > TURN_NEW + TURN_OLD + 20) hist.shift();

    let turned = false;
    // The older stretch is measured back from where the newer one starts, so
    // one long jump between samples can't make both land on the same point.
    const ha = sampleAt(s - TURN_NEW);
    const hb = ha && sampleAt(ha.s - TURN_OLD);
    if (ha && hb) {
      const a = ha.p;
      const b = hb.p;
      const oldLen = dist(a, b);
      const newLen = dist(p, a);
      if (oldLen > TURN_OLD * 0.6 && newLen > TURN_NEW * 0.6) {
        const od = { x: (a.x - b.x) / oldLen, y: (a.y - b.y) / oldLen };
        const nd = { x: (p.x - a.x) / newLen, y: (p.y - a.y) / newLen };
        if (od.x * nd.x + od.y * nd.y < CORNER) {
          let apex = a;
          let best = -Infinity;
          for (const h of hist) {
            const r = (h.p.x - b.x) * od.x + (h.p.y - b.y) * od.y;
            if (r > best) {
              best = r;
              apex = h.p;
            }
          }
          turn(apex, b, od, p);
          turned = true;
        }
      }
    }
    if (!turned) {
      smoothTo(p);
      commit(pathS - HOLD);
    }

    // If the pointer stops, rake what's held rather than leave a gap.
    clearTimeout(idle);
    idle = window.setTimeout(() => {
      commit(Infinity);
      if (!raf) raf = requestAnimationFrame(paint);
    }, 120);
  };

  const rakeButton = sandCanvas.closest(".garden")?.querySelector(".rake");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const petals = Array.from(sandCanvas.parentElement!.querySelectorAll<HTMLElement>(".blossoms > .petal"),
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
    const enabled = rakeButton?.getAttribute("aria-pressed") === "true";
    if (!enabled || !e.isPrimary || (e.target instanceof Element && e.target.closest("a, button"))) {
      if (raw) end();
      return;
    }
    const top = scrollY;
    if (!canRake(e.clientX, e.clientY + top)) {
      if (raw) end();
      return;
    }
    scatter(e.clientX, e.clientY + top);
    // Teleports (pointer left and came back elsewhere) start a fresh stroke.
    if (raw && Math.hypot(e.clientX - raw.x, e.clientY + top - raw.y) > 450) end();
    // Coalesced events carry the samples the browser merged between frames.
    const samples = e.getCoalescedEvents?.() ?? [];
    if (samples.length) for (const c of samples) add({ x: c.clientX, y: c.clientY + top });
    else add({ x: e.clientX, y: e.clientY + top });
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const reset = () => {
    end();
    restorePetals();
    arrange();
    if (!raf) raf = requestAnimationFrame(paint);
  };
  const onLeave = () => end();
  addEventListener(RESET_SAND, reset);
  addEventListener("pointerup", onLeave);
  addEventListener("pointercancel", onLeave);
  addEventListener("pointermove", onMove, { passive: true });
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
    cancelAnimationFrame(raf);
    clearTimeout(resizeTimer);
    clearTimeout(idle);
    removeEventListener(RESET_SAND, reset);
    removeEventListener("pointerup", onLeave);
    removeEventListener("pointercancel", onLeave);
    removeEventListener("pointermove", onMove);
    removeEventListener("scroll", onLeave);
    removeEventListener("resize", onResize);
    document.documentElement.removeEventListener("mouseleave", onLeave);
    for (const photo of [...photos, heights]) photo.removeEventListener("load", onStonePhoto);
    heights.removeEventListener("error", onStonePhoto);
    sandPhoto.removeEventListener("load", onSandPhoto);
  };
}
