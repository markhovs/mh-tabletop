import type { PlayerId } from '@mh-tabletop/platform';

import { NOBODY } from '../content';

/** One of the colours people play with, by their place in the turn order. */
export type SideId = 0 | 1 | 2 | 3 | 4 | 5;

export interface Side {
  name: string;
  colour: string;
  /** What frames it; a darker shade of the colour when left out. */
  trim?: string;
  /** What is written on it, where white can't be read. */
  ink?: string;
  /** Its own sign, also on every roof, for whoever can't tell the colours apart. */
  sign: 'ball' | 'peak' | 'block' | 'gem' | 'star' | 'moon';
}

export const SIDES: readonly [Side, Side, Side, Side, Side, Side] = [
  { name: 'Red', colour: '#d8332c', sign: 'ball' },
  { name: 'Blue', colour: '#2467e0', sign: 'peak' },
  { name: 'Night', colour: '#3b3560', trim: '#f0e3c6', sign: 'block' },
  { name: 'Violet', colour: '#9a45d6', sign: 'gem' },
  { name: 'Teal', colour: '#0fb5a6', sign: 'star' },
  { name: 'Pearl', colour: '#e9edf5', trim: '#54648c', ink: '#33415f', sign: 'moon' },
];

/** The signs as paths in a box of 24 by 24. */
export const SIGNS: Record<Side['sign'], string> = {
  ball: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14z',
  peak: 'M12 4l9 16H3z',
  block: 'M4 4h16v16H4z',
  gem: 'M12 2l9 10-9 10-9-10z',
  star: 'M12 1.5l3.1 6.9 7.4.8-5.5 5 1.6 7.3L12 17.8l-6.6 3.7L7 14.2l-5.5-5 7.4-.8z',
  moon: 'M15.5 2.5A10 10 0 1 0 21.8 15 8.2 8.2 0 0 1 15.5 2.5z',
};

/** Where someone sits in the turn order, as one of the sides; homes that are nobody's have the last. */
export const sideOf = (players: readonly PlayerId[], id: PlayerId): SideId =>
  (id === NOBODY ? SIDES.length - 1 : Math.max(0, players.indexOf(id))) as SideId;
