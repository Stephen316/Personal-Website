// The shoreline: the curve where the sand meets the pond, and the moss and
// pebbles laid along it in the design (Figma, "Home — Desktop", 1440 x 900).

// Reserve enough room for the stones on short screens and for the
// width-scaled bank on wide ones.
export function gardenHeight(w: number, vh: number) {
  return Math.max(vh, w < 760 ? 680 : 480);
}

export function sandHeight(w: number, vh: number) {
  // Keep the taller raked bank below the controls on wide screens.
  return Math.round(gardenHeight(w, vh) + Math.max(vh * 0.3, w * 0.24 + vh * 0.07));
}

// The rendered waterline bends by 63 px at 1440. Match that bend on
// phones too, or the end clusters move independently of their moss.
export function shoreAmplitude(w: number) {
  return w * 63 / 1440;
}

export function shoreBase(w: number, vh: number) {
  return sandHeight(w, vh) - Math.max(shoreAmplitude(w), Math.min(vh * 0.07, 70)) * 1.15;
}

export function shoreAt(x: number, w: number, vh: number) {
  const amp = shoreAmplitude(w);
  const u = x / w;
  // Keep the wave and its derivative in pond.ts in sync.
  return shoreBase(w, vh) + amp * (0.82 * Math.cos(5.65 * u + 0.16) + 0.16 * Math.sin(9 * u - 1));
}

const DESIGN_W = 1440;
const DESIGN_VH = 900;

// Each tightly cropped image is positioned by its unrotated bounds in the
// 1440 × 900 layout. All rotations are baked in 3D before lighting.
export type ShorePiece = {
  src: string;
  box: [number, number, number, number];
};

// Sweep the last rake strokes in a single arc around the inlet.
export function groovesTop(x: number, w: number, vh: number) {
  const u = x / w;
  const apron = 169 + 90 * Math.exp(-((u / 0.21) ** 2)) + 75 * Math.exp(-(((1 - u) / 0.24) ** 2));
  return shoreAt(x, w, vh) - apron * w / DESIGN_W;
}

export const SHORE_PIECES: ShorePiece[] = [
  { src: "/shore/shoreline.webp", box: [-28, 922, 1496, 280] },
  { src: "/shore/moss-west.webp", box: [-28, 904, 548, 258] },
  { src: "/shore/moss-east.webp", box: [920, 904, 548, 258] },
  { src: "/shore/moss-middle.webp", box: [444, 904, 552, 258] },
  { src: "/shore/shore-pebbles-a.webp", box: [-36, 903, 292, 356] },
  { src: "/shore/shore-pebbles-b.webp", box: [224, 882, 272, 362] },
  { src: "/shore/shore-pebbles-c.webp", box: [464, 860, 272, 342] },
  { src: "/shore/shore-pebbles-d.webp", box: [704, 860, 272, 308] },
  { src: "/shore/shore-pebbles-e.webp", box: [944, 860, 272, 354] },
  { src: "/shore/shore-pebbles-f.webp", box: [1184, 882, 292, 380] },
];

// The dry outliers and the stones below water need more room than the gravel.
export const STONE_BANK: ShorePiece = { src: "/shore/suhama.webp", box: [-24, 855, 1488, 410] };
export const WEB_SHORE: ShorePiece[] = [...SHORE_PIECES.slice(0, 4), STONE_BANK];

// Pin the whole bank to a common datum.
export function placePiece(p: ShorePiece, w: number, vh: number) {
  const s = w / DESIGN_W;
  const [left, top, bw, bh] = p.box;
  const cx = left + bw / 2;
  const cy = top + bh / 2;
  const x = cx * s;
  const designWaterline = shoreBase(DESIGN_W, DESIGN_VH) - sandHeight(DESIGN_W, DESIGN_VH) + 1170;
  const y = shoreBase(w, vh) + (cy - designWaterline) * s;
  return { left: x - (bw * s) / 2, top: y - (bh * s) / 2, width: bw * s, height: bh * s };
}
