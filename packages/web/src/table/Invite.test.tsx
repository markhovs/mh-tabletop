import { afterEach, describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '../test/router';
import { Invite } from './Invite';

const url = `${location.origin}/play#ABCD2345`;

afterEach(() => vi.unstubAllGlobals());

describe('Invite', () => {
  it('opens the share sheet where the device has one', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { ...navigator, share, canShare: () => true });
    const { screen } = await renderWithRouter(<Invite code="ABCD2345" title="Sandbox" />);
    await screen.getByRole('button', { name: 'Invite' }).click();
    expect(share).toHaveBeenCalledWith({ title: 'Sandbox on OwlGames', url });
  });

  it('copies the link otherwise, and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', {
      ...navigator,
      share: undefined,
      clipboard: { writeText },
    });
    const { screen } = await renderWithRouter(<Invite code="ABCD2345" title="Sandbox" />);
    await screen.getByRole('button', { name: 'Invite' }).click();
    expect(writeText).toHaveBeenCalledWith(url);
    await expect.element(screen.getByText('Link copied', { exact: true })).toBeVisible();
  });

  it('shows the code for reading out loud', async () => {
    const { screen } = await renderWithRouter(<Invite code="ABCD2345" title="Sandbox" />);
    await expect.element(screen.getByText('ABCD 2345')).toBeVisible();
  });
});
