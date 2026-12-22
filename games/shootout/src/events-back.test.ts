import { describe, expect, it } from 'vitest';

import { carryOver } from './carry';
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

/** Five around the table, Ana to play, with Ben and Dana out: Ben went first. */
const five = (
  event: EventId,
  rest: Record<string, TestSeat> = {},
  more: Parameters<typeof table>[1] = {},
) =>
  table(
    {
      ana: { hand: ['beer'], character: 'own-scope', ...rest.ana },
      ben: { out: true, character: 'swap', role: 'outlaw', ...rest.ben },
      cy: { hand: ['beer'], character: 'own-mustang', role: 'outlaw', ...rest.cy },
      dana: { out: true, character: 'swap', role: 'renegade', ...rest.dana },
      eve: { hand: ['beer'], character: 'own-scope', role: 'deputy', ...rest.eve },
    },
    { event, ...more },
  );
/** Ends a turn, discarding what is too many. */
const over = (s: ShootoutState): ShootoutState => {
  const player = s.turn.player;
  let at = ends(s);
  while (at.turn.player === player && at.won === null) {
    at = does(at, player, shootout.autoMove?.(at, player) ?? { type: 'end' });
  }
  return at;
};

describe('Ghost Town', () => {
  it('gives whoever is out a turn, with three cards and no lives', () => {
    const s = over(five('ghost-town'));
    expect(s.turn.player).toBe('ben');
    expect(who(s, 'ben')).toMatchObject({ out: false, ghost: true, lives: 0 });
    expect(who(s, 'ben').hand).toHaveLength(3);
    expect(shootout.viewFor(s, null).people.ben).toMatchObject({
      ghost: true,
      role: 'outlaw',
      out: false,
    });
  });

  it('is over for them when their turn is', () => {
    const s = over(over(five('ghost-town')));
    expect(who(s, 'ben')).toMatchObject({ out: true, lives: 0, hand: [], table: [] });
    expect(who(s, 'ben').ghost).toBeUndefined();
    expect(s.turn.player).toBe('cy');
    expect(s.fell).toEqual(['ben', 'dana']);
  });

  it('puts them between the others for as long', () => {
    const near = (s: ShootoutState) => shootout.viewFor(s, 'ana').people.cy?.distance;
    const s = five('ghost-town', {
      ana: { character: 'swap' },
      cy: { character: 'own-barrel' },
      eve: { character: 'swap' },
    });
    expect(near(s)).toBe(1);
    expect(near(over(s))).toBe(2);
  });

  it('can’t hurt them', () => {
    const s = over(
      five(
        'ghost-town',
        { cy: { hand: ['shot', 'shot'] } },
        { deck: ['duel', 'beer', 'store'] },
      ),
    );
    const lost = does(plays(s, 'ben', 'duel', { target: 'cy' }), 'cy', {
      type: 'answer',
      card: held(s, 'cy', 'shot'),
    });
    expect([lost.turn.player, waits(givesIn(lost, 'ben'))]).toEqual(['ben', 'play ben']);
  });

  it('lets a life they gained be lost again, and no more', () => {
    const s = over(
      five('ghost-town', { cy: { hand: ['shot'] } }, { deck: ['duel', 'beer', 'store'] }),
    );
    const drunk = plays(s, 'ben', 'beer');
    expect(who(drunk, 'ben').lives).toBe(1);
    const duel = does(plays(drunk, 'ben', 'duel', { target: 'cy' }), 'cy', {
      type: 'answer',
      card: held(s, 'cy', 'shot'),
    });
    const hit = givesIn(duel, 'ben');
    expect([who(hit, 'ben').lives, who(hit, 'ben').out, waits(hit)]).toEqual([
      0,
      false,
      'play ben',
    ]);
  });

  it('leaves them their ability', () => {
    const drawn = (character: 'draw-per-wound' | 'draw-three' | 'best-of-three') =>
      who(over(five('ghost-town', { ben: { character } })), 'ben').hand.length;
    expect([
      drawn('draw-per-wound'),
      drawn('draw-three'),
      drawn('best-of-three'),
    ]).toEqual([5, 3, 3]);
    const s = over(
      five(
        'ghost-town',
        { ben: { character: 'first-from-discard' } },
        { discard: ['duel'] },
      ),
    );
    expect(
      kinds(who(does(s, 'ben', { type: 'draw', from: 'discard' }), 'ben').hand),
    ).toHaveLength(3);
  });

  it('lets them give up a life only once they have one', () => {
    const s = over(
      five(
        'ghost-town',
        { ben: { character: 'life-for-cards' } },
        { deck: ['beer', 'duel', 'store'] },
      ),
    );
    expect(refused(s, 'ben', { type: 'ability' })).toBe('last_life');
    expect(
      who(does(plays(s, 'ben', 'beer'), 'ben', { type: 'ability' }), 'ben').lives,
    ).toBe(0);
  });

  it('gives what they leave to whoever takes from the fallen', () => {
    const s = over(
      five(
        'ghost-town',
        { cy: { character: 'take-the-fallen', hand: [] } },
        { deck: ['mustang', 'duel', 'store'] },
      ),
    );
    const laid = plays(s, 'ben', 'mustang');
    expect(kinds(who(over(laid), 'cy').hand)).toContain('mustang');
  });

  it('counts for those who gain when anyone goes out', () => {
    const s = over(
      five('ghost-town', {
        cy: { character: 'heal-on-death', lives: 1 },
        eve: { character: 'draw-on-death', hand: [] },
      }),
    );
    const after = over(s);
    expect([who(after, 'cy').lives, who(after, 'eve').hand.length]).toEqual([3, 2]);
  });

  it('counts them in when the sheriff goes out on their turn', () => {
    const s = over(
      table(
        {
          ana: { role: 'sheriff', lives: 1, hand: [], character: 'own-scope' },
          ben: { role: 'outlaw', out: true, character: 'swap' },
          cy: { role: 'renegade', hand: [], character: 'own-scope' },
          dana: { role: 'deputy', out: true },
        },
        { event: 'ghost-town', deck: ['shot', 'beer', 'store'] },
      ),
    );
    const won = plays(s, 'ben', 'shot', { target: 'ana' });
    expect(won.won).toMatchObject({ side: 'outlaws' });
    // A ghost is not a survivor.
    expect(carryOver(won, null).survivors).toEqual(['cy']);
  });

  it('counts them among those left, so that a beer still saves', () => {
    const s = over(
      table(
        {
          ana: { role: 'sheriff', hand: ['beer'], lives: 1, character: 'own-scope' },
          ben: { role: 'outlaw', out: true, character: 'swap' },
          cy: { role: 'renegade', hand: [], character: 'own-scope' },
          dana: { role: 'deputy', out: true },
        },
        { event: 'ghost-town', deck: ['shot', 'store', 'scope'] },
      ),
    );
    const hit = givesIn(plays(s, 'ben', 'shot', { target: 'ana' }), 'ana');
    expect(waits(hit)).toBe('last-chance ana');
    expect(who(answers(hit, 'ana', 'beer'), 'ana').out).toBe(false);
  });

  it('rewards them for putting an outlaw out', () => {
    const s = over(
      five(
        'ghost-town',
        { cy: { lives: 1, hand: [], character: 'own-scope' } },
        { deck: ['shot', 'store', 'scope'] },
      ),
    );
    const shot = plays(s, 'ben', 'shot', { target: 'cy' });
    const after = shot.steps.at(-1)?.t === 'dodge' ? givesIn(shot, 'cy') : shot;
    expect([who(after, 'cy').out, who(after, 'ben').hand.length]).toEqual([true, 5]);
  });

  it('waits for the end of their turn before the law can win', () => {
    const s = over(
      table(
        {
          ana: { role: 'sheriff', hand: [], character: 'own-scope' },
          ben: { role: 'outlaw', out: true, character: 'swap' },
          cy: { role: 'renegade', lives: 1, hand: [], character: 'own-scope' },
          dana: { role: 'deputy', hand: [], character: 'own-scope' },
        },
        { event: 'ghost-town', deck: ['shot', 'beer', 'store'] },
      ),
    );
    const shot = plays(s, 'ben', 'shot', { target: 'cy' });
    expect(shot.won).toBeNull();
    expect(over(shot).won).toMatchObject({ side: 'law' });
  });
});

describe('Back from the Grave', () => {
  it('brings back whoever went out first, on their turn, with two lives and two cards', () => {
    const s = over(five('back-from-grave'));
    expect(s.turn.player).toBe('ben');
    expect(who(s, 'ben')).toMatchObject({ out: false, lives: 2 });
    // Two they come back with, and two for the turn.
    expect(who(s, 'ben').hand).toHaveLength(4);
    expect(shootout.viewFor(s, null).people.ben?.role).toBe('outlaw');
    const later = over(over(s));
    expect(later.turn.player).toBe('eve');
    expect(who(later, 'ben').out).toBe(false);
  });

  it('also brings back someone who went out this round, before their turn', () => {
    const s = five('back-from-grave', {
      ana: { hand: ['shot'] },
      ben: { out: false, lives: 1, hand: [] },
      dana: { out: false, hand: [] },
    });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(who(shot, 'ben').out).toBe(true);
    expect(who(over(shot), 'ben')).toMatchObject({ out: false, lives: 2 });
  });

  it('brings back one of three, who plays for the same as before', () => {
    const s = over(
      table(
        {
          ana: { role: 'deputy', hand: [], character: 'own-scope' },
          ben: { role: 'outlaw', out: true, character: 'swap' },
          cy: { role: 'renegade', hand: [], lives: 1, character: 'own-scope' },
        },
        { event: 'back-from-grave', deck: ['shot', 'store', 'scope', 'mustang'] },
      ),
    );
    expect([s.turn.player, who(s, 'ben').lives]).toEqual(['ben', 2]);
    // The outlaw is after the deputy: the renegade going out wins nobody the game.
    const shot = plays(s, 'ben', 'shot', { target: 'cy' });
    const after = shot.steps.at(-1)?.t === 'dodge' ? givesIn(shot, 'cy') : shot;
    expect([who(after, 'cy').out, after.won]).toEqual([true, null]);
  });
});
