import type { FinishedGame, RoomView } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import '@fontsource/alegreya-sans';
import '@fontsource/metamorphous';

import type { TempleSummary, TempleView } from '../types';
import { Score } from './Score';

afterEach(async () => {
  cleanup();
  await page.viewport(414, 896);
});

const seat = (id: string, name: string, colour: number) => ({
  id,
  name,
  owl: { colour, tufts: 1, eyes: 1, extra: 0 },
  connected: true,
  ready: false,
  open: false,
});
const room = {
  you: 'ana',
  seats: [seat('ana', 'Ana', 1), seat('ben', 'Bartholomew', 4), seat('cy', 'Cy', 7)],
} as unknown as RoomView<TempleView>;

const NAMES = { ana: 'Ana', ben: 'Bartholomew', cy: 'Cy', eve: 'Eve' };
const game = (
  number: number,
  side: TempleSummary['side'],
  guardians: string[],
): FinishedGame => {
  const players = Object.entries(NAMES).map(([id, name]) => ({ id, name }));
  const summary: TempleSummary = { side, why: 'time', guardians };
  const winners = players
    .map(({ id }) => id)
    .filter((id) => guardians.includes(id) === (side === 'guardian'));
  return { number, players, winners, summary };
};
const games = [
  game(1, 'guardian', ['ben']),
  game(2, 'adventurer', ['ben']),
  game(3, 'guardian', ['ana', 'ben']),
];

describe('the score of the temple', () => {
  it('lists everyone with their wins, games and record as a guardian', async () => {
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const table = screen.getByRole('table', { name: 'Score at this table' });
    await expect.element(table).toBeVisible();
    expect(
      [...table.element().querySelectorAll('tbody tr')].map((row) =>
        [...row.children].map((cell) => cell.textContent?.trim()),
      ),
    ).toEqual([
      ['You', '2', '3', '1 of 1'],
      ['Bartholomew', '2', '3', '2 of 3'],
      ['Cy', '1', '3', '–'],
      ['Eve left', '1', '3', '–'],
    ]);
  });

  it('counts how often each side won', async () => {
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const sides = screen.getByRole('list', { name: 'Won by' });
    await expect.element(sides).toBeVisible();
    expect([...sides.element().children].map((side) => side.textContent?.trim())).toEqual(
      ['1 adventurers', '2 guardians'],
    );
  });

  it('fits a phone 320 px wide', async () => {
    await page.viewport(320, 700);
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const slab = screen.container.firstElementChild;
    await expect.element(screen.getByRole('table')).toBeVisible();
    await document.fonts.ready;
    const edge = slab?.getBoundingClientRect().right ?? 0;
    expect(edge).toBeLessThanOrEqual(320);
    for (const part of screen.container.querySelectorAll('td, th, li')) {
      expect(
        part.getBoundingClientRect().right,
        part.textContent ?? '',
      ).toBeLessThanOrEqual(edge);
    }
  });
});
