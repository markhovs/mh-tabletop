import type { PlayerId } from '@mh-tabletop/platform';

import { drawCount, flipsOf, handLimit, hasOnTable, is, shieldsOf } from './abilities';
import { faceOf, kindOf, takeFromDeck } from './deck';
import { consoled, deal, goOut, losable, lose } from './hits';
import { log } from './log';
import { next, others, person, pull, standing } from './state';
import type { CardId, Flip, ShootoutState, Step } from './types';

/** The steps of a player's own turn, between which nothing is left to settle. */
const TURN: ReadonlySet<Step['t']> = new Set([
  'begin',
  'draw',
  'put-back',
  'play',
  'discard',
]);

/** Whether no card is waiting for an answer. */
export const isCalm = (s: ShootoutState): boolean => {
  const step = s.steps.at(-1);
  return step === undefined || TURN.has(step.t);
};

/** Lets everything happen that happens by itself, until a player has to decide. */
export function run(s: ShootoutState): void {
  while (s.won === null) {
    if (isCalm(s)) refillHands(s);
    const step = s.steps.pop();
    if (step === undefined) {
      const [player] = others(s, s.turn.player);
      if (player === undefined) throw new Error('nobody left to play');
      s.steps.push({ t: 'begin', player });
      continue;
    }
    if (isAsking(s, step)) {
      // A new question whenever another came in between.
      if (step.n !== s.waits) {
        s.waits += 1;
        step.n = s.waits;
      }
      s.steps.push(step);
      return;
    }
    happen(s, step);
  }
}

function refillHands(s: ShootoutState): void {
  for (const id of standing(s)) {
    if (is(s, id, 'last-card') && person(s, id).hand.length === 0) deal(s, id, 1);
  }
}

/** Whether beer, or an ability, could still bring them back from a deadly hit. */
function hasLastChance(s: ShootoutState, id: PlayerId): boolean {
  const { hand } = person(s, id);
  return (
    (standing(s).length > 2 && hand.length > 0) || (is(s, id, 'heal') && hand.length > 1)
  );
}

/** Other players the first card of a turn could come from. */
const handsToDrawFrom = (s: ShootoutState, id: PlayerId) =>
  others(s, id).filter((other) => person(s, other).hand.length > 0);

/** Where a player may take the first card of their turn, if it needn't be the deck. */
export function drawChoices(s: ShootoutState, id: PlayerId): (PlayerId | 'discard')[] {
  if (is(s, id, 'first-from-hand')) return handsToDrawFrom(s, id);
  if (is(s, id, 'first-from-discard') && s.discard.length > 0) return ['discard'];
  return [];
}

/**
 * Whether a step waits for its player. It never depends on which cards they
 * hold, only on how many, as everyone can see when the table waits.
 */
function isAsking(s: ShootoutState, step: Step): boolean {
  const { hand, lives } = person(s, step.player);
  switch (step.t) {
    case 'play':
    case 'choose':
    case 'put-back':
      return true;
    case 'draw':
      return drawChoices(s, step.player).length > 0;
    case 'discard':
      return hand.length > handLimit(s, step.player);
    case 'dodge':
      return hand.length > 0 || step.barrels > 0 || shieldsOf(s, step.player).length > 0;
    case 'ambush':
    case 'duel':
      return hand.length > 0;
    case 'pick':
      return step.cards.length > 1;
    case 'brawl':
      return losable(s, step.target).length > 1;
    case 'last-chance':
      return lives <= 0 && hasLastChance(s, step.player);
    case 'begin':
    case 'flip':
    case 'hurt':
    case 'out':
      return false;
  }
}

/** Carries out a step nobody has to decide, or no longer can. */
function happen(s: ShootoutState, step: Step): void {
  const { player } = step;
  const p = person(s, player);
  switch (step.t) {
    case 'begin': {
      s.turn = { player, number: s.turn.number + 1, shots: 0, laid: [] };
      log(s, 'turn', player);
      const flips = (['dynamite', 'jail'] as const).filter((k) =>
        hasOnTable(s, player, k),
      );
      next(
        s,
        ...flips.map((why): Step => ({ t: 'flip', player, why })),
        { t: 'draw', player },
        { t: 'play', player },
        { t: 'discard', player },
      );
      return;
    }
    case 'flip': {
      const flipped = takeFromDeck(s, flipsOf(s, player));
      if (flipped.length > 1) {
        next(s, { t: 'choose', player, why: step.why, cards: flipped });
      } else {
        settle(s, player, step.why, flipped);
      }
      return;
    }
    case 'draw':
      drawTurnCards(s, player);
      return;
    case 'dodge':
    case 'ambush':
    case 'duel':
      unanswered(s, step);
      return;
    case 'pick':
      for (const card of step.cards) handOut(s, step, card);
      return;
    case 'brawl': {
      const [only] = losable(s, step.target);
      if (only !== undefined) lose(s, player, step.target, only);
      return;
    }
    case 'hurt':
      p.lives -= step.lives;
      log(s, 'loses', player, { count: step.lives });
      if (p.lives > 0) consoled(s, player, step.lives, step.by);
      else next(s, { t: 'last-chance', player, lost: step.lives, by: step.by });
      return;
    case 'last-chance':
      if (p.lives > 0) consoled(s, player, step.lost, step.by);
      else unanswered(s, step);
      return;
    case 'out':
      goOut(s, player, step.by);
      return;
    case 'discard':
      // Few enough cards: the turn is over.
      return;
    case 'play':
    case 'choose':
    case 'put-back':
      throw new Error(`${step.t} needs an answer`);
  }
}

/** What comes of a question its player can't or won't answer. */
export function unanswered(
  s: ShootoutState,
  step: Extract<Step, { t: 'dodge' | 'ambush' | 'duel' | 'last-chance' }>,
): void {
  const { player } = step;
  if (step.t === 'last-chance') {
    next(s, { t: 'out', player, by: step.by });
  } else if (step.t !== 'duel') {
    next(s, { t: 'hurt', player, lives: 1, by: step.by });
  } else {
    // Whoever loses a duel they began has only themselves to blame.
    const by = step.starter === player ? null : step.starter;
    next(s, { t: 'hurt', player, lives: 1, by });
  }
}

/** Gives a card from the store to whoever is choosing, and asks the next. */
export function handOut(
  s: ShootoutState,
  step: Extract<Step, { t: 'pick' }>,
  card: CardId,
): void {
  person(s, step.player).hand.push(card);
  log(s, 'picks', step.player, { card });
  const [player, ...rest] = step.next;
  if (player === undefined) return;
  next(s, {
    t: 'pick',
    player,
    cards: step.cards.filter((c) => c !== card),
    next: rest,
  });
}

/** Deals the two cards of a turn, the way their character does. */
function drawTurnCards(s: ShootoutState, player: PlayerId): void {
  if (is(s, player, 'best-of-three')) {
    const top = takeFromDeck(s, 3);
    if (top.length === 3) next(s, { t: 'put-back', player, cards: top });
    else person(s, player).hand.push(...top);
    return;
  }
  const [, second] = deal(s, player, drawCount(s, player));
  if (is(s, player, 'red-second') && second !== undefined) {
    log(s, 'shows', player, { card: second });
    if (isRed(second)) deal(s, player, 1);
  }
}

const isRed = (card: CardId) => ['♥', '♦'].includes(faceOf(card).suit);
const isHeart = (card: CardId) => faceOf(card).suit === '♥';
const explodes = (card: CardId) => {
  const { value, suit } = faceOf(card);
  return suit === '♠' && Number(value) >= 2 && Number(value) <= 9;
};

/** What the flipped cards bring, the first of which counts. All of them are discarded. */
export function settle(
  s: ShootoutState,
  player: PlayerId,
  why: Flip,
  [card, ...rest]: CardId[],
): void {
  s.discard.push(...rest);
  if (card !== undefined) {
    s.discard.push(card);
    log(s, 'flips', player, { card });
  }
  const heart = card !== undefined && isHeart(card);
  if (why === 'barrel') {
    if (heart) {
      dodged(s);
    }
    return;
  }
  const { table } = person(s, player);
  const found = table.find((c) => kindOf(c) === why);
  if (found === undefined) return;
  if (why === 'jail') {
    pull(table, found);
    s.discard.push(found);
    log(s, heart ? 'free' : 'locked', player);
    if (!heart) s.steps = [];
    return;
  }
  if (card !== undefined && explodes(card)) {
    pull(table, found);
    s.discard.push(found);
    log(s, 'explodes', player);
    next(s, { t: 'hurt', player, lives: 3, by: null });
    return;
  }
  const to = others(s, player).find((id) => !hasOnTable(s, id, why));
  if (to === undefined) return;
  pull(table, found);
  person(s, to).table.push(found);
  log(s, 'passes', player, { target: to });
}

/** One dodge less to go for whoever is being shot at, with a card or without. */
export function dodged(s: ShootoutState, card?: CardId): void {
  const step = s.steps.at(-1);
  if (step?.t !== 'dodge') throw new Error('nobody is being shot at');
  const { player, by } = step;
  log(s, 'dodges', player, { target: by, ...(card === undefined ? {} : { card }) });
  step.needs -= 1;
  // The next dodge gets its own time.
  step.n = 0;
  if (step.needs === 0) s.steps.pop();
}
