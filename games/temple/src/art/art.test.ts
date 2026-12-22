import { expect, it } from 'vitest';

import { FACES } from '../content/setup';
import { doorArt, hall, keyArt, nameArt, portraits, scoreArt } from './index';

const files = Object.keys(import.meta.glob('./**/*.webp'));

it('has a portrait for everyone who can be dealt', () => {
  expect(portraits.adventurer).toHaveLength(FACES.adventurer);
  expect(portraits.guardian).toHaveLength(FACES.guardian);
});

it('has no picture that is missing, there twice, or never used', () => {
  const all = [
    ...Object.values(portraits).flat(),
    ...Object.values(doorArt),
    ...Object.values(hall),
    keyArt,
    nameArt,
    scoreArt,
  ];
  expect(all).not.toContain(undefined);
  expect(new Set(all).size).toBe(all.length);
  expect(all).toHaveLength(files.length);
});
