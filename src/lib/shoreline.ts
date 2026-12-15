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
export const BANK_MASK = "/garden/bank-edge.webp";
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

// Trace the gaps between whole pebbles in the stone strip's local coordinates.
// The asset builder softens this guide around the retained stones. The
// polygon also serves as a fallback while the shared mask is loading.
const bankEdge = [
  [0,169], [91,162], [96,161], [103,155], [110,155], [114,159], [130,159], [136,149], [140,145],
  [144,145], [150,149], [153,156], [172,176], [183,176], [188,181], [193,180], [198,175], [212,175],
  [218,169], [224,169], [230,173], [245,173], [284,166], [292,162], [346,157], [353,156], [356,153],
  [365,154], [370,159], [374,168], [376,170], [383,170], [386,168], [393,156], [398,151], [411,150],
  [415,143], [418,145], [460,143], [466,139], [470,132], [475,133], [481,139], [490,139], [495,144],
  [499,145], [512,142], [520,144], [525,139], [529,139], [532,134], [540,135], [547,127], [560,129],
  [635,125], [645,121], [653,121], [660,116], [666,118], [672,125], [706,126], [713,119], [717,119],
  [723,115], [729,117], [735,113], [737,115], [740,123], [745,121], [753,123], [757,127], [760,134],
  [766,137], [778,131], [782,119], [784,118], [798,115], [803,120], [813,120], [817,116], [839,114],
  [846,108], [852,110], [871,110], [877,104], [890,106], [904,99], [908,103], [914,100], [927,103],
  [941,113], [960,113], [966,108], [974,114], [989,114], [998,126], [1000,126], [1004,121], [1012,121],
  [1015,125], [1024,126], [1031,131], [1036,129], [1041,133], [1045,131], [1051,132], [1057,127], [1079,126],
  [1090,119], [1095,119], [1099,123], [1107,123], [1110,126], [1115,137], [1118,140], [1133,139], [1143,142],
  [1149,149], [1152,150], [1157,150], [1160,147], [1171,147], [1197,157], [1216,156], [1225,165], [1234,168],
  [1240,173], [1244,172], [1250,165], [1252,165], [1259,171], [1273,175], [1274,174], [1278,162], [1289,156],
  [1292,159], [1297,158], [1299,160], [1302,168], [1311,177], [1313,181], [1321,184], [1373,186], [1419,181],
  [1429,177], [1488,174],
];

export function bankOutline(w: number, vh: number) {
  const { left, top } = placePiece(STONE_BANK, w, vh);
  const scale = w / DESIGN_W;
  return bankEdge.map(([x, y]) => [left + x * scale, top + y * scale]);
}

// Average over several stones so the rake rounds each bend without tracing
// individual pebbles. Weight by segment length to avoid bias at detailed edges.
export function groovesTop(x: number, w: number, vh: number) {
  const { left, top } = placePiece(STONE_BANK, w, vh);
  const scale = w / DESIGN_W;
  const u = (x - left) / scale;
  let sum = 0;
  let total = 0;
  for (let i = 1; i < bankEdge.length; i++) {
    const [a, y] = bankEdge[i - 1];
    const [b, z] = bankEdge[i];
    const distance = (a + b) / 2 - u;

    const weight = (b - a) * Math.exp(-0.5 * (distance / 55) ** 2);
    sum += weight * (y + z) / 2;
    total += weight;
  }
  return top + (sum / total) * scale - Math.max(32, 46 * scale);
}
