"use client";

import { useEffect, useRef, useState } from "react";
import { Arrow } from "./SiteFrame";
import { RESET_SAND } from "@/lib/garden";
import { startAmbience } from "@/lib/ambience";

export function GardenTools() {
  const [raking, setRaking] = useState<boolean>();
  const [sound, setSound] = useState(false);
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => {
    const mouse = matchMedia("(hover: hover) and (pointer: fine)");
    const sync = () => setRaking(mouse.matches);
    sync();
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
        <button type="button" className="rake" aria-label="Rake sand" aria-pressed={!!raking} onClick={() => setRaking(!raking)}>
          <svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" aria-hidden="true">
            <g transform="rotate(39 12 12)"><path d="M12 0v15M3.5 15h17M4 15v5m4-5v5m4-5v5m4-5v5m4-5v5" /></g>
          </svg>
          <span className="mouse-tip">{raking === false ? "Rake sand" : "Move to rake"}</span>
          <span className="touch-tip">{raking ? "Done raking" : "Rake sand"}</span>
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
      <button type="button" className="sound" onClick={toggleSound} aria-label="Garden sounds" aria-pressed={sound}>
        <span className="sound-wave" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /></span>
        Sound {sound ? "on" : "off"}
      </button>
    </div>
  );
}
