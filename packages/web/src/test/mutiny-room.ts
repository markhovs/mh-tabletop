import { mutiny } from '@mh-tabletop/game-mutiny';
import type { RoomView } from '@mh-tabletop/platform';

import { gameEntry } from '../games';
import { crowd, type Played } from './crowd';
import { playingView } from './fixtures';

const found = gameEntry('mutiny');
if (found === undefined) throw new Error('the game is registered');
export const entry = found;

export type State = ReturnType<typeof mutiny.create>;
type Character = State['deck'][number];

export const idsOf = (players: number) => crowd(players).map(({ id }) => id);

/** A new game in which Ana begins; her crew and everyone else's is as given, where it is. */
export function begin(
  players: number,
  {
    crew = {},
    cells = {},
    options = {},
  }: {
    crew?: Record<string, readonly [Character, Character]>;
    cells?: Record<string, number>;
    options?: { pick?: boolean };
  } = {},
): State {
  const state = mutiny.create(idsOf(players), 'mutiny', options, { winner: 'seat_ana' });
  const given = Object.entries(crew).map(
    ([id, held]): [string, State['hands'][string]] => [
      id,
      held.map((who) => ({ who, lost: false })),
    ],
  );
  return {
    ...state,
    hands: { ...state.hands, ...Object.fromEntries(given) },
    cells: { ...state.cells, ...cells },
  };
}

/** What the room shows of it. */
export function seenBy(state: State, you: string | null = 'seat_ana'): RoomView<unknown> {
  const result = mutiny.result(state);
  return playingView({
    gameId: 'mutiny',
    phase: result === null ? 'playing' : 'finished',
    seats: crowd(state.players.length),
    players: state.players,
    you,
    watcher: you === null ? 'watcher' : null,
    turn: null,
    game: mutiny.viewFor(state, you),
    result,
  });
}

/** Someone answers what is asked now. */
export function act(state: State, player: string, answer: object): State {
  const intent = mutiny.intentSchema.parse({ step: state.asked, ...answer });
  const next = mutiny.apply(state, player, intent);
  if (!next.ok) throw new Error(next.error.message);
  return next.state;
}

/** Everyone who is still asked lets it pass, but for `but`. */
export const pass = (state: State, but: readonly string[] = []): State =>
  mutiny
    .activePlayers(state)
    .filter((id) => !but.includes(id))
    .reduce((now, id) => act(now, id, { type: 'pass' }), state);

/** Someone turns over what they have first. */
export const lose = (state: State, player: string): State =>
  act(state, player, {
    type: 'lose',
    card: state.hands[player]?.findIndex(({ lost }) => !lost) ?? 0,
  });

/** The game as Ana plays it. */
export const played = (start: State): Played<State> => ({
  start,
  view: (state) => seenBy(state),
  move: (state, intent) => act(state, 'seat_ana', intent as object),
});
