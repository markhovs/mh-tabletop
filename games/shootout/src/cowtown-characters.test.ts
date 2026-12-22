import { describe, expect, it } from 'vitest';
import { shootout } from './rules';

import { faceOf } from './deck';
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
  waits,
  who,
} from './testing';
import type { CardId, ShootoutState } from './types';

const gone = { out: true };

/** The card in a player's hand with this corner. */
function corner(s: ShootoutState, player: string, face: string): CardId {
  const card = who(s, player).hand.find((c) => {
    const { value, suit } = faceOf(c);
    return `${value}${suit}` === face;
  });
  if (card === undefined) throw new Error(`${player} holds no ${face}`);
  return card;
}

/** Four around the table, Ana to play; everyone holds a beer unless told otherwise. */
const four = (rest: Record<string, TestSeat>) =>
  table({
    ana: { hand: ['beer'], ...rest.ana },
    ben: { hand: ['beer'], ...rest.ben },
    cy: { hand: ['beer'], ...rest.cy },
    dana: { hand: ['beer'], ...rest.dana },
  });

describe('Diamondback Dale', () => {
  const dale = { character: 'diamond-proof' } as const;

  it('can’t be aimed at with a diamond card someone else plays', () => {
    const s = four({ ana: { hand: ['2♦', '2♣'] }, ben: dale });
    expect(
      refused(s, 'ana', { type: 'play', card: corner(s, 'ana', '2♦'), target: 'ben' }),
    ).toBe('unaffected');
    expect(
      waits(
        does(s, 'ana', { type: 'play', card: corner(s, 'ana', '2♣'), target: 'ben' }),
      ),
    ).toBe('dodge ben');
  });

  it('plays his own diamonds as anyone does', () => {
    const s = four({ ana: { ...dale, hand: ['2♦'] } });
    expect(
      waits(
        does(s, 'ana', { type: 'play', card: corner(s, 'ana', '2♦'), target: 'ben' }),
      ),
    ).toBe('dodge ben');
  });

  it('is passed over by a diamond card for everyone', () => {
    // The first ambush is the king of diamonds.
    const s = plays(four({ ana: { hand: ['ambush-0'] }, ben: dale }), 'ana', 'ambush');
    expect(waits(s)).toBe('ambush cy');
  });

  it('counts the suit of a card used from the table, too', () => {
    const s = four({ ana: { table: ['covered-wagon'] }, ben: dale });
    const card = held(s, 'ana', 'covered-wagon');
    expect(refused(s, 'ana', { type: 'use', card, target: 'ben', take: 'hand' })).toBe(
      'unaffected',
    );
  });

  it('is no reason a diamond can’t be fired once the turn’s shot has been', () => {
    const start = table({
      ana: { hand: ['shot', '3♦'] },
      ben: { character: 'diamond-proof' },
      cy: {},
      dana: {},
    });
    const fired = plays(start, 'ana', 'shot', { target: 'dana' });
    const [diamond = ''] = who(fired, 'ana').hand;
    expect(shootout.viewFor(fired, 'ana').stuck[diamond]).toBe('shot_already');
  });

  it('isn’t spared the diamonds of a duel once it has begun', () => {
    // The third duel is the eight of clubs.
    const s = four({
      ana: { hand: ['duel-2', '2♦'] },
      ben: { ...dale, hand: ['shot', 'shot'] },
    });
    const duel = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    const back = does(duel, 'ana', { type: 'answer', card: corner(duel, 'ana', '2♦') });
    expect(waits(back)).toBe('duel ben');
  });
});

describe('Fair-Fight Fay', () => {
  const fay: TestSeat = { character: 'still-tables', hand: ['shot'] };

  it('on her turn, makes what lies in front of others do nothing', () => {
    const s = four({
      ana: fay,
      ben: { table: ['barrel', 'mustang'] },
      cy: { table: ['hideout'] },
    });
    expect(distance(s, 'ana', 'ben')).toBe(1);
    expect(distance(s, 'ana', 'cy')).toBe(2);
    expect(plays(s, 'ana', 'shot', { target: 'ben' }).steps.at(-1)).toMatchObject({
      t: 'dodge',
      barrels: 0,
    });
  });

  it('can’t be stopped by a card that would cancel her shot', () => {
    const s = four({ ana: fay, ben: { hand: [], table: ['iron-plate'] } });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(shot, 'ben').lives).toBe(3);
  });

  it('keeps her own cards working', () => {
    const s = four({ ana: { ...fay, table: ['scope'] } });
    expect(distance(s, 'ana', 'cy')).toBe(1);
  });

  it('leaves others’ cards working on their turns', () => {
    const s = four({
      ana: { hand: ['shot'] },
      ben: { table: ['barrel'] },
      cy: { character: 'still-tables' },
    });
    expect(plays(s, 'ana', 'shot', { target: 'ben' }).steps.at(-1)).toMatchObject({
      barrels: 1,
    });
  });
});

describe('drawing', () => {
  const begin = (ana: TestSeat) =>
    table(
      { ana, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: Array(6).fill('beer') },
    );

  it('Stitches McCoy draws one, and one more for each life he is missing', () => {
    expect(
      who(begin({ character: 'draw-per-wound', lives: 4 }), 'ana').hand,
    ).toHaveLength(1);
    expect(
      who(begin({ character: 'draw-per-wound', lives: 2 }), 'ana').hand,
    ).toHaveLength(3);
  });

  it('Greedy Gil draws three', () => {
    expect(who(begin({ character: 'draw-three' }), 'ana').hand).toHaveLength(3);
  });

  it('Packrat Paddy keeps up to ten cards when his turn ends', () => {
    const many = Array(9).fill('shot');
    const s = four({ ana: { character: 'keep-ten', lives: 2, hand: many } });
    const ended = does(s, 'ana', { type: 'end' });
    expect(waits(ended)).not.toBe('discard ana');
    expect(who(ended, 'ana').hand).toHaveLength(9);
    const more = four({
      ana: { character: 'keep-ten', lives: 2, hand: Array(11).fill('shot') },
    });
    expect(waits(does(more, 'ana', { type: 'end' }))).toBe('discard ana');
  });
});

describe('Quicksilver Ines', () => {
  it('cancels a shot with any card in her hand', () => {
    const s = plays(
      four({ ana: { hand: ['shot'] }, ben: { character: 'any-dodge', hand: ['beer'] } }),
      'ana',
      'shot',
      {
        target: 'ben',
      },
    );
    const after = answers(s, 'ben', 'beer');
    expect(who(after, 'ben').lives).toBe(4);
  });
});

describe('when someone goes out', () => {
  const outlawOut = (rest: Record<string, TestSeat>) =>
    givesIn(
      givesIn(
        plays(
          four({ ana: { hand: ['shot'] }, ben: { role: 'outlaw', lives: 1 }, ...rest }),
          'ana',
          'shot',
          { target: 'ben' },
        ),
        'ben',
      ),
      'ben',
    );

  it('Wake-Drinker Walt gains two lives, up to as many as he had', () => {
    const s = outlawOut({
      cy: { character: 'heal-on-death', lives: 1 },
      dana: { character: 'heal-on-death', lives: 3 },
    });
    expect(who(s, 'ben').out).toBe(true);
    expect([who(s, 'cy').lives, who(s, 'dana').lives]).toEqual([3, 4]);
  });

  it('Coffin-Counter Cole draws two cards', () => {
    const s = outlawOut({ cy: { character: 'draw-on-death' } });
    expect(who(s, 'cy').hand).toHaveLength(3);
  });
});

describe('Thirsty Theo', () => {
  const theo = { character: 'double-beer' } as const;

  it('gains two lives from a beer', () => {
    const s = four({ ana: { ...theo, lives: 1 } });
    expect(who(plays(s, 'ana', 'beer'), 'ana').lives).toBe(3);
  });

  it('gets nothing from a beer once only two are left', () => {
    const s = table({
      ana: { ...theo, lives: 1, hand: ['beer'] },
      ben: {},
      cy: gone,
      dana: gone,
    });
    expect(who(plays(s, 'ana', 'beer'), 'ana').lives).toBe(1);
  });

  it('needs as many beers as the lives below one, two at a time', () => {
    const s = table(
      {
        ana: { ...theo, lives: 1, hand: ['beer', 'beer'], table: ['dynamite'] },
        ben: {},
        cy: {},
        dana: {},
      },
      { at: 'begin', deck: ['2♠'] },
    );
    expect(waits(s)).toBe('last-chance ana');
    const once = answers(s, 'ana', 'beer');
    expect(waits(once)).toBe('last-chance ana');
    const twice = answers(once, 'ana', 'beer');
    expect(who(twice, 'ana').lives).toBe(2);
  });
});

describe('One-Only Kip', () => {
  it('discards every other card of a name he lays down', () => {
    const s = four({
      ana: { character: 'one-only', hand: ['barrel', 'range3'] },
      ben: { table: ['barrel', 'range2'] },
      cy: { table: ['range3'] },
    });
    const after = plays(plays(s, 'ana', 'barrel'), 'ana', 'range3');
    expect(kinds(who(after, 'ben').table)).toEqual(['range2']);
    expect(who(after, 'cy').table).toEqual([]);
    expect(kinds(who(after, 'ana').table)).toEqual(['barrel', 'range3']);
  });

  it('for a jail he puts in front of someone else, too', () => {
    const s = four({
      ana: { character: 'one-only', hand: ['jail'] },
      ben: { role: 'outlaw' },
      cy: { table: ['jail'] },
    });
    const after = plays(s, 'ana', 'jail', { target: 'ben' });
    expect(who(after, 'cy').table).toEqual([]);
    expect(kinds(who(after, 'ben').table)).toEqual(['jail']);
  });
});

describe('the four that cancel a shot, against Fay', () => {
  it('can’t be used on her turn', () => {
    const s = four({
      ana: { character: 'still-tables', hand: ['shot'] },
      ben: { hand: ['beer'], table: ['sombrero'] },
    });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(
      refused(shot, 'ben', { type: 'use', card: held(shot, 'ben', 'sombrero') }),
    ).toBe('quiet');
  });
});
