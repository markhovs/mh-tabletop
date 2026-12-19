import { describe, expect, it } from 'vitest';

import { does, held, kinds, plays, refused, table, waits, who } from './testing';

const gone = { out: true };

describe('beer', () => {
  it('gains a life, up to as many as there were', () => {
    const hand = ['beer', 'beer', 'beer'];
    const s = table({ ana: { lives: 2, hand }, ben: {}, cy: {}, dana: {} });
    const once = plays(s, 'ana', 'beer');
    expect(who(once, 'ana').lives).toBe(3);
    const thrice = plays(plays(once, 'ana', 'beer'), 'ana', 'beer');
    expect(who(thrice, 'ana').lives).toBe(4);
    expect(thrice.discard).toHaveLength(3);
  });

  it('can be drunk by the last two players, but does nothing', () => {
    const s = table({ ana: { lives: 2, hand: ['beer'] }, ben: {}, cy: gone, dana: gone });
    const after = plays(s, 'ana', 'beer');
    expect(who(after, 'ana').lives).toBe(2);
    expect(kinds(after.discard)).toEqual(['beer']);
  });
});

describe('saloon', () => {
  it('gives everyone still in the game a life, also when only two are', () => {
    const s = table({
      ana: { lives: 2, hand: ['saloon'] },
      ben: { lives: 1 },
      cy: gone,
      dana: gone,
    });
    const after = plays(s, 'ana', 'saloon');
    expect(Object.values(after.people).map((p) => p.lives)).toEqual([3, 2, 0, 0]);
  });

  it('gives nobody more than they started with', () => {
    const s = table({ ana: { hand: ['saloon'] }, ben: { lives: 3 }, cy: {}, dana: {} });
    const after = plays(s, 'ana', 'saloon');
    expect(Object.values(after.people).map((p) => p.lives)).toEqual([4, 4, 4, 4]);
  });
});

describe('drawing cards', () => {
  it.each([
    ['stagecoach', 2],
    ['payday', 3],
  ] as const)('%s draws %i', (kind, count) => {
    const s = table({ ana: { hand: [kind] }, ben: {}, cy: {}, dana: {} });
    expect(who(plays(s, 'ana', kind), 'ana').hand).toEqual(s.deck.slice(0, count));
  });

  it('can draw the very card that was played, once the deck is empty', () => {
    const s = table({ ana: { hand: ['payday'] }, ben: {}, cy: {}, dana: {} });
    who(s, 'ben').hand = s.deck.splice(1);
    const after = plays(s, 'ana', 'payday');
    expect(who(after, 'ana').hand).toHaveLength(2);
    expect(kinds(who(after, 'ana').hand)).toContain('payday');
  });
});

describe('taking and dropping', () => {
  const five = (kind: string) =>
    table({
      ana: { hand: [kind], table: ['range5'] },
      ben: { hand: ['beer', 'shot'], table: ['barrel'] },
      cy: { hand: ['dodge'], table: ['mustang'] },
      dana: {},
      eve: { hand: ['duel'] },
    });

  it('takes the card chosen from the table', () => {
    const s = five('steal');
    const barrel = held(s, 'ben', 'barrel');
    const after = plays(s, 'ana', 'steal', { target: 'ben', take: barrel });
    expect(who(after, 'ana').hand).toEqual([barrel]);
    expect(who(after, 'ben').table).toEqual([]);
  });

  it('takes a card from the hand unseen', () => {
    const s = five('steal');
    const after = plays(s, 'ana', 'steal', { target: 'ben', take: 'hand' });
    expect(who(after, 'ana').hand).toHaveLength(1);
    expect([...who(after, 'ana').hand, ...who(after, 'ben').hand].sort()).toEqual(
      [...who(s, 'ben').hand].sort(),
    );
    expect(after.log.at(-1)).toMatchObject({ what: 'takes', target: 'ben' });
    expect(after.log.at(-1)).not.toHaveProperty('card');
  });

  it('reaches one place, whatever the weapon', () => {
    const s = five('steal');
    const card = held(s, 'ana', 'steal');
    const at = (target: string) =>
      refused(s, 'ana', { type: 'play', card, target, take: 'hand' });
    expect(at('cy')).toBe('out_of_reach');
    expect(at('eve')).toBeNull();
  });

  it('reaches further through a scope', () => {
    const s = table({
      ana: { hand: ['steal'], table: ['scope'] },
      ben: {},
      cy: { hand: ['beer'] },
      dana: {},
    });
    const after = plays(s, 'ana', 'steal', { target: 'cy', take: 'hand' });
    expect(kinds(who(after, 'ana').hand)).toEqual(['beer']);
  });

  it('drops a card of anyone’s, at any distance', () => {
    const s = five('drop');
    const mustang = held(s, 'cy', 'mustang');
    const after = plays(s, 'ana', 'drop', { target: 'cy', take: mustang });
    expect(who(after, 'cy').table).toEqual([]);
    expect(after.discard.at(-1)).toBe(mustang);
    const blind = plays(s, 'ana', 'drop', { target: 'cy', take: 'hand' });
    expect(kinds(blind.discard)).toEqual(['drop', 'dodge']);
  });

  it('needs someone else, who has such a card', () => {
    const s = five('drop');
    const card = held(s, 'ana', 'drop');
    const play = (more: object) => refused(s, 'ana', { type: 'play', card, ...more });
    expect(play({})).toBe('no_target');
    expect(play({ target: 'ana', take: 'hand' })).toBe('no_target');
    expect(play({ target: 'nobody', take: 'hand' })).toBe('no_target');
    expect(play({ target: 'dana', take: 'hand' })).toBe('nothing_to_take');
    expect(play({ target: 'ben' })).toBe('nothing_to_take');
    // What someone holds can't be named, so a guess tells nothing.
    expect(play({ target: 'ben', take: held(s, 'ben', 'beer') })).toBe('nothing_to_take');
  });
});

describe('the general store', () => {
  it('turns up a card for each player, and everyone takes one in turn', () => {
    let s = plays(
      table(
        { ana: { hand: ['store'] }, ben: {}, cy: gone, dana: {}, eve: {} },
        { deck: ['beer', 'shot', 'dodge', 'scope', 'duel'] },
      ),
      'ana',
      'store',
    );
    const pick = (id: string, kind: string) => {
      const step = s.steps.at(-1);
      const offer = step?.t === 'pick' ? step.cards : [];
      s = does(s, id, {
        type: 'pick',
        card: offer.find((c) => c.startsWith(kind)) ?? '',
      });
    };
    expect(waits(s)).toBe('pick ana');
    expect(refused(s, 'ana', { type: 'pick', card: s.deck[0] ?? '' })).toBe('not_now');
    pick('ana', 'scope');
    expect(waits(s)).toBe('pick ben');
    pick('ben', 'beer');
    expect(waits(s)).toBe('pick dana');
    pick('dana', 'shot');
    // Eve gets the last one without being asked.
    expect(waits(s)).toBe('play ana');
    expect(['ana', 'ben', 'dana', 'eve'].map((id) => kinds(who(s, id).hand))).toEqual([
      ['scope'],
      ['beer'],
      ['shot'],
      ['dodge'],
    ]);
  });

  it('gives out what there is when the cards run short', () => {
    const s = table({ ana: { hand: ['store'] }, ben: {}, cy: {}, dana: {} });
    who(s, 'dana').hand = s.deck.splice(1);
    const after = plays(s, 'ana', 'store');
    // The last card of the deck, and the store itself after a shuffle.
    expect(waits(after)).toBe('pick ana');
    const done = does(after, 'ana', { type: 'pick', card: 'store-0' });
    expect(who(done, 'ben').hand).toHaveLength(1);
    expect(waits(done)).toBe('play ana');
  });
});
