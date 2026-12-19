import type { CardKind, Face } from '../types';

export interface CardContent {
  name: string;
  /** What it does, as it stands on the card. */
  text: string;
  /** True for a card that stays on the table; others are played and discarded. */
  stays: boolean;
  /** Weapons only: how many places away it can hit. */
  range?: number;
  /** Left out of the simple deck. */
  later?: true;
  /** One entry per copy in the deck: the value and suit in its corner. */
  copies: readonly Face[];
}

/** Every card in the deck, by what it does. */
export const cards: Record<CardKind, CardContent> = {
  shot: {
    name: 'Shot',
    text: 'Shoot someone within reach. They dodge or lose a life. Once per turn.',
    stays: false,
    // biome-ignore format: one suit per line
    copies: [
      'A♠',
      'Q♥', 'K♥', 'A♥',
      '2♦', '3♦', '4♦', '5♦', '6♦', '7♦', '8♦', '9♦', '10♦', 'J♦', 'Q♦', 'K♦', 'A♦',
      '2♣', '3♣', '4♣', '5♣', '6♣', '7♣', '8♣', '9♣',
    ],
  },
  dodge: {
    name: 'Dodge',
    text: 'Cancel a shot aimed at you.',
    stays: false,
    // biome-ignore format: one suit per line
    copies: [
      '2♠', '3♠', '4♠', '5♠', '6♠', '7♠', '8♠',
      '10♣', 'J♣', 'Q♣', 'K♣', 'A♣',
    ],
  },
  beer: {
    name: 'Beer',
    text: 'Gain a life, or survive a last, deadly hit. No help when only two are left.',
    stays: false,
    copies: ['6♥', '7♥', '8♥', '9♥', '10♥', 'J♥'],
  },
  saloon: {
    name: 'Saloon',
    text: 'A round for the house: everyone gains a life.',
    stays: false,
    copies: ['5♥'],
  },
  stagecoach: {
    name: 'Stagecoach',
    text: 'Draw two cards.',
    stays: false,
    copies: ['9♠', '9♠'],
  },
  payday: {
    name: 'Payday',
    text: 'Draw three cards.',
    stays: false,
    copies: ['3♥'],
  },
  store: {
    name: 'General Store',
    text: 'Turn up a card for each player. Everyone takes one, starting with you.',
    stays: false,
    later: true,
    copies: ['9♣', 'Q♠'],
  },
  steal: {
    name: 'Pickpocket',
    text: 'Take a card from someone one place away: from the table or from the hand.',
    stays: false,
    copies: ['J♥', 'Q♥', 'A♥', '8♦'],
  },
  drop: {
    name: 'Drop It!',
    text: 'Make anyone discard a card: from the table or from the hand.',
    stays: false,
    copies: ['K♥', '9♦', '10♦', 'J♦'],
  },
  gatling: {
    name: 'Gatling',
    text: 'Shoot at everyone else.',
    stays: false,
    copies: ['10♥'],
  },
  ambush: {
    name: 'Ambush',
    text: 'Everyone else plays a shot or loses a life.',
    stays: false,
    later: true,
    copies: ['K♦', 'A♦'],
  },
  duel: {
    name: 'Duel',
    text: 'You and another player take turns playing shots. Whoever stops loses a life.',
    stays: false,
    later: true,
    copies: ['Q♦', 'J♠', '8♣'],
  },
  barrel: {
    name: 'Barrel',
    text: 'When you are shot at, flip a card. On a heart, the shot misses.',
    stays: true,
    copies: ['Q♠', 'K♠'],
  },
  mustang: {
    name: 'Mustang',
    text: 'Everyone sees you one place further away.',
    stays: true,
    copies: ['8♥', '9♥'],
  },
  scope: {
    name: 'Scope',
    text: 'You see everyone one place closer.',
    stays: true,
    copies: ['A♠'],
  },
  jail: {
    name: 'Jail',
    text: 'Lock someone up, but not the sheriff. They skip a turn unless they flip a heart.',
    stays: true,
    later: true,
    copies: ['J♠', '10♠', '4♥'],
  },
  dynamite: {
    name: 'Dynamite',
    text: 'Flip a card when your turn starts. 2 to 9 of spades: lose 3 lives. If not, pass it left.',
    stays: true,
    later: true,
    copies: ['2♥'],
  },
  repeater: {
    name: 'Repeater',
    text: 'Play as many shots a turn as you like.',
    stays: true,
    range: 1,
    copies: ['10♠', '10♣'],
  },
  range2: {
    name: 'Six-Shooter',
    text: 'Reaches 2 places.',
    stays: true,
    range: 2,
    copies: ['J♣', 'Q♣', 'K♠'],
  },
  range3: {
    name: 'Shotgun',
    text: 'Reaches 3 places.',
    stays: true,
    range: 3,
    copies: ['K♣'],
  },
  range4: {
    name: 'Carbine',
    text: 'Reaches 4 places.',
    stays: true,
    range: 4,
    copies: ['A♣'],
  },
  range5: {
    name: 'Long Rifle',
    text: 'Reaches 5 places.',
    stays: true,
    range: 5,
    copies: ['8♠'],
  },
};
