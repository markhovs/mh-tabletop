import { z } from 'zod';

import type { GameModule } from '../game';

/** A minimal public-information game for platform tests: add 1–3, first to 10 wins. */
export interface CounterState {
  players: string[];
  total: number;
  turn: number;
  winner: string | null;
}

export interface CounterIntent {
  add: 1 | 2 | 3;
}

const TARGET = 10;

export const counterGame: GameModule<CounterState, CounterIntent, CounterState> = {
  id: 'counter',
  title: 'Counter',
  minPlayers: 2,
  maxPlayers: 4,
  intentSchema: z.strictObject({
    add: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  }),
  create: (players) => ({ players: [...players], total: 0, turn: 0, winner: null }),
  apply(state, player, intent) {
    if (state.winner !== null) {
      return { ok: false, error: { code: 'finished', message: 'The game is over.' } };
    }
    if (player !== state.players[state.turn % state.players.length]) {
      return { ok: false, error: { code: 'not_your_turn', message: 'Not your turn.' } };
    }
    const total = state.total + intent.add;
    return {
      ok: true,
      state: {
        ...state,
        total,
        turn: state.turn + 1,
        winner: total >= TARGET ? player : null,
      },
    };
  },
  viewFor: (state) => state,
  activePlayers: (state) =>
    state.winner === null ? [state.players[state.turn % state.players.length] ?? ''] : [],
  turnKey: (state) => String(state.turn),
  result: (state) => (state.winner === null ? null : { winners: [state.winner] }),
  legalIntents: (state) =>
    state.winner === null ? [{ add: 1 }, { add: 2 }, { add: 3 }] : [],
};
