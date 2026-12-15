"use client";

import { useSyncExternalStore } from "react";

function subscribe(notify: () => void) {
  const observer = new MutationObserver(notify);
  observer.observe(document.documentElement, { attributeFilter: ["data-night"] });
  return () => observer.disconnect();
}

export function Lantern() {
  const night = useSyncExternalStore(subscribe, () => document.documentElement.hasAttribute("data-night"), () => false);

  function toggle() {
    const next = document.documentElement.toggleAttribute("data-night");
    try {
      localStorage.setItem("garden-light", next ? "night" : "day");
    } catch {
      // The lantern still works when browser storage is disabled.
    }
  }

  return (
    <button type="button" className="lantern" aria-label="Night mode" aria-pressed={night} onClick={toggle}>
      <span className="lantern-paper exposures" aria-hidden="true">
        <span className="sunlit" />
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
