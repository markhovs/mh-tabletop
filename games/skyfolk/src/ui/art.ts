/** The table's pictures: every one of them is a view of something from the island's own world. */
import type { CardKind, Good, Piece } from '../types';

const files = import.meta.glob<string>('./art/*.webp', {
  eager: true,
  import: 'default',
});

function picture(name: string): string {
  const url = files[`./art/${name}.webp`];
  if (url === undefined) throw new Error(`no picture of ${name}`);
  return url;
}

export const goodArt = (good: Good) => picture(`good-${good}`);
/** A good on an islet of its own, as you hold it. */
export const isletArt = (good: Good) => picture(`islet-${good}`);
export const bannerArt = (side: 0 | 1 | 2 | 3) => picture(`banner-${side}`);
export const makeArt = (what: Piece | 'card') => picture(`make-${what}`);
/** A card's sky, and the scene that stands in front of it. */
export const cardArt = (kind: CardKind) => ({
  sky: picture(`card-${kind}-back`),
  scene: picture(`card-${kind}-front`),
});
export const backArt = picture('back');
export const diceArt = picture('dice');
export const sailsArt = picture('sails');
export const frameArt = picture('frame');
