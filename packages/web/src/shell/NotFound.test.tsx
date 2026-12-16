import { expect, it } from 'vitest';

import { renderWithRouter } from '../test/router';
import { NotFound } from './NotFound';

it('says there is nothing here and links back home', async () => {
  const { screen } = await renderWithRouter(<NotFound />, '/nowhere');
  await expect
    .element(screen.getByRole('heading', { name: 'Nothing here' }))
    .toBeVisible();
  const home = screen.getByRole('link', { name: 'Back to OwlGames' });
  await expect.element(home).toHaveAttribute('href', '/');
});
