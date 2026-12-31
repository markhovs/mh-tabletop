import { createRng, type PlayerId } from '@mh-tabletop/platform';

import { beerLives, handLimit, is, shieldsOf } from './abilities';
import { pileOf } from './drawing';
import { losable } from './hits';
import { misfit, move, mustPlay } from './moves';
import { person, standing } from './state';
import { borrowable, greenOf } from './steps';
import type { CardId, Intent, ShootoutState, Step } from './types';
import { waysToPlay } from './ways';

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
  'give-life',
  'become',
  'guess',
  'swap',
  'suit',
]);

/** Your own turn gets the whole clock, a reaction is quicker; both after what is still being shown. */
export function stepSeconds(s: ShootoutState, turnSec: number): number {
  const step = s.steps.at(-1)?.t;
  const own = step !== undefined && OWN.has(step);
  const shown = Math.ceil((s.held ?? 0) / 1000);
  return shown + (own ? turnSec : Math.min(REACTION, turnSec));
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
  const oneOf = <T>(from: readonly T[]): T | undefined => {
    if (from.length === 0) return undefined;
    const rng = createRng(`${s.seed}:auto:${step.n}:${hand.length}`);
    return from[rng.int(from.length)];
  };
  const any = (from: readonly CardId[]): CardId => oneOf(from) ?? '';
  const lost = (from: PlayerId): Intent => {
    const choices = losable(s, from);
    const rng = createRng(`${s.seed}:auto:${step.n}:${step.t}`);
    return { type: 'take', from, card: choices[rng.int(choices.length)] ?? 'hand' };
  };
  const answer = (fits: readonly CardId[], needed = 1): Intent => {
    const [card] = fits;
    return card === undefined || fits.length < needed ? giveIn : { type: 'answer', card };
  };

  switch (step.t) {
    case 'play': {
      // Only what the rules make them play, at whomever chance picks.
      const must = mustPlay(s, player);
      const ways = must === null ? [] : waysToPlay(s, player, must);
      const allowed = ways.filter((way) => typeof move(s, player, way) === 'function');
      return oneOf(allowed) ?? { type: 'end' };
    }
    case 'draw':
      return { type: 'draw', from: pileOf(s) };
    case 'guess':
      return step.right > 0
        ? { type: 'pass' }
        : { type: 'guess', colour: oneOf(['red', 'black'] as const) ?? 'red' };
    case 'give-life':
    case 'become':
    case 'swap':
      return { type: 'pass' };
    case 'suit':
      return { type: 'name', suit: oneOf(['♠', '♥', '♣', '♦'] as const) ?? '♠' };
    case 'shed':
      return { type: 'take', from: player, card: any(greenOf(s, player)) };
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
    case 'inherit':
      return lost(step.from);
    case 'brawl':
      // The card was played: someone has to lose one, chance says which.
      return lost(step.target);
    case 'dodge': {
      if (step.barrels > 0) return { type: 'barrel' };
      const fits = hand.filter((card) => misfit(s, step, card) === null);
      const [shield, ...shields] = shieldsOf(s, player);
      // Only what can stop the whole shot is worth spending.
      if (shield === undefined) return answer(fits, step.needs);
      return fits.length + shields.length + 1 < step.needs
        ? giveIn
        : { type: 'use', card: shield };
    }
    case 'ambush':
    case 'duel':
      return answer(hand.filter((card) => misfit(s, step, card) === null));
    case 'last-chance':
      return lastChance(s, step) ?? giveIn;
    default:
      return giveIn;
  }
}

/** What saves a player from a deadly hit, if their cards can. */
function lastChance(s: ShootoutState, step: Step): Intent | undefined {
  const { player } = step;
  const { hand, lives } = person(s, player);
  const missing = 1 - lives;
  const beers =
    standing(s).length > 2 ? hand.filter((card) => misfit(s, step, card) === null) : [];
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
