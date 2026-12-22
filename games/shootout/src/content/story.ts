import type { CardKind, Side, Suit } from '../types';
import { cards } from './cards';
import { roles } from './roles';

/** What is known of something that happened, in words. */
interface Told {
  /** The name of the card, if everyone saw it. */
  card: string | null;
  /** Its value and suit. */
  face: string | null;
  /** Whom it was done to, or who did it. */
  target: string | null;
  count: number;
  /** What the player turned out to be. */
  role: string | null;
  /** The event it is about. */
  event: string | null;
  suit: Suit | null;
  /** Who they became. */
  character: string | null;
}

const some = (n: number, one: string, more: string) => (n === 1 ? one : `${n} ${more}`);
const name = (kind: CardKind) => cards[kind].name;

/** The table log: what comes after the name of whoever did it. */
export const story = {
  turn: () => 'starts a turn',
  plays: ({ card, target }: Told) =>
    target === null ? `plays ${card}` : `plays ${card} on ${target}`,
  uses: ({ card, target }: Told) =>
    target === null ? `uses ${card}` : `uses ${card} on ${target}`,
  answers: ({ card }: Told) => `answers with ${card}`,
  dodges: ({ card }: Told) => (card === null ? 'dodges' : `dodges with ${card}`),
  draws: ({ count }: Told) => `draws ${some(count, 'a card', 'cards')}`,
  shows: ({ card, face }: Told) => `shows ${card}, ${face}`,
  flips: ({ face }: Told) => `flips ${face}`,
  takes: ({ card, target, count }: Told) => {
    if (target === null) return `takes ${card} from the discard pile`;
    if (card !== null) return `takes ${card} from ${target}`;
    return `takes ${some(count, 'a card', 'cards')} from ${target}`;
  },
  drops: ({ card, target }: Told) => `makes ${target} discard ${card}`,
  picks: ({ card }: Told) => `picks ${card}`,
  discards: ({ card }: Told) => `discards ${card}`,
  loses: ({ count }: Told) => `loses ${some(count, 'a life', 'lives')}`,
  gains: ({ count }: Told) => `gains ${some(count, 'a life', 'lives')}`,
  explodes: () => `is caught in the blast of the ${name('dynamite')}`,
  passes: ({ target }: Told) => `passes the ${name('dynamite')} to ${target}`,
  free: () => `gets out of ${name('jail')}`,
  locked: () => `stays in ${name('jail')} and skips a turn`,
  heals: ({ count }: Told) => `gives ${some(count, 'a card', 'cards')} for a life`,
  out: ({ target, role }: Told) =>
    `is out${target === null ? '' : `, thanks to ${target}`}. Role: ${role}`,
  punished: () =>
    `put out a ${roles.deputy.name.toLowerCase()} and loses every card for it`,
  borrows: ({ target }: Told) => `borrows the ability of ${target}`,
  gives: ({ target }: Told) => `gives ${target} a card`,
  trades: ({ card }: Told) =>
    card === null ? 'gives up a life for two cards' : `trades ${card} for two cards`,
  shoots: ({ target }: Told) => `discards two cards to shoot at ${target}`,
  stores: ({ card }: Told) => `opens a ${name('store')} with ${card}`,
  arrives: ({ event }: Told) => `starts a new round: ${event}`,
  shares: ({ target }: Told) => `gives a life to ${target}`,
  becomes: ({ character }: Told) => `is now ${character}, with 2 lives`,
  stows: ({ count }: Told) => `puts ${some(count, 'a card', 'cards')} back on the deck`,
  guesses: ({ card, face, count }: Told) =>
    `guesses ${count === 1 ? 'right' : 'wrong'}: ${card}, ${face}`,
  names: ({ suit }: Told) => `can only play ${suit} this turn`,
  again: () => 'gets another turn',
  haunts: () => 'is back for a turn, as a ghost',
  fades: () => 'is gone again',
  returns: () => 'is back from the grave, with 2 lives',
};

const several = (role: keyof typeof roles) => `${roles[role].name.toLowerCase()}s`;

/** Who won a game for three, and why: their own target, or being the last one left. */
export const endingsOfThree = {
  title: (role: Exclude<keyof typeof roles, 'sheriff'>) =>
    `The ${roles[role].name.toLowerCase()} wins`,
  ownTarget: 'They put out the one they were after themselves.',
  lastStanding: 'Nobody else is left standing.',
};

/** Who won, and why. */
export const endings: Record<Side, { title: string; why: string }> = {
  law: {
    title: 'The law wins',
    why: `No ${roles.outlaw.name.toLowerCase()} or ${roles.renegade.name.toLowerCase()} is left.`,
  },
  outlaws: {
    title: `The ${several('outlaw')} win`,
    why: `The ${roles.sheriff.name.toLowerCase()} is out.`,
  },
  renegade: {
    title: `The ${roles.renegade.name.toLowerCase()} wins`,
    why: 'Nobody else is left standing.',
  },
};
