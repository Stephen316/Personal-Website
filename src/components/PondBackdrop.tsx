"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import type { PondView } from "@/lib/pond";
import { shoreFrame } from "@/lib/shoreline";

// React swaps the host on navigation. Move the same canvas and WebGL
// simulation into the new host before the browser paints the next route.
function createWater(host: HTMLElement, garden: boolean) {
  const layer = document.createElement("div");
  layer.className = "absolute inset-0";
  const canvas = document.createElement("canvas");
  canvas.className = garden ? "absolute inset-x-0 top-0 w-full" : "block size-full";
  layer.append(canvas);
  host.append(layer);
  const view: PondView = { fixed: !garden, top: 0 };
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const loading = new AbortController();
  let dispose: (() => void) | undefined;
  let parked: MutationObserver | undefined;
  // The garden is inert during the About pan, then its viewport is inert
  // on About. Keep cold WebGL setup out of both, even if the import lands
  // mid-swing. Reattaching this layer on a project also calls wake.
  const defer = () => {
    const hidden = layer.closest("[inert]");
    if (!hidden) return false;
    const resume = () => {
      parked?.disconnect();
      delete view.wake;
      void start();
    };
    view.wake = resume;
    parked = new MutationObserver(resume);
    parked.observe(hidden, { attributeFilter: ["inert"] });
    return true;
  };
  // Keep the shaders and school out of the opening garden bundle. A route
  // change can move this layer, or retire it, while the module is in flight.
  const start = async () => {
    if (defer()) return;
    const renderer = await import("@/lib/pond").catch(() => null);
    if (loading.signal.aborted || defer()) return;
    dispose = await renderer?.startPond(canvas, garden, reduced ? "still" : garden ? "full" : "calm", view, loading.signal);
    if (loading.signal.aborted) return dispose?.();
    if (dispose || !garden) return;

    // Keep the submerged stones if the module or WebGL is unavailable.
    const place = () => {
      const { left, base, scale } = shoreFrame(layer.clientWidth || innerWidth, innerHeight);
      layer.style.setProperty("--shallows-inset", `${base - 80 * scale}px ${left}px auto`);
    };
    layer.classList.add("still-shallows");
    place();
    addEventListener("resize", place);
    dispose = () => removeEventListener("resize", place);
  };
  void start();
  const stop = () => {
    loading.abort();
    parked?.disconnect();
    dispose?.();
  };
  return { layer, view, stop, hasShore: garden };
}

type Water = ReturnType<typeof createWater>;
let waiting: Water | null = null;
let gardenView: Water["view"] | null = null;

// The first card can open with part of the bank still in view. Draw
// water behind it while the garden foreground clears.
export function pinPond() {
  const view = gardenView;
  if (!view) return;
  view.top = Math.max(0, scrollY);
  view.fixed = true;
  view.wake?.();
  return () => {
    if (gardenView === view) {
      view.fixed = false;
      view.wake?.();
    }
  };
}

// Only an ordinary in-app return should bring the project back to its card.
// Direct visits to /#projects and modified clicks still use native navigation.
let returning: { slug: string; top: number } | null = null;

export function takeReturn() {
  const request = returning;
  returning = null;
  return request;
}

export function AllProjects({ slug }: { slug: string }) {
  return (
    <Link
      href="/#projects"
      prefetch={false}
      className="nav-link text-sm font-medium"
      onNavigate={() => {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) returning = { slug, top: scrollY };
      }}
    >
      ← All projects
    </Link>
  );
}

export function PondBackdrop({ garden = false, ready = true }: { garden?: boolean; ready?: boolean }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    // Reattach a live canvas immediately on return, even while the garden
    // is waiting for its first paint. Only a cold start can be deferred.
    if (!ready && !waiting) return;
    const host = box.current!;
    // A direct project visit starts with open water and has no bank to
    // restore. Entering the garden then needs its own shoreline renderer.
    if (garden && waiting && !waiting.hasShore) {
      waiting.stop();
      waiting = null;
    }
    const water = waiting ?? createWater(host, garden);
    waiting = null;
    water.view.fixed = !garden;
    if (garden) gardenView = water.view;
    water.layer.style.top = garden ? "" : `-${water.view.top}px`;
    if (water.layer.parentElement !== host) host.append(water.layer);
    water.view.wake?.();

    return () => {
      if (garden) gardenView = null;
      waiting = water;
      setTimeout(() => {
        if (waiting !== water) return;
        water.stop();
        water.layer.remove();
        waiting = null;
      });
    };
  }, [garden, ready]);

  const position = garden ? "pond-floor absolute" : "fixed";
  return <div ref={box} aria-hidden="true" className={`pond-backdrop ${position} pointer-events-none inset-0 -z-20 overflow-hidden bg-water`} />;
}
