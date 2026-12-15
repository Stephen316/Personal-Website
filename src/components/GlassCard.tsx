"use client";

import LiquidGlass from "liquid-glass-react";
import { useEffect, useRef, useState, type ReactNode } from "react";

// Size the decorative lens to the content. Keeping the links in normal flow
// preserves keyboard focus when a resize remounts the glass filter.
export function GlassCard({ children }: { children: ReactNode }) {
  const slot = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ width: number; height: number }>();

  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    const ro = new ResizeObserver(([{ contentRect: { width, height } }]) => {
      setSize({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={slot} className="glass-card relative">
      {size && size.width > 0 && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 leading-none">
          <LiquidGlass
            key={`${size.width}-${size.height}`}
            mouseContainer={slot}
            style={{ position: "absolute", top: "50%", left: "50%", display: "flex" }}
            cornerRadius={20}
            padding="0"
            elasticity={0}
            displacementScale={64}
            blurAmount={0.12}
            saturation={135}
            aberrationIntensity={1.2}
            mode="polar"
          >
            <div style={size} />
          </LiquidGlass>
        </div>
      )}
      <div className={`glass-panel relative panel-copy ${size?.width ? "with-lens" : ""}`}>{children}</div>
    </div>
  );
}
