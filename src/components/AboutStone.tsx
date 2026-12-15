"use client";

import { useLayoutEffect, useRef } from "react";
import type { RakePatch } from "@/lib/aboutRake.worker";
import { isNight } from "@/lib/gardenAssets";
import { boulderRadius, rakePitch, renderStoneRake, type SoloStone } from "@/lib/sand";
import { gardenHeight } from "@/lib/shoreline";

// The pan and the destination use identical furrows. Keep just the latest
// two images, including an in-flight request if the route changes quickly.
const patches = new Map<SoloStone, { key: string; image: Promise<ImageData> }>();
let worker: Worker | undefined;
let pending = 0;

// Separate reply ports let a resize supersede either stone independently.
// The worker exists only while it has work, even if the user reverses.
async function render(patch: RakePatch): Promise<ImageData> {
  const { port1, port2 } = new MessageChannel();
  const events = new AbortController();
  pending++;
  try {
    const thread = worker ??= new Worker(new URL("../lib/aboutRake.worker.ts", import.meta.url));
    return await new Promise<ImageData>((resolve, reject) => {
      port1.onmessage = ({ data }) => resolve(data);
      port1.onmessageerror = reject;
      thread.addEventListener("error", reject, { signal: events.signal });
      thread.postMessage(patch, [port2]);
    });
  } catch {
    // Keep the same shading when workers are unavailable or blocked.
    const { kind, width, height, stone, pitch, radius, night } = patch;
    const image = new ImageData(width, height);
    renderStoneRake(image, kind, stone, pitch, radius, night);
    return image;
  } finally {
    events.abort();
    port1.close();
    if (--pending === 0) {
      worker?.terminate();
      worker = undefined;
    }
  }
}

// Match the garden's one sand sample per CSS pixel, including during the pan.
function prepare(canvas: HTMLCanvasElement, kind: SoloStone) {
  const { width, height } = canvas.parentElement!.getBoundingClientRect();
  const viewport = document.documentElement.clientWidth;
  const pitch = rakePitch(viewport);
  const radius = boulderRadius(viewport, gardenHeight(viewport, innerHeight));
  const pad = 8 * pitch + width * .15;
  const w = Math.ceil(width + pad * 2);
  const h = Math.ceil(height + pad * 2);
  const stone = { x: w / 2, y: h / 2, r: width / 2.08, aspect: height / width };
  const patch = { kind, width: w, height: h, stone, pitch, radius, night: isNight() };
  const key = [width, height, pitch, radius, patch.night].join("/");
  const cached = patches.get(kind);
  if (cached?.key === key) return cached.image;
  const image = render(patch);
  patches.set(kind, { key, image });
  return image;
}

export function AboutStone({ kind }: { kind: SoloStone }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current!;
    // The camera starts below both stones. Give the live render time to
    // arrive before requesting the two static fallback images.
    if (canvas.closest(".garden-pan") || patches.has(kind)) canvas.width = 0;
    const fallback = setTimeout(() => {
      if (!canvas.width) canvas.removeAttribute("width");
    }, 250);
    let active: Promise<ImageData> | undefined;
    const paint = () => {
      const request = prepare(canvas, kind);
      if (request === active) return;
      active = request;
      request.then((image) => {
        if (request !== active) return;
        clearTimeout(fallback);
        canvas.width = image.width;
        canvas.height = image.height;
        canvas.getContext("2d")?.putImageData(image, 0, 0);
      });
    };
    const resize = new ResizeObserver(paint);
    resize.observe(canvas.parentElement!);
    resize.observe(document.documentElement);
    const lighting = new MutationObserver(paint);
    lighting.observe(document.documentElement, { attributes: true, attributeFilter: ["data-night"] });
    return () => {
      active = undefined;
      clearTimeout(fallback);
      resize.disconnect();
      lighting.disconnect();
    };
  }, [kind]);

  return <div className={`about-stone about-${kind}`}><canvas ref={ref} /></div>;
}
