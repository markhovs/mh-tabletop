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
  uses,
  waits,
  who,
} from './testing';
import type { CardKind, ShootoutState } from './types';

const gone = { out: true };

/** Five around the table, Ana to play: Ben and Eve are one place away, Cy and Dana two. */
const five = (ana: TestSeat, rest: Record<string, TestSeat> = {}) =>
  table({
    ana,
    ben: { hand: ['beer'], ...rest.ben },
    cy: { hand: ['beer'], ...rest.cy },
    dana: { hand: ['beer'], ...rest.dana },
    eve: { hand: ['beer'], ...rest.eve },
  });

/** Ends Ana's turn and plays round to hers again, everyone else doing nothing. */
function roundAgain(s: ShootoutState): ShootoutState {
  let at = s;
  for (let guard = 0; guard < 40; guard++) {
    const step = at.steps.at(-1);
    if (step === undefined) throw new Error('the game stopped');
    if (step.player === 'ana' && step.t === 'play' && at !== s) return at;
    const move = shootout.autoMove?.(at, step.player);
    if (move === undefined) throw new Error('no move');
    at = does(at, step.player, move);
  }
  throw new Error('never came back to Ana');
}

describe('cards used from a later turn', () => {
  it('lie down, and can’t be used on the turn they were laid', () => {
    const s = plays(five({ hand: ['knife'] }), 'ana', 'knife');
    expect(kinds(who(s, 'ana').table)).toEqual(['knife']);
    expect(s.turn.laid).toEqual([held(s, 'ana', 'knife')]);
    expect(
      refused(s, 'ana', { type: 'use', card: held(s, 'ana', 'knife'), target: 'ben' }),
    ).toBe('settling');
    expect(shootout.viewFor(s, 'ben').settling).toEqual([held(s, 'ana', 'knife')]);
  });

  it('can be used from their player’s next turn, and are discarded then', () => {
    const later = roundAgain(plays(five({ hand: ['knife'] }), 'ana', 'knife'));
    const used = uses(later, 'ana', 'knife', { target: 'ben' });
    expect(waits(used)).toBe('dodge ben');
    expect(who(used, 'ana').table).toEqual([]);
    expect(kinds(used.discard).at(-1)).toBe('knife');
  });

  it('lie in front of you once each, like any card with a name (FAQ 7)', () => {
    const s = five({ hand: ['iron-plate'], table: ['iron-plate'] });
    expect(refused(s, 'ana', { type: 'play', card: held(s, 'ana', 'iron-plate') })).toBe(
      'have_one',
    );
  });

  it('go to the hand when someone takes them, and wait again once laid', () => {
    const s = five({ hand: ['honky-tonk', 'beer'] }, { dana: { table: ['knife'] } });
    const taken = plays(s, 'ana', 'honky-tonk', {
      target: 'dana',
      take: held(s, 'dana', 'knife'),
      pay: 'beer',
    });
    expect(kinds(who(taken, 'ana').hand)).toEqual(['knife']);
    const laid = plays(taken, 'ana', 'knife');
    expect(
      refused(laid, 'ana', {
        type: 'use',
        card: held(laid, 'ana', 'knife'),
        target: 'ben',
      }),
    ).toBe('settling');
  });

  it('are only used from their player’s own table', () => {
    const s = five({}, { ben: { table: ['knife'] } });
    expect(
      refused(s, 'ana', { type: 'use', card: held(s, 'ben', 'knife'), target: 'ben' }),
    ).toBe('not_on_table');
  });
});

describe('the guns among them', () => {
  it('knife: shoots someone one place away, besides the turn’s shot', () => {
    const s = five({ hand: ['shot'], table: ['knife'] });
    const shot = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
    expect(
      refused(shot, 'ana', { type: 'use', card: held(s, 'ana', 'knife'), target: 'cy' }),
    ).toBe('out_of_reach');
    expect(waits(uses(shot, 'ana', 'knife', { target: 'eve' }))).toBe('dodge eve');
  });

  it('derringer: shoots someone one place away and draws a card', () => {
    const s = uses(five({ table: ['derringer'] }), 'ana', 'derringer', { target: 'ben' });
    expect(waits(s)).toBe('dodge ben');
    expect(who(s, 'ana').hand).toHaveLength(1);
  });

  it('pepperbox: shoots someone within the weapon’s reach', () => {
    const near = five({ table: ['pepperbox'] });
    expect(
      refused(near, 'ana', {
        type: 'use',
        card: held(near, 'ana', 'pepperbox'),
        target: 'cy',
      }),
    ).toBe('out_of_reach');
    const armed = five({ table: ['pepperbox', 'range2'] });
    expect(waits(uses(armed, 'ana', 'pepperbox', { target: 'cy' }))).toBe('dodge cy');
  });

  it('buffalo rifle: shoots anyone, however far', () => {
    const s = five({ table: ['buffalo-rifle'] });
    expect(waits(uses(s, 'ana', 'buffalo-rifle', { target: 'cy' }))).toBe('dodge cy');
  });

  it('howitzer: shoots at everyone else, one after another', () => {
    const s = uses(five({ table: ['howitzer'] }), 'ana', 'howitzer');
    expect(waits(s)).toBe('dodge ben');
    expect(waits(givesIn(s, 'ben'))).toBe('dodge cy');
  });

  it('take one dodge each, whoever fires them (FAQ 4)', () => {
    const s = five(
      { character: 'two-dodges', table: ['knife'] },
      { ben: { hand: ['dodge'] } },
    );
    const dodged = answers(uses(s, 'ana', 'knife', { target: 'ben' }), 'ben', 'dodge');
    expect(waits(dodged)).toBe('play ana');
  });
});

describe('the others', () => {
  it('can-can: makes anyone discard a card, however far', () => {
    const s = five({ table: ['can-can'] }, { cy: { table: ['barrel'] } });
    const after = uses(s, 'ana', 'can-can', {
      target: 'cy',
      take: held(s, 'cy', 'barrel'),
    });
    expect(who(after, 'cy').table).toEqual([]);
    expect(kinds(after.discard)).toEqual(['can-can', 'barrel']);
  });

  it('covered wagon: takes a card from anyone, however far', () => {
    const s = five({ table: ['covered-wagon'] }, { cy: { table: ['barrel'] } });
    const after = uses(s, 'ana', 'covered-wagon', { target: 'cy', take: 'hand' });
    expect(kinds(who(after, 'ana').hand)).toEqual(['beer']);
  });

  it('canteen: gives its player a life on their turn', () => {
    const s = five({ lives: 2, table: ['canteen'] });
    expect(who(uses(s, 'ana', 'canteen'), 'ana').lives).toBe(3);
  });

  it('mail rider: draws three cards', () => {
    const s = five({ table: ['mail-rider'] });
    expect(who(uses(s, 'ana', 'mail-rider'), 'ana').hand).toHaveLength(3);
  });
});

describe('the four that cancel a shot', () => {
  const shotAt = (ben: TestSeat) =>
    plays(five({ hand: ['shot'] }, { ben }), 'ana', 'shot', { target: 'ben' });

  it.each(['iron-plate', 'sombrero', 'ten-gallon-hat'] as CardKind[])(
    '%s: cancels a shot when its player is shot at',
    (kind) => {
      const s = shotAt({ hand: [], table: [kind] });
      expect(waits(s)).toBe('dodge ben');
      const after = uses(s, 'ben', kind);
      expect([who(after, 'ben').lives, who(after, 'ben').table]).toEqual([4, []]);
      expect(waits(after)).toBe('play ana');
    },
  );

  it('bible: cancels a shot and draws a card', () => {
    const after = uses(shotAt({ hand: [], table: ['bible'] }), 'ben', 'bible');
    expect(who(after, 'ben').hand).toHaveLength(1);
  });

  it('aren’t used on their player’s own turn, nor against anything but a shot', () => {
    const own = five({ table: ['iron-plate'] });
    expect(
      refused(own, 'ana', { type: 'use', card: held(own, 'ana', 'iron-plate') }),
    ).toBe('not_now');
    const ambushed = plays(
      five({ hand: ['ambush'] }, { ben: { hand: [], table: ['iron-plate'] } }),
      'ana',
      'ambush',
    );
    expect(waits(ambushed)).toBe('ambush cy');
  });

  it('save no last life: only a beer does', () => {
    const s = shotAt({ lives: 1, hand: [], table: ['iron-plate'] });
    const hit = givesIn(s, 'ben');
    expect(who(hit, 'ben').out).toBe(true);
  });
});

describe('a game with only two left', () => {
  it('still lets anything but a beer be used', () => {
    const s = table({
      ana: { lives: 2, table: ['canteen'] },
      ben: {},
      cy: gone,
      dana: gone,
    });
    expect(who(uses(s, 'ana', 'canteen'), 'ana').lives).toBe(3);
  });
});
