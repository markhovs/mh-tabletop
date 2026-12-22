import { describe, expect, it } from 'vitest';

import { distance } from './distance';
import {
  answers,
  does,
  givesIn,
  held,
  kinds,
  plays,
  refused,
  type TestSeat,
  table,
  takes,
  waits,
  who,
} from './testing';

const gone = { out: true };

/** Seven around the table: Ana first, Dana three places away either way. */
const seven = (ana: TestSeat, rest: Record<string, TestSeat> = {}) =>
  table({
    ana,
    ben: { ...rest.ben },
    cy: { ...rest.cy },
    dana: { ...rest.dana },
    eve: { ...rest.eve },
    finn: { ...rest.finn },
    gus: { ...rest.gus },
  });

describe('binoculars and the hideout', () => {
  it('bring everyone closer, together with a scope', () => {
    expect(distance(seven({ table: ['binoculars'] }), 'ana', 'dana')).toBe(2);
    expect(distance(seven({ table: ['binoculars', 'scope'] }), 'ana', 'dana')).toBe(1);
  });

  it('put you further away, together with a mustang', () => {
    const s = seven({}, { dana: { table: ['hideout', 'mustang'] } });
    expect(distance(s, 'ana', 'dana')).toBe(5);
  });

  it('lie beside a scope or a mustang, as their names differ (FAQ 5)', () => {
    const s = seven({ hand: ['binoculars', 'hideout'], table: ['scope', 'mustang'] });
    const both = plays(plays(s, 'ana', 'binoculars'), 'ana', 'hideout');
    expect(kinds(who(both, 'ana').table)).toEqual([
      'scope',
      'mustang',
      'binoculars',
      'hideout',
    ]);
  });
});

describe('sidestep', () => {
  it('cancels a shot, and its player draws a card', () => {
    const s = plays(
      table({ ana: { hand: ['shot'] }, ben: { hand: ['sidestep'] }, cy: {}, dana: {} }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    const after = answers(s, 'ben', 'sidestep');
    expect(who(after, 'ben').lives).toBe(4);
    expect(who(after, 'ben').hand).toHaveLength(1);
    expect(waits(after)).toBe('play ana');
  });

  it('is never played first', () => {
    const s = table({ ana: { hand: ['sidestep'] }, ben: {}, cy: {}, dana: {} });
    expect(refused(s, 'ana', { type: 'play', card: held(s, 'ana', 'sidestep') })).toBe(
      'not_now',
    );
  });
});

describe('punch', () => {
  it('shoots someone one place away, besides the turn’s shot', () => {
    const s = table({
      ana: { hand: ['shot', 'punch'] },
      ben: { hand: ['beer'] },
      cy: {},
      dana: { hand: ['beer'] },
    });
    const shot = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
    expect(waits(plays(shot, 'ana', 'punch', { target: 'dana' }))).toBe('dodge dana');
  });

  it('reaches one place only, whatever the weapon', () => {
    const s = table({
      ana: { hand: ['punch'], table: ['range4'] },
      ben: {},
      cy: {},
      dana: {},
    });
    expect(
      refused(s, 'ana', { type: 'play', card: held(s, 'ana', 'punch'), target: 'cy' }),
    ).toBe('out_of_reach');
  });

  it('takes one dodge, even from whoever makes every shot take two (FAQ 4)', () => {
    const s = table({
      ana: { character: 'two-dodges', hand: ['punch'] },
      ben: { hand: ['dodge'] },
      cy: {},
      dana: {},
    });
    const after = answers(plays(s, 'ana', 'punch', { target: 'ben' }), 'ben', 'dodge');
    expect(waits(after)).toBe('play ana');
  });

  it('can be escaped with a barrel (FAQ 2)', () => {
    const s = table(
      { ana: { hand: ['punch'] }, ben: { table: ['barrel'] }, cy: {}, dana: {} },
      {
        deck: ['4♥'],
      },
    );
    const after = does(plays(s, 'ana', 'punch', { target: 'ben' }), 'ben', {
      type: 'barrel',
    });
    expect(who(after, 'ben').lives).toBe(4);
  });
});

describe('cards that take another card with them', () => {
  it('need another card from the hand', () => {
    const s = seven({ hand: ['long-shot', 'beer'] });
    const card = held(s, 'ana', 'long-shot');
    expect(refused(s, 'ana', { type: 'play', card, target: 'dana' })).toBe('no_pay');
    expect(refused(s, 'ana', { type: 'play', card, target: 'dana', pay: card })).toBe(
      'no_pay',
    );
    expect(refused(s, 'ana', { type: 'play', card, target: 'dana', pay: 'beer-5' })).toBe(
      'not_in_hand',
    );
  });

  it('are the only ones that do', () => {
    const s = seven({ hand: ['shot', 'beer'] });
    const card = held(s, 'ana', 'shot');
    expect(
      refused(s, 'ana', {
        type: 'play',
        card,
        target: 'ben',
        pay: held(s, 'ana', 'beer'),
      }),
    ).toBe('needless_pay');
  });

  it('long shot: shoots anyone, however far, and both cards are discarded', () => {
    const s = seven({ hand: ['long-shot', 'beer'] }, { dana: { hand: ['beer'] } });
    const after = plays(s, 'ana', 'long-shot', { target: 'dana', pay: 'beer' });
    expect(waits(after)).toBe('dodge dana');
    // The card played lies on top, where everyone sees it.
    expect(kinds(after.discard)).toEqual(['beer', 'long-shot']);
    expect(who(after, 'ana').hand).toEqual([]);
  });

  it('long shot: isn’t the turn’s shot', () => {
    const s = seven(
      { hand: ['shot', 'long-shot', 'beer'] },
      { ben: { hand: ['beer'] }, dana: { hand: ['beer'] } },
    );
    const shot = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
    expect(waits(plays(shot, 'ana', 'long-shot', { target: 'dana', pay: 'beer' }))).toBe(
      'dodge dana',
    );
  });

  it('honky-tonk: takes a card from anyone, however far', () => {
    const s = seven(
      { hand: ['honky-tonk', 'beer'] },
      { dana: { table: ['barrel'], hand: ['shot'] } },
    );
    const barrel = held(s, 'dana', 'barrel');
    const fromTable = plays(s, 'ana', 'honky-tonk', {
      target: 'dana',
      take: barrel,
      pay: 'beer',
    });
    expect(kinds(who(fromTable, 'ana').hand)).toEqual(['barrel']);
    const fromHand = plays(s, 'ana', 'honky-tonk', {
      target: 'dana',
      take: 'hand',
      pay: 'beer',
    });
    expect(kinds(who(fromHand, 'ana').hand)).toEqual(['shot']);
  });

  it('tequila: gives anyone a life, its player too, also when only two are left', () => {
    const s = table({
      ana: { lives: 2, hand: ['tequila', 'beer'] },
      ben: { lives: 2 },
      cy: gone,
      dana: gone,
    });
    const self = plays(s, 'ana', 'tequila', { target: 'ana', pay: 'beer' });
    expect([who(self, 'ana').lives, who(self, 'ben').lives]).toEqual([3, 2]);
    const other = plays(s, 'ana', 'tequila', { target: 'ben', pay: 'beer' });
    expect([who(other, 'ana').lives, who(other, 'ben').lives]).toEqual([2, 3]);
    expect(
      refused(s, 'ana', {
        type: 'play',
        card: held(s, 'ana', 'tequila'),
        target: 'cy',
        pay: held(s, 'ana', 'beer'),
      }),
    ).toBe('no_target');
  });

  it('whisky: gives its player two lives, up to as many as they had, also when two are left (FAQ 8)', () => {
    const s = table({
      ana: { lives: 1, hand: ['whisky', 'beer'] },
      ben: {},
      cy: gone,
      dana: gone,
    });
    expect(who(plays(s, 'ana', 'whisky', { pay: 'beer' }), 'ana').lives).toBe(3);
    const nearly = table({
      ana: { lives: 3, hand: ['whisky', 'beer'] },
      ben: {},
      cy: {},
      dana: {},
    });
    expect(who(plays(nearly, 'ana', 'whisky', { pay: 'beer' }), 'ana').lives).toBe(4);
  });

  it('whisky and tequila: never save a last life when it isn’t your turn (FAQ 1)', () => {
    const shot = plays(
      table({
        ana: { hand: ['shot'] },
        ben: { lives: 1, hand: ['whisky', 'tequila'] },
        cy: {},
        dana: {},
      }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    const s = givesIn(shot, 'ben');
    expect(waits(s)).toBe('last-chance ben');
    for (const kind of ['whisky', 'tequila'] as const) {
      expect(refused(s, 'ben', { type: 'answer', card: held(s, 'ben', kind) })).toBe(
        'wrong_card',
      );
    }
    expect(who(givesIn(s, 'ben'), 'ben').out).toBe(true);
  });
});

describe('brawl', () => {
  const brawl = (rest: Record<string, TestSeat>) =>
    plays(
      table({
        ana: { hand: ['brawl', 'beer'] },
        ben: { ...rest.ben },
        cy: { ...rest.cy },
        dana: { ...rest.dana },
      }),
      'ana',
      'brawl',
      { pay: 'beer' },
    );

  it('makes everyone else discard a card: one from the hand goes at random', () => {
    const s = brawl({ ben: { hand: ['shot'] }, cy: { hand: ['dodge'] }, dana: {} });
    expect(kinds(s.discard).sort()).toEqual(['beer', 'brawl', 'dodge', 'shot']);
    expect(waits(s)).toBe('play ana');
  });

  it('lets its player choose a card on the table, or the hand', () => {
    const s = brawl({
      ben: { hand: ['shot'], table: ['barrel'] },
      cy: { table: ['scope'] },
      dana: {},
    });
    expect(waits(s)).toBe('brawl ana');
    const ben = takes(s, 'ana', 'ben', held(s, 'ben', 'barrel'));
    expect(kinds(who(ben, 'ben').hand)).toEqual(['shot']);
    expect(who(ben, 'cy').table).toEqual([]);
    expect(waits(ben)).toBe('play ana');
  });

  it('only takes from the player whose turn it is to lose a card', () => {
    const s = brawl({
      ben: { hand: ['shot'], table: ['barrel'] },
      cy: { table: ['scope', 'mustang'] },
      dana: {},
    });
    expect(
      refused(s, 'ana', { type: 'take', from: 'cy', card: held(s, 'cy', 'scope') }),
    ).toBe('not_now');
    const ben = takes(s, 'ana', 'ben', 'hand');
    expect(kinds(who(ben, 'ben').table)).toEqual(['barrel']);
    expect(waits(ben)).toBe('brawl ana');
  });
});

describe('two dynamites', () => {
  it('stay where they are with two players left, as each has one already (FAQ 6)', () => {
    const s = table(
      {
        ana: { table: ['dynamite'] },
        ben: { table: ['dynamite'] },
        cy: gone,
        dana: gone,
      },
      { at: 'begin', deck: ['A♥'] },
    );
    expect(kinds(who(s, 'ana').table)).toEqual(['dynamite']);
    expect(kinds(who(s, 'ben').table)).toEqual(['dynamite']);
  });
});
