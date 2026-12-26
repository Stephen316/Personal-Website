"use client";

import { useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { AboutView } from "@/components/AboutView";
import { CherryBough } from "@/components/Blossoms";
import { GardenName } from "@/components/GardenName";
import { GardenTools } from "@/components/GardenTools";
import { Lantern } from "@/components/Lantern";
import { Scene } from "@/components/Scene";
import { Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";
import cherry from "../../../public/garden/cherry.webp";
import cherryMobile from "../../../public/garden/cherry-mobile.webp";
import smallCherry from "../../../public/garden/cherry-768.webp";
import smallCherryMobile from "../../../public/garden/cherry-mobile-480.webp";
import mobileShadow from "../../../public/garden/cherry-mobile-shadow.webp";
import "./garden.css";

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export default function GardenLayout({ children }: { children: ReactNode }) {
  const about = useSyncExternalStore(subscribe, () => location.hash === "#about", () => false);
  useLayoutEffect(() => {
    if (about) document.getElementById("about")?.focus({ preventScroll: true });
    else if (location.hash === "#projects") document.getElementById("projects")?.scrollIntoView();
  }, [about]);

  return (
    <>
      {/* Only warm the long phone shadow when the first-paint lighting
          script selected daylight. The night scene never draws it. */}
      <script dangerouslySetInnerHTML={{ __html: `
        if (!document.documentElement.hasAttribute("data-night") && matchMedia("(width < 760px)").matches) {
          const shadow = new Image();
          shadow.fetchPriority = "high";
          shadow.src = "${mobileShadow.src}";
        }
      ` }} />
      {/* The branch is visible in both lights. The quartz scan only appears
          once the interactive canvas replaces its first frame. */}
      <link rel="preload" as="image" href={smallCherryMobile.src} media="(width <= 500px) and (resolution <= 2dppx)" fetchPriority="high" />
      <link rel="preload" as="image" href={cherryMobile.src} media="(500px < width < 760px), (width < 760px) and (resolution > 2dppx)" fetchPriority="high" />
      <link rel="preload" as="image" href={smallCherry.src} media="(760px <= width <= 1600px) and (resolution <= 1dppx)" fetchPriority="high" />
      <link rel="preload" as="image" href={cherry.src} media="(width > 1600px), (width >= 760px) and (resolution > 1dppx)" fetchPriority="high" />
      <link rel="preload" as="image" href="/sand-480.webp" media="(width <= 480px)" fetchPriority="high" />
      <link rel="preload" as="image" href="/sand.webp" media="(width > 480px)" fetchPriority="high" />
      <div className="garden-viewport" inert={about}>
        <div className="garden relative" id="garden">
          <Scene />
          <Header home />
          <main>
            <section className="hero" aria-label="Garden">
              {!about && (
                <div className="introduction">
                  <GardenName />
                  <p>{site.intro.map((line) => <span className="block" key={line}>{line} </span>)}</p>
                </div>
              )}
              <CherryBough />
              <Lantern />
              <GardenTools />
            </section>
            {!about && children}
          </main>
          {!about && <Footer home />}
        </div>
      </div>
      <div id="about" data-active={about || undefined} tabIndex={-1}>
        <AboutView active={about} />
      </div>
    </>
  );
}
