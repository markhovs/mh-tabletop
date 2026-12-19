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

  it('tries the moves nobody waits for, too', () => {
    const others = (state: CounterState) =>
      state.players.filter((p) => !counterGame.activePlayers(state).includes(p));
    const broken: GameModule<CounterState, CounterIntent, CounterState> = {
      ...counterGame,
      optionalPlayers: others,
      apply: (state, player, intent) =>
        others(state).includes(player)
          ? { ok: false, error: { code: 'nope', message: 'waving is refused' } }
          : counterGame.apply(state, player, intent),
    };
    expect(() => fuzzGame(broken, { games: 5, players: 2, seed: 'optional' })).toThrow(
      /waving is refused/,
    );
  });

  it('tries every player who is waited for, not only the first', () => {
    const broken: GameModule<CounterState, CounterIntent, CounterState> = {
      ...counterGame,
      activePlayers: (state) => [...state.players],
      apply: (state, player, intent) =>
        player === 'p1'
          ? counterGame.apply({ ...state, turn: 0 }, player, intent)
          : { ok: false, error: { code: 'nope', message: 'the second is refused' } },
    };
    expect(() => fuzzGame(broken, { games: 5, players: 2, seed: 'every' })).toThrow(
      /the second is refused/,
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
