import type { How } from '../board';
import type { Chart } from '../maps';

/** What the settings call each map, and what is special about it. */
export const MAP_WORDS: Record<Chart, { name: string; text: string }> = {
  shores: {
    name: 'New Shores',
    text: 'The island you know, with small ones around it. The first home on each brings 2 points.',
  },
  islands: {
    name: 'Scattered Isles',
    text: 'No main island: begin on one or two, and settle the others for 2 points each.',
  },
  fog: {
    name: 'Cloud Islands',
    text: 'Clouds hide the middle. They open when you reach them, and what grows there gives you a good at once.',
  },
  desert: {
    name: 'Past the Hollows',
    text: 'Good land lies behind the Hollow Isles, and more across the sky. The first home on each brings 2 points.',
  },
  lanterns: {
    name: 'Lost Lanterns',
    text: 'Lanterns, cards and harbours lie around small islands where nobody can live. Each goes to the first airship there, and a lantern is worth a point.',
  },
  kites: {
    name: 'The Kitemakers',
    text: 'Everyone begins with three homes. Fly to the villages that make kites: two kites are worth a point. Nobody can live on the small islands, and there is no longest route.',
  },
  roost: {
    name: 'Raiders’ Roost',
    text: 'Raiders hold a home of everyone, and their fleet circles the sky. Turn airships into stormships and win yours back: it takes that and 10 points. There is no storm, no longest route and no storm circle.',
  },
  wonders: {
    name: 'Wonders of the Sky',
    text: 'The first home on each small island brings 1 point. Choose a wonder and build it in four steps: whoever finishes one wins at once, or whoever has 10 points and the highest wonder.',
  },
  world: {
    name: 'Unknown Sky',
    text: 'Different every time, and you all place the harbours yourselves. Each new island brings 1 point.',
  },
};

export const ISLAND = {
  name: 'One island',
  text: 'Nineteen gardens among the clouds, or thirty with five or six players.',
  small: 'Nineteen gardens among the clouds.',
  large: 'Thirty gardens among the clouds, for five or six.',
};

export const LAYOUTS: Record<How, { name: string; text: string }> = {
  free: { name: 'Shuffled', text: 'Gardens and numbers by chance.' },
  balanced: {
    name: 'Balanced',
    text: 'By chance, but every good gets fair numbers, and never three alike together.',
  },
  first: {
    name: 'As drawn',
    text: 'Always the same gardens, as the map was first drawn.',
  },
};
/** The island alone as it is drawn, where everyone has begun already. */
export const FIRST_FLIGHT = {
  name: 'First flight',
  text: 'The first cottages are in place already: the quickest way to learn the game.',
};

export const words = {
  expansions: 'Expansions',
  skyfarers: 'Skyfarers',
  skyfarersText: 'More islands, and airships to reach them.',
  none: 'None',
  map: 'Map',
  island: 'Island',
  layout: 'Layout',
  toWin: 'Points to win',
  win: (points: number) => `${points} points win`,
  /** For a map whose gardens never change with that many. */
  fixed: 'With five or six players the gardens are always as drawn.',
  /** For a map whose gardens never change. */
  always: 'The gardens are always as drawn.',
  same: 'So are the harbours.',
  hides: 'What the clouds hide is shuffled.',
  harbours: 'Only the harbours are shuffled.',
  /** For a map that isn't laid as it is drawn with that many. */
  mixed: 'With five or six players the main island is shuffled.',
};
