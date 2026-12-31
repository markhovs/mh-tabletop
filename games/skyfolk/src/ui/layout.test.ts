import type { StageInsets, StageSize } from '@mh-tabletop/ui';
import { describe, expect, it } from 'vitest';

import {
  bannersAt,
  islandFrame,
  knobAt,
  noticeAt,
  shapeOf,
  spareAt,
  tagAt,
} from './layout';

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

const SCREENS = [
  [320, 640],
  [390, 844],
  [740, 340],
  [820, 1180],
  [1600, 900],
] as const;
const TABLES = SCREENS.flatMap(([width, height]) =>
  [4, 5, 6].map((count) => [width, height, count] as const),
);

describe.each(TABLES)('at %i×%i with %i players', (width, height, count) => {
  const stage = stageOf(width, height);

  it('says something to everyone beside the banners or under them', () => {
    const { top, left, right } = noticeAt(count, stage, insets);
    const [first] = bannersAt(count, stage, insets);
    const last = bannersAt(count, stage, insets).at(-1);
    if (first === undefined || last === undefined) throw new Error('no banners');
    expect(left >= last.x + last.width || top >= first.y + first.height).toBe(true);
    expect(width - left - right).toBeGreaterThan(200);
  });

  it('hangs the banners clear of each other, the edges and the button', () => {
    const banners = bannersAt(count, stage, insets);
    const knob = knobAt(count, stage, insets);
    const x = 'left' in knob ? (knob.left ?? 0) : width - (knob.right ?? 0) - 48;
    const things = [...banners, { x, y: knob.top, width: 48, height: 48 }];
    things.forEach((one, i) => {
      expect(one.x).toBeGreaterThanOrEqual(0);
      expect(one.x + one.width).toBeLessThanOrEqual(width);
      expect(one.y).toBeGreaterThanOrEqual(insets.top);
      expect(one.y + one.height).toBeLessThanOrEqual(height);
      for (const other of things.slice(0, i))
        expect(
          one.x >= other.x + other.width ||
            other.x >= one.x + one.width ||
            one.y >= other.y + other.height ||
            other.y >= one.y + one.height,
        ).toBe(true);
    });
    // What a finger must hit.
    for (const banner of banners) expect(banner.width).toBeGreaterThanOrEqual(44);
  });

  it('counts the spare kites clear of the banners and the button', () => {
    const [across, up] = [100, 30];
    const place = spareAt(count, stage, insets);
    const x = 'left' in place ? (place.left ?? 0) : width - (place.right ?? 0) - across;
    const knob = knobAt(count, stage, insets);
    const left = 'left' in knob ? (knob.left ?? 0) : width - (knob.right ?? 0) - 48;
    const things = [
      ...bannersAt(count, stage, insets),
      { x: left, y: knob.top, width: 48, height: 48 },
    ];
    expect(place.top + up).toBeLessThanOrEqual(height - 90);
    for (const one of things)
      expect(
        x >= one.x + one.width ||
          x + across <= one.x ||
          place.top >= one.y + one.height ||
          place.top + up <= one.y,
      ).toBe(true);
  });

  it('keeps the name at a flare clear of banners and buttons, wherever it burns', () => {
    const banners = bannersAt(count, stage, insets);
    const knob = knobAt(count, stage, insets);
    const left = 'left' in knob ? (knob.left ?? 0) : width - (knob.right ?? 0) - 48;
    const things = [...banners, { x: left, y: knob.top, width: 48, height: 48 }];
    for (let x = -200; x <= width + 200; x += 25)
      for (let y = -200; y <= height + 200; y += 25) {
        const tag = tagAt({ garden: [x, y], light: [x, y - 60] }, count, stage, insets);
        expect(tag.x).toBeGreaterThanOrEqual(60);
        expect(tag.x).toBeLessThanOrEqual(width - 60);
        expect(tag.y + 16).toBeLessThanOrEqual(height - insets.bottom);
        for (const box of things)
          expect(
            tag.x + 58 <= box.x ||
              tag.x - 58 >= box.x + box.width ||
              tag.y - 16 >= box.y + box.height,
          ).toBe(true);
      }
  });

  it('gives every name at one garden a line of its own', () => {
    // A small phone on its side only has room for two.
    const names = height < 400 ? 2 : 3;
    for (const x of [width / 2, width + 500, -500]) {
      const put: { x: number; y: number }[] = [];
      for (let i = 0; i < names; i++) {
        const spot = [x, height / 2 - 20 + i * 4] as const;
        put.push(tagAt({ garden: spot, light: spot }, count, stage, insets, put));
      }
      put.forEach((one, i) => {
        for (const other of put.slice(0, i))
          expect(Math.abs(one.y - other.y)).toBeGreaterThanOrEqual(34);
      });
    }
  });

  it('points to a flare that is out of sight, and only then', () => {
    const middle = [width / 2, height / 2 - 20] as const;
    expect(
      tagAt({ garden: middle, light: middle }, count, stage, insets).towards,
    ).toBeNull();
    const right = [width + 300, height / 2 - 20] as const;
    const { towards } = tagAt({ garden: right, light: right }, count, stage, insets);
    expect(Math.abs(towards ?? 9)).toBeLessThan(0.5);
  });

  it('leaves the island a window of some size', () => {
    const { top, right, bottom, left } = islandFrame(count, stage, insets);
    expect(height - top - bottom).toBeGreaterThan(130);
    expect(width - left - right).toBeGreaterThan(300);
  });
});
