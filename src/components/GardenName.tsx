"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { site } from "@/content/site";
import { AboutView } from "./AboutView";
import { takeGardenReturn } from "./BackToGarden";
import { Signature } from "./Signature";
import { panGarden } from "@/lib/gardenPan";

type Pan = { returnFrom?: number };

export function GardenName() {
  const [pan, setPan] = useState<Pan | null>(null);
  const router = useRouter();
  const layer = useRef<HTMLDivElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const onMount = useCallback((heading: HTMLHeadingElement | null) => {
    if (!heading) return;
    const returnFrom = takeGardenReturn();
    if (returnFrom !== undefined) setPan({ returnFrom });
  }, []);

  useLayoutEffect(() => {
    const garden = link.current?.closest<HTMLElement>(".garden");
    if (!pan || !garden || !layer.current) return;
    const back = pan.returnFrom !== undefined;
    const finish = () => {
      if (!back) {
        router.push("/about");
        return;
      }
      setPan(null);
      link.current?.focus({ preventScroll: true });
    };
    return panGarden(garden, layer.current, pan.returnFrom, finish);
  }, [pan, router]);

  return (
    <>
      <h1 className="signature" ref={onMount}>
        <Link
          ref={link}
          href="/about"
          prefetch={false}
          aria-label={`About ${site.name}`}
          onNavigate={(event) => {
            if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
            event.preventDefault();
            if (!pan) setPan({});
          }}
        >
          <Signature />
        </Link>
      </h1>
      {pan && createPortal(
        <div className="garden-pan" ref={layer} aria-hidden="true" inert>
          <AboutView />
        </div>,
        document.body,
      )}
    </>
  );
}
