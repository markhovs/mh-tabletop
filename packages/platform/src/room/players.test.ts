import { describe, expect, it } from 'vitest';

import type { GameModule } from '../game';
import { DEFAULT_SETTINGS, type RoomSettings } from '../protocol';
import { counterGame } from '../testing/counter-game';
import { errorTo, testTable } from '../testing/table';

/** The counter game, which seats more and fewer with its crowd option: 3–4 people, or 2–5. */
const crowded = {
  ...counterGame,
  minPlayers: 2,
  maxPlayers: 5,
  options: [{ key: 'crowd', label: 'Crowd', kind: 'toggle', default: false }],
  players: (options) =>
    options.crowd === true ? { min: 2, max: 5 } : { min: 3, max: 4 },
} satisfies GameModule<unknown, unknown, unknown>;

const crowd = (on: boolean): RoomSettings => ({
  ...DEFAULT_SETTINGS,
  options: { crowd: on },
});

const table = (on: boolean, guests: string[]) =>
  testTable({ started: false, game: crowded, settings: crowd(on), guests });

describe('a game whose number of players depends on its options', () => {
  it('seats as many as these options allow, and no more', () => {
    const plain = table(false, ['Ana', 'Ben', 'Cy']);
    expect(errorTo(plain.join('Dana'), 'conn-Dana')?.code).toBe('room_full');
    const big = table(true, ['Ana', 'Ben', 'Cy']);
    expect(errorTo(big.join('Dana'), 'conn-Dana')).toBeNull();
    expect(errorTo(big.join('Eve'), 'conn-Eve')?.code).toBe('room_full');
  });

  it('starts with as few as these options allow, and no fewer', () => {
    const plain = table(false, ['Ana']);
    plain.ready();
    expect(errorTo(plain.from('Host', { t: 'start' }), 'conn-Host')).toEqual({
      code: 'not_ready',
      of: 'start',
    });
    const big = table(true, ['Ana']);
    big.ready();
    big.from('Host', { t: 'start' });
    expect(big.state().phase).toBe('playing');
  });

  it('plays the next game only with as many as the options allow', () => {
    const t = table(true, ['Ana']);
    t.ready();
    t.from('Host', { t: 'start' });
    t.playOut();
    t.from('Host', { t: 'settings', settings: crowd(false) });
    expect(errorTo(t.from('Host', { t: 'rematch' }), 'conn-Host')?.code).toBe(
      'not_ready',
    );
  });

  it('keeps options that would leave someone without a seat', () => {
    const t = table(true, ['Ana', 'Ben', 'Cy', 'Dana']);
    expect(
      errorTo(t.from('Host', { t: 'settings', settings: crowd(false) }), 'conn-Host'),
    ).toEqual({
      code: 'illegal',
      of: 'settings',
    });
    expect(t.state().settings.options).toEqual({ crowd: true });
    t.from('Dana', { t: 'leave' });
    t.from('Host', { t: 'settings', settings: crowd(false) });
    expect(t.state().settings.options).toEqual({ crowd: false });
  });
});
