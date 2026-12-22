import { describe, expect, it } from 'vitest';

import { buildDeck, faceOf, kindOf } from './deck';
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
  uses,
  waits,
  who,
} from './testing';
import type { EventId } from './types';

/** Four around the table with an event in force, Ana to play. */
const under = (
  event: EventId,
  rest: Record<string, TestSeat> = {},
  more: Parameters<typeof table>[1] = {},
) =>
  table(
    {
      ana: { hand: ['beer'], ...rest.ana },
      ben: { hand: ['beer'], ...rest.ben },
      cy: { hand: ['beer'], ...rest.cy },
      dana: { hand: ['beer'], ...rest.dana },
    },
    { event, ...more },
  );
const begins = { at: 'begin' } as const;
const playing = (
  s: ReturnType<typeof table>,
  player: string,
  kind: 'shot' | 'beer' | 'dodge',
) => ({
  type: 'play' as const,
  card: held(s, player, kind),
});

describe('Blessing and Curse', () => {
  it('make every flipped card a heart, or a spade', () => {
    const behind = (event: EventId, card: string) =>
      does(
        plays(
          under(
            event,
            { ana: { hand: ['shot'] }, ben: { table: ['barrel'] } },
            { deck: [card] },
          ),
          'ana',
          'shot',
          { target: 'ben' },
        ),
        'ben',
        { type: 'barrel' },
      );
    expect(waits(behind('blessing', '2♠'))).toBe('play ana');
    expect(waits(behind('curse', 'K♥'))).toBe('dodge ben');
  });

  it('decide what a dynamite does', () => {
    const lit = (event: EventId, card: string) =>
      who(
        under(event, { ana: { table: ['dynamite'] } }, { ...begins, deck: [card] }),
        'ana',
      ).lives;
    expect(lit('curse', '5♥')).toBe(1);
    expect(lit('curse', 'K♥')).toBe(4);
    expect(lit('blessing', '5♠')).toBe(4);
  });

  it('decide for those who care about a colour', () => {
    const shown = (event: EventId, card: string) =>
      who(
        under(
          event,
          { ana: { character: 'red-second', hand: [] } },
          { ...begins, deck: ['K♠', card] },
        ),
        'ana',
      ).hand.length;
    expect(shown('blessing', '2♠')).toBe(3);
    expect(shown('curse', 'K♥')).toBe(2);
  });

  it('leave no diamonds for those they can’t touch', () => {
    const s = under('curse', {
      ana: { hand: ['9♦'] },
      ben: { character: 'diamond-proof' },
    });
    const card = who(s, 'ana').hand[0] ?? '';
    expect(
      refused(s, 'ana', { type: 'play', card, target: 'ben', take: 'hand' }),
    ).not.toBe('unaffected');
  });
});

describe('Hangover', () => {
  it('leaves nobody an ability', () => {
    const s = under('hangover', {
      ana: { character: 'many-shots', hand: ['shot', 'shot'] },
      ben: { character: 'own-barrel' },
    });
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(refused(shot, 'ben', { type: 'barrel' })).toBe('not_now');
    const after = givesIn(shot, 'ben');
    expect(
      refused(after, 'ana', { ...playing(after, 'ana', 'shot'), target: 'ben' }),
    ).toBe('shot_already');
  });

  it('gives nobody anything to borrow', () => {
    const s = under(
      'hangover',
      { ana: { character: 'borrow' }, ben: { character: 'draw-three' } },
      begins,
    );
    expect(waits(s)).toBe('play ana');
    expect(who(s, 'ana').hand).toHaveLength(3);
  });
});

describe('Trigger-Happy', () => {
  it('allows one shot more', () => {
    const s = under('trigger-happy', { ana: { hand: ['shot', 'shot', 'shot'] } });
    const shoot = (at: typeof s) =>
      givesIn(plays(at, 'ana', 'shot', { target: 'ben' }), 'ben');
    const twice = shoot(shoot(s));
    expect(
      refused(twice, 'ana', { ...playing(twice, 'ana', 'shot'), target: 'ben' }),
    ).toBe('shot_already');
  });
});

describe('The Preacher', () => {
  it('lets nobody play a beer, not even to stay in', () => {
    const s = under('preacher', {
      ana: { hand: ['beer', 'shot'], lives: 2 },
      ben: { lives: 1 },
    });
    expect(refused(s, 'ana', playing(s, 'ana', 'beer'))).toBe('no_beer');
    expect(shootout.viewFor(s, 'ana').stuck).toMatchObject({
      [held(s, 'ana', 'beer')]: 'no_beer',
    });
    const hit = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
    expect(who(hit, 'ben').out).toBe(true);
  });

  it('has nothing against a saloon', () => {
    const s = under('preacher', { ana: { hand: ['saloon'], lives: 2 } });
    expect(who(plays(s, 'ana', 'saloon'), 'ana').lives).toBe(3);
  });

  it('still lets two cards heal whoever they can', () => {
    const s = under('preacher', {
      ana: { hand: ['shot'] },
      ben: { character: 'heal', lives: 1, hand: ['beer', 'beer'] },
    });
    const dying = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
    expect(waits(dying)).toBe('last-chance ben');
    expect(shootout.autoMove?.(dying, 'ben')).toMatchObject({ type: 'heal' });
  });
});

it('The Preacher keeps beers away on someone else’s turn, too', () => {
  const s = under('preacher', {
    ana: { hand: ['shot'] },
    ben: { character: 'heal', lives: 1, hand: ['beer', 'beer'] },
  });
  const dying = givesIn(plays(s, 'ana', 'shot', { target: 'ben' }), 'ben');
  expect(
    refused(dying, 'ben', { type: 'answer', card: held(dying, 'ben', 'beer') }),
  ).toBe('no_beer');
});

describe('Sunday Sermon', () => {
  it('lets nobody shoot on their own turn, whatever they shoot with', () => {
    const s = under('sermon', {
      ana: { character: 'swap', hand: ['shot', 'dodge', 'gatling'] },
    });
    for (const kind of ['shot', 'dodge'] as const) {
      expect(refused(s, 'ana', { ...playing(s, 'ana', kind), target: 'ben' })).toBe(
        'no_shots',
      );
    }
    // It only looks like one.
    expect(waits(plays(s, 'ana', 'gatling'))).toBe('dodge ben');
  });

  it('loses whoever began a duel their life once it is answered', () => {
    const s = under('sermon', {
      ana: { hand: ['duel', 'shot'] },
      ben: { hand: ['shot'] },
    });
    const after = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
    expect(who(after, 'ana').lives).toBe(3);
    expect(kinds(who(after, 'ana').hand)).toEqual(['shot']);
  });
});

describe('Thirst and The Train’s In', () => {
  const drawn = (event: EventId, ana: TestSeat, more = {}) => {
    const s = under(event, { ana: { hand: [], ...ana } }, { ...begins, ...more });
    return waits(s) === 'play ana' ? who(s, 'ana').hand.length : waits(s);
  };

  it('change how many cards a turn starts with', () => {
    expect(drawn('thirst', { character: 'swap' })).toBe(1);
    expect(drawn('train', { character: 'swap' })).toBe(3);
    expect(drawn('thirst', { character: 'draw-three' })).toBe(2);
    expect(drawn('train', { character: 'draw-three' })).toBe(4);
    expect(drawn('thirst', { character: 'draw-per-wound', lives: 2 })).toBe(2);
    expect(drawn('train', { character: 'draw-per-wound', lives: 2 })).toBe(4);
  });

  it('let the best of three keep one, or all of them', () => {
    expect(drawn('train', {})).toBe(3);
    const s = under(
      'thirst',
      { ana: { hand: [] } },
      { ...begins, deck: ['shot', 'beer', 'dodge'] },
    );
    expect(waits(s)).toBe('put-back ana');
    const kept = does(s, 'ana', { type: 'pick', card: 'dodge-0' });
    expect(kinds(who(kept, 'ana').hand)).toEqual(['dodge']);
    expect(kinds(kept.deck.slice(0, 2))).toEqual(['shot', 'beer']);
  });

  it('leave a second card to show only if there is one', () => {
    expect(drawn('thirst', { character: 'red-second' }, { deck: ['K♥', '2♥'] })).toBe(1);
  });

  it('count a first card from elsewhere', () => {
    const from = (event: EventId) => {
      const s = under(event, { ana: { character: 'first-from-hand', hand: [] } }, begins);
      return who(does(s, 'ana', { type: 'draw', from: 'ben' }), 'ana').hand.length;
    };
    expect([from('thirst'), from('train')]).toEqual([1, 3]);
  });

  it('leave a card taken from the table as it is, and the train’s after it', () => {
    const taken = (event: EventId) => {
      const s = under(
        event,
        { ana: { character: 'draw-from-table', hand: [] }, ben: { table: ['barrel'] } },
        begins,
      );
      const card = held(s, 'ben', 'barrel');
      return who(does(s, 'ana', { type: 'take', from: 'ben', card }), 'ana').hand.length;
    };
    expect([taken('thirst'), taken('train')]).toEqual([1, 2]);
  });

  it('take from, or add to, what a sharer keeps', () => {
    const kept = (event: EventId) => {
      let s = under(event, { ana: { character: 'share-draw', hand: [] } }, begins);
      while (s.steps.at(-1)?.t === 'give') {
        s = does(s, 'ana', shootout.autoMove?.(s, 'ana') ?? { type: 'end' });
      }
      return ['ana', 'ben', 'cy', 'dana'].map((id) => who(s, id).hand.length);
    };
    expect(kept('thirst')).toEqual([1, 2, 2, 2]);
    expect(kept('train')).toEqual([3, 2, 2, 2]);
  });
});

describe('Close Quarters', () => {
  it('puts everyone one place away, and leaves the rest', () => {
    const s = under('close-quarters', {
      ana: { character: 'own-scope' },
      cy: { character: 'own-mustang' },
      dana: { table: ['mustang'] },
    });
    const far = (id: string) =>
      Object.values(shootout.viewFor(s, id).people).map((p) => p.distance);
    expect(far('ana')).toEqual([null, 1, 1, 1]);
    expect(far('ben')).toEqual([1, null, 2, 2]);
  });
});

describe('Lasso', () => {
  it('stills everything that lies in front of anyone', () => {
    const s = under('lasso', {
      ana: { table: ['range5', 'scope', 'knife'], hand: ['shot'] },
      ben: { table: ['barrel', 'bible', 'mustang'] },
    });
    const view = shootout.viewFor(s, 'ana');
    expect([view.reach, view.people.cy?.distance, view.people.ben?.distance]).toEqual([
      1, 2, 1,
    ]);
    const shot = plays(s, 'ana', 'shot', { target: 'ben' });
    expect(refused(shot, 'ben', { type: 'barrel' })).toBe('not_now');
    expect(refused(shot, 'ben', { type: 'use', card: held(s, 'ben', 'bible') })).toBe(
      'quiet',
    );
    expect(
      refused(s, 'ana', { type: 'use', card: held(s, 'ana', 'knife'), target: 'ben' }),
    ).toBe('quiet');
  });

  it('keeps nobody in jail, and the jail where it is', () => {
    const s = under('lasso', { ana: { table: ['jail'] } }, { ...begins, deck: ['2♠'] });
    expect(s.turn.player).toBe('ana');
    expect(kinds(who(s, 'ana').table)).toEqual(['jail']);
    expect(kinds(s.discard)).toHaveLength(1);
  });

  it('leaves a dynamite alone', () => {
    const s = under(
      'lasso',
      { ana: { table: ['dynamite'] } },
      { ...begins, deck: ['2♠'] },
    );
    expect([who(s, 'ana').lives, s.discard]).toEqual([4, []]);
    expect(kinds(who(s, 'ana').table)).toEqual(['dynamite']);
  });
});

describe('The Judge', () => {
  it('lets nothing be laid in front of anyone', () => {
    const s = under('judge', {
      ana: { hand: ['mustang', 'range2', 'knife', 'jail', 'dynamite', 'drop'] },
    });
    for (const kind of ['mustang', 'range2', 'knife', 'dynamite'] as const) {
      expect(refused(s, 'ana', { type: 'play', card: held(s, 'ana', kind) })).toBe(
        'no_laying',
      );
    }
    expect(
      refused(s, 'ana', { type: 'play', card: held(s, 'ana', 'jail'), target: 'ben' }),
    ).toBe('no_laying');
    expect(
      refused(s, 'ana', {
        type: 'play',
        card: held(s, 'ana', 'drop'),
        target: 'ben',
        take: 'hand',
      }),
    ).toBeNull();
  });
});

describe('Handcuffs', () => {
  const cuffed = (hand: string[], rest: Record<string, TestSeat> = {}) =>
    under(
      'handcuffs',
      { ana: { character: 'swap', hand, ...rest.ana }, ...rest },
      { ...begins, deck: ['K♠', 'Q♠'] },
    );

  it('ask for a suit once the cards are drawn, and allow only that', () => {
    const s = cuffed(['3♥', '9♦']);
    expect(waits(s)).toBe('suit ana');
    expect(who(s, 'ana').hand).toHaveLength(4);
    const named = does(s, 'ana', { type: 'name', suit: '♥' });
    const [payday, other] = who(named, 'ana').hand;
    expect(refused(named, 'ana', { type: 'play', card: payday ?? '' })).toBeNull();
    expect(shootout.viewFor(named, 'ana').stuck[other ?? '']).toBe('other_suit');
    expect(shootout.viewFor(named, 'ben').events?.suit).toBe('♥');
  });

  it('hold for answers on your own turn, and for nobody else', () => {
    const s = table(
      {
        ana: { hand: ['duel', 'A♠', 'K♥'], character: 'draw-three' },
        ben: { hand: ['Q♥', 'beer'] },
        cy: {},
        dana: {},
      },
      { event: 'handcuffs' },
    );
    s.turn.suit = '♦';
    const duel = who(s, 'ana').hand[0] ?? '';
    const back = answers(
      does(s, 'ana', { type: 'play', card: duel, target: 'ben' }),
      'ben',
      'shot',
    );
    expect(waits(back)).toBe('duel ana');
    expect(
      refused(back, 'ana', { type: 'answer', card: who(back, 'ana').hand[0] ?? '' }),
    ).toBe('other_suit');
  });

  it('leave cards on the table, and cards that only pay, free', () => {
    const s = under('handcuffs', {
      ana: { hand: ['whisky', 'A♠'], table: ['knife'], lives: 2 },
    });
    const { suit } = { suit: '♥' as const };
    s.turn.suit = suit;
    const drunk = plays(s, 'ana', 'whisky', { pay: 'shot' });
    expect(who(drunk, 'ana').lives).toBe(4);
    expect(waits(uses(s, 'ana', 'knife', { target: 'ben' }))).toBe('dodge ben');
  });

  it('leave no card of another suit to open a store with', () => {
    const s = under('handcuffs', { ana: { character: 'any-store', hand: ['A♠', 'K♥'] } });
    s.turn.suit = '♥';
    const [spade = '', heart = ''] = who(s, 'ana').hand;
    expect(refused(s, 'ana', { type: 'ability', cards: [spade] })).toBe('other_suit');
    expect(refused(s, 'ana', { type: 'ability', cards: [heart] })).toBeNull();
  });

  it('leave whoever is away what can still save them', () => {
    /** Ana loses the duel she began, with one life left. */
    const losing = (character: 'heal' | 'swap', hand: string[], suit: '♥' | '♠') => {
      const s = under('handcuffs', {
        ana: { character, lives: 1, hand: ['duel', ...hand] },
        ben: { hand: ['shot'] },
      });
      const back = answers(plays(s, 'ana', 'duel', { target: 'ben' }), 'ben', 'shot');
      back.turn.suit = suit;
      return givesIn(back, 'ana');
    };
    const paying = losing('heal', ['beer-0', 'stagecoach-0'], '♠');
    expect(waits(paying)).toBe('last-chance ana');
    expect(shootout.autoMove?.(paying, 'ana')).toMatchObject({ type: 'heal' });
    const [spade, heart] = ['♠', '♥'].map((suit) =>
      buildDeck(false, ['base', 'cowtown']).find(
        (card) => kindOf(card) === 'beer' && faceOf(card).suit === suit,
      ),
    );
    const drinking = losing('swap', [spade ?? '', heart ?? ''], '♥');
    expect(shootout.autoMove?.(drinking, 'ana')).toEqual({ type: 'answer', card: heart });
  });

  it('come off when the turn is over', () => {
    const s = under('handcuffs', { ana: { hand: [] } });
    s.turn.suit = '♠';
    expect(ends(s).turn.suit).toBeUndefined();
  });
});
