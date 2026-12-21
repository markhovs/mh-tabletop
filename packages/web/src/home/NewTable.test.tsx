import { DEFAULT_SETTINGS } from '@mh-tabletop/platform';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';

import { localSeatStore } from '../room/seats';
import { renderWithRouter } from '../test/router';
import { NewTable } from './NewTable';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

const created = { code: 'ABCD2345', seatId: 'seat_me', seatSecret: 'a'.repeat(43) };

describe('NewTable', () => {
  it('leads back home from the top of the page', async () => {
    const { screen, router } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await screen.getByRole('link', { name: 'OwlGames', exact: true }).click();
    await expect.poll(() => router.state.location.pathname).toBe('/');
  });

  it('fills in the name used last time', async () => {
    localSeatStore(localStorage).setLastName('Ana');
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await expect
      .element(screen.getByRole('textbox', { name: 'Your name' }))
      .toHaveValue('Ana');
  });

  it('brings the owl from last time, or the one shuffled to, and remembers it', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(created), { status: 201 }));
    const last = { colour: 2, tufts: 1, eyes: 3, extra: 4 };
    const seats = localSeatStore(localStorage);
    seats.setLastName('Ana');
    seats.setLastOwl(last);
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    const owl = screen.getByRole('img', { name: 'Your owl' });
    await expect.element(owl).toBeVisible();
    const before = owl.element().innerHTML;
    await screen.getByRole('button', { name: 'Shuffle your owl' }).click();
    await expect.poll(() => owl.element().innerHTML).not.toBe(before);
    await screen.getByRole('button', { name: 'Create table' }).click();
    await expect.poll(() => fetch.mock.calls.length).toBe(1);
    const { hostOwl } = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(hostOwl).not.toEqual(last);
    expect(seats.lastOwl()).toEqual(hostOwl);
  });

  it('creates the table with the chosen settings, keeps the seat, and opens it', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(created), { status: 201 }));
    const { screen, router } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    await screen.getByRole('combobox', { name: 'Turn timer' }).selectOptions('60');
    await screen.getByRole('button', { name: 'Create table' }).click();
    await expect.poll(() => router.state.location.pathname).toBe('/play');
    expect(router.state.location.hash).toBe('ABCD2345');
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body).toEqual({
      gameId: 'sandbox',
      hostName: 'Ana',
      hostOwl: expect.any(Object),
      settings: { ...DEFAULT_SETTINGS, turnTimerSec: 60 },
    });
    const seats = localSeatStore(localStorage);
    expect(seats.get('ABCD2345')).toMatchObject({
      seatId: 'seat_me',
      name: 'Ana',
      gameId: 'sandbox',
    });
    expect(seats.lastName()).toBe('Ana');
  });

  it('offers the game’s own options, at their defaults', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(created), { status: 201 }));
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    const rounds = screen.getByRole('combobox', { name: 'Rounds' });
    await expect.element(rounds).toHaveValue('3');
    await rounds.selectOptions('5');
    await screen.getByRole('button', { name: 'Create table' }).click();
    await expect.poll(() => fetch.mock.calls.length).toBe(1);
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body.settings).toEqual({ ...DEFAULT_SETTINGS, options: { rounds: 5 } });
  });

  it('begins with the settings the game suggests', async () => {
    const { screen } = await renderWithRouter(<NewTable gameId="shootout" />);
    const order = screen.getByRole('combobox', { name: 'Seat order' });
    await expect.element(order).toHaveValue('random');
    const timer = screen.getByRole('combobox', { name: 'Turn timer' });
    await expect.element(timer).toHaveValue('0');
  });

  it('sets a password from the start, if wanted', async () => {
    const fetch = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify(created), { status: 201 }));
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    const field = screen.getByRole('textbox', { name: 'Table password (optional)' });
    const create = screen.getByRole('button', { name: 'Create table' });
    await userEvent.fill(field, 'abc');
    await expect.element(create).toBeDisabled();
    await expect.element(screen.getByText('At least 4 characters')).toBeVisible();
    await userEvent.fill(field, 'open sesame');
    await create.click();
    await expect.poll(() => fetch.mock.calls.length).toBe(1);
    const body = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body));
    expect(body.password).toBe('open sesame');
  });

  it('shows a failure in place and keeps what was typed', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 503 }));
    const { screen, router } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    await screen.getByRole('button', { name: 'Create table' }).click();
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent(
        'Couldn’t create the table. Check your connection and try again.',
      );
    await expect
      .element(screen.getByRole('textbox', { name: 'Your name' }))
      .toHaveValue('Ana');
    expect(router.state.location.pathname).toBe('/');
  });

  it('asks for a minute’s patience after many new tables', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 429 }));
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'Ana');
    await screen.getByRole('button', { name: 'Create table' }).click();
    await expect
      .element(screen.getByRole('alert'))
      .toHaveTextContent('That’s a lot of new tables at once. Try again in a minute.');
  });

  it('wants a visible name before it creates anything', async () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    const { screen } = await renderWithRouter(<NewTable gameId="sandbox" />);
    await userEvent.fill(screen.getByRole('textbox', { name: 'Your name' }), 'ㅤ');
    await expect
      .element(screen.getByRole('button', { name: 'Create table' }))
      .toBeDisabled();
    expect(fetch).not.toHaveBeenCalled();
  });
});
