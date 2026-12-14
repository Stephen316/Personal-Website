"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { startGarden } from "@/lib/garden";
import { lightStone } from "@/lib/sand";
import { startPond } from "@/lib/pond";
import SHORE_IMAGES from "@/lib/shore-images.json";
import { gardenHeight, sandHeight, groovesTop, placePiece, SHORE_PIECES, shoreAt, type ShorePiece } from "@/lib/shoreline";

// The page background: the zen garden's sand on top of a koi pond. Both are
// ordinary absolutely positioned layers in the page, so the browser scrolls
// them with the content: the sand ends in a hard, curved shoreline, edged
// with moss and boulders, and the pond canvas runs from just above it to the
// bottom of the page.
export function Scene() {
  const sandLayer = useRef<HTMLDivElement>(null);
  const sand = useRef<HTMLCanvasElement>(null);
  const stones = useRef<HTMLCanvasElement>(null);
  const floor = useRef<HTMLCanvasElement>(null);
  const shoreLayer = useRef<HTMLDivElement>(null);
  const overLayer = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!sandLayer.current || !sand.current || !stones.current || !floor.current || !shoreLayer.current || !overLayer.current) return;
    const layer = sandLayer.current;
    const sandCanvas = sand.current;
    const stoneCanvas = stones.current;
    const pondCanvas = floor.current;
    const edges: [HTMLElement, ShorePiece[]][] = [
      [shoreLayer.current, UNDER],
      [overLayer.current, OVER],
    ];

    let w = 0;
    let h = 0;
    let amp = 0;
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
      w = innerWidth;
      h = sandHeight(w, innerHeight);
      const garden = layer.parentElement!;
      garden.style.setProperty("--garden-height", `${gardenHeight(w, innerHeight)}px`);
      garden.style.setProperty("--sand-height", `${h}px`);
      amp = Math.min(innerHeight * 0.07, 70);
      const pts = ["0px 0px", `${w}px 0px`];
      for (let i = 48; i >= 0; i--) {
        const x = (w * i) / 48;
        pts.push(`${x.toFixed(1)}px ${shore(x).toFixed(1)}px`);
      }
      layer.style.clipPath = `polygon(${pts.join(",")})`;
      // The edge layers clip the pieces hanging off the sides, and their
      // shadows scale with them.
      for (const [edge, pieces] of edges) {
        let bottom = 0;
        pieces.forEach((p, i) => (bottom = Math.max(bottom, place(edge.children[i] as HTMLElement, p))));
        edge.style.height = `${Math.ceil(bottom)}px`;
        edge.style.setProperty("--s", String(w / 1440));
      }
    };
    const titleRight = () => {
      const title = layer.parentElement?.querySelector(".hero h1");
      if (!title) return 0;
      const range = document.createRange();
      range.selectNodeContents(title);
      return range.getBoundingClientRect().right;
    };
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let stopGarden = () => {};
    let stopPond = () => {};
    let started = false;
    // A page loaded in a hidden tab or zero-size frame has no viewport yet;
    // nothing can be sized until it does, so start on the first real size.
    const start = () => {
      if (started || !innerWidth || !innerHeight) return;
      started = true;
      layout();
      addEventListener("resize", layout);
      stopGarden = startGarden(sandCanvas, stoneCanvas, () => ({ w, h }), (x, y) => y < shore(x) - 4, titleRight, {
        at: shore,
        grooves: (x) => groovesTop(x, w, innerHeight),
      });
      stopPond = startPond(pondCanvas, { base: () => h - amp * 1.15, amp: () => amp, at: shore }, reduced ? "still" : "full");
    };
    start();
    if (!started) addEventListener("resize", start);

    return () => {
      removeEventListener("resize", start);
      removeEventListener("resize", layout);
      stopGarden();
      stopPond();
    };
  }, []);

  return (
    <>
      <div aria-hidden="true" className="pond-floor pointer-events-none absolute inset-0 -z-20 overflow-hidden bg-water">
        <canvas ref={floor} className="absolute inset-x-0 top-0 w-full" />
      </div>
      <div ref={sandLayer} aria-hidden="true" className="garden-sand pointer-events-none absolute inset-x-0 top-0 -z-10">
        <canvas ref={sand} className="absolute inset-0 h-full w-full blur-[0.4px]" />
        <canvas ref={stones} className="absolute inset-0 h-full w-full" style={{ filter: "hue-rotate(-4deg) contrast(1.06) brightness(1.03) saturate(0.94)" }} />
      </div>
      <div ref={shoreLayer} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-[5] overflow-hidden">
        {UNDER.map((p, i) => (
          <div key={i} className="absolute" style={{ filter: p.shadow && SHADOWS[p.shadow] }}>
            <ShoreImage piece={p} />
          </div>
        ))}
      </div>
      {/* In the design one boulder is the topmost layer, over the text. */}
      <div ref={overLayer} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-10 overflow-hidden">
        {OVER.map((p, i) => (
          <div key={i} className="absolute" style={{ filter: p.shadow && SHADOWS[p.shadow] }}>
            <ShoreImage piece={p} />
          </div>
        ))}
      </div>
    </>
  );
}

const UNDER = SHORE_PIECES.filter((p) => !p.overContent);
const OVER = SHORE_PIECES.filter((p) => p.overContent);

// Cast onto the next layer in page coordinates, after the individual
// cut-outs have rotated. Both shadows fall along the garden sun direction.
const SHADOWS = {
  rock: "drop-shadow(calc(2px * var(--s)) calc(3.6px * var(--s)) calc(4px * var(--s)) rgb(36 27 11 / 0.84)) drop-shadow(calc(10px * var(--s)) calc(18px * var(--s)) calc(12px * var(--s)) rgb(29 24 11 / 0.54))",
  moss: "drop-shadow(calc(2px * var(--s)) calc(4px * var(--s)) calc(4px * var(--s)) rgb(48 43 20 / 0.38))",
};

// The image's srcset (its smaller copies from scripts/build-shore-variants.cjs
// and the original) and its drawn width as a share of the viewport, since the
// shore scales with the page width. The width is padded by 1.12x, just over
// the root of the 1.25x step between copies: on high-DPI screens Chrome may
// pick the copy below the one that covers the padded width, and the padding
// keeps that copy at least as wide as the image is drawn.
function shoreSrcSet(piece: ShorePiece, iw: number, ih: number) {
  const { width, height, widths } = SHORE_IMAGES[piece.src as keyof typeof SHORE_IMAGES];
  const fit = piece.fit;
  const drawn = fit === "cover" ? Math.max(iw, (ih * width) / height) : fit === "contain" ? Math.min(iw, (ih * width) / height) : iw;
  const base = piece.src.replace(/\.webp$/, "");
  return {
    srcSet: [...widths.map((w) => `${base}-${w}.webp ${w}w`), `${piece.src} ${width}w`].join(", "),
    sizes: `${((drawn * 1.12 * 100) / 1440).toFixed(2)}vw`,
  };
}

// A design image inside its placed bounding box: its own box centred in that,
// turned, and filled as the design fills it. The <picture> keeps React from
// hoisting a preload for every image into the head, ahead of the CSS and
// fonts; the browser still finds and fetches them as it parses the page.
function ShoreImage({ piece }: { piece: ShorePiece }) {
  const [, , bw, bh] = piece.box;
  const [iw, ih] = piece.inner ?? [bw, bh];
  const { srcSet, sizes } = shoreSrcSet(piece, iw, ih);
  const frame: CSSProperties = {
    position: "absolute",
    left: `${((bw - iw) / 2 / bw) * 100}%`,
    top: `${((bh - ih) / 2 / bh) * 100}%`,
    width: `${(iw / bw) * 100}%`,
    height: `${(ih / bh) * 100}%`,
    transform: piece.rotate ? `rotate(${piece.rotate}deg)` : undefined,
    filter: "hue-rotate(5deg) saturate(0.94)",
  };
  const fit = piece.fit;
  const crop: CSSProperties = typeof fit === "string"
    ? { height: "100%", objectFit: fit }
    : { height: `${fit.h}%`, top: `${fit.top}%`, left: `${fit.left}%` };
  const image = useRef<HTMLImageElement>(null);
  const texture = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const img = image.current;
    const canvas = texture.current;
    if (!img || !canvas) return;

    // A cached source can finish before hydration. Later loads may select a
    // different srcset candidate, so ignore decodes for an obsolete source.
    let live = true;
    const relight = async () => {
      const source = img.currentSrc;
      // naturalWidth is density-corrected. Keep the actual decoded pixels.
      const bitmap = await createImageBitmap(img).catch(() => null);
      if (!bitmap) return;
      if (live && source === img.currentSrc && lightStone(bitmap, canvas, piece.rotate)) {
        img.style.visibility = "hidden";
      }
      bitmap.close();
    };
    img.addEventListener("load", relight);
    if (img.complete && img.naturalWidth) void relight();
    return () => {
      live = false;
      img.removeEventListener("load", relight);
    };
  }, [piece.rotate]);

  return (
    <div style={frame}>
      <div className="absolute inset-0 overflow-hidden">
        <picture>
          <img ref={image} src={piece.src} srcSet={srcSet} sizes={sizes} alt="" draggable={false} decoding="async" className="absolute w-full max-w-none" style={crop} />
        </picture>
        {piece.shadow === "rock" && <canvas ref={texture} className="absolute w-full max-w-none" style={crop} />}
      </div>
    </div>
  );
}
