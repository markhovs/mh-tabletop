import type { FinishedGame, PlayerId } from '@mh-tabletop/platform';

import type { Role, TempleSummary } from './types';

/** A kept summary, if it is one this version understands. */
function read({
  summary,
}: FinishedGame): Pick<TempleSummary, 'side' | 'guardians'> | null {
  if (typeof summary !== 'object' || summary === null) return null;
  const { side, guardians } = summary as Record<string, unknown>;
  if (side !== 'adventurer' && side !== 'guardian') return null;
  if (!Array.isArray(guardians)) return null;
  return { side, guardians: guardians.filter((id) => typeof id === 'string') };
}

/** How often each side won at the table. */
export function sidesOf(games: readonly FinishedGame[]): Record<Role, number> {
  const sides: Record<Role, number> = { adventurer: 0, guardian: 0 };
  for (const game of games) {
    const kept = read(game);
    if (kept !== null) sides[kept.side] += 1;
  }
  return sides;
}

/** How often `id` was a guardian, and how often the guardians won then. */
export function asGuardian(games: readonly FinishedGame[], id: PlayerId) {
  const theirs = games.map(read).filter((kept) => kept?.guardians.includes(id));
  return {
    games: theirs.length,
    won: theirs.filter((kept) => kept?.side === 'guardian').length,
  };
}
