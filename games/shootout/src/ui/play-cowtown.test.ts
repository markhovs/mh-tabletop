import { describe, expect, it } from 'vitest';

import { shootout } from '../rules';
import { does, held, plays, type TestSeat, table } from '../testing';
import type { ShootoutState, ShootoutView } from '../types';
import {
  choose,
  type Focus,
  offer,
  ownMove,
  playable,
  startAbility,
  tapCard,
  tapLaid,
  tapPlayer,
  targets,
  tooMany,
  up,
} from './play';

const four = (
  ana: TestSeat,
  ben: TestSeat = {},
  cy: TestSeat = {},
  dana: TestSeat = {},
) => table({ ana, ben, cy, dana });
const see = (s: ShootoutState, id = 'ana'): ShootoutView => shootout.viewFor(s, id);

describe('a card played with another', () => {
  const s = four({ hand: ['long-shot', 'beer', 'dodge'] }, { hand: ['beer'] });
  const card = held(s, 'ana', 'long-shot');
  const beer = held(s, 'ana', 'beer');

  it('first asks for the card to discard with it, then for whom', () => {
    const holding: Focus = { on: 'card', card };
    expect([...targets(see(s), holding)]).toEqual([]);
    expect(playable(see(s), holding, beer)).toBe(true);
    const paying = tapCard(see(s), holding, beer);
    expect(paying).toEqual({ focus: { on: 'card', card, pay: beer } });
    const paid: Focus = { on: 'card', card, pay: beer };
    expect(up(see(s), paid)).toEqual([card, beer]);
    expect([...targets(see(s), paid)]).toEqual(['ben', 'cy', 'dana']);
    expect(tapPlayer(see(s), paid, 'cy')).toEqual({
      send: { type: 'play', card, target: 'cy', pay: beer },
    });
  });

  it('lets the card to discard be put back, and another chosen', () => {
    const paid: Focus = { on: 'card', card, pay: beer };
    expect(tapCard(see(s), paid, beer)).toEqual({ focus: { on: 'card', card } });
    const dodge = held(s, 'ana', 'dodge');
    expect(tapCard(see(s), paid, dodge)).toEqual({
      focus: { on: 'card', card, pay: dodge },
    });
  });

  it('is played by itself once paid for, if it needs nobody', () => {
    const w = four({ lives: 2, hand: ['whisky', 'beer'] });
    const whisky = held(w, 'ana', 'whisky');
    const paid: Focus = { on: 'card', card: whisky, pay: held(w, 'ana', 'beer') };
    expect(tapCard(see(w), paid, whisky)).toEqual({
      send: { type: 'play', card: whisky, pay: held(w, 'ana', 'beer') },
    });
    expect(ownMove(see(w), whisky)).toBeNull();
  });
});

describe('a card that lies in front of you', () => {
  it('is picked up from the table, and used or aimed like one in hand', () => {
    const s = four({ table: ['knife', 'mail-rider'] }, { hand: ['beer'] });
    const knife = held(s, 'ana', 'knife');
    expect(tapLaid(see(s), null, knife)).toEqual({ focus: { on: 'card', card: knife } });
    expect(tapPlayer(see(s), { on: 'card', card: knife }, 'ben')).toEqual({
      send: { type: 'use', card: knife, target: 'ben' },
    });
    const rider = held(s, 'ana', 'mail-rider');
    expect(tapCard(see(s), { on: 'card', card: rider }, rider)).toEqual({
      send: { type: 'use', card: rider },
    });
  });

  it('asks which card to take, as a card in hand does', () => {
    const s = four(
      { table: ['covered-wagon'] },
      {},
      { table: ['barrel'], hand: ['beer'] },
    );
    const wagon = held(s, 'ana', 'covered-wagon');
    const aimed: Focus = { on: 'take', card: wagon, target: 'cy', take: null };
    expect(tapPlayer(see(s), { on: 'card', card: wagon }, 'cy')).toEqual({
      focus: aimed,
    });
    expect(offer(see(s), aimed)?.cards).toEqual(['hand', held(s, 'cy', 'barrel')]);
    const chosen = { ...aimed, take: 'hand' as const };
    expect(choose(see(s), chosen, 'hand')).toEqual({
      send: { type: 'use', card: wagon, target: 'cy', take: 'hand' },
    });
  });

  it('can’t be picked up when it is only someone else’s', () => {
    const s = four({}, { table: ['knife'] });
    expect(tapLaid(see(s), null, held(s, 'ben', 'knife'))).toEqual({ focus: null });
  });
});

describe('an ability', () => {
  it('that costs nothing is used at once, and others start by choosing cards', () => {
    expect(startAbility(see(four({ character: 'life-for-cards' })))).toEqual({
      send: { type: 'ability' },
    });
    expect(startAbility(see(four({ character: 'any-store', hand: ['beer'] })))).toEqual({
      focus: { on: 'ability', cards: [] },
    });
    expect(startAbility(see(four({})))).toBeNull();
  });

  it('that costs two cards lights whoever it can hit once both are chosen', () => {
    const s = four(
      { character: 'two-for-shot', hand: ['beer', 'dodge', 'stagecoach'] },
      { hand: ['beer'] },
    );
    const [beer, dodge] = [held(s, 'ana', 'beer'), held(s, 'ana', 'dodge')];
    const one = tapCard(see(s), { on: 'ability', cards: [] }, beer);
    expect(one).toEqual({ focus: { on: 'ability', cards: [beer] } });
    expect([...targets(see(s), { on: 'ability', cards: [beer] })]).toEqual([]);
    const both: Focus = { on: 'ability', cards: [beer, dodge] };
    expect(tapCard(see(s), { on: 'ability', cards: [beer] }, dodge)).toEqual({
      focus: both,
    });
    expect(up(see(s), both)).toEqual([beer, dodge]);
    expect([...targets(see(s), both)]).toEqual(['ben', 'dana']);
    expect(tapPlayer(see(s), both, 'ben')).toEqual({
      send: { type: 'ability', cards: [beer, dodge], target: 'ben' },
    });
  });

  it('that costs one card only offers cards it can take', () => {
    const s = four({ character: 'green-for-cards', hand: ['barrel', 'beer'] });
    const focus: Focus = { on: 'ability', cards: [] };
    expect(playable(see(s), focus, held(s, 'ana', 'barrel'))).toBe(true);
    expect(playable(see(s), focus, held(s, 'ana', 'beer'))).toBe(false);
  });
});

describe('choosing a card someone loses or leaves', () => {
  it('in a brawl: from what they have, on the shelf', () => {
    const s = plays(
      four({ hand: ['brawl', 'beer'] }, { hand: ['shot'], table: ['barrel'] }),
      'ana',
      'brawl',
      { pay: 'beer' },
    );
    const offered = offer(see(s), null);
    expect(offered).toEqual({ cards: ['hand', held(s, 'ben', 'barrel')], yours: true });
    const barrel = held(s, 'ben', 'barrel');
    expect(choose(see(s), { on: 'card', card: barrel }, barrel)).toEqual({
      send: { type: 'take', from: 'ben', card: barrel },
    });
    // Only whoever chooses sees them on offer.
    expect(offer(see(s, 'ben'), null)).toBeNull();
  });
});

describe('Lasso Lena’s draw', () => {
  it('lights whoever has a card in front of them, and offers their cards', () => {
    const begun = table(
      {
        ana: { character: 'draw-from-table' },
        ben: { table: ['barrel'] },
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect([...targets(see(begun), null)]).toEqual(['ben']);
    const aimed: Focus = { on: 'take', card: null, target: 'ben', take: null };
    expect(tapPlayer(see(begun), null, 'ben')).toEqual({ focus: aimed });
    const barrel = held(begun, 'ben', 'barrel');
    expect(offer(see(begun), aimed)?.cards).toEqual([barrel]);
    expect(choose(see(begun), { ...aimed, take: barrel }, barrel)).toEqual({
      send: { type: 'take', from: 'ben', card: barrel },
    });
  });
});

describe('Mimic Mae’s choice', () => {
  it('lights everyone whose ability she can borrow, and borrows by a tap', () => {
    const s = table(
      {
        ana: { character: 'borrow' },
        ben: { character: 'draw-three' },
        cy: { character: 'heal' },
        dana: { out: true },
      },
      { at: 'begin' },
    );
    expect([...targets(see(s), null)]).toEqual(['ben', 'cy']);
    expect(tapPlayer(see(s), null, 'cy')).toEqual({
      send: { type: 'borrow', character: 'heal' },
    });
  });
});

describe('cards to discard', () => {
  it('count to the hand someone may keep, not to their lives', () => {
    const many = Array(12).fill('shot');
    const s = does(four({ character: 'keep-ten', lives: 2, hand: many }), 'ana', {
      type: 'end',
    });
    expect(tooMany(see(s))).toBe(2);
  });
});
