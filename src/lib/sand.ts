// Zen-garden sand as a height map. Raking writes a groove profile across the
// rake's width; shading lights the slopes from the top-left and darkens groove
// floors, so grooves read as relief at any angle.

// r is the half-width; aspect is height/width, so the stone is an r by r*aspect oval.
export type Stone = { x: number; y: number; r: number; aspect: number };
export type Rgb = { r: number; g: number; b: number };

// The sand's colour and grain: an RGBA tile repeated across the garden.
export type SandTile = { w: number; h: number; data: Uint8ClampedArray };

const AMP = 1;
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

// A single high, upper-left light for the grooves, moss and cast shadows.
const AWAY: Dir = { x: 0.48, y: 0.877 };
// Compact rounded cross section with zero slope at both edges.
function mound(x: number) {
  const b = Math.max(0, 1 - x * x);
  return b * b;
}

function ramp(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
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
  private readonly slope: number;
  private tile!: SandTile;
  private tileCol!: Int32Array; // each column's byte offset into a tile row
  private dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };

  // `scale` is how much larger the grooves are drawn. Stretching a groove
  // flattens its slopes by the same factor, so shading boosts them back and
  // the relief reads as deep as at life size. Horizontal grooves, the raked
  // starting state, catch the light through AWAY.y alone, so dividing by it
  // keeps their relief the same whichever way the light comes from.
  constructor(w: number, h: number, tile: SandTile, scale = 1) {
    this.w = w;
    this.h = h;
    this.slope = (0.078 / AWAY.y) * scale;
    this.height = new Float32Array(w * h);
    this.mask = new Uint8Array(w * h);
    this.settled = new Uint8Array(w * h);
    this.setTile(tile);
  }

  setTile(tile: SandTile) {
    this.tile = tile;
    this.tileCol = Int32Array.from({ length: this.w }, (_, x) => (x % tile.w) * 4);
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

  // Start with gently sweeping parallel furrows. Merge the oval distances
  // with a smooth minimum so one set of grooves flows around the whole group.
  rakeGarden(stones: Stone[], spacing: number, vh: number) {
    const { w, h, height } = this;
    const k = TAU / spacing;
    const blend = stones[0].r * 0.85;
    const width = Math.min(7 * spacing, stones[0].r * 0.89);
    const reach = 2.4 * stones[0].r + width;
    for (let x = 0; x < w; x++) {
      const t = x / w;
      const sweep = vh * (0.89 + 0.06 * Math.cos(7.5 * t + 0.35) - 0.082 * t);
      const upper = vh * (0.11 + 0.085 * Math.cos(5.5 * t + 0.9));
      for (let y = 0; y < h; y++) {
        const lower = y - sweep;
        const top = y - upper;
        const v = Math.abs(top) < Math.abs(lower) ? top : lower;
        const strength = Math.min(1, Math.max(0, 5.7 - Math.abs(v) / spacing));
        const i = y * w + x;
        height[i] = AMP * (0.08 + strength * (v === top ? 0.27 : 0.47)) * Math.cos(k * v);
        if (Math.abs(x - stones[0].x) > reach || Math.abs(y - stones[0].y) > reach) continue;
        let distance = Infinity;
        for (const stone of stones) {
          const dx = x - stone.x;
          const dy = y - stone.y;
          const radius = Math.sqrt(dx * dx + dy * dy);
          const oval = Math.sqrt(dx * dx + dy * dy / (stone.aspect * stone.aspect));
          const d = radius * (1 - 1.07 * stone.r / Math.max(oval, 0.001));
          const overlap = Math.max(0, blend - Math.abs(d - distance));
          distance = Math.min(d, distance) - overlap * overlap / (4 * blend);
        }
        const fade = Math.max(0, Math.min(1, (width - distance) / spacing));
        height[i] += (AMP * Math.cos(k * distance) - height[i]) * fade;
      }
    }
    this.mark(0, 0, w - 1, h - 1);
  }

  // Raking is a swept profile, not a stamp. A stroke is the rake centre's
  // path; every cell takes the groove profile for its distance to the
  // nearest point on the latest pass. Tines are parallel offsets of that
  // path, so fast moves can't leave gaps and tight circles close into clean
  // rings instead of smearing. Only the feathered edges and tips use the
  // snapshot of the previous surface.
  //
  // The snapshot is lazy: a cell copies its height into `base` the first time
  // a stroke touches it (tracked by stroke id), so starting a stroke costs
  // nothing however big the garden is.
  private stroke: PathPoint[] | null = null;
  private start: RakePoint[] = [];
  private strokeId = 0;
  private strokeSeed = 0; // fixed for a whole stroke, unlike the id
  private base = new Float32Array(0);
  private owner = new Uint32Array(0);
  private best = new Float32Array(0);
  private nearest = new Float32Array(0);

  beginStroke(x: number, y: number) {
    if (this.base.length !== this.height.length) {
      this.base = new Float32Array(this.height.length);
      this.owner = new Uint32Array(this.height.length);
    }
    this.strokeId++;
    this.strokeSeed = this.strokeId * 2;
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
    if (this.best.length < cells) {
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

        // Each tooth moves a channel of quartz into two shoulders. The
        // kernels have equal integrated area after scaling by their widths.
        // On the outside of the comb the last shoulder rolls back to zero.
        const u = Math.sqrt(best[j]) / spacing + outer;
        const tooth = Math.min(tines - 1, Math.round(u));
        const d = Math.abs(u - tooth);
        if (d >= 0.65) continue;
        const radius = 0.19 + 0.07 * load;
        const groove = mound(d / radius);
        const ridge = mound((d - 0.42) / 0.23);
        const neighbour = u < tines - 1 ? mound((1 - d - 0.42) / 0.23) : 0;
        const banks = (ridge + neighbour) * radius / (2 * 0.23);

        // Ease the teeth in. As a tooth approaches a stone or lifts, leave
        // a low curl of loose sand at its tip. Neighbouring teeth carry on
        // through open gaps instead of lifting the entire bar together.
        let entered = s;
        let left = joining ? Infinity : length - s;
        if (groove > 0) {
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
        const tip = 0.39 * groove * mound((lift - 0.17) / 0.17);
        const fade = u > tines - 1 ? ramp((0.65 - d) / 0.23) : 1;
        if (owner[k] !== strokeId) {
          owner[k] = strokeId;
          base[k] = height[k];
        }
        // Pressure sets the new groove depth, never how much old relief
        // shows through the freshly levelled sand between the teeth.
        const mix = contact * fade;
        const moved = (banks - groove) * contact + tip * ramp(entered / spacing);
        height[k] = base[k] * (1 - mix) + AMP * load * moved;
      }
    }
    this.mark(rx0, ry0, rx1, ry1);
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
        height[k] += (AMP * Math.cos((TAU * v) / spacing) - height[k]) * a;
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

  // Stone lighting is composited above the finished sand and lantern spill.
  shade(img: ImageData, full = false) {
    const { w, h, height, tile, tileCol, slope, settled } = this;
    const tex = tile.data;
    const d = full ? { x0: 0, y0: 0, x1: w - 1, y1: h - 1 } : this.dirty;
    const x0 = Math.max(0, d.x0 - 1);
    const y0 = Math.max(0, d.y0 - 1);
    const x1 = Math.min(w - 1, d.x1 + 1);
    const y1 = Math.min(h - 1, d.y1 + 1);
    const data = img.data;
    for (let y = y0; y <= y1; y++) {
      const up = y > 0 ? -w : 0;
      const down = y < h - 1 ? w : 0;
      const row = (y % tile.h) * tile.w * 4;
      for (let x = x0; x <= x1; x++) {
        const k = y * w + x;
        const right = x < w - 1 ? k + 1 : k;
        const left = x > 0 ? k - 1 : k;
        const gx = height[right] - height[left];
        const gy = height[k + down] - height[k + up];
        const t = row + tileCol[x];
        // The rough grain breaks up the crest and accumulates in troughs.
        // Keep this deterministic so reset restores the exact surface.
        const grit = (tex[t + 1] - 215) / 255;
        const relief = (gx * AWAY.x + gy * AWAY.y) * slope;
        const ridges = relief * (1 + grit * 2.5) + height[k] * (.066 - grit * .24);
        const s = 1 + ridges * (1 - settled[k] / 255);
        const i = k * 4;
        data[i] = tex[t] * s;
        data[i + 1] = tex[t + 1] * s;
        data[i + 2] = tex[t + 2] * s;
        data[i + 3] = 255;
      }
    }
    this.dirty = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
}

// Where a stone's photo goes: centred on the stone, its long side spanning
// just over the stone's diameter.
export function stoneBox({ x, y, r, aspect }: Stone) {
  const w = r * 2.08;
  const h = w * aspect;
  return { x: x - w / 2, y: y - h / 2, w, h };
}

export function drawStone(ctx: CanvasRenderingContext2D, stone: Stone, img: HTMLImageElement, night: HTMLImageElement, mix: number) {
  const b = stoneBox(stone);
  ctx.save();
  ctx.imageSmoothingQuality = "high";
  // Add premultiplied samples to hold silhouette coverage constant as light changes.
  const amount = night.complete && night.naturalWidth ? mix : 0;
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
export function drawReceiver(ctx: CanvasRenderingContext2D, stone: Stone, sheet: HTMLImageElement, mix: number, mobile: boolean) {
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
  tile(mobile ? 2 : 1, mix);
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
