import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
import {
  answers,
  givesIn,
  held,
  kinds,
  plays,
  refused,
  type TestSeat,
  table,
  waits,
  who,
} from './testing';
import type { ShootoutState } from './types';

const gone = { out: true };

/** Ana, the sheriff unless told otherwise, shoots Ben, who is on their last life. */
const hit = (ben: TestSeat, rest: Record<string, TestSeat> = {}) =>
  plays(
    table({
      ana: { hand: ['shot', 'beer'], table: ['scope'], ...rest.ana },
      ben: { lives: 1, hand: ['shot'], ...ben },
      cy: { ...rest.cy },
      dana: { ...rest.dana },
      eve: { ...rest.eve },
    }),
    'ana',
    'shot',
    { target: 'ben' },
  );

/** The same, with Ben taking the hit and letting the last chance go. */
const killed = (ben: TestSeat, rest: Record<string, TestSeat> = {}) =>
  givesIn(givesIn(hit(ben, rest), 'ben'), 'ben');

describe('the last life', () => {
  it('can be saved with a beer', () => {
    let s = givesIn(hit({ hand: ['beer'] }), 'ben');
    expect(waits(s)).toBe('last-chance ben');
    s = answers(s, 'ben', 'beer');
    expect(who(s, 'ben')).toMatchObject({ lives: 1, out: false, hand: [] });
    expect(waits(s)).toBe('play ana');
  });

  it('is not saved by anything else', () => {
    const s = givesIn(hit({ hand: ['saloon', 'dodge'] }), 'ben');
    for (const kind of ['saloon', 'dodge'] as const) {
      const card = held(s, 'ben', kind);
      expect(refused(s, 'ben', { type: 'answer', card })).toBe('wrong_card');
    }
    expect(who(givesIn(s, 'ben'), 'ben').out).toBe(true);
  });

  it('is gone at once when only two are left, where no beer helps', () => {
    const s = givesIn(
      hit({ role: 'renegade', hand: ['beer'] }, { cy: gone, dana: gone, eve: gone }),
      'ben',
    );
    expect(who(s, 'ben').out).toBe(true);
  });

  it('takes as many beers as lives are missing', () => {
    const blown = (hand: string[]) =>
      table(
        {
          ana: { role: 'outlaw', lives: 2, hand, table: ['dynamite'] },
          ben: { role: 'sheriff' },
          cy: {},
          dana: {},
        },
        { at: 'begin', deck: ['2♠'] },
      );
    const two = blown(['beer', 'beer']);
    expect(waits(two)).toBe('last-chance ana');
    const saved = answers(answers(two, 'ana', 'beer'), 'ana', 'beer');
    expect(who(saved, 'ana')).toMatchObject({ lives: 1, out: false });
    const one = answers(blown(['beer']), 'ana', 'beer');
    expect(who(one, 'ana').out).toBe(true);
  });
});

describe('going out', () => {
  it('discards what lay on the table, then the hand', () => {
    const s = killed({ hand: ['shot', 'duel'], table: ['mustang'] });
    expect(who(s, 'ben')).toMatchObject({ out: true, lives: 0, hand: [], table: [] });
    expect(kinds(s.discard)).toEqual(['shot', 'mustang', 'shot', 'duel']);
  });

  it('brings whoever got an outlaw three cards', () => {
    const s = killed({ role: 'outlaw' });
    expect(who(s, 'ana').hand).toHaveLength(1 + 3);
    expect(waits(s)).toBe('play ana');
  });

  it('brings them to an outlaw too', () => {
    const s = killed(
      { role: 'outlaw' },
      { ana: { role: 'outlaw' }, cy: { role: 'sheriff' } },
    );
    expect(who(s, 'ana').hand).toHaveLength(1 + 3);
  });

  it('costs a sheriff who got a deputy everything', () => {
    const s = killed({ role: 'deputy' });
    expect(who(s, 'ana')).toMatchObject({ hand: [], table: [], out: false });
  });

  it('costs nobody else anything, and the renegade brings nothing', () => {
    const deputy = killed(
      { role: 'deputy' },
      { ana: { role: 'renegade' }, eve: { role: 'sheriff' } },
    );
    expect(who(deputy, 'ana').hand).toHaveLength(1);
    const renegade = killed({ role: 'renegade' }, { dana: { role: 'outlaw' } });
    expect(who(renegade, 'ana').hand).toHaveLength(1);
  });
});

describe('the end', () => {
  const ends = (s: ShootoutState) => [s.won?.side, shootout.result(s)?.winners];

  it('is the law’s when every outlaw and the renegade are out, with every deputy', () => {
    const s = hit(
      { role: 'outlaw', hand: [] },
      {
        cy: { ...gone, role: 'deputy' },
        dana: { ...gone, role: 'renegade' },
        eve: { ...gone, role: 'outlaw' },
      },
    );
    expect(ends(s)).toEqual(['law', ['ana', 'cy']]);
    expect(shootout.activePlayers(s)).toEqual([]);
    expect(refused(s, 'ana', { type: 'end' })).toBe('over');
  });

  it('waits for the renegade', () => {
    const s = hit(
      { role: 'outlaw', hand: [] },
      {
        cy: { ...gone, role: 'outlaw' },
        dana: { role: 'renegade' },
        eve: { role: 'deputy' },
      },
    );
    expect(ends(s)).toEqual([undefined, undefined]);
  });

  it('is the outlaws’ when the sheriff goes, even if none of them is left', () => {
    const s = hit(
      { role: 'sheriff', hand: [] },
      {
        ana: { role: 'renegade' },
        cy: { ...gone, role: 'outlaw' },
        dana: { ...gone, role: 'outlaw' },
        eve: { role: 'deputy' },
      },
    );
    expect(ends(s)).toEqual(['outlaws', ['cy', 'dana']]);
  });

  it('is the renegade’s only when nobody else is left', () => {
    const s = hit(
      { role: 'sheriff', hand: [] },
      {
        ana: { role: 'renegade' },
        cy: gone,
        dana: { ...gone, role: 'outlaw' },
        eve: gone,
      },
    );
    expect(ends(s)).toEqual(['renegade', ['ana']]);
  });
});
