/** The table's pictures: every one of them is a view of something from the island's own world. */
import type { CSSProperties } from 'react';

import { SIDES, type SideId } from '../content/people';
import type { CardKind, Gift, Good, Piece } from '../types';
import balloon from './art/balloon.svg';
import kite from './art/kite.svg';
import lantern from './art/lantern.svg';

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
export const bannerArt = (side: SideId) => picture(`banner-${side}`);
/** Someone's cloth, and what is written on it: dark on a pale one. */
export const clothOf = (side: SideId) => {
  const { ink } = SIDES[side];
  return {
    backgroundImage: `url(${bannerArt(side)})`,
    ...(ink === undefined
      ? {}
      : { '--ink': ink, '--prize': '#8a5410', '--shade': 'none' }),
  } as CSSProperties;
};
export const makeArt = (what: Piece | 'card') => picture(`make-${what}`);
/** A card's sky, and the scene that stands in front of it. */
export const cardArt = (kind: CardKind) => ({
  sky: picture(`card-${kind}-back`),
  scene: picture(`card-${kind}-front`),
});
export const backArt = picture('back');
export const kiteArt = kite;
export const giftArt = ({ kind }: Gift): string =>
  ({ lantern, card: backArt, harbour: balloon })[kind];
export const diceArt = picture('dice');
export const sailsArt = picture('sails');
export const frameArt = picture('frame');
