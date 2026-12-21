/**
 * What a tap means, from what the rules allow right now. Nothing here knows a
 * rule itself: whatever can be done is in `view.moves`.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import type { CardId, Intent, ShootoutView } from '../types';

/** A card of someone's, or any from their hand. */
export type Take = CardId | 'hand';

/** What you are in the middle of, before it becomes a move. */
export type Focus =
  /** Holding up a card, yours or one on offer: to read, to play, or to aim. */
  | { on: 'card'; card: CardId }
  /** Choosing which of `target`'s cards your `card` is for. */
  | { on: 'take'; card: CardId; target: PlayerId; take: Take | null }
  /** Choosing the two cards to pay for a life. */
  | { on: 'heal'; cards: readonly CardId[] }
  /** Choosing the cards to discard, when you hold too many. */
  | { on: 'discard'; cards: readonly CardId[] }
  /** Looking at someone closely. */
  | { on: 'person'; id: PlayerId };

/** What comes of a tap: a move, or something else to be in the middle of. */
export type Outcome = { send: Intent } | { focus: Focus | null };

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;

const all = <T extends Intent['type']>(view: ShootoutView, type: T): Of<T>[] =>
  view.moves.filter((move): move is Of<T> => move.type === type);

/** The ways to play a card on someone. */
const aims = (view: ShootoutView, card: CardId, target?: PlayerId) =>
  all(view, 'play').filter(
    (move) =>
      move.card === card &&
      move.target !== undefined &&
      (target === undefined || move.target === target),
  );

/** What can be taken from `target` with `card`. */
const takes = (view: ShootoutView, card: CardId, target: PlayerId): Take[] =>
  aims(view, card, target).flatMap(({ take }) => (take === undefined ? [] : [take]));

/** Whether a card can be one of two that pay for a life. */
export const heals = (view: ShootoutView, card: CardId) =>
  all(view, 'heal').some(({ cards }) => cards.includes(card));

/** The move a card makes by itself, without anyone to aim it at. */
export const ownMove = (view: ShootoutView, card: CardId): Intent | null =>
  view.moves.find((move) =>
    move.type === 'discard'
      ? move.cards.length === 1 && move.cards[0] === card
      : 'card' in move &&
        move.card === card &&
        (move.type !== 'play' || move.target === undefined),
  ) ?? null;

/** How many cards you still have to discard, or 0. */
export const tooMany = ({ asking, hand, you, people }: ShootoutView): number =>
  asking?.t === 'discard' && asking.player === you
    ? hand.length - (people[you ?? '']?.lives ?? hand.length)
    : 0;

/** Cards lying open, and whether it is you who chooses one. */
export function offer(
  view: ShootoutView,
  focus: Focus | null,
): { cards: readonly Take[]; yours: boolean } | null {
  if (focus?.on === 'take') {
    return { cards: takes(view, focus.card, focus.target), yours: true };
  }
  const cards = view.private.length > 0 ? view.private : (view.asking?.open ?? []);
  return cards.length === 0 ? null : { cards, yours: all(view, 'pick').length > 0 };
}

/** `focus` as far as it still makes sense: the table may have moved on since. */
export function live(view: ShootoutView, focus: Focus | null): Focus | null {
  switch (focus?.on) {
    case 'card': {
      const there = [...view.hand, ...(offer(view, null)?.cards ?? [])];
      return there.includes(focus.card) ? focus : null;
    }
    case 'take': {
      const left = takes(view, focus.card, focus.target);
      if (left.length === 0) return null;
      return focus.take === null || left.includes(focus.take)
        ? focus
        : { ...focus, take: null };
    }
    case 'heal':
      return all(view, 'heal').length > 0 &&
        focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'discard':
      return tooMany(view) > 0 && focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'person':
      return view.people[focus.id] === undefined ? null : focus;
    default:
      return null;
  }
}

/** Whoever a tap would be a move on. */
export function targets(view: ShootoutView, focus: Focus | null): ReadonlySet<PlayerId> {
  if (focus?.on === 'card' || focus?.on === 'take') {
    return new Set(aims(view, focus.card).flatMap(({ target }) => target ?? []));
  }
  const from = all(view, 'draw').map((move) => move.from);
  return new Set(
    focus === null ? from.filter((id) => view.people[id] !== undefined) : [],
  );
}

/** The cards in your hand that are up. */
export function up(view: ShootoutView, focus: Focus | null): readonly CardId[] {
  if (focus?.on === 'card' || focus?.on === 'take') return [focus.card];
  if (focus?.on === 'heal' || focus?.on === 'discard') return focus.cards;
  return all(view, 'answer').map(({ card }) => card);
}

/** Whether a tap on a card in your hand can lead to a move. */
export const playable = (view: ShootoutView, focus: Focus | null, card: CardId) =>
  focus?.on === 'heal' ||
  focus?.on === 'discard' ||
  ownMove(view, card) !== null ||
  aims(view, card).length > 0;

/** A tap on a card in your hand. */
export function tapCard(view: ShootoutView, focus: Focus | null, card: CardId): Outcome {
  if (focus?.on === 'heal') {
    const cards = focus.cards.includes(card)
      ? focus.cards.filter((c) => c !== card)
      : [...focus.cards, card].slice(-2);
    return { focus: { on: 'heal', cards } };
  }
  const extra = tooMany(view);
  if (extra > 0 && (focus === null || focus.on === 'discard')) {
    const chosen = focus?.cards ?? [];
    const cards = chosen.includes(card)
      ? chosen.filter((c) => c !== card)
      : [...chosen, card].slice(-extra);
    return { focus: { on: 'discard', cards } };
  }
  if (!up(view, focus).includes(card)) return { focus: { on: 'card', card } };
  const send = ownMove(view, card);
  return send === null ? { focus: null } : { send };
}

/** A tap on a player, or a card dropped on them. */
export function tapPlayer(
  view: ShootoutView,
  focus: Focus | null,
  id: PlayerId,
): Outcome {
  if (focus?.on === 'card' || focus?.on === 'take') {
    const ways = aims(view, focus.card, id);
    const [only] = ways;
    if (only !== undefined) {
      return ways.length === 1
        ? { send: only }
        : { focus: { on: 'take', card: focus.card, target: id, take: null } };
    }
    if (targets(view, focus).size > 0) return { focus };
  } else if (targets(view, focus).has(id)) {
    return { send: { type: 'draw', from: id } };
  }
  return { focus: { on: 'person', id } };
}

/** A tap on a card on offer: once to look at it, and again to choose it. */
export function choose(view: ShootoutView, focus: Focus | null, take: Take): Outcome {
  if (focus?.on === 'take') {
    const { card, target } = focus;
    return focus.take === take
      ? { send: { type: 'play', card, target, take } }
      : { focus: { ...focus, take } };
  }
  if (focus?.on !== 'card' || focus.card !== take) {
    return { focus: { on: 'card', card: take } };
  }
  const send = ownMove(view, take);
  return send === null ? { focus: null } : { send };
}

/** The two who fight a duel right now, or `null`. */
export const duelists = ({ asking }: ShootoutView): PlayerId[] | null =>
  asking?.t === 'duel' && asking.by !== null ? [asking.player, asking.by] : null;
