import { describe, expect, it } from 'vitest';

import { FLIGHT_TIME } from '../script';
import { score } from './score';

describe('the sound of a scene', () => {
  it('deals a card from the deck and lets it land on the table', () => {
    expect(
      score([
        { at: 0, act: { do: 'fly', card: 'c1', from: 'deck', to: { table: 'p2' } } },
      ]),
    ).toEqual([
      { at: 0, sound: 'dealt', who: null },
      { at: FLIGHT_TIME, sound: 'down', who: 'p2' },
    ]);
  });

  it('throws a played card, and hears it land on the pile', () => {
    expect(
      score([
        { at: 100, act: { do: 'fly', card: 'c1', from: { hand: 'p1' }, to: 'discard' } },
      ]),
    ).toEqual([
      { at: 100, sound: 'whoosh', who: 'p1' },
      { at: 100 + FLIGHT_TIME, sound: 'down', who: null },
    ]);
  });

  it('lets a card into a hand without a sound of landing', () => {
    expect(
      score([
        {
          at: 0,
          act: { do: 'fly', card: null, from: { hand: 'p2' }, to: { hand: 'p1' } },
        },
      ]),
    ).toEqual([{ at: 0, sound: 'whoosh', who: 'p2' }]);
  });

  it('fires each weapon as itself, the first one without a weapon', () => {
    expect(
      score([
        { at: 0, act: { do: 'shoot', by: 'p1', at: 'p2', gun: 'range3' } },
        { at: 170, act: { do: 'shoot', by: 'p1', at: null, gun: null } },
      ]),
    ).toEqual([
      { at: 0, sound: 'shot', who: 'p1', gun: 'range3' },
      { at: 170, sound: 'shot', who: 'p1', gun: null },
    ]);
  });

  it('hears what happens to people where they sit', () => {
    const who = 'p3';
    expect(
      score([
        { at: 0, act: { do: 'dodge', who, by: 'p1' } },
        { at: 1, act: { do: 'hit', who, lives: 2 } },
        { at: 2, act: { do: 'heal', who } },
        { at: 3, act: { do: 'fuse', who, card: 'c9' } },
        { at: 4, act: { do: 'blast', who } },
        { at: 5, act: { do: 'out', who } },
        { at: 6, act: { do: 'bars', who, how: 'shut' } },
        { at: 7, act: { do: 'bars', who, how: 'held' } },
        { at: 8, act: { do: 'bars', who, how: 'open' } },
        { at: 9, act: { do: 'nail', who } },
        { at: 10, act: { do: 'star', who } },
      ]).map(({ sound, who: from }) => `${sound} ${from}`),
    ).toEqual(
      [
        'whiz',
        'thud',
        'clink',
        'fuse',
        'blast',
        'bell',
        'shut',
        'held',
        'open',
        'nail',
        'star',
      ].map((sound) => `${sound} p3`),
    );
  });

  it('hears a duel from whoever calls it', () => {
    expect(score([{ at: 0, act: { do: 'duel', by: 'p1', at: 'p2' } }])).toEqual([
      { at: 0, sound: 'duel', who: 'p1' },
    ]);
  });

  it('puts a flipped card down as it is held up, and says nothing of your role', () => {
    expect(
      score([
        { at: 0, act: { do: 'show', card: 'c4', to: 'discard' } },
        { at: 900, act: { do: 'role', who: 'p1', role: 'sheriff' } },
      ]),
    ).toEqual([{ at: 0, sound: 'down', who: null }]);
  });

  it('is in the order the sounds begin', () => {
    const notes = score([
      { at: 0, act: { do: 'fly', card: 'c1', from: { hand: 'p1' }, to: 'discard' } },
      { at: 200, act: { do: 'shoot', by: 'p1', at: 'p2', gun: null } },
    ]);
    expect(notes.map(({ at }) => at)).toEqual([0, 200, FLIGHT_TIME]);
  });
});
