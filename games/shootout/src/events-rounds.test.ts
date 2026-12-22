import { describe, expect, it } from 'vitest';

import { events } from './content/events';
import { create } from './create';
import { shootout } from './rules';
import {
  answers,
  does,
  ends,
  givesIn,
  kinds,
  plays,
  type TestSeat,
  table,
  takes,
  uses,
  waits,
  who,
} from './testing';
import type { EventId, ShootoutState } from './types';

const IDS = Object.keys(events) as EventId[];
const four = ['a', 'b', 'c', 'd'];
const deckOf = (id: EventId) => events[id].deck;
const isLast = (id: EventId) => 'last' in events[id];
const at = (s: ShootoutState) => s.events?.now ?? null;

/** Dana's turn is the last of the round; whatever is `coming` rules from the next. */
const lastTurn = (
  coming: EventId[],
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
    { turn: 'dana', coming, ...more },
  );

describe('the stack of events', () => {
  it('is only there if the host wants it', () => {
    expect(create(four, 'x', {}).events).toBeNull();
    expect(create(four, 'x', {}).people.a?.spare).toBeUndefined();
  });

  it.each(['town', 'wild'] as const)(
    'is all of one deck, its last one last (%s)',
    (deck) => {
      const coming = create(four, 'x', { events: deck }).events?.coming ?? [];
      expect([...coming].sort()).toEqual(IDS.filter((id) => deckOf(id) === deck).sort());
      expect(coming.map(isLast)).toEqual([...Array(14).fill(false), true]);
      expect(create(four, 'y', { events: deck }).events?.coming).not.toEqual(coming);
    },
  );

  it('is twelve of both decks and one of the last two, when they are mixed', () => {
    const stacks = Array.from(
      { length: 20 },
      (_, i) => create(four, `m${i}`, { events: 'both' }).events?.coming ?? [],
    );
    for (const coming of stacks) {
      expect(new Set(coming).size).toBe(13);
      expect(coming.map(isLast)).toEqual([...Array(12).fill(false), true]);
    }
    expect(new Set(stacks.map((coming) => coming.at(-1))).size).toBe(2);
    expect(new Set(stacks.flat()).size).toBe(30);
  });

  it('comes with a second character for everyone, if one could be needed', () => {
    const { people } = create(four, 'x', { events: 'town' });
    const all = Object.values(people).flatMap((p) => [p.character, p.spare]);
    expect(all).not.toContain(undefined);
    expect(new Set(all).size).toBe(8);
    expect(create(four, 'x', { events: 'wild' }).people.a?.spare).toBeUndefined();
  });
});

it('deals second characters for both decks mixed, too', () => {
  const { people } = create(four, 'x', { events: 'both' });
  expect(Object.values(people).map((p) => p.spare)).not.toContain(undefined);
});

describe('a round', () => {
  it('has no event at first, and everyone sees only the next', () => {
    const s = shootout.create(four, 'x', { events: 'town' });
    const [next, ...later] = s.events?.coming ?? [];
    const view = shootout.viewFor(s, null);
    expect(view.events).toMatchObject({ now: null, next, left: 15 });
    for (const id of later) expect(JSON.stringify(view)).not.toContain(`"${id}"`);
  });

  it('brings the next event before its first turn, and keeps it for the round', () => {
    let s = ends(lastTurn(['train', 'thirst', 'twelve']));
    expect([at(s), s.turn.player]).toEqual(['train', 'ana']);
    expect(s.log.find((entry) => entry.what === 'arrives')).toMatchObject({
      event: 'train',
      player: 'ana',
    });
    for (const id of ['ben', 'cy', 'dana']) {
      s = does(
        s,
        s.turn.player,
        shootout.autoMove?.(s, s.turn.player) ?? { type: 'end' },
      );
      while (s.turn.player !== id) {
        const asked = s.steps.at(-1)?.player ?? '';
        s = does(s, asked, shootout.autoMove?.(s, asked) ?? { type: 'end' });
      }
      expect(at(s)).toBe('train');
    }
    while (s.turn.player !== 'ana') {
      const asked = s.steps.at(-1)?.player ?? '';
      s = does(s, asked, shootout.autoMove?.(s, asked) ?? { type: 'end' });
    }
    expect(at(s)).toBe('thirst');
  });

  it('keeps the last event until the game is over', () => {
    const s = ends(lastTurn([], {}, { event: 'full-hand' }));
    expect(at(s)).toBe('full-hand');
    expect(waits(s)).toBe('dodge ana');
  });

  it('starts with the deputy when there are three, or whoever is next', () => {
    const three = (ben: TestSeat) =>
      table(
        {
          ana: { role: 'outlaw', hand: ['beer'] },
          ben: { role: 'deputy', hand: ['beer'], ...ben },
          cy: { role: 'renegade', hand: ['beer'] },
        },
        { turn: 'ana', coming: ['train', 'thirst'] },
      );
    const s = three({});
    if (s.events !== null) s.events.left = [];
    expect([ends(s).turn.player, at(ends(s))]).toEqual(['ben', 'train']);
    const gone = three({ out: true });
    if (gone.events !== null) gone.events.left = [];
    expect(ends(gone).turn.player).toBe('cy');
  });
});

describe('Gold Fever', () => {
  it('sends turns the other way, from the sheriff', () => {
    let s = ends(lastTurn(['gold-fever', 'thirst']));
    const order = [s.turn.player];
    while (at(s) === 'gold-fever') {
      const asked = s.steps.at(-1)?.player ?? '';
      s = does(s, asked, shootout.autoMove?.(s, asked) ?? { type: 'end' });
      if (s.turn.player !== order.at(-1)) order.push(s.turn.player);
    }
    expect(order).toEqual(['ana', 'dana', 'cy', 'ben', 'ana']);
  });

  it('says who is next, also from one round to another', () => {
    const s = ends(lastTurn(['gold-fever', 'thirst']));
    expect(shootout.viewFor(s, null).events?.after).toBe('dana');
    expect(shootout.viewFor(lastTurn(['thirst']), null).events?.after).toBe('ana');
  });

  it('leaves the store and the dynamite going clockwise', () => {
    const s = table(
      {
        ana: { hand: ['store', 'beer'] },
        ben: {},
        cy: {},
        dana: { table: [] },
      },
      { event: 'gold-fever' },
    );
    const card = who(s, 'ana').hand[0] ?? '';
    const open = does(s, 'ana', { type: 'play', card });
    const [first] =
      open.steps.at(-1)?.t === 'pick'
        ? (shootout.viewFor(open, 'ana').asking?.open ?? [])
        : [];
    expect(waits(does(open, 'ana', { type: 'pick', card: first ?? '' }))).toBe(
      'pick ben',
    );
    const lit = table(
      { ana: { table: ['dynamite'], hand: ['beer'] }, ben: {}, cy: {}, dana: {} },
      { event: 'gold-fever', at: 'begin', deck: ['K♥'] },
    );
    expect(kinds(who(lit, 'ben').table)).toEqual(['dynamite']);
  });
});

describe('Gang in Town', () => {
  it('makes everyone with green cards discard one of their choice', () => {
    const s = ends(
      lastTurn(['gang'], {
        ben: { table: ['jail', 'mustang'] },
        cy: { table: ['bible'] },
        dana: { table: ['range2'] },
      }),
    );
    expect(waits(s)).toBe('shed ben');
    expect(shootout.viewFor(s, 'ben').moves).toHaveLength(2);
    const after = takes(s, 'ben', 'ben', who(s, 'ben').table[0] ?? '');
    expect(kinds(who(after, 'ben').table)).toEqual(['mustang']);
    // One card leaves no choice, and cards that are used are not green.
    expect(kinds(who(after, 'cy').table)).toEqual(['bible']);
    expect(who(after, 'dana').table).toEqual([]);
    expect(after.turn.player).toBe('ana');
  });

  it('lets a dynamite go', () => {
    const s = ends(lastTurn(['gang'], { ana: { table: ['dynamite'] } }));
    expect(who(s, 'ana').table).toEqual([]);
  });
});

describe('The Doctor', () => {
  it('gives a life to everyone who has the fewest', () => {
    const s = ends(
      lastTurn(['doctor'], { ana: { lives: 2 }, ben: { lives: 2 }, cy: { lives: 3 } }),
    );
    expect(['ana', 'ben', 'cy', 'dana'].map((id) => who(s, id).lives)).toEqual([
      3, 3, 3, 4,
    ]);
  });
});

describe('Who Flinches', () => {
  it('asks everyone in turn, round and round, until someone doesn’t dodge', () => {
    let s = ends(
      lastTurn(['who-flinches'], {
        ana: { hand: ['dodge', 'dodge'] },
        ben: { hand: ['dodge'] },
        cy: { hand: ['dodge'] },
        dana: { hand: ['dodge'] },
      }),
    );
    for (const id of ['ana', 'ben', 'cy', 'dana', 'ana']) {
      expect(waits(s)).toBe(`dodge ${id}`);
      s = answers(s, id, 'dodge');
    }
    // Ben has nothing left to dodge with.
    expect(who(s, 'ben').lives).toBe(2);
    expect(who(s, 'cy').lives).toBe(4);
    expect(s.turn.player).toBe('ana');
  });

  it('can be got out of with a barrel, a card on the table or an ability', () => {
    const s = ends(
      lastTurn(
        ['who-flinches'],
        {
          ana: { character: 'own-barrel', hand: [] },
          ben: { table: ['bible'], hand: [] },
        },
        { deck: ['K♥', '2♥'] },
      ),
    );
    const tried = does(s, 'ana', { type: 'barrel' });
    expect(waits(tried)).toBe('dodge ben');
    const card = who(tried, 'ben').table[0] ?? '';
    expect(waits(does(tried, 'ben', { type: 'use', card }))).toBe('dodge cy');
  });

  it('is nobody’s doing', () => {
    const s = ends(lastTurn(['who-flinches'], { ana: { character: 'draw-when-hit' } }));
    const hit = givesIn(s, 'ana');
    expect(who(hit, 'ana').lives).toBe(2);
    // One beer, two for the lives, and two for the turn.
    expect(who(hit, 'ana').hand).toHaveLength(5);
  });

  it('lets a beer save whoever it would put out', () => {
    const s = ends(
      lastTurn(['who-flinches'], { ana: { lives: 1, hand: ['beer', 'beer'] } }),
    );
    const dying = givesIn(s, 'ana');
    expect(waits(dying)).toBe('last-chance ana');
    const saved = answers(answers(dying, 'ana', 'beer'), 'ana', 'beer');
    expect(who(saved, 'ana').lives).toBe(1);
  });
});

it('a card laid on the turn before can be used once an event asks', () => {
  const dodge: TestSeat = { hand: ['dodge'], character: 'own-scope' };
  let s = table(
    { ana: dodge, ben: dodge, cy: dodge, dana: { hand: ['iron-plate'] } },
    { turn: 'dana', coming: ['who-flinches'] },
  );
  s = ends(plays(s, 'dana', 'iron-plate'));
  for (const id of ['ana', 'ben', 'cy']) s = answers(s, id, 'dodge');
  expect(waits(s)).toBe('dodge dana');
  expect(waits(uses(s, 'dana', 'iron-plate'))).not.toBe('dodge dana');
});

describe('before a round’s first turn', () => {
  it('nobody’s turn it is, for those whose ability asks', () => {
    // Dana played last, but her turn is over.
    const s = ends(
      lastTurn(['who-flinches'], {
        ana: { hand: ['dodge'] },
        ben: { hand: ['dodge'] },
        cy: { hand: ['dodge'], table: ['barrel'] },
        dana: { hand: ['dodge'], character: 'draw-off-turn' },
      }),
    );
    const round = ['ana', 'ben', 'cy'].reduce((at, id) => answers(at, id, 'dodge'), s);
    expect(who(answers(round, 'dana', 'dodge'), 'dana').hand).toHaveLength(1);
  });
});
