"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import { watchGardenScroll } from "@/lib/gardenScroll";
import { Arrow } from "./SiteFrame";

let returning: number | undefined;

function remember() {
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) returning = Math.max(0, scrollY);
}

export function takeGardenReturn() {
  const back = returning;
  returning = undefined;
  return back;
}

export function BackToGarden() {
  const link = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const target = link.current;
    // The inert copy used during the pan has its own gesture handler.
    if (!target || target.closest(".garden-pan")) return;
    const stop = watchGardenScroll("about", () => target.click());
    return () => {
      stop();
      // On browser Back, Next can mount the garden before popstate fires.
      // Capture the offset while the original article is still in the DOM.
      if (returning === undefined && location.pathname === "/" && (!location.hash || location.hash === "#garden")) remember();
    };
  }, []);

  return (
    <Link
      ref={link}
      href="/#garden"
      prefetch={false}
      className="back-to-garden"
      onNavigate={remember}
    >
      <span><Arrow direction="down" /></span> Back to garden
    </Link>
  );
}
