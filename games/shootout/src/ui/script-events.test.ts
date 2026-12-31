import { expect, it } from 'vitest';
import { ARRIVAL_TIME } from '../pace';
import { shootout } from '../rules';
import { does, ends, held, type TestSeat, table } from '../testing';
import type { EventId, ShootoutState } from '../types';
import { cameFrom, newSince, overAt, script } from './script';

const seen = (before: ShootoutState, after: ShootoutState, you = 'cy') => {
  const last = shootout.viewFor(before, you).log.at(-1)?.id ?? 0;
  const view = shootout.viewFor(after, you);
  return script(newSince(view.log, last), view);
};
const acts = (...of: Parameters<typeof seen>) => seen(...of).map(({ act }) => act);
const under = (event: EventId, ana: TestSeat = {}, more: Record<string, TestSeat> = {}) =>
  table(
    { ana: { character: 'heal', ...ana }, ben: {}, cy: {}, dana: {}, ...more },
    { event, at: 'begin' },
  );

it('an event is held up for everyone, and what it brings waits until it was read', () => {
  const before = table(
    { ana: {}, ben: { lives: 1 }, cy: {}, dana: {} },
    { turn: 'dana', coming: ['doctor'] },
  );
  const cues = seen(before, ends(before));
  const arrival = cues.findIndex(({ act }) => act.do === 'arrive');
  expect(cues[arrival]?.act).toEqual({ do: 'arrive', event: 'doctor' });
  const heal = cues.find(({ act }) => act.do === 'heal');
  expect(heal?.act).toEqual({ do: 'heal', who: 'ben' });
  expect((heal?.at ?? 0) - (cues[arrival]?.at ?? 0)).toBeGreaterThanOrEqual(ARRIVAL_TIME);
});

it('a life passes from one to the other', () => {
  const s = under('blood-brothers', {}, { ben: { lives: 2 } });
  expect(acts(s, does(s, 'ana', { type: 'give-life', target: 'ben' }))).toEqual(
    expect.arrayContaining([
      { do: 'spend', who: 'ana' },
      { do: 'heal', who: 'ben' },
    ]),
  );
});

it('someone becomes someone else', () => {
  const s = under('fresh-start', { spare: 'many-shots' });
  expect(acts(s, does(s, 'ana', { type: 'become' }))).toContainEqual({
    do: 'borrow',
    who: 'ana',
  });
});

it('a guess is held up, and kept or thrown away', () => {
  const s = table(
    { ana: { character: 'heal' }, ben: {}, cy: {}, dana: {} },
    { event: 'red-or-black', at: 'begin', deck: ['K♥'] },
  );
  const card = s.deck[0] ?? '';
  expect(acts(s, does(s, 'ana', { type: 'guess', colour: 'red' }))[0]).toEqual({
    do: 'show',
    card,
    to: { hand: 'ana' },
  });
  expect(acts(s, does(s, 'ana', { type: 'guess', colour: 'black' }))[0]).toEqual({
    do: 'show',
    card,
    to: 'discard',
  });
});

it('cards put away go face down onto the deck', () => {
  const s = ends(
    table(
      { ana: { hand: ['beer', 'shot'], lives: 1 }, ben: {}, cy: {}, dana: {} },
      { event: 'old-mine', discard: ['dodge'] },
    ),
  );
  const card = held(s, 'ana', 'beer');
  expect(acts(s, does(s, 'ana', { type: 'discard', cards: [card] }))[0]).toEqual({
    do: 'fly',
    card: null,
    from: { hand: 'ana' },
    to: 'deck',
  });
});

it('someone comes back from the grave', () => {
  const s = table(
    { ana: {}, ben: { out: true }, cy: {}, dana: {} },
    { event: 'back-from-grave' },
  );
  expect(acts(s, ends(s))).toContainEqual({ do: 'heal', who: 'ben' });
});

it('a ghost goes again', () => {
  const s = ends(
    table({ ana: {}, ben: { out: true }, cy: {}, dana: {} }, { event: 'ghost-town' }),
  );
  const ready =
    s.steps.at(-1)?.t === 'put-back'
      ? does(s, 'ben', {
          type: 'pick',
          card: shootout.viewFor(s, 'ben').private[0] ?? '',
        })
      : s;
  expect(acts(ready, ends(ready))).toContainEqual({ do: 'out', who: 'ben' });
});

it.each(['best-of-three', 'share-draw', 'heal'] as const)(
  'cards from the old mine come off the discards (%s)',
  (character) => {
    const discard = ['beer', 'shot', 'dodge', 'duel', 'store', 'scope'];
    let s = table(
      { ana: { character }, ben: {}, cy: {}, dana: {} },
      { event: 'old-mine', at: 'begin', discard },
    );
    while (s.steps.at(-1)?.t !== 'play') {
      const [card = ''] = shootout.viewFor(s, 'ana').private;
      s = does(s, 'ana', { type: 'pick', card });
    }
    const { log, hand } = shootout.viewFor(s, 'ana');
    const flown = script(log, shootout.viewFor(s, 'cy')).flatMap(({ act }) =>
      act.do === 'fly' ? [act.from] : [],
    );
    expect(flown).toContain('discard');
    expect(flown).not.toContain('deck');
    expect(new Set(Object.values(cameFrom(hand, log, 'ana')))).toEqual(
      new Set(['discard']),
    );
  },
);

it('a scene is over once its event has been read', () => {
  expect(overAt([])).toBe(0);
  expect(overAt([{ at: 100, act: { do: 'heal', who: 'ana' } }])).toBe(100);
  expect(
    overAt([
      { at: 100, act: { do: 'arrive', event: 'train' } },
      { at: 200, act: { do: 'heal', who: 'ana' } },
    ]),
  ).toBe(100 + ARRIVAL_TIME);
});
