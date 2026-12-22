import type { PlayerId } from '@mh-tabletop/platform';

import {
  activeOf,
  countsAs,
  drawCount,
  handLimit,
  is,
  quiet,
  timesPerTurn,
  touches,
} from './abilities';
import { cards } from './content/cards';
import { kindOf } from './deck';
import { inReach } from './distance';
import { aimed, aimedUse, openStore, shotAt } from './effects';
import {
  deal,
  drink,
  gain,
  inherit,
  losable,
  lose,
  offTurn,
  removeFrom,
  takeFromHand,
} from './hits';
import { log } from './log';
import { next, others, person, pull, standing } from './state';
import {
  borrowable,
  dodged,
  drawChoices,
  give,
  handOut,
  isCalm,
  lend,
  settle,
  tableTakes,
  unanswered,
} from './steps';
import type { CardId, Intent, Refusal, ShootoutState, Step } from './types';

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;

/**
 * Why a move isn't allowed, or the function that makes it. Nothing changes
 * until that function runs, so this also tells which moves are possible.
 */
export function move(
  s: ShootoutState,
  player: PlayerId,
  intent: Intent,
): Refusal | (() => void) {
  if (s.won !== null) return 'over';
  if (intent.type === 'heal') return heal(s, player, intent);
  const step = s.steps.at(-1);
  if (step === undefined || step.player !== player) return 'not_now';
  switch (intent.type) {
    case 'play':
      return play(s, step, intent);
    case 'end':
      return step.t === 'play' ? () => void s.steps.pop() : 'not_now';
    case 'keep-playing':
      return step.t === 'discard' && step.begun !== true
        ? () => void s.steps.push({ t: 'play', player })
        : 'not_now';
    case 'discard':
      return discard(s, step, intent);
    case 'answer':
      return answer(s, step, intent);
    case 'barrel':
      return barrel(s, step);
    case 'give-in':
      return giveIn(s, step);
    case 'draw':
      return draw(s, step, intent);
    case 'pick':
      return pick(s, step, intent);
    case 'take':
      return take(s, step, intent);
    case 'use':
      return use(s, step, intent);
    case 'ability':
      return ability(s, step, intent);
    case 'borrow':
      return borrow(s, step, intent);
  }
}

const holds = (s: ShootoutState, player: PlayerId, card: CardId) =>
  person(s, player).hand.includes(card);

/** Moves a card from a player's hand to the discard pile. */
function throwAway(s: ShootoutState, player: PlayerId, card: CardId): void {
  pull(person(s, player).hand, card);
  s.discard.push(card);
}

/** Why the other card discarded with this one won't do, if it won't. */
function payment(
  s: ShootoutState,
  player: PlayerId,
  card: CardId,
  pay: CardId | undefined,
) {
  const needed = cards[kindOf(card)].pays === true;
  if (pay === undefined) return needed ? 'no_pay' : null;
  if (!needed) return 'needless_pay';
  if (pay === card) return 'no_pay';
  return holds(s, player, pay) ? null : 'not_in_hand';
}

function play(s: ShootoutState, step: Step, intent: Of<'play'>) {
  const { player } = step;
  const { card, target, pay } = intent;
  if (step.t !== 'play') return 'not_now';
  if (!holds(s, player, card)) return 'not_in_hand';
  const paid = payment(s, player, card, pay);
  if (paid !== null) return paid;
  const act = aimed(s, player, intent);
  if (typeof act === 'string') return act;
  return () => {
    log(s, 'plays', player, { card, ...(target === undefined ? {} : { target }) });
    if (pay !== undefined) {
      throwAway(s, player, pay);
      log(s, 'discards', player, { card: pay });
    }
    if (cards[kindOf(card)].stays) pull(person(s, player).hand, card);
    else throwAway(s, player, card);
    act();
  };
}

function discard(s: ShootoutState, step: Step, { cards: chosen }: Of<'discard'>) {
  if (step.t !== 'discard') return 'not_now';
  const { hand } = person(s, step.player);
  const each = new Set(chosen);
  if (each.size === 0 || each.size < chosen.length) return 'not_in_hand';
  if (!chosen.every((card) => holds(s, step.player, card))) return 'not_in_hand';
  if (chosen.length > hand.length - handLimit(s, step.player)) return 'too_many';
  return () => {
    step.begun = true;
    for (const card of chosen) {
      throwAway(s, step.player, card);
      log(s, 'discards', step.player, { card });
    }
  };
}

/** Whether a card answers what its player is being asked. */
function fits(s: ShootoutState, step: Step, card: CardId): boolean {
  switch (step.t) {
    case 'dodge':
      return countsAs(s, step.player, card, 'dodge');
    case 'ambush':
    case 'duel':
      return countsAs(s, step.player, card, 'shot');
    case 'last-chance':
      // Nobody is left to buy a round once there are only two.
      return kindOf(card) === 'beer' && standing(s).length > 2;
    default:
      return false;
  }
}

const ANSWERABLE: readonly Step['t'][] = ['dodge', 'ambush', 'duel', 'last-chance'];

function answer(s: ShootoutState, step: Step, { card }: Of<'answer'>) {
  const { player } = step;
  if (!ANSWERABLE.includes(step.t)) return 'not_now';
  if (!holds(s, player, card)) return 'not_in_hand';
  if (!fits(s, step, card)) return 'wrong_card';
  return () => {
    throwAway(s, player, card);
    if (step.t === 'dodge') {
      dodged(s, { card });
      if (kindOf(card) === 'sidestep') deal(s, player, 1);
      offTurn(s, player);
      return;
    }
    const at = step.t === 'duel' ? { target: step.against } : {};
    log(s, 'answers', player, { card, ...at });
    if (step.t === 'last-chance') {
      drink(s, player);
    } else {
      s.steps.pop();
      if (step.t === 'duel') {
        const { against, starter } = step;
        next(s, { t: 'duel', player: against, against: player, starter });
      }
    }
    offTurn(s, player);
  };
}

function barrel(s: ShootoutState, step: Step) {
  if (step.t !== 'dodge' || step.barrels === 0) return 'not_now';
  return () => {
    step.barrels -= 1;
    step.n = 0;
    next(s, { t: 'flip', player: step.player, why: 'barrel' });
  };
}

function giveIn(s: ShootoutState, step: Step) {
  switch (step.t) {
    case 'dodge':
    case 'ambush':
    case 'duel':
    case 'last-chance':
      return () => {
        s.steps.pop();
        unanswered(s, step);
      };
    default:
      return 'not_now';
  }
}

function draw(s: ShootoutState, step: Step, { from }: Of<'draw'>) {
  const { player } = step;
  if (step.t !== 'draw') return 'not_now';
  if (from === 'deck') {
    return () => {
      s.steps.pop();
      deal(s, player, drawCount(s, player));
    };
  }
  if (!drawChoices(s, player).includes(from)) return 'nothing_to_take';
  return () => {
    s.steps.pop();
    if (from === 'discard') {
      const card = s.discard.pop();
      if (card !== undefined) {
        person(s, player).hand.push(card);
        log(s, 'takes', player, { card });
      }
    } else {
      takeFromHand(s, player, from);
    }
    deal(s, player, 1);
  };
}

function pick(s: ShootoutState, step: Step, { card }: Of<'pick'>) {
  const choosing = ['pick', 'choose', 'put-back', 'give'] as const;
  if (!choosing.includes(step.t as (typeof choosing)[number])) return 'not_now';
  if (!('cards' in step) || !step.cards.includes(card)) return 'not_now';
  const rest = step.cards.filter((c) => c !== card);
  return () => {
    s.steps.pop();
    if (step.t === 'give') {
      give(s, step, card);
    } else if (step.t === 'pick') {
      handOut(s, step, card);
    } else if (step.t === 'choose') {
      settle(s, step.player, step.why, [card, ...rest]);
    } else {
      s.deck.unshift(card);
      person(s, step.player).hand.push(...rest);
      log(s, 'draws', step.player, { count: rest.length });
    }
  };
}

/** Moves a card from a player's table to the discard pile. */
function throwAwayLaid(s: ShootoutState, player: PlayerId, card: CardId): void {
  pull(person(s, player).table, card);
  s.discard.push(card);
}

function use(s: ShootoutState, step: Step, intent: Of<'use'>) {
  const { player } = step;
  const { card, target } = intent;
  if (!person(s, player).table.includes(card)) return 'not_on_table';
  const when = cards[kindOf(card)].use;
  if (when === undefined) return 'not_now';
  if (s.turn.laid.includes(card)) return 'settling';
  if (quiet(s, player)) return 'quiet';
  if (step.t === 'dodge') {
    if (when !== 'any') return 'wrong_card';
    if (target !== undefined || intent.take !== undefined) return 'needless_target';
    return () => {
      throwAwayLaid(s, player, card);
      dodged(s, { card, laid: true });
      if (kindOf(card) === 'bible') deal(s, player, 1);
      offTurn(s, player);
    };
  }
  if (step.t !== 'play') return 'not_now';
  const act = aimedUse(s, player, intent);
  if (typeof act === 'string') return act;
  return () => {
    log(s, 'uses', player, { card, ...(target === undefined ? {} : { target }) });
    throwAwayLaid(s, player, card);
    act();
  };
}

function take(s: ShootoutState, step: Step, { from, card }: Of<'take'>) {
  switch (step.t) {
    case 'brawl':
      if (from !== step.target) return 'not_now';
      if (!losable(s, from).includes(card)) return 'nothing_to_take';
      return () => {
        s.steps.pop();
        lose(s, step.player, from, card);
      };
    case 'inherit':
      if (from !== step.from) return 'not_now';
      if (!losable(s, from).includes(card)) return 'nothing_to_take';
      return () => {
        s.steps.pop();
        inherit(s, step, card);
      };
    case 'draw': {
      const there = tableTakes(s, step.player).some(
        (t) => t.from === from && t.card === card,
      );
      if (card === 'hand' || !there) return 'nothing_to_take';
      return () => {
        s.steps.pop();
        removeFrom(s, from, card);
        person(s, step.player).hand.push(card);
        log(s, 'takes', step.player, { target: from, card });
      };
    }
    default:
      return 'not_now';
  }
}

function borrow(s: ShootoutState, step: Step, { character }: Of<'borrow'>) {
  if (step.t !== 'borrow' || !borrowable(s, step.player).includes(character))
    return 'not_now';
  return () => {
    s.steps.pop();
    lend(s, step.player, character);
  };
}

function ability(
  s: ShootoutState,
  step: Step,
  { cards: paid = [], target }: Of<'ability'>,
) {
  const { player } = step;
  const which = activeOf(s, player);
  if (step.t !== 'play' || which === undefined) return 'not_now';
  if (s.turn.used >= timesPerTurn(which)) return 'used_up';
  if (new Set(paid).size < paid.length || !paid.every((c) => holds(s, player, c))) {
    return 'not_in_hand';
  }
  const [card] = paid;
  const spend = (also: () => void) => () => {
    s.turn.used += 1;
    for (const c of paid) throwAway(s, player, c);
    also();
  };
  if (which === 'two-for-shot') {
    if (paid.length !== 2) return 'no_pay';
    if (target === undefined || !others(s, player).includes(target)) return 'no_target';
    if (!inReach(s, player, target)) return 'out_of_reach';
    if (!paid.some((c) => touches(s, player, c, target))) return 'unaffected';
    return spend(() => {
      log(s, 'shoots', player, { target, count: 2 });
      next(s, shotAt(s, target, player, 1));
    });
  }
  if (target !== undefined) return 'needless_target';
  switch (which) {
    case 'life-for-cards':
      if (paid.length > 0) return 'needless_pay';
      if (person(s, player).lives <= 1) return 'last_life';
      return spend(() => {
        person(s, player).lives -= 1;
        log(s, 'trades', player);
        deal(s, player, 2);
      });
    case 'green-for-cards': {
      if (card === undefined || paid.length > 1) return 'no_pay';
      const { stays, use } = cards[kindOf(card)];
      if (!stays || use !== undefined) return 'wrong_card';
      return spend(() => {
        log(s, 'trades', player, { card });
        deal(s, player, 2);
      });
    }
    case 'any-store':
      if (card === undefined || paid.length > 1) return 'no_pay';
      return spend(() => {
        log(s, 'stores', player, { card });
        openStore(s, player);
      });
  }
}

function heal(s: ShootoutState, player: PlayerId, { cards: paid }: Of<'heal'>) {
  if (!is(s, player, 'heal') || person(s, player).out) return 'not_now';
  // Between cards, or while it's up to them anyway.
  if (!isCalm(s) && s.steps.at(-1)?.player !== player) return 'not_now';
  const { lives, maxLives } = person(s, player);
  if (lives >= maxLives) return 'healthy';
  const [one, two] = paid;
  if (one === two || !holds(s, player, one) || !holds(s, player, two))
    return 'not_in_hand';
  return () => {
    for (const card of paid) throwAway(s, player, card);
    log(s, 'heals', player, { count: 2 });
    gain(s, player);
  };
}
