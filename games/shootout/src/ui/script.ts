/**
 * Turns what just happened into what can be seen of it: which cards fly where,
 * who fires, ducks or is hit, and when. It only reads the log, so it never
 * shows more than everyone may know.
 */
import type { PlayerId } from '@mh-tabletop/platform';

import { cards } from '../content/cards';
import { kindOf } from '../deck';
import type { CardId, CardKind, EventId, LogEntry, Role, ShootoutView } from '../types';
import { gunOf } from './guns';

/** A place cards move between. */
export type Spot =
  'deck' | 'discard' | 'shelf' | 'event' | { hand: PlayerId } | { table: PlayerId };

/** Put on the table to stay, or played for what it does now. */
export type How = 'laid' | 'played';

export type Act =
  /** A card moves, face down if it is `null`; `how`, if someone plays it. */
  | { do: 'fly'; card: CardId | null; from: Spot; to: Spot; how?: How }
  /** A card from the deck is held up for everyone, and then goes where it belongs. */
  | { do: 'show'; card: CardId; to: Spot }
  /** Someone fires, at someone or into the room; without a weapon, with the first one. */
  | {
      do: 'shoot';
      by: PlayerId;
      at: PlayerId | null;
      gun: CardKind | null;
      /** Which of the shots of one crank it is, from 0. */
      round?: number;
    }
  /** They are saved by a card, from a bullet or a `bare` fist. */
  | { do: 'dodge'; who: PlayerId; by: PlayerId | null; with: CardKind; bare?: true }
  | { do: 'hit'; who: PlayerId; lives: number }
  /** They give up a life of their own accord. */
  | { do: 'spend'; who: PlayerId }
  /** They have someone else's ability from now on. */
  | { do: 'borrow'; who: PlayerId }
  | { do: 'heal'; who: PlayerId }
  | { do: 'blast'; who: PlayerId }
  | { do: 'out'; who: PlayerId }
  | { do: 'duel'; by: PlayerId; at: PlayerId }
  /** The bars of the jail fall shut, hold, or open. */
  | { do: 'bars'; who: PlayerId; how: 'shut' | 'held' | 'open' }
  /** The dynamite in front of someone burns. */
  | { do: 'fuse'; who: PlayerId; card: CardId }
  /** A poster goes up on the wall, and the sheriff's star on one. */
  | { do: 'nail'; who: PlayerId }
  | { do: 'star'; who: PlayerId }
  /** A new event is held up for everyone to read. */
  | { do: 'arrive'; event: EventId }
  /** You are told who you are. */
  | { do: 'role'; who: PlayerId; role: Role; three: boolean };

/** What happens to people, rather than to cards. */
export type Performed = Exclude<Act, { do: 'fly' | 'show' | 'role' | 'arrive' }>;

export interface Cue {
  /** When it starts, in ms. */
  at: number;
  act: Act;
}

/** How long a card is under way, in ms. */
export const FLIGHT_TIME = 440;
/** How long one is held up, in ms: to see which it is, and what it is for. */
export const SHOW_TIME = 1900;
/** How long a new event is held up, and laid down again, in ms. */
export const ARRIVAL_TIME = 3400;
/**
 * The last thing starts after this at the latest, in ms, besides the time that
 * cards and events are held up to be read: the game goes on meanwhile.
 */
export const LONGEST = 2600;
/** More than this at once is not news any more, but a past that was missed. */
const TOO_MUCH = 24;
/** Between cards that move together, and at most so many of them. */
const STAGGER = 90;
const TOGETHER = 4;

/** Cards that are shots of their own, rather than fired from the weapon on the table. */
const SHOOTS: ReadonlySet<CardKind> = new Set([
  'shot',
  'dodge',
  'punch',
  'long-shot',
  'buffalo-rifle',
  'derringer',
  'knife',
  'pepperbox',
]);

/** Of those, the ones fired from the weapon in front of their player. */
const SHOT_CARDS: ReadonlySet<CardKind> = new Set(['shot', 'dodge']);

/** The entries after the one with `last` as its id; none for someone who has seen nothing yet. */
export const newSince = (log: readonly LogEntry[], last: number | null) =>
  last === null ? [] : log.filter(({ id }) => id > last);

/** What a scene needs to know besides the log: who you are, and who has which weapon. */
type Seen = Pick<ShootoutView, 'you' | 'people' | 'log'>;

/** Whether what someone did last to another, before entry `id`, was a blow without a bullet. */
function bare(log: readonly LogEntry[], id: number, by: PlayerId | undefined): boolean {
  const last = log.findLast(
    ({ id: at, what, player }) =>
      at < id &&
      player === by &&
      (what === 'plays' || what === 'uses' || what === 'shoots'),
  );
  return last?.card !== undefined && gunOf(kindOf(last.card)).bullets === 0;
}

/** The dynamite moves on, still burning. */
function passed(
  from: PlayerId,
  to: PlayerId,
  laid: readonly CardId[] = [],
): (readonly [Act, number])[] {
  const card = laid.find((id) => kindOf(id) === 'dynamite');
  if (card === undefined) return [];
  return [
    [{ do: 'fly', card, from: { table: from }, to: { table: to } }, 320],
    [{ do: 'fuse', who: to, card }, 200],
  ];
}

/** What saved someone: a barrel, if it was no card; from the hand, most cards are only a dodge. */
function savedBy(card: CardId | null, laid = false): CardKind {
  if (card === null) return 'barrel';
  const kind = kindOf(card);
  return laid || kind === 'sidestep' ? kind : 'dodge';
}

/** What an entry looks like, each act with the time until the next. */
function acted(
  { id, what, player, target, card, laid, event, from: origin, count = 1 }: LogEntry,
  { you, people, log }: Seen,
): (readonly [Act, number])[] {
  const fly = (
    from: Spot,
    to: Spot,
    known: CardId | null = null,
    then = 320,
    how?: How,
  ) =>
    // Cards that reach your hand are dealt there.
    typeof to === 'object' && 'hand' in to && to.hand === you
      ? []
      : [
          [
            { do: 'fly', card: known, from, to, ...(how !== undefined && { how }) },
            then,
          ] as const,
        ];
  const several = (from: Spot, to: Spot) =>
    Array.from({ length: Math.min(count, TOGETHER) }, () =>
      fly(from, to, null, STAGGER),
    ).flat();
  const hand: Spot = { hand: player };
  const played = card === undefined ? null : card;
  /** The card in front of them that has done what it does. */
  const putAway = played === null ? [] : fly({ table: player }, 'discard', played);
  /** A shot at someone, or at everyone: from the card that fires it, or the weapon on the table. */
  const fires = (at: PlayerId | null, own: CardId | null = null) => {
    const weapons = people[player]?.table.map(kindOf) ?? [];
    const kind = own === null ? null : kindOf(own);
    const gun =
      kind !== null && !SHOT_CARDS.has(kind)
        ? kind
        : (weapons.find((k) => cards[k].range !== undefined) ?? null);
    return { do: 'shoot', by: player, at, gun } as const;
  };
  switch (what) {
    case 'plays': {
      if (played === null) return [];
      const { stays } = cards[kindOf(played)];
      const kind = kindOf(played);
      const lands = fly(
        hand,
        stays ? { table: target ?? player } : 'discard',
        played,
        // The match is struck as it lands.
        kind === 'dynamite' ? FLIGHT_TIME + 160 : 320,
        stays ? 'laid' : 'played',
      );
      if (kind === 'dynamite') {
        return [...lands, [{ do: 'fuse', who: player, card: played }, 200]];
      }
      if (kind === 'jail' && target !== undefined) {
        return [...lands, [{ do: 'bars', who: target, how: 'shut' }, 300]];
      }
      if (kind === 'duel' && target !== undefined) {
        return [...lands, [{ do: 'duel', by: player, at: target }, 700]];
      }
      if (target !== undefined && SHOOTS.has(kind)) {
        return [...lands, [fires(target, played), 200]];
      }
      if (kind !== 'gatling') return lands;
      return [
        ...lands,
        ...[0, 1, 2].map((round) => [{ ...fires(null), round }, 170] as const),
      ];
    }
    case 'uses': {
      if (played === null) return [];
      const kind = kindOf(played);
      const gone = fly({ table: player }, 'discard', played, 200, 'played');
      if (target !== undefined && SHOOTS.has(kind)) {
        return [...gone, [fires(target, played), 200]];
      }
      if (kind !== 'howitzer') return gone;
      return [...gone, [fires(null, played), 260]];
    }
    case 'shoots':
      return [...several(hand, 'discard'), [fires(target ?? null), 200]];
    case 'trades':
      // Without a card, it was a life they gave up.
      return played === null
        ? [[{ do: 'spend', who: player }, 300]]
        : fly(hand, 'discard', played);
    case 'stores':
      return played === null ? [] : fly(hand, 'discard', played);
    case 'borrows':
      return [[{ do: 'borrow', who: player }, 300]];
    case 'gives':
      return target === undefined ? [] : fly(hand, { hand: target });
    case 'answers':
      return [
        // A beer is no answer to a duel: it is drunk.
        ...(played !== null && kindOf(played) === 'beer'
          ? fly(hand, 'discard', played, 320, 'played')
          : [
              ...fly(hand, 'discard', played),
              ...(played === null ? [] : [[fires(target ?? null), 200] as const]),
            ]),
      ];
    case 'dodges':
      return [
        // A card used from the table leaves the table.
        ...(played === null
          ? []
          : fly(laid ? { table: player } : hand, 'discard', played, 200)),
        [
          {
            do: 'dodge',
            who: player,
            by: target ?? null,
            with: savedBy(played, laid),
            ...(bare(log, id, target) && { bare: true }),
          },
          200,
        ],
      ];
    case 'draws':
      return several(origin ?? 'deck', hand);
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
      return [[{ do: 'blast', who: player }, 320], ...putAway];
    case 'passes':
      return target === undefined ? [] : passed(player, target, people[target]?.table);
    case 'locked':
      return [[{ do: 'bars', who: player, how: 'held' }, 300], ...putAway];
    case 'free':
      return [[{ do: 'bars', who: player, how: 'open' }, 300], ...putAway];
    case 'out':
      return [[{ do: 'out', who: player }, 300]];
    case 'arrives':
      return event === undefined ? [] : [[{ do: 'arrive', event }, ARRIVAL_TIME]];
    case 'shares':
      // The one who gains it is told of next.
      return [[{ do: 'spend', who: player }, 300]];
    case 'becomes':
      return [[{ do: 'borrow', who: player }, 300]];
    case 'guesses':
      return played === null
        ? []
        : [[{ do: 'show', card: played, to: count === 1 ? hand : 'discard' }, SHOW_TIME]];
    case 'stows':
      return several(hand, 'deck');
    case 'returns':
      return [[{ do: 'heal', who: player }, 300]];
    case 'fades':
      return [[{ do: 'out', who: player }, 300]];
    case 'punished':
      return fly({ table: player }, 'discard');
    default:
      return [];
  }
}

/** When a scene is over, but for what still moves: a new event is read to its end. */
export const overAt = (cues: readonly Cue[]): number =>
  Math.max(
    0,
    ...cues.map(({ at, act }) => at + (act.do === 'arrive' ? ARRIVAL_TIME : 0)),
  );

/** Whether it is held up in the middle to be read. */
export const isHeldUp = ({ do: what }: Act) => what === 'show' || what === 'arrive';

/** Everything that can be seen of `entries`, and when. */
export function script(entries: readonly LogEntry[], seen: Seen): Cue[] {
  if (entries.length > TOO_MUCH) return [];
  const acts = entries.flatMap((entry) => acted(entry, seen));
  const moving = acts
    .slice(0, -1)
    .reduce((sum, [act, then]) => sum + (isHeldUp(act) ? 0 : then), 0);
  const pace = Math.min(1, LONGEST / Math.max(1, moving));
  let at = 0;
  return acts.map(([act, then]) => {
    const cue = { at: Math.floor(at), act };
    at += isHeldUp(act) ? then : then * pace;
    return cue;
  });
}

/** What can be in the log before anyone has played. */
const BEFORE: ReadonlySet<LogEntry['what']> = new Set(['turn', 'draws', 'shows']);

/** How a game begins, for whoever is there before the first move. */
export function opening({ you, role, people, turn, log }: ShootoutView): Cue[] {
  const fresh =
    turn.number === 1 && log[0]?.id === 1 && log.every(({ what }) => BEFORE.has(what));
  if (!fresh) return [];
  const everyone = Object.keys(people);
  const up = 200 + everyone.length * 110;
  // Three play without a sheriff, and the deputy begins.
  const sheriff = people[turn.player]?.role === 'sheriff';
  const three = everyone.length === 3;
  return [
    ...everyone.map((who, i): Cue => ({ at: 200 + i * 110, act: { do: 'nail', who } })),
    ...(sheriff
      ? [{ at: up + 250, act: { do: 'star', who: turn.player } } as const]
      : []),
    ...(you === null || role === null
      ? []
      : [{ at: up + 700, act: { do: 'role', who: you, role, three } } as const]),
  ];
}

/** Where each card that is new in your hand came from, as they arrived in this order. */
export function cameFrom(
  fresh: readonly CardId[],
  entries: readonly LogEntry[],
  you: PlayerId | null,
): Record<CardId, Spot> {
  const unseen: Spot[] = [];
  const known: Record<CardId, Spot> = {};
  for (const { what, player, target, card, count = 1, from } of entries) {
    if (what === 'gives' && target === you) unseen.push({ hand: player });
    if (player !== you) continue;
    if (what === 'draws') {
      for (let i = 0; i < count; i++) unseen.push(from ?? 'deck');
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
