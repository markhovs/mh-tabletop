import { createRng, type PlayerId } from '@mh-tabletop/platform';

import { beerLives, countsAs, handLimit, is, shieldsOf } from './abilities';
import { kindOf } from './deck';
import { losable } from './hits';
import { person, standing } from './state';
import { borrowable } from './steps';
import type { CardId, Intent, ShootoutState, Step } from './types';

/** How long a player has to react to someone else, in seconds. */
const REACTION = 20;

/** What a player decides about their own turn. */
const OWN: ReadonlySet<Step['t']> = new Set([
  'play',
  'draw',
  'discard',
  'borrow',
  'give',
  'brawl',
]);

/** Your own turn gets the whole clock, a reaction is quicker. */
export function stepSeconds(s: ShootoutState, turnSec: number): number {
  const step = s.steps.at(-1)?.t;
  const own = step !== undefined && OWN.has(step);
  return own ? turnSec : Math.min(REACTION, turnSec);
}

/**
 * The move made for a player who is away or out of time. They defend
 * themselves as well as they can, and never do anything to anyone else.
 */
export function autoMove(s: ShootoutState, player: PlayerId): Intent {
  const step = s.steps.at(-1);
  const { hand } = person(s, player);
  const giveIn: Intent = { type: 'give-in' };
  if (step === undefined) return giveIn;

  // Chance decides where it makes a difference, and the same way every time.
  const any = (from: readonly CardId[]): CardId => {
    const rng = createRng(`${s.seed}:auto:${step.n}:${hand.length}`);
    return from[rng.int(from.length)] ?? '';
  };
  const answer = (fits: readonly CardId[], needed = 1): Intent => {
    const [card] = fits;
    return card === undefined || fits.length < needed ? giveIn : { type: 'answer', card };
  };

  switch (step.t) {
    case 'play':
      return { type: 'end' };
    case 'draw':
      return { type: 'draw', from: 'deck' };
    case 'discard': {
      const rng = createRng(`${s.seed}:auto:${step.n}:discard`);
      return {
        type: 'discard',
        cards: rng.shuffle([...hand]).slice(handLimit(s, player)),
      };
    }
    case 'pick':
    case 'choose':
    case 'put-back':
    case 'give':
      return { type: 'pick', card: any(step.cards) };
    case 'borrow': {
      const choices = borrowable(s, player);
      const rng = createRng(`${s.seed}:auto:${step.n}:borrow`);
      return { type: 'borrow', character: choices[rng.int(choices.length)] ?? 'borrow' };
    }
    case 'inherit': {
      const choices = losable(s, step.from);
      const rng = createRng(`${s.seed}:auto:${step.n}:inherit`);
      return {
        type: 'take',
        from: step.from,
        card: choices[rng.int(choices.length)] ?? 'hand',
      };
    }
    case 'brawl': {
      // The card was played: someone has to lose one, chance says which.
      const choices = losable(s, step.target);
      const rng = createRng(`${s.seed}:auto:${step.n}:brawl`);
      return {
        type: 'take',
        from: step.target,
        card: choices[rng.int(choices.length)] ?? 'hand',
      };
    }
    case 'dodge': {
      if (step.barrels > 0) return { type: 'barrel' };
      const fits = hand.filter((card) => countsAs(s, player, card, 'dodge'));
      const [shield, ...shields] = shieldsOf(s, player);
      // Only what can stop the whole shot is worth spending.
      if (shield === undefined) return answer(fits, step.needs);
      return fits.length + shields.length + 1 < step.needs
        ? giveIn
        : { type: 'use', card: shield };
    }
    case 'ambush':
    case 'duel':
      return answer(hand.filter((card) => countsAs(s, player, card, 'shot')));
    case 'last-chance':
      return lastChance(s, player) ?? giveIn;
    default:
      return giveIn;
  }
}

/** What saves a player from a deadly hit, if their cards can. */
function lastChance(s: ShootoutState, player: PlayerId): Intent | undefined {
  const { hand, lives } = person(s, player);
  const missing = 1 - lives;
  const beers = standing(s).length > 2 ? hand.filter((c) => kindOf(c) === 'beer') : [];
  const rest = hand.filter((card) => !beers.includes(card));
  const pairs = is(s, player, 'heal') ? Math.floor(rest.length / 2) : 0;
  if (beers.length * beerLives(s, player) + pairs < missing) return undefined;
  const [beer] = beers;
  if (beer !== undefined) return { type: 'answer', card: beer };
  const [one, two] = rest;
  return one === undefined || two === undefined
    ? undefined
    : { type: 'heal', cards: [one, two] };
}
