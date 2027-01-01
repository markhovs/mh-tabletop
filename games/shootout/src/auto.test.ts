import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
import { does, ends, held, plays, type TestSeat, table, waits, who } from './testing';
import type { Intent, ShootoutState } from './types';

const auto = (s: ShootoutState, id: string): Intent | undefined =>
  shootout.autoMove?.(s, id);

/** Ana plays a card, and Ben is asked. */
const asks = (
  kind: 'shot' | 'ambush' | 'duel',
  ben: TestSeat,
  ana: TestSeat = {},
  rest: TestSeat = {},
) =>
  plays(
    table({ ana: { hand: [kind], ...ana }, ben, cy: rest, dana: rest }),
    'ana',
    kind,
    kind === 'ambush' ? {} : { target: 'ben' },
  );

describe('a player who is away', () => {
  it('tries a barrel first, then dodges, then takes the hit', () => {
    const hidden = asks('shot', { hand: ['beer', 'dodge'], table: ['barrel'] });
    expect(auto(hidden, 'ben')).toEqual({ type: 'barrel' });
    const open = asks('shot', { hand: ['beer', 'dodge'] });
    const card = held(open, 'ben', 'dodge');
    expect(auto(open, 'ben')).toEqual({ type: 'answer', card });
    expect(auto(asks('shot', { hand: ['beer'] }), 'ben')).toEqual({ type: 'give-in' });
  });

  it('wastes no dodge where it takes two', () => {
    const at = (hand: string[]) =>
      auto(asks('shot', { hand }, { character: 'two-dodges' }), 'ben');
    expect(at(['dodge'])).toEqual({ type: 'give-in' });
    expect(at(['dodge', 'dodge'])?.type).toBe('answer');
  });

  it.each(['ambush', 'duel'] as const)('meets a %s with a shot', (kind) => {
    const s = asks(kind, { hand: ['beer', 'shot'] });
    expect(auto(s, 'ben')).toEqual({ type: 'answer', card: held(s, 'ben', 'shot') });
    expect(auto(asks(kind, { hand: ['beer'] }), 'ben')).toEqual({ type: 'give-in' });
  });

  it('drinks only if it saves them', () => {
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
    const two = blown(['shot', 'beer', 'beer']);
    expect(auto(two, 'ana')).toEqual({ type: 'answer', card: held(two, 'ana', 'beer') });
    expect(auto(blown(['shot', 'beer']), 'ana')).toEqual({ type: 'give-in' });
  });

  it('heals with two cards if that saves them', () => {
    const doc = (hand: string[], rest: TestSeat = {}) => {
      const ben = { character: 'heal', role: 'renegade', lives: 1, hand } as const;
      const s = asks('shot', ben, {}, rest);
      return auto(does(s, 'ben', { type: 'give-in' }), 'ben')?.type;
    };
    expect(doc(['duel', 'scope'])).toBe('heal');
    expect(doc(['duel', 'beer'])).toBe('answer');
    // With two players left no beer helps, but as a card it still heals.
    expect(doc(['duel', 'beer'], { out: true })).toBe('heal');
    expect(doc(['duel'])).toBe('give-in');
  });

  it('ends their turn, and discards what is too much', () => {
    let s = table({
      ana: { lives: 1, hand: ['shot', 'beer', 'dodge'] },
      ben: { character: 'many-shots' },
      cy: {},
      dana: {},
    });
    const moves: string[] = [];
    while (s.turn.player === 'ana') {
      const move = auto(s, 'ana') ?? { type: 'end' };
      moves.push(move.type);
      s = does(s, 'ana', move);
    }
    expect(moves).toEqual(['end', 'discard']);
    expect(who(s, 'ana').hand).toHaveLength(1);
  });

  it('takes the first card from the deck', () => {
    const s = table(
      {
        ana: { character: 'first-from-hand' },
        ben: { hand: ['shot'] },
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect(auto(s, 'ana')).toEqual({ type: 'draw', from: 'deck' });
  });

  it('picks by chance, not by what is best', () => {
    const picked = new Set(
      ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((seed) => {
        const s = table({ ana: { hand: ['store'] }, ben: {}, cy: {}, dana: {} });
        const open = plays({ ...s, seed }, 'ana', 'store');
        expect(waits(open)).toBe('pick ana');
        const move = auto(open, 'ana');
        expect(move).toEqual(auto(open, 'ana'));
        return JSON.stringify(move);
      }),
    );
    expect(picked.size).toBeGreaterThan(1);
  });
});

describe('the time for a step', () => {
  it('is the whole turn on your own turn, and twenty seconds to react', () => {
    const turn = table({ ana: {}, ben: {}, cy: {}, dana: {} });
    expect(shootout.stepSeconds?.(turn, 90)).toBe(90);
    const asked = asks('shot', { hand: ['dodge'] });
    expect(shootout.stepSeconds?.(asked, 90)).toBe(20);
    expect(shootout.stepSeconds?.(asked, 15)).toBe(15);
  });

  it('begins once everything that led up to it has been read', () => {
    const jailed = table({ ana: {}, ben: { table: ['jail'] }, cy: {}, dana: {} });
    const after = ends(jailed);
    const flips = after.log.filter(({ what }) => what === 'flips').length;
    expect(flips).toBeGreaterThan(0);
    const alone = shootout.stepSeconds?.({ ...after, held: 0 }, 90) ?? 0;
    expect(shootout.stepSeconds?.(after, 90)).toBe(alone + Math.ceil(flips * 1.9));
    expect(shootout.standInPace?.(after)).toBe(
      (shootout.standInPace?.(jailed) ?? 0) + flips * 1900,
    );
  });
});
