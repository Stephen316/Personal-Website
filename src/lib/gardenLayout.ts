import { boulderRadius, type Stone } from "./sand";

export const STONE_IMAGES = [
  { src: "/stones/stone-1.webp", aspect: 853 / 800, small: 320 },
  { src: "/stones/stone-2.webp", aspect: 303 / 520, small: 200 },
  { src: "/garden/pebble.webp", aspect: 291 / 280, small: 88 },
];

export type LampPosition = { x: number; y: number; unit: number };

// On ultrawide screens, keep the boulder at its Blender offset from the
// lamp. The size of the light pool gives the scale of the whole group.
export function layoutStones(w: number, vh: number, lamp?: LampPosition): (Stone & { img: number })[] {
  const narrow = w < 760;
  const r = lamp ? 130.5 * lamp.unit : boulderRadius(w, vh);
  const x = lamp ? lamp.x - 225 * lamp.unit : w * (narrow ? 0.61 : 0.744);
  const y = lamp ? lamp.y + 170 * lamp.unit : vh * (narrow ? 0.708 : 0.524);
  const at = (dx: number, dy: number, radius: number, img: number) => ({
    x: x + dx * r, y: y + dy * r, r: radius * r, img, aspect: STONE_IMAGES[img].aspect,
  });
  return [at(0, 0, 1, 0), at(-1.72, 0.42, 0.61, 1), at(-0.99, 1.31, 0.26, 2)];
}
