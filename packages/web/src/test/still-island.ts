/**
 * Stands in for the drawn island where a test is about the table around it:
 * test browsers have no graphics card, and drawing takes them most of their time.
 * Whole games in `e2e` are played on the real one.
 */
import type { World as DrawnWorld } from '../../../../games/skyfolk/src/ui/world/world';

/** All that the table may ask of an island. */
type Island = { [Part in keyof DrawnWorld]: DrawnWorld[Part] };

export const drawing = () => 'fast' as const;

export class World implements Island {
  above = false;
  twilight = 0;
  /** Every place is somewhere else, on a grid. */
  screen({ at }: Parameters<Island['screen']>[0]): [x: number, y: number] {
    return [60 + (at % 9) * 32, 220 + Math.floor(at / 9) * 32];
  }
  nearest() {
    return null;
  }
  follow() {
    return () => {};
  }
  lay() {}
  stand() {}
  storm() {}
  offer() {}
  choose() {}
  give() {}
  point() {}
  roll() {}
  strike() {}
  route() {}
  finale() {}
  light() {}
  celebrate() {}
  release() {}
  resize() {}
  open() {}
  start() {}
  dispose() {}
}
