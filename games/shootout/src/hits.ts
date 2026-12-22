import type { PlayerId } from '@mh-tabletop/platform';

import { barrelsOf, beerLives, is } from './abilities';
import { chance, takeFromDeck } from './deck';
import { onTurn } from './events';
import { log } from './log';
import { HUNTS, next, others, person, pull, standing, threeWay } from './state';
import type { CardId, Role, ShootoutState, Side, Step } from './types';

/** A shot at `player`, by nobody if an event fires it. */
export const shotAt = (
  s: ShootoutState,
  player: PlayerId,
  by: PlayerId | null,
  needs: number,
) => ({ t: 'dodge', player, by, needs, barrels: barrelsOf(s, player) }) satisfies Step;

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

/** What a player could be made to lose: a card from the hand, unseen, or one on the table. */
export function losable(s: ShootoutState, id: PlayerId): (CardId | 'hand')[] {
  const { hand, table } = person(s, id);
  return [...(hand.length > 0 ? (['hand'] as const) : []), ...table];
}

/** `by` makes `id` discard a card: the one named on their table, or one from their hand. */
export function lose(
  s: ShootoutState,
  by: PlayerId,
  id: PlayerId,
  card: CardId | 'hand',
): void {
  const lost = removeFrom(s, id, card);
  if (lost === undefined) return;
  s.discard.push(lost);
  log(s, 'drops', by, { target: id, card: lost });
}

/** A card a player gave up of their own accord: some draw for it, when it isn't their turn. */
export function offTurn(s: ShootoutState, id: PlayerId): void {
  if (!is(s, id, 'draw-off-turn') || onTurn(s, id)) return;
  const p = person(s, id);
  // In a duel, the cards come once it is over.
  if (s.steps.some((step) => step.t === 'duel')) p.owed = (p.owed ?? 0) + 1;
  else deal(s, id, 1);
}

/** What has to be settled before cards owed for a duel are dealt: the duel, and the life it cost. */
const SETTLING: ReadonlySet<Step['t']> = new Set(['duel', 'hurt', 'last-chance']);

/** Deals the cards owed to anyone whose duel is over, and the life it cost settled. */
export function payOwed(s: ShootoutState): void {
  if (s.steps.some((step) => SETTLING.has(step.t))) return;
  for (const id of s.players) {
    const p = person(s, id);
    const owed = p.owed ?? 0;
    delete p.owed;
    if (owed > 0 && !p.out) deal(s, id, owed);
  }
}

/** One heir takes a card the fallen left behind, and the other the next, until none is left. */
export function inherit(
  s: ShootoutState,
  { player, from, next: other, forfeits }: Extract<Step, { t: 'inherit' }>,
  card: CardId | 'hand',
): void {
  if (card === 'hand') {
    takeFromHand(s, player, from);
  } else if (removeFrom(s, from, card) !== undefined) {
    person(s, player).hand.push(card);
    log(s, 'takes', player, { target: from, card });
  }
  if (player === forfeits) {
    // It goes the way of everything else he had.
    const taken = person(s, player).hand.pop();
    if (taken !== undefined) {
      s.discard.push(taken);
      log(s, 'discards', player, { card: taken });
    }
  }
  if (losable(s, from).length > 0) {
    next(s, {
      t: 'inherit',
      player: other,
      from,
      next: player,
      ...(forfeits === undefined ? {} : { forfeits }),
    });
  }
}

/** Moves a card from someone's hand to `to`'s, unseen. */
export function takeFromHand(
  s: ShootoutState,
  to: PlayerId,
  from: PlayerId,
): CardId | undefined {
  const card = removeFrom(s, from, 'hand');
  if (card === undefined) return undefined;
  person(s, to).hand.push(card);
  log(s, 'takes', to, { target: from });
  return card;
}

/** Gives a player a life, up to as many as they started with. */
export function gain(s: ShootoutState, id: PlayerId): void {
  const p = person(s, id);
  if (p.lives >= p.maxLives) return;
  p.lives += 1;
  log(s, 'gains', id, { count: 1 });
}

/** What a beer does for its player, if more than two are in the game. */
export function drink(s: ShootoutState, id: PlayerId): void {
  if (standing(s).length <= 2) return;
  for (let i = 0; i < beerLives(s, id); i++) gain(s, id);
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

/** Takes a player out of the game, also a ghost once more, with everything that follows from it. */
export function goOut(s: ShootoutState, id: PlayerId, by: PlayerId | null): void {
  const p = person(s, id);
  p.out = true;
  p.lives = 0;
  if (!s.fell.includes(id)) s.fell.push(id);
  if (p.ghost === true) {
    delete p.ghost;
    log(s, 'fades', id);
  } else {
    log(s, 'out', id, by === null ? {} : { target: by });
  }
  // Nothing is asked of them any more, nor taken from them in a brawl.
  s.steps = s.steps.filter(
    (step) => step.player !== id && !(step.t === 'brawl' && step.target === id),
  );

  // Two who take the fallen's cards share them, from the first clockwise.
  const [heir, second] = others(s, id).filter((other) => is(s, other, 'take-the-fallen'));
  s.won = threeWay(s) ? lastOfThree(s, id, by) : winner(s);
  const shared = s.won === null && heir !== undefined && second !== undefined;
  if (!shared) {
    const left = [...p.table, ...p.hand];
    p.table = [];
    p.hand = [];
    if (heir === undefined) {
      s.discard.push(...left);
    } else if (left.length > 0) {
      person(s, heir).hand.push(...left);
      log(s, 'takes', heir, { target: id, count: left.length });
    }
  }
  if (s.won !== null) {
    s.steps = [];
    return;
  }
  if (shared && losable(s, id).length > 0) {
    // A sheriff who put out his own deputy keeps nothing of theirs.
    const punished =
      p.role === 'deputy' && by !== null && person(s, by).role === 'sheriff';
    const forfeits = punished && (by === heir || by === second) ? by : null;
    next(s, {
      t: 'inherit',
      player: heir,
      from: id,
      next: second,
      ...(forfeits === null ? {} : { forfeits }),
    });
  }
  for (const other of standing(s)) {
    if (is(s, other, 'heal-on-death')) {
      gain(s, other);
      gain(s, other);
    }
    if (is(s, other, 'draw-on-death')) deal(s, other, 2);
  }
  if (by === null) return;
  // With three, every kill is rewarded.
  if (p.role === 'outlaw' || threeWay(s)) deal(s, by, 3);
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
    // Only the last one standing: with eight there are two renegades.
    return left.length === 1 && left[0] === 'renegade'
      ? { side: 'renegade', players: standing(s) }
      : wins('outlaws', 'outlaw');
  }
  return left.includes('outlaw') || left.includes('renegade')
    ? null
    : wins('law', 'sheriff', 'deputy');
}

const SIDE_OF: Record<Role, Side> = {
  sheriff: 'law',
  deputy: 'law',
  outlaw: 'outlaws',
  renegade: 'renegade',
};

/**
 * With three, putting out your own target yourself wins at once. If anyone else
 * did, the two left play to be the last one standing.
 */
function lastOfThree(
  s: ShootoutState,
  out: PlayerId,
  by: PlayerId | null,
): ShootoutState['won'] {
  const left = standing(s);
  const killer = by === null ? null : person(s, by).role;
  const target = killer === null || killer === 'sheriff' ? null : HUNTS[killer];
  const first = target === person(s, out).role ? by : null;
  const champion = left.length === 1 ? left[0] : first;
  return champion === null || champion === undefined
    ? null
    : { side: SIDE_OF[person(s, champion).role], players: [champion] };
}
