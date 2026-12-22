import { cards } from './cards';

/** Someone's name, or `null` where it is the one who reads the sign. */
type Name = string | null;

const who = (name: Name) => name ?? 'you';
const times = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);

/** What the sign above your hand says is going on. */
export const signs = {
  over: 'The game is over',
  turn: (name: Name) => (name === null ? 'Your turn' : `${name} is playing`),
  tooMany: (name: Name, n: number) =>
    name === null ? `Discard ${times(n, 'a card', 'cards')}` : `${name} discards`,
  /** While you choose what to discard: how many are still to choose. */
  discardMore: (n: number) => `Discard ${n} more`,
  shot: (by: Name, at: Name, dodges: number) => {
    const shot = by === null ? `You shoot at ${who(at)}` : `${by} shoots at ${who(at)}`;
    return dodges === 1 ? shot : `${shot}. It takes ${dodges} dodges`;
  },
  ambush: (by: Name, at: Name) =>
    at === null ? `${who(by)} ambushed you. Play a shot` : `${at} is caught in an ambush`,
  duel: (by: Name, at: Name) =>
    at === null
      ? `A duel with ${who(by)}. Play a shot`
      : `A duel. ${at} has to shoot at ${who(by)}`,
  lastChance: (name: Name, beers: number) =>
    name === null
      ? `You’re going down! Drink ${times(beers, 'a beer', 'beers')}`
      : `${name} is going down`,
  /** The same, where only paying with cards can still help. */
  lastCards: 'You’re going down! Pay for a life with two cards',
  store: (name: Name) => (name === null ? 'Take a card' : `${name} takes a card`),
  putBack: (name: Name) =>
    name === null ? 'Put one back on the deck' : `${name} looks at three cards`,
  firstFromHand: (name: Name) =>
    name === null
      ? 'Take your first card from the deck, or from a lit player'
      : `${name} is drawing`,
  firstFromDiscard: (name: Name) =>
    name === null ? 'Where does your first card come from?' : `${name} is drawing`,
  firstFromTable: (name: Name) =>
    name === null
      ? 'Draw from the deck, or take a card from in front of a lit player'
      : `${name} is drawing`,
  borrow: (name: Name) =>
    name === null
      ? 'Tap a lit player to read their ability'
      : `${name} picks an ability to borrow`,
  give: (name: Name, to: Name) =>
    name === null ? `Choose a card for ${who(to)}` : `${name} hands out cards`,
  brawl: (name: Name, target: Name) =>
    name === null
      ? `Choose the card ${who(target)} loses`
      : `${name} picks a card ${target === null ? 'you lose' : `${target} loses`}`,
  inherit: (name: Name, from: Name) =>
    name === null
      ? `Take a card ${who(from)} left behind`
      : `${name} takes a card ${who(from)} left behind`,
  /** While a card waits for the other card to discard with it. */
  payWith: (card: string) => `Choose a card to discard with ${card}`,
  ability: {
    'life-for-cards': () => 'Give up a life for two cards?',
    'two-for-shot': (chosen: number) =>
      chosen < 2 ? 'Choose two cards to discard' : 'Tap a lit player to shoot at',
    'green-for-cards': () => 'Choose a green card to trade for two',
    'any-store': () => 'Choose a card to open a store with',
  },
  flipped: {
    barrel: (name: Name) =>
      name === null ? 'A heart saves you. Pick one' : `${name} hides behind a barrel`,
    jail: (name: Name) =>
      name === null ? 'A heart frees you. Pick one' : `${name} tries to leave the jail`,
    dynamite: (name: Name) =>
      name === null
        ? 'Not 2 to 9 of spades, or it goes off. Pick one'
        : `${name} holds the dynamite`,
  },
  takeFrom: (name: string) => `Which of ${name}’s cards?`,
  takeOwn: 'Which of your cards?',
  payForLife: 'Discard two cards to gain a life',
};

/** What stands under a card you hold up. */
export const hints = {
  aim: 'Tap a lit player, or drop it on one.',
  borrow: (name: string) => `${name}’s ability, yours until your next turn.`,
  fromHand: 'A card from the hand',
  payWith: 'Tap another card in your hand to discard with it.',
  anyFromHand: (n: number) => `Any of ${n}, and nobody sees which.`,
};

/** What stands over a poster for a moment. */
export const shouts = {
  dodged: 'Dodged!',
  duel: `${cards.duel.name}!`,
};

export const buttons = {
  endTurn: 'End turn',
  play: 'Play it',
  discard: 'Discard it',
  discardThem: 'Discard them',
  keepPlaying: 'Keep playing',
  take: 'Take it',
  putBack: 'Put it back',
  thisOne: 'This one',
  steal: 'Take it',
  drop: 'Drop it!',
  barrel: 'Try the barrel',
  takeTheHit: 'Take the hit',
  goDown: 'Go down',
  fromDeck: 'From the deck',
  fromDiscard: 'From the discard pile',
  payForLife: 'Pay for a life',
  gainLife: 'Gain a life',
  neverMind: 'Never mind',
  borrow: 'Borrow it',
  use: 'Use it',
  cancelWith: (card: string) => `Use the ${card}`,
  giveTo: (name: string) => `Give it to ${name}`,
  thisCard: 'This card',
  ability: {
    'life-for-cards': 'A life for two cards',
    'two-for-shot': 'Two cards for a shot',
    'green-for-cards': 'Trade a green card',
    'any-store': 'Open a store',
  },
  trade: 'Trade it',
  giveUpLife: 'Give up a life',
  openStore: 'Open the store',
};
