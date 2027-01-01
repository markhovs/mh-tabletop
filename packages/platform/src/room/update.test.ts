import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { counterGame } from '../testing/counter-game';
import { testTable, viewsIn } from '../testing/table';
import { restoreRoom } from './core';

type AnyGame = GameModule<unknown, unknown, unknown>;
const rules = (version: number) => ({ ...counterGame, version }) as unknown as AnyGame;

describe('a game whose rules changed with an update', () => {
  it('ends, says why, and makes way for the next one', () => {
    const t = testTable({ game: rules(1) });
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    t.away('Ana');
    t.update(rules(2));
    const views = viewsIn(t.back('Ana'));
    expect(t.state()).toMatchObject({
      phase: 'finished',
      game: null,
      turn: null,
      endedBy: 'update',
    });
    expect(views.Ana).toMatchObject({
      phase: 'finished',
      game: null,
      endedBy: 'update',
    });
    t.from('Host', { t: 'rematch' });
    expect(t.state()).toMatchObject({
      phase: 'playing',
      gameVersion: 2,
      endedBy: null,
    });
    expect(t.state().game).not.toBeNull();
  });

  it('also clears a finished game, which the new rules can’t show', () => {
    const t = testTable({ game: rules(1) });
    t.playOut();
    t.update(rules(2));
    t.from('Host', { t: 'ready', ready: true });
    expect(t.state()).toMatchObject({
      phase: 'finished',
      game: null,
      endedBy: 'update',
    });
  });

  it('goes on when the rules kept their version', () => {
    const t = testTable({ game: rules(3) });
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    const game = t.state().game;
    t.update(rules(3));
    t.away('Ana');
    expect(t.state()).toMatchObject({ phase: 'playing', game, endedBy: null });
  });

  it('counts games saved before versions as the first version', () => {
    const t = testTable({ game: rules(1) });
    const { gameVersion: _, endedBy: __, ...saved } = t.state();
    t.load(saved, restoreRoom);
    t.away('Ana');
    expect(t.state()).toMatchObject({ phase: 'playing', gameVersion: 1 });
  });
});

it('forgets options that an update took away, so the settings can still change', () => {
  const rounds = {
    key: 'rounds',
    label: 'Rounds',
    kind: 'choice',
    choices: [
      { value: 1, label: '1' },
      { value: 3, label: '3' },
    ],
    default: 3,
  } as const;
  const jokers = {
    key: 'jokers',
    label: 'Jokers',
    kind: 'toggle',
    default: false,
  } as const;
  const before = { ...counterGame, options: [rounds, jokers] } as unknown as AnyGame;
  const t = testTable({
    game: before,
    started: false,
    settings: { options: { rounds: 3, jokers: true } },
  });
  t.update({
    ...counterGame,
    options: [{ ...rounds, choices: [{ value: 1, label: '1' }], default: 1 }, jokers],
  } as unknown as AnyGame);
  const shown = viewsIn(t.from('Ana', { t: 'ready', ready: true })).Host?.settings;
  expect(shown?.options).toEqual({ jokers: true });
});
