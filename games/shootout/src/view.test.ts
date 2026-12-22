import { describe, expect, it } from 'vitest';

import { buildDeck } from './deck';
import { shootout } from './rules';
import { does, givesIn, kinds, plays, table, who } from './testing';

const seen = (s: Parameters<typeof shootout.viewFor>[0], id: string | null) =>
  shootout.viewFor(s, id);

describe('what a player sees', () => {
  const s = table({
    ana: { hand: ['shot', 'beer'], table: ['scope'] },
    ben: { hand: ['dodge', 'duel'], lives: 1 },
    cy: { out: true },
    dana: {},
    eve: {},
  });

  it('is their own hand and role, and only counts of the others’', () => {
    const view = seen(s, 'ben');
    expect(view).toMatchObject({ you: 'ben', role: 'outlaw' });
    expect(kinds(view.hand)).toEqual(['dodge', 'duel']);
    expect(view.people.ana).toMatchObject({ cards: 2, lives: 4, out: false });
    expect(view.people.ana?.table).toEqual(who(s, 'ana').table);
    for (const card of who(s, 'ana').hand) {
      expect(JSON.stringify(view)).not.toContain(`"${card}"`);
    }
  });

  it('never is another’s role, except the sheriff’s and of those who are out', () => {
    const roles = (id: string | null) =>
      Object.values(seen(s, id).people).map((p) => p.role);
    expect(roles('ben')).toEqual(['sheriff', 'outlaw', 'outlaw', null, null]);
    expect(roles(null)).toEqual(['sheriff', null, 'outlaw', null, null]);
    // Being out shows nothing more.
    expect(roles('cy')).toEqual(['sheriff', null, 'outlaw', null, null]);
  });

  it('is every role once the game is over', () => {
    const last = { role: 'outlaw', lives: 1 } as const;
    const over = plays(
      table({
        ana: { hand: ['shot'] },
        ben: last,
        cy: { role: 'renegade', out: true },
        dana: { role: 'deputy' },
      }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    const view = seen(over, null);
    expect(view.won).toEqual({ side: 'law', players: ['ana', 'dana'] });
    expect(Object.values(view.people).map((p) => p.role)).not.toContain(null);
  });

  it('has how far everyone else still in is', () => {
    const far = (id: string | null) =>
      Object.values(seen(s, id).people).map((p) => p.distance);
    expect(far('ben')).toEqual([1, null, null, 1, 2]);
    expect(far('ana')).toEqual([null, 1, null, 1, 1]);
    expect(far('cy')).toEqual([null, null, null, null, null]);
    expect(far(null)).toEqual([null, null, null, null, null]);
  });

  it('has how far their own weapon reaches, while they are in', () => {
    const armed = table({
      ana: { table: ['range3'] },
      ben: { table: ['barrel'] },
      cy: { out: true },
      dana: {},
    });
    const reach = (id: string | null) => seen(armed, id).reach;
    expect([reach('ana'), reach('ben'), reach('cy'), reach(null)]).toEqual([
      3,
      1,
      null,
      null,
    ]);
  });

  it('counts the deck, and shows only the top of the discard pile', () => {
    const thrown = table(
      { ana: {}, ben: {}, cy: {}, dana: {} },
      { discard: ['shot', 'beer'] },
    );
    const view = seen(thrown, 'ana');
    expect(view.deckCount).toBe(buildDeck(false, ['base', 'cowtown']).length - 2);
    expect(view.discard).toBe('beer-0');
    expect(JSON.stringify(view)).not.toContain('shot-0');
  });

  it('has the moves they can make, and nobody else’s', () => {
    expect(seen(s, 'ana').moves).toContainEqual({ type: 'end' });
    expect(seen(s, 'ben').moves).toEqual([]);
    expect(seen(s, 'cy').moves).toEqual([]);
    expect(seen(s, null).moves).toEqual([]);
  });

  it('has why a card can’t be played on their turn', () => {
    const armed = table({
      ana: {
        hand: ['shot', 'dodge', 'barrel', 'jail', 'steal', 'beer'],
        table: ['barrel'],
      },
      ben: { table: ['jail', 'mustang'], role: 'deputy' },
      cy: {},
      dana: { table: ['mustang'] },
    });
    expect(seen(armed, 'ana').stuck).toEqual({
      'shot-0': 'out_of_reach',
      'dodge-0': 'not_now',
      'barrel-0': 'have_one',
      'steal-0': 'out_of_reach',
    });
    expect(seen(armed, 'ben').stuck).toEqual({});
  });

  it('says that they have shot already rather than that some are too far', () => {
    const s = plays(
      table({
        ana: { hand: ['shot', 'shot'] },
        ben: { hand: ['dodge'] },
        cy: {},
        dana: {},
      }),
      'ana',
      'shot',
      { target: 'dana' },
    );
    expect(seen(s, 'ana').stuck).toEqual({ 'shot-1': 'shot_already' });
  });

  it('never goes under no lives, even after a dynamite', () => {
    const blown = table(
      {
        ana: { role: 'outlaw', lives: 1, hand: ['beer'], table: ['dynamite'] },
        ben: { role: 'sheriff' },
        cy: {},
        dana: {},
      },
      { at: 'begin', deck: ['5♠'] },
    );
    expect(who(blown, 'ana').lives).toBe(-2);
    expect(seen(blown, 'ben').people.ana?.lives).toBe(0);
    // How many beers it takes is no secret.
    expect(seen(blown, 'ben').asking).toMatchObject({ t: 'last-chance', needs: 3 });
  });
});

describe('what the table waits for', () => {
  it('is who is asked, by whom, and how many dodges it takes', () => {
    const s = plays(
      table({
        ana: { character: 'two-dodges', hand: ['shot'] },
        ben: { hand: ['dodge'] },
        cy: {},
        dana: {},
      }),
      'ana',
      'shot',
      { target: 'ben' },
    );
    const asking = {
      t: 'dodge',
      player: 'ben',
      by: 'ana',
      needs: 2,
      open: [],
      why: null,
      at: null,
      flinch: false,
    };
    expect(seen(s, 'cy').asking).toEqual(asking);
    expect(seen(s, 'ben').asking).toEqual(asking);
    expect(seen(givesIn(s, 'ben'), 'cy').asking).toMatchObject({ t: 'play', by: null });
  });

  it('says what a card is flipped for while its player chooses', () => {
    const s = table(
      {
        ana: { character: 'two-flips', table: ['jail'] },
        ben: {},
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect(seen(s, 'ben').asking).toMatchObject({
      t: 'choose',
      player: 'ana',
      why: 'jail',
    });
    expect(seen(s, 'ben').asking?.open).toHaveLength(2);
  });

  it('shows everyone the cards of the store', () => {
    const s = plays(
      table({ ana: { hand: ['store'] }, ben: {}, cy: {}, dana: {} }),
      'ana',
      'store',
    );
    expect(seen(s, 'ben').asking?.open).toHaveLength(4);
    expect(seen(s, null).asking?.open).toHaveLength(4);
  });

  it('shows the three cards to choose from only to whoever chooses', () => {
    const s = table(
      { ana: { character: 'best-of-three' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin', deck: ['6♥', '2♠', 'A♠'] },
    );
    const three = ['beer-0', 'dodge-0', 'shot-0'];
    expect(seen(s, 'ana').private).toEqual(three);
    expect(shootout.secretsOf?.(s, 'ana')).toEqual(three);
    for (const id of ['ben', null]) {
      expect(seen(s, id).private).toEqual([]);
      expect(seen(s, id).asking).toMatchObject({ t: 'put-back', open: [] });
      for (const card of three) {
        expect(JSON.stringify(seen(s, id))).not.toContain(`"${card}"`);
      }
    }
    const after = does(s, 'ana', { type: 'pick', card: 'beer-0' });
    expect(JSON.stringify(seen(after, 'ben'))).not.toContain('beer-0');
  });
});
