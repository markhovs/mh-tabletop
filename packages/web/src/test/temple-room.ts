import { temple } from '@mh-tabletop/game-temple';
import type { RoomView } from '@mh-tabletop/platform';

import { gameEntry } from '../games';
import { crowd, type Played } from './crowd';
import { playingView } from './fixtures';

const found = gameEntry('temple');
if (found === undefined) throw new Error('the game is registered');
export const entry = found;

export type State = ReturnType<typeof temple.create>;

const idsOf = (players: number) => crowd(players).map(({ id }) => id);

/** A new game: everyone looks at what they have. */
export const begin = (players: number, seed = 'temple') =>
  temple.create(idsOf(players), seed, {});

/** What the room shows of it. */
export function seenBy(state: State, you: string | null = 'seat_ana'): RoomView<unknown> {
  const result = temple.result(state);
  return playingView({
    gameId: 'temple',
    phase: result === null ? 'playing' : 'finished',
    seats: crowd(state.players.length),
    players: state.players,
    you,
    watcher: you === null ? 'watcher' : null,
    turn: null,
    game: temple.viewFor(state, you),
    result,
  });
}

export function act(state: State, player: string, intent: unknown): State {
  const next = temple.apply(state, player, temple.intentSchema.parse(intent));
  if (!next.ok) throw new Error(next.error.message);
  return next.state;
}

export const everyoneReady = (state: State, but: readonly string[] = []) =>
  state.players
    .filter((id) => !state.ready.includes(id) && !but.includes(id))
    .reduce((now, id) => act(now, id, { type: 'ready' }), state);

/** Everyone looked, and Ana has the key. */
export const opening = (players: number, seed?: string): State => ({
  ...everyoneReady(begin(players, seed)),
  key: 'seat_ana',
});

/** Puts `what` behind someone's door. */
export const hide = (
  state: State,
  of: string,
  door: number,
  what: 'gold' | 'fire' | 'empty',
): State => ({
  ...state,
  doors: {
    ...state.doors,
    [of]: (state.doors[of] ?? []).map((d, i) => (i === door ? { ...d, holds: what } : d)),
  },
});

/** The game as Ana plays it. */
export const played = (start: State): Played<State> => ({
  start,
  view: (state) => seenBy(state),
  move: (state, intent) => act(state, 'seat_ana', intent),
});
