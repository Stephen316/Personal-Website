"use client";

import { useEffect, useRef, useState } from "react";
import { Blossoms } from "./Blossoms";
import { startGarden } from "@/lib/garden";
import { PondBackdrop } from "./PondBackdrop";
import SHADOWS from "@/lib/garden-shadows.json";
import SHORE_IMAGES from "@/lib/shore-images.json";
import { bankOutline, gardenHeight, sandHeight, groovesTop, placePiece, STONE_BANK, WEB_SHORE, shoreAt, type ShorePiece } from "@/lib/shoreline";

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
    const shore = (x: number) => shoreAt(x, w, innerHeight);
    const place = (el: HTMLElement, p: ShorePiece) => {
      const r = placePiece(p, w, innerHeight);
      el.style.left = `${r.left}px`;
      el.style.top = `${r.top}px`;
      el.style.width = `${r.width}px`;
      el.style.height = `${r.height}px`;
      return r.top + r.height;
    };
    const layout = () => {
      w = layer.clientWidth;
      h = sandHeight(w, innerHeight);
      const garden = layer.parentElement!;
      garden.style.setProperty("--garden-height", `${gardenHeight(w, innerHeight)}px`);
      garden.style.setProperty("--sand-height", `${h}px`);
      const pts = ["0px 0px", `${w}px 0px`];
      for (let i = 48; i >= 0; i--) {
        const x = (w * i) / 48;
        pts.push(`${x.toFixed(1)}px ${shore(x).toFixed(1)}px`);
      }
      layer.style.clipPath = `polygon(${pts.join(",")})`;
      // The edge layers clip the pieces hanging off the sides, and their
      // shadows scale with them.
      let bottom = 0;
      WEB_SHORE.forEach((p, i) => (bottom = Math.max(bottom, place(edge.children[i] as HTMLElement, p))));
      const strip = placePiece(STONE_BANK, w, innerHeight);
      edge.style.maskPosition = `${strip.left}px ${strip.top}px`;
      edge.style.maskSize = `${strip.width}px ${strip.height}px`;
      edge.style.maskRepeat = "no-repeat";
      if (!edge.style.maskImage) {
        const bank = bankOutline(w, innerHeight).map(([x, y]) => `${x}px ${y}px`);
        edge.style.clipPath = `polygon(${bank.join(",")}, 100% 100%, 0 100%)`;
      }
      edge.style.height = `${Math.ceil(bottom + 80 * w / 1440)}px`;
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
      stopGarden = startGarden(sandCanvas, nightCanvas, stoneCanvas, () => ({ w, h }), (x, y) => y < shore(x) - 4, {
        at: shore,
        grooves: (x) => groovesTop(x, w, innerHeight),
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
        </div>
        <div className="light-pool" />
        <canvas ref={stones} className="garden-stones absolute inset-0 h-full w-full" />
        <Blossoms />
      </div>
      <div ref={shoreLayer} aria-hidden="true" className="garden-bank pointer-events-none absolute inset-x-0 top-0 -z-[5] overflow-hidden">
        {WEB_SHORE.map((p, i) => (
          <div key={i} className="absolute">
            <ShoreImage piece={p} />
          </div>
        ))}
      </div>
    </>
  );
}

// Place all projections on the bare sand, below every coloured layer.
// Cycles has already shaded the gravel and moss beneath neighbouring stones.
function ShoreImage({ piece }: { piece: ShorePiece }) {
  const name = piece.src.slice(7, -5) as keyof typeof SHADOWS;
  const layer = (suffix: string, className: string) => {
    const base = `/shore/${name}${suffix}`;
    const src = `${base}.webp`;
    const image = SHORE_IMAGES[src as keyof typeof SHORE_IMAGES];
    const srcSet = image && [...image.widths.map((w) => `${base}-${w}.webp ${w}w`), `${src} ${image.width}w`].join(", ");
    const shadow = suffix === "-shadow" ? SHADOWS[name] : undefined;
    const width = piece.box[2] * (shadow ? parseFloat(shadow.width) / 100 : 1);
    return (
      // eslint-disable-next-line @next/next/no-img-element -- pre-rendered srcset for the static export
      <img
        data-src={src}
        data-srcset={srcSet}
        sizes={`${((width * 1.12 * 100) / 1440).toFixed(2)}vw`}
        alt=""
        draggable={false}
        decoding="async"
        className={`absolute max-w-none ${className}`}
        style={shadow}
      />
    );
  };
  return (
    <>
      {layer("-shadow", "sun-shadow")}
      <div className="exposures z-[1]">
        {layer("", "sunlit")}
        {layer("-night", "moonlit")}
      </div>
    </>
  );
}
