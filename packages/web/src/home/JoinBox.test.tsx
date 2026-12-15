import { describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';

import { renderWithRouter } from '../test/router';
import { JoinBox, parseCode } from './JoinBox';

describe('parseCode', () => {
  it('accepts a typed code in any case, with spaces or dashes', () => {
    expect(parseCode('abcd 2345')).toBe('ABCD2345');
    expect(parseCode(' ABCD-2345 ')).toBe('ABCD2345');
  });

  it('accepts a pasted invite link', () => {
    expect(parseCode('https://games.example/play#ABCD2345')).toBe('ABCD2345');
  });

  it('rejects anything that is not a room code', () => {
    for (const input of ['', 'ABCD', 'ABCD23451', 'ABCD234O', 'https://x/play#nope']) {
      expect(parseCode(input), input).toBeNull();
    }
  });
});

describe('JoinBox', () => {
  it('goes to the table for a valid code', async () => {
    const { screen, router } = await renderWithRouter(<JoinBox />);
    await userEvent.fill(
      screen.getByRole('textbox', { name: 'Table code or link' }),
      'abcd 2345',
    );
    await screen.getByRole('button', { name: 'Join' }).click();
    await expect.poll(() => router.state.location.pathname).toBe('/play');
    expect(router.state.location.hash).toBe('ABCD2345');
  });

  it('says what is wrong with an invalid code and stays', async () => {
    const { screen, router } = await renderWithRouter(<JoinBox />);
    await userEvent.fill(
      screen.getByRole('textbox', { name: 'Table code or link' }),
      'nope',
    );
    await screen.getByRole('button', { name: 'Join' }).click();
    await expect
      .element(screen.getByText('That doesn’t look like a table code.'))
      .toBeVisible();
    expect(router.state.location.pathname).toBe('/');
  });
});
