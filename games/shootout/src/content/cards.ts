import type { CardKind, Face, SetId } from '../types';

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
  /** The set it comes with. */
  set: SetId;
  /** One entry per copy it comes with: the value and suit in its corner. */
  copies: readonly Face[];
  /** Copies other sets add to the deck. */
  more?: Partial<Record<SetId, readonly Face[]>>;
}

/** Every card in the deck, by what it does. */
export const cards: Record<CardKind, CardContent> = {
  shot: {
    name: 'Shot',
    text: 'Shoot someone within reach. They dodge or lose a life. Once per turn.',
    stays: false,
    set: 'base',
    // biome-ignore format: one suit per line
    copies: [
      'A♠',
      'Q♥', 'K♥', 'A♥',
      '2♦', '3♦', '4♦', '5♦', '6♦', '7♦', '8♦', '9♦', '10♦', 'J♦', 'Q♦', 'K♦', 'A♦',
      '2♣', '3♣', '4♣', '5♣', '6♣', '7♣', '8♣', '9♣',
    ],
    more: { cowtown: ['8♠', '5♣', '6♣', 'K♣'] },
  },
  dodge: {
    name: 'Dodge',
    text: 'Cancel a shot aimed at you.',
    stays: false,
    set: 'base',
    // biome-ignore format: one suit per line
    copies: [
      '2♠', '3♠', '4♠', '5♠', '6♠', '7♠', '8♠',
      '10♣', 'J♣', 'Q♣', 'K♣', 'A♣',
    ],
    more: { cowtown: ['8♦'] },
  },
  beer: {
    name: 'Beer',
    text: 'Gain a life, or survive a last, deadly hit. No help when only two are left.',
    stays: false,
    set: 'base',
    copies: ['6♥', '7♥', '8♥', '9♥', '10♥', 'J♥'],
    more: { cowtown: ['6♥', '6♠'] },
  },
  saloon: {
    name: 'Saloon',
    text: 'A round for the house: everyone gains a life.',
    stays: false,
    set: 'base',
    copies: ['5♥'],
  },
  stagecoach: {
    name: 'Stagecoach',
    text: 'Draw two cards.',
    stays: false,
    set: 'base',
    copies: ['9♠', '9♠'],
  },
  payday: {
    name: 'Payday',
    text: 'Draw three cards.',
    stays: false,
    set: 'base',
    copies: ['3♥'],
  },
  store: {
    name: 'General Store',
    text: 'Turn up a card for each player. Everyone takes one, starting with you.',
    stays: false,
    set: 'base',
    later: true,
    copies: ['9♣', 'Q♠'],
    more: { cowtown: ['A♠'] },
  },
  steal: {
    name: 'Pickpocket',
    text: 'Take a card from someone one place away: from the table or from the hand.',
    stays: false,
    set: 'base',
    copies: ['J♥', 'Q♥', 'A♥', '8♦'],
    more: { cowtown: ['J♥'] },
  },
  drop: {
    name: 'Drop It!',
    text: 'Make anyone discard a card: from the table or from the hand.',
    stays: false,
    set: 'base',
    copies: ['K♥', '9♦', '10♦', 'J♦'],
    more: { cowtown: ['8♣'] },
  },
  gatling: {
    name: 'Gatling',
    text: 'Shoot at everyone else.',
    stays: false,
    set: 'base',
    copies: ['10♥'],
  },
  ambush: {
    name: 'Ambush',
    text: 'Everyone else plays a shot or loses a life.',
    stays: false,
    set: 'base',
    later: true,
    copies: ['K♦', 'A♦'],
    more: { cowtown: ['5♦'] },
  },
  duel: {
    name: 'Duel',
    text: 'You and another player take turns playing shots. Whoever stops loses a life.',
    stays: false,
    set: 'base',
    later: true,
    copies: ['Q♦', 'J♠', '8♣'],
  },
  barrel: {
    name: 'Barrel',
    text: 'When you are shot at, flip a card. On a heart, the shot misses.',
    stays: true,
    set: 'base',
    copies: ['Q♠', 'K♠'],
    more: { cowtown: ['A♣'] },
  },
  mustang: {
    name: 'Mustang',
    text: 'Everyone sees you one place further away.',
    stays: true,
    set: 'base',
    copies: ['8♥', '9♥'],
    more: { cowtown: ['5♥'] },
  },
  scope: {
    name: 'Scope',
    text: 'You see everyone one place closer.',
    stays: true,
    set: 'base',
    copies: ['A♠'],
  },
  jail: {
    name: 'Jail',
    text: 'Lock someone up, but not the sheriff. They skip a turn unless they flip a heart.',
    stays: true,
    set: 'base',
    later: true,
    copies: ['J♠', '10♠', '4♥'],
  },
  dynamite: {
    name: 'Dynamite',
    text: 'Flip a card when your turn starts. 2 to 9 of spades: lose 3 lives. If not, pass it left.',
    stays: true,
    set: 'base',
    later: true,
    copies: ['2♥'],
    more: { cowtown: ['10♣'] },
  },
  repeater: {
    name: 'Volcanic',
    text: 'Play as many shots a turn as you like.',
    stays: true,
    set: 'base',
    range: 1,
    copies: ['10♠', '10♣'],
  },
  range2: {
    name: 'Revolver',
    text: 'Reaches 2 places.',
    stays: true,
    set: 'base',
    range: 2,
    copies: ['J♣', 'Q♣', 'K♠'],
  },
  range3: {
    name: 'Shotgun',
    text: 'Reaches 3 places.',
    stays: true,
    set: 'base',
    range: 3,
    copies: ['K♣'],
    more: { cowtown: ['6♦'] },
  },
  range4: {
    name: 'Carbine',
    text: 'Reaches 4 places.',
    stays: true,
    set: 'base',
    range: 4,
    copies: ['A♣'],
    more: { cowtown: ['5♠'] },
  },
  range5: {
    name: 'Long Rifle',
    text: 'Reaches 5 places.',
    stays: true,
    set: 'base',
    range: 5,
    copies: ['8♠'],
  },
};
