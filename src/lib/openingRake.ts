import { layoutStones } from "./gardenLayout";
import { startAmbience } from "./ambience";
import { Rake } from "./rake";
import { createSandLamp, rakePitch, Sand, stoneBox } from "./sand";
import { gardenHeight, groovesTop, sandHeight, shoreAt, shoreFrame } from "./shoreline";

type Sample = Parameters<Rake["move"]> | "end" | "settle";
export type OpeningCanvas = HTMLCanvasElement & {
  finishOpening?: (rake?: Rake) => void;
  takeControls?: () => (() => void) | null;
};

// This runs directly after the server-rendered controls, before React or
// the quartz texture arrives. No canvas buffers are allocated until input.
function start(canvas: OpeningCanvas) {
  const garden = canvas.closest<HTMLElement>(".garden")!;
  const button = garden.querySelector<HTMLButtonElement>(".rake")!;
  const sound = garden.querySelector<HTMLButtonElement>(".sound")!;
  const lantern = garden.querySelector<HTMLButtonElement>(".lantern")!;
  const root = document.documentElement;
  const controls = new AbortController();
  let stopSound: (() => void) | null = null;
  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  const controller = new AbortController();
  const options = { signal: controller.signal, passive: true };
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const samples: Sample[] = [];
  let active: ReturnType<typeof surface> | undefined;
  let frame = 0;
  let idle = 0;

  function surface() {
    const w = canvas.width = garden.clientWidth;
    const h = canvas.height = sandHeight(w, innerHeight);
    const glow = garden.querySelector(".light-pool")!.getBoundingClientRect();
    const lamp = { x: glow.left + glow.width / 2, y: glow.top + scrollY + glow.height / 2, unit: glow.width / 940 };
    const wide = getComputedStyle(garden).getPropertyValue("--wide-unit");
    const pitch = rakePitch(w) * (wide ? Math.max(.85, Math.min(1.7, lamp.unit)) : 1);
    const stones = layoutStones(w, gardenHeight(w, innerHeight), wide ? lamp : undefined);
    const bed = new Sand(w, h, { w: 1, h: 1, data: new Uint8ClampedArray([224, 215, 196, 255]) }, pitch);
    const rake = new Rake(bed, 7, pitch);
    const shore = shoreFrame(w, innerHeight);
    bed.rakeGarden(stones, pitch, gardenHeight(w, innerHeight));
    bed.rakeShore(x => groovesTop(x, shore), x => shoreAt(x, shore), pitch);
    const light = document.documentElement.hasAttribute("data-night")
      ? createSandLamp({ ...lamp, height: 124 * lamp.unit }, stones, null) : undefined;
    const image = new ImageData(w, h);
    const base = new ImageData(w, h);
    bed.shade(base, { x: 0, y: 0, w, h }, light);
    const boxes = stones.map(stoneBox);
    bed.takeDirty(false);
    function paint() {
      frame = 0;
      rake.flush();
      const region = bed.takeDirty(!!light);
      if (!region) return;
      bed.shade(image, region, light);
      // Transfer relief only. The original photograph supplies the grain,
      // stones and preset grooves until the measured scene takes over.
      const { data } = image;
      for (let y = region.y; y < region.y + region.h; y++) {
        for (let x = region.x; x < region.x + region.w; x++) {
          const i = 4 * (y * w + x);
          const flat = base.data[i + 1];
          const change = (data[i + 1] - flat) * (light ? 1 : .825);
          const ink = change > 0 ? 255 : 0;
          data[i] = data[i + 1] = data[i + 2] = ink;
          data[i + 3] = 255 * change / (ink - (light ? flat : 224));
        }
      }
      ctx!.putImageData(image, 0, 0, region.x, region.y, region.w, region.h);
      for (const b of boxes) ctx!.clearRect(b.x, b.y, b.w, b.h);
    }
    return { rake, shore, paint };
  }
  function apply(sample: Sample) {
    active ??= surface();
    samples.push(sample);
    if (typeof sample === "string") active.rake[sample]();
    else active.rake.move(...sample);
    if (!frame) frame = requestAnimationFrame(active.paint);
  }
  function end() {
    clearTimeout(idle);
    if (active?.rake.position) apply("end");
  }
  function reset() {
    clearTimeout(idle);
    cancelAnimationFrame(frame);
    frame = 0;
    active = undefined;
    samples.length = 0;
    canvas.width = canvas.height = 0;
  }
  function move(event: PointerEvent) {
    if (!event.isPrimary || garden.closest("[inert]") || !garden.isConnected) return;
    if (button.ariaPressed !== "true" || (event.target instanceof Element && event.target.closest("button,a"))) return end();
    if (event.type === "pointerup" && !active?.rake.position) return;
    if (event.clientY + scrollY >= gardenHeight(garden.clientWidth, innerHeight)) return end();
    active ??= surface();
    const points = event.getCoalescedEvents?.() ?? [];
    for (const p of points.length ? points : [event]) {
      const x = p.clientX, y = p.clientY + scrollY;
      if (y >= shoreAt(x, active.shore) - 4) { end(); continue; }
      const last = active.rake.position;
      if (last && p.pointerType === "mouse" && !p.buttons && Math.hypot(last.x - x, last.y - y) > 450) end();
      apply([x, y, p.timeStamp, p.pointerType === "pen" && p.pressure ? p.pressure : .5]);
    }
    if (event.type === "pointerup") return end();
    clearTimeout(idle);
    idle = window.setTimeout(() => apply("settle"), 75);
  }
  const controlOptions = { signal: controls.signal };
  button.ariaPressed = String(mouse.matches);
  button.addEventListener("click", () => {
    button.ariaPressed = String(button.ariaPressed !== "true");
  }, controlOptions);
  sound.addEventListener("click", () => {
    if (stopSound) {
      stopSound();
      stopSound = null;
    } else stopSound = startAmbience();
    sound.ariaPressed = String(!!stopSound);
  }, controlOptions);
  lantern.ariaPressed = String(root.hasAttribute("data-night"));
  lantern.addEventListener("click", () => {
    lantern.ariaPressed = String(root.toggleAttribute("data-night"));
    root.dataset.openingLight = lantern.ariaPressed;
  }, controlOptions);
  canvas.takeControls = () => {
    controls.abort();
    delete canvas.takeControls;
    return stopSound;
  };
  garden.querySelector(".reset")!.addEventListener("click", reset, options);
  for (const type of ["pointerdown", "pointermove", "pointerup"] as const) addEventListener(type, move, options);
  for (const type of ["scroll", "blur", "pointercancel"]) addEventListener(type, end, options);
  addEventListener("resize", reset, options);
  const lighting = new MutationObserver(() => {
    if (!active) return;
    const history = samples.slice();
    reset();
    for (const sample of history) apply(sample);
  });
  lighting.observe(root, { attributes: true, attributeFilter: ["data-night"] });
  canvas.finishOpening = rake => {
    controller.abort();
    lighting.disconnect();
    canvas.takeControls?.()?.();
    if (rake) {
      // Replay against the decoded collision masks, including a stroke
      // still in progress. The next pointer sample continues that stroke.
      for (const sample of samples) {
        if (typeof sample === "string") rake[sample]();
        else rake.move(...sample);
      }
      rake.flush();
    }
    reset();
    delete canvas.finishOpening;
  };
}

const canvas = document.querySelector<OpeningCanvas>(".opening-rake");
if (canvas) start(canvas);
