import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import type { GameModule } from '../game';
import { parseClientMessage, zClientMessage } from '../protocol';
import { counterGame } from '../testing/counter-game';
import { testTable } from '../testing/table';

const waving = {
  ...counterGame,
  signalSchema: z.strictObject({ wave: z.int().min(0).max(3) }),
} as GameModule<unknown, unknown, unknown>;
const wave = { t: 'signal', signal: { wave: 2 } } as const;

describe('a signal', () => {
  it('is something a page may say', () => {
    expect(zClientMessage.parse(wave)).toEqual(wave);
    expect(parseClientMessage(JSON.stringify({ ...wave, loud: true }))).toMatchObject({
      ok: false,
      of: 'signal',
    });
  });

  it('reaches everyone from any player, whoever’s turn it is, and changes nothing', () => {
    const t = testTable({ game: waving });
    const before = t.state();
    for (const name of ['Host', 'Ana', 'Ben'])
      expect(t.from(name, wave).out).toEqual([
        { to: 'all', msg: { t: 'signal', from: t.seat(name).id, signal: { wave: 2 } } },
      ]);
    expect(t.state()).toBe(before);
  });

  it('that the game doesn’t know goes nowhere, without a word', () => {
    const t = testTable({ game: waving });
    for (const signal of [{ wave: 4 }, { wave: 1, more: 'x' }, 'wave', null])
      expect(t.from('Ana', { t: 'signal', signal }).out).toEqual([]);
    expect(testTable().from('Ana', wave).out).toEqual([]);
  });

  it('is only for those who play, while they do', () => {
    expect(testTable({ game: waving, started: false }).from('Ana', wave).out).toEqual([]);
    const t = testTable({ game: waving });
    t.playOut();
    expect(t.from('Ana', wave).out).toEqual([]);
    t.join('Dana');
    expect(t.from('Dana', wave).out).toEqual([]);
    const { out } = testTable({ game: waving }).stranger('conn-x', wave);
    expect(out).toMatchObject([{ msg: { t: 'error', code: 'bad_message' } }]);
  });
});
