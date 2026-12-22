import { describe, expect, it } from 'vitest';

import { shootout } from '../rules';
import { does, ends, held, type TestSeat, table } from '../testing';
import type { EventId, ShootoutState, ShootoutView } from '../types';
import {
  choose,
  dropped,
  type Focus,
  live,
  offer,
  pickable,
  playable,
  tapCard,
  tapPlayer,
  targets,
  up,
} from './play';

const see = (s: ShootoutState, id = 'ana'): ShootoutView => shootout.viewFor(s, id);

/** Ana's turn while `event` rules, from its start or in the middle. */
const under = (
  event: EventId,
  ana: TestSeat = {},
  more: Record<string, TestSeat> = {},
  at: 'play' | 'begin' = 'play',
) => table({ ana, ben: {}, cy: {}, dana: {}, ...more }, { event, at });

describe('a shot, while cards on the table can be shot at', () => {
  const s = under(
    'ricochet',
    { hand: ['shot'] },
    { ben: { table: ['barrel', 'scope'] } },
  );
  const card = held(s, 'ana', 'shot');
  const barrel = held(s, 'ben', 'barrel');
  const holding: Focus = { on: 'card', card };
  const choosing: Focus = { on: 'take', card, target: 'ben', take: null };

  it('asks what it is for, before it is fired', () => {
    expect(tapPlayer(see(s), holding, 'ben')).toEqual({ focus: choosing });
    expect(dropped(see(s), null, card, 'ben', true)).toEqual({ focus: choosing });
    expect(offer(see(s), choosing)?.cards).toEqual([barrel, held(s, 'ben', 'scope')]);
  });

  it('is aimed at a card with one tap, and fired with another', () => {
    const aimed: Focus = { ...choosing, take: barrel };
    expect(choose(see(s), choosing, barrel)).toEqual({ focus: aimed });
    expect(choose(see(s), aimed, barrel)).toEqual({
      send: { type: 'play', card, target: 'ben', take: barrel },
    });
  });

  it('is fired at once at someone with nothing in front of them', () => {
    expect(tapPlayer(see(s), holding, 'dana')).toEqual({
      send: { type: 'play', card, target: 'dana' },
    });
  });

  it('asks even where a card is all it can hit', () => {
    const far = under('ricochet', { hand: ['shot'] }, { cy: { table: ['barrel'] } });
    const shot = held(far, 'ana', 'shot');
    expect(tapPlayer(see(far), { on: 'card', card: shot }, 'cy')).toEqual({
      focus: { on: 'take', card: shot, target: 'cy', take: null },
    });
  });
});

describe('two shots at once', () => {
  const s = under('steady-aim', { hand: ['shot', 'shot', 'beer'] });
  const [one = '', two = '', beer = ''] = see(s).hand;

  it('are chosen one after the other, and fired together', () => {
    const holding: Focus = { on: 'card', card: one };
    expect(playable(see(s), holding, two)).toBe(true);
    const both: Focus = { on: 'card', card: one, pay: two };
    expect(tapCard(see(s), holding, two)).toEqual({ focus: both });
    expect(up(see(s), both)).toEqual([one, two]);
    expect(tapPlayer(see(s), both, 'ben')).toEqual({
      send: { type: 'play', card: one, target: 'ben', pay: two },
    });
  });

  it('are up to you: one can still be fired alone', () => {
    const holding: Focus = { on: 'card', card: one };
    expect([...targets(see(s), holding)]).toEqual(['ben', 'dana']);
    expect(tapCard(see(s), holding, beer)).toEqual({ focus: { on: 'card', card: beer } });
  });
});

describe('swapping cards', () => {
  const s = under('fresh-horses', { hand: ['shot', 'beer'] }, {}, 'begin');
  const drawn = does(s, 'ana', { type: 'pick', card: see(s).private[0] ?? '' });
  const [one = '', two = ''] = see(drawn).hand;

  it('takes any number of them, and puts them down again', () => {
    expect(tapCard(see(drawn), null, one)).toEqual({
      focus: { on: 'swap', cards: [one] },
    });
    const chosen: Focus = { on: 'swap', cards: [one] };
    expect(playable(see(drawn), chosen, two)).toBe(true);
    expect(tapCard(see(drawn), chosen, two)).toEqual({
      focus: { on: 'swap', cards: [one, two] },
    });
    expect(tapCard(see(drawn), chosen, one)).toEqual({
      focus: { on: 'swap', cards: [] },
    });
    expect(up(see(drawn), chosen)).toEqual([one]);
  });

  it('is over once it has been done', () => {
    const chosen: Focus = { on: 'swap', cards: [one] };
    expect(live(see(drawn), chosen)).toEqual(chosen);
    const after = does(drawn, 'ana', { type: 'swap', cards: [one] });
    expect(live(see(after), chosen)).toBeNull();
    expect(live(see(after), { on: 'swap', cards: [two] })).toBeNull();
  });
});

it('a life is given by tapping someone who misses one', () => {
  const s = under('blood-brothers', {}, { ben: { lives: 2 }, cy: { lives: 3 } }, 'begin');
  expect([...targets(see(s), null)]).toEqual(['ben', 'cy']);
  expect(tapPlayer(see(s), null, 'ben')).toEqual({
    send: { type: 'give-life', target: 'ben' },
  });
  expect(tapPlayer(see(s), null, 'dana')).toEqual({
    focus: { on: 'person', id: 'dana' },
  });
});

it('the green cards the gang wants one of are laid out to choose from', () => {
  const s = ends(
    table(
      { ana: {}, ben: {}, cy: {}, dana: { table: ['barrel', 'scope', 'knife'] } },
      { turn: 'dana', coming: ['gang'] },
    ),
  );
  const [barrel = '', scope = ''] = see(s, 'dana').people.dana?.table ?? [];
  expect(offer(see(s, 'dana'), null)).toEqual({ cards: [barrel, scope], yours: true });
  expect(offer(see(s, 'ana'), null)).toBeNull();
  // A question covers the ones on the table on a small phone.
  expect(pickable(see(s, 'dana'), barrel)).toBe(false);
  const chosen: Focus = { on: 'card', card: barrel };
  expect(live(see(s, 'dana'), chosen)).toEqual(chosen);
  expect(choose(see(s, 'dana'), null, barrel)).toEqual({ focus: chosen });
  expect(choose(see(s, 'dana'), chosen, barrel)).toEqual({
    send: { type: 'take', from: 'dana', card: barrel },
  });
});
