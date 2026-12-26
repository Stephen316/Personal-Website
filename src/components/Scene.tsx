"use client";

import { useEffect, useRef, useState } from "react";
import { Blossoms } from "./Blossoms";
import { startGarden } from "@/lib/garden";
import { PondBackdrop } from "./PondBackdrop";
import SHORE_IMAGES from "@/lib/shore-images.json";
import { gardenHeight, sandHeight, placePiece, WEB_BANK, shoreAt, shoreFrame, type ShoreFrame } from "@/lib/shoreline";

// The page background: the zen garden's sand on top of a koi pond. Both are
// ordinary absolutely positioned layers in the page, so the browser scrolls
// them with the content: the sand ends in a hard, curved shoreline, edged
// with moss and pebbles, and the pond canvas runs from just above it to the
// bottom of the page.
export function Scene() {
  const sandLayer = useRef<HTMLDivElement>(null);
  const sand = useRef<HTMLCanvasElement>(null);
  const night = useRef<HTMLCanvasElement>(null);
  const stones = useRef<HTMLCanvasElement>(null);
  const shoreLayer = useRef<HTMLDivElement>(null);
  const [waterReady, setWaterReady] = useState(false);

  useEffect(() => {
    if (!sandLayer.current || !sand.current || !night.current || !stones.current || !shoreLayer.current) return;
    const layer = sandLayer.current;
    const sandCanvas = sand.current;
    const nightCanvas = night.current;
    const stoneCanvas = stones.current;
    const edge = shoreLayer.current;

    let w = 0;
    let h = 0;
    let frame: ShoreFrame;
    const layout = () => {
      w = layer.clientWidth;
      h = sandHeight(w, innerHeight);
      frame = shoreFrame(w, innerHeight);
      const garden = layer.parentElement!;
      garden.style.setProperty("--garden-height", `${gardenHeight(w, innerHeight)}px`);
      garden.style.setProperty("--sand-height", `${h}px`);
      const pts = ["0px 0px", `${w}px 0px`];
      for (let i = 48; i >= 0; i--) {
        const x = (w * i) / 48;
        pts.push(`${x.toFixed(1)}px ${shoreAt(x, frame).toFixed(1)}px`);
      }
      layer.style.clipPath = `polygon(${pts.join(",")})`;
      const bank = placePiece(WEB_BANK, frame);
      edge.style.left = `${bank.left}px`;
      edge.style.top = `${bank.top}px`;
      edge.style.width = `${bank.width}px`;
      edge.style.height = `${bank.height}px`;
      // Use the entire crop (including the bleed) when choosing a source.
      for (const img of edge.querySelectorAll("img")) {
        img.sizes = `${Math.ceil(bank.width * 1.1)}px`;
      }
    };
    let stopGarden = () => {};
    let started = false;
    // A page loaded in a hidden tab or zero-size frame has no viewport yet;
    // nothing can be sized until it does, so start on the first real size.
    const start = () => {
      if (started || !innerWidth || !innerHeight) return;
      started = true;
      layout();
      addEventListener("resize", layout);
      stopGarden = startGarden(sandCanvas, nightCanvas, stoneCanvas, () => ({ w, h }), {
        frame: () => frame,
        bank: edge,
        startWater: () => setWaterReady(true),
      });
    };
    start();
    if (!started) addEventListener("resize", start);

    return () => {
      removeEventListener("resize", start);
      removeEventListener("resize", layout);
      stopGarden();
    };
  }, []);

  return (
    <>
      <PondBackdrop garden ready={waterReady} />
      <div ref={sandLayer} aria-hidden="true" className="garden-sand pointer-events-none absolute inset-x-0 top-0 -z-10">
        <canvas ref={sand} className="sand-grain absolute inset-0 h-full w-full" />
        <div className="blue-hour">
          <canvas ref={night} className="absolute inset-0 h-full w-full" />
          <div className="light-pool mix-blend-plus-lighter">
            <canvas className="lamp-spill absolute left-1/2 top-1/2 -translate-1/2" width={0} height={0} />
          </div>
          <div className="night-vignette">
            <div className="lamp-vignette" />
            <div className="moon-vignette" />
          </div>
        </div>
        <canvas ref={stones} className="garden-stones absolute inset-0 h-full w-full" />
        <Blossoms />
      </div>
      <div ref={shoreLayer} aria-hidden="true" className="garden-bank pointer-events-none absolute -z-[5]">
        <ShoreImage suffix="-shadow" className="sun-shadow" />
        <div className="exposures z-[1]">
          <ShoreImage suffix="" className="sunlit" />
          <ShoreImage suffix="-night" className="moonlit" />
        </div>
      </div>
    </>
  );
}

function ShoreImage({ suffix, className }: { suffix: string; className: string }) {
  const base = WEB_BANK.src.slice(0, -5) + suffix;
  const src = `${base}.webp`;
  const image = SHORE_IMAGES[src as keyof typeof SHORE_IMAGES];
  const srcSet = [...image.widths.map((w) => `${base}-${w}.webp ${w}w`), `${src} ${image.width}w`].join(", ");
  return (
    // eslint-disable-next-line @next/next/no-img-element -- pre-rendered srcset for the static export
    <img
      data-src={src}
      data-srcset={srcSet}
      fetchPriority="low"
      alt=""
      draggable={false}
      decoding="async"
      onLoad={(event) => { event.currentTarget.dataset.loaded = ""; }}
      className={`absolute inset-0 size-full max-w-none ${className}`}
    />
  );
}
