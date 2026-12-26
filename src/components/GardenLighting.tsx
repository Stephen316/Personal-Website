"use client";

import { useLayoutEffect } from "react";
import { lightingAt } from "@/lib/daylight";

// Keep manual lighting in this page only. A reload starts with the sun again.
let override: { dark: boolean; until: number; zone: string } | null = null;

function syncLighting(toggle = false) {
  const now = new Date();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { night, until } = lightingAt(now, zone);
  const root = document.documentElement;
  if (root.dataset.openingLight !== undefined) {
    override = { dark: root.dataset.openingLight === "true", until, zone };
    delete root.dataset.openingLight;
  } else if (toggle) {
    override = { dark: !root.hasAttribute("data-night"), until, zone };
  } else if (override?.zone !== zone || override.until !== until) {
    override = null;
  }
  root.toggleAttribute("data-night", override?.dark ?? night);
  try {
    // Cache only the automatic lighting for the next page's first paint.
    localStorage.setItem("garden-solar", JSON.stringify({ night, until, zone }));
  } catch {
    // Lighting still works without storage.
  }
  return until;
}

export function toggleLantern() {
  syncLighting(true);
}

export function GardenLighting() {
  useLayoutEffect(() => {
    let timer: number;
    function refresh() {
      window.clearTimeout(timer);
      const until = syncLighting();
      timer = window.setTimeout(refresh, Math.max(1000, until - Date.now()));
    }
    refresh();
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return null;
}
