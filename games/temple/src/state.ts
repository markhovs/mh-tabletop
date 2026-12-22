import { createRng, type PlayerId } from '@mh-tabletop/platform';

import { FACES, ROUNDS, setups } from './content/setup';
import type { Carried, Chamber, Counts, Door, Role, TempleState } from './types';

const KINDS: readonly Chamber[] = ['gold', 'fire', 'empty'];

const repeat = <T>(what: T, times: number): T[] =>
  Array.from({ length: times }, () => what);

/** Everyone is still looking at what they have. */
export const isLooking = (s: TempleState) => s.ready.length < s.players.length;

/** Mixes all chambers not yet found and gives everyone as many as the round asks for. */
export function dealRound(
  players: readonly PlayerId[],
  { total, found, seed, round }: Pick<TempleState, 'total' | 'found' | 'seed' | 'round'>,
): Record<PlayerId, Door[]> {
  const chambers = createRng(`${seed}:round-${round}`).shuffle(
    KINDS.flatMap((kind) => repeat(kind, total[kind] - found[kind])),
  );
  const each = ROUNDS[round - 1] ?? 0;
  return Object.fromEntries(
    players.map((p) => [
      p,
      chambers.splice(0, each).map((holds): Door => ({ holds, open: false })),
    ]),
  );
}

export function create(
  players: readonly PlayerId[],
  seed: string,
  carried: Carried | null,
): TempleState {
  const setup = setups[players.length];
  if (setup === undefined) throw new RangeError(`no game for ${players.length} players`);
  const rng = createRng(seed);
  // Where there is a card more than there are players, the last stays unseen.
  const roles = rng.shuffle<Role>([
    ...repeat<Role>('adventurer', setup.adventurers),
    ...repeat<Role>('guardian', setup.guardians),
  ]);
  const cast = {
    adventurer: rng.shuffle([...Array(FACES.adventurer).keys()]),
    guardian: rng.shuffle([...Array(FACES.guardian).keys()]),
  };
  const first = players.find((p) => p === carried?.goldBy);
  const total: Counts = { gold: setup.gold, fire: setup.fire, empty: setup.empty };
  const found: Counts = { gold: 0, fire: 0, empty: 0 };
  return {
    seed,
    players: [...players],
    roles: Object.fromEntries(players.map((p, i) => [p, roles[i] ?? 'adventurer'])),
    faces: Object.fromEntries(
      players.map((p, i) => [p, cast[roles[i] ?? 'adventurer'].pop() ?? 0]),
    ),
    doors: dealRound(players, { total, found, seed, round: 1 }),
    round: 1,
    ready: [],
    key: first ?? players[rng.int(players.length)] ?? '',
    left: players.length,
    total,
    found,
    opened: [],
    over: null,
    moves: 0,
  };
}
