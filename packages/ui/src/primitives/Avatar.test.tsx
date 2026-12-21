import { describe, expect, it } from 'vitest';

import { renderUi } from '../test/render';
import { Avatar } from './Avatar';

const ANAS = { colour: 3, tufts: 1, eyes: 2, extra: 1 };
const BENS = { colour: 7, tufts: 0, eyes: 0, extra: 0 };

describe('Avatar', () => {
  it('shows the player’s owl and says who is playing, away, or hosting', async () => {
    const screen = await renderUi(
      <>
        <Avatar owl={ANAS} name="Ana Lee" active host />
        <Avatar owl={BENS} name="Ben" away />
      </>,
    );
    const ana = screen.getByRole('img', { name: 'Ana Lee, playing now, host' });
    const ben = screen.getByRole('img', { name: 'Ben, away' });
    await expect.element(ana).toBeVisible();
    await expect.element(ben).toBeVisible();
    // An owl, not letters.
    expect(ana.element().querySelector('svg')).not.toBeNull();
    expect(ana.element().textContent).toBe('');
    expect(ana.element().innerHTML).not.toBe(ben.element().innerHTML);
  });

  it('is at least 44 px across', async () => {
    const screen = await renderUi(<Avatar owl={ANAS} name="Ana" />);
    const box = screen
      .getByRole('img', { name: 'Ana' })
      .element()
      .getBoundingClientRect();
    expect(box.width).toBeGreaterThanOrEqual(44);
  });
});
