import type { StageInsets, StageSize } from '@mh-tabletop/ui';
import { describe, expect, it } from 'vitest';

import { bannersAt, islandFrame, noticeAt, shapeOf } from './layout';

const stageOf = (width: number, height: number): StageSize => ({
  width,
  height,
  unit: 16,
  piece: 1,
});
const insets: StageInsets = { top: 52, right: 0, bottom: 160, left: 0 };

it.each([
  [390, 844, 'slim'],
  [360, 640, 'slim'],
  [844, 390, 'short'],
  [740, 340, 'short'],
  [820, 1180, 'large'],
  [1180, 820, 'large'],
] as const)('knows a screen of %i×%i as %s', (width, height, shape) => {
  expect(shapeOf(stageOf(width, height))).toBe(shape);
});

describe.each([
  [320, 640],
  [390, 844],
  [740, 340],
  [820, 1180],
  [1600, 900],
])('at %i×%i', (width, height) => {
  const stage = stageOf(width, height);

  it('says something to everyone beside the banners or under them', () => {
    const { top, left, right } = noticeAt(4, stage, insets);
    const [first] = bannersAt(4, stage, insets);
    const last = bannersAt(4, stage, insets).at(-1);
    if (first === undefined || last === undefined) throw new Error('four banners');
    expect(left >= last.x + last.width || top >= first.y + first.height).toBe(true);
    expect(width - left - right).toBeGreaterThan(200);
  });

  it('hangs four banners side by side, and leaves the button at the right free', () => {
    const banners = bannersAt(4, stage, insets);
    banners.forEach((banner, i) => {
      const before = banners[i - 1];
      if (before !== undefined)
        expect(banner.x).toBeGreaterThanOrEqual(before.x + before.width);
      expect(banner.x + banner.width).toBeLessThanOrEqual(width - 52);
      expect(banner.y).toBeGreaterThanOrEqual(insets.top);
    });
  });

  it('leaves the island a window of some size', () => {
    const { top, right, bottom, left } = islandFrame(stage, insets);
    expect(height - top - bottom).toBeGreaterThan(130);
    expect(width - left - right).toBeGreaterThan(300);
  });
});
