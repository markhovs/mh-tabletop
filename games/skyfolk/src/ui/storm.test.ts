import { describe, expect, it } from 'vitest';

import { Game } from '../testing';
import type { Happening, SkyfolkState } from '../types';
import { type Step, shownFrom } from './staging';
import { GUST, givesBack, gustWay, isStormy } from './storm';

const viewIn = (step: SkyfolkState['step']) => new Game({ step }).view('p1');
const playing = (what: Happening): Step => ({
  id: 1,
  what,
  prior: null,
  after: shownFrom(viewIn({ kind: 'act' })),
});

describe('the sky', () => {
  it('is dark while the storm waits for someone', () => {
    const waits: SkyfolkState['step'][] = [
      { kind: 'discard', owes: { p2: 4 } },
      { kind: 'storm' },
      { kind: 'steal', from: ['p2', 'p3'] },
    ];
    for (const step of waits) expect(isStormy(null, viewIn(step))).toBe(true);
    expect(isStormy(null, viewIn({ kind: 'act' }))).toBe(false);
  });

  it('goes by what is shown, not by what is known already', () => {
    const [act, storm] = [viewIn({ kind: 'act' }), viewIn({ kind: 'storm' })];
    expect(isStormy(playing({ type: 'storm', by: 'p1', to: 3 }), act)).toBe(true);
    expect(
      isStormy(playing({ type: 'stolen', by: 'p1', from: 'p2', good: null }), act),
    ).toBe(true);
    expect(
      isStormy(playing({ type: 'played', by: 'p1', card: 'stormcaller' }), act),
    ).toBe(true);
    expect(isStormy(playing({ type: 'played', by: 'p1', card: 'windfall' }), act)).toBe(
      false,
    );
    // The dice still roll: nobody may know yet.
    expect(isStormy(playing({ type: 'rolled', by: 'p1', dice: [3, 4] }), storm)).toBe(
      false,
    );
  });

  it('stays dark while a stormcaller also wins the circle', () => {
    const circle = playing({ type: 'circle', to: 'p1' });
    const played = { type: 'played', by: 'p1', card: 'stormcaller' } as const;
    const act = viewIn({ kind: 'act' });
    expect(isStormy({ ...circle, prior: played }, act)).toBe(true);
    expect(isStormy(circle, act)).toBe(false);
  });
});

it('tells who gives goods back only once the 7 lies there', () => {
  const view = viewIn({ kind: 'discard', owes: { p2: 4 } });
  const seven = { dice: [3, 4], turn: view.turn } as const;
  expect(givesBack({ ...seven, dice: null }, view, 'p2')).toBe(false);
  expect(givesBack(seven, view, 'p2')).toBe(true);
  expect(givesBack(seven, view, 'p3')).toBe(false);
  // That is still the 7 of someone before.
  expect(givesBack({ ...seven, turn: 'p3' }, view, 'p2')).toBe(false);
});

it.each([
  [1440, 860],
  [390, 780],
  [844, 390],
])(
  'the gust goes from the storm to one hand and to the other at %i×%i',
  (width, height) => {
    const [storm, from, to] = [
      [width / 2, height / 2],
      [60, 60],
      [width / 2, height - 60],
    ] as const;
    const way = gustWay(storm, from, to, { width, height });
    const near = (k: number, [x, y]: readonly [number, number]) => {
      expect(way(k)[0]).toBeCloseTo(x);
      expect(way(k)[1]).toBeCloseTo(y);
    };
    near(0, storm);
    near(GUST.tears, from);
    near(GUST.lands, to);
    near(1, to);
    for (let k = GUST.tears; k <= 1; k += 0.05) {
      const [x, y] = way(k);
      expect(x).toBeGreaterThan(0);
      expect(x).toBeLessThan(width);
      expect(y).toBeGreaterThan(0);
      expect(y).toBeLessThan(height);
    }
  },
);
