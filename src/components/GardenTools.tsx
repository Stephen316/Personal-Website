"use client";

import { useLayoutEffect, useRef, useState } from "react";
import type { OpeningCanvas } from "@/lib/openingRake";
import { Arrow } from "./SiteFrame";
import { RESET_SAND } from "@/lib/garden";
import { startAmbience } from "@/lib/ambience";

export function GardenTools() {
  const [raking, setRaking] = useState<boolean>();
  const button = useRef<HTMLButtonElement>(null);
  const [sound, setSound] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  useLayoutEffect(() => {
    const mouse = matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setRaking(mouse.matches);
    const control = button.current!;
    const opening = control.closest(".garden")?.querySelector<OpeningCanvas>(".opening-rake");
    setRaking(opening?.takeControls ? control.ariaPressed === "true" : mouse.matches);
    stop.current = opening?.takeControls?.() ?? null;
    setSound(!!stop.current);
    mouse.addEventListener("change", sync);
    return () => {
      mouse.removeEventListener("change", sync);
      stop.current?.();
    };
  }, []);

  function toggleSound() {
    if (stop.current) {
      stop.current();
      stop.current = null;
    } else {
      stop.current = startAmbience();
    }
    setSound(!!stop.current);
  }

  return (
    <div className="garden-tools">
      <div className="rake-tools">
        <button ref={button} suppressHydrationWarning type="button" className="rake" aria-label="Rake sand" aria-pressed={!!raking} onClick={() => setRaking(!raking)}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" aria-hidden="true">
            <g transform="rotate(39 12 12)"><path d="M12 0v15M3.5 15h17M4 15v5m4-5v5m4-5v5m4-5v5m4-5v5" /></g>
          </svg>
          <span className="tool-off">Rake sand</span>
          <span className="tool-on"><span className="mouse-tip">Move to rake</span><span className="touch-tip">Done raking</span></span>
        </button>
        <button type="button" className="reset" aria-label="Reset sand" title="Reset sand" onClick={() => window.dispatchEvent(new Event(RESET_SAND))}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 10a8.6 8.6 0 1 1 1.2 7M3.5 4v6H10" />
          </svg>
        </button>
      </div>
      <a href="#projects" className="scroll-cue">
        <span>Projects</span>
        <Arrow direction="down" />
      </a>
      <button suppressHydrationWarning type="button" className="sound" onClick={toggleSound} aria-label="Garden sounds" aria-pressed={sound}>
        <span className="sound-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
        <span>Sound <span className="tool-on">on</span><span className="tool-off">off</span></span>
      </button>
    </div>
  );
}
