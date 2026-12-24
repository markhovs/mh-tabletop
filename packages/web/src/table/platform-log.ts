import type { CutShort, Move, RoomView } from '@mh-tabletop/platform';
import type { LogEntry } from '@mh-tabletop/ui';

type Seat = RoomView<unknown>['seats'][number];

/** "Ana", "Ana and Cy", "Ana, Ben and Cy". */
export function namesList(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Why a game ended before its time, after "ended". */
export const CUT_SHORT: Record<CutShort, string> = {
  update: 'with an update',
  absence: 'because everyone had left',
};

/** Seats that moved to another device since `prev`, or all the room remembers. */
export function newMoves(
  prev: RoomView<unknown> | null,
  next: RoomView<unknown>,
): readonly Move[] {
  const known = new Set(prev?.moves.map((move) => move.id));
  return next.moves.filter((move) => !known.has(move.id));
}

export const moveText = ({ name, by }: Move) =>
  `${name} is now on another device, allowed by ${by}`;

/**
 * What happened at the table between two views: arrivals, departures, seats on
 * another device, seats emptied and taken, ready marks, a new host, changed
 * settings, starts and results.
 */
export function platformLog(
  prev: RoomView<unknown> | null,
  next: RoomView<unknown>,
): LogEntry[] {
  const moves = newMoves(prev, next).map((move) => ({
    id: move.id,
    text: moveText(move),
  }));
  if (prev === null) return moves;
  const before = new Map(prev.seats.map((s) => [s.id, s]));
  const after = new Set(next.seats.map((s) => s.id));
  const entries: LogEntry[] = [...moves];
  const add = (text: string, seatId?: string) =>
    entries.push(
      seatId === undefined
        ? { id: text, text }
        : { id: `${text}:${seatId}`, text, seatId },
    );

  for (const seat of next.seats) {
    const was = before.get(seat.id);
    if (was === undefined) add('joined', seat.id);
    // Whole sentences: a seat's name goes with whoever sits in it.
    else if (seat.open && !was.open) add(`${seat.name} was removed`);
    else if (was.open && !seat.open) add(`${seat.name} took ${was.name}’s seat`);
    else if (seat.ready && !was.ready && next.phase === 'lobby') add('is ready', seat.id);
  }
  const waited = new Set(prev.watchers.filter((w) => w.next).map((w) => w.id));
  for (const { id, name, next: joins } of next.watchers) {
    if (joins && !waited.has(id)) add(`${name} joins the next game`);
  }
  // A whole sentence: the next view no longer has the seat to name it by.
  // One nobody sat in was cleared away for the next game: no news.
  for (const seat of prev.seats) {
    if (!after.has(seat.id) && !seat.open) add(`${seat.name} left`);
  }

  if (next.hostSeatId !== prev.hostSeatId) add('is the host now', next.hostSeatId);

  // Before the first game the host is still setting up.
  const changed =
    next.password !== prev.password ||
    JSON.stringify(next.settings) !== JSON.stringify(prev.settings);
  if (changed && next.phase !== 'lobby') add('changed the settings', next.hostSeatId);

  if (next.phase === 'playing' && prev.phase === 'lobby') add('Game started');
  // By its number, so a rematch isn't missed along with the end of the game before.
  const rematch = prev.gameNumber > 0 && next.gameNumber > prev.gameNumber;
  if (rematch) add('Rematch started');
  if (next.phase === 'finished' && (rematch || prev.phase !== 'finished')) {
    const names = (next.result?.winners ?? []).map(
      (id) => next.seats.find((s) => s.id === id)?.name ?? 'Someone',
    );
    if (next.endedBy !== null) add(`The game ended ${CUT_SHORT[next.endedBy]}`);
    else add(names.length === 0 ? 'Nobody won' : `${namesList(names)} won`);
  }
  return entries;
}

export const nameIn = (seats: readonly Seat[]) => (seatId: string) =>
  seats.find((s) => s.id === seatId)?.name ?? 'Someone';

/** An entry as a sentence: the seat's name, then what it did. */
export const describeEntry = ({ seatId, text }: LogEntry, seats: readonly Seat[]) =>
  seatId === undefined ? text : `${nameIn(seats)(seatId)} ${text}`;
