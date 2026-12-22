import { describe, expect, it } from 'vitest';

import { shootout } from './rules';
import {
  answers,
  does,
  ends,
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
import type { EventId, ShootoutState } from './types';

/** Four around the table with an event in force, Ana about to begin; nobody draws in a special way. */
const begins = (
  event: EventId,
  rest: Record<string, TestSeat> = {},
  more: Parameters<typeof table>[1] = {},
) => under(event, rest, { at: 'begin', ...more });
const under = (
  event: EventId,
  rest: Record<string, TestSeat> = {},
  more: Parameters<typeof table>[1] = {},
) =>
  table(
    {
      ana: { hand: ['beer'], character: 'swap', ...rest.ana },
      ben: { hand: ['beer'], character: 'own-scope', ...rest.ben },
      cy: { hand: ['beer'], ...rest.cy },
      dana: { hand: ['beer'], ...rest.dana },
    },
    { event, ...more },
  );
const auto = (s: ShootoutState) => {
  const id = s.steps.at(-1)?.player ?? '';
  return does(s, id, shootout.autoMove?.(s, id) ?? { type: 'end' });
};

describe('Twelve O’Clock', () => {
  it('takes a life at the start of every turn, before anything else', () => {
    const s = begins('twelve', { ana: { table: ['jail'] } }, { deck: ['2♠'] });
    expect(who(s, 'ana').lives).toBe(3);
    expect(who(s, 'ben').lives).toBe(3);
  });

  it('puts out whoever has one left, unless a beer saves them', () => {
    const s = begins('twelve', {
      ana: { lives: 1, role: 'outlaw' },
      ben: { role: 'sheriff' },
    });
    expect(waits(s)).toBe('last-chance ana');
    expect(who(answers(s, 'ana', 'beer'), 'ana').lives).toBe(1);
    const out = givesIn(s, 'ana');
    expect([who(out, 'ana').out, out.turn.player]).toEqual([true, 'ben']);
  });
});

describe('A Shot per Card', () => {
  it('shoots once for every card in hand, and no more for cards that come', () => {
    const s = begins('full-hand', {
      ana: { character: 'draw-when-hit', hand: ['dodge', 'shot'] },
    });
    expect(waits(s)).toBe('dodge ana');
    const once = givesIn(s, 'ana');
    expect([who(once, 'ana').lives, waits(once)]).toEqual([3, 'dodge ana']);
    const twice = answers(once, 'ana', 'dodge');
    expect(waits(twice)).toBe('play ana');
  });

  it('leaves an empty hand alone', () => {
    expect(waits(begins('full-hand', { ana: { hand: [] } }))).toBe('play ana');
  });
});

describe('Blood Brothers', () => {
  it('lets a player give a life to someone who misses one', () => {
    const s = begins('blood-brothers', { ben: { lives: 2 } });
    expect(waits(s)).toBe('give-life ana');
    expect(shootout.viewFor(s, 'ana').moves).toEqual([
      { type: 'pass' },
      { type: 'give-life', target: 'ben' },
    ]);
    const given = does(s, 'ana', { type: 'give-life', target: 'ben' });
    expect([who(given, 'ana').lives, who(given, 'ben').lives]).toEqual([3, 3]);
    expect(waits(given)).toBe('play ana');
    expect(who(does(s, 'ana', { type: 'pass' }), 'ana').lives).toBe(4);
  });

  it('is offered to nobody who can’t', () => {
    expect(waits(begins('blood-brothers'))).toBe('play ana');
    expect(
      waits(begins('blood-brothers', { ana: { lives: 1 }, ben: { lives: 2 } })),
    ).toBe('play ana');
  });

  it('gives cards to whoever draws for a life', () => {
    const s = begins('blood-brothers', {
      ana: { character: 'draw-when-hit' },
      ben: { lives: 2 },
    });
    expect(
      who(does(s, 'ana', { type: 'give-life', target: 'ben' }), 'ana').hand,
    ).toHaveLength(4);
  });
});

describe('Fresh Start', () => {
  const s = begins(
    'fresh-start',
    { ana: { spare: 'draw-three', table: ['jail'] } },
    { deck: ['K♥'] },
  );

  it('lets a player become their second character, for good, with two lives', () => {
    expect(waits(s)).toBe('become ana');
    expect(shootout.viewFor(s, 'ben').people.ana?.spare).toBe('draw-three');
    const other = does(s, 'ana', { type: 'become' });
    expect(who(other, 'ana')).toMatchObject({
      character: 'draw-three',
      lives: 2,
      maxLives: 4,
    });
    expect(who(other, 'ana').spare).toBeUndefined();
    // They draw as who they are now, and the sheriff has one life more.
    expect(who(other, 'ana').hand).toHaveLength(4);
  });

  it('gives nobody but the sheriff a life more', () => {
    const other = begins(
      'fresh-start',
      { ben: { spare: 'many-shots' } },
      { turn: 'ben' },
    );
    expect(who(does(other, 'ben', { type: 'become' }), 'ben').maxLives).toBe(4);
  });

  it('or stay who they are', () => {
    const same = does(s, 'ana', { type: 'pass' });
    expect(who(same, 'ana')).toMatchObject({ character: 'swap', lives: 4 });
  });

  it('comes before borrowing an ability', () => {
    const borrower = begins('fresh-start', {
      ana: { spare: 'borrow' },
      ben: { character: 'own-scope' },
    });
    expect(waits(borrower)).toBe('become ana');
    expect(waits(does(borrower, 'ana', { type: 'become' }))).toBe('borrow ana');
  });
});

describe('Old Mine', () => {
  it('gives a turn’s cards from the discards, then the deck', () => {
    const s = begins(
      'old-mine',
      { ana: { hand: [] } },
      { discard: ['duel', 'steal', 'saloon'] },
    );
    expect(kinds(who(s, 'ana').hand)).toEqual(['saloon', 'steal']);
    expect(kinds(s.discard)).toEqual(['duel']);
    const short = begins(
      'old-mine',
      { ana: { hand: [] } },
      { discard: ['duel'], deck: ['store'] },
    );
    expect(kinds(who(short, 'ana').hand)).toEqual(['duel', 'store']);
  });

  it('puts what is too many on the deck, unseen', () => {
    const s = ends(
      under('old-mine', { ana: { lives: 1, hand: ['shot', 'duel', 'beer'] } }),
    );
    const [shot, duel] = who(s, 'ana').hand;
    const after = does(s, 'ana', { type: 'discard', cards: [shot ?? '', duel ?? ''] });
    expect(after.discard).toEqual([]);
    // Ben draws from the deck, as there are no discards.
    expect(kinds(who(after, 'ben').hand)).toEqual(['beer', 'duel', 'shot']);
    expect(JSON.stringify(shootout.viewFor(after, 'cy'))).not.toContain(`"${duel}"`);
  });

  it('leaves cards drawn later to the deck', () => {
    const s = under(
      'old-mine',
      { ana: { hand: ['stagecoach'] } },
      { deck: ['duel', 'store'], discard: ['beer'] },
    );
    expect(kinds(who(plays(s, 'ana', 'stagecoach'), 'ana').hand)).toEqual([
      'duel',
      'store',
    ]);
  });

  it('swaps the piles for whoever may choose one', () => {
    const s = begins(
      'old-mine',
      { ana: { character: 'first-from-discard', hand: [] } },
      { discard: ['duel', 'steal'], deck: ['store'] },
    );
    expect(shootout.viewFor(s, 'ana').moves).toEqual([
      { type: 'draw', from: 'discard' },
      { type: 'draw', from: 'deck' },
    ]);
    expect(
      kinds(who(does(s, 'ana', { type: 'draw', from: 'deck' }), 'ana').hand),
    ).toEqual(['store', 'steal']);
    expect(
      kinds(who(does(s, 'ana', { type: 'draw', from: 'discard' }), 'ana').hand),
    ).toEqual(['steal', 'duel']);
  });

  it('gets back the card the best of three leaves', () => {
    const s = begins(
      'old-mine',
      { ana: { character: 'best-of-three', hand: [] } },
      { discard: ['duel', 'steal', 'saloon'] },
    );
    const after = does(s, 'ana', { type: 'pick', card: 'steal-0' });
    expect(kinds(after.discard)).toEqual(['steal']);
  });
});

describe('Strong Drink', () => {
  it('offers a life instead of the cards, to whoever misses one', () => {
    const s = begins('strong-drink', { ana: { lives: 2 } });
    expect(waits(s)).toBe('draw ana');
    const drunk = does(s, 'ana', { type: 'drink' });
    expect([who(drunk, 'ana').lives, who(drunk, 'ana').hand.length]).toEqual([3, 1]);
    expect(who(does(s, 'ana', { type: 'draw', from: 'deck' }), 'ana').hand).toHaveLength(
      3,
    );
    expect(waits(begins('strong-drink'))).toBe('play ana');
  });
});

describe('Frontier Law', () => {
  const law = (second: string, ana: TestSeat = {}, rest: Record<string, TestSeat> = {}) =>
    begins(
      'frontier-law',
      { ana: { character: 'draw-three', hand: [], ...ana }, ...rest },
      { deck: ['mustang', second, 'dodge'] },
    );

  it('shows the second card, and the turn can’t end while it can be played', () => {
    const s = law('payday');
    const card = held(s, 'ana', 'payday');
    expect(s.log).toContainEqual(expect.objectContaining({ what: 'shows', card }));
    expect(shootout.viewFor(s, 'ben').events?.must).toBe(card);
    expect(refused(s, 'ana', { type: 'end' })).toBe('must_first');
    expect(
      refused(does(s, 'ana', { type: 'play', card }), 'ana', { type: 'end' }),
    ).toBeNull();
  });

  it('asks nothing for a card that can’t be played', () => {
    expect(refused(law('dodge'), 'ana', { type: 'end' })).toBeNull();
    expect(
      refused(law('barrel', { table: ['barrel'] }), 'ana', { type: 'end' }),
    ).toBeNull();
  });

  it('looks again after every card', () => {
    const s = law(
      'steal',
      { hand: ['scope'] },
      { ben: { table: ['mustang'] }, dana: { table: ['mustang'] } },
    );
    expect(refused(s, 'ana', { type: 'end' })).toBeNull();
    expect(refused(plays(s, 'ana', 'scope'), 'ana', { type: 'end' })).toBe('must_first');
  });

  it('lets no other card of its kind go first', () => {
    const s = law('shot', { hand: ['shot'] });
    const [mine] = who(s, 'ana').hand;
    expect(refused(s, 'ana', { type: 'play', card: mine ?? '', target: 'ben' })).toBe(
      'must_first',
    );
  });

  it('has a beer drunk even by whoever misses no life', () => {
    const s = law('beer', { lives: 4 });
    expect(refused(s, 'ana', { type: 'end' })).toBe('must_first');
    expect(refused(plays(s, 'ana', 'beer'), 'ana', { type: 'end' })).toBeNull();
  });

  it('forgets a card that paid for another', () => {
    const s = law('payday', { hand: ['whisky'], lives: 2 });
    const paid = plays(s, 'ana', 'whisky', { pay: 'payday' });
    expect(shootout.viewFor(paid, 'ben').events?.must).toBeNull();
    expect(refused(paid, 'ana', { type: 'end' })).toBeNull();
  });

  it('is content with an answer', () => {
    const s = law('shot', { hand: ['duel'] }, { ben: { hand: ['shot'] } });
    const must = shootout.viewFor(s, 'ana').events?.must ?? '';
    const back = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    expect(
      refused(does(back, 'ana', { type: 'answer', card: must }), 'ana', { type: 'end' }),
    ).toBeNull();
  });

  it('shows the second of the two that the best of three keeps', () => {
    const s = begins(
      'frontier-law',
      { ana: { character: 'best-of-three', hand: [] } },
      { deck: ['payday', 'store', 'stagecoach'] },
    );
    const kept = does(s, 'ana', { type: 'pick', card: 'store-0' });
    expect(shootout.viewFor(kept, 'ana').events?.must).toBe('stagecoach-0');
  });

  it('is kept for a player who is away', () => {
    let s = law('duel');
    s = auto(s);
    expect(s.steps.at(-1)?.t).toBe('duel');
  });
});

describe('Red or Black', () => {
  const s = begins('red-or-black', { ana: { hand: [] } }, { deck: ['K♥', '2♠', '3♥'] });
  const guess = (at: ShootoutState, colour: 'red' | 'black') =>
    does(at, 'ana', { type: 'guess', colour });

  it('keeps every card guessed right, for as long as they like', () => {
    expect(waits(s)).toBe('guess ana');
    expect(refused(s, 'ana', { type: 'pass' })).toBe('not_now');
    const twice = guess(guess(s, 'red'), 'black');
    expect([who(twice, 'ana').hand.length, waits(twice)]).toEqual([2, 'guess ana']);
    const stopped = does(twice, 'ana', { type: 'pass' });
    expect([who(stopped, 'ana').hand.length, waits(stopped)]).toEqual([2, 'play ana']);
  });

  it('leaves no other way to draw', () => {
    const hand = begins('red-or-black', { ana: { character: 'first-from-hand' } });
    expect(waits(hand)).toBe('guess ana');
  });

  it('discards the one guessed wrong, and that is it', () => {
    const wrong = guess(s, 'black');
    expect([who(wrong, 'ana').hand, waits(wrong), wrong.discard.length]).toEqual([
      [],
      'play ana',
      1,
    ]);
  });
});

describe('Fresh Horses', () => {
  it('swaps any number of cards for new ones, once', () => {
    const s = begins(
      'fresh-horses',
      { ana: { hand: ['beer'] } },
      { deck: ['duel', 'store', 'gatling', 'saloon'] },
    );
    expect(waits(s)).toBe('swap ana');
    const [beer, duel] = who(s, 'ana').hand;
    const swapped = does(s, 'ana', { type: 'swap', cards: [beer ?? '', duel ?? ''] });
    expect(kinds(who(swapped, 'ana').hand)).toEqual(['store', 'gatling', 'saloon']);
    expect(waits(swapped)).toBe('play ana');
    expect(waits(does(s, 'ana', { type: 'pass' }))).toBe('play ana');
    expect(refused(s, 'ana', { type: 'swap', cards: [beer ?? '', beer ?? ''] })).toBe(
      'not_in_hand',
    );
    expect(refused(s, 'ana', { type: 'swap', cards: [] })).toBe('not_in_hand');
  });
});

describe('Ricochet', () => {
  const s = under('ricochet', {
    ana: { hand: ['shot', 'shot', 'shot'], character: 'own-mustang' },
    cy: { table: ['barrel', 'mustang'], hand: ['dodge'], character: 'own-mustang' },
  });
  const at = (from: ShootoutState, take: string) =>
    does(from, 'ana', {
      type: 'play',
      card: held(from, 'ana', 'shot'),
      target: 'cy',
      take,
    });

  it('shoots at a card in front of anyone, however far', () => {
    const shot = at(s, held(s, 'cy', 'mustang'));
    expect(waits(shot)).toBe('dodge cy');
    const hit = givesIn(shot, 'cy');
    expect(kinds(who(hit, 'cy').table)).toEqual(['barrel']);
    expect([who(hit, 'cy').lives, hit.turn.shots]).toEqual([4, 0]);
    expect(kinds(who(answers(shot, 'cy', 'dodge'), 'cy').table)).toEqual([
      'barrel',
      'mustang',
    ]);
  });

  it('can be stopped by a barrel', () => {
    expect(refused(at(s, held(s, 'cy', 'mustang')), 'cy', { type: 'barrel' })).toBeNull();
  });

  it('takes two dodges from whoever’s shots always do', () => {
    const hard = under('ricochet', {
      ana: { hand: ['shot'], character: 'two-dodges' },
      ben: { table: ['scope'], hand: ['dodge'] },
    });
    const shot = plays(hard, 'ana', 'shot', {
      target: 'ben',
      take: held(hard, 'ben', 'scope'),
    });
    expect(shootout.viewFor(shot, 'ben').asking?.needs).toBe(2);
  });

  it('can’t be aimed at a hand, nor without the event', () => {
    const card = held(s, 'ana', 'shot');
    expect(refused(s, 'ana', { type: 'play', card, target: 'cy', take: 'hand' })).toBe(
      'nothing_to_take',
    );
    const plain = under('train', {
      ana: { hand: ['shot'] },
      ben: { table: ['mustang'] },
    });
    expect(
      refused(plain, 'ana', {
        type: 'play',
        card: held(plain, 'ana', 'shot'),
        target: 'ben',
        take: held(plain, 'ben', 'mustang'),
      }),
    ).toBe('needless_target');
  });
});

describe('Steady Aim', () => {
  const s = under('steady-aim', {
    ana: { hand: ['shot', 'shot', 'shot', 'beer'], character: 'own-scope' },
    ben: { hand: ['dodge', 'dodge'] },
  });

  it('fires two shots together, which take two dodges', () => {
    const aimed = plays(s, 'ana', 'shot', { target: 'ben', pay: 'shot' });
    expect(shootout.viewFor(aimed, 'ben').asking?.needs).toBe(2);
    const hit = givesIn(answers(aimed, 'ben', 'dodge'), 'ben');
    expect([who(hit, 'ben').lives, hit.turn.shots]).toEqual([3, 0]);
    expect(
      refused(hit, 'ana', {
        type: 'play',
        card: held(hit, 'ana', 'shot'),
        target: 'ben',
      }),
    ).toBeNull();
  });

  it('takes no more than two from whoever’s shots always do', () => {
    const hard = under('steady-aim', {
      ana: { hand: ['shot', 'shot'], character: 'two-dodges' },
    });
    const shot = plays(hard, 'ana', 'shot', { target: 'ben', pay: 'shot' });
    expect(shootout.viewFor(shot, 'ben').asking?.needs).toBe(2);
  });

  it('hits whoever diamonds can’t touch if one of the two is something else', () => {
    const aims = (one: string, two: string) => {
      const proof = under('steady-aim', {
        ana: { hand: [one, two] },
        ben: { character: 'diamond-proof' },
      });
      const [card = '', pay = ''] = who(proof, 'ana').hand;
      return refused(proof, 'ana', { type: 'play', card, target: 'ben', pay });
    };
    expect(aims('2♦', 'Q♥')).toBeNull();
    expect(aims('Q♥', '2♦')).toBeNull();
    expect(aims('2♦', '3♦')).toBe('unaffected');
  });

  it('takes two shots, and someone in reach', () => {
    const card = held(s, 'ana', 'shot');
    expect(
      refused(s, 'ana', {
        type: 'play',
        card,
        target: 'ben',
        pay: held(s, 'ana', 'beer'),
      }),
    ).toBe('wrong_card');
    const far = under('steady-aim', {
      ana: { hand: ['shot', 'shot'] },
      cy: { table: ['mustang'] },
    });
    const [one, two] = who(far, 'ana').hand;
    expect(
      refused(far, 'ana', {
        type: 'play',
        card: one ?? '',
        target: 'cy',
        pay: two ?? '',
      }),
    ).toBe('out_of_reach');
  });
});

describe('Unfinished Business', () => {
  /** Ana's turn from its start, with `flipped` on the deck as it ends. */
  const turn = (flipped: string[], ana: TestSeat = {}) =>
    begins(
      'unfinished',
      { ana: { hand: [], ...ana } },
      { deck: ['duel', 'store', ...flipped] },
    );

  it('gives another turn for a heart, but only one', () => {
    const again = ends(turn(['K♥', 'mustang', 'scope', 'Q♥']));
    expect([again.turn.player, again.turn.number, waits(again)]).toEqual([
      'ana',
      3,
      'play ana',
    ]);
    expect(who(again, 'ana').hand).toHaveLength(4);
    expect(again.events?.left).toEqual(['ben', 'cy', 'dana']);
    expect(ends(again).turn.player).toBe('ben');
  });

  it('brings no event with it, and starts with what lies in front of them', () => {
    const jailed = begins(
      'unfinished',
      { ana: { hand: [], role: 'outlaw' }, ben: { role: 'sheriff' } },
      { deck: ['duel', 'store', 'K♥', '2♠'], coming: ['thirst'] },
    );
    const [jail] = jailed.deck.filter((card) => card.startsWith('jail-'));
    who(jailed, 'ana').table = [jail ?? ''];
    const again = ends(jailed);
    expect(again.events?.now).toBe('unfinished');
    expect(again.log.map(({ what }) => what)).toContain('locked');
    expect(again.turn.player).toBe('ben');
  });

  it('gives nothing for another card', () => {
    expect(ends(turn(['K♠'])).turn.player).toBe('ben');
  });

  it('lets whoever flips two choose', () => {
    const flipped = ends(turn(['K♠', 'K♥'], { character: 'two-flips' }));
    expect(waits(flipped)).toBe('choose ana');
    const [, heart] = shootout.viewFor(flipped, 'ana').asking?.open ?? [];
    const after = does(flipped, 'ana', { type: 'pick', card: heart ?? '' });
    expect([after.turn.player, after.turn.extra]).toEqual(['ana', true]);
  });

  it('is skipped by whoever sits in jail', () => {
    const s = begins(
      'unfinished',
      { ana: { table: ['jail'], role: 'outlaw' }, ben: { role: 'sheriff' } },
      { deck: ['K♠', 'K♥'] },
    );
    expect(s.turn.player).toBe('ben');
  });
});
