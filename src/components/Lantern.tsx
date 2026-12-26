"use client";

import { useRef, useSyncExternalStore } from "react";
import { prepareLantern } from "@/lib/gardenAssets";
import { toggleLantern } from "./GardenLighting";

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-night"] });
  return () => observer.disconnect();
}

export function Lantern() {
  const night = useSyncExternalStore(subscribe, () => document.documentElement.hasAttribute("data-night"), () => false);
  const pending = useRef(false);

  async function toggle(button: HTMLButtonElement) {
    // Two taps during a cold download cancel one another.
    pending.current = !pending.current;
    await prepareLantern(button);
    if (!pending.current || !button.isConnected) return;
    pending.current = false;
    toggleLantern();
  }

  return (
    <button suppressHydrationWarning type="button" className="lantern" aria-label="Night mode" aria-pressed={night}
      onFocus={(event) => prepareLantern(event.currentTarget)}
      onPointerDown={(event) => prepareLantern(event.currentTarget)}
      onClick={(event) => toggle(event.currentTarget)}>
      <span className="lantern-paper exposures" aria-hidden="true">
        <span className="sunlit">
          <span className="lamp-hover" />
          <span className="lamp-press" />
        </span>
        <span className="moonlit" />
      </span>
      <span className="beam" aria-hidden="true">
        <span className="exposures">
          <span className="sunlit" />
          <span className="moonlit" />
        </span>
      </span>
      <span className="lantern-hint" aria-hidden="true">{night ? "Daylight" : "Nightfall"}</span>
    </button>
  );
}
