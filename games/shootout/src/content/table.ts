import type { Side } from '../types';
import { roles } from './roles';

/** The words on the table itself. */
export const words = {
  you: 'You',
  deck: 'Deck',
  discardPile: 'Discard pile',
  readPlayed: 'Read what was played',
  lastPlayed: 'Last played',
  nothingDiscarded: 'Nothing discarded yet',
  hand: 'Your hand',
  onOffer: 'Cards to choose from',
  putDown: 'Put it down',
  aimAt: (name: string) => `Choose ${name}`,
  lookAt: (name: string) => `Look at ${name}`,
  out: 'Out of the game',
  won: 'Won',
  stillIn: 'Still in the game',
  whoWasWho: 'Who was who',
  cardsLeft: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} left`,
  inHand: (n: number) => `${n} ${n === 1 ? 'card' : 'cards'} in hand`,
  away: (n: number, inReach: boolean) =>
    `${n} ${n === 1 ? 'place' : 'places'} away, ${inReach ? 'within your reach' : 'out of reach'}`,
  lives: (n: number, of: number) => `${n} of ${of} lives`,
  inFrontOf: (name: string) => `In front of ${name}`,
  inFrontOfYou: 'In front of you',
  pickUp: (card: string) => `Pick up the ${card}`,
  borrowing: (character: string) =>
    `Has the ability of ${character} until their next turn`,
  yourTarget: 'The one you are after',
  hunts: (name: string) => `After ${name}`,
  huntsYou: 'After you',
  settling: 'Can be used from the next turn',
  inFrontOfThem: 'In front of them',
  event: 'Event',
  events: 'Events',
  nextRound: (event: string) => `Next round: ${event}`,
  next: 'Next round',
  firstEvent: 'The first event comes with the second round:',
  lastEvent: 'This is the last event. It stays until the game is over.',
  moreEvents: (n: number) => (n === 0 ? 'It is the last one.' : `${n} more after that.`),
  ghost: 'Ghost',
  upNext: 'Next',
  secondCharacter: 'Second character',
  youAre: 'You are the',
  secretRole: 'Their role is a secret.',
  weapon: (range: number) =>
    `The weapon everyone starts with. Reaches ${range} ${range === 1 ? 'place' : 'places'}.`,
};

/** The words of the score kept across the games at a table. */
export const scoreWords = {
  title: 'Score at this table',
  player: 'Player',
  won: 'Won',
  played: 'Played',
  asSheriff: `Won as ${roles.sheriff.name.toLowerCase()}`,
  sheriff: (won: number, games: number) => (games === 0 ? '–' : `${won} of ${games}`),
  you: 'You',
  left: 'left',
  bySide: 'Wins by side',
  sides: { law: 'Law', outlaws: 'Outlaws', renegade: roles.renegade.name } as Record<
    Side,
    string
  >,
};
