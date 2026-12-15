import type { RakePoint, Sand } from "./sand";

type Point = { x: number; y: number };
type Sample = { p: RakePoint; s: number };

const STEP = 3;
// Only lift for a near retrace. A pointed turn still needs the outside
// teeth to sweep around the corner and the inside teeth to meet.
const TURN = Math.cos(170 * Math.PI / 180);
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const between = (a: RakePoint, b: RakePoint, t: number): RakePoint => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  load: a.load + (b.load - a.load) * t,
});

// Pointer samples arrive at irregular times, often several in one frame.
// Measure speed on those samples, then resample the curve in units of travel.
export class Rake {
  private readonly sand: Sand;
  private readonly tines: number;
  private readonly spacing: number;
  private speed = 0;
  private time = 0;
  private raw: RakePoint | null = null;
  private mid: RakePoint | null = null;
  private carry = 0;
  private history: Sample[] = [];
  private held: Sample[] = [];
  private pending: RakePoint[] = [];
  private distance = 0;

  constructor(sand: Sand, tines: number, spacing: number) {
    this.sand = sand;
    this.tines = tines;
    this.spacing = spacing;
  }

  get position() {
    return this.raw;
  }

  private begin(p: RakePoint) {
    this.raw = this.mid = p;
    this.distance = this.carry = 0;
    this.history = [{ p, s: 0 }];
    this.sand.beginStroke(p.x, p.y);
  }

  private sample(a: RakePoint, b: RakePoint) {
    let length = dist(a, b);
    while (this.carry + length >= STEP && length > 0) {
      const step = STEP - this.carry;
      a = between(a, b, step / length);
      this.distance += STEP;
      this.held.push({ p: a, s: this.distance });
      length -= step;
      this.carry = 0;
    }
    this.carry += length;
  }

  // Round just the bend. A sparse pointer sample can span several rake
  // widths, so using its entire midpoint interval would cut the corner.
  private smoothTo(p: RakePoint) {
    const { mid, raw } = this;
    if (!mid || !raw) return;
    const limit = this.spacing * .75;
    const travel = dist(raw, p);
    const trim = travel > 2 * limit ? limit / travel : 0.5;
    const next = between(raw, p, trim);
    const n = Math.max(2, Math.ceil((dist(mid, raw) + dist(raw, next)) / STEP));
    let a = mid;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const b = between(between(mid, raw, t), between(raw, next, t), t);
      this.sample(a, b);
      a = b;
    }
    this.raw = p;
    this.mid = trim === 0.5 ? next : between(raw, p, 1 - trim);
    this.sample(next, this.mid);
  }

  private commit(upTo: number) {
    while (this.held.length && this.held[0].s <= upTo) this.pending.push(this.held.shift()!.p);
  }

  // Look back a short distance either side of a potential reversal. Split
  // at the furthest point before a hairpin can swing the outside tine in
  // a semicircle. Slow, continuous turns still draw concentric curves.
  private reversal(p: RakePoint, s: number) {
    const hist = this.history;
    let i = hist.length - 1;
    // Even a short backtrack before release can sweep a full half-circle.
    // Check the most recent segment first, before averaging over the bend.
    const last = hist[i].p;
    if (i > 0) {
      const prev = hist[i - 1].p;
      const dot = (p.x - last.x) * (last.x - prev.x) + (p.y - last.y) * (last.y - prev.y);
      if (dot < TURN * dist(last, prev) * dist(p, last)) return last;
    }
    while (i >= 0 && s - hist[i].s < 9) i--;
    if (i < 1) return null;
    let j = i - 1;
    while (j > 0 && hist[i].s - hist[j].s < 26) j--;
    const a = hist[i].p, b = hist[j].p;
    const dx = a.x - b.x, dy = a.y - b.y;
    const old = dist(a, b), recent = dist(p, a);
    if (old < 6 || recent < 5 || (p.x - a.x) * dx + (p.y - a.y) * dy >= TURN * old * recent) return null;
    const along = (q: Point) => (q.x - b.x) * dx + (q.y - b.y) * dy;
    let apex = a;
    for (const h of hist) if (along(h.p) > along(apex)) apex = h.p;
    return apex;
  }

  move(x: number, y: number, time: number, pressure = 0.5) {
    if (!this.raw) {
      this.speed = 0;
      this.time = time;
      this.begin({ x, y, load: 1 });
      return;
    }
    const travel = dist(this.raw, { x, y });
    if (travel < 1.5) return;
    const dt = time - this.time;
    this.time = time;
    if (dt > 0) {
      const speed = Math.min(6000, travel * 1000 / dt);
      this.speed += (speed - this.speed) * (this.speed ? 1 - Math.exp(-dt / 48) : 1);
    }
    // A quick pass skims the quartz. A pen can press in independently.
    const depth = 0.61 + 0.4 / (1 + (this.speed / 980) ** 2);
    const p = { x, y, load: Math.min(1.12, depth * (0.65 + pressure * 0.7)) };
    if (this.history.length === 1) this.raw.load = p.load;
    const s = this.history[this.history.length - 1].s + travel;
    const apex = this.reversal(p, s);
    if (apex) {
      // Discard the held curve and finish at the actual turn, even if the
      // last raw interval was long enough to span multiple rake widths.
      this.held = [];
      this.pending.push(apex);
      this.flush();
      this.sand.endStroke();
      this.begin(apex);
    }
    const travelled = apex ? dist(apex, p) : s;
    this.history.push({ p, s: travelled });
    while (this.history.length > 3 && travelled - this.history[1].s > 56) this.history.shift();
    this.smoothTo(p);
    this.commit(this.distance - 10);
  }

  flush() {
    if (!this.pending.length) return;
    this.sand.extendStroke(this.pending, this.tines, this.spacing);
    this.pending = [];
  }

  // On pause or release sweep the reserved bend and final partial step.
  settle() {
    if (!this.raw) return;
    this.smoothTo(this.raw);
    this.commit(Infinity);
    if (this.carry > 0.01) this.pending.push(this.raw);
    this.carry = 0;
    this.flush();
    this.sand.joinLoop(this.tines, this.spacing);
  }

  end() {
    this.settle();
    this.sand.endStroke();
    this.raw = this.mid = null;
    this.history = [];
  }
}
