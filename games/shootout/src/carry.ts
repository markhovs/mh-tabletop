import type { PlayerId } from '@mh-tabletop/platform';

import type { CharacterId, ShootoutState } from './types';

/** What a finished game passes on to the next one at the same table. */
export interface Carried {
  /** Who everyone was. */
  characters: Record<PlayerId, CharacterId>;
  survivors: PlayerId[];
  /** Everyone who has been the sheriff, the latest last. */
  sheriffs: PlayerId[];
}

export function carryOver(s: ShootoutState, before: Carried | null): Carried {
  const people = Object.entries(s.people);
  const sheriffs = people.flatMap(([id, p]) => (p.role === 'sheriff' ? [id] : []));
  return {
    characters: Object.fromEntries(people.map(([id, p]) => [id, p.character])),
    survivors: people.flatMap(([id, p]) => (p.out || p.ghost === true ? [] : [id])),
    sheriffs: [
      ...(before?.sheriffs ?? []).filter((id) => !sheriffs.includes(id)),
      ...sheriffs,
    ],
  };
}

/**
 * Whose turn it is to be the sheriff: the next in the seats who never was, or
 * else whoever was it the longest ago. `null` before the first game.
 */
export function nextSheriff(
  players: readonly PlayerId[],
  { sheriffs }: Carried,
): PlayerId | null {
  const after = players.indexOf(sheriffs.at(-1) ?? '') + 1;
  const around = [...players.slice(after), ...players.slice(0, after)];
  return (
    around.find((id) => !sheriffs.includes(id)) ??
    sheriffs.find((id) => players.includes(id)) ??
    null
  );
}
