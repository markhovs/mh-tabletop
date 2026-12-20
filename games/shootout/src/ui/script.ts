/**
 * Turns what just happened into what can be seen of it: which cards fly where,
 * who fires, ducks or is hit, and when. It only reads the log, so it never
 * shows more than everyone may know.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from '../content/cards';
import { kindOf } from '../deck';
import type { CardId, LogEntry } from '../types';

/** A place cards move between. */
export type Spot =
  'deck' | 'discard' | 'shelf' | { hand: PlayerId } | { table: PlayerId };

export type Act =
  /** A card moves, face down if it is `null`. */
  | { do: 'fly'; card: CardId | null; from: Spot; to: Spot }
  /** A card from the deck is held up for everyone, and then goes where it belongs. */
  | { do: 'show'; card: CardId; to: Spot }
  /** Someone fires, at someone or into the room. */
  | { do: 'shoot'; by: PlayerId; at: PlayerId | null }
  | { do: 'dodge'; who: PlayerId }
  | { do: 'hit'; who: PlayerId; lives: number }
  | { do: 'heal'; who: PlayerId }
  | { do: 'blast'; who: PlayerId }
  | { do: 'out'; who: PlayerId };

export interface Cue {
  /** When it starts, in ms. */
  at: number;
  act: Act;
}

/** How long a card is under way, and how long one is held up, in ms. */
export const FLIGHT_TIME = 380;
export const SHOW_TIME = 950;
/** The last thing starts after this at the latest, in ms: the game goes on meanwhile. */
export const LONGEST = 2600;
/** More than this at once is not news any more, but a past that was missed. */
const TOO_MUCH = 24;
/** Between cards that move together, and at most so many of them. */
const STAGGER = 90;
const TOGETHER = 4;

/** The entries after the one with `last` as its id; none for someone who has seen nothing yet. */
export const newSince = (log: readonly LogEntry[], last: number | null) =>
  last === null ? [] : log.filter(({ id }) => id > last);

/** What an entry looks like, each act with the time until the next. */
function acted(
  { what, player, target, card, count = 1 }: LogEntry,
  you: PlayerId | null,
): (readonly [Act, number])[] {
  const fly = (from: Spot, to: Spot, known: CardId | null = null, then = 280) =>
    // Cards that reach your hand are dealt there.
    typeof to === 'object' && 'hand' in to && to.hand === you
      ? []
      : [[{ do: 'fly', card: known, from, to }, then] as const];
  const several = (from: Spot, to: Spot) =>
    Array.from({ length: Math.min(count, TOGETHER) }, () =>
      fly(from, to, null, STAGGER),
    ).flat();
  const hand: Spot = { hand: player };
  const played = card === undefined ? null : card;
  switch (what) {
    case 'plays': {
      if (played === null) return [];
      const { stays } = cards[kindOf(played)];
      const lands = fly(hand, stays ? { table: target ?? player } : 'discard', played);
      const kind = kindOf(played);
      if (stays) return lands;
      if (target !== undefined && kind !== 'steal' && kind !== 'drop') {
        return [...lands, [{ do: 'shoot', by: player, at: target }, 200]];
      }
      if (kind !== 'gatling') return lands;
      const round = [{ do: 'shoot', by: player, at: null } as const, 170] as const;
      return [...lands, round, round, round];
    }
    case 'answers':
      return [
        ...fly(hand, 'discard', played),
        // A beer is no answer to a duel.
        ...(played !== null && kindOf(played) !== 'beer'
          ? [[{ do: 'shoot', by: player, at: null } as const, 200] as const]
          : []),
      ];
    case 'dodges':
      return [
        ...(played === null ? [] : fly(hand, 'discard', played, 200)),
        [{ do: 'dodge', who: player }, 200],
      ];
    case 'draws':
      return several('deck', hand);
    case 'shows':
      return played === null ? [] : [[{ do: 'show', card: played, to: hand }, SHOW_TIME]];
    case 'flips':
      return played === null
        ? []
        : [[{ do: 'show', card: played, to: 'discard' }, SHOW_TIME]];
    case 'takes':
      if (target === undefined) return fly('discard', hand, played);
      return played === null
        ? several({ hand: target }, hand)
        : fly({ table: target }, hand, played);
    case 'drops':
      return target === undefined ? [] : fly({ hand: target }, 'discard', played);
    case 'picks':
      return fly('shelf', hand, played);
    case 'discards':
      return fly(hand, 'discard', played);
    case 'heals':
      return several(hand, 'discard');
    case 'loses':
      return [[{ do: 'hit', who: player, lives: count }, 260]];
    case 'gains':
      return [[{ do: 'heal', who: player }, 160]];
    case 'explodes':
      return [[{ do: 'blast', who: player }, 320]];
    case 'passes':
      return target === undefined ? [] : fly({ table: player }, { table: target });
    case 'out':
      return [[{ do: 'out', who: player }, 300]];
    case 'punished':
      return fly({ table: player }, 'discard');
    default:
      return [];
  }
}

/** Everything that can be seen of `entries`, and when. */
export function script(entries: readonly LogEntry[], you: PlayerId | null): Cue[] {
  if (entries.length > TOO_MUCH) return [];
  let at = 0;
  const cues = entries
    .flatMap((entry) => acted(entry, you))
    .map(([act, then]) => {
      const cue = { at, act };
      at += then;
      return cue;
    });
  const last = cues.at(-1)?.at ?? 0;
  if (last <= LONGEST) return cues;
  return cues.map((cue) => ({ ...cue, at: Math.floor((cue.at * LONGEST) / last) }));
}

/** Where each card that is new in your hand came from, as they arrived in this order. */
export function cameFrom(
  fresh: readonly CardId[],
  entries: readonly LogEntry[],
  you: PlayerId | null,
): Record<CardId, Spot> {
  const unseen: Spot[] = [];
  const known: Record<CardId, Spot> = {};
  for (const { what, player, target, card, count = 1 } of entries) {
    if (player !== you) continue;
    if (what === 'draws') {
      for (let i = 0; i < count; i++) unseen.push('deck');
    } else if (what === 'picks' && card !== undefined) {
      known[card] = 'shelf';
    } else if (what === 'takes') {
      if (card !== undefined) {
        known[card] = target === undefined ? 'discard' : { table: target };
      } else if (target !== undefined) {
        for (let i = 0; i < count; i++) unseen.push({ hand: target });
      }
    }
  }
  return Object.fromEntries(
    fresh.map((card) => [card, known[card] ?? unseen.shift() ?? 'deck']),
  );
}
