import { describe, expect, it } from 'vitest';

import { fan, row } from './fan';

const bounds = { left: 0, right: 390 };
/** Six cards as on a phone: 33 px wide, in a place of 84 px. */
const six = { count: 6, width: 33, place: { x: 4, width: 84 } };

const edges = (cards: ReturnType<typeof fan>, width: number) =>
  cards.map(
    ({ x, scale }) => [x - (width * scale) / 2, x + (width * scale) / 2] as const,
  );

describe('cards in a row', () => {
  it('lie side by side in the middle of their place where there is room', () => {
    const cards = row({ count: 2, width: 40, place: { x: 100, width: 200 } });
    expect(cards.map((x) => Math.round(x))).toEqual([178, 222]);
  });

  it('overlap, and stay inside their place, where there isn’t', () => {
    const cards = row(six);
    expect((cards[0] ?? 0) - 16.5).toBeCloseTo(4);
    expect((cards[5] ?? 0) + 16.5).toBeCloseTo(88);
  });
});

describe('cards being looked through', () => {
  it('make the one that is pointed at the largest, one after the other', () => {
    for (let i = 0; i < 6; i++) {
      const at = 4 + (84 * (i + 0.5)) / 6;
      const sizes = fan({ ...six, at, bounds }).map((card) => card.scale);
      expect(sizes.indexOf(Math.max(...sizes))).toBe(i);
      expect(33 * Math.max(...sizes)).toBeGreaterThanOrEqual(76);
    }
  });

  it('no longer cover each other', () => {
    for (const x of [4, 100, 302]) {
      const place = { x, width: 84 };
      for (let at = x; at <= x + 84; at += 7) {
        const cards = edges(fan({ ...six, place, at, bounds }), 33);
        for (const [i, [left]] of cards.entries()) {
          const before = cards[i - 1];
          if (before) expect(left).toBeGreaterThanOrEqual(before[1] - 0.01);
        }
      }
    }
  });

  it('stay on the screen, also at its edges', () => {
    for (const x of [0, 306]) {
      for (let at = x; at <= x + 84; at += 7) {
        const cards = edges(fan({ ...six, place: { x, width: 84 }, at, bounds }), 33);
        expect(cards[0]?.[0]).toBeGreaterThanOrEqual(0);
        expect(cards[5]?.[1]).toBeLessThanOrEqual(390.01);
      }
    }
  });

  it('move smoothly, with nothing jumping as the pointer does not', () => {
    const steps = Array.from({ length: 168 }, (_, i) =>
      fan({ ...six, at: 4 + i / 2, bounds }),
    );
    for (const [i, cards] of steps.entries()) {
      const before = steps[i - 1];
      if (before === undefined) continue;
      for (const [k, { x }] of cards.entries()) {
        expect(Math.abs(x - (before[k]?.x ?? 0))).toBeLessThan(6);
      }
    }
  });

  it('also holds up a card that lies alone', () => {
    const [card] = fan({ count: 1, width: 33, place: six.place, at: 10, bounds });
    expect(card?.scale).toBeGreaterThan(2);
  });
});
