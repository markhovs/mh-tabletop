import type { PlayerId } from '@mh-tabletop/platform';

import { flipsOf, handLimit, hasOnTable, is, shieldsOf } from './abilities';
import { faceOf, kindOf, takeFromDeck } from './deck';
import { drawChoices, drawTurnCards, drew, mayDrink, tableTakes } from './drawing';
import { isGreen, onTurn, rules, suitOf } from './events';
import { consoled, deal, goOut, inherit, losable, lose, payOwed, shotAt } from './hits';
import { log } from './log';
import { needy, openingOf, passTurn } from './rounds';
import { next, others, person, pull, standing } from './state';
import type { CardId, CharacterId, Flip, ShootoutState, Step } from './types';

/** The steps of a player's own turn, between which nothing is left to settle. */
const TURN: ReadonlySet<Step['t']> = new Set([
  'begin',
  'become',
  'give-life',
  'prepare',
  'draw',
  'guess',
  'swap',
  'suit',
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
    forgetShown(s);
    const step = s.steps.pop();
    if (step === undefined) {
      passTurn(s);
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

/** Once the card a player showed has left their hand, there is none they have to play. */
function forgetShown(s: ShootoutState): void {
  const { must, player } = s.turn;
  if (must !== undefined && !person(s, player).hand.includes(must)) delete s.turn.must;
}

function refillHands(s: ShootoutState): void {
  for (const id of standing(s)) {
    if (is(s, id, 'last-card') && person(s, id).hand.length === 0) deal(s, id, 1);
  }
}

/** Whether beer, or an ability, could still bring them back from a deadly hit. */
function hasLastChance(s: ShootoutState, id: PlayerId): boolean {
  const { hand } = person(s, id);
  const beer = standing(s).length > 2 && !rules(s, 'preacher');
  return (beer && hand.length > 0) || (is(s, id, 'heal') && hand.length > 1);
}

/**
 * Whether a step waits for its player. It never depends on which cards they
 * hold, only on how many, as everyone can see when the table waits.
 */
function isAsking(s: ShootoutState, step: Step): boolean {
  const { hand, lives, spare } = person(s, step.player);
  switch (step.t) {
    case 'play':
    case 'choose':
    case 'put-back':
    case 'suit':
      return true;
    case 'draw':
      return (
        drawChoices(s, step.player).length + tableTakes(s, step.player).length > 0 ||
        mayDrink(s, step.player)
      );
    case 'guess':
      return s.deck.length > 0;
    case 'swap':
      return hand.length > 0;
    case 'become':
      return spare !== undefined;
    case 'give-life':
      return needy(s, step.player).length > 0;
    case 'shed':
      return greenOf(s, step.player).length > 1;
    case 'borrow':
      return borrowable(s, step.player).length > 1;
    case 'give':
      return step.to.length > 0 && step.cards.length > 1;
    case 'inherit':
      return losable(s, step.from).length > 1;
    case 'discard':
      // With no lives everything goes, and there is nothing to choose.
      return hand.length > handLimit(s, step.player) && handLimit(s, step.player) > 0;
    case 'dodge':
      return hand.length > 0 || step.barrels > 0 || shieldsOf(s, step.player).length > 0;
    case 'ambush':
      return hand.length > 0;
    case 'duel':
      // Nobody can shoot back on their own turn then, and everyone knows.
      return hand.length > 0 && !(rules(s, 'sermon') && onTurn(s, step.player));
    case 'pick':
      return step.cards.length > 1;
    case 'brawl':
      return losable(s, step.target).length > 1;
    case 'last-chance':
      return lives <= 0 && hasLastChance(s, step.player);
    case 'begin':
    case 'prepare':
    case 'flip':
    case 'hurt':
    case 'out':
    case 'fade':
      return false;
  }
}

/** Carries out a step nobody has to decide, or no longer can. */
function happen(s: ShootoutState, step: Step): void {
  const { player } = step;
  const p = person(s, player);
  switch (step.t) {
    case 'begin': {
      const { extra } = step;
      s.turn = {
        player,
        number: s.turn.number + 1,
        shots: 0,
        laid: [],
        used: 0,
        ...(extra === undefined ? {} : { extra }),
      };
      log(s, 'turn', player);
      next(s, ...openingOf(s, player), { t: 'prepare', player });
      return;
    }
    case 'prepare': {
      // A borrowed ability lasts until its borrower's next turn, which starts with a new one.
      const borrows = p.character === 'borrow';
      if (borrows) delete p.borrowed;
      const flips = (['dynamite', 'jail'] as const).filter(
        (k) => hasOnTable(s, player, k) && !(k === 'dynamite' && rules(s, 'lasso')),
      );
      next(
        s,
        ...(borrows && !rules(s, 'hangover') ? [{ t: 'borrow', player } as const] : []),
        ...flips.map((why): Step => ({ t: 'flip', player, why })),
        rules(s, 'red-or-black')
          ? { t: 'guess', player, right: 0 }
          : { t: 'draw', player },
        ...(rules(s, 'fresh-horses') ? [{ t: 'swap', player } as const] : []),
        ...(rules(s, 'handcuffs') ? [{ t: 'suit', player } as const] : []),
        { t: 'play', player },
        { t: 'discard', player },
        ...(rules(s, 'unfinished') && s.turn.extra !== true
          ? [{ t: 'flip', player, why: 'again' } as const]
          : []),
        ...(p.ghost === true ? [{ t: 'fade', player } as const] : []),
      );
      return;
    }
    case 'flip': {
      const flipped = takeFromDeck(s, flipsOf(s, player));
      // What a jail's card says changes nothing while cards on the table are still.
      if (flipped.length > 1 && !(step.why === 'jail' && rules(s, 'lasso'))) {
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
        drew(s, player, step.cards);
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
    case 'shed': {
      const [only] = greenOf(s, player);
      if (only !== undefined) shed(s, player, only);
      return;
    }
    case 'hurt':
      if (p.ghost === true) {
        // They have no lives to lose but those they gained, and can't go out.
        const lost = Math.min(step.lives, p.lives);
        if (lost === 0) return;
        p.lives -= lost;
        log(s, 'loses', player, { count: lost });
        consoled(s, player, lost, step.by);
        return;
      }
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
    case 'fade':
      goOut(s, player, null);
      return;
    case 'discard':
      // Few enough cards: the turn is over.
      if (p.hand.length <= handLimit(s, player)) return;
      for (const card of p.hand) log(s, 'discards', player, { card });
      s.discard.push(...p.hand);
      p.hand = [];
      return;
    case 'guess':
    case 'swap':
    case 'become':
    case 'give-life':
      // Nothing to offer.
      return;
    case 'play':
    case 'suit':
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
  } else if (step.t === 'dodge' && step.at !== undefined && step.by !== null) {
    lose(s, step.by, player, step.at);
  } else if (step.t === 'dodge' && step.flinch === true) {
    next(s, { t: 'hurt', player, lives: 2, by: null });
  } else if (step.t !== 'duel') {
    next(s, { t: 'hurt', player, lives: 1, by: step.by });
  } else {
    // The card that did it counts: whoever loses a duel they began fell by their own.
    const by = step.starter === player ? null : step.starter;
    next(s, { t: 'hurt', player, lives: 1, by });
  }
}

/** The green cards in front of a player. */
export const greenOf = (s: ShootoutState, id: PlayerId): CardId[] =>
  person(s, id).table.filter(isGreen);

/** Discards one of the cards in front of a player. */
export function shed(s: ShootoutState, id: PlayerId, card: CardId): void {
  pull(person(s, id).table, card);
  s.discard.push(card);
  log(s, 'discards', id, { card, laid: true });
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

const explodes = (s: ShootoutState, card: CardId) => {
  const value = Number(faceOf(card).value);
  return suitOf(s, card) === '♠' && value >= 2 && value <= 9;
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
  const heart = card !== undefined && suitOf(s, card) === '♥';
  if (why === 'barrel') {
    if (heart) {
      dodged(s);
    }
    return;
  }
  if (why === 'again') {
    if (heart) {
      log(s, 'again', player);
      next(s, { t: 'begin', player, extra: true });
    }
    return;
  }
  if (rules(s, 'lasso')) return;
  const { table } = person(s, player);
  const found = table.find((c) => kindOf(c) === why);
  if (found === undefined) return;
  if (why === 'jail') {
    pull(table, found);
    s.discard.push(found);
    log(s, heart ? 'free' : 'locked', player, { card: found });
    if (!heart) s.steps = [];
    return;
  }
  if (card !== undefined && explodes(s, card)) {
    pull(table, found);
    s.discard.push(found);
    log(s, 'explodes', player, { card: found });
    next(s, { t: 'hurt', player, lives: 3, by: null });
    return;
  }
  const to = others(s, player).find((id) => !hasOnTable(s, id, why));
  if (to === undefined) return;
  pull(table, found);
  person(s, to).table.push(found);
  log(s, 'passes', player, { target: to });
}

/** One dodge less to go for whoever is being shot at: with a card from their hand, one that was `laid`, or none. */
export function dodged(s: ShootoutState, by: { card?: CardId; laid?: true } = {}): void {
  const step = s.steps.at(-1);
  if (step?.t !== 'dodge') throw new Error('nobody is being shot at');
  const { player, by: target } = step;
  log(s, 'dodges', player, { ...(target === null ? {} : { target }), ...by });
  step.needs -= 1;
  // The next dodge gets its own time.
  step.n = 0;
  if (step.needs > 0) return;
  s.steps.pop();
  if (step.flinch !== true) return;
  // It goes round until someone doesn't.
  const [after = player] = others(s, player);
  next(s, { ...shotAt(s, after, null, 1), flinch: true });
}
