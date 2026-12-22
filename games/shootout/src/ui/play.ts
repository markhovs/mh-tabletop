/**
 * What a tap means, from what the rules allow right now. Nothing here knows a
 * rule itself: whatever can be done is in `view.moves`.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { ACTIVE, type Active } from '../abilities';
import { kindOf } from '../deck';
import type { CardId, Intent, ShootoutView } from '../types';

/** A card of someone's, or any from their hand. */
export type Take = CardId | 'hand';

/** What you are in the middle of, before it becomes a move. */
export type Focus =
  /**
   * Holding up a card, yours, one in front of you or one on offer: to read, to
   * play, or to aim. `pay` is the other card chosen to discard with it.
   */
  | { on: 'card'; card: CardId; pay?: CardId }
  /** Choosing which of `target`'s cards your `card` is for, or, without a card, which to take. */
  | { on: 'take'; card: CardId | null; target: PlayerId; take: Take | null; pay?: CardId }
  /** Choosing the cards your ability costs. */
  | { on: 'ability'; cards: readonly CardId[] }
  /** Choosing the two cards to pay for a life. */
  | { on: 'heal'; cards: readonly CardId[] }
  /** Choosing the cards to discard, when you hold too many. */
  | { on: 'discard'; cards: readonly CardId[] }
  /** Choosing the cards to swap for new ones. */
  | { on: 'swap'; cards: readonly CardId[] }
  /** Reading whose ability to borrow, before it is taken. */
  | { on: 'borrow'; from: PlayerId }
  /** Looking at someone closely. */
  | { on: 'person'; id: PlayerId };

/** What comes of a tap: a move, or something else to be in the middle of. */
export type Outcome = { send: Intent } | { focus: Focus | null };

type Of<T extends Intent['type']> = Extract<Intent, { type: T }>;

const all = <T extends Intent['type']>(view: ShootoutView, type: T): Of<T>[] =>
  view.moves.filter((move): move is Of<T> => move.type === type);

/** What was chosen to discard along with the card held, if anything. */
const payOf = (focus: Focus | null) =>
  focus?.on === 'card' || focus?.on === 'take' ? focus.pay : undefined;

/** Whether a card is only ever played together with another one. */
export function needsPay(view: ShootoutView, card: CardId): boolean {
  const plays = all(view, 'play').filter((move) => move.card === card);
  return plays.length > 0 && plays.every((move) => move.pay !== undefined);
}

/** The ways to play or use a card, discarded with `pay` where it needs another. */
const ways = (view: ShootoutView, card: CardId, pay: CardId | undefined) =>
  view.moves.filter(
    (move): move is Of<'play'> | Of<'use'> =>
      (move.type === 'use' && move.card === card) ||
      (move.type === 'play' && move.card === card && move.pay === pay),
  );

/** The ways to aim a card at someone. */
const aims = (view: ShootoutView, card: CardId, pay?: CardId, target?: PlayerId) =>
  ways(view, card, pay).filter(
    (move) =>
      move.target !== undefined && (target === undefined || move.target === target),
  );

/** Whether you may swap cards now. */
export const swapping = (view: ShootoutView) => all(view, 'swap').length > 0;

/** What can be taken from `target` with `card`, or without one where a card is taken by itself. */
function takes(view: ShootoutView, focus: Focus & { on: 'take' }): Take[] {
  if (focus.card === null) {
    return all(view, 'take').flatMap(({ from, card }) =>
      from === focus.target ? [card] : [],
    );
  }
  return aims(view, focus.card, focus.pay, focus.target).flatMap(({ take }) =>
    take === undefined ? [] : [take],
  );
}

/** Whether a card can be one of two that pay for a life. */
export const heals = (view: ShootoutView, card: CardId) =>
  all(view, 'heal').some(({ cards }) => cards.includes(card));

/** The move a card makes by itself, without anyone to aim it at. */
export const ownMove = (view: ShootoutView, card: CardId, pay?: CardId): Intent | null =>
  view.moves.find((move) => {
    if (move.type === 'discard') return move.cards.length === 1 && move.cards[0] === card;
    if (!('card' in move) || move.card !== card) return false;
    if (move.type === 'play') return move.target === undefined && move.pay === pay;
    return move.type !== 'use' || move.target === undefined;
  }) ?? null;

/** How many cards you still have to discard, or 0. */
export const tooMany = ({ asking, you }: ShootoutView): number =>
  asking?.t === 'discard' && asking.player === you ? asking.needs : 0;

/** The choices that are a card someone loses or leaves behind. */
const CHOOSE_A_CARD: readonly (string | undefined)[] = ['brawl', 'inherit', 'shed'];

/** Cards lying open, and whether it is you who chooses one. */
export function offer(
  view: ShootoutView,
  focus: Focus | null,
): { cards: readonly Take[]; yours: boolean } | null {
  if (focus?.on === 'take') return { cards: takes(view, focus), yours: true };
  if (CHOOSE_A_CARD.includes(view.asking?.t)) {
    const cards = all(view, 'take').map(({ card }) => card);
    return cards.length === 0 ? null : { cards, yours: true };
  }
  const cards = view.private.length > 0 ? view.private : (view.asking?.open ?? []);
  return cards.length === 0 ? null : { cards, yours: all(view, 'pick').length > 0 };
}

/** The cards in front of you that can be used right now. */
export const ready = (view: ShootoutView, card: CardId) =>
  all(view, 'use').some((move) => move.card === card);

/**
 * A card in front of you that you may take for yourself, as some draw. Those
 * to choose one from are laid out instead: a question can cover the table.
 */
const ownTake = (view: ShootoutView, card: CardId) =>
  CHOOSE_A_CARD.includes(view.asking?.t)
    ? undefined
    : all(view, 'take').find((move) => move.from === view.you && move.card === card);

/**
 * The cards in front of you that can be picked up: those used, or to be used
 * later (to read why not yet), and those you may take.
 */
export const pickable = (view: ShootoutView, card: CardId) =>
  ready(view, card) ||
  view.stuck[card] !== undefined ||
  ownTake(view, card) !== undefined;

/** `focus` as far as it still makes sense: the table may have moved on since. */
export function live(view: ShootoutView, focus: Focus | null): Focus | null {
  switch (focus?.on) {
    case 'card': {
      const laid = view.people[view.you ?? '']?.table ?? [];
      const there = [
        ...view.hand,
        ...laid.filter((card) => pickable(view, card)),
        ...(offer(view, null)?.cards ?? []),
      ];
      if (!there.includes(focus.card)) return null;
      return focus.pay === undefined || view.hand.includes(focus.pay)
        ? focus
        : { on: 'card', card: focus.card };
    }
    case 'take': {
      const left = takes(view, focus);
      if (left.length === 0) return null;
      return focus.take === null || left.includes(focus.take)
        ? focus
        : { ...focus, take: null };
    }
    case 'ability':
      return all(view, 'ability').length > 0 &&
        focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'heal':
      return all(view, 'heal').length > 0 &&
        focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'discard':
      return tooMany(view) > 0 && focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'swap':
      return swapping(view) && focus.cards.every((card) => view.hand.includes(card))
        ? focus
        : null;
    case 'borrow':
      return lenders(view).has(focus.from) ? focus : null;
    case 'person':
      return view.people[focus.id] === undefined ? null : focus;
    default:
      return null;
  }
}

/** The ability moves that cost exactly these cards. */
const abilityWith = (view: ShootoutView, cards: readonly CardId[]) =>
  all(view, 'ability').filter(
    (move) =>
      (move.cards ?? []).length === cards.length &&
      cards.every((card) => move.cards?.includes(card)),
  );

/** Whose ability could be borrowed now, by seat. */
export function lenders(view: ShootoutView): ReadonlyMap<PlayerId, Of<'borrow'>> {
  const lent = new Map<PlayerId, Of<'borrow'>>();
  for (const move of all(view, 'borrow')) {
    for (const [id, person] of Object.entries(view.people)) {
      if (id !== view.you && !person.out && person.character === move.character) {
        lent.set(id, move);
      }
    }
  }
  return lent;
}

/** Whoever a tap would be a move on. */
export function targets(view: ShootoutView, focus: Focus | null): ReadonlySet<PlayerId> {
  if (focus?.on === 'card') {
    return new Set(
      aims(view, focus.card, focus.pay).flatMap(({ target }) => target ?? []),
    );
  }
  if (focus?.on === 'take') {
    if (focus.card === null) return new Set([focus.target]);
    return new Set(
      aims(view, focus.card, focus.pay).flatMap(({ target }) => target ?? []),
    );
  }
  if (focus?.on === 'ability') {
    return new Set(abilityWith(view, focus.cards).flatMap(({ target }) => target ?? []));
  }
  if (focus?.on === 'borrow') return new Set(lenders(view).keys());
  if (focus !== null) return new Set();
  const drawing = all(view, 'draw').map((move) => move.from);
  const taking = all(view, 'take').map((move) => move.from);
  const choosing = view.asking?.t === 'draw' ? taking : [];
  const giving = all(view, 'give-life').map((move) => move.target);
  return new Set(
    [...drawing, ...choosing, ...giving, ...lenders(view).keys()].filter(
      (id) => view.people[id] !== undefined,
    ),
  );
}

/** The cards in your hand that are up. */
export function up(view: ShootoutView, focus: Focus | null): readonly CardId[] {
  if (focus?.on === 'card')
    return focus.pay === undefined ? [focus.card] : [focus.card, focus.pay];
  if (focus?.on === 'take') return focus.card === null ? [] : [focus.card];
  if (focus !== null && 'cards' in focus) return focus.cards;
  return all(view, 'answer').map(({ card }) => card);
}

/** Whether a card can pay for the one held up. */
const paysFor = (view: ShootoutView, held: CardId, card: CardId) =>
  all(view, 'play').some((move) => move.card === held && move.pay === card);

/** Whether a tap on a card in your hand can lead to a move. */
export function playable(view: ShootoutView, focus: Focus | null, card: CardId): boolean {
  if (focus?.on === 'heal' || focus?.on === 'discard' || swapping(view)) return true;
  if (focus?.on === 'ability') {
    return all(view, 'ability').some((move) => move.cards?.includes(card) === true);
  }
  if (focus?.on === 'card' && focus.card !== card && paysFor(view, focus.card, card)) {
    return true;
  }
  return (
    ownMove(view, card) !== null || aims(view, card).length > 0 || needsPay(view, card)
  );
}

/** Adds a card to those chosen, or takes it away again; the oldest goes once there are `most`. */
const toggle = (chosen: readonly CardId[], card: CardId, most: number) =>
  chosen.includes(card)
    ? chosen.filter((c) => c !== card)
    : [...chosen, card].slice(-most);

/** A tap on a card in your hand. */
export function tapCard(view: ShootoutView, focus: Focus | null, card: CardId): Outcome {
  if (focus?.on === 'heal') {
    return { focus: { on: 'heal', cards: toggle(focus.cards, card, 2) } };
  }
  if (focus?.on === 'ability') {
    const most = Math.max(
      1,
      ...all(view, 'ability').map((move) => move.cards?.length ?? 0),
    );
    return { focus: { on: 'ability', cards: toggle(focus.cards, card, most) } };
  }
  const extra = tooMany(view);
  if (extra > 0 && (focus === null || focus.on === 'discard')) {
    return { focus: { on: 'discard', cards: toggle(focus?.cards ?? [], card, extra) } };
  }
  if (swapping(view) && (focus === null || focus.on === 'swap')) {
    const cards = toggle(focus?.cards ?? [], card, view.hand.length);
    return { focus: { on: 'swap', cards } };
  }
  if (focus?.on === 'card' && focus.card !== card && paysFor(view, focus.card, card)) {
    return focus.pay === card
      ? { focus: { on: 'card', card: focus.card } }
      : { focus: { on: 'card', card: focus.card, pay: card } };
  }
  if (!up(view, focus).includes(card)) return { focus: { on: 'card', card } };
  const pay = payOf(focus);
  const send = ownMove(view, card, pay);
  if (send !== null) return { send };
  // Picked up again, to be dragged: with the other card chosen it stays up.
  return pay !== undefined && aims(view, card, pay).length > 0
    ? { focus }
    : { focus: null };
}

/**
 * A card from your hand let go of: on a player, it is aimed at them; on the
 * table, it is played if it needs nobody. Nothing, anywhere else.
 */
export function dropped(
  view: ShootoutView,
  focus: Focus | null,
  card: CardId,
  player: PlayerId | null,
  onTable: boolean,
): Outcome | null {
  const pay = focus?.on === 'card' && focus.card === card ? focus.pay : undefined;
  const aim: Focus = pay === undefined ? { on: 'card', card } : { on: 'card', card, pay };
  if (player !== null && targets(view, aim).has(player))
    return tapPlayer(view, aim, player);
  const move = ownMove(view, card, pay);
  return move !== null && onTable ? { send: move } : null;
}

/** A tap on one of the cards in front of you. */
export function tapLaid(view: ShootoutView, focus: Focus | null, card: CardId): Outcome {
  if (!pickable(view, card)) return { focus: null };
  if (ownTake(view, card) !== undefined && view.you !== null) {
    return { focus: { on: 'take', card: null, target: view.you, take: card } };
  }
  if (focus?.on !== 'card' || focus.card !== card) return { focus: { on: 'card', card } };
  const send = ownMove(view, card);
  return send === null ? { focus: null } : { send };
}

/** Whether a move fires a card from your hand at a card, rather than at its player. */
export const shotAtCard = (move: Intent): boolean =>
  move.type === 'play' &&
  move.take !== undefined &&
  ['shot', 'dodge'].includes(kindOf(move.card));

/** A tap on a player, or a card dropped on them. */
export function tapPlayer(
  view: ShootoutView,
  focus: Focus | null,
  id: PlayerId,
): Outcome {
  if (focus?.on === 'card' || focus?.on === 'take') {
    const pay = focus.pay;
    const ways = focus.card === null ? [] : aims(view, focus.card, pay, id);
    const [only] = ways;
    if (only !== undefined && focus.card !== null) {
      // A shot at a card is never fired before it is clear that it is.
      const clear = ways.length === 1 && !shotAtCard(only);
      return clear
        ? { send: only }
        : {
            focus: {
              on: 'take',
              card: focus.card,
              target: id,
              take: null,
              ...(pay === undefined ? {} : { pay }),
            },
          };
    }
    if (targets(view, focus).size > 0) return { focus };
  } else if (focus?.on === 'ability') {
    const move = abilityWith(view, focus.cards).find((way) => way.target === id);
    if (move !== undefined) return { send: move };
    if (targets(view, focus).size > 0) return { focus };
  } else if ((focus === null || focus.on === 'borrow') && lenders(view).has(id)) {
    return { focus: { on: 'borrow', from: id } };
  } else if (focus === null && targets(view, focus).has(id)) {
    if (all(view, 'take').some((move) => move.from === id)) {
      return { focus: { on: 'take', card: null, target: id, take: null } };
    }
    const gift = all(view, 'give-life').find((move) => move.target === id);
    return { send: gift ?? { type: 'draw', from: id } };
  }
  return { focus: { on: 'person', id } };
}

/** A tap on a card on offer: once to look at it, and again to choose it. */
export function choose(view: ShootoutView, focus: Focus | null, take: Take): Outcome {
  if (focus?.on === 'take') {
    if (focus.take !== take) return { focus: { ...focus, take } };
    const { card, target, pay } = focus;
    const move =
      card === null
        ? all(view, 'take').find((way) => way.from === target && way.card === take)
        : aims(view, card, pay, target).find((way) => way.take === take);
    return move === undefined ? { focus: null } : { send: move };
  }
  if (focus?.on !== 'card' || focus.card !== take) {
    return { focus: { on: 'card', card: take } };
  }
  const send = ownMove(view, take);
  return send === null ? { focus: null } : { send };
}

/** The ability you can press on your turn, if you have one: your own, or borrowed. */
export function abilityOf(view: ShootoutView): Active | null {
  const me = view.people[view.you ?? ''];
  const yours = [me?.character, me?.borrowed];
  return ACTIVE.find((character) => yours.includes(character)) ?? null;
}

/** What pressing your ability does: choosing what it costs, on the bill, before anything is spent. */
export const startAbility = (view: ShootoutView): Outcome | null =>
  all(view, 'ability').length === 0 ? null : { focus: { on: 'ability', cards: [] } };

/** The two who fight a duel right now, or `null`. */
export const duelists = ({ asking }: ShootoutView): PlayerId[] | null =>
  asking?.t === 'duel' && asking.by !== null ? [asking.player, asking.by] : null;
