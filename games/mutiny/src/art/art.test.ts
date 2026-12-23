import { expect, it } from 'vitest';

import { cellArt, hatch, holograms, podArt, portraits, rooms } from './index';

const files = Object.keys(import.meta.glob('./**/*.webp'));

it('has no picture that is missing, there twice, or never used', () => {
  const all = [
    ...Object.values(portraits),
    ...Object.values(holograms),
    ...Object.values(rooms),
    ...Object.values(hatch),
    cellArt,
    podArt,
  ];
  expect(all).not.toContain(undefined);
  expect(new Set(all).size).toBe(all.length);
  expect(all).toHaveLength(files.length);
});
