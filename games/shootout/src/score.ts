import type { FinishedGame, PlayerId } from '@mh-tabletop/platform';

import type { ShootoutState, Side } from './types';

/** What the table's score keeps of a finished shootout, beside who played and who won. */
export interface ShootoutSummary {
  side: Side;
  /** `null` in a game for three, which has none. */
  sheriff: PlayerId | null;
}

const SIDES: readonly Side[] = ['law', 'outlaws', 'renegade'];

export function summaryOf(s: ShootoutState): ShootoutSummary | null {
  const sheriff = Object.entries(s.people).find(([, p]) => p.role === 'sheriff')?.[0];
  return s.won === null ? null : { side: s.won.side, sheriff: sheriff ?? null };
}

/** A kept summary, if it is one this version understands. */
function read({ summary }: FinishedGame): ShootoutSummary | null {
  if (typeof summary !== 'object' || summary === null) return null;
  const { side, sheriff } = summary as Record<string, unknown>;
  return SIDES.includes(side as Side) && (typeof sheriff === 'string' || sheriff === null)
    ? { side: side as Side, sheriff }
    : null;
}

/** How often each side won at the table. */
export function sidesOf(games: readonly FinishedGame[]): Record<Side, number> {
  const sides: Record<Side, number> = { law: 0, outlaws: 0, renegade: 0 };
  for (const game of games) {
    const kept = read(game);
    if (kept !== null) sides[kept.side] += 1;
  }
  return sides;
}

/** How often `id` was the sheriff, and how often the law won then. */
export function sheriffOf(
  games: readonly FinishedGame[],
  id: PlayerId,
): { games: number; won: number } {
  const theirs = games.map(read).filter((kept) => kept?.sheriff === id);
  return {
    games: theirs.length,
    won: theirs.filter((kept) => kept?.side === 'law').length,
  };
}
