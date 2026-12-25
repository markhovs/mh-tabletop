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
  /** The one that was drawn last. */
  static last: World | null = null;
  constructor() {
    World.last = this;
  }
  above = false;
  twilight = 0;
  stormy = false;
  /** Every place is somewhere else, on a grid. */
  screen({ at }: Parameters<Island['screen']>[0]): [x: number, y: number] {
    return [60 + (at % 9) * 32, 220 + Math.floor(at / 9) * 32];
  }
  /** The gardens lie on the same grid. */
  garden(x: number, y: number): number | null {
    const at = Math.round((x - 60) / 32) + 9 * Math.round((y - 220) / 32);
    return at >= 0 && at < 19 ? at : null;
  }
  flareAt(): ReturnType<Island['flareAt']> {
    return { garden: [200, 300], light: [200, 260] };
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
  flare(..._: Parameters<Island['flare']>) {}
  point() {}
  roll() {}
  strike() {}
  cloud(): [x: number, y: number] {
    return [200, 260];
  }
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
