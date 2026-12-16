import { beforeEach, describe, expect, it } from 'vitest';

import { localSeatStore } from '../room/seats';
import { renderWithRouter } from '../test/router';
import { ResumeList } from './ResumeList';

const put = (code: string, savedAt: number) =>
  localSeatStore(localStorage).put({
    code,
    gameId: 'sandbox',
    seatId: `seat_${code}`,
    seatSecret: 'a'.repeat(43),
    name: 'Ana',
    savedAt,
  });

beforeEach(() => localStorage.clear());

describe('ResumeList', () => {
  it('lists the tables this browser holds a seat at, newest first', async () => {
    put('AAAA2345', 1);
    put('BBBB2345', 2);
    const { screen } = await renderWithRouter(<ResumeList />);
    const links = screen.getByRole('link').elements();
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      '/play#BBBB2345',
      '/play#AAAA2345',
    ]);
    await expect.element(screen.getByText('Sandbox').first()).toBeVisible();
  });

  it('forgets a table', async () => {
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await screen.getByRole('button', { name: 'Forget table AAAA2345' }).click();
    await expect.element(screen.getByRole('link')).not.toBeInTheDocument();
    expect(localSeatStore(localStorage).all()).toEqual([]);
  });

  it('shows nothing when there is nothing to resume', async () => {
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect
      .element(screen.getByRole('heading', { name: 'Your tables' }))
      .not.toBeInTheDocument();
  });
});
