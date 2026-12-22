import { describe, expect, it } from 'vitest';

import { arrange, type Box, CARD_RATIO, shelve, yourPoster } from './layout';

/** Screens as the frame leaves them: its header on top, your hand and poster below. */
const SCREENS = {
  'an upright phone': [390, 844, 16, 1, 56, 296],
  'an upright phone with the browser’s bars': [390, 700, 16, 1, 56, 272],
  'a small upright phone': [360, 640, 16, 1, 56, 272],
  'a phone on its side': [844, 390, 16, 0.75, 52, 128],
  'a small phone on its side': [740, 340, 16, 0.75, 52, 128],
  'an upright tablet': [820, 1180, 19, 1, 64, 250],
  'a tablet on its side': [1180, 820, 19, 1, 64, 220],
  'a laptop': [1600, 900, 20, 1, 64, 230],
  'a large screen': [3200, 1340, 25, 1, 80, 300],
} as const;

const screens = Object.entries(SCREENS).map(
  ([name, [width, height, unit, piece, top, bottom]]) => ({
    name,
    stage: { width, height, unit, piece },
    insets: { top, right: 0, bottom, left: 0 },
  }),
);
type Screen = (typeof screens)[number];

/** On wider screens your poster stands to the left of your hand. */
const place = ({ stage, insets }: Screen, others: number, events = false) =>
  arrange(others, stage, insets, {
    you: stage.width < 640 ? undefined : stage.width * 0.28,
    events,
  });

/** Everything on the table that must stay clear of everything else. */
function things({
  posters,
  laid,
  yours,
  deck,
  discard,
  board,
}: ReturnType<typeof arrange>) {
  return [
    ...(board === null || board.event.width === 0
      ? []
      : [['the event', board.event] as [string, Box]]),
    ...posters.map((box, i): [string, Box] => [`poster ${i}`, box]),
    ...laid.map((box, i): [string, Box] => [`cards of ${i}`, box]),
    ['your cards', yours] as [string, Box],
    ['the deck', deck] as [string, Box],
    ['the discard pile', discard] as [string, Box],
  ];
}

const overlap = (a: Box, b: Box) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;

const within = (outer: Box, b: Box) =>
  b.x >= outer.x &&
  b.y >= outer.y &&
  b.x + b.width <= outer.x + outer.width &&
  b.y + b.height <= outer.y + outer.height;

/** The names of every two that lie over each other. */
const clashes = (all: readonly [string, Box][]) =>
  all.flatMap(([a, boxA], i) =>
    all
      .slice(i + 1)
      .filter(([, boxB]) => overlap(boxA, boxB))
      .map(([b]) => `${a} × ${b}`),
  );

describe.each(screens)('the table with events on $name', (screen) => {
  const { stage, insets } = screen;
  const open: Box = {
    x: insets.left,
    y: insets.top,
    width: stage.width - insets.left - insets.right,
    height: stage.height - insets.top - insets.bottom,
  };

  describe.each([2, 3, 4, 5, 6, 7])('with %s others', (others) => {
    const places = place(screen, others, true);
    const { board, deck, discard, posters, pile } = places;
    if (board === null) throw new Error('no board');

    it('keeps everything clear, the event too', () => {
      const all = things(places);
      expect(all.filter(([, box]) => !within(open, box)).map(([name]) => name)).toEqual(
        [],
      );
      expect(clashes(all)).toEqual([]);
    });

    it('has the event’s sign clear of everyone, and only hanging into the piles', () => {
      const { sign, event } = board;
      const others = things(places).filter(
        ([name]) => !['the event', 'the deck', 'the discard pile'].includes(name),
      );
      expect(
        others.filter(([, box]) => overlap(sign, box)).map(([name]) => name),
      ).toEqual([]);
      expect(within(open, sign)).toBe(true);
      // On a phone on its side it covers a little of their upper edge, never a corner's value.
      const over = sign.y + sign.height - Math.min(deck.y, discard.y, event.y);
      expect(over).toBeLessThanOrEqual(stage.piece < 1 ? 14 : 0);
    });

    it('stays readable', () => {
      expect(board.sign.width).toBeGreaterThanOrEqual(120);
      expect(board.sign.height).toBeGreaterThanOrEqual(24);
      expect(pile).toBeGreaterThanOrEqual(44);
      for (const { width } of posters) expect(width).toBeGreaterThanOrEqual(56);
    });
  });
});

it('a table without events has no place for them', () => {
  for (const screen of screens) expect(place(screen, 4).board).toBeNull();
});

describe.each(screens)('the table on $name', (screen) => {
  const { stage, insets } = screen;
  const open: Box = {
    x: insets.left,
    y: insets.top,
    width: stage.width - insets.left - insets.right,
    height: stage.height - insets.top - insets.bottom,
  };

  // Two to seven opponents. Someone who watches eight has no hand below the
  // table, so that is measured in the browser, with the room the frame leaves.
  it.each([2, 3, 4, 5, 6, 7])('keeps everything clear with %s others', (others) => {
    const all = things(place(screen, others));
    expect(all).toHaveLength(others * 2 + 3);
    expect(all.filter(([, box]) => !within(open, box)).map(([name]) => name)).toEqual([]);
    expect(clashes(all)).toEqual([]);
  });

  it.each([2, 3, 4, 5, 6, 7])(
    'draws posters large enough to read with %s others',
    (others) => {
      const { posters, pile } = place(screen, others);
      // A full table of eight on a small phone comes down to where a name is still readable.
      const least = others < 7 ? 64 : 56;
      for (const { width, height } of posters) {
        expect(width).toBeGreaterThanOrEqual(least);
        expect(height).toBeGreaterThan(width);
      }
      expect(pile).toBeGreaterThanOrEqual(44);
    },
  );

  it.each([2, 3, 4, 5, 6, 7])('seats %s others clockwise, from your left', (others) => {
    const { posters } = place(screen, others);
    const left = posters[0];
    const right = posters.at(-1);
    if (left === undefined || right === undefined) throw new Error('nobody there');
    expect(left.x).toBe(Math.min(...posters.map((p) => p.x)));
    expect(right.x).toBe(Math.max(...posters.map((p) => p.x)));
    // Both sides mirror each other.
    for (const [i, box] of posters.entries()) {
      const other = posters.at(-1 - i);
      expect(box.y).toBeCloseTo(other?.y ?? -1, 0);
    }
  });

  it('has your cards in front of you, between the piles and your hand', () => {
    const { deck, yours, mini } = place(screen, 4);
    expect(yours.y).toBeGreaterThanOrEqual(deck.y + deck.height);
    expect(open.y + open.height - (yours.y + yours.height)).toBeLessThan(mini);
  });

  it.each([2, 3, 4, 5, 6, 7])(
    'keeps your cards apart from those beside them, of %s',
    (others) => {
      const { laid, yours, mini } = place(screen, others);
      // A row right next to yours, at the same height, would look like a part of it.
      const level = laid.filter(
        (box) => box.y < yours.y + yours.height && yours.y < box.y + box.height,
      );
      for (const box of level) {
        const between = Math.max(
          yours.x - box.x - box.width,
          box.x - yours.x - yours.width,
        );
        expect(between).toBeGreaterThanOrEqual(stage.width < 900 ? 0 : mini);
      }
    },
  );

  it('has the piles in the open middle, with room for a shelf over them above your cards', () => {
    const { shelf, deck, discard, yours } = place(screen, 6);
    for (const box of [shelf, yours]) expect(within(open, box)).toBe(true);
    for (const box of [deck, discard]) expect(within(shelf, box)).toBe(true);
    expect(shelf.y + shelf.height).toBeLessThanOrEqual(yours.y);
  });
});

describe('the table', () => {
  it('holds still while nothing is measured yet', () => {
    const nothing = { top: 0, right: 0, bottom: 0, left: 0 };
    const stage = { width: 0, height: 0, unit: 16, piece: 1 };
    for (const [, box] of things(arrange(6, stage, nothing))) {
      expect(Object.values(box).every(Number.isFinite)).toBe(true);
    }
  });

  it.each([2, 3, 4, 5, 6])(
    'seats %i in one even row where the screen is short and wide',
    (others) => {
      // A browser window on a laptop, a little short, as the frame leaves it.
      const stage = { width: 1280, height: 480, unit: 20, piece: 1 };
      const insets = { top: 64, right: 0, bottom: 160, left: 0 };
      const { posters, laid, deck, discard } = arrange(others, stage, insets, {
        you: 360,
      });
      expect(new Set(posters.map(({ y }) => y)).size).toBe(1);
      // What the eye sees in the row: each player with the cards in front of them, and the piles.
      const seats = posters.map((poster, i) => {
        const cards = laid[i] ?? poster;
        const x = Math.min(poster.x, cards.x);
        return { x, right: Math.max(poster.x + poster.width, cards.x + cards.width) };
      });
      const piles = { x: deck.x, right: discard.x + discard.width };
      const row = [...seats, piles].sort((a, b) => a.x - b.x);
      const gaps = row.slice(1).map((box, i) => box.x - (row[i]?.right ?? 0));
      const edges = [row[0]?.x ?? 0, stage.width - (row.at(-1)?.right ?? 0)];
      expect(Math.abs((edges[0] ?? 0) - (edges[1] ?? 0))).toBeLessThanOrEqual(1);
      const all = [...gaps, ...edges];
      expect(Math.max(...all) - Math.min(...all)).toBeLessThanOrEqual(6);
    },
  );

  it('sizes your own poster by the screen alone', () => {
    for (const { stage } of screens) {
      const { width, height } = yourPoster(stage);
      expect(width).toBeGreaterThanOrEqual(64);
      expect(height).toBeGreaterThan(width);
      expect(height).toBeLessThan(stage.height / 3);
    }
  });
});

describe('cards on a shelf', () => {
  it('are as large as the room allows, in as many rows as that takes', () => {
    expect(shelve(4, { width: 374, height: 132 }, 200)).toEqual({
      columns: 4,
      width: 80,
    });
    expect(shelve(4, { width: 150, height: 300 }, 200)).toEqual({
      columns: 2,
      width: 62,
    });
    expect(shelve(2, { width: 900, height: 400 }, 130)).toEqual({
      columns: 2,
      width: 130,
    });
  });

  it('stay large enough to tap, and scroll sideways where they don’t fit', () => {
    expect(shelve(8, { width: 200, height: 80 }, 130)).toEqual({ columns: 8, width: 44 });
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('fit into their room when there are %i', (count) => {
    for (const room of [
      { width: 340, height: 105 },
      { width: 374, height: 130 },
      { width: 780, height: 140 },
      { width: 780, height: 330 },
    ]) {
      const { columns, width } = shelve(count, room, 150);
      const rows = Math.ceil(count / columns);
      expect(columns * width + (columns - 1) * 6 + 20).toBeLessThanOrEqual(
        Math.max(room.width, count * 44 + (count - 1) * 6 + 20),
      );
      expect(rows * width * CARD_RATIO + (rows - 1) * 6 + 20).toBeLessThanOrEqual(
        room.height + 1,
      );
    }
  });
});
