/** How a player gets the cards a turn starts with. */
import type { PlayerId } from '@mh-tabletop/platform';

import { drawCount, is } from './abilities';
import { takeFromDeck } from './deck';
import { colourOf, rules } from './events';
import { deal } from './hits';
import { log } from './log';
import { next, others, person, standing } from './state';
import type { CardId, ShootoutState } from './types';

/** The pile a turn's cards come from. */
export const pileOf = (s: ShootoutState): 'deck' | 'discard' =>
  rules(s, 'old-mine') && s.discard.length > 0 ? 'discard' : 'deck';

/** Where a player may take the first card of their turn, if it needn't be the usual pile. */
export function drawChoices(
  s: ShootoutState,
  id: PlayerId,
): (PlayerId | 'deck' | 'discard')[] {
  if (is(s, id, 'first-from-hand')) {
    return others(s, id).filter((other) => person(s, other).hand.length > 0);
  }
  if (is(s, id, 'first-from-discard') && s.discard.length > 0) {
    return [pileOf(s) === 'deck' ? 'discard' : 'deck'];
  }
  return [];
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

/** Whether they may gain a life instead of drawing. */
export const mayDrink = (s: ShootoutState, id: PlayerId) =>
  rules(s, 'strong-drink') && person(s, id).lives < person(s, id).maxLives;

/** Takes up to `count` cards for a turn, off the pile they come from. */
function takeForTurn(s: ShootoutState, count: number): CardId[] {
  const found =
    pileOf(s) === 'discard'
      ? s.discard.splice(Math.max(0, s.discard.length - count)).toReversed()
      : [];
  return [...found, ...takeFromDeck(s, count - found.length)];
}

/** Takes the top card of the discard pile, for everyone to see. */
export function takeDiscard(s: ShootoutState, id: PlayerId): CardId | undefined {
  const card = s.discard.pop();
  if (card === undefined) return undefined;
  person(s, id).hand.push(card);
  log(s, 'takes', id, { card });
  return card;
}

/** Deals the rest of a turn's cards to someone who has the first of them already, or none. */
export function dealTurn(
  s: ShootoutState,
  id: PlayerId,
  count: number,
  had: readonly CardId[] = [],
): void {
  const drawn = [...had];
  let missing = count;
  while (missing > 0 && pileOf(s) === 'discard') {
    const card = takeDiscard(s, id);
    if (card !== undefined) drawn.push(card);
    missing -= 1;
  }
  if (missing > 0) drawn.push(...deal(s, id, missing));
  drew(s, id, drawn);
}

/** What the second of a turn's cards brings, for some players and under some events. */
export function drew(
  s: ShootoutState,
  id: PlayerId,
  [, second]: readonly CardId[],
): void {
  if (second === undefined) return;
  const lucky = is(s, id, 'red-second');
  const law = rules(s, 'frontier-law');
  if (lucky || law) log(s, 'shows', id, { card: second });
  if (law) s.turn.must = second;
  if (lucky && colourOf(s, second) === 'red') deal(s, id, 1);
}

/** Deals a turn's cards, the way their character does. */
export function drawTurnCards(s: ShootoutState, player: PlayerId): void {
  const count = drawCount(s, player);
  if (is(s, player, 'share-draw')) {
    const pile = pileOf(s);
    const drawn = takeForTurn(s, standing(s).length - 1 + count);
    tellDrawn(s, player, drawn.length, pile);
    // He keeps his own first: where too few are left, the last in turn get none.
    const to = others(s, player).slice(0, Math.max(0, drawn.length - count));
    next(s, { t: 'give', player, cards: drawn, to });
    return;
  }
  if (is(s, player, 'best-of-three')) {
    const pile = pileOf(s);
    const top = takeForTurn(s, 3);
    if (top.length > count) {
      next(s, { t: 'put-back', player, cards: top, keep: count });
    } else {
      keepDrawn(s, player, top, pile);
    }
    return;
  }
  dealTurn(s, player, count);
}

/** Writes down how many cards someone drew unseen, and from where. */
function tellDrawn(
  s: ShootoutState,
  player: PlayerId,
  count: number,
  pile: 'deck' | 'discard',
): void {
  if (count === 0) return;
  log(s, 'draws', player, { count, ...(pile === 'discard' && { from: pile }) });
}

/** Puts cards someone looked at in their hand. */
function keepDrawn(
  s: ShootoutState,
  player: PlayerId,
  kept: CardId[],
  pile: 'deck' | 'discard',
): void {
  person(s, player).hand.push(...kept);
  tellDrawn(s, player, kept.length, pile);
  drew(s, player, kept);
}

/** Keeps some of the cards someone looked at: `odd` is the one put back, or the only one kept. */
export function choose(
  s: ShootoutState,
  player: PlayerId,
  { cards, keep }: { cards: CardId[]; keep: number },
  odd: CardId,
): void {
  const rest = cards.filter((card) => card !== odd);
  const [kept, back] = keep === 1 ? [[odd], rest] : [rest, [odd]];
  // They go back where they came from, in the order they lay in.
  if (rules(s, 'old-mine')) s.discard.push(...back.toReversed());
  else s.deck.unshift(...back);
  keepDrawn(s, player, kept, pileOf(s));
}
