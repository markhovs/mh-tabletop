/** Where everyone and everything is in the hall. */
import type { StageInsets, StageSize } from '@mh-tabletop/ui';

/** A box on the stage, from its top left, in px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Places {
  /** Everyone else, clockwise from the player after you: a name over their chambers. */
  seats: Box[];
  /** How wide a chamber's door is, and the gap between two. */
  door: number;
  gap: number;
  /** The round, and what was found. */
  board: Box;
  /** A line about what is going on. */
  say: Box;
  /** The altar that everyone sits around; `null` where there is no room for a hall. */
  ring: { x: number; y: number; r: number } | null;
  /** The middles of the torches on the walls, and how wide they are; none without a hall. */
  torches: { x: number; y: number }[];
  torch: number;
}

/** How much taller than wide a door is, and how many stand in front of a player at most. */
export const DOOR_RATIO = 1.59;
export const MOST_DOORS = 5;

/** The hall's own size, as it was drawn: the altar is in its middle. */
const HALL = { width: 1600, height: 1000, altar: 150, y: 500 };
const TALL_HALL = { width: 820, height: 1180, altar: 118, y: 560 };

/** Over the doors: the name, and the space around both. */
const nameOf = (door: number) => Math.round(Math.max(20, Math.min(30, door * 0.55)));
const seatHeight = (door: number) => Math.round(nameOf(door) + 3 + door * DOOR_RATIO);
const gapOf = (door: number) => Math.max(2, Math.round(door * 0.1));
const seatWidth = (door: number) => door * MOST_DOORS + gapOf(door) * (MOST_DOORS - 1);

const seat = (door: number, middle: number, y: number): Box => {
  const width = seatWidth(door);
  return {
    x: Math.round(middle - width / 2),
    y: Math.round(y),
    width,
    height: seatHeight(door),
  };
};

/** How many of `count` sit at each side wall; the rest are along the top. */
const atSide = (count: number) => [0, 0, 1, 1, 1, 2, 2, 2, 3, 3][count] ?? 3;

/** The altar as large as the hall behind it is drawn: the picture covers the stage. */
export function hallOf({ width, height }: Pick<StageSize, 'width' | 'height'>) {
  const upright = height > width;
  const hall = upright ? TALL_HALL : HALL;
  const scale = Math.max(width / hall.width, height / hall.height);
  return {
    upright,
    r: hall.altar * scale,
    x: width / 2,
    y: height / 2 + (hall.y - hall.height / 2) * scale,
  };
}

/** Everyone around the altar, or `null` where they would be too small to tap. */
function around(count: number, stage: StageSize, insets: StageInsets, door: number) {
  const { width, height } = stage;
  const { r, upright, ...middle } = hallOf(stage);
  const side = atSide(count);
  const top = count - side * 2;
  const [w, h] = [seatWidth(door), seatHeight(door)];
  const edge = Math.round(stage.unit * 0.75);
  const from = insets.top + edge;
  const to = height - insets.bottom - edge;
  const sayHeight = Math.round(stage.unit * 2.4);
  const ring = { x: middle.x, y: middle.y, r };
  // Along the top, between those at the sides.
  const inner = width - 2 * (edge + w) - 2 * edge;
  const topWidth = top * w + (top - 1) * edge;
  const upper = topWidth > inner ? h + edge : 0;
  if (topWidth > width - 2 * edge) return null;
  if (middle.y - r < from + h + edge || middle.y + r + sayHeight > to) return null;
  if (middle.x - r < edge * 2 + w) return null;
  const room = to - from - upper;
  if (side * h + (side - 1) * edge > room) return null;
  const y = (i: number) => from + upper + (room * (i + 0.5)) / side - h / 2;
  const step = Math.min(
    w * 1.6,
    Math.max(w + edge, (Math.max(inner, topWidth) - w) / Math.max(1, top - 1)),
  );
  const seats = [
    ...Array.from({ length: side }, (_, i) => seat(door, edge + w / 2, y(side - 1 - i))),
    ...Array.from({ length: top }, (_, i) =>
      seat(door, middle.x + (i - (top - 1) / 2) * step, from),
    ),
    ...Array.from({ length: side }, (_, i) => seat(door, width - edge - w / 2, y(i))),
  ];
  const across = Math.round(r * 1.5);
  // Beside the altar on a wide wall, beside the owl on a tall one; never behind a door.
  const aside = upright ? r * 0.75 : Math.min(r * 2.57, width / 2 - w - edge * 3);
  const [above, below] = upright ? [-1.95, 2.03] : [-0.77, 0.93];
  const sayWidth = Math.round(Math.min(width - 4 * edge - 2 * w, stage.unit * 34));
  return {
    seats,
    door,
    gap: gapOf(door),
    ring,
    torches: [above, below].flatMap((up) =>
      [-1, 1].map((side) => ({ x: middle.x + side * aside, y: middle.y + up * r })),
    ),
    torch: Math.round(r * 0.225),
    board: {
      x: Math.round(middle.x - across / 2),
      y: Math.round(middle.y - across / 2),
      width: across,
      height: across,
    },
    say: {
      x: Math.round(middle.x - sayWidth / 2),
      y: Math.round(middle.y + r),
      width: sayWidth,
      height: sayHeight,
    },
  } satisfies Places;
}

/** Everyone in rows, with the board above them and the line below, for small screens. */
function inRows(count: number, stage: StageSize, insets: StageInsets): Places {
  const { width, height, unit } = stage;
  const flat = width > height;
  const edge = Math.round(unit * 0.5);
  const boardHeight = Math.round(unit * (flat ? 1.75 : 3.5));
  const sayHeight = Math.round(unit * 1.5);
  const from = insets.top + boardHeight + 4;
  const to = height - insets.bottom - sayHeight - 4;
  const between = Math.round(unit * 0.4);
  let best = { door: 0, columns: 1 };
  for (let columns = 1; columns <= count; columns++) {
    const rows = Math.ceil(count / columns);
    const cell = {
      width: (width - edge) / columns - edge,
      height: (to - from) / rows - between,
    };
    // The widest door that fits; what is around it grows in steps, so try each.
    let door = Math.min(62, Math.floor(cell.width / MOST_DOORS));
    while (door > 0 && (seatWidth(door) > cell.width || seatHeight(door) > cell.height))
      door--;
    if (door > best.door) best = { door, columns };
  }
  const { door, columns } = best;
  const rows = Math.ceil(count / columns);
  const row = Math.min((to - from) / rows, seatHeight(door) + unit * 2);
  const first = from + (to - from - row * rows) / 2;
  const seats = Array.from({ length: count }, (_, i) => {
    const line = Math.floor(i / columns);
    const inLine = Math.min(columns, count - line * columns);
    const middle = (width * ((i % columns) + 0.5)) / inLine;
    return seat(door, middle, first + row * line + (row - seatHeight(door)) / 2);
  });
  return {
    seats,
    door,
    gap: gapOf(door),
    ring: null,
    torches: [],
    torch: 0,
    board: { x: edge, y: insets.top, width: width - 2 * edge, height: boardHeight },
    say: { x: edge, y: Math.floor(to), width: width - 2 * edge, height: sayHeight },
  };
}

/** Where `count` others, the board and the line are, on this stage. */
export function arrange(count: number, stage: StageSize, insets: StageInsets): Places {
  if (stage.width >= 640 && stage.height >= 480) {
    const most = Math.round(Math.min(128, Math.max(stage.width, stage.height) * 0.05));
    for (let door = most; door >= 34; door--) {
      const places = around(count, stage, insets, door);
      if (places !== null) return places;
    }
  }
  return inRows(count, stage, insets);
}

/** From this width on a door can be tapped where it stands, in px. */
export const DIRECT = 40;

/** How large a line in the temple's letters may be to fit; they are about 0.62 as wide as high. */
export const fitted = (text: string, width: number, most: number) =>
  Math.min(most, width / Math.max(1, text.length * 0.62));

/** A line of text as large as its box lets it be. */
export function sayAt(text: string, box: Box, { unit }: Pick<StageSize, 'unit'>) {
  return {
    text,
    style: {
      left: box.x,
      top: box.y,
      width: box.width,
      height: box.height,
      fontSize: fitted(text, box.width, Math.min(box.height * 0.72, unit * 1.2)),
    },
  };
}

/** Between two portraits, and under each for the name, in px. */
const APART = 12;
const NAME = 26;
/** A portrait is this much taller than wide. */
const PORTRAIT = 1.4;

/** How wide portraits of `count` people can be to fit a box, in as many rows as suits it. */
export function portraitWidth(count: number, width: number, height: number): number {
  let best = 0;
  for (let rows = 1; rows <= count; rows++) {
    const inRow = Math.ceil(count / rows);
    best = Math.max(
      best,
      Math.min(width / inRow - APART, (height / rows - NAME - APART) / PORTRAIT),
    );
  }
  return Math.floor(best);
}
