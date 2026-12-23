import type { FinishedGame, PlayerId } from '@mh-tabletop/platform';

/** How the games that `id` played went, oldest first: whether each was won. */
export const gamesOf = (games: readonly FinishedGame[], id: PlayerId): boolean[] =>
  games
    .filter(({ players }) => players.some((player) => player.id === id))
    .map(({ winners }) => winners.includes(id));
