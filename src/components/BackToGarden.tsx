"use client";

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

export function BackToGarden({ active }: { active: boolean }) {
  const link = useRef<HTMLAnchorElement>(null);
  useLayoutEffect(() => {
    const target = link.current;
    // The inert copy used during the pan has its own gesture handler.
    if (!active || !target || target.closest(".garden-pan")) return;
    const stop = watchGardenScroll("about", () => target.click());
    return () => {
      stop();
      // On browser Back, Next can mount the garden before popstate fires.
      // Capture the offset while the original article is still in the DOM.
      if (returning === undefined && location.pathname === "/" && (!location.hash || location.hash === "#garden")) remember();
    };
  }, [active]);

  return (
    <a
      ref={link}
      href="#garden"
      className="back-to-garden"
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) remember();
      }}
    >
      <span><Arrow direction="down" /></span> Back to garden
    </a>
  );
}
