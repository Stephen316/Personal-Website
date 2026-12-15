"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { CherryBough } from "@/components/Blossoms";
import { GardenName } from "@/components/GardenName";
import { GardenTools } from "@/components/GardenTools";
import { Lantern } from "@/components/Lantern";
import { Scene } from "@/components/Scene";
import { Footer, Header } from "@/components/SiteFrame";
import { site } from "@/content/site";
import "./garden.css";

// Keep the sand, lantern and stones alive on the other side of the pan.
// Direct About visits can paint the article before preparing the garden.
export default function GardenLayout({ children }: { children: ReactNode }) {
  const about = usePathname() === "/about";
  const [ready, setReady] = useState(!about);
  useEffect(() => {
    if (ready) return;
    const prepare = () => setReady(true);
    if (typeof requestIdleCallback === "function") {
      const idle = requestIdleCallback(prepare, { timeout: 500 });
      return () => cancelIdleCallback(idle);
    }
    const frame = requestAnimationFrame(prepare);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  return (
    <>
      <link rel="preload" as="image" href="/sand.webp" fetchPriority="high" />
      {(ready || !about) && (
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
      )}
      {about && children}
    </>
  );
}
