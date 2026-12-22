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
import { characters } from './content/characters';
import { kindOf, takeFromDeck } from './deck';
import { inReach } from './distance';
import {
  choose,
  dealTurn,
  drawChoices,
  mayDrink,
  pileOf,
  tableTakes,
  takeDiscard,
} from './drawing';
import { aimed, aimedUse, openStore } from './effects';
import { barred, colourOf, isGreen, rules } from './events';
import {
  consoled,
  deal,
  drink,
  gain,
  inherit,
  losable,
  lose,
  offTurn,
  removeFrom,
  shotAt,
  takeFromHand,
} from './hits';
import { log } from './log';
import { needy } from './rounds';
import { next, others, person, pull, standing } from './state';
import {
  borrowable,
  dodged,
  give,
  greenOf,
  handOut,
  isCalm,
  lend,
  settle,
  shed,
  unanswered,
} from './steps';
import type { CardId, Intent, Refusal, ShootoutState, Step } from './types';
import { waysToPlay } from './ways';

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
      if (step.t !== 'play') return 'not_now';
      return mustPlay(s, player) === null ? () => void s.steps.pop() : 'must_first';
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
    case 'pass':
      return pass(s, step);
    case 'drink':
      return drinkInstead(s, step);
    case 'give-life':
      return giveLife(s, step, intent);
    case 'become':
      return become(s, step);
    case 'guess':
      return guess(s, step, intent);
    case 'swap':
      return swap(s, step, intent);
    case 'name':
      return nameSuit(s, step, intent);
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
  const second = rules(s, 'steady-aim') && countsAs(s, player, card, 'shot');
  if (!needed && !second) return 'needless_pay';
  if (pay === card) return 'no_pay';
  if (!holds(s, player, pay)) return 'not_in_hand';
  return second && !countsAs(s, player, pay, 'shot') ? 'wrong_card' : null;
}

/** Why an event keeps a card from being played on this turn, if one does. */
function banned(s: ShootoutState, player: PlayerId, card: CardId): Refusal | null {
  const kind = kindOf(card);
  if (cards[kind].stays && rules(s, 'judge')) return 'no_laying';
  const shot = countsAs(s, player, card, 'shot');
  const as = kind === 'beer' ? 'beer' : shot ? 'shot' : 'other';
  const why = barred(s, player, card, as);
  if (why !== null) return why;
  // The card they showed goes before any other like it.
  const { must } = s.turn;
  if (must === undefined || must === card || kindOf(must) !== kind) return null;
  return mustPlay(s, player) === null ? null : 'must_first';
}

/** The card a player has to play before their turn can end, if they still can. */
export function mustPlay(s: ShootoutState, player: PlayerId): CardId | null {
  const { must } = s.turn;
  if (must === undefined || !holds(s, player, must)) return null;
  const can = waysToPlay(s, player, must).some(
    (way) => typeof move(s, player, way) === 'function',
  );
  return can ? must : null;
}

function play(s: ShootoutState, step: Step, intent: Of<'play'>) {
  const { player } = step;
  const { card, target, pay } = intent;
  if (step.t !== 'play') return 'not_now';
  if (!holds(s, player, card)) return 'not_in_hand';
  const why = banned(s, player, card);
  if (why !== null) return why;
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
    if (rules(s, 'old-mine')) {
      for (const card of chosen) {
        pull(hand, card);
        s.deck.unshift(card);
      }
      log(s, 'stows', step.player, { count: chosen.length });
      return;
    }
    for (const card of chosen) {
      throwAway(s, step.player, card);
      log(s, 'discards', step.player, { card });
    }
  };
}

/** Whether a card answers what its player is being asked, unless an event keeps it from that. */
function suits(s: ShootoutState, step: Step, card: CardId): boolean {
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

const ANSWERABLE = {
  dodge: 'other',
  ambush: 'shot',
  duel: 'shot',
  'last-chance': 'beer',
} as const;
const isAnswerable = (t: Step['t']): t is keyof typeof ANSWERABLE =>
  Object.hasOwn(ANSWERABLE, t);

/** Why a card doesn't answer what its player is being asked, or `null` if it does. */
export function misfit(s: ShootoutState, step: Step, card: CardId): Refusal | null {
  if (!isAnswerable(step.t)) return 'not_now';
  if (!suits(s, step, card)) return 'wrong_card';
  return barred(s, step.player, card, ANSWERABLE[step.t]);
}

function answer(s: ShootoutState, step: Step, { card }: Of<'answer'>) {
  const { player } = step;
  if (!isAnswerable(step.t)) return 'not_now';
  if (!holds(s, player, card)) return 'not_in_hand';
  const why = misfit(s, step, card);
  if (why !== null) return why;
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
  const count = drawCount(s, player);
  if (from === pileOf(s)) {
    return () => {
      s.steps.pop();
      dealTurn(s, player, count);
    };
  }
  if (!drawChoices(s, player).includes(from)) return 'nothing_to_take';
  return () => {
    s.steps.pop();
    let first: CardId | undefined;
    if (from === 'discard') first = takeDiscard(s, player);
    else if (from === 'deck') [first] = deal(s, player, 1);
    else first = takeFromHand(s, player, from);
    dealTurn(s, player, count - 1, first === undefined ? [] : [first]);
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
      choose(s, step.player, step, card);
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
        // Taken instead of drawing; the train's card comes after that.
        if (rules(s, 'train')) deal(s, step.player, 1);
      };
    }
    case 'shed':
      if (from !== step.player) return 'not_now';
      if (card === 'hand' || !greenOf(s, from).includes(card)) return 'nothing_to_take';
      return () => {
        s.steps.pop();
        shed(s, from, card);
      };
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
      // A ghost has no last life to keep.
      if (person(s, player).lives <= (person(s, player).ghost === true ? 0 : 1)) {
        return 'last_life';
      }
      return spend(() => {
        person(s, player).lives -= 1;
        log(s, 'trades', player);
        deal(s, player, 2);
      });
    case 'green-for-cards': {
      if (card === undefined || paid.length > 1) return 'no_pay';
      if (!isGreen(card)) return 'wrong_card';
      return spend(() => {
        log(s, 'trades', player, { card });
        deal(s, player, 2);
      });
    }
    case 'any-store': {
      if (card === undefined || paid.length > 1) return 'no_pay';
      // Unlike a card that only pays, this one is played.
      const why = barred(s, player, card, 'other');
      if (why !== null) return why;
      return spend(() => {
        log(s, 'stores', player, { card });
        openStore(s, player);
      });
    }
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

/** Says no to what an event offers. The first guess is no offer. */
function pass(s: ShootoutState, step: Step) {
  const offered =
    step.t === 'become' ||
    step.t === 'give-life' ||
    step.t === 'swap' ||
    (step.t === 'guess' && step.right > 0);
  return offered ? () => void s.steps.pop() : 'not_now';
}

function drinkInstead(s: ShootoutState, step: Step) {
  if (step.t !== 'draw' || !mayDrink(s, step.player)) return 'not_now';
  return () => {
    s.steps.pop();
    gain(s, step.player);
  };
}

function giveLife(s: ShootoutState, step: Step, { target }: Of<'give-life'>) {
  const { player } = step;
  if (step.t !== 'give-life') return 'not_now';
  if (!needy(s, player).includes(target)) return 'no_target';
  return () => {
    s.steps.pop();
    person(s, player).lives -= 1;
    log(s, 'shares', player, { target });
    gain(s, target);
    consoled(s, player, 1, null);
  };
}

function become(s: ShootoutState, step: Step) {
  const p = person(s, step.player);
  const { spare } = p;
  if (step.t !== 'become' || spare === undefined) return 'not_now';
  return () => {
    s.steps.pop();
    delete p.spare;
    delete p.borrowed;
    p.character = spare;
    p.maxLives = characters[spare].lives + (p.role === 'sheriff' ? 1 : 0);
    p.lives = 2;
    log(s, 'becomes', step.player, { character: spare });
  };
}

function guess(s: ShootoutState, step: Step, { colour }: Of<'guess'>) {
  const { player } = step;
  if (step.t !== 'guess') return 'not_now';
  return () => {
    s.steps.pop();
    const [card] = takeFromDeck(s, 1);
    if (card === undefined) return;
    const right = colourOf(s, card) === colour;
    log(s, 'guesses', player, { card, count: Number(right) });
    if (right) {
      person(s, player).hand.push(card);
      next(s, { t: 'guess', player, right: step.right + 1 });
    } else {
      s.discard.push(card);
    }
  };
}

function swap(s: ShootoutState, step: Step, { cards: chosen }: Of<'swap'>) {
  const { player } = step;
  if (step.t !== 'swap') return 'not_now';
  const all = chosen.every((card) => holds(s, player, card));
  if (chosen.length === 0 || new Set(chosen).size < chosen.length || !all) {
    return 'not_in_hand';
  }
  return () => {
    s.steps.pop();
    for (const card of chosen) {
      throwAway(s, player, card);
      log(s, 'discards', player, { card });
    }
    deal(s, player, chosen.length);
  };
}

function nameSuit(s: ShootoutState, step: Step, { suit }: Of<'name'>) {
  if (step.t !== 'suit') return 'not_now';
  return () => {
    s.steps.pop();
    s.turn.suit = suit;
    log(s, 'names', step.player, { suit });
  };
}
