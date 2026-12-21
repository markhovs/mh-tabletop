import type { FinishedGame, RoomView } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import '@fontsource/holtwood-one-sc';
import '@fontsource/old-standard-tt';
import '@fontsource/old-standard-tt/700.css';

import type { ShootoutView } from '../types';
import { Score } from './Score';

afterEach(async () => {
  cleanup();
  await page.viewport(414, 896);
});

const owl = (colour: number) => ({ colour, tufts: 1, eyes: 1, extra: 0 });
const seat = (id: string, name: string, colour: number) => ({
  id,
  name,
  owl: owl(colour),
  connected: true,
  ready: false,
  open: false,
});
const room = {
  you: 'ana',
  seats: [seat('ana', 'Ana', 1), seat('ben', 'Ben', 4), seat('cy', 'Cy', 7)],
} as unknown as RoomView<ShootoutView>;

const game = (number: number, side: string, sheriff: string, winners: string[]) => ({
  number,
  players: [
    { id: 'ana', name: 'Ana' },
    { id: 'ben', name: 'Ben' },
    { id: 'cy', name: 'Cy' },
    { id: 'eve', name: 'Eve' },
  ],
  winners,
  summary: { side, sheriff },
});
const games: FinishedGame[] = [
  game(1, 'law', 'ana', ['ana', 'cy']),
  game(2, 'outlaws', 'ben', ['cy', 'eve']),
  game(3, 'outlaws', 'ana', ['ben', 'eve']),
];

/** Each row's cells as text. */
const rowsOf = (table: Element) =>
  [...table.querySelectorAll('tbody tr')].map((tr) =>
    [...tr.querySelectorAll('th, td')].map((cell) => cell.textContent?.trim()),
  );

describe('the score of a shootout', () => {
  it('lists everyone with their wins, games and record as sheriff', async () => {
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const table = screen.getByRole('table', { name: 'Score at this table' });
    await expect.element(table).toBeVisible();
    expect(rowsOf(table.element())).toEqual([
      ['Cy', '2', '3', 'Never'],
      ['Eve left', '2', '3', 'Never'],
      ['You', '1', '3', '1 of 2 won'],
      ['Ben', '1', '3', '0 of 1 won'],
    ]);
  });

  it('counts how often each side won', async () => {
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const sides = screen.getByRole('list', { name: 'Wins by side' });
    await expect.element(sides).toBeVisible();
    expect(
      [...sides.element().querySelectorAll('li')].map((li) => li.textContent?.trim()),
    ).toEqual(['1 Law', '2 Outlaws', '0 Renegade']);
  });

  it('fits a phone 320 px wide', async () => {
    await page.viewport(320, 700);
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const table = screen.getByRole('table', { name: 'Score at this table' }).element();
    await expect.element(screen.getByRole('table')).toBeVisible();
    expect(table.scrollWidth).toBeLessThanOrEqual(table.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
    // Measured as it ends up, once the bands have grown in.
    for (const animation of document.getAnimations()) animation.finish();
    const sides = screen.getByRole('list', { name: 'Wins by side' }).element();
    const edge = sides.getBoundingClientRect().right;
    for (const side of sides.querySelectorAll('li')) {
      expect(
        side.getBoundingClientRect().right,
        side.textContent ?? '',
      ).toBeLessThanOrEqual(edge + 1);
    }
  });
});
