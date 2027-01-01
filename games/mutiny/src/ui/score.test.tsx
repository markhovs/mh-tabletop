import type { FinishedGame, RoomView } from '@mh-tabletop/platform';
import { afterEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { cleanup, render } from 'vitest-browser-react';

import '@fontsource/michroma/400.css';
import '@fontsource-variable/saira/wght.css';

import type { MutinyView } from '../types';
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
  seats: [seat('ana', 'Ana', 1), seat('ben', 'Bartholomew the Third', 4)],
} as unknown as RoomView<MutinyView>;

const players = [
  { id: 'ana', name: 'Ana' },
  { id: 'ben', name: 'Bartholomew the Third' },
  { id: 'eve', name: 'Eve' },
];
/** Ana wins every third game of these, and Ben the others. */
const games = Array.from(
  { length: 9 },
  (_, i): FinishedGame => ({
    number: i + 1,
    players: i === 0 ? players : players.slice(0, 2),
    winners: [i % 3 === 0 ? 'ana' : 'ben'],
    summary: null,
  }),
);

describe('the score of the station', () => {
  it('lists everyone with their last games and what they won', async () => {
    const screen = await render(<Score games={games} room={room} you="ana" />);
    const table = screen.getByRole('table', { name: 'Score at this table' });
    await expect.element(table).toBeVisible();
    const rows = [...table.element().querySelectorAll('tbody tr')];
    expect(rows.map((row) => row.textContent)).toEqual([
      'Bartholomew the Third6',
      'You3',
      'Eve left0',
    ]);
    const lights = rows.map((row) =>
      row.querySelector('[role="img"][aria-label^="won"]'),
    );
    expect(lights.map((row) => row?.getAttribute('aria-label'))).toEqual([
      'won 6 of 9',
      'won 3 of 9',
      'won 0 of 1',
    ]);
    expect(lights.map((row) => row?.children.length)).toEqual([6, 6, 1]);
  });

  it('fits a phone 320 px wide', async () => {
    await page.viewport(320, 700);
    const screen = await render(<Score games={games} room={room} you="ana" />);
    await expect.element(screen.getByRole('table')).toBeVisible();
    await document.fonts.ready;
    const edge = screen.container.firstElementChild?.getBoundingClientRect().right ?? 0;
    expect(edge).toBeLessThanOrEqual(320);
    for (const part of screen.container.querySelectorAll('td, th'))
      expect(part.getBoundingClientRect().right).toBeLessThanOrEqual(edge);
  });
});
