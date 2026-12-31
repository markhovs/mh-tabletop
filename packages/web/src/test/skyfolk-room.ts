import { skyfolk } from '@mh-tabletop/game-skyfolk';
import type { RoomView } from '@mh-tabletop/platform';

import { nextOnLine } from '../../../../games/skyfolk/src/lines';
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

/** A map of the open sky where everyone has placed their first cottages, and Ana an airship. */
export function setSail(
  players: 3 | 4 | 5 | 6,
  map: 'shores' | 'fog' | 'world' | 'lanterns' | 'kites' | 'roost' | 'wonders',
  given: Partial<State> = {},
): State {
  const ids = crowd(players).map(({ id }) => id);
  let state = skyfolk.create(ids, 'skyfolk', { map, board: 'free' });
  while (state.turns === 0) {
    const [player = ''] = skyfolk.activePlayers(state);
    const after = skyfolk.legalIntents(state, player).flatMap((intent) => {
      const next = skyfolk.apply(state, player, intent);
      return next.ok ? [next.state] : [];
    });
    const fleet = ({ airships = {} }: State) => Object.keys(airships).length;
    // A cottage where an airship can begin, and then the airship.
    const flies = (next: State) =>
      fleet(next) > fleet(state) ||
      skyfolk
        .legalIntents(next, player)
        .some((intent) => intent.type === 'place' && intent.airship === true);
    const next = after.find(flies) ?? after[0];
    if (next === undefined) throw new Error('nothing can be done');
    state = next;
  }
  return acting(state, given);
}

/** Ana's line of airships is at her lost home, with so many stormships in it. */
export function atLostHome(
  players: 3 | 4 | 5 | 6,
  stormships: number,
  given: Partial<State> = {},
): State {
  let state = setSail(players, 'roost', given);
  const line: number[] = [];
  for (;;) {
    const [edge] = nextOnLine(state, ANA);
    if (edge === undefined) break;
    line.push(edge);
    state = { ...state, airships: { ...state.airships, [edge]: ANA } };
  }
  return { ...state, stormships: line.slice(0, stormships) };
}

/** The first flight, where everyone has their homes: Ana acts in the third turn. */
export function begin(players: 3 | 4 | 5 | 6, given: Partial<State> = {}): State {
  const ids = crowd(players).map(({ id }) => id);
  return acting(skyfolk.create(ids, 'skyfolk', { board: 'first' }), given);
}

function acting(state: State, given: Partial<State>): State {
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
