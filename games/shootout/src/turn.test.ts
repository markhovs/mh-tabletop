import { describe, expect, it } from 'vitest';

import { refusals } from './content/messages';
import { shootout } from './rules';
import { does, held, kinds, plays, refused, table, waits, who } from './testing';

const plain = { character: 'many-shots' } as const;

describe('a turn', () => {
  it('starts with two cards from the deck', () => {
    const s = table(
      { ana: plain, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: ['beer', 'range3'] },
    );
    expect(kinds(who(s, 'ana').hand)).toEqual(['beer', 'range3']);
    expect(waits(s)).toBe('play ana');
  });

  it('goes to the next player still in the game', () => {
    const s = table({ ana: plain, ben: { out: true }, cy: plain, dana: plain });
    const next = does(s, 'ana', { type: 'end' });
    expect(next.turn).toEqual({ player: 'cy', number: 2, shots: 0, laid: [], used: 0 });
    expect(waits(next)).toBe('play cy');
    expect(who(next, 'cy').hand).toHaveLength(2);
  });

  it('ends with a hand of one card per life left, discarding them all at once', () => {
    const hand = ['beer', 'shot', 'shot', 'dodge'];
    let s = table({ ana: { lives: 2, hand }, ben: plain, cy: {}, dana: {} });
    s = does(s, 'ana', { type: 'end' });
    expect(waits(s)).toBe('discard ana');
    const cards = [held(s, 'ana', 'beer'), held(s, 'ana', 'dodge')];
    s = does(s, 'ana', { type: 'discard', cards });
    expect(kinds(who(s, 'ana').hand)).toEqual(['shot', 'shot']);
    expect(kinds(s.discard)).toEqual(['beer', 'dodge']);
    expect(s.log.filter(({ what }) => what === 'discards')).toHaveLength(2);
    expect(waits(s)).toBe('play ben');
  });

  it('also takes them one at a time, and never more than too many', () => {
    const hand = ['beer', 'shot', 'shot', 'dodge'];
    let s = table({ ana: { lives: 2, hand }, ben: plain, cy: {}, dana: {} });
    s = does(s, 'ana', { type: 'end' });
    const [beer, shot, other, dodge] = who(s, 'ana').hand;
    if (beer === undefined || shot === undefined || other === undefined) {
      throw new Error('ana holds four cards');
    }
    expect(refused(s, 'ana', { type: 'discard', cards: [beer, shot, other] })).toBe(
      'too_many',
    );
    expect(refused(s, 'ana', { type: 'discard', cards: [beer, beer] })).toBe(
      'not_in_hand',
    );
    expect(refused(s, 'ana', { type: 'discard', cards: [] })).toBe('not_in_hand');
    s = does(s, 'ana', { type: 'discard', cards: [beer] });
    expect(waits(s)).toBe('discard ana');
    s = does(s, 'ana', { type: 'discard', cards: [dodge ?? ''] });
    expect(waits(s)).toBe('play ben');
  });

  it('lets you take back ending your turn and keep playing, until a card is discarded', () => {
    const hand = ['beer', 'shot', 'shot', 'dodge', 'dodge'];
    let s = table({ ana: { lives: 2, hand }, ben: plain, cy: {}, dana: {} });
    expect(refused(s, 'ana', { type: 'keep-playing' })).toBe('not_now');
    s = does(s, 'ana', { type: 'end' });
    expect(shootout.legalIntents(s, 'ana')).toContainEqual({ type: 'keep-playing' });
    expect(refused(s, 'ben', { type: 'keep-playing' })).toBe('not_now');
    s = does(s, 'ana', { type: 'keep-playing' });
    expect(waits(s)).toBe('play ana');
    // Ben has nothing to dodge with: the shot hits, and it is Ana's turn still.
    const lives = who(s, 'ben').lives;
    s = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(s, 'ben').lives).toBe(lives - 1);
    expect(waits(s)).toBe('play ana');

    s = does(s, 'ana', { type: 'end' });
    s = does(s, 'ana', { type: 'discard', cards: [held(s, 'ana', 'beer')] });
    expect(waits(s)).toBe('discard ana');
    expect(shootout.legalIntents(s, 'ana')).not.toContainEqual({ type: 'keep-playing' });
    expect(refused(s, 'ana', { type: 'keep-playing' })).toBe('not_now');
  });

  it('takes no voluntary discards, and nothing from anyone else', () => {
    const s = table({
      ana: { hand: ['beer'] },
      ben: { hand: ['shot'] },
      cy: {},
      dana: {},
    });
    const beer = held(s, 'ana', 'beer');
    expect(refused(s, 'ana', { type: 'discard', cards: [beer] })).toBe('not_now');
    expect(refused(s, 'ben', { type: 'end' })).toBe('not_now');
    const shot = held(s, 'ben', 'shot');
    expect(refused(s, 'ana', { type: 'play', card: shot, target: 'ben' })).toBe(
      'not_in_hand',
    );
  });

  it('says in plain words why a move isn’t allowed', () => {
    const s = table({ ana: {}, ben: {}, cy: {}, dana: {} });
    expect(shootout.apply(s, 'ben', { type: 'end' })).toEqual({
      ok: false,
      error: { code: 'not_now', message: refusals.not_now },
    });
  });

  it('leaves the state it started from alone', () => {
    const s = table({
      ana: { hand: ['drop'] },
      ben: { hand: ['beer'] },
      cy: {},
      dana: {},
    });
    const before = JSON.stringify(s);
    does(plays(s, 'ana', 'drop', { target: 'ben', take: 'hand' }), 'ana', {
      type: 'end',
    });
    expect(JSON.stringify(s)).toBe(before);
  });
});

describe('cards that stay', () => {
  it('lie on the table in front of their player', () => {
    const s = plays(
      table({ ana: { hand: ['mustang', 'shot'] }, ben: {}, cy: {}, dana: {} }),
      'ana',
      'mustang',
    );
    expect(kinds(who(s, 'ana').table)).toEqual(['mustang']);
    expect(kinds(who(s, 'ana').hand)).toEqual(['shot']);
    expect(s.discard).toEqual([]);
  });

  it('are never there twice', () => {
    const s = table({
      ana: { hand: ['barrel'], table: ['barrel'] },
      ben: {},
      cy: {},
      dana: {},
    });
    const [card = ''] = who(s, 'ana').hand;
    expect(refused(s, 'ana', { type: 'play', card })).toBe('have_one');
  });

  it.each(['range4', 'range2'] as const)('make room for a new weapon (%s)', (kind) => {
    const seat = { hand: [kind], table: ['range2', 'scope'] };
    const s = table({ ana: seat, ben: {}, cy: {}, dana: {} });
    const [old = ''] = who(s, 'ana').table;
    const [card = ''] = who(s, 'ana').hand;
    const after = does(s, 'ana', { type: 'play', card });
    expect(kinds(who(after, 'ana').table)).toEqual(['scope', kind]);
    expect(after.discard).toEqual([old]);
  });

  it('take no target', () => {
    const s = table({ ana: { hand: ['scope'] }, ben: {}, cy: {}, dana: {} });
    const card = held(s, 'ana', 'scope');
    expect(refused(s, 'ana', { type: 'play', card, target: 'ben' })).toBe(
      'needless_target',
    );
  });
});

describe('the clock', () => {
  it('runs on while a player plays, and starts again after someone answered', () => {
    const s = table({
      ana: { hand: ['mustang', 'shot'] },
      ben: { hand: ['dodge'] },
      cy: {},
      dana: {},
    });
    const key = shootout.turnKey(s);
    const ridden = plays(s, 'ana', 'mustang');
    expect(shootout.turnKey(ridden)).toBe(key);
    const shot = plays(ridden, 'ana', 'shot', { target: 'ben' });
    expect(shootout.turnKey(shot)).not.toBe(key);
    expect(shootout.activePlayers(shot)).toEqual(['ben']);
    const after = does(shot, 'ben', { type: 'give-in' });
    expect(shootout.activePlayers(after)).toEqual(['ana']);
    expect([key, shootout.turnKey(shot)]).not.toContain(shootout.turnKey(after));
  });
});
