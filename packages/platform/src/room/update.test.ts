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
      endedByUpdate: true,
    });
    expect(views.Ana).toMatchObject({
      phase: 'finished',
      game: null,
      endedByUpdate: true,
    });
    t.from('Host', { t: 'rematch' });
    expect(t.state()).toMatchObject({
      phase: 'playing',
      gameVersion: 2,
      endedByUpdate: false,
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
      endedByUpdate: true,
    });
  });

  it('goes on when the rules kept their version', () => {
    const t = testTable({ game: rules(3) });
    t.from('Host', { t: 'intent', intent: { add: 1 } });
    const game = t.state().game;
    t.update(rules(3));
    t.away('Ana');
    expect(t.state()).toMatchObject({ phase: 'playing', game, endedByUpdate: false });
  });

  it('counts games saved before versions as the first version', () => {
    const t = testTable({ game: rules(1) });
    const { gameVersion: _, endedByUpdate: __, ...saved } = t.state();
    t.load(saved, restoreRoom);
    t.away('Ana');
    expect(t.state()).toMatchObject({ phase: 'playing', gameVersion: 1 });
  });
});
