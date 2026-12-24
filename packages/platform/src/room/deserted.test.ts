import { describe, expect, it } from 'vitest';

import { errorTo, testTable, viewsIn } from '../testing/table';
import { desertedFor, restoreRoom } from './core';

const MINUTE = 60_000;
const END = { kind: 'abandon' } as const;

/** A running game that everyone has just left, Ben last. */
function left() {
  const t = testTable();
  t.from('Host', { t: 'intent', intent: { add: 1 } });
  t.away('Host');
  t.away('Ana');
  t.wait(MINUTE);
  t.away('Ben');
  return t;
}
const emptyFor = (t: ReturnType<typeof testTable>) => desertedFor(t.state(), t.now());

describe('a game everybody left', () => {
  it('counts as deserted ten minutes after the last player went', () => {
    const t = left();
    t.wait(10 * MINUTE - 1);
    expect(emptyFor(t)).toBeNull();
    t.wait(1);
    expect(emptyFor(t)).toBe(10 * MINUTE);
  });

  it('is not deserted while anyone is here, however long the others are away', () => {
    const t = testTable();
    t.away('Host');
    t.away('Ana');
    t.wait(60 * MINUTE);
    expect(emptyFor(t)).toBeNull();
  });

  it('has nothing to end in the lobby, or after the game', () => {
    const lobby = testTable({ started: false });
    const over = testTable();
    over.playOut();
    for (const t of [lobby, over]) {
      for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
      t.wait(60 * MINUTE);
      const before = t.state();
      expect(emptyFor(t)).toBeNull();
      expect(t.step(END).state).toBe(before);
    }
  });

  it('can be ended: nobody wins, it counts for no score, and everyone keeps their seat', () => {
    const t = testTable();
    t.playOut();
    t.from('Host', { t: 'rematch' });
    for (const name of ['Host', 'Ana', 'Ben']) t.away(name);
    t.wait(10 * MINUTE);
    const { seats, scores } = t.state();
    expect(scores).toHaveLength(1);
    t.step(END);
    expect(t.state()).toMatchObject({
      phase: 'finished',
      game: null,
      turn: null,
      endedBy: 'absence',
      seats,
      scores,
    });
    // Whoever comes back finds the score, and why the game is over.
    expect(viewsIn(t.back('Ana')).Ana).toMatchObject({
      phase: 'finished',
      game: null,
      result: null,
      endedBy: 'absence',
      scores,
    });
  });

  it('goes on when someone came back first', () => {
    const t = left();
    t.wait(10 * MINUTE);
    t.back('Ana');
    const before = t.state();
    t.step(END);
    expect(t.state()).toBe(before);
    expect(t.state().phase).toBe('playing');
  });

  it('makes way for a newcomer, who runs the table and can start the next one', () => {
    const t = left();
    t.wait(10 * MINUTE);
    expect(errorTo(t.join('Dana'), 'conn-Dana')?.code).toBe('already_started');
    t.step(END);
    t.join('Dana');
    expect(t.host()).toBe('Dana');
    t.from('Dana', { t: 'rematch' });
    expect(t.state()).toMatchObject({ phase: 'playing', endedBy: null });
  });

  it('keeps why a game ended in rooms saved before there was more than one reason', () => {
    const t = testTable();
    const { endedBy: _, ...saved } = t.state();
    t.load({ ...saved, endedByUpdate: true }, restoreRoom);
    expect(t.state().endedBy).toBe('update');
    expect(t.state()).not.toHaveProperty('endedByUpdate');
    t.load(saved, restoreRoom);
    expect(t.state().endedBy).toBeNull();
  });
});
