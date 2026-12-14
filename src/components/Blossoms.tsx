import type { CSSProperties } from "react";

// Position, sprite, width and rotation. A few petals have already settled
// beneath the bough, with two whole flowers further down the garden.
const petals = [
  [39, 19, 1, 21, 12], [48, 29, 0, 17, -30], [49.5, 28, 4, 12, 120],
  [58, 18, 3, 19, 40], [66, 24, 2, 14, 167], [86, 34, 1, 24, 34],
  [92, 48, 4, 16, -24], [89, 61, 0, 19, 78], [91, 62, 3, 16, 158],
  [82, 75, 5, 35, 40], [80, 78, 4, 13, -60], [76, 80, 3, 21, 80],
  [47, 70, 5, 33, -15], [44, 72, 0, 16, -22], [52, 59, 2, 12, 6],
  [37, 83, 1, 23, 140], [22, 79, 3, 14, 60], [26, 82, 2, 13, 30],
  [5, 62, 1, 17, 15], [8, 24, 0, 17, -42], [58, 95, 4, 16, 60],
];

export function Blossoms() {
  return (
    <div className="blossoms">
      <div className="shade" />
      {petals.map(([x, y, sprite, size, angle], i) => (
        <i key={i} className="petal" style={{
          left: `${x}%`, top: `${y}%`, width: `${size}px`, rotate: `${angle}deg`,
          backgroundImage: `url(/garden/petal-${sprite}.webp)`,
        }} />
      ))}
      <div className="bough" />
      {[71, 92, 64, 82, 96, 78].map((x, i) => (
        <div className="fall" key={x} style={{
          left: `${x}%`, animationDelay: `${-i * 3}s`, animationDuration: `${17 + i * 1.7}s`,
          "--drift": `${-16 - i * 4}vw`,
        } as CSSProperties}>
          <i className="petal" style={{ backgroundImage: `url(/garden/petal-${i % 5}.webp)`, animationDelay: `${-i * 1.1}s` }} />
        </div>
      ))}
    </div>
  );
}
