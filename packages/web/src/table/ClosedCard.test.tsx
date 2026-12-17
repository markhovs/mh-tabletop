import { describe, expect, it, vi } from 'vitest';

import { renderWithRouter } from '../test/router';
import { ClosedCard } from './ClosedCard';

describe('ClosedCard', () => {
  it('offers to take a seat back that was opened somewhere else', async () => {
    const onTakeBack = vi.fn();
    const { screen } = await renderWithRouter(
      <ClosedCard reason="elsewhere" onTakeBack={onTakeBack} />,
    );
    await expect
      .element(screen.getByText('This table is open somewhere else'))
      .toBeVisible();
    await screen.getByRole('button', { name: 'Use it here' }).click();
    expect(onTakeBack).toHaveBeenCalled();
  });

  it('tells a removed player what happened, and leads home', async () => {
    const { screen } = await renderWithRouter(
      <ClosedCard reason="removed" onTakeBack={vi.fn()} />,
    );
    await expect
      .element(screen.getByRole('heading', { name: 'You’re no longer at this table' }))
      .toBeVisible();
    await expect.element(screen.getByText('The host removed you.')).toBeVisible();
    await expect
      .element(screen.getByRole('link', { name: 'Back to OwlGames' }))
      .toBeVisible();
  });

  it('says a closed table has closed, and leads home', async () => {
    const { screen } = await renderWithRouter(
      <ClosedCard reason="gone" onTakeBack={vi.fn()} />,
    );
    await expect
      .element(screen.getByRole('heading', { name: 'This table has closed' }))
      .toBeVisible();
    await expect
      .element(screen.getByRole('link', { name: 'Back to OwlGames' }))
      .toHaveAttribute('href', '/');
  });
});
