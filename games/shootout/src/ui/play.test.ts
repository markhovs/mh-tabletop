import { describe, expect, it } from 'vitest';

import { shootout } from '../rules';
import { does, held, plays, type TestSeat, table } from '../testing';
import type { ShootoutState, ShootoutView } from '../types';
import {
  choose,
  type Focus,
  live,
  offer,
  ownMove,
  tapCard,
  tapPlayer,
  targets,
  up,
} from './play';

const four = (ana: TestSeat, ben: TestSeat = {}, cy: TestSeat = {}) =>
  table({ ana, ben, cy, dana: {} });
const see = (s: ShootoutState, id = 'ana'): ShootoutView => shootout.viewFor(s, id);

describe('a card in your hand', () => {
  it('is picked up by a tap, and played by the next if it needs nobody', () => {
    const s = four({ hand: ['stagecoach'] });
    const card = held(s, 'ana', 'stagecoach');
    expect(ownMove(see(s), card)).toEqual({ type: 'play', card });
    expect(tapCard(see(s), { on: 'card', card }, card)).toEqual({
      send: { type: 'play', card },
    });
  });

  it('waits for a target if it needs one, and is put down by the next tap', () => {
    const s = four({ hand: ['shot'] });
    const card = held(s, 'ana', 'shot');
    const focus: Focus = { on: 'card', card };
    expect(ownMove(see(s), card)).toBeNull();
    // Cy sits across the table, too far for a weapon that reaches one place.
    expect([...targets(see(s), focus)]).toEqual(['ben', 'dana']);
    expect(tapCard(see(s), null, card)).toEqual({ focus });
    expect(tapCard(see(s), focus, card)).toEqual({ focus: null });
    expect(tapPlayer(see(s), focus, 'ben')).toEqual({
      send: { type: 'play', card, target: 'ben' },
    });
    expect(tapPlayer(see(s), focus, 'cy')).toEqual({ focus });
  });

  it('asks which card to take, unless there is only one way', () => {
    const s = four(
      { hand: ['drop'] },
      { table: ['barrel'], hand: ['shot'] },
      {
        table: ['scope'],
      },
    );
    const card = held(s, 'ana', 'drop');
    const focus: Focus = { on: 'card', card };
    const aimed: Focus = { on: 'take', card, target: 'ben', take: null };
    expect(tapPlayer(see(s), focus, 'ben')).toEqual({ focus: aimed });
    expect(offer(see(s), aimed)).toEqual({ cards: ['hand', 'barrel-0'], yours: true });
    expect(choose(see(s), aimed, 'barrel-0')).toEqual({
      focus: { ...aimed, take: 'barrel-0' },
    });
    expect(choose(see(s), { ...aimed, take: 'barrel-0' }, 'barrel-0')).toEqual({
      send: { type: 'play', card, target: 'ben', take: 'barrel-0' },
    });
    expect(tapPlayer(see(s), focus, 'cy')).toEqual({
      send: { type: 'play', card, target: 'cy', take: 'scope-0' },
    });
    // Anyone else in reach is still one tap away.
    expect([...targets(see(s), aimed)]).toEqual(['ben', 'cy']);
    expect(tapPlayer(see(s), aimed, 'cy')).toEqual({
      send: { type: 'play', card, target: 'cy', take: 'scope-0' },
    });
  });

  it('chooses what to discard when there are too many, as many as there are', () => {
    const s = does(four({ lives: 1, hand: ['shot', 'beer', 'duel'] }), 'ana', {
      type: 'end',
    });
    const dropping = (...cards: string[]): Focus => ({ on: 'discard', cards });
    expect(tapCard(see(s), null, 'beer-0')).toEqual({ focus: dropping('beer-0') });
    expect(tapCard(see(s), dropping('beer-0'), 'duel-0')).toEqual({
      focus: dropping('beer-0', 'duel-0'),
    });
    // Two are too many: the first one chosen goes back.
    expect(tapCard(see(s), dropping('beer-0', 'duel-0'), 'shot-0')).toEqual({
      focus: dropping('duel-0', 'shot-0'),
    });
    expect(tapCard(see(s), dropping('beer-0', 'duel-0'), 'beer-0')).toEqual({
      focus: dropping('duel-0'),
    });
    expect(up(see(s), dropping('beer-0', 'duel-0'))).toEqual(['beer-0', 'duel-0']);
    // Dropping one card on the table discards just that one.
    expect(ownMove(see(s), 'beer-0')).toEqual({ type: 'discard', cards: ['beer-0'] });
    const played = does(s, 'ana', { type: 'discard', cards: ['beer-0', 'duel-0'] });
    expect(live(see(played), dropping('shot-0'))).toBeNull();
  });

  it('is already up when it answers what you are asked, so one tap plays it', () => {
    const s = plays(
      four({ hand: ['shot'] }, { hand: ['dodge', 'beer'] }),
      'ana',
      'shot',
      {
        target: 'ben',
      },
    );
    expect(up(see(s, 'ben'), null)).toEqual(['dodge-0']);
    expect(up(see(s, 'ben'), { on: 'card', card: 'beer-0' })).toEqual(['beer-0']);
    expect(tapCard(see(s, 'ben'), null, 'dodge-0')).toEqual({
      send: { type: 'answer', card: 'dodge-0' },
    });
    expect(up(see(s), null)).toEqual([]);
  });
});

describe('healing with two cards', () => {
  const s = four({ character: 'heal', lives: 2, hand: ['shot', 'dodge', 'duel'] });
  const heal = (...cards: string[]): Focus => ({ on: 'heal', cards });

  it('collects two cards, the latest two, and takes one back on another tap', () => {
    expect(tapCard(see(s), heal('shot-0'), 'dodge-0')).toEqual({
      focus: heal('shot-0', 'dodge-0'),
    });
    expect(tapCard(see(s), heal('shot-0', 'dodge-0'), 'duel-0')).toEqual({
      focus: heal('dodge-0', 'duel-0'),
    });
    expect(tapCard(see(s), heal('shot-0', 'dodge-0'), 'shot-0')).toEqual({
      focus: heal('dodge-0'),
    });
    expect(up(see(s), heal('shot-0', 'dodge-0'))).toEqual(['shot-0', 'dodge-0']);
  });

  it('is forgotten once it is no longer possible', () => {
    expect(live(see(s), heal('shot-0'))).toEqual(heal('shot-0'));
    const healthy = four({ character: 'heal', hand: ['shot', 'dodge'] });
    expect(live(see(healthy), heal('shot-0'))).toBeNull();
  });
});

describe('cards on offer', () => {
  it('lie open for everyone at the store, and whoever’s turn it is takes one', () => {
    const s = plays(four({ hand: ['store'] }), 'ana', 'store');
    const open = see(s).asking?.open ?? [];
    const [first = ''] = open;
    expect(offer(see(s), null)).toEqual({ cards: open, yours: true });
    expect(offer(see(s, 'ben'), null)).toEqual({ cards: open, yours: false });
    expect(choose(see(s), null, first)).toEqual({ focus: { on: 'card', card: first } });
    expect(choose(see(s), { on: 'card', card: first }, first)).toEqual({
      send: { type: 'pick', card: first },
    });
    // Anyone may read it, and puts it down with the next tap.
    expect(choose(see(s, 'ben'), { on: 'card', card: first }, first)).toEqual({
      focus: null,
    });
  });

  it('are only yours to see where you alone choose', () => {
    const s = table(
      { ana: { character: 'best-of-three' }, ben: {}, cy: {}, dana: {} },
      { at: 'begin' },
    );
    expect(offer(see(s), null)?.cards).toHaveLength(3);
    expect(offer(see(s, 'ben'), null)).toBeNull();
  });
});

describe('what you were doing', () => {
  const s = four({ hand: ['shot', 'beer'] }, { table: ['barrel'] });

  it('is forgotten when the card is gone', () => {
    const focus: Focus = { on: 'card', card: 'shot-0' };
    expect(live(see(s), focus)).toEqual(focus);
    expect(live(see(s), { on: 'card', card: 'shot-9' })).toBeNull();
    expect(live(see(s, 'ben'), focus)).toBeNull();
  });

  it('is forgotten when the target is no longer there to take from', () => {
    const steal = four({ hand: ['steal'] }, { table: ['barrel', 'scope'] });
    const focus: Focus = {
      on: 'take',
      card: 'steal-0',
      target: 'ben',
      take: 'barrel-0',
    };
    expect(live(see(steal), focus)).toEqual(focus);
    expect(live(see(s), focus)).toBeNull();
    // The card to take is gone, but there is another.
    expect(live(see(steal), { ...focus, take: 'jail-0' })).toEqual({
      ...focus,
      take: null,
    });
  });

  it('is looking at someone when you tap them without aiming', () => {
    expect(tapPlayer(see(s), null, 'ben')).toEqual({
      focus: { on: 'person', id: 'ben' },
    });
    expect(tapPlayer(see(s), null, 'ana')).toEqual({
      focus: { on: 'person', id: 'ana' },
    });
    // With a card that is only being read, too.
    expect(tapPlayer(see(s), { on: 'card', card: 'beer-0' }, 'ben')).toEqual({
      focus: { on: 'person', id: 'ben' },
    });
  });
});

describe('the first card of a turn', () => {
  it('comes from the hand of whoever is tapped', () => {
    const s = table(
      {
        ana: { character: 'first-from-hand' },
        ben: { hand: ['shot'] },
        cy: {},
        dana: {},
      },
      { at: 'begin' },
    );
    expect([...targets(see(s), null)]).toEqual(['ben']);
    expect(tapPlayer(see(s), null, 'ben')).toEqual({
      send: { type: 'draw', from: 'ben' },
    });
  });
});
