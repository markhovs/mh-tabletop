/** A flare over a garden: whoever plays may send one, at any time, for everyone to see. */

/** In ms: how long you hold still for one, and when it shows that something comes of it. */
export const HOLD = { sends: 450, shows: 110 };
/** In seconds: how long it climbs, and how long all of it takes. */
export const FLARE = { climbs: 0.42, lasts: 2.7 };

/** One that burns. */
export interface Flare {
  id: number;
  by: string;
  /** The garden, by its hex. */
  at: number;
}

/** The garden someone's signal is about; the server has checked that there is one. */
export const gardenOf = (signal: unknown): number | null =>
  typeof signal === 'object' &&
  signal !== null &&
  'flare' in signal &&
  typeof signal.flare === 'number'
    ? signal.flare
    : null;
