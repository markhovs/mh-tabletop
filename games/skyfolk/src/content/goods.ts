import type { Good } from '../types';

/** The colour each good is drawn with, by its place in `GOODS`. */
export const GOOD_COLOURS: Record<Good, string> = {
  0: '#f592aa',
  1: '#ff9a2b',
  2: '#f4ecd8',
  3: '#ffd23c',
  4: '#5fd8d0',
};

/** The goods as paths in a box of 24 by 24: a blossom, a drop, a moth, a sun, a crystal. */
export const GOOD_SIGNS: Record<Good, readonly string[]> = {
  0: [
    'M12 3c3 3 3 5 0 8-3-3-3-5 0-8z',
    'M12 21c3-3 3-5 0-8-3 3-3 5 0 8z',
    'M3 12c3-3 5-3 8 0-3 3-5 3-8 0z',
    'M21 12c-3-3-5-3-8 0 3 3 5 3 8 0z',
  ],
  1: ['M12 2c5 7 7 9 7 13a7 7 0 0 1-14 0c0-4 2-6 7-13z'],
  2: [
    'M11 12C8 3 2 4 2 9s5 6 9 4c-3 2-5 4-3 7 2 2 4-2 4-7 0 5 2 9 4 7 2-3 0-5-3-7 4 2 9 1 9-4s-6-6-9 3z',
  ],
  3: [
    'M12 1l2.6 4.4L19 3.6l-.6 4.9 4.8 1.3-3.6 3.4 2.7 4.1-4.9.4-.3 5-4.4-2.4L8.6 23l-.9-4.9-4.9.1 2.2-4.4L1 10.9l4.7-1.7L4.7 4.3l4.5 1.5z',
  ],
  4: ['M12 1l6 8-6 14L6 9z'],
};
