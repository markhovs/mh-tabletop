import {
  createRng,
  type GameOptions,
  type PlayerId,
  readOptions,
} from '@mh-tabletop/platform';

import { CELLS, COPIES } from './content/acts';
import { options } from './options';
import {
  type Card,
  type Carried,
  CHARACTERS,
  type Character,
  type MutinyState,
  type Play,
} from './types';

/** The crew of theirs that is still on board. */
export const crewOf = (s: Pick<MutinyState, 'hands'>, p: PlayerId): Card[] =>
  (s.hands[p] ?? []).filter((card) => !card.lost);

export const isIn = (s: Pick<MutinyState, 'hands'>, p: PlayerId): boolean =>
  crewOf(s, p).length > 0;

/** Everyone still in the game but `p`, in turn order from the player after them. */
export function othersThan(
  s: Pick<MutinyState, 'hands' | 'players'>,
  p: PlayerId,
): PlayerId[] {
  const at = s.players.indexOf(p);
  return [...s.players.slice(at + 1), ...s.players.slice(0, at)].filter((o) =>
    isIn(s, o),
  );
}

/** The blocks that `p` could still challenge. */
export const openTo = (play: Play | null, p: PlayerId) =>
  (play?.blocks ?? []).filter((block) => !block.proved && block.by !== p);

const hidden = (who: Character): Card => ({ who, lost: false });

export function create(
  players: readonly PlayerId[],
  seed: string,
  given: GameOptions,
  carried: Carried | null,
): MutinyState {
  const rng = createRng(seed);
  const pick = players.length === 2 && readOptions(options, given).pick;
  // Who chooses has a set of their own to choose from, so one set is left to deal.
  const deck = rng.shuffle(
    CHARACTERS.flatMap((who) => Array.from({ length: pick ? 1 : COPIES }, () => who)),
  );
  const first =
    players.find((p) => p === carried?.winner) ?? players[rng.int(players.length)] ?? '';
  const alone = players.length === 2 ? first : null;
  return {
    seed,
    players: [...players],
    hands: Object.fromEntries(
      players.map((p) => [p, deck.splice(0, pick ? 1 : 2).map(hidden)]),
    ),
    cells: Object.fromEntries(
      players.map((p) => [p, p === alone ? CELLS.start - 1 : CELLS.start]),
    ),
    deck,
    picks: {},
    turn: first,
    play: null,
    step: pick ? { kind: 'pick', waiting: [...players] } : { kind: 'act' },
    asked: 0,
    happened: [],
    before: 0,
    moves: 0,
  };
}
