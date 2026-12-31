/**
 * Stands in for the drawn island where a test is about the table around it:
 * test browsers have no graphics card, and drawing takes them most of their time.
 * Whole games in `e2e` are played on the real one.
 */
import type {
  World as DrawnWorld,
  WorldOptions,
} from '../../../../games/skyfolk/src/ui/world/world';

/** All that the table may ask of an island. */
type Island = { [Part in keyof DrawnWorld]: DrawnWorld[Part] };

export const drawing = () => 'fast' as const;

export class World implements Island {
  /** The one that was drawn last. */
  static last: World | null = null;
  readonly #land: WorldOptions['land'];
  constructor(_: HTMLCanvasElement, { land }: Pick<WorldOptions, 'land'>) {
    this.#land = land;
    World.last = this;
  }
  above = false;
  twilight = 0;
  stormy = false;
  /** Every place there is on this island is somewhere else, on a grid. */
  screen({ what, at }: Parameters<Island['screen']>[0]): [x: number, y: number] {
    const { hexes, edges, corners } = this.#land;
    const all = ['storm', 'raider', 'fleet', 'wonder'].includes(what)
      ? hexes
      : ['cottage', 'windmill', 'village', 'roost', 'stone'].includes(what)
        ? corners
        : edges;
    if (all[at] === undefined) throw new Error(`no ${what} at ${at}`);
    return [60 + (at % 9) * 32, 220 + Math.floor(at / 9) * 32];
  }
  /** The gardens lie on the same grid. */
  garden(x: number, y: number): number | null {
    const at = Math.round((x - 60) / 32) + 9 * Math.round((y - 220) / 32);
    return at >= 0 && at < this.#land.hexes.length ? at : null;
  }
  flareAt(): ReturnType<Island['flareAt']> {
    return { garden: [200, 300], light: [200, 260] };
  }
  nearest() {
    return null;
  }
  sight() {
    return null;
  }
  kite(): [x: number, y: number] {
    return [200, 300];
  }
  follow() {
    return () => {};
  }
  lay() {}
  stand() {}
  storm() {}
  raider() {}
  honour() {}
  gifts() {}
  villages() {}
  roosts() {}
  prowl() {}
  wonders() {}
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
