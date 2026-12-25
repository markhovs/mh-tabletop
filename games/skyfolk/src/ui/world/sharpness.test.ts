import { expect, it } from 'vitest';

import { Sharpness } from './sharpness';

/** Draws for a while on a device that takes `cost` ms for a frame at a given sharpness. */
function draw(sharpness: Sharpness, frames: number, cost: (sharp: number) => number) {
  const all: number[] = [];
  for (let i = 0; i < frames; i++)
    if (sharpness.frame(cost(sharpness.value))) all.push(sharpness.value);
  return all;
}

it('stays full where every frame is on time', () => {
  const sharpness = new Sharpness();
  expect(draw(sharpness, 2_000, () => 16.7)).toEqual([]);
  expect(sharpness.value).toBe(1);
});

it('draws less finely until frames are on time', () => {
  const sharpness = new Sharpness();
  // A screen shows a frame only at its next beat.
  draw(sharpness, 2_000, (sharp) => (26 * sharp ** 2 > 16.7 ? 33.3 : 16.7));
  expect(sharpness.value).toBeLessThan(0.8);
  expect(sharpness.value).toBeGreaterThan(0.55);
  expect(sharpness.plain).toBe(false);
});

it('is full again where less changes nothing, as when a phone saves power', () => {
  const sharpness = new Sharpness();
  const all = draw(sharpness, 4_000, () => 33.3);
  expect(Math.min(...all)).toBe(0.55);
  expect(sharpness.value).toBe(1);
});

it('stays low where full turns out to be too much after all', () => {
  const sharpness = new Sharpness();
  let hot = false;
  draw(sharpness, 4_000, (sharp) => {
    if (sharpness.value === 1 && !hot) return 33.3;
    hot ||= sharp < 0.6;
    return sharp === 1 ? 60 : 33.3;
  });
  expect(sharpness.value).toBe(0.55);
});

it('gives up clouds and glow where a frame takes far too long', () => {
  const sharpness = new Sharpness();
  draw(sharpness, 105, () => 300);
  expect(sharpness).toMatchObject({ plain: true, value: 0.5 });
});

it('learns nothing from a tab that was away', () => {
  const sharpness = new Sharpness();
  let frame = 0;
  expect(draw(sharpness, 2_000, () => (++frame % 20 < 2 ? 5_000 : 16.7))).toEqual([]);
});

it('gives up at once where every frame takes seconds', () => {
  const sharpness = new Sharpness();
  expect(draw(sharpness, 3, () => 5_000)).toEqual([0.5]);
  expect(sharpness).toMatchObject({ plain: true, rests: true });
});

it('draws only what changes where even the plain picture takes far too long', () => {
  const sharpness = new Sharpness();
  draw(sharpness, 200, (sharp) => (sharp < 1 ? 60 : 300));
  expect(sharpness).toMatchObject({ plain: true, rests: false });
  draw(sharpness, 200, () => 300);
  expect(sharpness.rests).toBe(true);
});
