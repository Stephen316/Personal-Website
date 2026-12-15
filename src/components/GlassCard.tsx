import type { ReactNode } from "react";

// CSS sizes the glass with its content, without scroll-time measurements.
export function GlassCard({ children }: { children: ReactNode }) {
  return (
    <div className="glass-card relative">
      <div aria-hidden="true" className="glass-panel pointer-events-none absolute inset-0" />
      <div className="relative panel-copy">{children}</div>
    </div>
  );
}
