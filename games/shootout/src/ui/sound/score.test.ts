import { describe, expect, it } from 'vitest';

import { shootout } from '../../rules';
import { does, table } from '../../testing';
import type { CardKind, ShootoutState } from '../../types';
import { FLIGHT_TIME } from '../script';
import { changes, score } from './score';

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

  it('hears an event arrive, as it turns up', () => {
    expect(score([{ at: 200, act: { do: 'arrive', event: 'train' } }])).toEqual([
      { at: 300, sound: 'arrival', event: 'train', who: null },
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

  it('hears a card as itself when it is played, and as a card when it is thrown away', () => {
    const from = { hand: 'p1' };
    expect(
      score([
        {
          at: 0,
          act: { do: 'fly', card: 'whisky-0', from, to: 'discard', how: 'played' },
        },
        { at: 1000, act: { do: 'fly', card: 'whisky-0', from, to: 'discard' } },
      ]),
    ).toEqual([
      { at: 0, sound: 'whoosh', who: 'p1' },
      { at: FLIGHT_TIME, sound: 'card', kind: 'whisky', who: null },
      { at: 1000, sound: 'whoosh', who: 'p1' },
      { at: 1000 + FLIGHT_TIME, sound: 'down', who: null },
    ]);
  });

  it('readies what is laid, and hears what is used later only then', () => {
    const lands = (card: string, how: 'laid' | 'played') =>
      score([
        {
          at: 0,
          act: { do: 'fly', card, from: { hand: 'p1' }, to: { table: 'p1' }, how },
        },
      ]).at(-1);
    expect(lands('range3-0', 'laid')).toMatchObject({ sound: 'card', kind: 'range3' });
    expect(lands('canteen-0', 'laid')).toMatchObject({ sound: 'down' });
    expect(lands('canteen-0', 'played')).toMatchObject({
      sound: 'card',
      kind: 'canteen',
    });
    // Its shot is what is heard of it.
    expect(lands('buffalo-rifle-0', 'played')).toMatchObject({ sound: 'down' });
  });

  it('stops a bullet with whatever stopped it', () => {
    const saved = (kind: CardKind) =>
      score([{ at: 0, act: { do: 'dodge', who: 'p3', by: 'p1', with: kind } }]);
    expect(saved('bible')).toEqual([{ at: 0, sound: 'saved', kind: 'bible', who: 'p3' }]);
    expect(saved('sidestep')).toMatchObject([{ sound: 'saved', kind: 'sidestep' }]);
    expect(saved('dodge')).toMatchObject([{ sound: 'whiz' }]);
  });

  it('hears one burst of the gatling for all its shots', () => {
    const shots = [0, 1, 2].map((round) => ({
      at: round * 170,
      act: { do: 'shoot', by: 'p1', at: null, gun: null, round } as const,
    }));
    expect(score(shots)).toEqual([{ at: 0, sound: 'gatling', who: 'p1' }]);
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
        { at: 0, act: { do: 'dodge', who, by: 'p1', with: 'dodge' } },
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
      ])
        .toSorted((a, b) => Number(b.who === null) - Number(a.who === null))
        .map(({ sound, who: from }) => `${sound} ${from}`),
    ).toEqual([
      // A nail means the game is opening: the doors swing first.
      'door null',
      'shuffle null',
      ...[
        'whiz',
        'thud',
        'life',
        'fuse',
        'blast',
        'bell',
        'shut',
        'held',
        'open',
        'nail',
        'star',
      ].map((sound) => `${sound} p3`),
    ]);
  });

  it('hears a fist miss through the air, a life given up, and an ability borrowed', () => {
    const who = 'p3';
    expect(
      score([
        { at: 0, act: { do: 'dodge', who, by: 'p1', with: 'barrel', bare: true } },
        { at: 1, act: { do: 'spend', who } },
        { at: 2, act: { do: 'borrow', who } },
      ]).map(({ sound }) => sound),
    ).toEqual(['whoosh', 'tink', 'borrow']);
  });

  it('opens a game with the saloon doors swinging, before the posters go up', () => {
    const notes = score([
      { at: 200, act: { do: 'nail', who: 'p1' } },
      { at: 310, act: { do: 'nail', who: 'p2' } },
    ]);
    expect(notes[0]).toEqual({ at: 0, sound: 'door', who: null });
    // The deck is shuffled as they swing.
    expect(notes.filter(({ sound }) => sound === 'shuffle')).toHaveLength(1);
    expect(notes.filter(({ sound }) => sound === 'door')).toHaveLength(1);
    expect(score([{ at: 0, act: { do: 'star', who: 'p1' } }])).toEqual([
      { at: 0, sound: 'star', who: 'p1' },
    ]);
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
        { at: 900, act: { do: 'role', who: 'p1', role: 'sheriff', three: false } },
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

describe('the sound of how the game stands', () => {
  const start = table({ ana: { role: 'sheriff' }, ben: {}, cy: {}, dana: {} });
  const view = (s: ShootoutState, id: string) => shootout.viewFor(s, id);
  const won = (
    s: ShootoutState,
    side: 'law' | 'outlaws' | 'renegade',
  ): ShootoutState => ({
    ...s,
    won: { side, players: [] },
  });

  it('rings for you when the turn comes to you, once the scene is over', () => {
    const next = does(start, 'ana', { type: 'end' });
    expect(changes(view(start, 'ben'), view(next, 'ben'), 900)).toEqual([
      { at: 900, sound: 'chime', who: null },
    ]);
    expect(changes(view(start, 'cy'), view(next, 'cy'), 900)).toEqual([]);
    expect(changes(view(next, 'ben'), view(next, 'ben'), 900)).toEqual([]);
  });

  it('plays the winning side’s tune as the game ends, for everyone, and nothing else', () => {
    for (const side of ['law', 'outlaws', 'renegade'] as const) {
      const over = won(does(start, 'ana', { type: 'end' }), side);
      for (const id of ['ana', 'ben']) {
        expect(changes(view(start, id), view(over, id), 1200)).toEqual([
          { at: 1200 + 400, sound: side, who: null },
        ]);
      }
    }
    const over = won(start, 'law');
    expect(changes(view(over, 'ana'), view(over, 'ana'), 0)).toEqual([]);
  });

  it('is silent for someone watching, whose turn never comes', () => {
    const next = does(start, 'ana', { type: 'end' });
    expect(
      changes(shootout.viewFor(start, null), shootout.viewFor(next, null), 0),
    ).toEqual([]);
  });
});
