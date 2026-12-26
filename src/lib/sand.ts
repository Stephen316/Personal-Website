// The rake and both lighting states share one height field. Relighting never
// touches the rake's history or the surface around the stones.

// r is the half-width; aspect is height/width, so the stone is an r by r*aspect oval.
export type Stone = { x: number; y: number; r: number; aspect: number };
export type Rgb = { r: number; g: number; b: number };

// The sand's colour and grain: an RGBA tile repeated across the garden.
export type SandTile = { w: number; h: number; data: Uint8ClampedArray; startX?: number };

const GRAIN = 512;

// Stand-in grain for before the sand photo loads: fine noise, scattered
// darker and lighter grains, and soft mottling whose waves fit the tile
// exactly so the repeat has no seam.
export function grainTile(base: Rgb): SandTile {
  const data = new Uint8ClampedArray(GRAIN * GRAIN * 4);
  const rand = mulberry32(7);
  const k = (Math.PI * 2) / GRAIN;
  for (let y = 0; y < GRAIN; y++) {
    for (let x = 0; x < GRAIN; x++) {
      const mottle = (Math.sin(x * k * 3 + Math.sin(y * k * 2) * 1.5) + Math.sin((x + y) * k * 2)) * 0.012;
      const r = rand();
      let v = (rand() - 0.5) * 0.07 + mottle;
      if (r < 0.025) v -= 0.08 + rand() * 0.1;
      else if (r > 0.985) v += 0.07 + rand() * 0.06;
      const i = (y * GRAIN + x) * 4;
      data[i] = base.r * (1 + v);
      data[i + 1] = base.g * (1 + v);
      data[i + 2] = base.b * (1 + v);
      data[i + 3] = 255;
    }
  }
  return { w: GRAIN, h: GRAIN, data };
}

const TAU = Math.PI * 2;
type Dir = { x: number; y: number };
export type RakePoint = Dir & { load: number };
type PathPoint = RakePoint & { s: number };

export type SandLamp = {
  x: number; y: number; height: number;
  light: Float32Array;
  stones: Stone[];
  shadowContrast: number;
};
export type SkyPatch = { x: number; y: number; image: ImageData };
type Region = { x: number; y: number; w: number; h: number };

// The Cycles study in scripts/blender/raked_sand.py uses a 14.04 cm pitch,
// 1.2 cm amplitude and 1 cm pixels. The two-pixel slope is therefore 0.6g.
export const PITCH = 14.04;
export const rakePitch = (width: number) => width < 760 ? 10 : PITCH;
export const boulderRadius = (w: number, vh: number) =>
  w < 760 ? Math.min(w * .14, vh * .082) : Math.min(w * .092, vh * .145);
const ringWidth = (radius: number, pitch: number) => Math.min(7 * pitch, radius * .89);
const SLOPE = .59; // fitted normal scale for the two-pixel height difference
const DIM_BEAM = .032;
export const LAMP_REACH = 6; // in lamp heights
const SHADOW_STEP = 1.8; // longest step towards the lamp, in study pixels
export const CELLS = 12; // per lamp height, for the much softer shadows of the stones
const CENTER = LAMP_REACH * CELLS;
export const SIDE = 2 * CENTER + 1;

// The displaced quartz study measures how the grooves react to light.
// The Hero camera also sees the colour of the scan, paper and blossoms.
// Sample that colour difference at the flat bed's irradiance so a change
// in slope shifts the highlight without reapplying the tint.
const exposure = new Float32Array(512 * 3);
const tint = new Float32Array(exposure.length);
for (let i = 0; i < 512; i++) {
  const e = Math.min(1.35, .08 * i / (512 - i));
  const k = 3 * i;
  exposure[k] = 80.8 + e * (2494 + 538 * e) / (1 + e * (14.34 + 2.43 * e));
  exposure[k + 1] = 100 + e * (756 - 374 * e) / (1 + e * (5.05 - 2.87 * e));
  exposure[k + 2] = 116 + e * (129 + 1289 * e) / (1 + e * (4.97 + 11.07 * e));
  tint[k] = 79 + e * (2214 - 103 * e) / (1 + e * (12.13 - .8 * e)) - exposure[k];
  tint[k + 1] = 97 + e * (586 - 73 * e) / (1 + e * (4.02 - .8 * e)) - exposure[k + 1];
  tint[k + 2] = 114 + e * (5514 * e - 329) / (1 + e * (23.48 + 40.67 * e)) - exposure[k + 2];
}

function lightIndex(power: number) {
  return 3 * ((512 * power / (power + .08) + .5) | 0);
}

// The camera looks straight down. A wall reflects the disk towards it
// when its normal bisects the viewing and lighting directions. Subtract
// the flat reflection already present in the calibrated exposure.
function quartzReflection(radius2: number, facing: number, slope2: number) {
  const hz = 1 + Math.sqrt(1 + radius2);
  const halfLength2 = radius2 + hz * hz;
  const normalLength2 = 1 + SLOPE * SLOPE * slope2;
  const dot = Math.max(0, hz + SLOPE * facing);
  const cos2 = dot * dot / (halfLength2 * normalLength2);
  const flat = hz * hz / halfLength2;
  return cos2 ** 6 - flat ** 6;
}

// Fractional samples keep the shadow edge continuous as a furrow turns.
function bilinear(z: Float32Array, w: number, x: number, y: number) {
  const col = Math.floor(x), row = Math.floor(y);
  const k = row * w + col;
  const u = x - col, v = y - row;
  return (z[k] * (1 - u) + z[k + 1] * u) * (1 - v) + (z[k + w] * (1 - u) + z[k + w + 1] * u) * v;
}

// Project the three Blender height scans in lamp space. Even during the
// swing the shadow starts at the actual responsive position of each rock.
export function createSandLamp(
  lamp: Dir & { height: number }, stones: Stone[], atlas: SandTile | null,
): SandLamp {
  const top = new Float32Array(SIDE * SIDE);
  const scale = CELLS / lamp.height;
  let first = SIDE, leftmost = SIDE, rightmost = -1;
  for (let i = 0; atlas && i < stones.length; i++) {
    const stone = stones[i];
    const box = stoneBox(stone);
    const left = CENTER + (box.x - lamp.x) * scale;
    const start = CENTER + (box.y - lamp.y) * scale;
    const w = box.w * scale, h = box.h * scale;
    for (let y = Math.max(0, Math.ceil(start)); y < Math.min(SIDE, start + h); y++) {
      const row = Math.floor((i + (y - start) / h) * atlas.w);
      for (let x = Math.max(0, Math.ceil(left)); x < Math.min(SIDE, left + w); x++) {
        const col = Math.floor((x - left) * atlas.w / w);
        // The atlas encodes elevation as a fraction of the crop width.
        const z = atlas.data[4 * (row * atlas.w + col)] * w / 255;
        top[y * SIDE + x] = z;
        if (z > 0) {
          first = Math.min(first, y);
          leftmost = Math.min(leftmost, x);
          rightmost = Math.max(rightmost, x);
        }
      }
    }
  }
  const light = new Float32Array(top.length);
  for (let y = 0; y < SIDE; y++) {
    const dy = (y - CENTER) / CELLS;
    for (let x = 0; x < SIDE; x++) {
      const dx = (x - CENTER) / CELLS;
      const radius2 = dx * dx + dy * dy;
      if (radius2 >= LAMP_REACH ** 2) continue;
      const k = y * SIDE + x;
      // Sweep the old left-hand profile around the lamp. The same disk
      // illuminates the bed at rest and throughout the swing (lantern.py).
      const beam = (1 + .682 * Math.sqrt(radius2)) / (1 + radius2) ** 2;
      // Sample the 76 cm disk. Each step towards it climbs one grid cell.
      // Skip rays that never reach the first row of the stone scans.
      let blocked = 0;
      if (Math.max(y, CENTER + 3) >= first &&
          Math.max(x, CENTER + 3) >= leftmost && Math.min(x, CENTER - 3) <= rightmost) {
        for (let v = -1; v <= 1; v++) {
          for (let u = -1; u <= 1; u++) {
            for (let j = 1; j < CELLS; j++) {
              const row = (y + (.2 * v - dy) * j + .5) | 0;
              const col = (x + (.2 * u - dx) * j + .5) | 0;
              if (top[row * SIDE + col] > j) {
                blocked++;
                break;
              }
            }
          }
        }
      }
      const edge = ramp((LAMP_REACH ** 2 - radius2) / (2 * LAMP_REACH - 1));
      light[k] = (1 - blocked / 9) * beam * edge;
    }
  }
  return { ...lamp, light, stones, shadowContrast: .6 };
}

// Only this soft light changes each frame. The full-size moonlit grain
// and rake marks below it come from the same shade pass as the still.
export function writeSpill(image: ImageData, lamp: SandLamp) {
  for (let i = 0; i < lamp.light.length; i++) {
    const k = lightIndex(lamp.light[i]);
    image.data[4 * i] = exposure[k] + tint[k] - 79;
    image.data[4 * i + 1] = exposure[k + 1] + tint[k + 1] - 97;
    image.data[4 * i + 2] = exposure[k + 2] + tint[k + 2] - 114;
    image.data[4 * i + 3] = 255;
  }
}

// The open sky lights the wall facing away from a nearby stone. Fit to a
// sky-only pass of the three scans, in descending order of footprint.
function skyRelief(stones: Stone[], x: number, y: number, gx: number, gy: number) {
  let light = 0;
  for (let i = 0; i < stones.length; i++) {
    const stone = stones[i];
    const dx = (stone.x - x) / stone.r, dy = (stone.y - y) / stone.r;
    const d2 = dx * dx + dy * dy;
    if (d2 >= 9) continue;
    const strength = i === 1 ? 9 : 19;
    light += strength * (gx * dx + gy * dy) * (1 / ((.35 + d2) ** 2) - 1 / (9.35 ** 2));
  }
  return light;
}

// Compact rounded cross section with zero slope at both edges.
function mound(x: number) {
  const b = Math.max(0, 1 - x * x);
  return b * b;
}

// Measured in tine spacings. The two shoulders hold the volume displaced
// by the channel. Past the last tooth there is no neighbouring shoulder.
function tineProfile(d: number, radius: number, outside = false) {
  const ridge = mound((d - .42) / .23);
  const neighbour = outside ? 0 : mound((.58 - d) / .23);
  return (ridge + neighbour) * radius / .46 - mound(d / radius);
}

function tineRadius(load: number) {
  return .19 + .07 * load;
}

function parallelGrooves(u: number, load = 1) {
  return load * tineProfile(Math.abs(u - Math.round(u)), tineRadius(load));
}

function ramp(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

// Uniform cubic B-spline, used both to round the hand-drawn path and to
// sample distances between grid points without putting kinks in the sand.
function spline(a: number, b: number, c: number, d: number, t: number) {
  const u = 1 - t;
  const u3 = u * u * u, t3 = t * t * t;
  return (u3 * a + (4 - 6 * t * t + 3 * t3) * b + (4 - 6 * u * u + 3 * u3) * c + t3 * d) / 6;
}

// The inside tooth travels clockwise along the exposed shoulders. Each
// section is anchored to its stone in units of the boulder's radius, as in
// layoutStones. Bridge the slots that are too tight to turn the rake in.
function stonePath([main, side, pebble]: Stone[]) {
  const handles: Dir[] = [];
  const around = (stone: Stone, points: [number, number][]) => {
    for (const [x, y] of points) {
      handles.push({ x: (stone.x - main.x) / main.r + x, y: (stone.y - main.y) / main.r + y });
    }
  };
  around(main, [
    [-.52, -1.13], [-.06, -1.25], [.18, -1.16], [.58, -.91], [.74, -.47],
    [.94, -.21], [1.22, .13], [1, .40], [.63, .65], [.23, .66],
    [-.04, .92], [-.21, 1.14], [-.48, 1.25],
  ]);
  if (pebble) around(pebble, [[.33, .24], [.23, .37], [-.26, .41], [-.33, .15], [-.42, -.17]]);
  around(side, [
    [.08, .49], [-.23, .41], [-.74, .40], [-.76, .08],
    [-.45, -.23], [-.06, -.49], [.18, -.36], [.51, -.46],
  ]);
  around(main, [[-.97, -.32], [-.975, -.65], [-.96, -.87], [-.77, -1.01]]);

  return smoothLoop(handles);
}

// Complete the hidden edges when the two smaller stones stand alone on
// About. The handles are relative to each scan's own half-width.
export type SoloStone = "rock" | "pebble";
const soloPaths = {
  rock: [
    [-1.22, .39], [-1.04, -.04], [-.76, -.39], [-.49, -.48],
    [-.16, -.72], [.12, -.73], [.48, -.57], [.83, -.39],
    [1.14, -.14], [1.17, .24], [1, .61], [.70, .73],
    [.24, .60], [-.24, .64], [-.68, .64], [-1.12, .58],
  ],
  pebble: [
    [-1.28, -.47], [-.84, -.73], [-.16, -1.19], [.31, -1.36],
    [.56, -.99], [.74, -.14], [1.01, .30], [1.37, .88],
    [.76, 1.10], [-.38, 1.37], [-.98, 1.10], [-1.17, .24],
  ],
} satisfies Record<SoloStone, [number, number][]>;

function smoothLoop(handles: Dir[]) {
  const path: Dir[] = [];
  const n = handles.length, steps = 8;
  for (let i = 0; i < n; i++) {
    const a = handles[i], b = handles[(i + 1) % n], c = handles[(i + 2) % n], d = handles[(i + 3) % n];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      path.push({ x: spline(a.x, b.x, c.x, d.x, t), y: spline(a.y, b.y, c.y, d.y, t) });
    }
  }
  return path;
}

// Measure perpendicular to the same loop for every tooth. At an inside
// bend the two sweeps meet in a small crease instead of stretching apart.
function pathDistance(path: Dir[], x: number, y: number) {
  let best = Infinity;
  let a = path[path.length - 1];
  for (const b of path) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const px = x - a.x, py = y - a.y;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy)));
    const d2 = (px - t * dx) ** 2 + (py - t * dy) ** 2;
    if (d2 < Math.abs(best)) best = px * dy > py * dx ? d2 : -d2;
    a = b;
  }
  return Math.sign(best) * Math.sqrt(Math.abs(best));
}

// Sample the distance on a small grid once per layout. Interpolate one
// column at a time in the same order as the background sweeps below.
function stoneOutline(stones: Stone[], width: number, solo?: SoloStone) {
  const [main, side] = stones;
  if (!side && !solo) {
    return (x: number) => (y: number) => {
      const dx = x - main.x, dy = y - main.y;
      const oval = Math.hypot(dx, dy / main.aspect);
      return Math.hypot(dx, dy) * (1 - 1.07 * main.r / Math.max(oval, .001));
    };
  }

  const path = solo ? smoothLoop(soloPaths[solo].map(([x, y]) => ({ x, y }))) : stonePath(stones);
  const scale = solo ? Math.min(15, main.r / 3) : 15; // grid cells per stone radius
  const margin = Math.ceil(width / main.r * scale) + 2; // include spline neighbours
  const xs = path.map(p => p.x * scale), ys = path.map(p => p.y * scale);
  const left = Math.floor(Math.min(...xs)) - margin, top = Math.floor(Math.min(...ys)) - margin;
  const w = Math.ceil(Math.max(...xs)) + margin - left + 1;
  const h = Math.ceil(Math.max(...ys)) + margin - top + 1;
  const rows = Array.from({ length: h }, (_, j) => Float32Array.from({ length: w }, (_, i) =>
    pathDistance(path, (left + i) / scale, (top + j) / scale)));
  const column = new Float32Array(h);
  return (x: number) => {
    const u = (x - main.x) / main.r * scale - left;
    if (u < 1 || u >= w - 2) return null;
    const i = Math.floor(u);
    for (let j = 0; j < h; j++) {
      const row = rows[j];
      column[j] = spline(row[i - 1], row[i], row[i + 1], row[i + 2], u - i);
    }
    return (y: number) => {
      const v = (y - main.y) / main.r * scale - top;
      if (v < 1 || v >= h - 2) return Infinity;
      const j = Math.floor(v);
      return main.r * spline(column[j - 1], column[j], column[j + 1], column[j + 2], v - j);
    };
  };
}

function stoneGrooves(base: number, distance: number, width: number, spacing: number) {
  if (distance >= width) return base;
  // Only the innermost tooth's shoulder reaches inside the loop.
  const u = distance / spacing;
  const ring = u < 0 ? tineProfile(-u, tineRadius(1), true) : parallelGrooves(u);
  return base + (ring - base) * ramp((width - distance) / spacing);
}

// Smooth 1D value noise in [-1, 1]; each seed gives a different line.
function noise(x: number, seed: number) {
  const i = Math.floor(x);
  const u = x - i;
  const a = hash(i, seed);
  return (a + (hash(i + 1, seed) - a) * u * u * (3 - 2 * u)) * 2 - 1;
}

function hash(i: number, seed: number) {
  let h = Math.imul(i ^ Math.imul(seed, 0x9e3779b1), 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export class Sand {
  readonly w: number;
  readonly h: number;
  private readonly height: Float32Array;
  private readonly mask: Uint8Array;
  private readonly settled: Uint8Array;
  private readonly pitchScale: number;
  private tile!: SandTile;
  private tileCol!: Int32Array; // each column's byte offset into a tile row
  private dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  constructor(w: number, h: number, tile: SandTile, pitch = PITCH) {
    this.w = w;
    this.h = h;
    this.pitchScale = pitch / PITCH;
    this.height = new Float32Array(w * h);
    this.mask = new Uint8Array(w * h);
    this.settled = new Uint8Array(w * h);
    this.setTile(tile);
  }

  setTile(tile: SandTile) {
    this.tile = tile;
    // The quartz scan starts at the Blender world origin, in the middle
    // of the 1440 × 900 camera. Keep the same grains under both exposures.
    const start = tile.startX ?? (tile.w - 720 % tile.w);
    this.tileCol = Int32Array.from({ length: this.w }, (_, x) => ((x + start) % tile.w) * 4);
    this.mark(0, 0, this.w - 1, this.h - 1);
  }

  get isDirty() {
    return this.dirty.x1 >= this.dirty.x0;
  }

  private mark(x0: number, y0: number, x1: number, y1: number) {
    const d = this.dirty;
    d.x0 = Math.min(d.x0, x0);
    d.y0 = Math.min(d.y0, y0);
    d.x1 = Math.max(d.x1, x1);
    d.y1 = Math.max(d.y1, y1);
  }

  // Lay the broad sweeps first, then make one pass around the stones.
  rakeGarden(stones: Stone[], spacing: number, vh: number) {
    const { w, h, height } = this;
    const width = ringWidth(stones[0].r, spacing);
    const outline = stoneOutline(stones, width);
    for (let x = 0; x < w; x++) {
      const distanceAt = outline(x);
      const t = x / w;
      const sweep = vh * (0.89 + 0.06 * Math.cos(7.5 * t + 0.35) - 0.082 * t);
      const upper = vh * (0.11 + 0.085 * Math.cos(5.5 * t + 0.9));
      // Measure across each sweep, as the live comb does on a bend.
      const lowerSlope = vh / w * (-.45 * Math.sin(7.5 * t + .35) - .082);
      const upperSlope = vh / w * (-.4675 * Math.sin(5.5 * t + .9));
      const lowerScale = 1 / (spacing * Math.hypot(1, lowerSlope));
      const upperScale = 1 / (spacing * Math.hypot(1, upperSlope));
      for (let y = 0; y < h; y++) {
        const lower = (y - sweep) * lowerScale;
        const top = (y - upper) * upperScale;
        const above = Math.abs(top) < Math.abs(lower);
        const v = above ? top : lower;
        const strength = Math.min(1, Math.max(0, 5.7 - Math.abs(v)));
        const i = y * w + x;
        height[i] = parallelGrooves(v, .08 + strength * (above ? .27 : .47));
        if (!distanceAt) continue;
        height[i] = stoneGrooves(height[i], distanceAt(y), width, spacing);
      }
    }
    this.mark(0, 0, w - 1, h - 1);
  }

  // About has undisturbed sand beyond the outer tooth. Use the same
  // perpendicular distances, cut depth and outer fade as the garden.
  rakeStone(stone: Stone, kind: SoloStone, spacing: number, boulder: number) {
    const width = ringWidth(boulder, spacing);
    const outline = stoneOutline([stone], width, kind);
    for (let x = 0; x < this.w; x++) {
      const distanceAt = outline(x);
      if (!distanceAt) continue;
      for (let y = 0; y < this.h; y++) {
        this.height[y * this.w + x] = stoneGrooves(0, distanceAt(y), width, spacing);
      }
    }
    this.mark(0, 0, this.w - 1, this.h - 1);
  }

  // Raking is a swept profile, not a stamp. A stroke is the rake centre's
  // path; every cell takes the groove profile for its distance to the
  // nearest point on the latest pass. Tines are parallel offsets of that
  // path, so fast moves can't leave gaps and tight circles close into clean
  // rings instead of smearing. Only the feathered edges and tips use the
  // snapshot of the previous surface.
  //
  // The snapshot is lazy: a cell copies its height into `base` the first time
  // a stroke touches it. Recycle byte-sized tags independently of the
  // noise seed, clearing stale tags only when the counter wraps.
  private stroke: PathPoint[] | null = null;
  private start: RakePoint[] = [];
  private strokeId = 0;
  private strokeSeed = 0;
  private base = new Float32Array(0);
  private displacement = new Float32Array(0);
  private owner = new Uint8Array(0);
  private best = new Float32Array(0);
  private nearest = new Float32Array(0);

  beginStroke(x: number, y: number) {
    if (this.base.length !== this.height.length) {
      this.base = new Float32Array(this.height.length);
      this.displacement = new Float32Array(this.height.length);
      this.owner = new Uint8Array(this.height.length);
    }
    if (this.strokeId === 255) {
      this.owner.fill(0);
      this.strokeId = 0;
    }
    this.strokeId++;
    this.strokeSeed += 2;
    this.stroke = [{ x, y, load: 1, s: 0 }];
    this.start = [];
  }

  endStroke() {
    this.stroke = null;
  }

  extendStroke(next: RakePoint[], tines: number, spacing: number) {
    if (!this.stroke || !next.length) return;
    // Keep the scratch buffers local on a fast diagonal. Every incoming
    // segment gets a turn, even if a frame spans the whole viewport.
    for (let i = 0; i < next.length; i += 48) {
      this.sweep(this.stroke, next.slice(i, i + 48), tines, spacing);
    }
  }

  // When the rake comes back to the start in the same direction, sweep
  // across the join without lifting. Use a copy so a pause mid-loop doesn't
  // insert a jump into the next real movement.
  joinLoop(tines: number, spacing: number) {
    const pts = this.stroke;
    const start = this.start;
    if (!pts || pts.length < 5 || start.length < 5) return;
    const head = pts[pts.length - 1], prev = pts[pts.length - 5];
    if (head.s < spacing * 5 || Math.hypot(head.x - start[0].x, head.y - start[0].y) > spacing * 0.65) return;
    const dx = head.x - prev.x, dy = head.y - prev.y;
    const sx = start[4].x - start[0].x, sy = start[4].y - start[0].y;
    if (dx * sx + dy * sy < 0.7 * Math.hypot(dx, dy) * Math.hypot(sx, sy)) return;
    this.sweep(pts.slice(-start.length), start, tines, spacing, true);
  }

  private sweep(pts: PathPoint[], next: RakePoint[], tines: number, spacing: number, joining = false) {
    const { w, h, height, mask } = this;
    const outer = (tines - 1) / 2;
    const reach = (outer + 0.65) * spacing + 1;
    // Long enough to wrap a full circle at the rake's own radius, so a tight
    // loop resolves against both sides of itself.
    const window = Math.ceil(TAU * reach / 3) + 12;
    if (pts.length > window) pts.splice(0, pts.length - window);
    if (pts.length === 1) pts[0].load = next[0].load;
    const firstNew = pts.length - 1;
    for (const p of next) {
      const prev = pts[pts.length - 1];
      const length = Math.hypot(p.x - prev.x, p.y - prev.y);
      if (length > 0.001) pts.push({ ...p, s: prev.s + length });
    }
    const n = pts.length;
    if (n === firstNew + 1) return;
    if (!joining && this.start.length < 16) this.start = pts.slice(0, 16);

    let rx0 = Infinity;
    let ry0 = Infinity;
    let rx1 = -Infinity;
    let ry1 = -Infinity;
    // Finish the previous tip's pressure fade even when a sharp turn takes
    // the outside tines beyond the new segment's bounding box.
    const revisit = pts[firstNew].s - spacing;
    let firstDirty = firstNew;
    while (firstDirty > 0 && pts[firstDirty].s > revisit) firstDirty--;
    for (let i = firstDirty; i < n; i++) {
      rx0 = Math.min(rx0, pts[i].x);
      ry0 = Math.min(ry0, pts[i].y);
      rx1 = Math.max(rx1, pts[i].x);
      ry1 = Math.max(ry1, pts[i].y);
    }
    rx0 = Math.max(0, Math.floor(rx0 - reach));
    ry0 = Math.max(0, Math.floor(ry0 - reach));
    rx1 = Math.min(w - 1, Math.ceil(rx1 + reach));
    ry1 = Math.min(h - 1, Math.ceil(ry1 + reach));
    if (rx1 < rx0 || ry1 < ry0) return;
    const rw = rx1 - rx0 + 1;
    const cells = rw * (ry1 - ry0 + 1);
    if (this.nearest.length < cells) {
      this.best = new Float32Array(cells * 2);
      this.nearest = new Float32Array(cells * 2);
    }
    const { best, nearest } = this;
    best.fill(Infinity, 0, cells);
    const reach2 = reach * reach;

    for (let i = 0; i < n - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy;
      if (len2 < 1e-6) continue;
      const prev = pts[i - 1];
      const x0 = Math.max(rx0, Math.floor(Math.min(a.x, b.x) - reach));
      const x1 = Math.min(rx1, Math.ceil(Math.max(a.x, b.x) + reach));
      const y0 = Math.max(ry0, Math.floor(Math.min(a.y, b.y) - reach));
      const y1 = Math.min(ry1, Math.ceil(Math.max(a.y, b.y) + reach));
      if (x1 < x0 || y1 < y0) continue;
      for (let y = y0; y <= y1; y++) {
        const py = y - a.y;
        for (let x = x0; x <= x1; x++) {
          const px = x - a.x;
          const along = px * dx + py * dy;
          // Only count the bar once it sweeps across this cell. A corner's
          // outside fan belongs to the vertex shared by the two segments.
          if (along >= len2) continue;
          if (along <= 0 && (!prev || px * (a.x - prev.x) + py * (a.y - prev.y) < 0)) continue;
          const t = along <= 0 ? 0 : along / len2;
          const qx = px - t * dx;
          const qy = py - t * dy;
          const d2 = qx * qx + qy * qy;
          if (d2 > reach2) continue;
          const j = (y - ry0) * rw + (x - rx0);
          // Keep the nearest offset within a bend. Once the rake has
          // travelled a full width, a return sweep replaces the old path
          // even when that path's centre was closer to this pixel.
          if (d2 < best[j] || a.s - pts[Math.floor(nearest[j])].s > 2 * reach) {
            best[j] = d2;
            nearest[j] = i + t;
          }
        }
      }
    }

    const length = pts[n - 1].s;
    const { base, owner, strokeId, strokeSeed } = this;
    for (let y = ry0; y <= ry1; y++) {
      for (let x = rx0; x <= rx1; x++) {
        const j = (y - ry0) * rw + x - rx0;
        const k = y * w + x;
        if (best[j] === Infinity || mask[k]) continue;
        const at = nearest[j];
        // A cell ahead of the live bar hasn't been touched yet. In a
        // loop it may already hold a previous pass that must stay intact.
        if (at === n - 1 || at === 0) continue;
        const i = Math.min(n - 2, Math.floor(at));
        const a = pts[i], b = pts[i + 1];
        const ds = b.s - a.s;
        const s = a.s + (at - i) * ds;
        if (!joining && s < revisit) continue;
        const load = a.load + (at - i) * (b.load - a.load);

        const u = Math.sqrt(best[j]) / spacing + outer;
        const tooth = Math.min(tines - 1, Math.round(u));
        const d = Math.abs(u - tooth);
        if (d >= 0.65) continue;
        const radius = tineRadius(load);
        const outside = u > tines - 1;

        // Ease the teeth in. As a tooth approaches a stone or lifts, leave
        // a low curl of loose sand at its tip. Neighbouring teeth carry on
        // through open gaps instead of lifting the entire bar together.
        let entered = s;
        let left = joining ? Infinity : length - s;
        if (d < radius) {
          const tx = (b.x - a.x) / ds, ty = (b.y - a.y) / ds;
          for (let step = 1; step <= spacing * 0.6; step++) {
            const dx = Math.round(step * tx), dy = Math.round(step * ty);
            if (step < left && x + dx >= 0 && x + dx < w && mask[k + dy * w + dx]) left = step;
            if (step < entered && x - dx >= 0 && x - dx < w && mask[k - dy * w - dx]) entered = step;
          }
        }
        const lift = left / spacing;
        const edge = lift < 0.7 ? 0.49 + 0.11 * noise(u, strokeSeed) : 0.49;
        const contact = ramp(entered / (0.55 * spacing)) * ramp(lift / edge);
        const tip = lift < .34 ? .39 * mound(d / radius) * mound((lift - .17) / .17) : 0;
        const fade = outside ? ramp((0.65 - d) / 0.23) : 1;
        if (owner[k] !== strokeId) {
          owner[k] = strokeId;
          base[k] = height[k];
        }
        // Pressure sets the new groove depth, never how much old relief
        // shows through the freshly levelled sand between the teeth.
        const mix = contact * fade;
        const moved = tineProfile(d, radius, outside) * contact + tip * ramp(entered / spacing);
        this.displacement[k] = load * moved - base[k] * mix;
      }
    }
    this.softenStroke(rx0, ry0, rx1, ry1);
  }

  // At a crossing, adjacent cells can choose different passes of the rake.
  // Feather the change in relief before lighting it. Always sample the raw
  // stroke so revisiting a bend on successive frames can't blur it again.
  private softenStroke(x0: number, y0: number, x1: number, y1: number) {
    const { w, h, height, base, displacement, owner, strokeId, mask } = this;
    x0 = Math.max(0, x0 - 2);
    x1 = Math.min(w - 1, x1 + 2);
    y0 = Math.max(0, y0 - 2);
    y1 = Math.min(h - 1, y1 + 2);
    const width = x1 - x0 + 1;
    const cells = width * (y1 - y0 + 5);
    // The nearest-segment search is finished, so reuse its distance buffer.
    if (this.best.length < cells) this.best = new Float32Array(cells * 2);
    const rows = this.best;
    const sample = (k: number) => owner[k] === strokeId ? displacement[k] : 0;
    let j = 0;
    for (let y = y0 - 2; y <= y1 + 2; y++) {
      const row = Math.max(0, Math.min(h - 1, y)) * w;
      for (let x = x0; x <= x1; x++) {
        const k = row + x;
        rows[j++] = (sample(x >= 2 ? k - 2 : row) + 4 * sample(x ? k - 1 : k)
          + 6 * sample(k) + 4 * sample(x + 1 < w ? k + 1 : k)
          + sample(x + 2 < w ? k + 2 : row + w - 1)) / 16;
      }
    }
    j = 0;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++, j++) {
        const k = y * w + x;
        if (mask[k]) continue;
        const delta = (rows[j] + 4 * rows[j + width] + 6 * rows[j + 2 * width]
          + 4 * rows[j + 3 * width] + rows[j + 4 * width]) / 16;
        if (owner[k] !== strokeId) {
          if (!delta) continue;
          owner[k] = strokeId;
          base[k] = height[k];
          displacement[k] = 0;
        }
        height[k] = base[k] + delta;
      }
    }
    this.mark(x0, y0, x1, y1);
  }

  // Grooves raked along the shore: parallel to `top` (the y where they begin
  // at each x) from there down to the waterline. Spacing is measured square
  // to the curve, so they keep their width where it slopes.
  rakeShore(top: (x: number) => number, shore: (x: number) => number, spacing: number) {
    // Reset the same heights under every outline, even if its image
    // loaded after the first rake. Only user strokes consult the mask.
    const { w, h, height } = this;
    let y0 = h;
    for (let x = 0; x < w; x++) {
      const t = top(x);
      const slope = (top(x + 1) - top(x - 1)) / 2;
      const across = 1 / Math.sqrt(1 + slope * slope);
      const from = Math.max(0, Math.floor(t - spacing));
      const to = Math.min(h - 1, Math.ceil(shore(x)));
      y0 = Math.min(y0, from);
      for (let y = from; y <= to; y++) {
        const k = y * w + x;
        const v = (y - t) * across;
        // Fades in over the first groove, into the straight lines above.
        const a = Math.max(0, Math.min(1, (v + spacing * 0.5) / (spacing * 0.75)));
        height[k] += (parallelGrooves(v / spacing) - height[k]) * a;
      }
    }
    if (y0 < h) this.mark(0, y0, w - 1, h - 1);
  }

  // The bank is rasterized to full sand rows. Leave gaps between the stones
  // open so a tine can still mark the quartz there.
  maskBank(rows: ImageData, top: number) {
    const start = top * this.w;
    for (let i = 0; i < rows.data.length / 4; i++) {
      this.mask[start + i] = rows.data[i * 4 + 3] > 229 ? 1 : 0;
    }
  }

  maskStone(alpha: Uint8ClampedArray, aw: number, ah: number, ax: number, ay: number) {
    const radius = Math.max(3, Math.min(9, Math.round(aw * .045)));
    // Follow the actual rock edge. An ellipse would leave unrakeable sand
    // around the slanted faces and corners of angular stones.
    for (let y = Math.max(0, -ay); y < Math.min(ah, this.h - ay); y++) {
      for (let x = Math.max(0, -ax); x < Math.min(aw, this.w - ax); x++) {
        const i = (y * aw + x) * 4 + 3;
        if (alpha[i] <= 229) continue;
        const cx = x + ax, cy = y + ay;
        this.mask[cy * this.w + cx] = 1;
        // Soften the grooves over the compacted edge. Cycles supplies
        // the raised surface lighting separately from the live sand.
        if (x && y && x + 1 < aw && y + 1 < ah && alpha[i-4] > 229 && alpha[i+4] > 229
          && alpha[i-aw*4] > 229 && alpha[i+aw*4] > 229) continue;
        const reach = radius * (.86 + .14 * noise((cx + cy * .67) / 17, 31));
        for (let v = Math.max(0, cy-radius); v <= Math.min(this.h-1, cy+radius); v++) {
          for (let u = Math.max(0, cx-radius); u <= Math.min(this.w-1, cx+radius); u++) {
            const k = v * this.w + u;
            const weight = ramp(1 - Math.hypot(u-cx, v-cy) / reach);
            this.settled[k] = Math.max(this.settled[k], Math.round(210 * weight));
          }
        }
      }
    }
    this.mark(ax-radius, ay-radius, ax+aw+radius, ay+ah+radius);
  }

  // Both exposures can consume the same patch during a crossfade. Include
  // the shadow of a changed crest even if its neighbour was untouched.
  takeDirty(night: boolean): Region | null {
    if (!this.isDirty) return null;
    const pad = night ? Math.ceil(LAMP_REACH * SHADOW_STEP * this.pitchScale) : 1;
    const d = this.dirty;
    const x = Math.max(0, d.x0 - pad);
    const y = Math.max(0, d.y0 - pad);
    this.dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    return { x, y, w: Math.min(this.w, d.x1 + pad + 1) - x, h: Math.min(this.h, d.y1 + pad + 1) - y };
  }

  shade(img: ImageData, region: Region, lamp?: SandLamp, moon?: SkyPatch) {
    const { w, h, height, tile, tileCol, pitchScale, settled } = this;
    const tex = tile.data;
    const x1 = region.x + region.w, y1 = region.y + region.h;
    const data = img.data;
    const tileTop = tile.h - 450 % tile.h;
    const invHeight = lamp ? 1 / lamp.height : 0;
    const cx = lamp?.x ?? 0;
    for (let y = region.y; y < y1; y++) {
      const up = y > 0 ? -w : 0;
      const down = y < h - 1 ? w : 0;
      const row = ((y + tileTop) % tile.h) * tile.w * 4;
      const dy = lamp ? (y - lamp.y) * invHeight : 0;
      const lightRow = CENTER + dy * CELLS;
      const rock = lamp?.stones[0];
      const nearRocks = rock && Math.abs(y - rock.y) < 3 * rock.r;
      for (let x = region.x; x < x1; x++) {
        const k = y * w + x;
        const right = x < w - 1 ? k + 1 : k;
        const left = x > 0 ? k - 1 : k;
        const loose = 1 - settled[k] / 255;
        const z = height[k] * loose;
        const gx = (height[right] - height[left]) * pitchScale * loose;
        const gy = (height[k + down] - height[k + up]) * pitchScale * loose;
        const slope2 = gx * gx + gy * gy;
        const t = row + tileCol[x];
        const i = k * 4;
        data[i + 3] = 255;
        if (!lamp) {
          // Project across the broad sun's rays. The quadratic terms capture
          // the roll-off on steep walls and the sky filling the trough.
          const sun = .48 * gx + .877 * gy;
          const light = 11.9 * sun - 2.5 * (slope2 + sun * sun) + z * (.4 * z - .6);
          const delta = light / .825; // daylight contrast × brightness in CSS
          data[i] = 224 + (tex[t] - 224) * .64 + delta;
          data[i + 1] = 215 + (tex[t + 1] - 215) * .64 + delta;
          data[i + 2] = 196 + (tex[t + 2] - 196) * .64 + delta;
          continue;
        }

        const dx = (x - cx) * invHeight;
        const radius2 = dx * dx + dy * dy;
        const beam = radius2 < LAMP_REACH ** 2 ? bilinear(lamp.light, SIDE, CENTER + dx * CELLS, lightRow) : 0;
        const facing = gx * dx + gy * dy;
        let index = 0, flat = 0, visibility = 1;
        if (beam > 0) {
          // Project the local normal towards the disk. At grazing angles a
          // neighbouring crest can eclipse it even on a front-facing slope.
          const direct = Math.max(0, 1 + SLOPE * facing) * (1 - .16 * slope2);
          if (radius2 > 1 && z < .85 && direct > 0) {
            const sx = dx * pitchScale, sy = dy * pitchScale;
            const near = bilinear(height, w, x - sx, y - sy) - height[k];
            const far = bilinear(height, w, x - SHADOW_STEP * sx, y - SHADOW_STEP * sy) - height[k];
            const horizon = 1.2 * loose * Math.max(near, far / SHADOW_STEP);
            if (horizon > .61) visibility = ramp(.5 + 1.3 * (1 - horizon));
          }
          const bounce = .16 * slope2 + .05 * z * (z - 1);
          flat = lightIndex(beam);
          index = lightIndex(beam * Math.max(0, direct * visibility + bounce));
        }
        let sky = z * (1 - z) - 2.6 * slope2;
        if (nearRocks && Math.abs(x - rock.x) < 3.6 * rock.r) {
          sky += skyRelief(lamp.stones, x, y, gx, gy);
        }
        const redGrain = (tex[t] - 224) * .36;
        const greenGrain = (tex[t + 1] - 215) * .36;
        const blueGrain = (tex[t + 2] - 196) * .36;
        if (moon && x >= moon.x && x < moon.x + moon.image.width && y >= moon.y && y < moon.y + moon.image.height) {
          const j = ((y - moon.y) * moon.image.width + x - moon.x) * 4;
          const cool = sky + lamp.shadowContrast * 14 * z;
          const out = moon.image.data;
          out[j] = 79 + cool + redGrain;
          out[j + 1] = 97 + cool + greenGrain;
          out[j + 2] = 114 + cool + blueGrain;
          out[j + 3] = 255;
        }
        // Sky exposure separates the crests from the troughs. Only a
        // visible lamp favours one wall, even at the edge of its pool.
        let reflection = 0;
        if (beam < DIM_BEAM) {
          const shade = ramp(1 - beam / DIM_BEAM);
          const wall = beam > 0 ? visibility * ramp(beam / .004) * facing / Math.sqrt(1 + radius2) : 0;
          sky += lamp.shadowContrast * shade * (14 * z + 9 * wall);
        } else if (slope2 > 0) {
          reflection = 12 * visibility * ramp((beam - DIM_BEAM) / .22) * quartzReflection(radius2, facing, slope2);
        }
        // Keep the high-frequency grain near its measured contrast. Scaling
        // it by the lamp brightness would clip the quartz to white.
        data[i] = exposure[index] + tint[flat] + sky + reflection + redGrain;
        data[i + 1] = exposure[index + 1] + tint[flat + 1] + sky + .84 * reflection + greenGrain;
        data[i + 2] = exposure[index + 2] + tint[flat + 2] + sky + .62 * reflection + blueGrain;
      }
    }
  }
}

// Render the same relief for the About canvases and their static fallback.
// Only the shading is transferred, so the quartz grain under it stays continuous.
export function renderStoneRake(image: ImageData, kind: SoloStone, stone: Stone, pitch: number, boulder: number, night: boolean) {
  const { width: w, height: h, data } = image;
  const sand = new Sand(w, h, { w: 1, h: 1, data: new Uint8ClampedArray([224, 215, 196, 255]) }, pitch);
  sand.rakeStone(stone, kind, pitch, boulder);
  // Keep the lantern outside the patch. The sky still lights both banks.
  const sky = night ? createSandLamp({ x: -w, y: 0, height: 1 }, [stone], null) : undefined;
  sand.shade(image, { x: 0, y: 0, w, h }, sky);

  // Convert the difference from flat sand to a translucent highlight or
  // shadow. In daylight the garden's CSS scales contrast by .69 * 1.195.
  const flat = data[1];
  const base = night ? flat : 224;
  for (let i = 0; i < data.length; i += 4) {
    const change = (data[i + 1] - flat) * (night ? 1 : .825);
    const ink = change > 0 ? 255 : 0;
    data[i] = data[i + 1] = data[i + 2] = ink;
    data[i + 3] = 255 * change / (ink - base);
  }
}

// Where a stone's photo goes: centred on the stone, its long side spanning
// just over the stone's diameter.
export function stoneBox({ x, y, r, aspect }: Stone) {
  const w = r * 2.08;
  const h = w * aspect;
  return { x: x - w / 2, y: y - h / 2, w, h };
}

export function drawStone(ctx: CanvasRenderingContext2D, stone: Stone, img: HTMLImageElement, night: HTMLImageElement | HTMLCanvasElement, mix: number) {
  const b = stoneBox(stone);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  // Add premultiplied samples to hold silhouette coverage constant as light changes.
  const amount = !("complete" in night) || (night.complete && night.naturalWidth) ? mix : 0;
  if (amount < 1) {
    ctx.globalAlpha = 1 - amount;
    ctx.drawImage(img, b.x, b.y, b.w, b.h);
  }
  if (amount) {
    if (amount < 1) ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = amount;
    ctx.drawImage(night, b.x, b.y, b.w, b.h);
  }
  ctx.restore();
}

// Relief and shadow tiles span twice the stone box, centred on its anchor.
// Each atlas holds day, lantern and cool-sky exposures in that order.
export function drawReceiver(ctx: CanvasRenderingContext2D, stone: Stone, sheet: HTMLImageElement, mix: number, skyOnly: boolean, away = 0) {
  const b = stoneBox(stone);
  const w = sheet.naturalWidth, h = sheet.naturalHeight / 3;
  const tile = (row: number, weight: number) => {
    if (!weight) return;
    ctx.globalAlpha = weight;
    ctx.drawImage(sheet, 0, row * h, w, h, stone.x - b.w, stone.y - b.h, 2 * b.w, 2 * b.h);
  };
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  tile(0, 1 - mix);
  if (mix < 1) ctx.globalCompositeOperation = "lighter";
  tile(1, skyOnly ? 0 : mix * (1 - away));
  tile(2, skyOnly ? mix : mix * away);
  ctx.restore();
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
