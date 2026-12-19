import type { PlayerId } from '@mh-tabletop/platform';

import { is } from './abilities';
import { chance, takeFromDeck } from './deck';
import { log } from './log';
import { person, pull, standing } from './state';
import type { CardId, ShootoutState, Side } from './types';

/** Deals `count` cards from the deck to a player. */
export function deal(s: ShootoutState, id: PlayerId, count: number): CardId[] {
  const dealt = takeFromDeck(s, count);
  person(s, id).hand.push(...dealt);
  if (dealt.length > 0) log(s, 'draws', id, { count: dealt.length });
  return dealt;
}

/** Takes a card out of someone's hand, unseen, or the one named from their table. */
export function removeFrom(
  s: ShootoutState,
  id: PlayerId,
  take: CardId | 'hand',
): CardId | undefined {
  const { hand, table } = person(s, id);
  if (take !== 'hand') return pull(table, take) ? take : undefined;
  return hand.length === 0 ? undefined : hand.splice(chance(s).int(hand.length), 1).at(0);
}

/** Moves a card from someone's hand to `to`'s, unseen. */
export function takeFromHand(s: ShootoutState, to: PlayerId, from: PlayerId): void {
  const card = removeFrom(s, from, 'hand');
  if (card === undefined) return;
  person(s, to).hand.push(card);
  log(s, 'takes', to, { target: from });
}

/** Gives a player a life, up to as many as they started with. */
export function gain(s: ShootoutState, id: PlayerId): void {
  const p = person(s, id);
  if (p.lives >= p.maxLives) return;
  p.lives += 1;
  log(s, 'gains', id, { count: 1 });
}

/** What a character gets for lives lost, once it is sure they go on. */
export function consoled(
  s: ShootoutState,
  id: PlayerId,
  lost: number,
  by: PlayerId | null,
): void {
  if (is(s, id, 'draw-when-hit')) deal(s, id, lost);
  if (is(s, id, 'take-from-attacker') && by !== null) {
    for (let i = 0; i < lost; i++) takeFromHand(s, id, by);
  }
}

/** Takes a player out of the game, with everything that follows from it. */
export function goOut(s: ShootoutState, id: PlayerId, by: PlayerId | null): void {
  const p = person(s, id);
  p.out = true;
  p.lives = 0;
  log(s, 'out', id, by === null ? {} : { target: by });
  s.steps = s.steps.filter((step) => step.player !== id);

  const left = [...p.table, ...p.hand];
  p.table = [];
  p.hand = [];
  const heir = standing(s).find((other) => is(s, other, 'take-the-fallen'));
  if (heir === undefined) {
    s.discard.push(...left);
  } else if (left.length > 0) {
    person(s, heir).hand.push(...left);
    log(s, 'takes', heir, { target: id, count: left.length });
  }

  s.won = winner(s);
  if (s.won !== null) {
    s.steps = [];
    return;
  }
  if (by === null) return;
  if (p.role === 'outlaw') deal(s, by, 3);
  const killer = person(s, by);
  if (p.role === 'deputy' && killer.role === 'sheriff') {
    s.discard.push(...killer.table, ...killer.hand);
    killer.table = [];
    killer.hand = [];
    log(s, 'punished', by);
  }
}

function winner(s: ShootoutState): ShootoutState['won'] {
  const roleOf = (id: PlayerId) => person(s, id).role;
  const left = standing(s).map(roleOf);
  const wins = (side: Side, ...roles: ReturnType<typeof roleOf>[]) => ({
    side,
    players: s.players.filter((id) => roles.includes(roleOf(id))),
  });
  if (!left.includes('sheriff')) {
    return left.length === 1 && left[0] === 'renegade'
      ? wins('renegade', 'renegade')
      : wins('outlaws', 'outlaw');
  }
  return left.includes('outlaw') || left.includes('renegade')
    ? null
    : wins('law', 'sheriff', 'deputy');
}
