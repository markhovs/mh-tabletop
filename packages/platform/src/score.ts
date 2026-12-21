import type { FinishedGame } from './protocol';

/** How one person has done at a table. */
export interface TallyRow {
  id: string;
  /** Their name now, or the one they last played under if they left. */
  name: string;
  won: number;
  played: number;
  /** They still have a seat at the table. */
  here: boolean;
}

/**
 * Everyone who has played at the table, most wins first; among equal wins,
 * whoever needed fewer games, then those still here in seat order, then those
 * who left in the order they first played.
 */
export function tallyOf(
  games: readonly FinishedGame[],
  seats: readonly { id: string; name: string }[],
): TallyRow[] {
  const rows = new Map<string, TallyRow>();
  for (const { players, winners } of games) {
    for (const { id, name } of players) {
      const row = rows.get(id) ?? { id, name, won: 0, played: 0, here: false };
      rows.set(id, {
        ...row,
        name,
        played: row.played + 1,
        won: row.won + (winners.includes(id) ? 1 : 0),
      });
    }
  }
  const order = [...seats.map((s) => s.id), ...rows.keys()];
  const place = (id: string) => order.indexOf(id);
  return [...rows.values()]
    .map((row) => {
      const seat = seats.find((s) => s.id === row.id);
      return seat === undefined ? row : { ...row, name: seat.name, here: true };
    })
    .sort((a, b) => b.won - a.won || a.played - b.played || place(a.id) - place(b.id));
}
