import { describe, expect, it } from 'vitest';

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
  waits,
  who,
} from './testing';

const armed = { hand: ['dodge', 'shot'] };

describe('gatling', () => {
  it('shoots at everyone else, one after another, clockwise', () => {
    let s = table(
      {
        ana: armed,
        ben: { hand: ['gatling', 'shot'] },
        cy: armed,
        dana: { out: true },
        eve: armed,
      },
      { turn: 'ben' },
    );
    s = plays(s, 'ben', 'gatling');
    expect(waits(s)).toBe('dodge cy');
    s = answers(s, 'cy', 'dodge');
    expect(waits(s)).toBe('dodge eve');
    s = givesIn(s, 'eve');
    expect(waits(s)).toBe('dodge ana');
    s = answers(s, 'ana', 'dodge');
    expect(waits(s)).toBe('play ben');
    expect(['ana', 'cy', 'eve'].map((id) => who(s, id).lives)).toEqual([4, 4, 3]);
    // It doesn't count as the turn's shot.
    expect(waits(plays(s, 'ben', 'shot', { target: 'cy' }))).toBe('dodge cy');
  });

  it('can be dodged behind a barrel', () => {
    const s = plays(
      table(
        { ana: { hand: ['gatling'] }, ben: { table: ['barrel'] }, cy: {}, dana: {} },
        { deck: ['6♥'] },
      ),
      'ana',
      'gatling',
    );
    expect(who(does(s, 'ben', { type: 'barrel' }), 'ben').lives).toBe(4);
  });

  it('ends the game at once when the sheriff goes out half way', () => {
    const s = plays(
      table(
        {
          ana: { role: 'sheriff', lives: 1 },
          ben: { role: 'renegade', hand: ['beer'] },
          cy: { role: 'outlaw', hand: ['beer'] },
          dana: { role: 'outlaw', hand: ['gatling'] },
        },
        { turn: 'dana' },
      ),
      'dana',
      'gatling',
    );
    expect(s.won?.side).toBe('outlaws');
    expect(s.steps).toEqual([]);
    expect(who(s, 'ben').lives).toBe(4);
  });

  it('brings the reward for every outlaw it gets', () => {
    const last = { role: 'outlaw', lives: 1 } as const;
    const s = plays(
      table({
        ana: { hand: ['gatling'] },
        ben: last,
        cy: last,
        dana: { role: 'renegade' },
      }),
      'ana',
      'gatling',
    );
    expect(who(s, 'ana').hand).toHaveLength(6);
    expect(waits(s)).toBe('play ana');
  });
});

describe('ambush', () => {
  const sprung = () =>
    plays(
      table({
        ana: { hand: ['ambush', 'shot'] },
        ben: { ...armed, table: ['barrel'] },
        cy: armed,
        dana: { hand: ['beer'] },
      }),
      'ana',
      'ambush',
    );

  it('costs everyone else a shot or a life, clockwise', () => {
    let s = sprung();
    expect(waits(s)).toBe('ambush ben');
    s = answers(s, 'ben', 'shot');
    expect(waits(s)).toBe('ambush cy');
    s = givesIn(s, 'cy');
    expect(waits(s)).toBe('ambush dana');
    s = givesIn(s, 'dana');
    expect(['ben', 'cy', 'dana'].map((id) => who(s, id).lives)).toEqual([4, 3, 3]);
    expect(waits(plays(s, 'ana', 'shot', { target: 'ben' }))).toBe('dodge ben');
  });

  it('brings the reward for an outlaw it gets', () => {
    const ben: TestSeat = { role: 'outlaw', lives: 1 };
    const s = table({ ana: { hand: ['ambush'] }, ben, cy: {}, dana: {} });
    expect(who(plays(s, 'ana', 'ambush'), 'ana').hand).toHaveLength(3);
  });

  it('is not dodged, nor met behind a barrel', () => {
    const s = sprung();
    const card = held(s, 'ben', 'dodge');
    expect(refused(s, 'ben', { type: 'answer', card })).toBe('wrong_card');
    expect(refused(s, 'ben', { type: 'barrel' })).toBe('not_now');
  });
});

describe('a duel', () => {
  /** Ana calls Cy out, two places away. */
  const called = (ana: TestSeat = {}, cy: TestSeat = {}) =>
    plays(
      table({
        ana: { hand: ['duel', 'shot', 'shot'], ...ana },
        ben: {},
        cy: { hand: ['shot', 'dodge'], table: ['barrel'], ...cy },
        dana: {},
        eve: {},
      }),
      'ana',
      'duel',
      { target: 'cy' },
    );

  it('goes back and forth until someone stops, at any distance', () => {
    let s = called();
    expect(waits(s)).toBe('duel cy');
    s = answers(s, 'cy', 'shot');
    expect(waits(s)).toBe('duel ana');
    s = answers(s, 'ana', 'shot');
    expect(waits(s)).toBe('duel cy');
    const card = held(s, 'cy', 'dodge');
    expect(refused(s, 'cy', { type: 'answer', card })).toBe('wrong_card');
    expect(refused(s, 'cy', { type: 'barrel' })).toBe('not_now');
    s = givesIn(s, 'cy');
    expect(['ana', 'cy'].map((id) => who(s, id).lives)).toEqual([4, 3]);
    expect(kinds(s.discard)).toEqual(['duel', 'shot', 'shot']);
    // The shots thrown in a duel are not the turn's shot.
    expect(who(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben').lives).toBe(3);
  });

  it('can cost whoever called it', () => {
    const s = givesIn(answers(called(), 'cy', 'shot'), 'ana');
    expect(['ana', 'cy'].map((id) => who(s, id).lives)).toEqual([3, 4]);
  });

  it('brings the reward to whoever called it', () => {
    const s = called({ hand: ['duel'] }, { lives: 1, hand: [] });
    expect(who(s, 'cy').out).toBe(true);
    expect(who(s, 'ana').hand).toHaveLength(3);
  });

  it('brings the reward to whoever wins it when its caller goes out, and ends that turn', () => {
    const s = answers(
      called({ role: 'outlaw', lives: 1, hand: ['duel'] }, { role: 'sheriff' }),
      'cy',
      'shot',
    );
    expect(who(s, 'ana').out).toBe(true);
    expect(s.log).toContainEqual(
      expect.objectContaining({ what: 'out', player: 'ana', target: 'cy' }),
    );
    expect(who(s, 'cy').hand).toHaveLength(4);
    expect(s.turn.player).toBe('ben');
  });

  it('costs a sheriff who wins it everything when a deputy called it and goes out', () => {
    const s = answers(
      called({ role: 'deputy', lives: 1, hand: ['duel'] }, { role: 'sheriff' }),
      'cy',
      'shot',
    );
    expect(who(s, 'ana').out).toBe(true);
    expect(who(s, 'cy')).toMatchObject({ hand: [], table: [] });
  });
});
