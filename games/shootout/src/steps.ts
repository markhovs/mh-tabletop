import type { PlayerId } from '@mh-tabletop/platform';

import { drawCount, flipsOf, handLimit, hasOnTable, is, shieldsOf } from './abilities';
import { faceOf, kindOf, takeFromDeck } from './deck';
import { consoled, deal, goOut, inherit, losable, lose, payOwed } from './hits';
import { log } from './log';
import { next, others, person, pull, standing } from './state';
import type { CardId, CharacterId, Flip, ShootoutState, Step } from './types';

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
    payOwed(s);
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
      return drawChoices(s, step.player).length + tableTakes(s, step.player).length > 0;
    case 'borrow':
      return borrowable(s, step.player).length > 1;
    case 'give':
      return step.to.length > 0 && step.cards.length > 1;
    case 'inherit':
      return losable(s, step.from).length > 1;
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
      s.turn = { player, number: s.turn.number + 1, shots: 0, laid: [], used: 0 };
      log(s, 'turn', player);
      // A borrowed ability lasts until its borrower's next turn, which starts with a new one.
      const borrows = p.character === 'borrow';
      if (borrows) delete p.borrowed;
      const flips = (['dynamite', 'jail'] as const).filter((k) =>
        hasOnTable(s, player, k),
      );
      next(
        s,
        ...(borrows ? [{ t: 'borrow', player } as const] : []),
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
    case 'borrow': {
      const [only] = borrowable(s, player);
      if (only !== undefined) lend(s, player, only);
      return;
    }
    case 'give': {
      if (step.to.length === 0) {
        p.hand.push(...step.cards);
        return;
      }
      const [only] = step.cards;
      if (only !== undefined) give(s, step, only);
      return;
    }
    case 'inherit': {
      const [only] = losable(s, step.from);
      if (only !== undefined) inherit(s, step, only);
      return;
    }
    case 'hurt':
      p.lives -= step.lives;
      log(s, 'loses', player, { count: step.lives });
      if (p.lives > 0) consoled(s, player, step.lives, attacker(step));
      else {
        const { lives: lost, by, own } = step;
        next(s, { t: 'last-chance', player, lost, by, ...(own && { own }) });
      }
      return;
    case 'last-chance':
      if (p.lives > 0) consoled(s, player, step.lost, attacker(step));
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

/** Whose card cost someone lives; nobody's where it was their own. */
const attacker = (step: Extract<Step, { t: 'hurt' | 'last-chance' }>) =>
  step.own ? null : step.by;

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
    // The winner did it, even where the loser began the duel.
    const own = step.starter === player;
    next(s, { t: 'hurt', player, lives: 1, by: step.against, ...(own && { own }) });
  }
}

/** The abilities a borrower can choose from: those of everyone else still in the game. */
export function borrowable(s: ShootoutState, id: PlayerId): CharacterId[] {
  const theirs = others(s, id).map((other) => person(s, other).character);
  return [...new Set(theirs)].filter((character) => character !== 'borrow');
}

/** Gives a borrower an ability until their next turn. */
export function lend(s: ShootoutState, id: PlayerId, character: CharacterId): void {
  person(s, id).borrowed = character;
  const owner = others(s, id).find((other) => person(s, other).character === character);
  log(s, 'borrows', id, owner === undefined ? {} : { target: owner });
}

/** The cards someone who may take one instead of drawing could take: any that lies in front of anyone. */
export function tableTakes(
  s: ShootoutState,
  id: PlayerId,
): { from: PlayerId; card: CardId }[] {
  if (!is(s, id, 'draw-from-table')) return [];
  return standing(s).flatMap((from) =>
    person(s, from).table.map((card) => ({ from, card })),
  );
}

/** Gives one of the cards drawn to the next player who gets one. */
export function give(
  s: ShootoutState,
  step: Extract<Step, { t: 'give' }>,
  card: CardId,
): void {
  const [to, ...rest] = step.to;
  if (to !== undefined) {
    person(s, to).hand.push(card);
    log(s, 'gives', step.player, { target: to });
  }
  next(s, {
    t: 'give',
    player: step.player,
    cards: step.cards.filter((c) => c !== card),
    to: rest,
  });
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
  if (is(s, player, 'share-draw')) {
    const drawn = takeFromDeck(s, standing(s).length + 1);
    if (drawn.length > 0) log(s, 'draws', player, { count: drawn.length });
    // He keeps his two first: where too few are left, the last in turn get none.
    const to = others(s, player).slice(0, Math.max(0, drawn.length - 2));
    next(s, { t: 'give', player, cards: drawn, to });
    return;
  }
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
