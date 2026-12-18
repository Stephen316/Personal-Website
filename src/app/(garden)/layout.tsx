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
      <link rel="preload" as="image" href="/sand.webp" fetchPriority="high" />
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
