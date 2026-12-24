import { describe, expect, it } from 'vitest';

import { GAMES } from '../games';
import { renderWithRouter } from '../test/router';
import { Shelf } from './Shelf';

describe('the shelf', () => {
  it('shows each game that has a picture with it, loaded and unsquashed', async () => {
    const { screen } = await renderWithRouter(<Shelf />);
    const tile = screen.getByRole('link', { name: /Shootout/ });
    await expect.element(tile).toBeVisible();
    const picture = tile.element().querySelector('img');
    if (picture === null) throw new Error('the tile has a picture');
    await picture.decode();
    const { width, height } = picture.getBoundingClientRect();
    expect(width / height).toBeCloseTo(picture.naturalWidth / picture.naturalHeight, 1);
    expect(width).toBeCloseTo(tile.element().clientWidth, 0);
  });

  it('writes each title in its game’s own letters, before that game is ever opened', async () => {
    const { screen } = await renderWithRouter(<Shelf />);
    for (const { title, theme } of GAMES.filter((g) => !g.devOnly)) {
      await expect.element(screen.getByText(title, { exact: true })).toBeVisible();
      const [own = ''] = theme.displayFont.split(',');
      await expect
        .poll(
          () =>
            [...document.fonts].some(
              ({ family, status }) =>
                family.replaceAll(/["']/g, '') === own.replaceAll("'", '') &&
                status === 'loaded',
            ),
          { message: `${title} in ${own}` },
        )
        .toBe(true);
    }
  });

  it('names a game by its words alone', async () => {
    const { screen } = await renderWithRouter(<Shelf />);
    await expect.element(screen.getByRole('link', { name: /^Shootout/ })).toBeVisible();
    expect(screen.getByRole('img').elements()).toEqual([]);
  });

  it('shows a game without a picture too', async () => {
    const { screen } = await renderWithRouter(<Shelf />);
    const tile = screen.getByRole('link', { name: /Sandbox/ });
    await expect.element(tile).toBeVisible();
    expect(tile.element().querySelector('img')).toBeNull();
  });

  it('has a picture for every game people can play', () => {
    for (const game of GAMES.filter((g) => !g.devOnly))
      expect(game.picture, game.id).toMatch(/\.webp/);
  });
});
