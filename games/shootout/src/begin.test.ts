import { describe, expect, it } from 'vitest';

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

const plain = { character: 'many-shots' } as const;

describe('dynamite', () => {
  const lit = (deck: string[], ana: TestSeat = {}, ben: TestSeat = {}) =>
    table(
      {
        ana: { ...plain, table: ['dynamite'], ...ana },
        ben: { ...plain, ...ben },
        cy: plain,
        dana: plain,
      },
      { at: 'begin', deck },
    );

  it.each(['2♠', '9♠'])('explodes on %s', (face) => {
    const s = lit([face]);
    expect(who(s, 'ana')).toMatchObject({ lives: 1, table: [] });
    expect(kinds(s.discard).at(-1)).toBe('dynamite');
    expect(waits(s)).toBe('play ana');
    expect(who(s, 'ana').hand).toHaveLength(2);
  });

  it.each(['10♠', 'A♠', '5♥', '2♣'])('goes to the next player on %s', (face) => {
    const s = lit([face], {}, { out: true });
    expect(who(s, 'ana')).toMatchObject({ lives: 4, table: [] });
    expect(kinds(who(s, 'cy').table)).toEqual(['dynamite']);
    expect(s.discard).toHaveLength(1);
  });

  it('is put down for the turns after this one', () => {
    const s = plays(
      table({ ana: { hand: ['dynamite'] }, ben: {}, cy: {}, dana: {} }),
      'ana',
      'dynamite',
    );
    expect(kinds(who(s, 'ana').table)).toEqual(['dynamite']);
    expect(waits(s)).toBe('play ana');
  });

  it('ends the turn of whoever it puts out, and rewards nobody', () => {
    const s = lit(['3♠'], { role: 'outlaw', lives: 3 }, { role: 'sheriff' });
    expect(who(s, 'ana').out).toBe(true);
    expect(s.turn.player).toBe('ben');
    expect(Object.values(s.people).map((p) => p.hand.length)).toEqual([0, 2, 0, 0]);
  });
});

describe('jail', () => {
  const jailed = (deck: string[], ben: TestSeat = {}) =>
    table(
      { ana: plain, ben: { ...plain, table: ['jail'], ...ben }, cy: plain, dana: plain },
      { turn: 'ben', at: 'begin', deck },
    );

  it('lets go on a heart', () => {
    const s = jailed(['6♥']);
    expect(waits(s)).toBe('play ben');
    expect(who(s, 'ben').table).toEqual([]);
    expect(kinds(s.discard)).toEqual(['beer', 'jail']);
  });

  it('costs the turn on anything else, without discarding', () => {
    const s = jailed(['6♠'], { lives: 1, hand: ['shot', 'shot', 'shot'] });
    expect(waits(s)).toBe('play cy');
    expect(who(s, 'ben').table).toEqual([]);
    expect(who(s, 'ben').hand).toHaveLength(3);
  });

  it('comes after the dynamite', () => {
    // The spade is the dynamite's, the heart opens the jail.
    const s = jailed(['4♠', '7♥'], { table: ['jail', 'dynamite'] });
    expect(who(s, 'ben').lives).toBe(1);
    expect(waits(s)).toBe('play ben');
  });

  it('is for anyone else but the sheriff, at any distance, once', () => {
    const s = table({
      ana: { role: 'outlaw', hand: ['jail', 'jail'] },
      ben: { role: 'sheriff' },
      cy: {},
      dana: {},
      eve: {},
      fay: {},
    });
    const card = held(s, 'ana', 'jail');
    const on = (target: string) => refused(s, 'ana', { type: 'play', card, target });
    expect(on('ben')).toBe('not_the_sheriff');
    expect(on('ana')).toBe('no_target');
    const after = plays(s, 'ana', 'jail', { target: 'dana' });
    expect(kinds(who(after, 'dana').table)).toEqual(['jail']);
    const second = held(after, 'ana', 'jail');
    expect(refused(after, 'ana', { type: 'play', card: second, target: 'dana' })).toBe(
      'jailed_already',
    );
  });

  it('still lets its guest dodge, and drink on a last chance', () => {
    const inside = { table: ['jail'], lives: 1, hand: ['dodge', 'beer'] };
    const s = plays(
      table({ ana: { hand: ['shot'] }, ben: inside, cy: {}, dana: {} }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(who(answers(s, 'ben', 'dodge'), 'ben').lives).toBe(1);
    expect(who(answers(givesIn(s, 'ben'), 'ben', 'beer'), 'ben').lives).toBe(1);
  });
});
