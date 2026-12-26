"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import shadows from "@/lib/garden-shadows.json";

// Position, sprite, width and rotation. A few petals have already settled
// beneath the bough, with two whole flowers further down the garden.
const petals = [
  [39, 19, 1, 21, 12], [48, 29, 0, 17, -30], [49.5, 28, 4, 12, 120],
  [58, 18, 3, 19, 40], [66, 24, 2, 14, 167], [86, 34, 1, 24, 34],
  [92, 48, 4, 16, -24], [89, 61, 0, 19, 78], [91, 62, 3, 16, 158],
  [82, 75, 5, 35, 40], [80, 78, 4, 13, -60], [76, 80, 3, 21, 80],
  [47, 70, 5, 33, -15], [44, 72, 0, 16, -22], [52, 59, 2, 12, 6],
  [37, 83, 1, 23, 140], [22, 79, 3, 14, 60], [26, 82, 2, 13, 30],
  [5, 62, 1, 17, 15], [8, 24, 0, 17, -42], [58, 95, 4, 16, 60],
];

// Match the even blue skylight on the quartz. The moving petals pick up
// the warm light only as they cross the lantern's pool.
function petalLightMap(field: DOMRect, pool: DOMRect) {
  const { width, height } = field;
  const cx = pool.left + pool.width / 2 - field.left;
  const cy = pool.top + pool.height / 2 - field.top;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <defs>
      <radialGradient id="lamp" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${pool.width / 2}">
        <stop stop-color="#ffe4ac"/>
        <stop offset=".18" stop-color="#ffdeb6" stop-opacity=".92"/>
        <stop offset=".44" stop-color="#ffd6bc" stop-opacity=".42"/>
        <stop offset=".72" stop-color="#ffc0af" stop-opacity=".09"/>
        <stop offset="1" stop-color="#ffc0af" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#lamp)"/>
  </svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

// Keep the branch and its shadow above both sand beds during the About pan.
export function CherryBough() {
  return (
    <div className="bough-pivot" aria-hidden="true">
      <div className="bough">
        <div className="sun-shadow" style={shadows.cherry} />
        <div className="exposures">
          <div className="sunlit" />
          <div className="moonlit" />
        </div>
      </div>
    </div>
  );
}

export function Blossoms() {
  const root = useRef<HTMLDivElement>(null);
  const grade = useRef<SVGFEImageElement>(null);
  const filterId = `petal-light-${useId().replaceAll(":", "")}`;

  useEffect(() => {
    const el = root.current;
    const sand = el?.parentElement;
    const light = sand?.querySelector(".light-pool");
    if (!el || !sand || !light) return;
    // Sample layout only. The browser grades the already animated pixels,
    // including flutter transforms and rake translations, in garden space.
    const layout = () => {
      const bounds = el.getBoundingClientRect();
      const pool = light.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;
      grade.current?.setAttribute("href", petalLightMap(bounds, pool));
    };
    const observer = new ResizeObserver(layout);
    observer.observe(el);
    observer.observe(light);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={root} className="blossoms" style={{ "--petal-filter": `url(#${filterId})` } as CSSProperties}>
      <svg className="petal-filter" aria-hidden="true" width="0" height="0">
        <defs>
          <filter id={filterId} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
            <feImage ref={grade} x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="lamp" />
            <feFlood floodColor="#5c7191" result="sky" />
            <feComposite in="lamp" in2="sky" operator="over" result="light" />
            <feFlood className="petal-daylight" floodColor="white" result="daylight" />
            <feComposite in="daylight" in2="light" operator="over" result="illumination" />
            <feComposite in="SourceGraphic" in2="illumination" operator="arithmetic" k1="1" />
          </filter>
        </defs>
      </svg>
      <canvas className="opening-rake absolute inset-x-0 top-0" width={0} height={0} suppressHydrationWarning />
      <div className="shade" />
      <div className="petal-field settled-petals">
        {petals.map(([x, y, sprite, size, angle], i) => (
          <i key={i} className="petal" style={{
            left: `${x}%`, top: `${y}%`, width: `calc(${size} * var(--petal-unit, 1px))`, rotate: `${angle}deg`,
            backgroundImage: `url(/garden/petal-${sprite}.webp)`,
          }} />
        ))}
      </div>
      <div className="suspension-shadow">
        <div className="beam">
          <div className="sun-shadow" style={shadows.beam} />
        </div>
        <div className="sun-shadow lantern-cast" style={shadows.lantern}>
          <span className="lamp-rest" />
          <span className="lamp-hover" />
          <span className="lamp-press" />
        </div>
      </div>
      <div className="petal-field falling-petals">
        {[71, 92, 64, 82, 96, 78].map((x, i) => (
          <div className="fall" key={x} style={{
            left: `${x}%`, animationDelay: `${-i * 3}s`, animationDuration: `${17 + i * 1.7}s`,
            "--drift": `${-16 - i * 4}vw`,
          } as CSSProperties}>
            <i className="petal" style={{ backgroundImage: `url(/garden/petal-${i % 5}.webp)`, animationDelay: `${-i * 1.1}s` }} />
          </div>
        ))}
      </div>
    </div>
  );
}
