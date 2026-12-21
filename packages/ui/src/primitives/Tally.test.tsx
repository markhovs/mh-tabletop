import type { FinishedGame } from '@mh-tabletop/platform';
import { describe, expect, it } from 'vitest';

import { renderUi } from '../test/render';
import { Tally } from './Tally';

const owl = (colour: number) => ({ colour, tufts: 0, eyes: 0, extra: 0 });
const seats = [
  { id: 'ana', name: 'Ana', owl: owl(1) },
  { id: 'ben', name: 'Ben', owl: owl(2) },
];
const game = (number: number, winners: string[]): FinishedGame => ({
  number,
  players: [
    { id: 'ana', name: 'Ana' },
    { id: 'ben', name: 'Ben' },
    { id: 'eve', name: 'Eve' },
  ],
  winners,
  summary: null,
});
const games = [game(1, ['ben']), game(2, ['ben']), game(3, ['eve'])];

/** Each row's cells as text. */
const rowsOf = (table: HTMLElement) =>
  [...table.querySelectorAll('tbody tr')].map((tr) =>
    [...tr.querySelectorAll('td, th')].map((cell) => cell.textContent?.trim()),
  );

describe('Tally', () => {
  it('lists everyone who played, most wins first, with games won and played', async () => {
    const screen = await renderUi(<Tally games={games} seats={seats} you={null} />);
    const table = screen.getByRole('table', { name: 'Score at this table' });
    await expect.element(table).toBeVisible();
    expect(rowsOf(table.element() as HTMLElement)).toEqual([
      ['Ben', '2', '3'],
      ['Eve left', '1', '3'],
      ['Ana', '0', '3'],
    ]);
  });

  it('calls your row yours', async () => {
    const screen = await renderUi(<Tally games={games} seats={seats} you="ana" />);
    const table = screen.getByRole('table', { name: 'Score at this table' });
    expect(rowsOf(table.element() as HTMLElement).at(-1)?.[0]).toBe('You');
  });

  it('draws each player’s owl', async () => {
    const screen = await renderUi(<Tally games={games} seats={seats} you={null} />);
    const table = screen.getByRole('table', { name: 'Score at this table' }).element();
    expect(table.querySelectorAll('tbody svg')).toHaveLength(3);
  });
});
