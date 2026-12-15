"use client";

import Link from "next/link";
import { Arrow } from "./SiteFrame";

let returning: number | undefined;

export function takeGardenReturn() {
  const back = returning;
  returning = undefined;
  return back;
}

export function BackToGarden() {
  return (
    <Link
      href="/#garden"
      className="back-to-garden"
      onNavigate={() => {
        if (!matchMedia("(prefers-reduced-motion: reduce)").matches) returning = scrollY;
      }}
    >
      <span><Arrow direction="down" /></span> Back to garden
    </Link>
  );
}
