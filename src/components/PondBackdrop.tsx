"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { startPond, type Pulse } from "@/lib/pond";

// Keep the same live canvas across the route change and the card flight.
type Water = { canvas: HTMLCanvasElement; stop: () => void };
let waiting: Water | null = null;

export function takeWater(pulse?: Pulse): Water {
  if (waiting) {
    const water = waiting;
    waiting = null;
    return water;
  }
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-hidden", "true");
  canvas.className = "block size-full";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return { canvas, stop: startPond(canvas, null, reduced ? "still" : "calm", pulse) };
}

export function handOff(water: Water) {
  waiting?.stop();
  waiting = water;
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
      className="nav-link text-sm font-medium"
      onNavigate={() => {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) returning = { slug, top: scrollY };
      }}
    >
      ← All projects
    </Link>
  );
}

export function PondBackdrop() {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!waiting && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" });
    }
    const water = takeWater();
    el.append(water.canvas);
    return () => {
      handOff(water);
      setTimeout(() => {
        if (waiting !== water) return;
        water.stop();
        water.canvas.remove();
        waiting = null;
      });
    };
  }, []);

  return <div ref={box} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-20" />;
}
