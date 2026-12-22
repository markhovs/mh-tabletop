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
