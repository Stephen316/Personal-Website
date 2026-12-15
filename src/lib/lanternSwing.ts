import swing from "./lantern-swing.json";
import { CELLS, createSandLamp, LAMP_REACH, SIDE, stoneBox, writeSpill, type SandLamp, type SandTile, type SkyPatch } from "./sand";

// The garden can outlive either route. Read the actual animation clock,
// including its easing and reversals, without tying navigation to a decoder.
export const swingLights = new WeakMap<Element, (progress: number, pin: number, shift: number) => void>();

const TILE = 192;
const CROP = Math.ceil((TILE - SIDE) / 2);
type Frame = { field: Uint8Array; rock?: ImageData };

function surface(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}

// Decode offscreen once. Seeking during a half-second pan would miss frames,
// especially on the way home. Fetch one small file even on range-based hosts.
async function decode(frames: Frame[], includeRock: boolean, signal: AbortSignal) {
  const video = document.createElement("video");
  const sheet = surface(TILE);
  if (includeRock) sheet.width = TILE * 2;
  const ctx = sheet.getContext("2d", { willReadFrequently: true });
  if (!ctx || !video.canPlayType("video/mp4")) return;
  const response = await fetch("/garden/lantern-swing.mp4", { signal, priority: "low" });
  if (!response.ok) return;
  const blob = await response.blob();
  if (signal.aborted) return;
  const url = URL.createObjectURL(blob);
  const release = () => {
    video.onloadedmetadata = video.onseeked = video.onerror = null;
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
    signal.removeEventListener("abort", release);
  };
  signal.addEventListener("abort", release);
  const seek = () => {
    if (video.videoWidth !== TILE * 2 || video.videoHeight !== TILE || !Number.isFinite(video.duration)) return release();
    video.currentTime = (frames.length + .5) * video.duration / swing.frames;
  };
  video.onloadedmetadata = seek;
  video.onerror = release;
  video.onseeked = () => {
    // The ground camera follows the lamp. Copy the decoded video once
    // and read both crops at native resolution without a second GPU draw.
    ctx.drawImage(video, 0, 0);
    const rgba = ctx.getImageData(CROP, CROP, SIDE, SIDE).data;
    const field = new Uint8Array(SIDE * SIDE);
    for (let i = 0; i < field.length; i++) field[i] = rgba[i * 4 + 1];
    const frame: Frame = { field };
    if (includeRock) {
      frame.rock = ctx.getImageData(TILE, 0, TILE, TILE);
      // Keep the high-resolution mineral texture everywhere the amber
      // reflection hasn't changed. Discard small codec fluctuations.
      const pixels = frame.rock.data;
      const still = frames[0]?.rock?.data ?? pixels;
      for (let i = 0; i < pixels.length; i += 4) {
        pixels[i + 3] = (Math.abs(pixels[i] - still[i]) - 2) * 24;
      }
    }
    frames.push(frame);
    if (frames.length === swing.frames) release();
    else seek();
  };
  video.muted = video.playsInline = true;
  video.preload = "auto";
  video.src = url;
}

export class LanternSwing {
  private frames: Frame[] = [];
  private controller?: AbortController;
  private includeRock = false;
  private sky = surface(0);
  private spill: HTMLCanvasElement;
  private petals: SVGFEImageElement | null;
  private tile = surface(TILE);
  private stone = surface(0);
  private pixels = new ImageData(SIDE, SIDE);
  private atlas: SandTile | null = null;
  private sample = -1;
  moon?: SkyPatch;
  away = 0;
  rock?: HTMLCanvasElement;

  constructor(garden: HTMLElement) {
    this.spill = garden.querySelector<HTMLCanvasElement>(".lamp-spill")!;
    this.petals = garden.querySelector<SVGFEImageElement>(".petal-filter feImage");
  }

  // Only keep the part of the unlit sand hidden by the lamp at rest.
  prepare(lamp: SandLamp, atlas: SandTile | null, w: number, h: number, includeRock: boolean) {
    if (this.sample >= 0) this.reset();
    const reach = LAMP_REACH * lamp.height;
    const x = Math.max(0, Math.floor(lamp.x - reach));
    const y = Math.max(0, Math.floor(lamp.y - reach));
    const bottom = Math.min(h, Math.ceil(lamp.y + reach));
    this.moon = { x, y, image: new ImageData(w - x, bottom - y) };
    this.atlas = atlas;
    // Phones only retain the light fields. Decode the stone too if
    // rotating the device brings the group inside the lit desktop layout.
    if (!this.controller || (includeRock && !this.includeRock)) {
      this.controller?.abort();
      this.includeRock = includeRock;
      this.frames = [];
      this.controller = new AbortController();
      // The analytic lamp keeps moving even if media decoding is unavailable.
      decode(this.frames, includeRock, this.controller.signal).catch(() => {});
    }
  }

  paint(lamp: SandLamp, progress: number, pin: number, shift: number, photo: HTMLImageElement | undefined, moon: HTMLImageElement) {
    const patch = this.moon;
    if (!patch) return false;
    if (!progress) return this.sample >= 0 && this.reset();
    const index = Math.round(progress * (swing.frames - 1));
    const frame = this.frames[index];
    const sample = frame ? index : index + swing.frames;
    const weight = Math.min(1, progress * 10);
    if (!this.sky.parentNode) {
      this.sky.width = patch.image.width;
      this.sky.height = patch.image.height;
      this.sky.style.cssText = `position:absolute;left:${patch.x}px;top:${patch.y}px`;
      this.sky.getContext("2d")!.putImageData(patch.image, 0, 0);
      this.spill.width = this.spill.height = SIDE;
      this.spill.style.width = `${lamp.height * SIDE / CELLS}px`;
      this.spill.parentElement!.before(this.sky);
    }
    this.sky.style.opacity = this.spill.style.opacity = String(weight);
    if (this.sample === sample && (!photo || this.rock)) return false;
    this.sample = sample;
    // Rotate the suspension point around the same pin as the arm, then
    // subtract the camera move to find the receiver in sand coordinates.
    const angle = progress * swing.degrees * Math.PI / 180;
    const sin = Math.sin(angle), turn = 1 - Math.cos(angle);
    const x = lamp.x + pin * (turn - swing.slope * sin);
    const y = lamp.y - pin * (sin + swing.slope * turn) - shift;
    this.petals?.setAttribute("x", String(x - lamp.x));
    this.petals?.setAttribute("y", String(y - lamp.y));
    const source = createSandLamp({ x, y, height: lamp.height }, lamp.stones, this.atlas, frame?.field, angle);
    writeSpill(this.pixels, source);
    this.spill.getContext("2d")!.putImageData(this.pixels, 0, 0);

    // The phone's stones are outside the pool and already use moonlight.
    if (!photo?.naturalWidth) return false;
    this.away = progress * progress * (3 - 2 * progress);
    if (!frame?.rock && !moon.hasAttribute("src")) moon.src = photo.src.replace("-night.webp", "-moon.webp");
    if (!frame?.rock && !moon.naturalWidth) return false;
    if (!this.stone.width) {
      const box = stoneBox(lamp.stones[0]);
      this.stone.width = Math.min(photo.naturalWidth, Math.ceil(box.w * Math.min(devicePixelRatio, 2)));
      this.stone.height = Math.round(this.stone.width * lamp.stones[0].aspect);
    }
    // Both small canvases are read back by drawImage on every sample.
    // Keep this blend in memory and upload only the completed reflection.
    const ctx = this.stone.getContext("2d", { willReadFrequently: true })!;
    const { width, height } = this.stone;
    ctx.globalCompositeOperation = "copy";
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo, 0, 0, width, height);
    if (frame?.rock) this.tile.getContext("2d", { willReadFrequently: true })!.putImageData(frame.rock, 0, 0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.globalAlpha = frame?.rock ? weight : this.away;
    ctx.drawImage(frame?.rock ? this.tile : moon, 0, 0, width, height);
    ctx.globalAlpha = 1;
    this.rock = this.stone;
    return true;
  }

  reset() {
    const redraw = !!this.rock;
    this.sky.remove();
    this.spill.width = this.spill.height = 0;
    this.spill.style.width = "";
    this.sky.width = this.sky.height = 0;
    this.stone.width = this.stone.height = 0;
    this.petals?.setAttribute("x", "0");
    this.petals?.setAttribute("y", "0");
    this.sample = -1;
    this.away = 0;
    this.rock = undefined;
    return redraw;
  }

  stop() {
    this.reset();
    this.controller?.abort();
    this.controller = this.moon = undefined;
    this.frames = [];
    this.atlas = null;
  }
}
