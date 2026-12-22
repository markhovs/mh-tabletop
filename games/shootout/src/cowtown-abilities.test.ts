import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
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
import type { ShootoutState } from './types';

/** Four around the table, Ana to play; everyone holds a beer unless told otherwise. */
const four = (rest: Record<string, TestSeat>, more: Parameters<typeof table>[1] = {}) =>
  table(
    {
      ana: { hand: ['beer'], ...rest.ana },
      ben: { hand: ['beer'], ...rest.ben },
      cy: { hand: ['beer'], ...rest.cy },
      dana: { hand: ['beer'], ...rest.dana },
    },
    more,
  );

const ability = (
  s: ShootoutState,
  player: string,
  more: { cards?: string[]; target?: string } = {},
) => does(s, player, { type: 'ability', ...more });

describe('Blood-Price Bo', () => {
  const bo = { character: 'life-for-cards' } as const;

  it('gives up a life for two cards, as often as he likes', () => {
    const s = four({ ana: { ...bo, lives: 3 } });
    const twice = ability(ability(s, 'ana'), 'ana');
    expect([who(twice, 'ana').lives, who(twice, 'ana').hand.length]).toEqual([1, 5]);
  });

  it('never gives up his last life', () => {
    const s = four({ ana: { ...bo, lives: 1 } });
    expect(refused(s, 'ana', { type: 'ability' })).toBe('last_life');
  });

  it('only on his own turn', () => {
    const s = four({ ben: { ...bo } });
    expect(refused(s, 'ben', { type: 'ability' })).toBe('not_now');
  });
});

describe('Trade-Shot Tucker', () => {
  const tucker = {
    character: 'two-for-shot',
    hand: ['beer', 'stagecoach', 'shot'],
  } as const;

  it('discards two cards to shoot someone within reach, once a turn, besides his shot', () => {
    const s = four({ ana: { ...tucker, hand: [...tucker.hand] } });
    const [beer, coach] = [held(s, 'ana', 'beer'), held(s, 'ana', 'stagecoach')];
    const fired = ability(s, 'ana', { cards: [beer, coach], target: 'ben' });
    expect(waits(fired)).toBe('dodge ben');
    expect(kinds(fired.discard)).toEqual(['beer', 'stagecoach']);
    const dodged = givesIn(fired, 'ben');
    expect(waits(plays(dodged, 'ana', 'shot', { target: 'ben' }))).toBe('dodge ben');
    expect(
      refused(dodged, 'ana', {
        type: 'ability',
        cards: [held(dodged, 'ana', 'shot'), held(dodged, 'ana', 'shot')],
        target: 'ben',
      }),
    ).not.toBeNull();
  });

  it('can’t do it twice a turn', () => {
    const s = four({
      ana: { character: 'two-for-shot', hand: ['beer', 'stagecoach', 'shot', 'payday'] },
    });
    const fired = givesIn(
      ability(s, 'ana', {
        cards: [held(s, 'ana', 'beer'), held(s, 'ana', 'stagecoach')],
        target: 'ben',
      }),
      'ben',
    );
    expect(
      refused(fired, 'ana', {
        type: 'ability',
        cards: [held(fired, 'ana', 'shot'), held(fired, 'ana', 'payday')],
        target: 'ben',
      }),
    ).toBe('used_up');
  });

  it('needs two cards and someone in reach', () => {
    const s = four({ ana: { ...tucker, hand: [...tucker.hand] } });
    const beer = held(s, 'ana', 'beer');
    expect(refused(s, 'ana', { type: 'ability', cards: [beer], target: 'ben' })).toBe(
      'no_pay',
    );
    expect(
      refused(s, 'ana', {
        type: 'ability',
        cards: [beer, held(s, 'ana', 'shot')],
        target: 'cy',
      }),
    ).toBe('out_of_reach');
  });

  it('can only hit Diamondback Dale with at least one card that isn’t a diamond', () => {
    const s = four({
      ana: { character: 'two-for-shot', hand: ['2♦', '3♦', 'beer'] },
      ben: { character: 'diamond-proof' },
    });
    const [two, three] = who(s, 'ana').hand;
    expect(
      refused(s, 'ana', {
        type: 'ability',
        cards: [two ?? '', three ?? ''],
        target: 'ben',
      }),
    ).toBe('unaffected');
    expect(
      waits(
        ability(s, 'ana', { cards: [two ?? '', held(s, 'ana', 'beer')], target: 'ben' }),
      ),
    ).toBe('dodge ben');
  });
});

describe('Pawnbroker Pike', () => {
  const pike = {
    character: 'green-for-cards',
    hand: ['barrel', 'scope', 'mustang'],
  } as const;

  it('discards a card that stays on the table for two cards, twice a turn', () => {
    const s = four({ ana: { ...pike, hand: [...pike.hand] } });
    const once = ability(s, 'ana', { cards: [held(s, 'ana', 'barrel')] });
    expect(kinds(who(once, 'ana').hand).length).toBe(4);
    const twice = ability(once, 'ana', { cards: [held(once, 'ana', 'scope')] });
    expect(
      refused(twice, 'ana', { type: 'ability', cards: [held(twice, 'ana', 'mustang')] }),
    ).toBe('used_up');
  });

  it('only with such a card', () => {
    const s = four({ ana: { character: 'green-for-cards', hand: ['beer', 'knife'] } });
    expect(refused(s, 'ana', { type: 'ability', cards: [held(s, 'ana', 'beer')] })).toBe(
      'wrong_card',
    );
    expect(refused(s, 'ana', { type: 'ability', cards: [held(s, 'ana', 'knife')] })).toBe(
      'wrong_card',
    );
  });
});

describe('Shopkeeper Silas', () => {
  it('plays any card as a general store, once a turn', () => {
    const s = four(
      { ana: { character: 'any-store', hand: ['beer', 'shot'] } },
      { deck: ['dodge', 'dodge', 'dodge', 'dodge'] },
    );
    const store = ability(s, 'ana', { cards: [held(s, 'ana', 'beer')] });
    expect(waits(store)).toBe('pick ana');
    expect(kinds(store.discard)).toEqual(['beer']);
    let after = store;
    while (waits(after).startsWith('pick')) {
      const step = after.steps.at(-1);
      if (step?.t !== 'pick') break;
      after = does(after, step.player, { type: 'pick', card: step.cards[0] ?? '' });
    }
    expect(
      refused(after, 'ana', { type: 'ability', cards: [held(after, 'ana', 'shot')] }),
    ).toBe('used_up');
  });
});

describe('Lasso Lena', () => {
  const lena = { character: 'draw-from-table' } as const;

  it('may take a card from in front of any player instead of drawing', () => {
    const s = four(
      { ana: { ...lena, table: ['scope'] }, cy: { table: ['barrel'] } },
      { at: 'begin' },
    );
    expect(waits(s)).toBe('draw ana');
    const taken = takes(s, 'ana', 'cy', held(s, 'cy', 'barrel'));
    expect(kinds(who(taken, 'ana').hand)).toEqual(['beer', 'barrel']);
    expect(waits(taken)).toBe('play ana');
    const own = takes(s, 'ana', 'ana', held(s, 'ana', 'scope'));
    expect(kinds(who(own, 'ana').hand)).toEqual(['beer', 'scope']);
  });

  it('draws as anyone does when she likes, or when nothing lies anywhere', () => {
    const s = four({ ana: lena, cy: { table: ['barrel'] } }, { at: 'begin' });
    expect(who(does(s, 'ana', { type: 'draw', from: 'deck' }), 'ana').hand).toHaveLength(
      3,
    );
    const bare = four({ ana: lena }, { at: 'begin' });
    expect(waits(bare)).toBe('play ana');
  });

  it('takes no card from someone’s hand', () => {
    const s = four({ ana: lena, cy: { table: ['barrel'] } }, { at: 'begin' });
    expect(refused(s, 'ana', { type: 'take', from: 'cy', card: 'hand' })).toBe(
      'nothing_to_take',
    );
  });
});

describe('Mimic Mae', () => {
  const mae = { character: 'borrow' } as const;

  it('picks another player’s ability as her turn starts, before anything else', () => {
    const s = four(
      { ana: mae, ben: { character: 'draw-three' }, cy: { character: 'heal' } },
      { at: 'begin', deck: Array(5).fill('dodge') },
    );
    expect(waits(s)).toBe('borrow ana');
    const picked = does(s, 'ana', { type: 'borrow', character: 'draw-three' });
    expect(who(picked, 'ana').borrowed).toBe('draw-three');
    expect(who(picked, 'ana').hand).toHaveLength(4);
    expect(shootout.viewFor(picked, 'cy').people.ana?.borrowed).toBe('draw-three');
  });

  it('can only pick someone still in the game, and not herself', () => {
    const s = four(
      {
        ana: mae,
        ben: { character: 'draw-three', out: true },
        cy: { character: 'heal' },
      },
      { at: 'begin' },
    );
    expect(refused(s, 'ana', { type: 'borrow', character: 'draw-three' })).toBe(
      'not_now',
    );
    expect(refused(s, 'ana', { type: 'borrow', character: 'borrow' })).toBe('not_now');
  });

  it('keeps it until her next turn, also when it’s someone else’s', () => {
    const s = four({ ana: { ...mae, borrowed: 'any-dodge' } });
    const shot = plays(
      four({
        ana: { hand: ['shot'] },
        ben: { ...mae, borrowed: 'any-dodge', hand: ['beer'] },
      }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(who(answers(shot, 'ben', 'beer'), 'ben').lives).toBe(4);
    expect(who(s, 'ana').borrowed).toBe('any-dodge');
  });
});

describe('Generous Gideon', () => {
  const gideon = { character: 'share-draw' } as const;

  it('draws one card for each player and one more, gives one to each other player, keeps two', () => {
    const deck = ['shot', 'dodge', 'beer', 'payday', 'stagecoach'];
    const s = four({ ana: gideon }, { at: 'begin', deck });
    expect(waits(s)).toBe('give ana');
    expect(shootout.viewFor(s, 'ana').private).toHaveLength(5);
    expect(shootout.viewFor(s, 'ben').private).toEqual([]);
    let at = s;
    for (const kind of ['payday', 'stagecoach', 'beer'] as const) {
      const step = at.steps.at(-1);
      if (step?.t !== 'give') throw new Error('not giving');
      at = does(at, 'ana', {
        type: 'pick',
        card: step.cards.find((c) => c.startsWith(kind)) ?? '',
      });
    }
    expect(kinds(who(at, 'ben').hand)).toEqual(['beer', 'payday']);
    expect(kinds(who(at, 'cy').hand)).toEqual(['beer', 'stagecoach']);
    expect(kinds(who(at, 'dana').hand)).toEqual(['beer', 'beer']);
    expect(kinds(who(at, 'ana').hand)).toEqual(['beer', 'shot', 'dodge']);
    expect(waits(at)).toBe('play ana');
  });

  it('keeps his two first when there are too few cards for everyone', () => {
    // Only three cards are left to draw when his turn begins, with nothing to shuffle.
    const full = four({ ana: gideon }, { turn: 'dana', deck: ['shot', 'dodge', 'beer'] });
    const s = does({ ...full, deck: full.deck.slice(0, 3), discard: [] }, 'dana', {
      type: 'end',
    });
    expect(waits(s)).toBe('give ana');
    const before = (id: string) => who(s, id).hand.length;
    const step = s.steps.at(-1);
    if (step?.t !== 'give') throw new Error('not giving');
    expect(step.cards).toHaveLength(3);
    const given = does(s, 'ana', { type: 'pick', card: step.cards[0] ?? '' });
    expect(waits(given)).toBe('play ana');
    expect(who(given, 'ana').hand).toHaveLength(before('ana') + 2);
    expect(who(given, 'ben').hand).toHaveLength(before('ben') + 1);
    expect(who(given, 'cy').hand).toHaveLength(before('cy'));
  });
});

describe('Busy Bess', () => {
  const bess = { character: 'draw-off-turn' } as const;

  it('draws a card for every card she plays or uses when it isn’t her turn', () => {
    const shot = plays(
      four({ ana: { hand: ['shot'] }, ben: { ...bess, hand: ['dodge'] } }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(who(answers(shot, 'ben', 'dodge'), 'ben').hand).toHaveLength(1);
    const shield = plays(
      four({ ana: { hand: ['shot'] }, ben: { ...bess, hand: [], table: ['sombrero'] } }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    expect(
      who(
        does(shield, 'ben', { type: 'use', card: held(shield, 'ben', 'sombrero') }),
        'ben',
      ).hand,
    ).toHaveLength(1);
  });

  it('in a duel, draws them all once it is over', () => {
    const s = four({
      ana: { hand: ['duel', 'shot', 'beer'] },
      ben: { ...bess, hand: ['shot', 'shot'] },
    });
    const duel = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    expect(who(duel, 'ben').hand).toHaveLength(1);
    const back = answers(duel, 'ana', 'shot');
    const again = answers(back, 'ben', 'shot');
    expect(who(again, 'ben').hand).toHaveLength(0);
    const over = givesIn(again, 'ana');
    expect(waits(over)).toBe('play ana');
    expect(who(over, 'ben').hand).toHaveLength(2);
  });

  it('draws them only once the life she lost in it is settled', () => {
    // On her last life, the card owed can't be the beer that would save her.
    const s = four(
      {
        ana: { hand: ['duel', 'shot'] },
        ben: { ...bess, lives: 1, hand: ['shot'] },
      },
      { deck: ['beer'] },
    );
    const duel = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    // Out of shots, she loses the duel and her last life, with no beer to save it.
    const back = answers(duel, 'ana', 'shot');
    expect(who(back, 'ben').out).toBe(true);
    expect(who(back, 'ben').hand).toEqual([]);
  });

  it('draws nothing for cards she has to give up', () => {
    const s = four({ ana: { hand: ['drop'] }, ben: { ...bess, hand: ['beer'] } });
    const dropped = plays(s, 'ana', 'drop', { target: 'ben', take: 'hand' });
    expect(who(dropped, 'ben').hand).toHaveLength(0);
  });

  it('draws nothing on her own turn', () => {
    const s = four({ ana: { ...bess, hand: ['beer'], lives: 2 } });
    expect(who(plays(s, 'ana', 'beer'), 'ana').hand).toHaveLength(0);
  });
});

describe('two who take the cards of the fallen (FAQ 3)', () => {
  it('take them in turn, the first clockwise from the fallen first', () => {
    const s = four({
      ana: { hand: ['shot'] },
      ben: { role: 'outlaw', lives: 1, hand: [], table: ['binoculars', 'scope'] },
      cy: { character: 'borrow', borrowed: 'take-the-fallen' },
      dana: { character: 'take-the-fallen' },
    });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(shot, 'ben').out).toBe(true);
    expect(waits(shot)).toBe('inherit cy');
    const first = takes(shot, 'cy', 'ben', held(shot, 'ben', 'scope'));
    expect(waits(first)).toBe('play ana');
    expect(kinds(who(first, 'cy').hand)).toEqual(['beer', 'scope']);
    expect(kinds(who(first, 'dana').hand)).toEqual(['beer', 'binoculars']);
    expect(who(first, 'ben').table).toEqual([]);
  });

  it('leave the sheriff nothing of a deputy he put out himself', () => {
    const s = four({
      ana: { character: 'take-the-fallen', hand: ['shot'] },
      ben: { role: 'deputy', lives: 1, hand: [], table: ['binoculars', 'scope'] },
      cy: { character: 'borrow', borrowed: 'take-the-fallen' },
    });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(waits(shot)).toBe('inherit cy');
    const first = takes(shot, 'cy', 'ben', held(shot, 'ben', 'scope'));
    // What falls to the sheriff goes with everything else he had.
    expect(who(first, 'ana').hand).toEqual([]);
    expect(who(first, 'ana').table).toEqual([]);
    expect(kinds(first.discard)).toContain('binoculars');
  });
});
