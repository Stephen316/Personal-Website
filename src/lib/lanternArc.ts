import swing from "./lantern-swing.json" with { type: "json" };

// Use the last brass pin. Leave clearance for the short end of the bracket
// on screens wide enough to show more of the arm than the Hero camera.
export function lanternPin(width: number, gap: number) {
  return Math.max(width * swing.pin / swing.diameter, gap + width / 2);
}

// Invert lampOffset to find the angle when the centre of the lantern
// crosses the edge. The arm is already tilted at rest.
export function swingLightFrames(pin: number, gap: number) {
  const radius = Math.hypot(pin, pin * swing.slope);
  const angle = Math.acos((pin - Math.max(0, gap)) / radius) - Math.atan(swing.slope);
  const crossing = Math.max(0, angle / (-swing.degrees * Math.PI / 180));
  // The paper can cross the edge in just a few frames. Ease the broad
  // highlight over the whole arc and let the warm spill trail behind it.
  return {
    moon: [{ opacity: 0, easing: "cubic-bezier(.25,0,.5,1)" }, { opacity: 1 }],
    spill: [
      { opacity: 1 },
      { opacity: 1, offset: crossing, easing: "cubic-bezier(.55,0,.85,1)" },
      { opacity: 0 },
    ],
  };
}

// Matching transform lists interpolate only the angle. The pool already
// contains the rotation of the tilted disk, so keep its axes on the sand.
export function swingFrames(pin: number, pool = false) {
  const y = -swing.slope * pin;
  const hinge = `translate3d(${pin}px,${y}px,0)`;
  const paper = `translate3d(${-pin}px,${-y}px,0)`;
  return [0, swing.degrees].map((angle) => ({
    transform: `${hinge} rotate(${angle}deg) ${paper}` + (pool ? ` rotate(${-angle}deg)` : ""),
  }));
}

// The same rotation in sand coordinates. The pin stays fixed in the
// viewport while the moving camera carries the sand down by shift pixels.
export function lampOffset(progress: number, pin: number, shift: number) {
  const angle = progress * swing.degrees * Math.PI / 180;
  const sin = Math.sin(angle), turn = 1 - Math.cos(angle);
  return {
    x: pin * (turn - swing.slope * sin),
    y: -pin * (sin + swing.slope * turn) - shift,
    angle,
  };
}
