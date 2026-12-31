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
  waits,
  who,
} from './testing';
import type { CharacterId, Intent, ShootoutState } from './types';

const as = (character: CharacterId, more: TestSeat = {}): TestSeat => ({
  character,
  ...more,
});
const gone = { out: true };

/** Ana shoots Ben, who holds a beer unless told otherwise. */
const shot = (
  ana: TestSeat,
  ben: TestSeat,
  deck: string[] = [],
  rest: Record<string, TestSeat> = {},
) =>
  plays(
    table(
      {
        ana: { hand: ['shot'], ...ana },
        ben: { hand: ['beer'], ...ben },
        cy: { ...rest.cy },
        dana: { ...rest.dana },
      },
      { deck },
    ),
    'ana',
    'shot',
    { target: 'ben' },
  );

/** Ana begins a turn. */
const begins = (
  ana: TestSeat,
  deck: string[],
  { ben = {}, discard = [] }: { ben?: TestSeat; discard?: string[] } = {},
) => table({ ana, ben, cy: {}, dana: {} }, { at: 'begin', deck, discard });

describe('draw-when-hit', () => {
  it('draws a card for a life', () => {
    const s = givesIn(shot({}, as('draw-when-hit')), 'ben');
    expect(who(s, 'ben').hand).toHaveLength(2);
  });

  it('draws three for a survived dynamite', () => {
    const s = begins(as('draw-when-hit', { table: ['dynamite'] }), ['5♠']);
    expect(who(s, 'ana').lives).toBe(1);
    expect(who(s, 'ana').hand).toHaveLength(3 + 2);
  });

  it('draws after a beer has saved the last life, not before', () => {
    const last = as('draw-when-hit', { lives: 1 });
    const s = givesIn(shot({}, last, ['7♥']), 'ben');
    expect(who(s, 'ben').hand).toEqual(['beer-0']);
    expect(who(answers(s, 'ben', 'beer'), 'ben').hand).toEqual(['beer-1']);
  });
});

describe('red-second', () => {
  it.each(['6♥', '6♦'])('shows the second card, and draws another on %s', (red) => {
    const s = begins(as('red-second'), ['2♠', red, '3♣']);
    const { hand } = who(s, 'ana');
    expect(hand).toHaveLength(3);
    expect(s.log.find((e) => e.what === 'shows')?.card).toBe(hand[1]);
  });

  it('stops at two when it is black', () => {
    const s = begins(as('red-second'), ['6♥', '2♠', '3♣']);
    expect(who(s, 'ana').hand).toHaveLength(2);
    expect(s.log.find((e) => e.what === 'shows')?.card).toBe('dodge-0');
  });
});

describe('swap', () => {
  it('dodges with a shot', () => {
    const s = shot({}, as('swap', { hand: ['shot'] }));
    expect(who(answers(s, 'ben', 'shot'), 'ben').lives).toBe(4);
  });

  it('shoots with a dodge, which is the turn’s shot', () => {
    const ana = as('swap', { hand: ['dodge', 'shot'] });
    const s = plays(table({ ana, ben: {}, cy: {}, dana: {} }), 'ana', 'dodge', {
      target: 'ben',
    });
    expect(who(s, 'ben').lives).toBe(3);
    const card = held(s, 'ana', 'shot');
    expect(refused(s, 'ana', { type: 'play', card, target: 'ben' })).toBe('shot_already');
  });

  it.each([
    ['duel', { target: 'ben' }],
    ['ambush', {}],
  ] as const)('answers a %s with a dodge', (kind, more) => {
    const ben = as('swap', { hand: ['dodge'] });
    const s = plays(
      table({ ana: { hand: [kind] }, ben, cy: {}, dana: {} }),
      'ana',
      kind,
      more,
    );
    expect(who(answers(s, 'ben', 'dodge'), 'ben').lives).toBe(4);
  });
});

describe('take-from-attacker', () => {
  const grudge = as('take-from-attacker');

  it('takes a card from whoever cost the life', () => {
    const s = givesIn(shot({ hand: ['shot', 'duel'] }, grudge), 'ben');
    expect(kinds(who(s, 'ben').hand)).toEqual(['beer', 'duel']);
    expect(who(s, 'ana').hand).toEqual([]);
  });

  it('gets nothing from an empty hand or a dynamite', () => {
    expect(who(givesIn(shot({}, grudge), 'ben'), 'ben').hand).toHaveLength(1);
    const blown = begins({ ...grudge, table: ['dynamite'] }, ['5♠'], {
      ben: { hand: ['shot'] },
    });
    expect(who(blown, 'ben').hand).toHaveLength(1);
  });

  it('takes from whoever called a duel, but not when they called it themselves', () => {
    const others = { cy: {}, dana: {} };
    const called = table({ ana: { hand: ['duel', 'scope'] }, ben: grudge, ...others });
    expect(
      kinds(who(plays(called, 'ana', 'duel', { target: 'ben' }), 'ben').hand),
    ).toEqual(['scope']);
    const own = table({
      ana: { ...grudge, hand: ['duel'] },
      ben: { hand: ['shot', 'beer'] },
      ...others,
    });
    const lost = answers(plays(own, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    expect(who(lost, 'ana')).toMatchObject({ lives: 3, hand: [] });
  });
});

describe('first-from-hand', () => {
  it('may take the first card from any other hand', () => {
    const s = begins(as('first-from-hand'), ['6♥', '2♠'], { ben: { hand: ['scope'] } });
    expect(waits(s)).toBe('draw ana');
    expect(refused(s, 'ana', { type: 'draw', from: 'cy' })).toBe('nothing_to_take');
    expect(refused(s, 'ana', { type: 'draw', from: 'ana' })).toBe('nothing_to_take');
    expect(refused(s, 'ana', { type: 'draw', from: 'discard' })).toBe('nothing_to_take');
    const taken = does(s, 'ana', { type: 'draw', from: 'ben' });
    expect(kinds(who(taken, 'ana').hand)).toEqual(['scope', 'beer']);
    expect(who(taken, 'ben').hand).toEqual([]);
    const deck = does(s, 'ana', { type: 'draw', from: 'deck' });
    expect(kinds(who(deck, 'ana').hand)).toEqual(['beer', 'dodge']);
  });

  it('just draws when nobody has a card', () => {
    const s = begins(as('first-from-hand'), []);
    expect(waits(s)).toBe('play ana');
    expect(who(s, 'ana').hand).toHaveLength(2);
  });
});

describe('own-barrel', () => {
  it('always has one to try', () => {
    const s = shot({}, as('own-barrel'), ['7♥']);
    expect(who(does(s, 'ben', { type: 'barrel' }), 'ben').lives).toBe(4);
  });

  it('tries twice behind a real one', () => {
    let s = shot({}, as('own-barrel', { table: ['barrel'], hand: [] }), ['6♠', '6♥']);
    s = does(s, 'ben', { type: 'barrel' });
    expect(waits(s)).toBe('dodge ben');
    s = does(s, 'ben', { type: 'barrel' });
    expect(who(s, 'ben').lives).toBe(4);
  });
});

describe('best-of-three', () => {
  it('keeps two of the top three and puts one back on top', () => {
    const s = begins(as('best-of-three'), ['6♥', '2♠', 'A♠']);
    expect(waits(s)).toBe('put-back ana');
    const after = does(s, 'ana', { type: 'pick', card: 'dodge-0' });
    expect(who(after, 'ana').hand).toEqual(['beer-0', 'shot-0']);
    expect(after.deck[0]).toBe('dodge-0');
  });

  it('keeps what there is when fewer are left', () => {
    const s = table({ ana: {}, ben: as('best-of-three'), cy: {}, dana: {} });
    who(s, 'dana').hand = s.deck.splice(2);
    const after = does(s, 'ana', { type: 'end' });
    expect(waits(after)).toBe('play ben');
    expect(who(after, 'ben').hand).toHaveLength(2);
  });
});

describe('two-flips', () => {
  const picks = (s: ShootoutState, id: string, card: string) =>
    does(s, id, { type: 'pick', card });

  it('flips two cards and picks one, for a barrel', () => {
    const behind = shot({}, as('two-flips', { table: ['barrel'] }), ['6♠', '7♥']);
    const s = does(behind, 'ben', { type: 'barrel' });
    expect(waits(s)).toBe('choose ben');
    const lucky = picks(s, 'ben', 'beer-1');
    expect(who(lucky, 'ben').lives).toBe(4);
    expect(lucky.discard).toHaveLength(3);
    expect(waits(picks(s, 'ben', 'dodge-4'))).toBe('dodge ben');
  });

  it('does so for jail and dynamite', () => {
    const jail = begins(as('two-flips', { table: ['jail'] }), ['6♠', '6♥']);
    expect(waits(picks(jail, 'ana', 'beer-0'))).toBe('play ana');
    expect(picks(jail, 'ana', 'dodge-4').turn.player).toBe('ben');
    const tnt = begins(as('two-flips', { table: ['dynamite'] }), ['6♠', '6♥']);
    expect(who(picks(tnt, 'ana', 'dodge-4'), 'ana').lives).toBe(1);
    expect(who(picks(tnt, 'ana', 'beer-0'), 'ana').lives).toBe(4);
  });
});

describe('first-from-discard', () => {
  it('may take the first card from the discard pile', () => {
    const s = begins(as('first-from-discard'), ['6♥', '2♠'], {
      discard: ['duel', 'scope'],
      ben: { hand: ['shot'] },
    });
    expect(waits(s)).toBe('draw ana');
    const taken = does(s, 'ana', { type: 'draw', from: 'discard' });
    expect(kinds(who(taken, 'ana').hand)).toEqual(['scope', 'beer']);
    expect(kinds(taken.discard)).toEqual(['duel']);
    expect(refused(s, 'ana', { type: 'draw', from: 'ben' })).toBe('nothing_to_take');
  });

  it('just draws when there is none', () => {
    expect(waits(begins(as('first-from-discard'), []))).toBe('play ana');
  });
});

describe('heal', () => {
  /** Heals with the first two cards of whoever `from` is. */
  const heal = (s: ShootoutState, from: string): Intent => {
    const [one = '', two = ''] = who(s, from).hand;
    return { type: 'heal', cards: [one, two] };
  };

  it('turns two cards into a life, also in someone else’s turn, again and again', () => {
    const hand = ['shot', 'shot', 'shot', 'shot', 'shot', 'shot'];
    let s = table({ ana: {}, ben: as('heal', { lives: 2, hand }), cy: {}, dana: {} });
    expect(shootout.optionalPlayers?.(s)).toEqual(['ben']);
    const key = shootout.turnKey(s);
    s = does(s, 'ben', heal(s, 'ben'));
    s = does(s, 'ben', heal(s, 'ben'));
    expect(who(s, 'ben').lives).toBe(4);
    expect(who(s, 'ben').hand).toHaveLength(2);
    // Ana's clock runs on.
    expect(shootout.turnKey(s)).toBe(key);
    expect(shootout.optionalPlayers?.(s)).toEqual([]);
    expect(refused(s, 'ben', heal(s, 'ben'))).toBe('healthy');
  });

  it('is offered whatever is asked of them', () => {
    const ben = as('heal', { lives: 2, hand: ['shot', 'shot'] });
    const s = plays(
      table({ ana: { hand: ['store'] }, ben, cy: {}, dana: {} }),
      'ana',
      'store',
    );
    const [card = ''] = shootout
      .legalIntents(s, 'ana')
      .flatMap((intent) => (intent.type === 'pick' ? [intent.card] : []));
    const asked = does(s, 'ana', { type: 'pick', card });
    expect(waits(asked)).toBe('pick ben');
    expect(shootout.legalIntents(asked, 'ben')).toContainEqual(heal(asked, 'ben'));
    expect(who(does(asked, 'ben', heal(asked, 'ben')), 'ben').lives).toBe(3);
  });

  it('is for nobody else, and takes two different cards of one’s own', () => {
    const hurt = { lives: 2, hand: ['shot', 'shot'] };
    const s = table({ ana: hurt, ben: as('heal', hurt), cy: {}, dana: {} });
    expect(refused(s, 'ana', heal(s, 'ana'))).toBe('not_now');
    const [card = ''] = who(s, 'ben').hand;
    expect(refused(s, 'ben', { type: 'heal', cards: [card, card] })).toBe('not_in_hand');
    expect(refused(s, 'ben', heal(s, 'ana'))).toBe('not_in_hand');
  });

  it('waits while someone else has a card to answer', () => {
    const s = shot({}, {}, [], { cy: as('heal', { lives: 1, hand: ['shot', 'shot'] }) });
    expect(shootout.optionalPlayers?.(s)).toEqual([]);
    expect(refused(s, 'cy', heal(s, 'cy'))).toBe('not_now');
  });

  it('works while being shot at, and as a last chance even when two are left', () => {
    const doc = as('heal', {
      lives: 1,
      hand: ['shot', 'duel', 'scope'],
      role: 'renegade',
    });
    const s = shot({}, doc, [], { cy: gone, dana: gone });
    const early = does(s, 'ben', heal(s, 'ben'));
    expect(waits(early)).toBe('dodge ben');
    expect(who(early, 'ben').lives).toBe(2);
    const late = givesIn(s, 'ben');
    expect(waits(late)).toBe('last-chance ben');
    const saved = does(late, 'ben', heal(late, 'ben'));
    expect(who(saved, 'ben')).toMatchObject({ lives: 1, out: false });
    expect(waits(saved)).toBe('play ana');
  });
});

describe('two-dodges', () => {
  it('takes two dodges', () => {
    let s = shot(as('two-dodges'), { hand: ['dodge', 'dodge'] });
    s = answers(s, 'ben', 'dodge');
    expect(waits(s)).toBe('dodge ben');
    expect(who(answers(s, 'ben', 'dodge'), 'ben').lives).toBe(4);
  });

  it('counts a barrel’s heart as one of them', () => {
    const ben = { hand: ['dodge'], table: ['barrel'] };
    const s = does(shot(as('two-dodges'), ben, ['6♥']), 'ben', { type: 'barrel' });
    expect(waits(s)).toBe('dodge ben');
    expect(refused(s, 'ben', { type: 'barrel' })).toBe('not_now');
    expect(who(answers(s, 'ben', 'dodge'), 'ben').lives).toBe(4);
  });

  it('is escaped with two hearts by someone with two barrels', () => {
    const ben = as('own-barrel', { table: ['barrel'], hand: [] });
    let s = shot(as('two-dodges'), ben, ['6♥', '7♥']);
    s = does(s, 'ben', { type: 'barrel' });
    s = does(s, 'ben', { type: 'barrel' });
    expect(who(s, 'ben').lives).toBe(4);
  });

  it('fires a gatling like anyone else', () => {
    const ana = as('two-dodges', { hand: ['gatling'] });
    const s = table({ ana, ben: { hand: ['dodge'] }, cy: {}, dana: {} });
    expect(waits(answers(plays(s, 'ana', 'gatling'), 'ben', 'dodge'))).toBe('play ana');
  });
});

describe('last-card', () => {
  it('draws as soon as the hand is empty', () => {
    const ana = as('last-card', { hand: ['mustang'] });
    const s = table({ ana, ben: {}, cy: {}, dana: {} });
    expect(who(plays(s, 'ana', 'mustang'), 'ana').hand).toHaveLength(1);
    const dodged = answers(
      shot({}, as('last-card', { hand: ['dodge'] })),
      'ben',
      'dodge',
    );
    expect(who(dodged, 'ben').hand).toHaveLength(1);
  });

  it('waits until the shot or the duel is over', () => {
    const fired = shot(as('last-card'), {});
    expect(who(fired, 'ana').hand).toEqual([]);
    expect(who(givesIn(fired, 'ben'), 'ana').hand).toHaveLength(1);
    const ana = as('last-card', { hand: ['duel'] });
    const duel = plays(
      table({ ana, ben: { hand: ['shot'] }, cy: {}, dana: {} }),
      'ana',
      'duel',
      { target: 'ben' },
    );
    expect(who(duel, 'ana').hand).toEqual([]);
    const lost = answers(duel, 'ben', 'shot');
    expect(who(lost, 'ana').lives).toBe(3);
    expect(who(lost, 'ana').hand).toHaveLength(1);
  });

  it('draws after losing the last card to someone else', () => {
    const s = table({
      ana: { hand: ['steal'] },
      ben: as('last-card', { hand: ['beer'] }),
      cy: {},
      dana: {},
    });
    const after = plays(s, 'ana', 'steal', { target: 'ben', take: 'hand' });
    expect(who(after, 'ben').hand).toHaveLength(1);
  });

  it('goes without when every card is in play', () => {
    const ana = as('last-card', { hand: ['mustang'] });
    const s = table({ ana, ben: {}, cy: {}, dana: {} });
    who(s, 'cy').hand = s.deck.splice(0);
    expect(who(plays(s, 'ana', 'mustang'), 'ana').hand).toEqual([]);
  });
});

describe('take-the-fallen', () => {
  const fallen = { lives: 1, hand: ['scope'], table: ['range2'] };
  const killed = (s: ShootoutState) => givesIn(givesIn(s, 'ben'), 'ben');

  it('gets every card of whoever goes out', () => {
    const s = killed(shot({}, fallen, [], { cy: as('take-the-fallen') }));
    expect(kinds(who(s, 'cy').hand)).toEqual(['range2', 'scope']);
    expect(kinds(s.discard)).toEqual(['shot']);
  });

  it('doesn’t get a dynamite that went off', () => {
    const s = table(
      {
        ana: { role: 'outlaw', lives: 1, table: ['dynamite', 'scope'] },
        ben: as('take-the-fallen', { role: 'sheriff' }),
        cy: {},
        dana: {},
      },
      { at: 'begin', deck: ['5♠'] },
    );
    expect(kinds(who(s, 'ben').hand)[0]).toBe('scope');
    expect(kinds(s.discard)).toEqual(['dodge', 'dynamite']);
  });

  it('loses them again as a sheriff who got a deputy', () => {
    const ana = as('take-the-fallen', { hand: ['shot', 'beer'] });
    const s = killed(shot(ana, { ...fallen, role: 'deputy' }));
    expect(who(s, 'ana')).toMatchObject({ hand: [], table: [] });
    expect(kinds(s.discard).sort()).toEqual(['beer', 'range2', 'scope', 'shot']);
  });

  it('gets the reward on top', () => {
    const s = killed(shot(as('take-the-fallen'), { ...fallen, role: 'outlaw' }));
    expect(who(s, 'ana').hand).toHaveLength(2 + 3);
  });
});

describe('many-shots', () => {
  it('shoots as often as there are shots', () => {
    const ana = as('many-shots', { hand: ['shot', 'shot', 'shot'] });
    let s = table({ ana, ben: {}, cy: {}, dana: {} });
    for (let i = 0; i < 3; i++) s = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(s, 'ben').lives).toBe(1);
  });
});
