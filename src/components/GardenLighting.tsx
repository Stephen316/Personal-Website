"use client";

import { useLayoutEffect } from "react";
import { lightingAt } from "@/lib/daylight";

let saved: { dark: boolean; until: number; zone: string } | null = null;

function syncLighting(toggle = false) {
  const now = new Date();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const { night, until } = lightingAt(now, zone);
  const root = document.documentElement;
  try {
    saved = JSON.parse(localStorage.getItem("garden-light-v2") || "null");
  } catch {
    // Keep the in-memory override when storage is disabled.
  }
  // A lantern choice belongs only to the current daylight or night interval.
  const current = saved?.zone === zone && saved.until === until ? saved.dark : night;
  const dark = toggle ? !root.hasAttribute("data-night") : current;
  root.toggleAttribute("data-night", dark);
  saved = { dark, until, zone };
  try {
    localStorage.setItem("garden-light-v2", JSON.stringify(saved));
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
