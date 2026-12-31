/** Where everything is around the island. */
import type { StageInsets, StageSize } from '@mh-tabletop/ui';

import { isLarge } from '../content';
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

/** On a phone on its side, more than four hang in rows of three, if they can be this high. */
const [ROW, LEAST] = [3, 76];
/** Room under a banner for the word that its player is next. */
const NEXT = 18;
/** How large the button to look from above is. */
const KNOB = 48;
/** How wide the count of the spare kites is. */
const SPARE = 100;

/** How the banners of `count` players hang: how large, and how many in a row. */
function hangs(count: number, stage: StageSize, insets: StageInsets) {
  const { width, height } = stage;
  const many = isLarge(count);
  switch (shapeOf(stage)) {
    case 'large':
      return { x: 14, row: count, width: 84, height: 146 };
    case 'short': {
      if (!many) return { x: 8, row: count, width: 60, height: 104 };
      const free = height - insets.top - insets.bottom - 2;
      const high = Math.min(104, Math.floor(free / 2) - NEXT);
      if (high >= LEAST) return { x: 7, row: ROW, width: 56, height: high };
      const each = Math.floor((width - ASIDE - KNOB - 20) / count) - GAP;
      return { x: 7, row: count, width: Math.min(56, each), height: 104 };
    }
    case 'slim': {
      // Six of them, or four and the button to look from above.
      const each = many ? (width - 12) / 6 : (width - 16 - KNOB) / 4;
      return {
        x: many ? 7 : 8,
        row: count,
        width: Math.min(88, Math.floor(each) - GAP),
        height: many ? 108 : 98,
      };
    }
  }
}

/** The banners of `count` players under the title, you first if you play. */
export function bannersAt(count: number, stage: StageSize, insets: StageInsets): Box[] {
  const { x, row, width, height } = hangs(count, stage, insets);
  return Array.from({ length: count }, (_, i) => ({
    x: x + (i % row) * (width + GAP),
    y: insets.top + 2 + Math.floor(i / row) * (height + NEXT),
    width,
    height,
  }));
}

/** Where the banners end to the right. */
const besideAt = (count: number, stage: StageSize, insets: StageInsets) =>
  Math.max(0, ...bannersAt(count, stage, insets).map(({ x, width }) => x + width));

/** Where the button to look from above is: at the right, or beside or under the banners. */
export function knobAt(count: number, stage: StageSize, insets: StageInsets) {
  const { top } = insets;
  const { height } = hangs(count, stage, insets);
  const many = isLarge(count);
  switch (shapeOf(stage)) {
    case 'large':
      return { right: 10, top: top + 6 };
    case 'short':
      return many
        ? { left: besideAt(count, stage, insets) + 6, top: top + 2 }
        : { left: 14, top: top + height + 6 };
    case 'slim':
      return { right: 10, top: top + (many ? 2 + height + NEXT + 4 : 6) };
  }
}

/** Where the spare kites are counted: with the button to look from above, or across from it. */
export function spareAt(count: number, stage: StageSize, insets: StageInsets) {
  const knob = knobAt(count, stage, insets);
  const shape = shapeOf(stage);
  const many = isLarge(count);
  const { row, height } = hangs(count, stage, insets);
  if (shape === 'short' && !many) return { left: 14 + KNOB + 8, top: knob.top + 8 };
  // Beside six in one row there is only room for the button.
  if (shape === 'short' && row === count)
    return { left: 8, top: insets.top + height + NEXT + 4 };
  if (shape !== 'slim') return { ...knob, top: knob.top + KNOB + 8 };
  if (many) return { left: 8, top: knob.top };
  return { right: 10, top: insets.top + 2 + height + 6 };
}

/** Where the button for what only this map has is; `small` leaves room for its sign alone. */
export function mapKnobAt(count: number, stage: StageSize, insets: StageInsets) {
  if (shapeOf(stage) !== 'short')
    return { place: spareAt(count, stage, insets), small: false };
  // Beside the banners, under a word to everyone or the button to look from above.
  const small = isLarge(count) && hangs(count, stage, insets).row === count;
  const place = {
    left: besideAt(count, stage, insets) + 8,
    top: insets.top + 2 + KNOB + 8,
  };
  return { place, small };
}

/** Where a word to everyone is: under the banners, or beside them where there is room. */
export function noticeAt(count: number, stage: StageSize, insets: StageInsets) {
  const shape = shapeOf(stage);
  const top = insets.top + 6;
  const many = isLarge(count);
  if (hangsUnder(stage)) {
    const under = top + hangs(count, stage, insets).height + (many ? NEXT : 0);
    // Beside the button, which hangs there too when there are many.
    const side = many && shape === 'slim' ? 8 + KNOB : 8;
    return { top: under, left: side, right: side };
  }
  const { row, height } = hangs(count, stage, insets);
  // Six in one row leave no room beside them; the spare kites may be under them too.
  if (many && shape === 'short' && row === count)
    return { top: top + height + NEXT, left: 8 + SPARE + 8, right: ASIDE };
  const beside = besideAt(count, stage, insets) + 8;
  return shape === 'short'
    ? { top, left: many ? beside + KNOB + 4 : beside, right: ASIDE }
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
    flags: 0,
    below: 0,
  };
}

/** Whether there is no room for the island, or for words, beside the banners. */
const hangsUnder = (stage: StageSize) =>
  shapeOf(stage) === 'slim' || (shapeOf(stage) === 'large' && stage.width < 1000);

/** What of the stage is free for the island. */
export function islandFrame(count: number, stage: StageSize, insets: StageInsets): Frame {
  const { width, height } = stage;
  const shape = shapeOf(stage);
  const under = insets.top + hangs(count, stage, insets).height;
  const beside = shape === 'large' && !hangsUnder(stage);
  return {
    width,
    height,
    // Beside the banners where there is room, else under them.
    top: hangsUnder(stage) ? under : 10,
    right: shape === 'short' ? ASIDE : 0,
    bottom: insets.bottom,
    left: shape === 'short' ? (isLarge(count) ? 190 : 150) : 0,
    // A wide map would reach under them.
    flags: beside ? besideAt(count, stage, insets) : 0,
    below: beside ? under : 0,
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
  const free = islandFrame(count, stage, insets);
  const { width, height } = stage;
  const [x, y] = garden;
  const seen = x > 0 && x < width && y > insets.top && y < height - insets.bottom;
  const [wantX, wantY] = seen ? [light[0], light[1] - 46] : garden;
  const across = TAG.across + (seen ? 0 : TAG.arrow);
  /** Room for the arrow, which a name may use that has to make way for another. */
  const spare = seen ? 0 : TAG.arrow;
  const up = TAG.up + spare;

  const short = shapeOf(stage) === 'short';
  const banners = bannersAt(count, stage, insets);
  const knob = knobAt(count, stage, insets);
  const button = {
    x: 'left' in knob ? knob.left : width - knob.right - KNOB,
    y: knob.top,
    width: KNOB,
    height: KNOB,
  };
  // Where there is little height, only beside the banners, never under them.
  const beside = Math.max(
    besideAt(count, stage, insets),
    isLarge(count) ? button.x + KNOB : 0,
  );
  const least = (short ? beside + GAP : 0) + across;
  const at = Math.max(least, Math.min(width - free.right - across, wantX));
  /** Under the title, and under what hangs there. */
  const top = Math.max(
    Math.max(free.top, insets.top + (short ? 6 : 60)) + up,
    ...[...banners, button]
      .filter((one) => at - across <= one.x + one.width && at + across >= one.x)
      .map((one) => one.y + one.height + up),
  );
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
