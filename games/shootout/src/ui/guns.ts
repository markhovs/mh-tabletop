import type { CardKind } from '../types';

/** What a shot looks like. How it plays is up to the rules. */
export interface Gun {
  /** How many bullets can be seen, and how long after one another, in ms. */
  bullets: number;
  gap: number;
  /** How far they spread to each side, in radians. */
  spread: number;
  /** How thick their trail is, in px. */
  trail: number;
  /** How large the flash is, beside a poster. */
  flash: number;
  /** How far the poster is thrown back, in px. */
  kick: number;
}

/** The one everyone starts with, and whatever isn't listed. */
const first: Gun = { bullets: 1, gap: 0, spread: 0, trail: 4, flash: 1, kick: 12 };

const guns = {
  repeater: { ...first, bullets: 3, gap: 75, spread: 0.03, trail: 3, flash: 0.85 },
  range2: { ...first, flash: 1.15, kick: 15 },
  range3: { ...first, bullets: 7, spread: 0.2, trail: 2.5, flash: 1.55, kick: 22 },
  range4: { ...first, trail: 5, flash: 1.2, kick: 17 },
  range5: { ...first, trail: 7, flash: 1.3, kick: 22 },
  // Cards that shoot by themselves.
  'long-shot': { ...first, trail: 6, flash: 1.25, kick: 20 },
  'buffalo-rifle': { ...first, trail: 8, flash: 1.45, kick: 24 },
  pepperbox: { ...first, bullets: 4, gap: 60, spread: 0.08, trail: 3, flash: 1 },
  derringer: { ...first, trail: 2.5, flash: 0.75, kick: 9 },
  knife: { ...first, trail: 2, flash: 0.6, kick: 8 },
  punch: { ...first, bullets: 0, flash: 0.9, kick: 14 },
  howitzer: { ...first, trail: 9, flash: 1.8, kick: 26 },
} satisfies Partial<Record<CardKind, Gun>>;

/** The cards with a shot of their own: to see here, and to hear in `sound/recipes.ts`. */
export type GunKind = keyof typeof guns;
export const gunKinds = Object.keys(guns) as GunKind[];
export const isGun = (kind: CardKind): kind is GunKind => kind in guns;

export const gunOf = (kind: CardKind | null): Gun =>
  kind !== null && isGun(kind) ? guns[kind] : first;
