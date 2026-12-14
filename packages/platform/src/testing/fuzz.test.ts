import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { type CounterIntent, type CounterState, counterGame } from './counter-game';
import { fuzzGame } from './fuzz';

describe('fuzzGame', () => {
  it('plays the counter game to the end and replays it exactly', () => {
    expect(() =>
      fuzzGame(counterGame, { games: 200, players: 3, seed: 'fuzz' }),
    ).not.toThrow();
  });

  it('fails when a legal intent is refused', () => {
    const broken: GameModule<CounterState, CounterIntent, CounterState> = {
      ...counterGame,
      apply: (state, player, intent) =>
        intent.add === 3
          ? { ok: false, error: { code: 'nope', message: 'three is refused' } }
          : counterGame.apply(state, player, intent),
    };
    expect(() => fuzzGame(broken, { games: 50, players: 2, seed: 'broken' })).toThrow(
      /three is refused/,
    );
  });

  it('fails when a game never finishes', () => {
    const endless: GameModule<CounterState, CounterIntent, CounterState> = {
      ...counterGame,
      result: () => null,
      apply: (state) => ({ ok: true, state: { ...state, turn: state.turn + 1 } }),
      legalIntents: () => [{ add: 1 }],
      activePlayers: (state) => [state.players[state.turn % state.players.length] ?? ''],
    };
    expect(() => fuzzGame(endless, { games: 1, players: 2, seed: 'endless' })).toThrow(
      /did not finish/,
    );
  });
});
