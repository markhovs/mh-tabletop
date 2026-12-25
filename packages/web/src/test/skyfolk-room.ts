import { skyfolk } from '@mh-tabletop/game-skyfolk';
import type { RoomView } from '@mh-tabletop/platform';

import { gameEntry } from '../games';
import { crowd, type Played } from './crowd';
import { playingView } from './fixtures';

const found = gameEntry('skyfolk');
if (found === undefined) throw new Error('the game is registered');
export const entry = found;

export type State = ReturnType<typeof skyfolk.create>;

export const ANA = 'seat_ana';
export const BEN = 'seat_bartholomew';
export const CLEO = 'seat_cleo';
/** Acts after Ana in a game of five or six. */
export const DEV = 'seat_dev';

/** The first flight, where everyone has their homes: Ana acts in the third turn. */
export function begin(players: 3 | 4 | 5 | 6, given: Partial<State> = {}): State {
  const ids = crowd(players).map(({ id }) => id);
  const state = skyfolk.create(ids, 'skyfolk', { board: 'first' });
  return {
    ...state,
    turn: ANA,
    turns: 3,
    rolled: true,
    step: { kind: 'act' },
    happened: [],
    ...given,
    hands: { ...state.hands, ...given.hands },
    cards: { ...state.cards, ...given.cards },
  };
}

/** What the room shows of it. */
export function seenBy(state: State, you: string | null = ANA): RoomView<unknown> {
  const result = skyfolk.result(state);
  return playingView({
    gameId: 'skyfolk',
    phase: result === null ? 'playing' : 'finished',
    seats: crowd(state.players.length),
    players: crowd(state.players.length).map(({ id }) => id),
    you,
    watcher: you === null ? 'watcher' : null,
    turn: null,
    game: skyfolk.viewFor(state, you),
    result,
  });
}

export function act(state: State, player: string, intent: object): State {
  const next = skyfolk.apply(state, player, skyfolk.intentSchema.parse(intent));
  if (!next.ok) throw new Error(next.error.message);
  return next.state;
}

/** The game as one of them plays it. */
export const played = (start: State, you = ANA): Played<State> => ({
  start,
  view: (state) => seenBy(state, you),
  move: (state, intent) => act(state, you, intent as object),
});
