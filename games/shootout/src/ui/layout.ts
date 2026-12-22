import type { StageInsets, StageSize } from '@mh-tabletop/ui';

/** A box on the stage, from its top left, in px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Places {
  /** Everyone else's posters, clockwise from the player after you. */
  posters: Box[];
  /** What lies in front of each of them, in the same order. */
  laid: Box[];
  /** What lies in front of you. */
  yours: Box;
  deck: Box;
  discard: Box;
  /** Where cards to choose from go, over the table and perhaps the posters at its sides. */
  shelf: Box;
  /** How wide a laid card and a card on the piles are. */
  mini: number;
  pile: number;
}

/** How much taller than wide a card and a poster are. */
export const CARD_RATIO = 1.4;
const POSTER_RATIO = 1.28;

/** Widths, for a poster that is 1 wide. What hangs over a poster's edges is counted with it. */
const CELL = 1.16;
const MINI = 0.44;
const PILE = 0.7;
/** The piles are never narrower than this, in px. */
const PILE_LEAST = 44;
/** How wide your own row of cards is at least, in cards: they overlap to fit. */
const YOURS = 3;

/** Posters are never smaller than this, in px: a name on one would no longer be readable. */
const SMALLEST = 56;
/** Nor larger, in the frame's units. */
const LARGEST = 8;
/** From here on, how people sit matters more than larger posters. */
const AMPLE = 6;

const poster = (width: number) => ({ width, height: Math.round(width * POSTER_RATIO) });

/** Your own poster. It stands in the frame, so it goes by the screen's size alone. */
export function yourPoster({ width, unit, piece }: StageSize) {
  return poster(Math.round(unit * (piece < 1 ? 4.25 : width < 640 ? 5 : 7)));
}

/** How wide a card in your hand is: as large as the screen allows, so it can be told from the others. */
export function handCard({ width, height, piece }: StageSize): number {
  if (piece < 1) return Math.round(Math.min(64, height * 0.165));
  if (width < 640) return height < 720 ? 64 : 80;
  return Math.round(Math.min(150, height * 0.135, width * 0.09));
}

/**
 * A way to seat people: in `rows`, the first along the top and the others at
 * the two sides, or all in one row, to the left and right of the piles.
 */
type Plan = { rows: number } | 'beside';

/**
 * With how much each plan counts. People around the table, on three sides, is
 * what a table looks like: it is worth somewhat smaller posters.
 */
const PLANS: readonly (readonly [Plan, number])[] = [
  [{ rows: 2 }, 1.2],
  [{ rows: 1 }, 1],
  [{ rows: 3 }, 1],
  ['beside', 1],
];

interface Sizes {
  poster: { width: number; height: number };
  cell: { width: number; height: number };
  /** Between a poster and the cards under it: the turn's clock runs there. */
  under: number;
  gap: number;
  mini: number;
  pile: number;
}

function sizesFor(width: number, unit: number): Sizes {
  const card = poster(width);
  const under = unit * 0.875;
  const mini = Math.round(width * MINI);
  return {
    poster: card,
    cell: {
      width: width * CELL + unit * 0.25,
      height: card.height + under + mini * CARD_RATIO,
    },
    under,
    gap: unit * 0.5,
    mini,
    // Where posters are at their smallest, the top of the discards can still be read.
    pile: Math.max(PILE_LEAST, Math.round(width * PILE)),
  };
}

/** What the middle holds: the two piles, and below them your cards. */
function middleNeeds({ pile, mini, gap }: Sizes) {
  const piles = { width: pile * 2 + gap * 1.5, height: pile * CARD_RATIO };
  const yours = { width: mini * YOURS, height: mini * CARD_RATIO };
  return {
    width: Math.max(piles.width, yours.width),
    height: piles.height + gap * 2 + yours.height,
    piles,
    yours,
  };
}

const fitsIn = (
  a: { width: number; height: number },
  b: { width: number; height: number },
) => a.width <= b.width && a.height <= b.height;

/**
 * One row, evenly: those on the left, the middle, those on the right, with
 * the same `room` between each and at the edges, so nobody sits alone at one
 * end while the middle stands empty.
 */
function row(count: number, sizes: Sizes, open: Box) {
  const left = Math.floor(count / 2);
  const middle = middleNeeds(sizes).width;
  const room = (open.width - count * sizes.cell.width - middle) / (count + 2);
  /** Where the middle begins, the room before it included. */
  const middleX = open.x + left * sizes.cell.width + left * room;
  return { left, middle, room, middleX };
}

/** The open middle that `plan` leaves, or `null` when the posters themselves don't fit. */
function middleOf(plan: Plan, count: number, sizes: Sizes, open: Box): Box | null {
  const { cell, gap } = sizes;
  if (plan === 'beside') {
    const { middle, room, middleX } = row(count, sizes, open);
    if (room * 2 < gap || cell.height > open.height) return null;
    // Between the two groups, a gap from each.
    return {
      x: middleX + gap,
      y: open.y,
      width: middle + room * 2 - gap * 2,
      height: open.height,
    };
  }
  const { rows } = plan;
  const top = count - (rows - 1) * 2;
  if (top < 1 || top * cell.width > open.width) return null;
  if (rows * cell.height + (rows - 1) * gap > open.height) return null;
  const side = rows === 1 ? 0 : cell.width + gap;
  return {
    x: open.x + side,
    y: open.y + cell.height + gap,
    width: open.width - side * 2,
    height: open.height - cell.height - gap,
  };
}

/** How large posters can be with `plan`, and the middle that leaves; `null` if they can't. */
function largest(plan: Plan, count: number, open: Box, unit: number) {
  for (let width = Math.round(unit * LARGEST); width >= SMALLEST; width--) {
    const sizes = sizesFor(width, unit);
    const middle = middleOf(plan, count, sizes, open);
    if (middle !== null && fitsIn(middleNeeds(sizes), middle)) {
      return { plan, sizes, middle };
    }
  }
  return null;
}

function choose(count: number, open: Box, unit: number) {
  // For a screen smaller than any phone, where things can't help but overlap.
  let best = {
    plan: { rows: 2 } as Plan,
    sizes: sizesFor(SMALLEST, unit),
    middle: open,
  };
  let score = 0;
  for (const [plan, weight] of PLANS) {
    const found = largest(plan, count, open, unit);
    if (found === null) continue;
    const worth = Math.min(found.sizes.poster.width, unit * AMPLE) * weight;
    if (worth > score) {
      best = found;
      score = worth;
    }
  }
  return best;
}

/** The middles of `count` things side by side, `pitch` apart, around `x`. */
const spread = (count: number, x: number, pitch: number) =>
  Array.from({ length: count }, (_, i) => x + (i - (count - 1) / 2) * pitch);

/** Where everyone else sits: the top middle of each cell. */
function seatsOf(
  plan: Plan,
  count: number,
  sizes: Sizes,
  open: Box,
): { x: number; y: number }[] {
  const {
    cell,
    poster: { width },
  } = sizes;
  const x = open.x + open.width / 2;
  if (plan === 'beside') {
    const { left, middle, room } = row(count, sizes, open);
    const y = open.y + (open.height - cell.height) / 2;
    return Array.from({ length: count }, (_, i) => ({
      x:
        open.x + room * (i + 1) + cell.width * (i + 0.5) + (i < left ? 0 : middle + room),
      y,
    }));
  }
  const sides = plan.rows - 1;
  const top = count - sides * 2;
  // On a very wide screen the sides come closer, so the table stays one table.
  const cells = Math.max(2, top) * cell.width;
  const margin = Math.min(cell.width * 0.15, open.width - cells);
  const reach = Math.min(open.width - margin, open.height * 2.4, width * 12);
  const edge = (reach - cell.width) / 2;
  const spare = open.height - plan.rows * cell.height;
  const rowY = (row: number) =>
    open.y + row * cell.height + (spare * row) / Math.max(1, plan.rows - 0.5);
  const pitch = Math.max(cell.width, Math.min(reach / (top + 1), cell.width * 2));
  const side = Array.from({ length: sides }, (_, i) => rowY(sides - i));
  return [
    ...side.map((y) => ({ x: x - edge, y })),
    ...spread(top, x, pitch).map((at) => ({ x: at, y: rowY(0) })),
    ...[...side].reverse().map((y) => ({ x: x + edge, y })),
  ];
}

/** Around and between the cards on a shelf, in px, as its styles have it. */
const SHELF_EDGE = 20;
const SHELF_GAP = 6;
/** The narrowest card there that a finger still finds. */
const TAPPABLE = 44;

/**
 * How `count` cards lie on a shelf in `room`: as large as they can be, up to
 * `most` wide. Where they don't fit they stay large enough to tap, in one row
 * that scrolls.
 */
export function shelve(
  count: number,
  room: { width: number; height: number },
  most: number,
): { columns: number; width: number } {
  const share = (length: number, n: number) =>
    (length - SHELF_EDGE - (n - 1) * SHELF_GAP) / n;
  let best = { columns: count, width: 0 };
  for (let columns = count; columns > 0; columns--) {
    const high = share(room.height, Math.ceil(count / columns)) / CARD_RATIO;
    const width = Math.floor(Math.min(most, share(room.width, columns), high));
    if (width > best.width) best = { columns, width };
  }
  return best.width < TAPPABLE ? { columns: count, width: TAPPABLE } : best;
}

/** On whole pixels, by its edges: what lies inside something else still does. */
function rounded({ x, y, width, height }: Box): Box {
  const [left, top] = [Math.round(x), Math.round(y)];
  return {
    x: left,
    y: top,
    width: Math.round(x + width) - left,
    height: Math.round(y + height) - top,
  };
}

/**
 * Where everything on the table goes, for `count` people besides you. Their
 * posters are as large as they can be with their cards under them, and the
 * piles in the middle. Your own cards lie in front of you: at the table's lower
 * edge, above your poster if `you` says where that is, or else in the middle.
 */
export function arrange(
  count: number,
  stage: StageSize,
  insets: StageInsets,
  you?: number,
): Places {
  const open: Box = {
    x: insets.left,
    y: insets.top,
    width: Math.max(0, stage.width - insets.left - insets.right),
    height: Math.max(0, stage.height - insets.top - insets.bottom),
  };
  const { plan, sizes, middle: room } = choose(count, open, stage.unit);
  const { cell, under, gap, mini, pile } = sizes;
  const seats = seatsOf(plan, count, sizes, open);
  // Where the sides come closer on a wide screen, the middle is what is left between them.
  const inward =
    plan === 'beside' || plan.rows === 1
      ? 0
      : Math.max(0, (seats[0]?.x ?? 0) + cell.width / 2 + gap - room.x);
  const middle = { ...room, x: room.x + inward, width: room.width - inward * 2 };
  const { piles, yours } = middleNeeds(sizes);

  // Your cards along the lower edge, the piles in the middle of what is left.
  const yoursTop = middle.y + middle.height - yours.height - gap / 2;
  const yoursWidth = Math.min(mini * 6 + gap * 2.5, middle.width);
  // Well away from the cards at the sides, or they would all look like one row.
  const clear = Math.min(mini * 1.1, (middle.width - yoursWidth) / 2);
  const farLeft = middle.x + clear + yoursWidth / 2;
  const farRight = middle.x + middle.width - clear - yoursWidth / 2;
  const centre = middle.x + middle.width / 2;
  const left = centre - piles.width / 2;
  const pileAt = (x: number) => ({
    x,
    y: middle.y + (yoursTop - gap - middle.y - piles.height) / 2,
    width: pile,
    height: piles.height,
  });
  return {
    posters: seats.map(({ x, y }) =>
      rounded({ x: x - sizes.poster.width / 2, y, ...sizes.poster }),
    ),
    laid: seats.map(({ x, y }) =>
      rounded({
        x: x - (cell.width - gap / 2) / 2,
        y: y + sizes.poster.height + under,
        width: cell.width - gap / 2,
        height: yours.height,
      }),
    ),
    yours: rounded({
      x: Math.min(farRight, Math.max(farLeft, you ?? centre)) - yoursWidth / 2,
      y: yoursTop,
      width: yoursWidth,
      height: yours.height,
    }),
    deck: rounded(pileAt(left)),
    discard: rounded(pileAt(left + pile + gap * 1.5)),
    shelf: rounded({
      x: open.x,
      y: middle.y,
      width: open.width,
      height: yoursTop - gap / 2 - middle.y,
    }),
    mini,
    pile,
  };
}
