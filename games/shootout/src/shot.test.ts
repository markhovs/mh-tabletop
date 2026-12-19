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

/** Ana holds two shots, Ben sits next to her. */
const four = (ben: TestSeat = {}, ana: TestSeat = {}) =>
  table({
    ana: { hand: ['shot', 'shot'], ...ana },
    ben: { hand: ['beer'], ...ben },
    cy: {},
    dana: {},
  });

describe('a shot', () => {
  it('costs whoever doesn’t dodge a life', () => {
    const s = plays(four(), 'ana', 'shot', { target: 'ben' });
    expect(waits(s)).toBe('dodge ben');
    const after = givesIn(s, 'ben');
    expect(who(after, 'ben').lives).toBe(3);
    expect(waits(after)).toBe('play ana');
    expect(kinds(after.discard)).toEqual(['shot']);
  });

  it('misses whoever does', () => {
    const s = plays(four({ hand: ['dodge'] }), 'ana', 'shot', { target: 'ben' });
    const after = answers(s, 'ben', 'dodge');
    expect(who(after, 'ben')).toMatchObject({ lives: 4, hand: [] });
    expect(kinds(after.discard)).toEqual(['shot', 'dodge']);
  });

  it('asks without a fitting card too, but not someone with no cards at all', () => {
    expect(waits(plays(four(), 'ana', 'shot', { target: 'ben' }))).toBe('dodge ben');
    const empty = plays(four({ hand: [] }), 'ana', 'shot', { target: 'ben' });
    expect(waits(empty)).toBe('play ana');
    expect(who(empty, 'ben').lives).toBe(3);
  });

  it('is answered by a dodge, nothing else, and only by its target', () => {
    const s = plays(four(), 'ana', 'shot', { target: 'ben' });
    expect(refused(s, 'ben', { type: 'answer', card: held(s, 'ben', 'beer') })).toBe(
      'wrong_card',
    );
    expect(refused(s, 'cy', { type: 'give-in' })).toBe('not_now');
    expect(refused(s, 'ana', { type: 'end' })).toBe('not_now');
  });

  it('is fired once a turn', () => {
    const s = givesIn(plays(four(), 'ana', 'shot', { target: 'ben' }), 'ben');
    const card = held(s, 'ana', 'shot');
    expect(refused(s, 'ana', { type: 'play', card, target: 'ben' })).toBe('shot_already');
  });

  it('is fired as often as you like with a repeater', () => {
    let s = four({ hand: [] }, { table: ['repeater'] });
    s = plays(s, 'ana', 'shot', { target: 'ben' });
    s = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(s, 'ben').lives).toBe(2);
  });

  it('needs someone else within reach, who is still in', () => {
    const s = table({
      ana: { hand: ['shot'] },
      ben: {},
      cy: {},
      dana: { out: true },
      eve: {},
      fay: {},
    });
    const play = (more: object) =>
      refused(s, 'ana', { type: 'play', card: held(s, 'ana', 'shot'), ...more });
    expect(play({})).toBe('no_target');
    expect(play({ target: 'ana' })).toBe('no_target');
    expect(play({ target: 'dana' })).toBe('no_target');
    expect(play({ target: 'cy' })).toBe('out_of_reach');
    expect(play({ target: 'ben', take: 'hand' })).toBe('needless_target');
  });

  it('is never fired with a dodge', () => {
    const s = four({}, { hand: ['dodge'] });
    const card = held(s, 'ana', 'dodge');
    expect(refused(s, 'ana', { type: 'play', card, target: 'ben' })).toBe('not_now');
  });
});

describe('a barrel', () => {
  const behind = (deck: string[], hand: string[] = ['dodge']) =>
    plays(
      table(
        { ana: { hand: ['shot'] }, ben: { hand, table: ['barrel'] }, cy: {}, dana: {} },
        { deck },
      ),
      'ana',
      'shot',
      { target: 'ben' },
    );

  it('stops a shot on a heart', () => {
    const s = does(behind(['5♥']), 'ben', { type: 'barrel' });
    expect(who(s, 'ben').lives).toBe(4);
    expect(kinds(who(s, 'ben').hand)).toEqual(['dodge']);
    expect(waits(s)).toBe('play ana');
    expect(kinds(s.discard)).toEqual(['shot', 'saloon']);
  });

  it('is tried once, and can still be followed by a dodge', () => {
    const s = does(behind(['5♠']), 'ben', { type: 'barrel' });
    expect(waits(s)).toBe('dodge ben');
    expect(refused(s, 'ben', { type: 'barrel' })).toBe('not_now');
    expect(who(answers(s, 'ben', 'dodge'), 'ben').lives).toBe(4);
  });

  it('is offered to someone without cards, who is hit if it fails', () => {
    const s = behind(['5♠'], []);
    expect(waits(s)).toBe('dodge ben');
    const after = does(s, 'ben', { type: 'barrel' });
    expect(who(after, 'ben').lives).toBe(3);
    expect(waits(after)).toBe('play ana');
  });

  it('is no use without one', () => {
    const s = plays(four(), 'ana', 'shot', { target: 'ben' });
    expect(refused(s, 'ben', { type: 'barrel' })).toBe('not_now');
  });
});
