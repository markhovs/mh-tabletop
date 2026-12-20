/** The middle of something on the table, and how wide it is. */
export interface Place {
  x: number;
  y: number;
  width: number;
}

/** As many steps as it takes for a curve to look like one. */
const STEPS = 14;
/** How high a card is thrown for how far it goes, and at most, in px. */
const LIFT = 0.22;
const HIGHEST = 90;
/** How much larger it looks on the way, near the eye. */
const NEARER = 0.22;

const between = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * The way of a card that is thrown from one place to another: up in a curve,
 * quick at first, and turning from `lean` degrees until it lies flat.
 */
export function arc(from: Place, to: Place, lean: number) {
  const lift = Math.min(HIGHEST, Math.hypot(to.x - from.x, to.y - from.y) * LIFT);
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const offset = i / STEPS;
    const t = 1 - (1 - offset) ** 2.2;
    const height = Math.sin(Math.PI * t);
    return {
      offset,
      x: between(from.x, to.x, t),
      y: between(from.y, to.y, t) - lift * height,
      width: between(from.width, to.width, t) * (1 + NEARER * height),
      turned: lean * (1 - t),
    };
  });
}
