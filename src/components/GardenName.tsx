"use client";

import Link, { type LinkProps } from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { site } from "@/content/site";
import { AboutView } from "./AboutView";
import { takeGardenReturn } from "./BackToGarden";
import { Signature } from "./Signature";
import { Arrow } from "./SiteFrame";
import { panGarden } from "@/lib/gardenPan";
import { watchGardenScroll } from "@/lib/gardenScroll";

type Pan = { returnFrom?: number };

export function GardenName() {
  const [pan, setPan] = useState<Pan | null>(null);
  const router = useRouter();
  const layer = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const onMount = useCallback((heading: HTMLHeadingElement | null) => {
    title.current = heading;
    if (!heading) return;
    const returnFrom = takeGardenReturn();
    if (returnFrom !== undefined) setPan({ returnFrom });
  }, []);

  useLayoutEffect(() => {
    if (!pan) return watchGardenScroll("garden", () => link.current?.click());
    const garden = link.current?.closest<HTMLElement>(".garden");
    if (!garden || !layer.current) return;
    const finish = (toAbout: boolean) => {
      if (toAbout) {
        if (pan.returnFrom === undefined) {
          router.push("/about");
        } else {
          // A reversed return should land at the same line of the bio.
          scrollTo({ top: pan.returnFrom, behavior: "instant" });
          router.replace("/about", { scroll: false });
        }
        return;
      }
      // Return to the heading. Tab then focuses the link with its usual outline.
      flushSync(() => setPan(null));
      title.current?.focus({ preventScroll: true });
    };
    return panGarden(garden, layer.current, pan.returnFrom, finish);
  }, [pan, router]);

  const open: LinkProps["onNavigate"] = (event) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    if (!pan) setPan({});
  };

  return (
    <>
      <Link
        href="/about"
        prefetch={false}
        onNavigate={open}
        className="scroll-cue about-cue"
      >
        <Arrow direction="up" />
        <span>About me</span>
      </Link>
      <h1 className="signature" ref={onMount} tabIndex={-1}>
        <Link
          ref={link}
          href="/about"
          prefetch={false}
          aria-label={`About ${site.name}`}
          onNavigate={open}
        >
          <Signature />
        </Link>
      </h1>
      {pan && createPortal(
        <div className="garden-pan" ref={layer} aria-hidden="true" inert>
          <AboutView />
        </div>,
        document.getElementById("garden")!,
      )}
    </>
  );
}
