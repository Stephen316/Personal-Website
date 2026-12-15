// Measured in preview heights. The rooftop scene is taller than the four
// following scenes, so a single linear mapping would open the first gap early.
export const centres = [1, 1.84, 2.52, 3.2, 3.88];
export const end = centres[centres.length - 1];

// Adapted from the Equilibrium building journey (96c162e). Only the active
// caption is rounded. The SVG keeps the fractional position between scenes.
export function floorPosition(scroll: number) {
  const next = centres.findIndex(centre => centre >= scroll);
  if (next === -1) return centres.length - 1;
  if (next === 0) return 0;
  const previous = centres[next - 1];
  return next - 1 + (scroll - previous) / (centres[next] - previous);
}

export function updateBuildingFloors(parts: NodeListOf<SVGGElement>, position: number, width: number, height: number) {
  const gap = width <= 640 ? 8 : width <= 900 || height < 700 ? 11 : 14;
  for (const part of parts) {
    const index = Number(part.dataset.floorIndex);
    const lift = (Math.min(position, index) - position) * gap;
    part.setAttribute("transform", `translate(0 ${lift.toFixed(2)})`);
  }
}
