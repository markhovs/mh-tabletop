/** Where everything is around the island. */
import type { StageInsets, StageSize } from '@mh-tabletop/ui';

import type { Frame } from './world/eye';

/** `slim` for an upright phone, `short` for one on its side. */
export type Shape = 'slim' | 'short' | 'large';

export const shapeOf = ({ width, height }: StageSize): Shape =>
  height < 500 && width > height ? 'short' : width < 640 ? 'slim' : 'large';

/** Whether an upright phone has so little height that all is a little smaller. */
export const isTight = (stage: StageSize) =>
  shapeOf(stage) === 'slim' && stage.height < 760;

/** Whether the words, your goods and the pieces go in one row. */
export const inOneRow = ({ width }: StageSize) => width >= 1260;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const GAP = 3;
/** How wide the words and buttons are, beside the island, on a phone on its side. */
export const ASIDE = 176;

function bannerSize({ width }: StageSize, shape: Shape) {
  if (shape === 'short') return { width: 60, height: 104 };
  if (shape === 'large') return { width: 84, height: 146 };
  // Four of them, and the button to look from above.
  return { width: Math.min(88, Math.floor((width - 16 - 48) / 4) - GAP), height: 98 };
}

/** The banners of `count` players in a row under the title, you first if you play. */
export function bannersAt(count: number, stage: StageSize, insets: StageInsets): Box[] {
  const shape = shapeOf(stage);
  const size = bannerSize(stage, shape);
  const x = shape === 'large' ? 14 : 8;
  return Array.from({ length: count }, (_, i) => ({
    x: x + i * (size.width + GAP),
    y: insets.top + 2,
    ...size,
  }));
}

/** Where the button to look from above is: at the right, or where that is taken, at the left. */
export const knobAt = (stage: StageSize, { top }: StageInsets) =>
  shapeOf(stage) === 'short'
    ? { left: 14, top: top + bannerSize(stage, 'short').height + 6 }
    : { right: 10, top: top + 6 };

/** Where a word to everyone is: under the banners, or beside them where there is room. */
export function noticeAt(count: number, stage: StageSize, insets: StageInsets) {
  const shape = shapeOf(stage);
  const top = insets.top + 6;
  if (hangsUnder(stage))
    return { top: top + bannerSize(stage, shape).height, left: 8, right: 8 };
  const last = bannersAt(count, stage, insets).at(-1);
  const beside = last === undefined ? 8 : last.x + last.width + 8;
  return shape === 'short'
    ? { top, left: beside, right: ASIDE }
    : { top, left: beside, right: beside };
}

/** How much of the window the result takes, at the right or on a phone below. */
const RESULT = { right: 440, bottom: 0.62 };

/** What is free for the island beside the result. */
export function resultFrame({ width, height }: StageSize): Frame {
  const below = width < 640;
  return {
    width,
    height,
    top: 10,
    right: below ? 0 : RESULT.right,
    bottom: below ? height * RESULT.bottom : 10,
    left: 0,
  };
}

/** Whether there is no room for the island, or for words, beside the banners. */
const hangsUnder = (stage: StageSize) =>
  shapeOf(stage) === 'slim' || (shapeOf(stage) === 'large' && stage.width < 1000);

/** What of the stage is free for the island. */
export function islandFrame(stage: StageSize, insets: StageInsets): Frame {
  const { width, height } = stage;
  const shape = shapeOf(stage);
  const banner = bannerSize(stage, shape);
  const under = insets.top + banner.height;
  return {
    width,
    height,
    // Beside the banners where there is room, else under them.
    top: hangsUnder(stage) ? under : 10,
    right: shape === 'short' ? ASIDE : 0,
    bottom: insets.bottom,
    left: shape === 'short' ? 150 : 0,
  };
}

type Point = readonly [x: number, y: number];

/** How much room the name at a flare takes to each side of its middle, and an arrow beside it. */
const TAG = { across: 60, up: 18, arrow: 30 };

/**
 * Where the name of whoever sent a flare is: over its light, but beside the
 * banners and buttons, and the names that are there already. When the garden is
 * out of sight, `towards` it, in radians.
 */
export function tagAt(
  { garden, light }: Record<'garden' | 'light', Point>,
  count: number,
  stage: StageSize,
  insets: StageInsets,
  others: readonly { x: number; y: number }[] = [],
): { x: number; y: number; towards: number | null } {
  const free = islandFrame(stage, insets);
  const { width, height } = stage;
  const [x, y] = garden;
  const seen = x > 0 && x < width && y > insets.top && y < height - insets.bottom;
  const [wantX, wantY] = seen ? [light[0], light[1] - 46] : garden;
  const across = TAG.across + (seen ? 0 : TAG.arrow);
  /** Room for the arrow, which a name may use that has to make way for another. */
  const spare = seen ? 0 : TAG.arrow;
  const up = TAG.up + spare;

  const short = shapeOf(stage) === 'short';
  const last = bannersAt(count, stage, insets).at(-1);
  const beside = last === undefined ? 0 : last.x + last.width;
  // Where there is little height, only beside the banners, never under them.
  const least = (short ? beside + GAP : 0) + across;
  const at = Math.max(least, Math.min(width - free.right - across, wantX));
  const top =
    last !== undefined && at - across <= beside
      ? last.y + last.height + up
      : // Under the title, and under the button at the right.
        Math.max(free.top, insets.top + (short ? 6 : 60)) + up;
  const low = height - insets.bottom - up;
  const own = Math.min(low, Math.max(top, wantY));

  const line = 2 * TAG.up;
  const isFree = (down: number) =>
    others.every(
      (one) => Math.abs(one.x - at) >= 2 * TAG.across || Math.abs(one.y - down) >= line,
    );
  // Nobody is more than three names away from a free line.
  const down =
    [0, 1, -1, 2, -2, 3, -3]
      .map((lines) => own + lines * line)
      .find((to) => to >= top - spare && to <= low + spare && isFree(to)) ?? own;
  return { x: at, y: down, towards: seen ? null : Math.atan2(y - down, x - at) };
}
