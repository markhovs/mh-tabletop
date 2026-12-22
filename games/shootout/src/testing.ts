import type { PlayerId } from '@mh-tabletop/platform';

import { buildDeck, faceOf, kindOf } from './deck';
import { shootout } from './rules';
import { person } from './state';
import { run } from './steps';
import type {
  CardId,
  CardKind,
  CharacterId,
  EventId,
  Intent,
  Person,
  Role,
  ShootoutState,
  Step,
} from './types';

export interface TestSeat {
  role?: Role;
  character?: CharacterId;
  /** Who they could become with a fresh start. */
  spare?: CharacterId;
  /** Whose ability they have, for those who borrow one. */
  borrowed?: CharacterId;
  lives?: number;
  /** Cards by kind (`shot`), by corner (`5♥`), or exactly (`shot-3`). */
  hand?: string[];
  table?: string[];
  out?: boolean;
}

const ROLES: readonly Role[] = [
  'sheriff',
  'outlaw',
  'outlaw',
  'renegade',
  'deputy',
  'outlaw',
  'deputy',
];

/**
 * A table in an exact position, with `turn` about to play, or about to begin
 * their turn. `deck` is drawn next, top first, and the other cards lie under
 * it. Whoever gets no character has one that only matters when drawing. `event`
 * is in force and `coming` follow it, one a round; without either, the game has
 * no events. Those who are out went in the order of their seats.
 */
export function table(
  seats: Record<PlayerId, TestSeat>,
  {
    turn = Object.keys(seats)[0] ?? '',
    deck = [],
    discard = [],
    at = 'play',
    event,
    coming,
  }: {
    turn?: PlayerId;
    deck?: string[];
    discard?: string[];
    at?: 'play' | 'begin';
    event?: EventId;
    coming?: EventId[];
  } = {},
): ShootoutState {
  const unused = buildDeck(false, ['base', 'cowtown']);
  const find = (wanted: string): CardId => {
    const index = unused.findIndex((card) => {
      const { value, suit } = faceOf(card);
      return [card, kindOf(card), `${value}${suit}`].includes(wanted);
    });
    const [card] = index === -1 ? [] : unused.splice(index, 1);
    if (card === undefined) throw new Error(`no ${wanted} left`);
    return card;
  };
  const people: Record<PlayerId, Person> = {};
  for (const [i, [id, seat]] of Object.entries(seats).entries()) {
    const { lives = 4, out = false } = seat;
    people[id] = {
      role: seat.role ?? ROLES[i] ?? 'outlaw',
      character: seat.character ?? 'best-of-three',
      lives: out ? 0 : lives,
      maxLives: Math.max(4, lives),
      hand: (seat.hand ?? []).map(find),
      table: (seat.table ?? []).map(find),
      out,
      ...(seat.borrowed === undefined ? {} : { borrowed: seat.borrowed }),
      ...(seat.spare === undefined ? {} : { spare: seat.spare }),
    };
  }
  const top = deck.map(find);
  const thrown = discard.map(find);
  const steps: Step[] =
    at === 'begin'
      ? [{ t: 'begin', player: turn }]
      : [
          { t: 'discard', player: turn },
          { t: 'play', player: turn },
        ];
  const players = Object.keys(seats);
  const s: ShootoutState = {
    players,
    people,
    fell: players.filter((id) => seats[id]?.out === true),
    events:
      event === undefined && coming === undefined
        ? null
        : {
            now: event ?? null,
            coming: coming ?? [],
            left: players.slice(players.indexOf(turn) + 1),
          },
    deck: [...top, ...unused],
    discard: thrown,
    turn: { player: turn, number: 1, shots: 0, laid: [], used: 0 },
    steps,
    waits: 0,
    seed: 'test',
    chances: 0,
    log: [],
    logged: 0,
    won: null,
  };
  run(s);
  return s;
}

/** Makes a move that has to be allowed. */
export function does(s: ShootoutState, player: PlayerId, intent: Intent): ShootoutState {
  const result = shootout.apply(s, player, intent);
  if (!result.ok) {
    throw new Error(`${player}: ${JSON.stringify(intent)}: ${result.error.code}`);
  }
  return result.state;
}

/** Why a move isn't allowed, or `null` if it is. */
export function refused(s: ShootoutState, player: PlayerId, intent: Intent) {
  const result = shootout.apply(s, player, intent);
  return result.ok ? null : result.error.code;
}

export const who = person;

/** The first card of a kind in someone's hand or on their table. */
export function held(s: ShootoutState, player: PlayerId, kind: CardKind): CardId {
  const { hand, table: shown } = who(s, player);
  const card = [...hand, ...shown].find((c) => kindOf(c) === kind);
  if (card === undefined) throw new Error(`${player} has no ${kind}`);
  return card;
}

/** Plays a card by its kind; `pay` is the kind of another card in hand to discard with it. */
export function plays(
  s: ShootoutState,
  player: PlayerId,
  kind: CardKind,
  { pay, ...more }: { target?: PlayerId; take?: CardId | 'hand'; pay?: CardKind } = {},
): ShootoutState {
  const card = held(s, player, kind);
  const paid = person(s, player).hand.find((c) => c !== card && kindOf(c) === pay);
  if (pay !== undefined && paid === undefined)
    throw new Error(`${player} has no ${pay} to pay with`);
  return does(s, player, {
    type: 'play',
    card,
    ...more,
    ...(paid === undefined ? {} : { pay: paid }),
  });
}

/** Uses a card on the player's table by its kind. */
export function uses(
  s: ShootoutState,
  player: PlayerId,
  kind: CardKind,
  more: { target?: PlayerId; take?: CardId | 'hand' } = {},
): ShootoutState {
  const card = person(s, player).table.find((c) => kindOf(c) === kind);
  if (card === undefined) throw new Error(`${player} has no ${kind} on the table`);
  return does(s, player, { type: 'use', card, ...more });
}

/** Chooses a card of `from`'s, on their table or from their hand. */
export const takes = (
  s: ShootoutState,
  player: PlayerId,
  from: PlayerId,
  card: CardId | 'hand',
) => does(s, player, { type: 'take', from, card });

/** Answers with a card by its kind. */
export const answers = (s: ShootoutState, player: PlayerId, kind: CardKind) =>
  does(s, player, { type: 'answer', card: held(s, player, kind) });

export const givesIn = (s: ShootoutState, player: PlayerId) =>
  does(s, player, { type: 'give-in' });

/** What the table waits for: the step and its player. */
export function waits(s: ShootoutState): string {
  const step = s.steps.at(-1);
  return step === undefined ? 'nothing' : `${step.t} ${step.player}`;
}

/** The kinds of some cards, in order. */
export const kinds = (ids: readonly CardId[]) => ids.map(kindOf);

/** Every card there is, wherever it lies. */
export function allCards(s: ShootoutState): CardId[] {
  return [
    ...s.deck,
    ...s.discard,
    ...Object.values(s.people).flatMap((p) => [...p.hand, ...p.table]),
    ...s.steps.flatMap((step) => ('cards' in step ? step.cards : [])),
  ];
}

/** Ends the turn of whoever is playing. */
export const ends = (s: ShootoutState) => does(s, s.turn.player, { type: 'end' });

export type { EventId };
