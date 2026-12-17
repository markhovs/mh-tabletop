import type { Phase } from '@mh-tabletop/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { localSeatStore } from '../room/seats';
import { roomInfo } from '../test/fixtures';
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

/** The room server's answer for each code: a room, 'gone', or 'down' when left out. */
function rooms(answers: Record<string, object | 'gone'> = {}) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const answer = answers[String(input).split('/').at(-1) ?? ''];
    if (answer === undefined) throw new TypeError('Failed to fetch');
    return answer === 'gone'
      ? new Response(null, { status: 404 })
      : new Response(JSON.stringify(answer));
  });
}
const info = (phase: Phase, seats = 3) => roomInfo({ phase, seats });

beforeEach(() => {
  localStorage.clear();
  rooms();
});
afterEach(() => vi.restoreAllMocks());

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

  it('forgets a finished table at once', async () => {
    rooms({ AAAA2345: info('finished') });
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect.element(screen.getByText('Finished')).toBeVisible();
    await screen.getByRole('button', { name: 'Forget table AAAA2345' }).click();
    await expect.element(screen.getByRole('link')).not.toBeInTheDocument();
    expect(localSeatStore(localStorage).all()).toEqual([]);
  });

  it('asks first when it doesn’t know where the game stands', async () => {
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await screen.getByRole('button', { name: 'Forget table AAAA2345' }).click();
    await expect.element(screen.getByRole('button', { name: 'Keep' })).toBeVisible();
    expect(localSeatStore(localStorage).all()).toHaveLength(1);
  });

  it('asks first before forgetting a game that is still going', async () => {
    rooms({ AAAA2345: info('playing') });
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect.element(screen.getByText('Playing')).toBeVisible();
    await screen.getByRole('button', { name: 'Forget table AAAA2345' }).click();
    await expect.element(screen.getByText('Forget this Sandbox table?')).toBeVisible();
    await expect.element(screen.getByText(/has to let you back in/)).toBeVisible();
    expect(localSeatStore(localStorage).all()).toHaveLength(1);
    await expect.element(screen.getByRole('button', { name: 'Keep' })).toHaveFocus();

    await screen.getByRole('button', { name: 'Keep' }).click();
    const forget = screen.getByRole('button', { name: 'Forget table AAAA2345' });
    await expect.element(forget).toHaveFocus();
    await forget.click();
    await screen.getByRole('button', { name: 'Forget it' }).click();
    await expect.element(screen.getByRole('listitem')).not.toBeInTheDocument();
    expect(localSeatStore(localStorage).all()).toEqual([]);
  });

  it('shows nothing when there is nothing to resume', async () => {
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect
      .element(screen.getByRole('heading', { name: 'Your tables' }))
      .not.toBeInTheDocument();
  });

  it('says where each table stands', async () => {
    rooms({
      AAAA2345: info('lobby'),
      BBBB2345: info('playing'),
      CCCC2345: info('finished'),
    });
    put('AAAA2345', 3);
    put('BBBB2345', 2);
    put('CCCC2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    const row = (n: number) => screen.getByRole('listitem').nth(n);
    await expect.element(row(0)).toMatchTextContent('In the lobby · 3 of 8');
    await expect.element(row(1)).toMatchTextContent('Playing');
    await expect.element(row(2)).toMatchTextContent('Finished');
  });

  it('forgets a table that has closed, and says so', async () => {
    rooms({ AAAA2345: 'gone', BBBB2345: info('playing') });
    put('AAAA2345', 2);
    put('BBBB2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect
      .element(screen.getByRole('region', { name: 'Your tables' }).getByRole('status'))
      .toHaveTextContent('A table you were at has closed.');
    expect(screen.getByRole('listitem').elements()).toHaveLength(1);
    expect(
      localSeatStore(localStorage)
        .all()
        .map((s) => s.code),
    ).toEqual(['BBBB2345']);
  });

  it('says nothing about a closed table the player had just forgotten', async () => {
    let answer = (_response: Response) => {};
    vi.spyOn(globalThis, 'fetch').mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await screen.getByRole('button', { name: 'Forget table AAAA2345' }).click();
    await screen.getByRole('button', { name: 'Forget it' }).click();
    answer(new Response(null, { status: 404 }));
    await new Promise((done) => setTimeout(done, 50));
    await expect.element(screen.getByText(/has closed/)).not.toBeInTheDocument();
  });

  it('still says so when every table has closed', async () => {
    rooms({ AAAA2345: 'gone', BBBB2345: 'gone' });
    put('AAAA2345', 2);
    put('BBBB2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect
      .element(screen.getByRole('region', { name: 'Your tables' }).getByRole('status'))
      .toHaveTextContent('2 tables you were at have closed.');
    await expect.element(screen.getByRole('listitem')).not.toBeInTheDocument();
  });

  it('keeps a table it could not ask about, without a state', async () => {
    const fetch = rooms();
    put('AAAA2345', 1);
    const { screen } = await renderWithRouter(<ResumeList />);
    await expect.poll(() => fetch.mock.calls.length).toBeGreaterThan(0);
    await expect.element(screen.getByRole('link')).toHaveTextContent('SandboxAAAA2345');
    expect(localSeatStore(localStorage).all()).toHaveLength(1);
  });
});
