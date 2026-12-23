/** Where everyone and everything is on the bridge. */
import type { StageInsets, StageSize } from '@mh-tabletop/ui';

/** A box on the stage, from its top left, in px. */
export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export type RoomPicture = 'wide' | 'square' | 'tall';

/** `slim` for an upright phone, `short` for one on its side. */
export type Shape = 'slim' | 'short' | 'large';

export interface Places {
  shape: Shape;
  /** Everyone else, clockwise from the player after you. */
  seats: Box[];
  /** The picture of the bridge, which covers the stage, and its window. */
  room: Box & { picture: RoomPicture };
  window: Point & { size: number };
  /** The middle of the table, where beams end. */
  table: Point;
  deck: Point;
  bank: Point;
  /** You: where your cells and cards come from. */
  you: Point;
  /** Where holograms stand: the middle of their feet, and how wide they are. */
  holo: Point & { width: number };
  /** Where you are asked: its middle and lower edge, and how wide it may be. */
  ask: Point & { width: number; columns: 2 | 4 | 7 };
  /** The button of the slip, and the slip above it: their left and lower edges. */
  slip: { x: number; button: number; panel: number; top: number };
}

/** The middle of the table and of the window in each picture, and how wide the window is. */
const ROOMS = {
  wide: { ratio: 1.6, table: [0.5, 0.666], window: [0.5, 0.19], pane: 0.345 },
  square: { ratio: 1, table: [0.5, 0.627], window: [0.5, 0.212], pane: 0.47 },
  tall: { ratio: 1 / 2.1, table: [0.5, 0.589], window: [0.5, 0.294], pane: 0.66 },
} as const;

/** Under a seat the frame draws its clock. */
const CLOCK = 12;

const shapeOf = ({ width, height }: StageSize): Shape =>
  height < 480 ? 'short' : width < 640 ? 'slim' : 'large';

/** How wide your own cards are: by the screen's size alone, as they are part of the frame. */
export function ownCard(stage: StageSize): number {
  const shape = shapeOf(stage);
  if (shape === 'short') return 52;
  if (shape === 'slim') return stage.height < 700 ? 70 : 82;
  return stage.width > 1200 && stage.height > 760 ? 124 : 104;
}

/** The picture is as large as it takes to cover the stage. */
function roomOf({ width, height }: StageSize, shape: Shape) {
  const ratio = width / height;
  const picture = ratio > 1.25 ? 'wide' : ratio > 0.62 ? 'square' : 'tall';
  const room = ROOMS[picture];
  const w = Math.max(width, height * room.ratio);
  const h = w / room.ratio;
  const box = {
    x: (width - w) / 2,
    // On a phone on its side the table matters more than what is above the window.
    y: (height - h) * (shape === 'short' ? 0.85 : 0.4),
    width: w,
    height: h,
  };
  const at = ([x, y]: readonly [number, number]) => ({
    x: box.x + x * w,
    y: box.y + y * h,
  });
  return {
    room: { ...box, picture },
    table: at(room.table),
    window: { ...at(room.window), size: room.pane * w },
  } as const;
}

function seatSize({ width }: StageSize, shape: Shape, count: number) {
  if (shape === 'short')
    return { width: Math.min(150, Math.floor((width - 8) / count) - 8), height: 58 };
  if (shape === 'slim') return { width: Math.floor((width - 24) / 3), height: 78 };
  return width > 1200 ? { width: 206, height: 136 } : { width: 172, height: 116 };
}

/** The slip's button is beside your cards on a phone, beside the chat where it is short, or over it. */
const slipAt: Readonly<
  Record<Shape, (stage: StageSize, insets: StageInsets) => Places['slip']>
> = {
  slim: (_, { top, bottom }) => ({ x: 8, button: bottom - 54, panel: bottom, top }),
  short: (_, { top }) => ({ x: 116, button: 12, panel: 62, top }),
  large: ({ unit }, { top }) => {
    const over = unit * 0.75 + Math.max(44, unit * 2.75) + 8;
    return { x: 8, button: over, panel: over + 50, top };
  },
};

/** How much room your turn takes above your cards, in px: seats at the sides stay clear of it. */
const TURN = { short: 0, slim: 238, large: 214, wide: 134 } as const;
/** How much a question about a claim takes, in two rows on a phone. */
const QUESTION = { short: 0, slim: 138, large: 116 } as const;

/** Where `count` others, the holograms and the questions are, on this stage. */
export function arrange(count: number, stage: StageSize, insets: StageInsets): Places {
  const { width, height } = stage;
  const shape = shapeOf(stage);
  const { room, table, window } = roomOf(stage, shape);
  const seat = seatSize(stage, shape, count);
  const columns = shape === 'slim' ? 2 : width < 1160 ? 4 : 7;
  const middle = width / 2;
  const floor = height - insets.bottom;
  const top = insets.top + seat.height / 2 + (shape === 'large' ? 6 : 2);
  const left = seat.width / 2 + (shape === 'slim' ? 6 : 22);
  const right = width - left;

  const turn = shape === 'large' && columns === 7 ? TURN.wide : TURN[shape];
  const lowest = floor - 8 - turn - CLOCK - seat.height / 2;
  const second = top + seat.height + CLOCK;
  // Under those at the top, where there is room above the questions.
  const low =
    shape === 'slim'
      ? Math.min(second + 24, Math.max(second, lowest))
      : Math.max(
          second,
          Math.min(lowest, height * (room.picture === 'wide' ? 0.56 : 0.42)),
        );
  const half = Math.max(top, Math.min(low, height * 0.4));
  const aside = left + (room.picture === 'wide' && width > 1100 ? width * 0.07 : 0);
  const row = (n: number): Point[] =>
    Array.from({ length: n }, (_, i) => ({
      x: middle + (i - (n - 1) / 2) * (seat.width + 8),
      y: top,
    }));
  const around: Record<number, Point[]> = {
    1: [{ x: middle, y: top }],
    2: [
      { x: left, y: half },
      { x: right, y: half },
    ],
    3: [
      { x: left, y: low },
      { x: middle, y: top },
      { x: right, y: low },
    ],
    4: [
      { x: left, y: low },
      { x: aside, y: top },
      { x: width - aside, y: top },
      { x: right, y: low },
    ],
    5: [
      { x: left, y: low },
      { x: aside, y: top },
      { x: middle, y: top },
      { x: width - aside, y: top },
      { x: right, y: low },
    ],
  };
  const seats = (shape === 'short' ? row(count) : (around[count] ?? [])).map(
    ({ x, y }): Box => ({
      x: Math.round(x - seat.width / 2),
      y: Math.round(y - seat.height / 2),
      ...seat,
    }),
  );

  // Holograms stand on the table, clear of what is asked, and of who sits behind it.
  const behind =
    shape === 'short' || count % 2 === 1 ? top + seat.height / 2 + CLOCK : insets.top + 8;
  const feet =
    shape === 'short' ? floor + 8 : Math.min(table.y + 10, floor - 8 - QUESTION[shape]);
  const most = shape === 'slim' ? 250 : height * 0.46;
  const tall = Math.max(90, Math.min(feet - behind, most));
  const wide = shape === 'slim' ? width - 2 * seat.width + 26 : 420;
  const holo = {
    x: shape === 'short' ? width * 0.3 : table.x,
    y: feet,
    width: Math.round(Math.min(tall * 0.75, wide)),
  };
  const spread = window.size * (room.picture === 'wide' ? 0.44 : 0.36);
  return {
    shape,
    seats,
    room,
    window,
    table: shape === 'short' ? { x: holo.x, y: table.y } : table,
    deck: { x: table.x - spread, y: table.y + 2 },
    bank: { x: table.x + spread, y: table.y },
    you: { x: middle, y: height - insets.bottom / 2 },
    holo,
    ask: {
      x: shape === 'short' ? width * 0.7 : middle,
      y: insets.bottom + (shape === 'short' ? 4 : 8),
      width: shape === 'short' ? Math.round(width * 0.56) : width - 16,
      columns,
    },
    slip: slipAt[shape](stage, insets),
  };
}

/** The middle of a seat: `you`, or one of the `others` in turn order from the player after you. */
export function spotOf(
  { seats, you }: Pick<Places, 'seats' | 'you'>,
  others: readonly string[],
  id: string,
): Point {
  const box = seats[others.indexOf(id)];
  return box === undefined
    ? you
    : { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
