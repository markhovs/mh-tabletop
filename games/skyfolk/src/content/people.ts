/** The four colours people play with, by their place in the turn order. */
export interface Side {
  name: string;
  colour: string;
  /** What frames it; a darker shade of the colour when left out. */
  trim?: string;
  /** Its own sign, also on every roof, for whoever can't tell the colours apart. */
  sign: 'ball' | 'peak' | 'block' | 'gem';
}

export const SIDES: readonly [Side, Side, Side, Side] = [
  { name: 'Red', colour: '#d8332c', sign: 'ball' },
  { name: 'Blue', colour: '#2467e0', sign: 'peak' },
  { name: 'Night', colour: '#3b3560', trim: '#f0e3c6', sign: 'block' },
  { name: 'Violet', colour: '#9a45d6', sign: 'gem' },
];

/** The signs as paths in a box of 24 by 24. */
export const SIGNS: Record<Side['sign'], string> = {
  ball: 'M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14z',
  peak: 'M12 4l9 16H3z',
  block: 'M4 4h16v16H4z',
  gem: 'M12 2l9 10-9 10-9-10z',
};

/** Where someone sits in the turn order, as one of the sides. */
export const sideOf = (players: readonly string[], id: string): 0 | 1 | 2 | 3 =>
  Math.max(0, players.indexOf(id)) as 0 | 1 | 2 | 3;
