// The shoreline: the curve where the sand meets the pond, and the moss and
// boulders laid along it in the design (Figma, "Home — Desktop", 1440 x 900).

// Reserve enough room for both stones on short screens and for the
// width-scaled boulders on wide ones.
export function gardenHeight(w: number, vh: number) {
  return Math.max(vh, w < 760 ? 680 : 480);
}

export function sandHeight(w: number, vh: number) {
  // Keep the taller raked bank below the controls on wide screens.
  return Math.round(gardenHeight(w, vh) + Math.max(vh * 0.3, w * 0.24 + vh * 0.07));
}

// The moss scales with width. Limit the bend on tall screens so adjacent
// patches still overlap, while keeping the waterline at the same height.
export function shoreAmplitude(w: number, vh: number) {
  return Math.min(w * 0.065, vh * 0.07, 70);
}

export function shoreBase(w: number, vh: number) {
  return sandHeight(w, vh) - Math.min(vh * 0.07, 70) * 1.15;
}

export function shoreAt(x: number, w: number, vh: number) {
  const amp = shoreAmplitude(w, vh);
  const u = x / w;
  return shoreBase(w, vh) + amp * (Math.sin(u * Math.PI * 2.2 + 0.8) * 0.7 + Math.sin(u * Math.PI * 4.6 + 2.1) * 0.3);
}

const DESIGN_W = 1440;
const DESIGN_VH = 900;

// Each tightly cropped image is positioned by its unrotated bounds in the
// 1440 × 900 layout. Rotate around its centre, keeping the light above left.
export type ShorePiece = {
  src: string;
  box: [number, number, number, number];
  rotate?: number;
  shadow: "rock" | "moss";
  overContent?: boolean; // layered above the page's text, as in the design
};

// Where the grooves raked along the shore begin, in design px above the
// waterline, every 30 px across the page. Measured from the top edge of the
// design's shore-ripples layer, which traces the moss and boulders.
const GROOVES_FROM = [
  241, 250, 261, 263, 259, 245, 243, 245, 251, 260, 269, 272, 272, 267, 254, 238, 225, 213, 208, 208, 206, 206, 206, 213, 227,
  245, 258, 251, 238, 218, 207, 200, 204, 231, 247, 258, 269, 284, 295, 298, 294, 284, 277, 270, 253, 240, 220, 205, 192,
];

// The top of the shore grooves at page x, on a page w x vh. A Catmull-Rom
// curve through the samples: the grooves are spaced square to it, so a kink
// in its slope would step every groove sideways.
export function groovesTop(x: number, w: number, vh: number) {
  const s = w / DESIGN_W;
  const n = GROOVES_FROM.length;
  const i = Math.max(0, Math.min(n - 1.001, x / s / 30));
  const k = Math.floor(i);
  const t = i - k;
  const at = (j: number) => GROOVES_FROM[Math.max(0, Math.min(n - 1, j))];
  const p0 = at(k - 1);
  const p1 = at(k);
  const p2 = at(k + 1);
  const p3 = at(k + 2);
  const above = p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  return shoreAt(x, w, vh) - above * s;
}

// Bottom to top, as layered in the design.
export const SHORE_PIECES: ShorePiece[] = [
  { src: "/shore/shoreline.webp", box: [-24, 1010, 1488, 268], shadow: "moss" },
  { src: "/shore/moss-fringe.webp", box: [105, 947, 635, 184], rotate: -4, shadow: "moss" },
  { src: "/shore/moss-fringe.webp", box: [935, 936, 614, 202], rotate: 14, shadow: "moss" },
  { src: "/shore/moss-fringe.webp", box: [496, 947, 655, 175], rotate: -2, shadow: "moss" },
  { src: "/shore/shore-boulder-a.webp", box: [-68, 974, 268, 256], shadow: "rock" },
  { src: "/shore/shore-boulder-b.webp", box: [138, 938, 305, 286], rotate: 4, shadow: "rock" },
  { src: "/shore/shore-boulder-c.webp", box: [622, 894, 426, 250], rotate: 5, shadow: "rock" },
  { src: "/shore/shore-boulder-d.webp", box: [1004, 914, 266, 260], rotate: 10, shadow: "rock" },
  { src: "/shore/shore-boulder-e.webp", box: [1238, 973, 318, 261], rotate: -8, shadow: "rock" },
  { src: "/shore/shore-boulder-f.webp", box: [401, 987, 252, 173], rotate: -7, shadow: "rock", overContent: true },
];

// Where a piece goes on a page w x vh: scaled with the width, and pinned to
// the waterline under its centre. The original drawing ended at y=1170.
export function placePiece(p: ShorePiece, w: number, vh: number) {
  const s = w / DESIGN_W;
  const [left, top, bw, bh] = p.box;
  const cx = left + bw / 2;
  const cy = top + bh / 2;
  const x = cx * s;
  const designWaterline = shoreAt(cx, DESIGN_W, DESIGN_VH) - sandHeight(DESIGN_W, DESIGN_VH) + 1170;
  const y = shoreAt(x, w, vh) + (cy - designWaterline) * s;
  return { left: x - (bw * s) / 2, top: y - (bh * s) / 2, width: bw * s, height: bh * s };
}
